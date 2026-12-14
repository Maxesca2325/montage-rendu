import { randomUUID } from "node:crypto";
import {
  API_VOIX_OFF,
  coutEstimeCredits,
  dureeMp3,
  dureeWav,
  idTache,
  nettoyerTache,
  nettoyerVoix,
  recherchesLangue,
  voixParleLangue,
  type EtatTacheVoix,
  type FournisseurVoix,
  type VoixOff,
} from "../src/voixOff";
import { ecrireOctets, lienSigneLecture } from "./stockage";

// Appels au service de voix off AI33PRO, devenu OpenSpeaker, depuis le
// serveur seulement. La clé vit dans la variable AI33PRO_API_KEY de Vercel,
// collée par Max lui-meme. Elle ne passe jamais par le navigateur, le projet
// ni le chat. Chaque generation dépense les credits de son compte : le cout
// estime est annonce avant, et rien ne part sans un geste explicite.

export class ErreurVoixOff extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "voix_off",
  ) {
    super(message);
  }
}

export const MESSAGE_CLE_MANQUANTE =
  "La clé AI33PRO manque sur le serveur. Ajoute la variable AI33PRO_API_KEY dans Vercel, projet montage-editeur, Settings, Environment Variables, avec ta clé OpenSpeaker, puis redéploie. Ne mets jamais la clé dans le chat.";

export const voixOffConfiguree = () => Boolean(process.env.AI33PRO_API_KEY?.trim());

function cleApi(): string {
  const cle = process.env.AI33PRO_API_KEY?.trim() || "";
  if (!cle) throw new ErreurVoixOff(503, MESSAGE_CLE_MANQUANTE, "cle_manquante");
  return cle;
}

async function appeler(chemin: string, init: RequestInit = {}): Promise<unknown> {
  const headers = new Headers(init.headers);
  headers.set("xi-api-key", cleApi());
  let réponse: Response;
  try {
    réponse = await fetch(`${API_VOIX_OFF}${chemin}`, {
      ...init,
      headers,
      signal: init.signal ?? AbortSignal.timeout(30000),
    });
  } catch {
    throw new ErreurVoixOff(502, "OpenSpeaker ne répond pas. Réessaie dans un moment.");
  }
  const corps = (await réponse.json().catch(() => ({}))) as Record<string, unknown>;
  if (!réponse.ok) {
    if (réponse.status === 401 || réponse.status === 403) {
      throw new ErreurVoixOff(
        401,
        "OpenSpeaker refuse la clé du serveur. Vérifie la variable AI33PRO_API_KEY dans Vercel, sans l'envoyer dans le chat.",
        "cle_refusee",
      );
    }
    const detail =
      typeof corps.message === "string"
        ? corps.message
        : typeof corps.error === "string"
          ? corps.error
          : `erreur ${réponse.status}`;
    throw new ErreurVoixOff(réponse.status >= 500 ? 502 : réponse.status, `OpenSpeaker : ${detail}`);
  }
  return corps;
}

export async function listerVoix(options: {
  fournisseur: FournisseurVoix;
  recherche?: string;
  langue?: "fr" | "ht";
  page?: number;
}): Promise<{ voix: VoixOff[]; page: number }> {
  const page = Math.max(1, options.page ?? 1);
  const chercher = async (recherche: string): Promise<VoixOff[]> => {
    const params = new URLSearchParams({
      provider: options.fournisseur,
      page: String(page),
      page_size: "100",
    });
    if (recherche) params.set("search", recherche);
    const brut = await appeler(`/v3/voices?${params.toString()}`);
    return nettoyerVoix(brut, options.fournisseur);
  };
  const rechercheLibre = options.recherche?.trim() || "";
  if (rechercheLibre || !options.langue) {
    return { voix: await chercher(rechercheLibre), page };
  }
  // Langue demandee sans mot libre : les fournisseurs n'etiquettent pas
  // pareil. ElevenLabs repond a "French", les voix Edge sont codees
  // fr-FR, fr-CA, fr-BE, fr-CH et "French" ne renvoie rien chez elles.
  // On essaie chaque mot de recherche jusqu'a trouver des voix de la
  // langue, puis on ne garde que celles-la.
  let repli: VoixOff[] = [];
  for (const mot of recherchesLangue(options.langue)) {
    const voix = await chercher(mot);
    const filtrees = voix.filter((v) => voixParleLangue(v, options.langue as "fr" | "ht"));
    if (filtrees.length > 0) return { voix: filtrees, page };
    // Si les étiquettes ne disent pas la langue, on garde la première
    // réponse non vide du service plutôt que de cacher toutes les voix.
    if (repli.length === 0 && voix.length > 0) repli = voix;
  }
  return { voix: repli, page };
}

