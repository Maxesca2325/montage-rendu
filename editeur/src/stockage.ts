// Envoi des vidéos, photos et sons depuis le téléphone vers l'espace privé montage-rushs.
// Chaque appareil a son code, gardé sur l'appareil. Le premier appareil s'appaire tout seul ;
// un autre appareil reprend le même code (Projet > Code de l'appareil).

const API = "https://qtbkxxgaxzijyhjqyorc.supabase.co/functions/v1/montage-media";
const CLE = "montage-cle";
const APPAIRE = "montage-appaire";

const nouveauCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");

export const codeAppareil = () => {
  let c = localStorage.getItem(CLE);
  if (!c || !/^[a-f0-9]{64}$/.test(c)) {
    c = nouveauCode();
    localStorage.setItem(CLE, c);
    localStorage.removeItem(APPAIRE);
  }
  return c;
};

const appeler = async <T>(route: string, corps: unknown = {}): Promise<T> => {
  const r = await fetch(`${API}/${route}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-montage-cle": codeAppareil() },
    body: JSON.stringify(corps),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.message ?? d.erreur ?? `Erreur ${r.status}`), { code: d.erreur });
  return d as T;
};

/** Appaire cet appareil la première fois. Lève « deja_appaire » si un autre appareil l'est déjà. */
export const assurerAppairage = async () => {
  if (localStorage.getItem(APPAIRE) === "1") return;
  await appeler("appairer", { cle: codeAppareil() });
  localStorage.setItem(APPAIRE, "1");
};

/** Reprend le code d'un autre appareil déjà appairé, et vérifie qu'il marche. */
export const utiliserCode = async (code: string) => {
  const c = code.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(c)) throw new Error("Ce code n'a pas la bonne forme.");
  const ancien = localStorage.getItem(CLE);
  localStorage.setItem(CLE, c);
  try {
    await appeler("place");
    localStorage.setItem(APPAIRE, "1");
  } catch (e) {
    if (ancien) localStorage.setItem(CLE, ancien);
    throw e;
  }
};

export const oublierAppareil = async () => {
  await appeler("oublier");
  localStorage.removeItem(CLE);
  localStorage.removeItem(APPAIRE);
};

export const estAppaire = () => localStorage.getItem(APPAIRE) === "1";

export const place = () => appeler<{ utilisee: number; limite: number }>("place");

/** Envoie un fichier et rend un lien de lecture valable un an. */
export const envoyerFichier = async (fichier: File, progression: (part: number) => void): Promise<string> => {
  await assurerAppairage();
  const { chemin, urlEnvoi } = await appeler<{ chemin: string; urlEnvoi: string }>("envoi", {
    nom: fichier.name,
    mime: fichier.type,
    taille: fichier.size,
  });
  await new Promise<void>((ok, echec) => {
    const x = new XMLHttpRequest();
    x.open("PUT", urlEnvoi);
    x.setRequestHeader("content-type", fichier.type);
    x.setRequestHeader("x-upsert", "false");
    x.upload.onprogress = (e) => e.lengthComputable && progression(e.loaded / e.total);
    x.onload = () => (x.status < 300 ? ok() : echec(new Error(`L'envoi a échoué (${x.status}).`)));
    x.onerror = () => echec(new Error("L'envoi a échoué : vérifie ta connexion."));
    x.send(fichier);
  });
  const { url } = await appeler<{ url: string }>("lien", { chemin });
  return url;
};

/** Durée d'une vidéo ou d'un son sur l'appareil, en secondes (null si inconnue). */
export const dureeMedia = (fichier: File) =>
  new Promise<number | null>((ok) => {
    if (!/^(video|audio)\//.test(fichier.type)) return ok(null);
    const el = document.createElement(fichier.type.startsWith("video") ? "video" : "audio");
    const url = URL.createObjectURL(fichier);
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      ok(Number.isFinite(el.duration) ? el.duration : null);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      ok(null);
    };
    el.src = url;
  });
