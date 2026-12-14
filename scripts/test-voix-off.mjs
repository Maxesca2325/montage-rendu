// Test de la voix off AI33PRO / OpenSpeaker sur des reponses simulees dont
// on connait la verite : cout en credits, nettoyage des voix et des taches,
// duree MP3 et WAV, schema du calque son. Aucun reseau, aucune cle ici.
// Lancer : node scripts/test-voix-off.mjs
import {
  coutEstimeCredits,
  dureeMp3,
  dureeWav,
  fournisseurDeVoix,
  idTache,
  nettoyerTache,
  nettoyerVoix,
  recherchesLangue,
  voixParleLangue,
} from "../src/voixOff.ts";
import { verifierProjet } from "../src/projet.ts";

let echecs = 0;
const verifier = (nom, condition, detail = "") => {
  console.log(`${condition ? "OK  " : "RATE"} ${nom}${detail ? ` (${detail})` : ""}`);
  if (!condition) echecs++;
};

// Cout officiel : Edge 0,56 credit par caractere, haute qualite 1,12.
verifier("fournisseur Edge devine", fournisseurDeVoix("edge_fr-FR-DeniseNeural") === "edge");
verifier("fournisseur ElevenLabs devine", fournisseurDeVoix("elevenlabs_abc123") === "elevenlabs");
verifier("cout Edge 1000 caracteres", coutEstimeCredits("a".repeat(1000), "edge_fr-FR-DeniseNeural") === 560);
verifier("cout haute qualite 1000 caracteres", coutEstimeCredits("a".repeat(1000), "elevenlabs_abc") === 1120);

// Nettoyage des voix, formes de reponse connues.
const voix = nettoyerVoix(
  {
    data: [
      { voice_id: "edge_fr-FR-DeniseNeural", name: "Denise", language: "fr-FR", gender: "Female", preview_url: "https://exemple.test/denise.mp3" },
      { voice_id: "edge_ht-HT-VoixNeural", name: "Voix creole", locale: "ht-HT" },
      { name: "Sans identifiant" },
      "pas un objet",
    ],
  },
  "edge",
);
verifier("deux voix gardees", voix.length === 2, `${voix.length}`);
verifier("nom et apercu gardes", voix[0].nom === "Denise" && voix[0].apercu.endsWith(".mp3"));
verifier("voix francaise reconnue", voixParleLangue(voix[0], "fr") && !voixParleLangue(voix[0], "ht"));
verifier("voix creole reconnue", voixParleLangue(voix[1], "ht") && !voixParleLangue(voix[1], "fr"));

const voixEtiquettes = nettoyerVoix(
  { voices: [{ id: "elevenlabs_xyz", name: "Narrateur", labels: { language: "French", gender: "male" } }] },
  "elevenlabs",
);
verifier("etiquettes ElevenLabs lues", voixEtiquettes.length === 1 && voixParleLangue(voixEtiquettes[0], "fr"));

// Voix Edge francaises : codes fr-FR, fr-CA, fr-BE, fr-CH dans
// l'identifiant. Le filtre langue doit les reconnaitre, et la recherche
// doit essayer le code apres le mot "French", qui ne renvoie rien chez
// Edge (defaut constate le 2026-12-14, filtre a 0 voix).
const voixEdge = nettoyerVoix(
  {
    data: [
      { voice_id: "edge_fr-FR-DeniseNeural", name: "Denise", language: "fr-FR" },
      { voice_id: "edge_fr-CA-SylvieNeural", name: "Sylvie", language: "fr-CA" },
      { voice_id: "edge_fr-BE-CharlineNeural", name: "Charline", language: "fr-BE" },
      { voice_id: "edge_fr-CH-ArianeNeural", name: "Ariane", language: "fr-CH" },
      { voice_id: "edge_en-US-AriaNeural", name: "Aria", language: "en-US" },
    ],
  },
  "edge",
);
verifier(
  "voix Edge fr-FR fr-CA fr-BE fr-CH reconnues",
  voixEdge.filter((v) => voixParleLangue(v, "fr")).length === 4,
);
verifier(
  "recherches francais dans l'ordre",
  JSON.stringify(recherchesLangue("fr")) === JSON.stringify(["French", "fr-", "fr"]),
);

