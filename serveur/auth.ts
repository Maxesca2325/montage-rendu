import type { IncomingMessage, ServerResponse } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import {
  ecrireJson,
  empreinte,
  lireJson,
  nouveauSecret,
  supprimerObjet,
} from "./stockage";

class OAuthError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c]!,
  );

const BROWSER_KEY = "montage-cle";

function sendJson(
  res: ServerResponse,
  status: number,
  data: unknown,
  extra: Record<string, string> = {},
) {
  res.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "authorization, content-type, mcp-protocol-version",
    ...extra,
  });
  res.end(JSON.stringify(data));
}

function sendPage(
  res: ServerResponse,
  status: number,
  title: string,
  body: string,
  script = "",
) {
  const nonce = randomBytes(12).toString("base64");
  res.writeHead(status, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "content-security-policy": `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'`,
  });
  res.end(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><style>
body{margin:0;font:16px/1.5 system-ui,-apple-system,sans-serif;background:#f4f2ee;color:#1d1b18;display:flex;min-height:100vh;align-items:center;justify-content:center}
main{background:#fff;border-radius:16px;padding:28px;max-width:420px;width:calc(100% - 32px);box-shadow:0 2px 24px rgba(0,0,0,.06)}
h1{font-size:22px;margin:0 0 8px}p{margin:8px 0;color:#4a463f}.small{font-size:14px;color:#77716a}
button{display:block;width:100%;box-sizing:border-box;margin-top:12px;padding:13px;border-radius:10px;border:1px solid #d8d3cb;background:#fff;font:inherit;font-weight:600;cursor:pointer;text-align:center;color:#1d1b18}
button.primary{background:#1d1b18;color:#fff;border-color:#1d1b18}[hidden]{display:none!important}
</style></head><body><main>${body}</main>${script ? `<script nonce="${nonce}">${script}</script>` : ""}</body></html>`);
}

async function readForm(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 64 * 1024) throw new OAuthError(413, "invalid_request", "Body too large");
    chunks.push(c as Buffer);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (String(req.headers["content-type"] ?? "").includes("application/json")) {
    try {
      const j = JSON.parse(raw || "{}");
      return typeof j === "object" && j ? (j as Record<string, unknown>) : {};
    } catch {
      throw new OAuthError(400, "invalid_request", "Invalid JSON");
    }
  }
  return Object.fromEntries(new URLSearchParams(raw));
}

export function allowedRedirect(uri: string) {
  let u: URL;
  try {
    u = new URL(uri);
  } catch {
    return false;
  }
  if (u.hash) return false;
  if (u.protocol === "https:") return true;
  if (u.protocol === "http:") return ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  return (
    /^[a-z][a-z0-9+.-]*:$/.test(u.protocol) &&
    !["javascript:", "data:", "file:", "vbscript:", "blob:", "about:"].includes(u.protocol)
  );
}

type OAuthClient = {
  client_id: string;
  client_name: string;
  redirect_uris: string[];
  created_at: number;
};

type OAuthCode = {
  code: string;
  client_id: string;
  redirect_uri: string;
  code_challenge: string;
  workspace_hash: string;
  expires_at: number;
};

type OAuthToken = {
  workspace_hash: string;
  client_id: string;
  expires_at: number;
  refresh_expires_at: number;
};

const clientPath = (id: string) => `mcp/oauth/clients/${id}.json`;
const codePath = (code: string) => `mcp/oauth/codes/${empreinte(code)}.json`;
const tokenPath = (tok: string) => `mcp/oauth/tokens/${empreinte(tok)}.json`;
const refreshPath = (rt: string) => `mcp/oauth/refresh/${empreinte(rt)}.json`;

const pkceS256 = (verifier: string) =>
  createHash("sha256").update(verifier).digest("base64url");

export async function resoudreTokenMcp(token: string | null): Promise<{ espace: string } | null> {
  if (!token) return null;
  if (/^[a-f0-9]{64}$/.test(token)) {
    return { espace: empreinte(token) };
  }
  const rec = await lireJson<OAuthToken>(tokenPath(token));
  if (!rec || rec.expires_at < Date.now()) return null;
  return { espace: rec.workspace_hash };
}

export function createAuth(publicUrl: string) {
  const resource = `${publicUrl}/mcp`;

  const protectedResource = {
    resource,
    authorization_servers: [publicUrl],
    scopes_supported: ["montage"],
    bearer_methods_supported: ["header"],
    resource_name: "Studio Montage",
  };

  const authServer = {
    issuer: publicUrl,
    authorization_endpoint: `${publicUrl}/oauth/authorize`,
    token_endpoint: `${publicUrl}/oauth/token`,
    registration_endpoint: `${publicUrl}/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: ["montage"],
  };

  const challenge = `Bearer resource_metadata="${publicUrl}/.well-known/oauth-protected-resource/mcp"`;

  async function register(req: IncomingMessage, res: ServerResponse) {
    const body = z
      .object({
        client_name: z.string().max(200).optional(),
        redirect_uris: z.array(z.string().max(2000)).min(1).max(10),
      })
      .safeParse(await readForm(req));
    if (!body.success) {
      throw new OAuthError(400, "invalid_client_metadata", "redirect_uris is required");
    }
    const bad = body.data.redirect_uris.find((u) => !allowedRedirect(u));
    if (bad) {
      throw new OAuthError(400, "invalid_redirect_uri", `Redirect URI not allowed: ${bad}`);
    }
    const client_id = `mc_${nouveauSecret(12)}`;
    const client_name = body.data.client_name?.trim() || "Une IA";
    const rec: OAuthClient = {
      client_id,
      client_name,
      redirect_uris: body.data.redirect_uris,
      created_at: Math.floor(Date.now() / 1000),
    };
    await ecrireJson(clientPath(client_id), rec);
    sendJson(res, 201, {
      client_id,
      client_name,
      redirect_uris: rec.redirect_uris,
      client_id_issued_at: rec.created_at,
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    });
  }

  const AuthorizeQuery = z.object({
    response_type: z.literal("code"),
    client_id: z.string().max(100),
    redirect_uri: z.string().max(2000),
    code_challenge: z.string().regex(/^[\w-]{43,128}$/),
    code_challenge_method: z.literal("S256"),
    state: z.string().max(2000).optional(),
    scope: z.string().max(200).optional(),
    resource: z.string().max(2000).optional(),
  });

  async function lireClient(id: string) {
    if (!/^mc_[a-f0-9]{24}$/.test(id)) return null;
    return lireJson<OAuthClient>(clientPath(id));
  }

  function errorPage(res: ServerResponse, message: string) {
    sendPage(
      res,
      400,
      "Studio Montage",
      `<h1>Connexion impossible</h1><p>${esc(message)}</p><p class="small">Retourne dans ton IA et ajoute à nouveau ce serveur.</p>`,
    );
  }

  async function authorizePage(res: ServerResponse, url: URL) {
    const q = AuthorizeQuery.safeParse(Object.fromEntries(url.searchParams));
    if (!q.success) {
      return errorPage(res, "La demande de ton IA est incomplète (code_challenge S256 requis).");
    }
    const c = await lireClient(q.data.client_id);
    if (!c || !c.redirect_uris.includes(q.data.redirect_uri)) {
      return errorPage(res, "Cette IA n'est pas enregistrée, ou l'adresse de retour ne correspond pas.");
    }
    if (q.data.resource && q.data.resource.replace(/\/$/, "") !== resource) {
      return errorPage(res, "Cette demande vise un autre serveur.");
    }
    const back = new URL(q.data.redirect_uri);
    const hidden = (["client_id", "redirect_uri", "code_challenge", "state"] as const)
      .map((k) =>
        q.data[k] === undefined
          ? ""
          : `<input type="hidden" name="${k}" value="${esc(q.data[k]!)}">`,
      )
      .join("");

    sendPage(
      res,
      200,
      "Brancher Studio Montage",
      `
<h1>${esc(c.client_name)} veut utiliser ton studio vidéo</h1>
<form method="post" action="/oauth/authorize">${hidden}<input type="hidden" name="key" id="key">
<p id="has" hidden>Il travaillera dans l'espace privé de cet appareil. Tes vidéos et projets restent privés.</p>
<p id="none">Un espace privé sera créé sans inscription. Seuls toi et les IA que tu branches y ont accès.</p>
<button class="primary" type="submit" name="decision" value="allow">Continuer</button>
<button type="submit" name="decision" value="fresh" id="fresh" hidden>Utiliser un nouvel espace vide</button>
<button type="submit" name="decision" value="deny">Refuser</button>
</form>
<p class="small">Tu reviendras ensuite sur ${esc(back.protocol === "https:" ? back.host : `${back.protocol}//${back.host}`)}.</p>`,
      `
var k=null;try{k=localStorage.getItem(${JSON.stringify(BROWSER_KEY)})}catch(e){}
if(k){document.getElementById('key').value=k;document.getElementById('has').hidden=false;document.getElementById('none').hidden=true;document.getElementById('fresh').hidden=false}
document.getElementById('fresh').addEventListener('click',function(){document.getElementById('key').value=''});`,
    );
  }

  async function authorizeSubmit(req: IncomingMessage, res: ServerResponse) {
    const f = await readForm(req);
    const client_id = typeof f.client_id === "string" ? f.client_id : "";
    const redirect_uri = typeof f.redirect_uri === "string" ? f.redirect_uri : "";
    const c = client_id ? await lireClient(client_id) : null;
    if (!c || !redirect_uri || !c.redirect_uris.includes(redirect_uri)) {
      return errorPage(res, "Demande invalide.");
    }
    const back = new URL(redirect_uri);
    if (typeof f.state === "string" && f.state) back.searchParams.set("state", f.state);
    back.searchParams.set("iss", publicUrl);

    if (f.decision !== "allow" && f.decision !== "fresh") {
      back.searchParams.set("error", "access_denied");
    } else {
      const code_challenge = typeof f.code_challenge === "string" ? f.code_challenge : "";
      if (!/^[\w-]{43,128}$/.test(code_challenge)) {
        return errorPage(res, "Demande invalide.");
      }
      const key =
        f.decision === "allow" && typeof f.key === "string" && /^[a-f0-9]{64}$/.test(f.key)
          ? f.key
          : nouveauSecret(32);
      const workspace_hash = empreinte(key);
      const code = nouveauSecret(24);
      const rec: OAuthCode = {
        code,
        client_id: c.client_id,
        redirect_uri,
        code_challenge,
        workspace_hash,
        expires_at: Date.now() + 10 * 60 * 1000,
      };
      await ecrireJson(codePath(code), rec);
      back.searchParams.set("code", code);
    }

    res.writeHead(302, { location: back.toString(), "cache-control": "no-store" });
    res.end();
  }

  async function issueTokens(workspace_hash: string, client_id: string) {
    const access_token = `mt_${nouveauSecret(24)}`;
    const refresh_token = `mr_${nouveauSecret(24)}`;
    const expires_in = 3600;
    const tok: OAuthToken = {
      workspace_hash,
      client_id,
      expires_at: Date.now() + expires_in * 1000,
      refresh_expires_at: Date.now() + 30 * 24 * 3600 * 1000,
    };
    await Promise.all([
      ecrireJson(tokenPath(access_token), tok),
      ecrireJson(refreshPath(refresh_token), tok),
    ]);
    return {
      access_token,
      token_type: "Bearer",
      expires_in,
      refresh_token,
      scope: "montage",
    };
  }

  async function token(req: IncomingMessage, res: ServerResponse) {
    const f = await readForm(req);
    const grant = String(f.grant_type ?? "");
    const client_id = String(f.client_id ?? "");

    if (grant === "authorization_code") {
      const code = String(f.code ?? "");
      const redirect_uri = String(f.redirect_uri ?? "");
      const code_verifier = String(f.code_verifier ?? "");
      const rec = code ? await lireJson<OAuthCode>(codePath(code)) : null;
      if (
        !rec ||
        rec.expires_at < Date.now() ||
        rec.client_id !== client_id ||
        rec.redirect_uri !== redirect_uri ||
        pkceS256(code_verifier) !== rec.code_challenge
      ) {
        throw new OAuthError(400, "invalid_grant", "Code invalid or expired");
      }
      await supprimerObjet(codePath(code));
      sendJson(res, 200, await issueTokens(rec.workspace_hash, client_id));
      return;
    }

    if (grant === "refresh_token") {
      const rt = String(f.refresh_token ?? "");
      const rec = rt ? await lireJson<OAuthToken>(refreshPath(rt)) : null;
      if (!rec || rec.refresh_expires_at < Date.now() || rec.client_id !== client_id) {
        throw new OAuthError(400, "invalid_grant", "Refresh token invalid or expired");
      }
      await supprimerObjet(refreshPath(rt));
      sendJson(res, 200, await issueTokens(rec.workspace_hash, client_id));
      return;
    }

    throw new OAuthError(400, "unsupported_grant_type", "Use authorization_code or refresh_token");
  }

  async function handle(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
    const p = url.pathname;
    const m = req.method;
    try {
      if (m === "OPTIONS" && (p.startsWith("/.well-known/") || p.startsWith("/oauth/") || p === "/mcp")) {
        res.writeHead(204, {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-allow-headers": "authorization, content-type, mcp-protocol-version",
          "access-control-max-age": "86400",
        });
        res.end();
        return true;
      }
      if (m === "GET" && (p === "/.well-known/oauth-protected-resource" || p === "/.well-known/oauth-protected-resource/mcp")) {
        sendJson(res, 200, protectedResource);
        return true;
      }
      if (
        m === "GET" &&
        (p === "/.well-known/oauth-authorization-server" ||
          p === "/.well-known/oauth-authorization-server/mcp" ||
          p === "/.well-known/openid-configuration")
      ) {
        sendJson(res, 200, authServer);
        return true;
      }
      if (p === "/oauth/register" && m === "POST") {
        await register(req, res);
        return true;
      }
      if (p === "/oauth/authorize" && m === "GET") {
        await authorizePage(res, url);
        return true;
      }
      if (p === "/oauth/authorize" && m === "POST") {
        await authorizeSubmit(req, res);
        return true;
      }
      if (p === "/oauth/token" && m === "POST") {
        await token(req, res);
        return true;
      }
      return false;
    } catch (e) {
      if (e instanceof OAuthError) {
        sendJson(res, e.status, { error: e.code, error_description: e.message });
        return true;
      }
      throw e;
    }
  }

  return { handle, challenge };
}
