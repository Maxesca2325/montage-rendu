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
  ErreurVoixOff,
  MESSAGE_CLE_MANQUANTE,
  conserverAudio,
  creerGeneration,
  etatGeneration,
  listerVoix,
  soldeCredits,
  voixOffConfiguree,
} from "./voixoff";
import { FOURNISSEURS_VOIX, type FournisseurVoix } from "../src/voixOff";
import {
  ErreurStockage,
  appareilConnu,
  ecrireProjetEspace,
  empreinte,
  lireProjetEspace,
  listerProjetsEspace,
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

      // Voix off AI33PRO / OpenSpeaker. La clé reste sur le serveur : ces
      // routes sont la seule porte de l'éditeur vers le service.
      if (url.pathname === "/api/voix-off/etat" && m === "GET") {
        const configure = voixOffConfiguree();
        send(res, 200, {
          configure,
          message: configure ? "" : MESSAGE_CLE_MANQUANTE,
          fournisseurs: FOURNISSEURS_VOIX,
        });
        return;
      }

      if (url.pathname.startsWith("/api/voix-off/")) {
        if (!voixOffConfiguree()) {
          throw new HttpError(503, MESSAGE_CLE_MANQUANTE, "cle_manquante");
        }
        const cle = String(req.headers["x-montage-cle"] ?? "");
        if (!(await appareilConnu(cle))) {
          throw new HttpError(401, "Appareil non appairé.", "appareil_inconnu");
        }
        if (url.pathname === "/api/voix-off/voix" && m === "GET") {
          const fournisseur = (url.searchParams.get("fournisseur") || "edge") as FournisseurVoix;
          if (!FOURNISSEURS_VOIX.some((f) => f.id === fournisseur)) {
            throw new HttpError(400, "Fournisseur de voix inconnu.");
          }
          const langueBrute = url.searchParams.get("langue") || "";
          const resultat = await listerVoix({
            fournisseur,
            recherche: url.searchParams.get("recherche") || undefined,
            langue: langueBrute === "fr" || langueBrute === "ht" ? langueBrute : undefined,
            page: Number(url.searchParams.get("page") || 1),
          });
          send(res, 200, resultat);
          return;
        }
        if (url.pathname === "/api/voix-off/credits" && m === "GET") {
          send(res, 200, { credits: await soldeCredits() });
          return;
        }
        if (url.pathname === "/api/voix-off/generer" && m === "POST") {
          const body = await readJson(req);
          const resultat = await creerGeneration({
            texte: String(body.texte ?? ""),
            voixId: String(body.voixId ?? ""),
            vitesse: Number(body.vitesse ?? 1),
          });
          send(res, 200, resultat);
          return;
        }
        if (url.pathname === "/api/voix-off/tache" && m === "GET") {
          const tacheId = url.searchParams.get("tache") || "";
          if (!tacheId) throw new HttpError(400, "Numéro de tâche manquant.");
          const etat = await etatGeneration(tacheId);
          if (etat.etat !== "termine") {
            send(res, 200, etat);
            return;
          }
          const audio = await conserverAudio(etat.audioUrl);
          send(res, 200, {
            etat: "termine",
            url: audio.url,
            duree: audio.duree || etat.duree,
            conserve: audio.conserve,
            note: audio.note,
          });
          return;
        }
      }

      // Liste des projets de l'espace de cet appareil, pour l'accueil de
      // l'éditeur : les projets créés par une IA en MCP y apparaissent à
      // côté de ceux du téléphone. Même code d'appareil que ci-dessous,
      // même navigateur égale même espace.
      if (url.pathname === "/api/projets" && m === "GET") {
        const cle = String(req.headers["x-montage-cle"] ?? "");
        if (!/^[a-f0-9]{64}$/.test(cle)) {
          throw new HttpError(401, "Code d'appareil requis.", "appareil_inconnu");
        }
        send(res, 200, { projets: await listerProjetsEspace(empreinte(cle)) });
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
      if (e instanceof ErreurVoixOff) {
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
