// montage-media : la seule porte de l'espace privé montage-rushs (projet Supabase de Calque).
// L'éditeur s'appaire une fois avec un code d'appareil ; ensuite chaque appel porte ce code.
//   POST /appairer  {"cle"}                      -> enregistre le premier code (refusé s'il y en a déjà un)
//   POST /envoi     {"nom","mime","taille"}      -> lien signé pour envoyer le fichier (PUT)
//   POST /lien      {"chemin"}                    -> lien de lecture signé, valable un an
//   POST /place                                     -> place utilisée et limite
//   POST /oublier                                   -> retire le code de cet appareil
//   POST /fichiers                                  -> liste des fichiers envoyés (nom, taille, date, type)
//   POST /supprimer {"chemin"}                      -> efface un fichier envoyé, pour de bon
// Déployée sans vérification JWT : le code d'appareil décide.
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const BUCKET = "montage-rushs";
const CONFIG = "config/cles.json";
const LIMITE = 300 * 1024 * 1024; // le reste du stockage gratuit reste à Calque
const MAX_FICHIER = 50 * 1024 * 1024;
const ORIGINES = new Set(["https://montage-editeur.vercel.app", "http://localhost:5173"]);
const TYPES = /^(video\/(mp4|quicktime|webm)|image\/(jpeg|png|webp|heic)|audio\/(mpeg|mp4|aac|x-m4a|wav))$/;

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

async function placeUtilisee(): Promise<number> {
  let total = 0;
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.storage.from(BUCKET).list("rushs", { limit: 1000, offset });
    if (error || !data?.length) break;
    for (const o of data) total += Number(o.metadata?.size ?? 0);
    if (data.length < 1000) break;
  }
  return total;
}

Deno.serve(async (req) => {
  const h = entetes(req.headers.get("origin"));
  const repondre = (corps: unknown, status = 200) =>
    new Response(JSON.stringify(corps), { status, headers: { ...h, "content-type": "application/json" } });
  if (req.method === "OPTIONS") return new Response(null, { headers: h });
  if (req.method !== "POST") return repondre({ erreur: "méthode" }, 405);

  const route = new URL(req.url).pathname.split("/").pop();
  const corps = await req.json().catch(() => ({}));

  if (route === "appairer") {
    const cle = String(corps.cle ?? "");
    if (!/^[a-f0-9]{64}$/.test(cle)) return repondre({ erreur: "code invalide" }, 400);
    const cles = await lireCles();
    const e = await empreinte(cle);
    if (cles.includes(e)) return repondre({ ok: true });
    if (cles.length) return repondre({ erreur: "deja_appaire" }, 409);
    const { error } = await sb.storage
      .from(BUCKET)
      .upload(CONFIG, new Blob([JSON.stringify([e])], { type: "application/json" }), { upsert: true });
    return error ? repondre({ erreur: error.message }, 500) : repondre({ ok: true });
  }

  const cle = req.headers.get("x-montage-cle") ?? "";
  if (!/^[a-f0-9]{64}$/.test(cle) || !(await lireCles()).includes(await empreinte(cle))) {
    return repondre({ erreur: "appareil_inconnu" }, 401);
  }

  if (route === "oublier") {
    const e = await empreinte(cle);
    const reste = (await lireCles()).filter((x) => x !== e);
    const { error } = await sb.storage
      .from(BUCKET)
      .upload(CONFIG, new Blob([JSON.stringify(reste)], { type: "application/json" }), { upsert: true });
    return error ? repondre({ erreur: error.message }, 500) : repondre({ ok: true });
  }

  if (route === "place") return repondre({ utilisee: await placeUtilisee(), limite: LIMITE });

  if (route === "envoi") {
    const mime = String(corps.mime ?? "");
    const taille = Number(corps.taille ?? 0);
    if (!TYPES.test(mime)) return repondre({ erreur: "type", message: "Ce type de fichier n'est pas accepté." }, 400);
    if (!(taille > 0) || taille > MAX_FICHIER)
      return repondre({ erreur: "taille", message: "Le fichier dépasse 50 Mo." }, 400);
    if ((await placeUtilisee()) + taille > LIMITE)
      return repondre({ erreur: "place", message: "L'espace de 300 Mo est plein." }, 400);
    const ext = (String(corps.nom ?? "").match(/\.([a-z0-9]{2,5})$/i)?.[1] ?? mime.split("/")[1]).toLowerCase();
    const chemin = `rushs/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const { data, error } = await sb.storage.from(BUCKET).createSignedUploadUrl(chemin);
    if (error || !data) return repondre({ erreur: error?.message ?? "envoi" }, 500);
    return repondre({ chemin, urlEnvoi: data.signedUrl });
  }

  if (route === "lien") {
    const chemin = String(corps.chemin ?? "");
    if (!/^rushs\/[\w.-]+$/.test(chemin)) return repondre({ erreur: "chemin" }, 400);
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(chemin, 365 * 24 * 3600);
    if (error || !data) return repondre({ erreur: error?.message ?? "lien" }, 404);
    return repondre({ url: data.signedUrl });
  }

  if (route === "fichiers") {
    const fichiers: { chemin: string; taille: number; type: string; date: string }[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await sb.storage.from(BUCKET).list("rushs", { limit: 1000, offset, sortBy: { column: "created_at", order: "desc" } });
      if (error || !data?.length) break;
      for (const o of data) {
        fichiers.push({
          chemin: `rushs/${o.name}`,
          taille: Number(o.metadata?.size ?? 0),
          type: String(o.metadata?.mimetype ?? ""),
          date: String(o.created_at ?? ""),
        });
      }
      if (data.length < 1000) break;
    }
    return repondre({ fichiers, limite: LIMITE });
  }

  if (route === "supprimer") {
    const chemin = String(corps.chemin ?? "");
    if (!/^rushs\/[\w.-]+$/.test(chemin)) return repondre({ erreur: "chemin" }, 400);
    const { error } = await sb.storage.from(BUCKET).remove([chemin]);
    return error ? repondre({ erreur: error.message }, 500) : repondre({ ok: true });
  }

  return repondre({ erreur: "route" }, 404);
});