export async function soldeCredits(): Promise<number | null> {
  const brut = (await appeler("/v1/credits")) as Record<string, unknown>;
  const data = (brut.data ?? {}) as Record<string, unknown>;
  const valeur = Number(brut.credits ?? brut.balance ?? data.credits ?? data.balance ?? NaN);
  return Number.isFinite(valeur) ? valeur : null;
}

/** Cree la tache de generation. Renvoie son identifiant, sans attendre. */
export async function creerGeneration(options: {
  texte: string;
  voixId: string;
  vitesse?: number;
}): Promise<{ tacheId: string; coutEstime: number }> {
  const texte = options.texte.trim();
  if (!texte) throw new ErreurVoixOff(400, "Le texte à dire est vide.");
  if (texte.length > 20000) {
    throw new ErreurVoixOff(400, "Texte trop long pour une voix off de montage : 20 000 caractères au plus par génération.");
  }
  const vitesse = Math.min(1.5, Math.max(0.5, options.vitesse ?? 1));
  const coutEstime = coutEstimeCredits(texte, options.voixId);
  // Forme documentée par la page officielle des développeurs : JSON.
  let brut: unknown;
  try {
    brut = await appeler("/v3/text-to-speech", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: texte, voice_id: options.voixId, speed: vitesse }),
    });
  } catch (e) {
    // Certaines versions du service attendent un formulaire multipart. Un
    // refus de validation ne crée aucune tache et ne dépense rien : on peut
    // reessayer une fois sous cette forme.
    if (!(e instanceof ErreurVoixOff) || (e.status !== 400 && e.status !== 422)) throw e;
    const formulaire = new FormData();
    formulaire.set("text", texte);
    formulaire.set("voice_id", options.voixId);
    formulaire.set("speed", String(vitesse));
    formulaire.set("with_transcript", "false");
    brut = await appeler("/v3/text-to-speech", { method: "POST", body: formulaire });
  }
  const tacheId = idTache(brut);
  if (!tacheId) throw new ErreurVoixOff(502, "OpenSpeaker n'a pas donné de numéro de tâche. Rien n'a été posé dans le projet.");
  return { tacheId, coutEstime };
}

export async function etatGeneration(tacheId: string): Promise<EtatTacheVoix> {
  const brut = await appeler(`/v1/task/${encodeURIComponent(tacheId)}`);
  return nettoyerTache(brut);
}

export type AudioConserve = {
  url: string;
  duree: number;
  conserve: boolean;
  note: string;
};

/**
 * Copie l'audio généré dans le stockage de l'outil (bucket montage-rushs,
 * dossier rushs/voix-off), pour que le projet garde un lien signe d'un an au
 * lieu du lien du service, dont la durée de vie n'est pas documentée. Si la
 * copie échoue, par exemple sans la cle Supabase dans Vercel, le lien du
 * service est gardé et la limite est dite.
 */
export async function conserverAudio(audioUrl: string): Promise<AudioConserve> {
  let octets: Buffer;
  let type = "audio/mpeg";
  try {
    const réponse = await fetch(audioUrl, { signal: AbortSignal.timeout(30000) });
    if (!réponse.ok) throw new Error(String(réponse.status));
    type = réponse.headers.get("content-type")?.split(";")[0] || type;
    octets = Buffer.from(await réponse.arrayBuffer());
  } catch {
    return {
      url: audioUrl,
      duree: 0,
      conserve: false,
      note: "Le fichier n'a pas pu être relu chez OpenSpeaker : le lien du service est gardé tel quel.",
    };
  }
  const duree = dureeMp3(octets) || dureeWav(octets);
  if (octets.length > 50 * 1024 * 1024) {
    return {
      url: audioUrl,
      duree,
      conserve: false,
      note: "Audio trop gros pour le stockage de l'outil (50 Mo par fichier) : le lien du service est gardé tel quel.",
    };
  }
  const extension = type.includes("wav") ? "wav" : type.includes("mp4") || type.includes("m4a") ? "m4a" : "mp3";
  const chemin = `rushs/voix-off/${new Date().toISOString().slice(0, 10)}-${randomUUID().slice(0, 8)}.${extension}`;
  try {
    await ecrireOctets(chemin, octets, type);
    const url = await lienSigneLecture(chemin);
    return { url, duree, conserve: true, note: "Audio copié dans le stockage de l'outil, lien signé d'un an." };
  } catch (e) {
    return {
      url: audioUrl,
      duree,
      conserve: false,
      note: `Copie dans le stockage impossible (${(e as Error).message}) : le lien du service est gardé, sa durée de vie n'est pas documentée.`,
    };
  }
}
