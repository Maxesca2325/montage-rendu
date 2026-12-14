import { createHash, randomBytes } from "node:crypto";
import { dureeTotale, verifierProjet, type Projet } from "../src/projet";

const BUCKET = "montage-rushs";
const SUPABASE_URL_DEFAUT = "https://qtbkxxgaxzijyhjqyorc.supabase.co";

export class ErreurStockage extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const empreinte = (cle: string) =>
  createHash("sha256").update(cle).digest("hex");

export const nouveauSecret = (octets = 32) =>
  randomBytes(octets).toString("hex");

function configSupabase() {
  const url = (process.env.SUPABASE_URL || SUPABASE_URL_DEFAUT).replace(/\/$/, "");
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!cle) {
    throw new ErreurStockage(
      503,
      "Le secret SUPABASE_SERVICE_ROLE_KEY manque dans les réglages Vercel.",
    );
  }
  return { url, cle };
}

async function sbFetch(
  cheminApi: string,
  init: RequestInit = {},
): Promise<Response> {
  const { url, cle } = configSupabase();
  const headers = new Headers(init.headers);
  headers.set("apikey", cle);
  headers.set("authorization", `Bearer ${cle}`);
  return fetch(`${url}${cheminApi}`, {
    ...init,
    headers,
    signal: init.signal ?? AbortSignal.timeout(20000),
  });
}

export async function lireObjet(chemin: string): Promise<string | null> {
  const r = await sbFetch(`/storage/v1/object/${BUCKET}/${chemin}`);
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) {
    throw new ErreurStockage(502, `Stockage indisponible (${r.status}).`);
  }
  return r.text();
}

export async function lireOctets(chemin: string): Promise<Buffer | null> {
  const r = await sbFetch(`/storage/v1/object/${BUCKET}/${chemin}`);
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) {
    throw new ErreurStockage(502, `Stockage indisponible (${r.status}).`);
  }
  return Buffer.from(await r.arrayBuffer());
}

export async function lireJson<T>(chemin: string): Promise<T | null> {
  const txt = await lireObjet(chemin);
  if (!txt) return null;
  try {
    return JSON.parse(txt) as T;
  } catch {
    return null;
  }
}

export async function ecrireJson(chemin: string, valeur: unknown): Promise<void> {
  const r = await sbFetch(`/storage/v1/object/${BUCKET}/${chemin}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-upsert": "true",
    },
    body: JSON.stringify(valeur),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    throw new ErreurStockage(502, `Impossible d'enregistrer (${r.status}) : ${t}`);
  }
}

/** Ecrit un fichier binaire dans le bucket, par exemple une voix off générée. */
export async function ecrireOctets(chemin: string, octets: Buffer, type: string): Promise<void> {
  const r = await sbFetch(`/storage/v1/object/${BUCKET}/${chemin}`, {
    method: "POST",
    headers: { "content-type": type, "x-upsert": "true" },
    body: new Uint8Array(octets),
    signal: AbortSignal.timeout(60000),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    throw new ErreurStockage(502, `Impossible d'enregistrer le fichier (${r.status}) : ${t}`);
  }
}

export async function supprimerObjet(chemin: string): Promise<void> {
  await sbFetch(`/storage/v1/object/${BUCKET}`, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prefixes: [chemin] }),
  });
}

export async function listerPrefixe(prefixe: string): Promise<
  { name: string; id?: string; created_at?: string; updated_at?: string; metadata?: Record<string, unknown> }[]
> {
  const r = await sbFetch(`/storage/v1/object/list/${BUCKET}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      prefix: prefixe,
      limit: 200,
      offset: 0,
      sortBy: { column: "updated_at", order: "desc" },
    }),
  });
  if (!r.ok) return [];
  const data = (await r.json().catch(() => [])) as unknown;
  return Array.isArray(data) ? data : [];
}

export async function lienSigneLecture(chemin: string, secondes = 365 * 24 * 3600): Promise<string> {
  const { url } = configSupabase();
  const r = await sbFetch(`/storage/v1/object/sign/${BUCKET}/${chemin}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ expiresIn: secondes }),
  });
  const d = (await r.json().catch(() => ({}))) as { signedURL?: string; error?: string };
  if (!r.ok || !d.signedURL) {
    throw new ErreurStockage(404, d.error ?? "Fichier introuvable dans le stockage.");
  }
  return d.signedURL.startsWith("http") ? d.signedURL : `${url}/storage/v1${d.signedURL}`;
}

export async function appareilConnu(cle: string): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/.test(cle)) return false;
  const cles = await lireJson<string[]>("config/cles.json");
  if (!Array.isArray(cles)) return false;
  return cles.includes(empreinte(cle));
}

export type ProjetEnregistre = {
  id: string;
  modifieLe: string;
  projet: Projet;
};

const idValide = (id: string) => /^[a-zA-Z0-9_-]{1,80}$/.test(id);

export async function listerProjetsEspace(espace: string): Promise<{ id: string; titre: string; format: string; modifieLe: string; plans: number; duree: number }[]> {
  const items = await listerPrefixe(`mcp/espaces/${espace}/projets`);
  const out: { id: string; titre: string; format: string; modifieLe: string; plans: number; duree: number }[] = [];
  for (const item of items) {
    if (!item.name.endsWith(".json")) continue;
    const id = item.name.slice(0, -5);
    const rec = await lireJson<ProjetEnregistre>(`mcp/espaces/${espace}/projets/${item.name}`);
    if (rec?.projet) {
      out.push({
        id,
        titre: rec.projet.titre,
        format: rec.projet.format,
        modifieLe: rec.modifieLe,
        plans: rec.projet.plans.length,
        duree: dureeTotale(rec.projet),
      });
    }
  }
  return out.sort((a, b) => b.modifieLe.localeCompare(a.modifieLe));
}

export async function lireProjetEspace(espace: string, id: string): Promise<ProjetEnregistre | null> {
  if (!idValide(id)) return null;
  return lireJson<ProjetEnregistre>(`mcp/espaces/${espace}/projets/${id}.json`);
}

export async function ecrireProjetEspace(espace: string, id: string, projet: Projet): Promise<ProjetEnregistre> {
  if (!idValide(id)) {
    throw new ErreurStockage(400, "Identifiant de projet invalide.");
  }
  const v = verifierProjet(projet);
  if (!v.ok) {
    throw new ErreurStockage(400, v.erreurs.join(" ; "));
  }
  const rec: ProjetEnregistre = {
    id,
    modifieLe: new Date().toISOString(),
    projet: v.projet,
  };
  await ecrireJson(`mcp/espaces/${espace}/projets/${id}.json`, rec);
  return rec;
}
