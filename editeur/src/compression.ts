// Compression des vidéos sur le téléphone, seulement au-delà de 50 Mo (choix de Max, 14 déc. 2026).
// Le 1080p est gardé : seul un côté court au-dessus de 1080 px (4K) est ramené à 1080.
// Le débit est calculé pour que le fichier tienne sous 48 Mo, avec 8 Mbit/s au plus.

export const LIMITE_OCTETS = 50 * 1024 * 1024;
const CIBLE_OCTETS = 48 * 1000 * 1000;
const DEBIT_MAX = 8_000_000;
const DEBIT_MIN = 1_200_000;
const DEBIT_SON = 128_000;

// « ?essai-compression » dans l'adresse baisse le seuil à 1 Mo, pour tester la compression avec un petit fichier.
const SEUIL = typeof location !== "undefined" && new URLSearchParams(location.search).has("essai-compression") ? 1024 * 1024 : LIMITE_OCTETS;

export const doitCompresser = (f: File) => f.type.startsWith("video/") && f.size > SEUIL;

/** Rend un fichier MP4 (H.264 + AAC) sous 50 Mo, ou lève une erreur en français. */
export const compresserVideo = async (fichier: File, progression: (part: number) => void): Promise<File> => {
  const mb = await import("mediabunny");
  const entree = new mb.Input({ source: new mb.BlobSource(fichier), formats: mb.ALL_FORMATS });
  const piste = await entree.getPrimaryVideoTrack();
  if (!piste) throw new Error("Ce fichier ne contient pas de vidéo lisible.");
  const duree = await entree.computeDuration();
  if (!(duree > 0)) throw new Error("Impossible de lire la durée de cette vidéo.");

  // Jamais au-dessus de 85 % du débit d'origine : la vidéo doit toujours rapetisser.
  const debitSource = Math.floor((fichier.size * 8) / duree) - DEBIT_SON;
  const debit = Math.min(DEBIT_MAX, Math.floor(debitSource * 0.85), Math.floor((CIBLE_OCTETS * 8) / duree) - DEBIT_SON);
  if (debit < DEBIT_MIN) {
    throw new Error(
      `Cette vidéo dure ${Math.round(duree)} s : même compressée, elle dépasse 50 Mo. Coupe-la en morceaux de 4 minutes au plus.`,
    );
  }
  if (!(await mb.canEncodeVideo("avc"))) {
    throw new Error("Ce navigateur ne sait pas compresser la vidéo. Mets à jour iOS ou essaie avec Safari.");
  }

  const court = Math.min(piste.displayWidth, piste.displayHeight);
  const echelle = court > 1080 ? 1080 / court : 1;
  const largeur = Math.round((piste.displayWidth * echelle) / 2) * 2;

  const sortie = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() });
  const conversion = await mb.Conversion.init({
    input: entree,
    output: sortie,
    tracks: "primary",
    video: { codec: "avc", bitrate: debit, width: largeur, forceTranscode: true },
    audio: { codec: "aac", bitrate: DEBIT_SON },
    showWarnings: false,
  });
  if (!conversion.isValid) throw new Error("Cette vidéo ne peut pas être compressée sur ce téléphone.");
  conversion.onProgress = (p) => progression(p);
  await conversion.execute();

  const octets = sortie.target.buffer;
  if (!octets) throw new Error("La compression n'a rien produit.");
  const nom = fichier.name.replace(/\.[^.]+$/, "") + ".mp4";
  const resultat = new File([octets], nom, { type: "video/mp4" });
  if (resultat.size > LIMITE_OCTETS) throw new Error("Même compressée, la vidéo dépasse 50 Mo. Coupe-la en deux.");
  return resultat;
};
