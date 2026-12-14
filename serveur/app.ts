import type { IncomingMessage, ServerResponse } from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { verifierProjet } from "../src/projet";
import { controlerProjet } from "../src/regles";
import { controlerStyle } from "../src/styles";
import { createAuth, resoudreTokenMcp } from "./auth";
import { buildMcpServer } from "./mcp";
import {
  ErreurRendu,
  lancerRendu,
  lienTelechargementMp4,
  statutRendu,
  verifierLienAsset,
} from "./rendu";
import {
  ErreurStockage,
  appareilConnu,
  ecrireProjetEspace,
  empreinte,
  lireProjetEspace,
} from "./stockage";

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

async function readJson(req: IncomingMessage, limit = 4 * 1024 * 1024) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > limit) throw new HttpError(413, "Corps trop grand.");
    chunks.push(c as Buffer);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "JSON invalide.");
  }
}

function send(res: ServerResponse, status: number, data: unknown, extra: Record<string, string> = {}) {
  res.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "authorization, content-type, x-montage-cle, mcp-protocol-version",
    "access-control-allow-methods": "GET, POST, PUT, OPTIONS",
    ...extra,
  });
  res.end(JSON.stringify(data));
}

export function createHandler(publicUrl: string) {
  const auth = createAuth(publicUrl);

  const secretOf = (req: IncomingMessage, url: URL) =>
    req.headers.authorization?.replace(/^Bearer\s+/i, "").trim() ||
    url.searchParams.get("key") ||
    url.searchParams.get("token") ||
    null;

  return async function handle(req: IncomingMessage, res: ServerResponse) {
    const rawUrl = req.url || "/";
    const parsed = new URL(rawUrl, publicUrl);
    const p = parsed.searchParams.get("__p") || parsed.pathname;
    const url = new URL(p + parsed.search, publicUrl);
    url.searchParams.delete("__p");
    const m = req.method || "GET";

    try {
      if (m === "OPTIONS") {
        res.writeHead(204, {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, POST, PUT, OPTIONS",
          "access-control-allow-headers": "authorization, content-type, x-montage-cle, mcp-protocol-version",
          "access-control-max-age": "86400",
        });
        res.end();
        return;
      }

      if (await auth.handle(req, res, url)) return;

      if (url.pathname === "/mcp") {
        if (m !== "POST") {
          res.writeHead(405, { allow: "POST" }).end();
          return;
        }
        const who = await resoudreTokenMcp(secretOf(req, url));
        if (!who) {
          send(res, 401, { error: "unauthorized", error_description: "Connexion requise." }, {
            "www-authenticate": auth.challenge,
          });
          return;
        }
        const body = await readJson(req);
        const server = buildMcpServer({ espace: who.espace, publicUrl });
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
          enableJsonResponse: true,
        });
        res.on("close", () => {
          void transport.close();
          void server.close();
        });
        await server.connect(transport);
        await transport.handleRequest(req, res, body);
        return;
      }

      if (url.pathname === "/api/rendu/telecharger" && m === "GET") {
        const asset = Number(url.searchParams.get("asset") ?? 0);
        const exp = Number(url.searchParams.get("exp") ?? 0);
        const sig = url.searchParams.get("sig") ?? "";
        if (!verifierLienAsset(asset, exp, sig)) {
          throw new HttpError(403, "Lien de téléchargement expiré ou invalide.");
        }
        const loc = await lienTelechargementMp4(asset);
        res.writeHead(302, { location: loc, "cache-control": "no-store" });
        res.end();
        return;
      }

      if (url.pathname === "/api/rendu/lancer" && m === "POST") {
        const cle = String(req.headers["x-montage-cle"] ?? "");
        if (!(await appareilConnu(cle))) {
          throw new HttpError(401, "Appareil non appairé.", "appareil_inconnu");
        }
        const body = await readJson(req);
        const v = verifierProjet(body.projet);
        if (!v.ok) {
          throw new HttpError(400, v.erreurs.join(" ; "), "projet_invalide");
        }
        const erreurs = [...controlerProjet(v.projet), ...controlerStyle(v.projet)].filter(
          (a) => a.niveau === "erreur",
        );
        if (erreurs.length > 0) {
          throw new HttpError(400, erreurs.map((e) => e.message).join(" ; "), "controle_bloque");
        }
        send(res, 200, await lancerRendu(v.projet));
        return;
      }

      if (url.pathname === "/api/rendu/statut" && m === "GET") {
        const cle = String(req.headers["x-montage-cle"] ?? "");
        if (!(await appareilConnu(cle))) {
          throw new HttpError(401, "Appareil non appairé.", "appareil_inconnu");
        }
        const depuis = url.searchParams.get("depuis") || new Date(Date.now() - 10 * 60 * 1000).toISOString();
        send(res, 200, await statutRendu(depuis, publicUrl));
        return;
      }

      const matchProjet = /^\/api\/projets\/([a-zA-Z0-9_-]{1,80})$/.exec(url.pathname);
      if (matchProjet) {
        const cle = String(req.headers["x-montage-cle"] ?? "");
        if (!/^[a-f0-9]{64}$/.test(cle)) {
          throw new HttpError(401, "Code d'appareil requis.", "appareil_inconnu");
        }
        const espace = empreinte(cle);
        const id = matchProjet[1];
        if (m === "GET") {
          const rec = await lireProjetEspace(espace, id);
          if (!rec) throw new HttpError(404, "Projet introuvable dans cet espace.");
          send(res, 200, rec);
          return;
        }
        if (m === "PUT") {
          const body = await readJson(req);
          const rec = await ecrireProjetEspace(espace, id, body.projet as never);
          send(res, 200, rec);
          return;
        }
      }

      send(res, 404, { erreur: "route_introuvable" });
    } catch (e) {
      if (e instanceof HttpError) {
        send(res, e.status, { erreur: e.code ?? "erreur", message: e.message });
        return;
      }
      if (e instanceof ErreurRendu) {
        send(res, e.status, { erreur: e.code, message: e.message });
        return;
      }
      if (e instanceof ErreurStockage) {
        send(res, e.status, { erreur: "stockage", message: e.message });
        return;
      }
      send(res, 500, { erreur: "serveur", message: (e as Error).message });
    }
  };
}
