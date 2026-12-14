// Voix off AI33PRO, devenu OpenSpeaker (https://openspeaker.ai/developers,
// guide lu le 2026-12-14). Le service transforme un texte en voix avec des
// voix ElevenLabs, MiniMax, Vbee, Fish Audio ou Microsoft Edge a bas cout.
// L'API est asynchrone : on cree une tache, puis on demande son etat jusqu'a
// recevoir le lien du fichier audio. La cle API ne vit que sur le serveur
// (variable AI33PRO_API_KEY dans Vercel), jamais dans l'editeur ni le projet.
//
// Cout en credits, page officielle des développeurs le 2026-12-14 :
// voix Edge a bas cout 0,56 credit par caractere, haute qualité 1,12 credit
// par caractere, texte simple sans transcription. Les credits sont ceux du
// compte OpenSpeaker de Max : chaque generation dépense de son solde, donc
// l'editeur et l'IA annoncent le coût estimé avant de générér.

export const API_VOIX_OFF = "https://api.openspeaker.ai";

export const FOURNISSEURS_VOIX = [
  { id: "edge", nom: "Edge, bas coût", creditsParCaractere: 0.56 },
  { id: "elevenlabs", nom: "ElevenLabs, haute qualité", creditsParCaractere: 1.12 },
  { id: "minimax", nom: "MiniMax, haute qualité", creditsParCaractere: 1.12 },
  { id: "fishaudio", nom: "Fish Audio, haute qualité", creditsParCaractere: 1.12 },
  { id: "vbee", nom: "Vbee, haute qualité", creditsParCaractere: 1.12 },
  { id: "clone", nom: "Mes voix clonées", creditsParCaractere: 1.12 },
] as const;

export type FournisseurVoix = (typeof FOURNISSEURS_VOIX)[number]["id"];

export const fournisseurVoix = (id: string) =>
  FOURNISSEURS_VOIX.find((f) => f.id === id) ?? FOURNISSEURS_VOIX[0];

/** Fournisseur devine depuis le prefixe de l'identifiant de voix, par exemple edge_fr-FR-... */
export const fournisseurDeVoix = (voixId: string): FournisseurVoix => {
  const prefixe = voixId.split(/[_:]/)[0]?.toLowerCase() ?? "";
  return (FOURNISSEURS_VOIX.find((f) => f.id === prefixe)?.id ?? "elevenlabs") as FournisseurVoix;
};

/** Cout estime en credits pour un texte, selon le tarif officiel par caractere. */
export const coutEstimeCredits = (texte: string, voixId: string): number => {
  const tarif = fournisseurVoix(fournisseurDeVoix(voixId)).creditsParCaractere;
  return Math.ceil(texte.length * tarif * 100) / 100;
};

export type VoixOff = {
  id: string;
  nom: string;
  fournisseur: string;
  langue: string;
  genre: string;
  apercu: string;
};

const texte = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const objet = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Retrouve la liste des voix dans les formes de réponse connues du service. */
export function nettoyerVoix(brut: unknown, fournisseur: string): VoixOff[] {
  const racine = objet(brut);
  const listes = [brut, racine.data, racine.voices, racine.items, racine.results, objet(racine.data).voices, objet(racine.data).items];
  const liste = listes.find(Array.isArray) as unknown[] | undefined;
  if (!liste) return [];
  const voix: VoixOff[] = [];
  for (const entree of liste) {
    const v = objet(entree);
    const id = texte(v.voice_id) || texte(v.voiceId) || texte(v.id);
    if (!id) continue;
    const étiquettes = objet(v.labels);
    voix.push({
      id,
      nom: texte(v.name) || texte(v.nom) || texte(v.title) || id,
      fournisseur: texte(v.provider) || fournisseur,
      langue:
        texte(v.language) || texte(v.locale) || texte(v.language_code) || texte(étiquettes.language) || texte(v.accent),
      genre: texte(v.gender) || texte(étiquettes.gender),
      apercu: texte(v.preview_url) || texte(v.previewUrl) || texte(v.sample_url) || texte(v.audio_url),
    });
  }
  return voix;
}

/** Vrai si la voix semble parler la langue demandee, d'apres ses étiquettes. */
export function voixParleLangue(voix: VoixOff, langue: "fr" | "ht"): boolean {
  const champs = `${voix.id} ${voix.nom} ${voix.langue}`.toLowerCase();
  if (langue === "fr") return /(^|[^a-z])fr([-_]|$)|french|français|francais/.test(champs);
  return /(^|[^a-z])ht([-_]|$)|haitian|créole|creole|kreyòl|kreyol/.test(champs);
}

/** Mot de recherche a envoyer au service pour une langue. */
export const rechercheLangue = (langue: "fr" | "ht") => (langue === "fr" ? "French" : "Haitian");

/**
 * Mots de recherche a essayer dans l'ordre pour une langue. Tous les
 * fournisseurs n'etiquettent pas pareil : ElevenLabs repond a "French",
 * mais les voix Edge sont codees fr-FR, fr-CA, fr-BE, fr-CH dans leur
 * identifiant et la recherche "French" ne renvoie rien chez elles
 * (verifie le 2026-12-14 : filtre francais a 0 alors que 13 voix Edge
 * francaises existent). On essaie donc aussi le code de langue.
 */
