import type { Projet } from "../../src/projet";
import type { FicheServeur } from "../../src/projetsAccueil";
import { assurerAppairage, codeAppareil } from "./stockage";

export type StatutRendu = {
  etat: "en_attente" | "en_cours" | "termine" | "echec";
  conclusion: string | null;
  runId?: number;
  runNumber?: number;
  runUrl?: string;
  releaseUrl?: string;
  nomRelease?: string;
  taille?: number;
  mp4Url?: string;
};

async function reqApi<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("x-montage-cle", codeAppareil());
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const r = await fetch(url, { ...init, headers });
  const d = (await r.json().catch(() => ({}))) as T & { message?: string; erreur?: string };
  if (!r.ok) {
    throw new Error(d.message ?? d.erreur ?? `Erreur ${r.status}`);
  }
  return d;
}

export async function lancerRendu(projet: Projet): Promise<{ ok: true; depuis: string }> {
  await assurerAppairage();
  return reqApi<{ ok: true; depuis: string }>("/api/rendu/lancer", {
    method: "POST",
    body: JSON.stringify({ projet }),
  });
}

export async function statutRendu(depuis: string): Promise<StatutRendu> {
  return reqApi<StatutRendu>(`/api/rendu/statut?depuis=${encodeURIComponent(depuis)}`);
}

export async function chargerProjetDistant(id: string): Promise<{ id: string; modifieLe?: string; projet: Projet } | null> {
  try {
    return await reqApi<{ id: string; modifieLe?: string; projet: Projet }>(`/api/projets/${encodeURIComponent(id)}`);
  } catch {
    return null;
  }
}

/**
 * Projets de l'espace serveur de cet appareil, créés par une IA en MCP ou
 * ouverts par un lien. Sans code d'appareil sur ce navigateur, il n'y a pas
 * d'espace à lire : liste vide, sans créer de code au passage.
 */
export async function listerProjetsDistants(): Promise<FicheServeur[]> {
  const cle = localStorage.getItem("montage-cle") ?? "";
  if (!/^[a-f0-9]{64}$/.test(cle)) return [];
  const d = await reqApi<{ projets: FicheServeur[] }>("/api/projets");
  return Array.isArray(d.projets) ? d.projets : [];
}

export async function sauverProjetDistant(id: string, projet: Projet): Promise<void> {
  await reqApi(`/api/projets/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify({ projet }),
  }).catch(() => undefined);
}