// Taches : creation, en cours, terminee, en erreur.
verifier("identifiant de tache lu", idTache({ success: true, task_id: "tache-1" }) === "tache-1");
verifier("tache en cours", nettoyerTache({ status: "doing" }).etat === "en_cours");
const finie = nettoyerTache({ status: "done", metadata: { audio_url: "https://exemple.test/voix.mp3", duration: 12.5 } });
verifier("tache terminee avec audio", finie.etat === "termine" && finie.audioUrl.endsWith(".mp3") && finie.duree === 12.5);
verifier("tache en erreur", nettoyerTache({ status: "error", error: "Solde insuffisant" }).message === "Solde insuffisant");

// Duree MP3 : 100 trames MPEG1 couche III, 128 kbit/s, 44100 Hz.
// Chaque trame dure 1152/44100 s, donc 100 trames font environ 2,61 s.
const trame = new Uint8Array(417);
trame[0] = 0xff;
trame[1] = 0xfb;
trame[2] = 0x90;
trame[3] = 0x00;
const mp3 = new Uint8Array(417 * 100);
for (let i = 0; i < 100; i++) mp3.set(trame, i * 417);
const duree = dureeMp3(mp3);
verifier("duree MP3 mesuree", Math.abs(duree - (100 * 1152) / 44100) < 0.01, `${duree.toFixed(2)} s`);
verifier("MP3 illisible donne 0", dureeMp3(new Uint8Array([1, 2, 3])) === 0);

// Duree WAV : 1 seconde de son 8000 Hz, 16 bits, mono, donc 16000 octets.
const wav = new Uint8Array(44 + 16000);
const vue = new DataView(wav.buffer);
const ecrire = (debut, texte) => { for (let i = 0; i < texte.length; i++) wav[debut + i] = texte.charCodeAt(i); };
ecrire(0, "RIFF");
vue.setUint32(4, 36 + 16000, true);
ecrire(8, "WAVE");
ecrire(12, "fmt ");
vue.setUint32(16, 16, true);
vue.setUint16(20, 1, true);
vue.setUint16(22, 1, true);
vue.setUint32(24, 8000, true);
vue.setUint32(28, 16000, true);
vue.setUint16(32, 2, true);
vue.setUint16(34, 16, true);
ecrire(36, "data");
vue.setUint32(40, 16000, true);
verifier("duree WAV mesuree", Math.abs(dureeWav(wav) - 1) < 0.001);

// Schema : le calque voix off garde texte, voix et origine, sans cle.
const projet = verifierProjet({
  version: 1,
  titre: "Test voix off",
  format: "9:16",
  plans: [{ id: "p1", duree: 10, contenu: { type: "animation", animation: "accroche", reglages: {} } }],
  calques: [
    {
      id: "v1",
      type: "son",
      debut: 0,
      duree: 4,
      src: "https://exemple.test/voix.mp3",
      volume: 1,
      fondu: 0,
      nom: "Voix off : Denise",
      origine: "voix-off",
      voix: "edge_fr-FR-DeniseNeural",
      texteVoix: "Bonjour, bienvenue dans la video.",
    },
  ],
});
verifier("projet voix off valide", projet.ok, projet.ok ? "" : projet.erreurs.join(" ; "));
if (projet.ok) {
  const calque = projet.projet.calques[0];
  verifier("texte et voix gardes", calque.texteVoix?.startsWith("Bonjour") && calque.voix === "edge_fr-FR-DeniseNeural");
}

console.log(echecs === 0 ? "Tous les tests voix off passent." : `${echecs} test(s) en echec.`);
process.exit(echecs === 0 ? 0 : 1);