export const recherchesLangue = (langue: "fr" | "ht"): string[] => [
  rechercheLangue(langue),
  `${langue}-`,
  langue,
];

export type EtatTacheVoix = {
  etat: "en_cours" | "termine" | "erreur";
  audioUrl: string;
  duree: number;
  message: string;
};

/** Lit l'etat d'une tache de generation dans les formes de réponse connues. */
export function nettoyerTache(brut: unknown): EtatTacheVoix {
  const racine = objet(brut);
  const tache = { ...objet(racine.data), ...racine };
  const meta = objet(tache.metadata);
  const statut = (texte(tache.status) || texte(tache.state) || texte(tache.etat)).toLowerCase();
  const audioUrl =
    texte(meta.audio_url) || texte(meta.output_uri) || texte(tache.output_uri) || texte(tache.audio_url) || texte(meta.url);
  const dureeBrute = Number(meta.duration ?? tache.duration ?? meta.duree ?? 0);
  const duree = Number.isFinite(dureeBrute) && dureeBrute > 0 ? dureeBrute : 0;
  if (statut === "error" || statut === "failed" || statut === "echec") {
    return {
      etat: "erreur",
      audioUrl: "",
      duree: 0,
      message: texte(tache.error) || texte(meta.error) || "La génération a échoué chez OpenSpeaker.",
    };
  }
  if ((statut === "done" || statut === "completed" || statut === "success" || statut === "termine") && audioUrl) {
    return { etat: "termine", audioUrl, duree, message: "" };
  }
  if (!statut && audioUrl) return { etat: "termine", audioUrl, duree, message: "" };
  return { etat: "en_cours", audioUrl: "", duree: 0, message: "" };
}

/** Identifiant de tache dans la réponse de creation. */
export const idTache = (brut: unknown): string => {
  const racine = objet(brut);
  return texte(racine.task_id) || texte(racine.taskId) || texte(objet(racine.data).task_id) || texte(racine.id);
};

/**
 * Duree d'un fichier MP3, lue dans ses trames. Renvoie 0 si le fichier n'est
 * pas un MP3 lisible. Sert a poser le calque son a la bonne longueur.
 */
export function dureeMp3(octets: Uint8Array): number {
  const debits: Record<number, number[]> = {
    1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
    2: [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
    3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
  };
  const frequences: Record<number, number[]> = {
    3: [44100, 48000, 32000],
    2: [22050, 24000, 16000],
    0: [11025, 12000, 8000],
  };
  let i = 0;
  // Sauter l'etiquette ID3v2 si elle est la.
  if (octets.length > 10 && octets[0] === 0x49 && octets[1] === 0x44 && octets[2] === 0x33) {
    const taille = ((octets[6] & 0x7f) << 21) | ((octets[7] & 0x7f) << 14) | ((octets[8] & 0x7f) << 7) | (octets[9] & 0x7f);
    i = 10 + taille;
  }
  let secondes = 0;
  let trames = 0;
  while (i + 4 <= octets.length) {
    const b0 = octets[i];
    const b1 = octets[i + 1];
    const b2 = octets[i + 2];
    if (b0 !== 0xff || (b1 & 0xe0) !== 0xe0) {
      i++;
      continue;
    }
    const version = (b1 >> 3) & 0x03;
    const couche = (b1 >> 1) & 0x03;
    if (version === 1 || couche !== 1) {
      i++;
      continue;
    }
    const debitIndex = (b2 >> 4) & 0x0f;
    const freqIndex = (b2 >> 2) & 0x03;
    const bourrage = (b2 >> 1) & 0x01;
    const debit = (debits[3]?.[debitIndex] ?? 0) * 1000;
    const frequence = frequences[version]?.[freqIndex] ?? 0;
    if (!debit || !frequence) {
      i++;
      continue;
    }
    const echantillons = version === 3 ? 1152 : 576;
    const tailleTrame = Math.floor(((echantillons / 8) * debit) / frequence) + bourrage;
    if (tailleTrame < 4) break;
    secondes += echantillons / frequence;
    trames++;
    i += tailleTrame;
  }
  return trames > 0 ? secondes : 0;
}

/** Duree d'un fichier WAV simple, lue dans son en-tete. 0 si illisible. */
export function dureeWav(octets: Uint8Array): number {
  if (octets.length < 44) return 0;
  const texteAscii = (debut: number, longueur: number) =>
    String.fromCharCode(...octets.slice(debut, debut + longueur));
  if (texteAscii(0, 4) !== "RIFF" || texteAscii(8, 4) !== "WAVE") return 0;
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  let debitOctets = 0;
  let tailleDonnees = 0;
  let i = 12;
  while (i + 8 <= octets.length) {
    const nom = texteAscii(i, 4);
    const taille = vue.getUint32(i + 4, true);
    if (nom === "fmt " && i + 8 + 16 <= octets.length) debitOctets = vue.getUint32(i + 8 + 8, true);
    if (nom === "data") tailleDonnees = Math.min(taille, octets.length - (i + 8));
    i += 8 + taille + (taille % 2);
  }
  return debitOctets > 0 && tailleDonnees > 0 ? tailleDonnees / debitOctets : 0;
}
