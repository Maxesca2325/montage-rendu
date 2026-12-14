// montage-transcription : transcrit un son ou une vidéo de l'espace montage-rushs avec Groq
// (Whisper Large v3 Turbo) et renvoie chaque mot avec son minutage, pour les sous-titres mot par mot.
//   POST {"chemin": "rushs/...", "langue"?: "fr" | "ht"}  (en-tête x-montage-cle, comme montage-media)
// La clé Groq est un secret de la fonction, nommé GROQ_API_KEY, que Max ajoute lui-même dans
// Supabase (Edge Functions, Secrets). Sans elle, la fonction le dit clairement.
// Déployée sans vérification JWT : le code d'appareil décide.
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const BUCKET = "montage-rushs";
const CONFIG = "config/cles.json";
const ORIGINES = new Set(["https://montage-editeur.vercel.app", "http://localhost:5173"]);

const entetes = (origine: string | null) => ({
  "access-control-allow-origin": origine && ORIGINES.has(origine) ? origine : "https://montage-editeur.vercel.app",
  "access-control-allow-headers": "content-type, x-montage-cle",
  "access-control-allow-methods": "POST, OPTIONS",
  vary: "origin",
});

const empreinte = async (cle: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(cle))))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

async function lireCles(): Promise<string[]> {
  const { data } = await sb.storage.from(BUCKET).download(CONFIG);
  if (!data) return [];
  try {
    const l = JSON.parse(await data.text());
    return Array.isArray(l) ? l : [];
  } catch {
    return [];
  }
}

Deno.serve(async (req) => {
  const h = entetes(req.headers.get("origin"));
  const repondre = (corps: unknown, status = 200) =>
    new Response(JSON.stringify(corps), { status, headers: { ...h, "content-type": "application/json" } });
  if (req.method === "OPTIONS") return new Response(null, { headers: h });
  if (req.method !== "POST") return repondre({ erreur: "méthode" }, 405);

  const cle = req.headers.get("x-montage-cle") ?? "";
  if (!/^[a-f0-9]{64}$/.test(cle) || !(await lireCles()).includes(await empreinte(cle))) {
    return repondre({ erreur: "appareil_inconnu" }, 401);
  }
  const groq = Deno.env.get("GROQ_API_KEY");
  if (!groq) {
    return repondre({ erreur: "cle_groq", message: "La clé Groq n'est pas encore ajoutée dans Supabase (secret GROQ_API_KEY)." }, 503);
  }

  const corps = await req.json().catch(() => ({}));
  const chemin = String(corps.chemin ?? "");
  if (!/^rushs\/[\w.-]+$/.test(chemin)) return repondre({ erreur: "chemin" }, 400);
  const langue = corps.langue === "ht" ? "ht" : corps.langue === "fr" ? "fr" : undefined;

  const { data: fichier, error } = await sb.storage.from(BUCKET).download(chemin);
  if (error || !fichier) return repondre({ erreur: "fichier", message: "Fichier introuvable dans ton espace." }, 404);

  const form = new FormData();
  form.append("file", fichier, chemin.split("/").pop());
  form.append("model", "whisper-large-v3-turbo");
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  if (langue) form.append("language", langue);
  const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { authorization: `Bearer ${groq}` },
    body: form,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) return repondre({ erreur: "groq", message: d?.error?.message ?? `Groq a répondu ${r.status}.` }, 502);
  const mots = (d.words ?? []).map((m: { word: string; start: number; end: number }) => ({
    mot: String(m.word).trim(),
    debut: m.start,
    fin: m.end,
  }));
  return repondre({ texte: d.text ?? "", langue: d.language ?? langue ?? null, mots });
});
