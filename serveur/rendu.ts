import { createHmac, timingSafeEqual } from "node:crypto";
import type { Projet } from "../src/projet";

const PROPRIO = "Maxesca2325";
const DEPOT = "montage-rendu";
const WORKFLOW = "rendu-projet.yml";

export class ErreurRendu extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

function jetonGithub(): string {
  const t = process.env.GITHUB_TOKEN || "";
  if (!t) {
    throw new ErreurRendu(
      503,
      "cle_github",
      "Le secret GITHUB_TOKEN manque dans les réglages Vercel pour lancer le rendu.",
    );
  }
  return t;
}

async function ghFetch(chemin: string, init: RequestInit = {}): Promise<Response> {
  const t = jetonGithub();
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${t}`);
  headers.set("accept", headers.get("accept") || "application/vnd.github+json");
  headers.set("x-github-api-version", "2022-11-28");
  headers.set("user-agent", "montage-editeur");
  return fetch(`https://api.github.com/repos/${PROPRIO}/${DEPOT}${chemin}`, {
    ...init,
    headers,
    signal: init.signal ?? AbortSignal.timeout(20000),
  });
}

export async function lancerRendu(projet: Projet): Promise<{ ok: true; depuis: string }> {
  const depuis = new Date().toISOString();
  const r = await ghFetch(`/actions/workflows/${WORKFLOW}/dispatches`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ref: "main",
      inputs: {
        projet: JSON.stringify(projet),
      },
    }),
  });
  if (r.status !== 204 && !r.ok) {
    const txt = await r.text().catch(() => "");
    throw new ErreurRendu(
      502,
      "github_dispatch",
      `GitHub a refusé de lancer le rendu (${r.status}) : ${txt || "vérifie les droits Actions du jeton"}.`,
    );
  }
  return { ok: true, depuis };
}

export type StatutRendu = {
  etat: "en_attente" | "en_cours" | "termine" | "echec";
  conclusion: string | null;
  runId?: number;
  runNumber?: number;
  runUrl?: string;
  releaseUrl?: string;
  nomRelease?: string;
  assetId?: number;
  taille?: number;
  mp4Url?: string;
};

type GhRun = {
  id: number;
  run_number: number;
  status: string;
  conclusion: string | null;
  html_url: string;
  created_at: string;
};

type GhRelease = {
  html_url: string;
  name: string;
  assets: { id: number; name: string; size: number }[];
};

function cleSignature(): string {
  return process.env.GITHUB_TOKEN || process.env.SUPABASE_SERVICE_ROLE_KEY || "montage-rendu";
}

export function signerLienAsset(assetId: number, publicUrl: string): string {
  const exp = Math.floor(Date.now() / 1000) + 900;
  const sig = createHmac("sha256", cleSignature()).update(`${assetId}:${exp}`).digest("hex").slice(0, 32);
  return `${publicUrl}/api/rendu/telecharger?asset=${assetId}&exp=${exp}&sig=${sig}`;
}

export function verifierLienAsset(assetId: number, exp: number, sig: string): boolean {
  if (!Number.isInteger(assetId) || !Number.isInteger(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  if (!/^[a-f0-9]{32}$/.test(sig)) return false;
  const attendu = createHmac("sha256", cleSignature()).update(`${assetId}:${exp}`).digest("hex").slice(0, 32);
  return timingSafeEqual(Buffer.from(sig), Buffer.from(attendu));
}

export async function statutRendu(
  depuisIso: string,
  publicUrl: string,
): Promise<StatutRendu> {
  const r = await ghFetch(`/actions/workflows/${WORKFLOW}/runs?event=workflow_dispatch&per_page=8`);
  if (!r.ok) {
    throw new ErreurRendu(502, "github_runs", `Impossible de lire les rendus GitHub (${r.status}).`);
  }
  const d = (await r.json()) as { workflow_runs?: GhRun[] };
  const t0 = Date.parse(depuisIso) - 15000;
  const runs = (d.workflow_runs ?? []).filter((x) => Date.parse(x.created_at) >= t0);
  const run = runs[runs.length - 1] ?? runs[0];
  if (!run) {
    return { etat: "en_attente", conclusion: null };
  }

  if (run.status !== "completed") {
    return {
      etat: run.status === "in_progress" ? "en_cours" : "en_attente",
      conclusion: null,
      runId: run.id,
      runNumber: run.run_number,
      runUrl: run.html_url,
    };
  }

  if (run.conclusion !== "success") {
    return {
      etat: "echec",
      conclusion: run.conclusion,
      runId: run.id,
      runNumber: run.run_number,
      runUrl: run.html_url,
    };
  }

  const rel = await ghFetch(`/releases/tags/video-${run.run_number}`);
  if (!rel.ok) {
    return {
      etat: "termine",
      conclusion: run.conclusion,
      runId: run.id,
      runNumber: run.run_number,
      runUrl: run.html_url,
    };
  }
  const release = (await rel.json()) as GhRelease;
  const mp4 = release.assets.find((a) => a.name.endsWith(".mp4"));
  const mp4Url = mp4 ? signerLienAsset(mp4.id, publicUrl) : undefined;

  return {
    etat: "termine",
    conclusion: run.conclusion,
    runId: run.id,
    runNumber: run.run_number,
    runUrl: run.html_url,
    releaseUrl: release.html_url,
    nomRelease: release.name,
    assetId: mp4?.id,
    taille: mp4?.size,
    mp4Url,
  };
}

export async function lienTelechargementMp4(assetId: number): Promise<string> {
  if (!Number.isInteger(assetId) || assetId <= 0) {
    throw new ErreurRendu(400, "asset_invalide", "Identifiant de fichier invalide.");
  }
  const r = await ghFetch(`/releases/assets/${assetId}`, {
    headers: { accept: "application/octet-stream" },
    redirect: "manual",
  });
  const loc = r.headers.get("location");
  if (!loc) {
    throw new ErreurRendu(404, "asset_introuvable", "Lien de téléchargement introuvable.");
  }
  return loc;
}
