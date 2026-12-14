import { randomUUID } from "node:crypto";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  FONDS_3D,
  FORMES_3D,
  LUTS,
  NOMS_ANIMATIONS,
  dureeTotale,
  schemaBrief,
  schemaCameraScene,
  schemaDetourage,
  schemaContenu3D,
  schemaContenuSceneLibre,
  schemaEtalonnage,
  schemaFlouMouvement,
  schemaFondVert,
  schemaMasque,
  schemaPisteAudio,
  schemaPisteSuivi,
  schemaTransition,
  schemaTransitionLibre,
  TRANSITIONS,
  schemaVideoFond,
  verifierProjet,
  type Calque,
  type Plan,
  type Projet,
} from "../src/projet";
import { ANIMATIONS_CATALOGUE } from "../src/animationsCatalogue";
import { controlerProjet } from "../src/regles";
import { alignerCoupes } from "../src/analyseSon";
import { changerFormatProjet, planVideoChoisi, projetClip } from "../src/clips";
import { NICHES, controlerStyle, trouverStyle } from "../src/styles";
import { CATEGORIES_SONS, chercherSons } from "../src/banqueSons";
import { chercherMedias } from "../src/banqueMedias";
import { FOURNISSEURS_VOIX, coutEstimeCredits, type FournisseurVoix } from "../src/voixOff";
import {
  ErreurVoixOff,
  conserverAudio,
  creerGeneration,
  etatGeneration,
  listerVoix,
  soldeCredits,
} from "./voixoff";
import {
  ecrireProjetEspace,
  lienSigneLecture,
  lireOctets,
  lireProjetEspace,
  listerPrefixe,
  listerProjetsEspace,
  ErreurStockage,
} from "./stockage";
import { rendreApercuPng } from "./apercu";
import { imagesClesDepuisPiste } from "../src/suiviMouvement";
import { masqueLibreDepuisContours } from "../src/rotoscopie";
import { FORCE_AUDIO_DEFAUT, piloteAudioDefaut } from "../src/audioPilote";
import {
  COMPOSITIONS_TRANSITION,
  chevauchementTransition,
  etirerTransitionLibre,
  transitionLibrePrete,
} from "../src/transitionLibre";
import { ErreurRendu, lancerRendu, statutRendu } from "./rendu";

// Étapes 23 et 24 : compte les éléments qui portent un masque, une
// déformation, un étalonnage ou un flou, enfants des groupes compris,
// pour la réponse des outils.
type ElementComptable = {
  masqueLibre?: unknown;
  deformation?: unknown;
  etalonnage?: unknown;
  flouMouvement?: unknown;
  suivi?: unknown;
  detourage?: unknown;
  physique?: unknown;
  audioPilote?: unknown;
  expressions?: unknown[];
  enfants?: unknown[];
};
const compterElementsAvec = (
  elements: ElementComptable[],
  garde: (e: ElementComptable) => boolean,
): number =>
  elements.reduce(
    (total, e) =>
      total +
      (garde(e) ? 1 : 0) +
      compterElementsAvec((e.enfants ?? []) as typeof elements, garde),
    0,
  );

const json = (data: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
});

const fail = (message: string) => ({
  isError: true as const,
  content: [{ type: "text" as const, text: message }],
});

async function guard<T>(fn: () => Promise<T>) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ErreurStockage || e instanceof ErreurRendu || e instanceof ErreurVoixOff) return fail(e.message);
    if (e instanceof z.ZodError) {
      return fail(e.issues.map((i) => `${i.path.join(".") || "entree"} : ${i.message}`).join(" ; "));
    }
    return fail(`Erreur : ${(e as Error).message}`);
  }
}

const QUESTIONS_BRIEF = [
  { champ: "typeVideo", question: "Quel type de vidéo veux-tu faire (Short/Reel, vidéo YouTube, extrait, pub) ?" },
  { champ: "sujet", question: "Quel est le sujet exact et le message principal ?" },
  { champ: "format", question: "Quel format : 9:16 (vertical) ou 16:9 (horizontal) ?" },
  { champ: "dureeCible", question: "Quelle durée vises-tu (ex : 45 s, 3 min) ?" },
  { champ: "publicCible", question: "À qui s'adresse la vidéo ?" },
  { champ: "ton", question: "Quel ton veux-tu donner (nerveux, calme, pédagogique, drôle, sérieux) ?" },
  { champ: "langue", question: "En quelle langue : français (fr), créole haïtien (ht) ou les deux (fr+ht) ?" },
  { champ: "matiere", question: "Quelles images, vidéos ou rushs as-tu déjà (ou seulement des animations) ?" },
  { champ: "son", question: "Quel son veux-tu (voix off, face caméra, musique, bruitages) ?" },
  { champ: "appelAction", question: "Quel appel à l'action à la fin (commenter, s'abonner, visiter un lien) ?" },
  { champ: "niche", question: "Quelle niche et quel style artistique (optionnel, voir list_animations) ?" },
];

type Mot = { mot: string; debut: number; fin: number };

async function transcrireViaGroq(
  cheminOuUrl: string,
  langue?: "fr" | "ht",
): Promise<{ texte: string; langue: string | null; mots: Mot[] }> {
  const groq = process.env.GROQ_API_KEY || "";
  if (!groq) {
    throw new Error("La clé GROQ_API_KEY manque dans les réglages Vercel pour transcrire.");
  }

  let blob: Blob;
  let nom = "audio.mp4";
  if (/^rushs\/[\w.-]+$/.test(cheminOuUrl)) {
    const octets = await lireOctets(cheminOuUrl);
    if (!octets) throw new Error("Fichier introuvable dans le stockage montage-rushs.");
    blob = new Blob([new Uint8Array(octets)]);
    nom = cheminOuUrl.split("/").pop() || nom;
  } else if (/^https:\/\//.test(cheminOuUrl)) {
    const r = await fetch(cheminOuUrl, { signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`Impossible de télécharger le média (${r.status}).`);
    blob = new Blob([await r.arrayBuffer()]);
    nom = new URL(cheminOuUrl).pathname.split("/").pop() || nom;
  } else {
    throw new Error("Indique un chemin 'rushs/...' ou un lien https valide.");
  }

  const form = new FormData();
  form.append("file", blob, nom);
  form.append("model", "whisper-large-v3-turbo");
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  if (langue) form.append("language", langue);

  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { authorization: `Bearer ${groq}` },
    body: form,
    signal: AbortSignal.timeout(60000),
  });
  const d = (await res.json().catch(() => ({}))) as {
    text?: string;
    language?: string;
    words?: { word: string; start: number; end: number }[];
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(d?.error?.message ?? `Groq a répondu ${res.status}.`);
  }
  const mots: Mot[] = (d.words ?? [])
    .map((m) => ({ mot: String(m.word).trim(), debut: m.start, fin: m.end }))
    .filter((m) => m.mot.length > 0);
  return { texte: d.text ?? "", langue: d.language ?? langue ?? null, mots };
}

function grouperMotsEnSousTitres(mots: Mot[], motsMax: number): Calque[] {
  const calques: Calque[] = [];
  const tailleGroupe = Math.max(1, Math.min(12, motsMax));
  for (let i = 0; i < mots.length; i += tailleGroupe) {
    const tranche = mots.slice(i, i + tailleGroupe);
    const debut = Math.max(0, tranche[0].debut);
    const fin = Math.max(debut + 0.25, tranche[tranche.length - 1].fin);
    const texte = tranche.map((m) => m.mot).join(" ").slice(0, 120);
    if (!texte) continue;
    calques.push({
      id: `auto-${i}`,
      type: "sous-titre",
      debut: Number(debut.toFixed(2)),
      duree: Number((fin - debut).toFixed(2)),
      texte,
    });
  }
  return calques;
}

export function buildMcpServer(opts: { espace: string; publicUrl: string }) {
  const { espace, publicUrl } = opts;
  const server = new McpServer(
    { name: "studio-montage", version: "1.0.0" },
    {
      instructions:
        "Studio de montage vidéo de Max. Règle absolue : avant de créer une vidéo avec create_video, appelle brief_questions et pose à Max toutes les questions manquantes (ne jamais inventer de brief ni partir d'un exemple tout fait). Vérifie toujours le projet avec check_video et regarde au moins un aperçu avec render_frame avant export_video. Pour une animation sur mesure, compose une scène libre avec add_free_scene : éléments texte, rectangle, cercle, ligne, fleche, image, trace, compteur et groupe, chacun avec ses images clés. Un élément peut suivre un autre avec parent, et un groupe précompose plusieurs éléments animables d'un bloc. Une caméra de scène peut zoomer, se déplacer et tourner sur toute la scène avec ses images clés, et la profondeur de chaque élément règle la parallaxe : premier plan plus fort, fond plus faible, titre collé à l'écran. Un élément particules émet poussière, étincelles, pluie ou neige, réglable et déterministe par graine, et chaque élément peut porter une lueur et une ombre portée. Un masque polygone animé point par point découpe un élément ou tout un groupe, avec inversion et bord doux, et une déformation simple incline, met en perspective, étire ou courbe un texte. Un flou de mouvement directionnel suit la vitesse réelle des éléments rapides, et un étalonnage simple règle contraste, saturation, température, teinte, niveaux, grain et vignettage, au niveau scène ou élément, animable par images clés. Des expressions simples en liste fermée, aucun code libre, lient les éléments entre eux : suivre avec retard et amorti, regarder une cible, osciller, boucler ses images clés, lier une propriété ou un compteur à la progression du plan, copier les images clés d'un autre élément avec un décalage. Un élément peut aussi se coller à un point qui bouge dans une vraie vidéo : videoFond pose la vidéo derrière la scène, track_motion désigne le plan, l'élément et le point de départ, et l'analyse gratuite par corrélation se lance dans le navigateur du téléphone de Maxime, car le serveur ne décode pas la vidéo. Des ressorts et une physique simple font tomber et rebondir un élément, ou arriver une carte en ressort qui dépasse sa place puis se pose, avec raideur, amortissement, masse, gravité, sol et délai réglables et déterministes. Pour détourer une personne ou un objet devant un fond, une carte ou des particules, cutout_subject désigne ou pose le sujet image ou vidéo dans une scène libre : le détourage gratuit tourne dans le navigateur du téléphone de Maxime, modèle libre MediaPipe pour une personne, fond uni pour un objet, masque animé à la main sinon, et le contour devient le masque libre animé de l'élément. Le niveau sonore d'une voix ou d'une musique peut piloter la taille, la hauteur, l'opacité ou la position d'un élément libre : audio_drive désigne le plan, l'élément et le calque son, l'analyse gratuite des niveaux tourne dans le navigateur du téléphone de Maxime et la piste de niveaux gardée dans le projet pilote le même pulse dans l'aperçu, render_frame et l'export, ou tu fournis les niveaux toi-même. Un texte ou une forme de scène libre peut porter une extrusion, épaisseur 3D avec côtés ombrés selon la lumière et ombre au sol, titre en couches qui tourne puis se pose, étoile, anneau, polygone, rectangle ou cercle extrudés, animable par images clés de rotation et d'épaisseur. Un mouvement a un but : guide le regard, révèle, compare ou fait avancer le récit. Durées courtes et lisibles sur téléphone, courbes entree pour arriver, sortie pour partir, standard pour déplacer. Entre deux plans, compose la transition avec set_transition au lieu de choisir dans une liste fermée : masque qui révèle le plan suivant, zoom dans une photo vers la suivante, déchirure, forme ou tracé qui ouvre, texte ou flèche qui mène le regard pendant le passage, avec les mêmes éléments libres que les scènes. Après add_free_scene ou set_free_scene, regarde render_frame au milieu du plan et corrige avant de continuer, et après set_transition regarde render_frame au milieu du passage, à l'instant apercuA rendu par l'outil.",
    },
  );

  const lienEditeur = (id: string) => `${publicUrl}/?projet=${encodeURIComponent(id)}#p=${encodeURIComponent(id)}`;

  server.registerTool(
    "brief_questions",
    {
      title: "Questions du brief vidéo",
      description:
        "Liste les questions obligatoires à poser à Max avant de créer une vidéo (type, sujet, format, durée, public, ton, langue fr/ht, matière, son, appel à l'action, niche/style).",
      annotations: { readOnlyHint: true },
    },
    async () =>
      json({
        consigne:
          "Pose à Max les questions auxquelles il n'a pas encore répondu avant d'appeler create_video. Ne remplis jamais un champ à sa place sans son accord.",
        questions: QUESTIONS_BRIEF,
        nichesDisponibles: NICHES.flatMap((n) =>
          n.styles.map((s) => ({ niche: n.id, nicheNom: n.nom, style: s.id, nom: s.nom })),
        ),
      }),
  );

  server.registerTool(
    "create_video",
    {
      title: "Créer un projet vidéo",
      description:
        "Crée un nouveau projet vidéo privé. Refuse de démarrer si le brief n'est pas rempli complètement. Le brief est gardé avec le projet.",
      inputSchema: {
        titre: z.string().min(1).max(120),
        format: z.enum(["9:16", "16:9"]),
        brief: schemaBrief,
        niche: z.string().max(60).optional(),
        style: z.string().max(60).optional(),
        couleurs: z
          .object({
            accent: z.string(),
            clair: z.string(),
            sombre: z.string(),
          })
          .optional(),
      },
    },
    async ({ titre, format, brief, niche, style, couleurs }) =>
      guard(async () => {
        const styleTrouve = trouverStyle(niche, style);
        const palette = couleurs ?? {
          accent: styleTrouve?.palette.accent ?? "#1f3fe0",
          clair: styleTrouve?.palette.clair ?? "#efeeea",
          sombre: styleTrouve?.palette.sombre ?? "#0b0d12",
        };
        const id = `p-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`;
        const projet: Projet = {
          version: 1,
          titre,
          format,
          pack: "decryptage",
          niche,
          style: style ?? styleTrouve?.id,
          couleurs: palette,
          brief,
          plans: [
            {
              id: `plan-${randomUUID().slice(0, 6)}`,
              duree: 2.5,
              contenu: {
                type: "animation",
                animation: "accroche",
                reglages: {
                  ligne: brief.sujet.slice(0, 50),
                  motCle: brief.typeVideo.slice(0, 24),
                },
              },
              imagesCles: [],
              transition: { type: "coupe", duree: 0.4 },
              flouMouvement: false,
            },
          ],
          calques: [],
          reperes: [],
        };
        await ecrireProjetEspace(espace, id, projet);
        return json({
          id,
          titre: projet.titre,
          format: projet.format,
          niche: projet.niche ?? null,
          style: projet.style ?? null,
          brief: projet.brief,
          editorUrl: lienEditeur(id),
        });
      }),
  );

  server.registerTool(
    "list_projects",
    {
      title: "Lister mes projets",
      description: "Liste les projets vidéo enregistrés dans ton espace privé.",
      annotations: { readOnlyHint: true },
    },
    async () =>
      guard(async () => {
        const liste = await listerProjetsEspace(espace);
        return json(liste.map((p) => ({ ...p, editorUrl: lienEditeur(p.id) })));
      }),
  );

  server.registerTool(
    "import_media",
    {
      title: "Importer un média",
      description:
        "Donne un lien signé prêt pour le montage depuis un fichier du stockage (chemin 'rushs/...') ou valide un lien https, et peut l'ajouter directement à un projet.",
      inputSchema: {
        chemin: z.string().optional().describe("Chemin dans montage-rushs (ex : rushs/123.mp4). Laisser vide pour lister les rushs."),
        url: z.string().url().optional().describe("Lien https externe si le fichier n'est pas dans montage-rushs."),
        type: z.enum(["video", "image", "son"]).optional(),
        projetId: z.string().optional().describe("Si fourni, ajoute ce média au projet."),
        duree: z.number().positive().max(3600).optional(),
        debut: z.number().min(0).optional().describe("Pour un calque son : moment de départ en secondes."),
      },
    },
    async ({ chemin, url, type, projetId, duree, debut }) =>
      guard(async () => {
        if (!chemin && !url) {
          const rushs = await listerPrefixe("rushs");
          return json({
            rushs: rushs.map((r) => ({
              chemin: `rushs/${r.name}`,
              taille: Number(r.metadata?.size ?? 0),
              mime: String(r.metadata?.mimetype ?? ""),
              date: r.created_at ?? "",
            })),
          });
        }
        const src = chemin ? await lienSigneLecture(chemin) : url!;
        if (!projetId) {
          return json({ src, chemin: chemin ?? null, type: type ?? null });
        }
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const p = structuredClone(rec.projet);
        const mediaType = type ?? "video";
        const d = duree ?? 4;
        if (mediaType === "son") {
          p.calques.push({
            id: `son-${randomUUID().slice(0, 6)}`,
            type: "son",
            debut: debut ?? 0,
            duree: d,
            src,
            debutSource: 0,
            volume: 1,
            fondu: 0.3,
          });
        } else if (mediaType === "image") {
          p.plans.push({
            id: `plan-${randomUUID().slice(0, 6)}`,
            duree: d,
            contenu: { type: "image", src, noirEtBlanc: false, zoom: true },
            imagesCles: [],
            transition: { type: "coupe", duree: 0.4 },
            flouMouvement: false,
          });
        } else {
          p.plans.push({
            id: `plan-${randomUUID().slice(0, 6)}`,
            duree: d,
            contenu: { type: "video", src, vitesse: 1, debutSource: 0, volume: 1, noirEtBlanc: false, zoom: false },
            imagesCles: [],
            transition: { type: "coupe", duree: 0.4 },
            flouMouvement: false,
          });
        }
        await ecrireProjetEspace(espace, projetId, p);
        return json({ ok: true, src, dureeTotale: dureeTotale(p), plans: p.plans.length, calques: p.calques.length });
      }),
  );

  server.registerTool(
    "list_animations",
    {
      title: "Lister les animations et styles",
      description:
        "Liste toutes les animations disponibles avec leurs réglages, ainsi que les fiches de styles par niche.",
      annotations: { readOnlyHint: true },
    },
    async () =>
      json({
        animations: Object.entries(ANIMATIONS_CATALOGUE).map(([id, info]) => ({
          id,
          ...info,
        })),
        styles: NICHES.flatMap((n) =>
          n.styles.map((s) => ({
            id: s.id,
            niche: n.id,
            nicheNom: n.nom,
            sousNiches: n.sousNiches.filter((sn) => sn.style === s.id),
            nom: s.nom,
            quand: s.quand,
            palette: s.palette,
            polices: s.polices,
            image: s.image,
            rythme: s.rythme,
            courbe: s.mouvement.courbe,
            animationsPermises: s.mouvement.animations,
            transitions: s.mouvement.transitions,
            son: s.son,
            sousTitres: s.sousTitres,
            eviter: s.eviter,
            sources: s.sources,
          })),
        ),
      }),
  );

  server.registerTool(
    "add_animation",
    {
      title: "Ajouter une animation",
      description: "Ajoute un plan d'animation de la bibliothèque au projet.",
      inputSchema: {
        projetId: z.string().min(1),
        animation: z.enum(NOMS_ANIMATIONS),
        duree: z.number().positive().max(120),
        reglages: z.record(z.string(), z.unknown()).default({}),
        index: z.number().int().min(0).optional(),
        // Étape 30 : même schéma que le projet, transition libre comprise.
        transition: schemaTransition.optional(),
        flouMouvement: z.boolean().optional(),
      },
    },
    async ({ projetId, animation, duree, reglages, index, transition, flouMouvement }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const p = structuredClone(rec.projet);
        const plan: Plan = {
          id: `plan-${randomUUID().slice(0, 6)}`,
          duree,
          contenu: { type: "animation", animation, reglages },
          imagesCles: [],
          transition: transition ?? { type: "coupe", duree: 0.4 },
          flouMouvement: flouMouvement ?? false,
        };
        if (index !== undefined && index <= p.plans.length) {
          p.plans.splice(index, 0, plan);
        } else {
          p.plans.push(plan);
        }
        await ecrireProjetEspace(espace, projetId, p);
        return json({
          ok: true,
          planId: plan.id,
          plansCount: p.plans.length,
          dureeTotale: dureeTotale(p),
        });
      }),
  );

  server.registerTool(
    "edit_timeline",
    {
      title: "Modifier la timeline",
      description:
        "Applique plusieurs modifications d'un coup sur un projet (métadonnées, ajout/modification/suppression/déplacement de plans et de calques).",
      inputSchema: {
        projetId: z.string().min(1),
        ops: z
          .array(
            z.discriminatedUnion("op", [
              z.object({
                op: z.literal("update_meta"),
                titre: z.string().min(1).max(120).optional(),
                format: z.enum(["9:16", "16:9"]).optional(),
                niche: z.string().max(60).optional(),
                style: z.string().max(60).optional(),
                couleurs: z.object({ accent: z.string(), clair: z.string(), sombre: z.string() }).optional(),
              }),
              z.object({
                op: z.literal("add_plan"),
                index: z.number().int().min(0).optional(),
                plan: z.record(z.string(), z.unknown()),
              }),
              z.object({
                op: z.literal("update_plan"),
                id: z.string().min(1),
                patch: z.record(z.string(), z.unknown()),
              }),
              z.object({
                op: z.literal("remove_plan"),
                id: z.string().min(1),
              }),
              z.object({
                op: z.literal("move_plan"),
                id: z.string().min(1),
                index: z.number().int().min(0),
              }),
              z.object({
                op: z.literal("add_layer"),
                layer: z.record(z.string(), z.unknown()),
              }),
              z.object({
                op: z.literal("update_layer"),
                id: z.string().min(1),
                patch: z.record(z.string(), z.unknown()),
              }),
              z.object({
                op: z.literal("remove_layer"),
                id: z.string().min(1),
              }),
            ]),
          )
          .min(1)
          .max(100),
      },
    },
    async ({ projetId, ops }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const p = structuredClone(rec.projet) as unknown as Record<string, unknown> & Projet;

        for (const op of ops) {
          if (op.op === "update_meta") {
            if (op.titre !== undefined) p.titre = op.titre;
            if (op.format !== undefined) p.format = op.format;
            if (op.niche !== undefined) p.niche = op.niche;
            if (op.style !== undefined) p.style = op.style;
            if (op.couleurs !== undefined) p.couleurs = op.couleurs;
          } else if (op.op === "add_plan") {
            const nouveau = { id: `plan-${randomUUID().slice(0, 6)}`, ...op.plan } as Plan;
            if (op.index !== undefined && op.index <= p.plans.length) p.plans.splice(op.index, 0, nouveau);
            else p.plans.push(nouveau);
          } else if (op.op === "update_plan") {
            const idx = p.plans.findIndex((x) => x.id === op.id);
            if (idx < 0) return fail(`Plan introuvable : ${op.id}`);
            p.plans[idx] = { ...p.plans[idx], ...op.patch } as Plan;
          } else if (op.op === "remove_plan") {
            p.plans = p.plans.filter((x) => x.id !== op.id);
          } else if (op.op === "move_plan") {
            const idx = p.plans.findIndex((x) => x.id === op.id);
            if (idx < 0) return fail(`Plan introuvable : ${op.id}`);
            const [item] = p.plans.splice(idx, 1);
            p.plans.splice(Math.min(op.index, p.plans.length), 0, item);
          } else if (op.op === "add_layer") {
            const nouveau = { id: `calque-${randomUUID().slice(0, 6)}`, ...op.layer } as Calque;
            p.calques.push(nouveau);
          } else if (op.op === "update_layer") {
            const idx = p.calques.findIndex((x) => x.id === op.id);
            if (idx < 0) return fail(`Calque introuvable : ${op.id}`);
            p.calques[idx] = { ...p.calques[idx], ...op.patch } as Calque;
          } else if (op.op === "remove_layer") {
            p.calques = p.calques.filter((x) => x.id !== op.id);
          }
        }

        const v = verifierProjet(p);
        if (!v.ok) return fail(v.erreurs.join(" ; "));
        await ecrireProjetEspace(espace, projetId, v.projet);
        return json({
          ok: true,
          id: projetId,
          titre: v.projet.titre,
          dureeTotale: dureeTotale(v.projet),
          plansCount: v.projet.plans.length,
          calquesCount: v.projet.calques.length,
          editorUrl: lienEditeur(projetId),
        });
      }),
  );

  server.registerTool(
    "get_transcript",
    {
      title: "Transcrire un média",
      description:
        "Transcrit un son ou une vidéo (chemin 'rushs/...' ou lien https) avec Groq Whisper Large v3 Turbo et renvoie les mots avec leur minutage.",
      inputSchema: {
        source: z.string().min(1).describe("Chemin 'rushs/...' dans montage-rushs ou lien https."),
        langue: z.enum(["fr", "ht"]).optional().describe("fr (français) ou ht (créole haïtien)."),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ source, langue }) =>
      guard(async () => json(await transcrireViaGroq(source, langue))),
  );

  server.registerTool(
    "auto_captions",
    {
      title: "Générer les sous-titres automatiques",
      description:
        "Crée ou remplace les sous-titres automatiques ('auto-...') du projet à partir d'une liste de mots minutés ou en transcrivant directement une source audio/vidéo.",
      inputSchema: {
        projetId: z.string().min(1),
        source: z.string().optional().describe("Chemin 'rushs/...' ou lien https à transcrire si mots n'est pas fourni."),
        langue: z.enum(["fr", "ht"]).optional(),
        mots: z
          .array(z.object({ mot: z.string(), debut: z.number(), fin: z.number() }))
          .optional(),
        motsMax: z.number().int().min(1).max(12).optional(),
      },
    },
    async ({ projetId, source, langue, mots, motsMax }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const p = structuredClone(rec.projet);
        const listeMots = mots ?? (source ? (await transcrireViaGroq(source, langue)).mots : null);
        if (!listeMots?.length) {
          return fail("Fournis soit 'mots', soit 'source' (avec au moins un mot transcrit).");
        }
        const style = trouverStyle(p.niche, p.style);
        const limite = motsMax ?? style?.sousTitres.motsMax ?? 4;
        const nouveaux = grouperMotsEnSousTitres(listeMots, limite);
        p.calques = [...p.calques.filter((c) => !c.id.startsWith("auto-")), ...nouveaux];
        await ecrireProjetEspace(espace, projetId, p);
        return json({
          ok: true,
          ajoutes: nouveaux.length,
          motsParGroupe: limite,
          calquesCount: p.calques.length,
        });
      }),
  );

  server.registerTool(
    "render_frame",
    {
      title: "Aperçu d'une image du montage",
      description:
        "Rend une image PNG de la vidéo à un instant donné (ou pour un plan précis) pour vérifier le cadrage, les sous-titres et les animations.",
      inputSchema: {
        projetId: z.string().min(1),
        instant: z.number().min(0).optional().describe("Moment en secondes (défaut : 0.5 s)."),
        planId: z.string().optional().describe("Si fourni, calcule l'instant au milieu de ce plan."),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ projetId, instant, planId }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        let t = instant ?? 0.5;
        if (planId) {
          let curseur = 0;
          for (const pl of rec.projet.plans) {
            if (pl.id === planId) {
              t = curseur + pl.duree / 2;
              break;
            }
            curseur += pl.duree;
          }
        }
        const apercu = await rendreApercuPng(rec.projet, t);
        return {
          content: [
            {
              type: "image" as const,
              data: apercu.png.toString("base64"),
              mimeType: "image/png",
            },
            {
              type: "text" as const,
              text: JSON.stringify(
                {
                  instant: t,
                  largeur: apercu.largeur,
                  hauteur: apercu.hauteur,
                  planActif: apercu.planActif,
                  transitionActive: apercu.transitionActive,
                  sousTitresActifs: apercu.sousTitresActifs,
                },
                null,
                2,
              ),
            },
          ],
        };
      }),
  );

  server.registerTool(
    "align_cuts",
    {
      title: "Aligner les coupes sur les temps de la musique",
      description:
        "Étape 8 : aligne les coupes entre plans sur les repères de temps forts du projet (champ reperes, posés par l'analyse du son dans l'éditeur sur le téléphone). L'analyse audio elle-même reste côté éditeur : le serveur ne décode pas les fichiers, pour rester gratuit. Sans repères, demande à Max de lancer « Couper les plans sur la musique » dans la feuille Projet de l'éditeur.",
      inputSchema: {
        projetId: z.string().min(1),
        tolerance: z.number().min(0).max(2).optional().describe("Distance maximale, en secondes, entre une coupe et un temps pour l'aligner. Choix technique, défaut 0,35."),
      },
    },
    async ({ projetId, tolerance }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) return fail(`Projet invalide : ${v.erreurs.join(" ; ")}`);
        const projet = v.projet;
        if (!projet.reperes.length) {
          return fail("Aucun repère de temps dans ce projet. L'analyse de la musique se fait dans l'éditeur, feuille Projet, « Couper les plans sur la musique ».");
        }
        const durees = alignerCoupes(projet.plans.map((plan) => plan.duree), projet.reperes, tolerance ?? 0.35);
        projet.plans = projet.plans.map((plan, i) => ({ ...plan, duree: durees[i] }));
        await ecrireProjetEspace(espace, projetId, projet);
        return json({ ok: true, reperes: projet.reperes.length, durees, dureeTotale: dureeTotale(projet) });
      }),
  );

  server.registerTool(
    "make_clips",
    {
      title: "Créer des clips depuis une vidéo longue",
      description:
        "Étape 11 : crée un nouveau projet séparé par segment donné, depuis un plan vidéo long du projet (le plus long par défaut, ou planId). Les moments debut et fin sont en secondes depuis le début du plan, dans le temps du projet. Chaque clip reprend le même fichier avec debutSource et la durée du segment, la niche, le style et les couleurs, et les sous-titres et sons du segment recalés. Le projet d'origine n'est ni modifié ni supprimé. Pour proposer les segments, utilise get_transcript ou les sous-titres du projet, ou demande à Max de lancer « Proposer des clips » dans la feuille Projet de l'éditeur (analyse des silences et des temps forts sur son téléphone). Note : lire et écrire les projets demande SUPABASE_SERVICE_ROLE_KEY dans les réglages Vercel du serveur ; sans elle, cet outil échoue proprement.",
      inputSchema: {
        projetId: z.string().min(1),
        planId: z.string().optional().describe("Plan vidéo à découper. Par défaut : le plan vidéo le plus long."),
        segments: z
          .array(
            z.object({
              debut: z.number().min(0).describe("Début du segment, en secondes depuis le début du plan."),
              fin: z.number().positive().describe("Fin du segment, en secondes depuis le début du plan."),
              titre: z.string().min(1).max(120).optional(),
            }),
          )
          .min(1)
          .max(50),
        format: z.enum(["9:16", "16:9"]).optional().describe("Format des clips. Par défaut : celui du projet d'origine."),
        fond: z
          .enum(["plein", "flou", "couleur"])
          .optional()
          .describe("Fond de recadrage quand le format change : plein cadre, fond flouté de la même image, ou couleur du projet. Par défaut : flou."),
      },
    },
    async ({ projetId, planId, segments, format, fond }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) return fail(`Projet invalide : ${v.erreurs.join(" ; ")}`);
        const choix = planVideoChoisi(v.projet, planId);
        if (!choix) return fail("Aucun plan vidéo trouvé dans ce projet. Ajoute d'abord la vidéo longue avec import_media.");
        const clips = [];
        for (const [i, segment] of segments.entries()) {
          const clip = projetClip(v.projet, choix.plan.id, segment, {
            format,
            fond,
            titre: segment.titre ?? `${v.projet.titre} clip ${i + 1}`,
          });
          const id = `p-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`;
          await ecrireProjetEspace(espace, id, clip);
          clips.push({
            id,
            titre: clip.titre,
            format: clip.format,
            duree: clip.plans[0].duree,
            sousTitres: clip.calques.filter((c) => c.type === "sous-titre").length,
            editorUrl: lienEditeur(id),
          });
        }
        return json({ ok: true, clips, projetOrigineInchange: projetId });
      }),
  );

  server.registerTool(
    "change_format",
    {
      title: "Changer le format du projet",
      description:
        "Étape 11 : passe un projet en 9:16 ou en 16:9 en gardant le sujet au centre. Par défaut, crée une copie dans le nouveau format et laisse l'original intact ; avec copie false, modifie le projet en place. Les plans vidéo et image sans recadrage reçoivent le fond choisi (flou par défaut : image entière sur fond flouté de la même image ; plein : plein cadre recadré ; couleur : image entière sur la couleur sombre du projet). La position du sujet se règle ensuite plan par plan (champ recadrage x et y, via edit_timeline). Les animations et les sous-titres s'adaptent déjà au format dans le rendu. Note : lire et écrire les projets demande SUPABASE_SERVICE_ROLE_KEY dans les réglages Vercel du serveur ; sans elle, cet outil échoue proprement.",
      inputSchema: {
        projetId: z.string().min(1),
        format: z.enum(["9:16", "16:9"]),
        copie: z.boolean().optional().describe("Vrai par défaut : nouveau projet, original intact. Faux : modification en place."),
        fond: z.enum(["plein", "flou", "couleur"]).optional(),
      },
    },
    async ({ projetId, format, copie, fond }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) return fail(`Projet invalide : ${v.erreurs.join(" ; ")}`);
        const nouveau = changerFormatProjet(v.projet, format, fond ?? "flou");
        if (copie === false) {
          await ecrireProjetEspace(espace, projetId, nouveau);
          return json({ ok: true, id: projetId, format, copie: false, editorUrl: lienEditeur(projetId) });
        }
        nouveau.titre = `${v.projet.titre} (${format})`.slice(0, 120);
        const id = `p-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`;
        await ecrireProjetEspace(espace, id, nouveau);
        return json({ ok: true, id, titre: nouveau.titre, format, copie: true, editorUrl: lienEditeur(id) });
      }),
  );

  server.registerTool(
    "set_plan_effects",
    {
      title: "Effets avancés d'un plan (étape 12)",
      description:
        "Étape 12 : pose ou retire les effets avancés d'un plan. lut : préréglage de couleur nommé (cinema-chaud, cinema-froid, vintage, noir-profond, vif, pastel, coucher-soleil, nuit-bleue). masque : forme visible (rectangle, cercle ou bande, centre x et y en %, largeur et hauteur en %, bord doux, inverser). fondVert : retire un fond uni (couleur clé au format #rrggbb, tolerance 0 à 0,9, douceur du bord, fond de remplacement facultatif), pour les plans vidéo et image filmés devant un fond vert ou bleu. Passe null pour retirer un effet, laisse un champ absent pour ne pas y toucher. Les mêmes réglages existent dans l'éditeur, panneau Modifier du plan. Note : lire et écrire les projets demande SUPABASE_SERVICE_ROLE_KEY dans les réglages Vercel du serveur ; sans elle, cet outil échoue proprement.",
      inputSchema: {
        projetId: z.string().min(1),
        planId: z.string().min(1),
        lut: z.enum(LUTS).nullable().optional(),
        masque: schemaMasque.nullable().optional(),
        fondVert: schemaFondVert.nullable().optional(),
      },
    },
    async ({ projetId, planId, lut, masque, fondVert }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) return fail(`Projet invalide : ${v.erreurs.join(" ; ")}`);
        const plan = v.projet.plans.find((pl) => pl.id === planId);
        if (!plan) return fail(`Plan introuvable : ${planId}. Plans du projet : ${v.projet.plans.map((pl) => pl.id).join(", ")}.`);
        if (lut !== undefined) {
          if (lut === null) delete plan.lut;
          else plan.lut = lut;
        }
        if (masque !== undefined) {
          if (masque === null) delete plan.masque;
          else plan.masque = masque;
        }
        if (fondVert !== undefined) {
          if (fondVert === null) delete plan.fondVert;
          else plan.fondVert = fondVert;
        }
        const apres = verifierProjet(v.projet);
        if (!apres.ok) return fail(`Projet invalide après modification : ${apres.erreurs.join(" ; ")}`);
        await ecrireProjetEspace(espace, projetId, apres.projet);
        const modifie = apres.projet.plans.find((pl) => pl.id === planId);
        return json({
          ok: true,
          id: projetId,
          planId,
          lut: modifie?.lut ?? null,
          masque: modifie?.masque ?? null,
          fondVert: modifie?.fondVert ?? null,
          editorUrl: lienEditeur(projetId),
        });
      }),
  );

  server.registerTool(
    "add_plan_3d",
    {
      title: "Ajouter un plan 3D (étape 13)",
      description:
        "Étape 13 : ajoute un plan 3D au projet. Une forme (cube, sphere, anneau ou pyramide) tourne dans la lumière avec son ombre portée, aux couleurs du projet, avec un texte en perspective dessous si texte est donné. couleur : couleur de la forme au format #rrggbb, absente elle prend l'accent du projet. fond : sombre, clair ou accent, une des couleurs du projet. taille : 0,3 à 2, 1 est la taille de base. vitesseRotation : tours par seconde, de -2 à 2, 0 ne tourne pas, négatif tourne dans l'autre sens. ombre : ombre portée sous la forme, vrai par défaut. modele : lien https d'un modèle GLB ou GLTF qui remplace la forme ; le site qui l'héberge doit laisser le navigateur le lire, sinon le rendu s'arrête avec un message clair. index : place du plan dans la liste, par défaut à la fin. Les mêmes réglages existent dans l'éditeur, bouton 3D puis Modifier. Note : lire et écrire les projets demande SUPABASE_SERVICE_ROLE_KEY dans les réglages Vercel du serveur ; sans elle, cet outil échoue proprement.",
      inputSchema: {
        projetId: z.string().min(1),
        duree: z.number().positive().max(120).default(3),
        forme: z.enum(FORMES_3D).default("cube"),
        texte: z.string().max(60).default(""),
        couleur: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/, "Couleur au format #rrggbb attendue.")
          .optional(),
        fond: z.enum(FONDS_3D).default("sombre"),
        taille: z.number().min(0.3).max(2).default(1),
        vitesseRotation: z.number().min(-2).max(2).default(0.25),
        ombre: z.boolean().default(true),
        modele: z.string().url().optional(),
        index: z.number().int().min(0).optional(),
      },
    },
    async ({ projetId, duree, index, ...reglages }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) return fail(`Projet invalide : ${v.erreurs.join(" ; ")}`);
        const contenu = schemaContenu3D.parse({ type: "3d", ...reglages });
        const plan: Plan = {
          id: `plan-${randomUUID().slice(0, 6)}`,
          duree,
          contenu,
          imagesCles: [],
          transition: { type: "coupe", duree: 0.4 },
          flouMouvement: false,
        };
        if (index !== undefined && index <= v.projet.plans.length) v.projet.plans.splice(index, 0, plan);
        else v.projet.plans.push(plan);
        const apres = verifierProjet(v.projet);
        if (!apres.ok) return fail(`Projet invalide après ajout : ${apres.erreurs.join(" ; ")}`);
        await ecrireProjetEspace(espace, projetId, apres.projet);
        return json({
          ok: true,
          planId: plan.id,
          contenu,
          plansCount: apres.projet.plans.length,
          dureeTotale: dureeTotale(apres.projet),
          editorUrl: lienEditeur(projetId),
        });
      }),
  );


  const DESCRIPTION_SCENE_LIBRE =
    "Scène libre, étapes 15 à 31 : compose ta propre animation au lieu de choisir dans le catalogue. elements : liste d'éléments, chacun avec id unique et type parmi texte, rectangle, cercle, ligne, fleche, image, video, trace, compteur, groupe, particules, forme-extrudee. Un élément video joue src dans sa boîte avec debutSource, vitesse et volume, comme une image animée posable devant le fond. x et y : centre en % du cadre, 50 et 50 au milieu. largeur et hauteur : taille en % du cadre. couleur au format #rrggbb. texte et tailleTexte (px sur 1080 de large) pour un texte. Pour ligne et fleche, x et y sont le départ, x2 et y2 l'arrivée, epaisseur le trait. Pour trace, points est la liste des points du tracé en % du cadre, par exemple une frontière ou un itinéraire. dessin { debut, duree, courbe } fait se dessiner un trait ou un tracé. revelation { direction, debut, duree } dévoile un élément depuis un bord. texteMode lettre ou mot, texteDebut et textePas font arriver un texte progressivement. compteur { de, a, debut, duree, decimales, prefixe, suffixe } anime un nombre. ordre règle l'empilement, plus grand par-dessus. Étape 20, parentage : parent donne l'id d'un autre élément du même niveau, l'élément le suit partout, son x et son y deviennent un décalage en % depuis le centre du parent (0 et 0 : posé sur le parent, pour ligne, fleche et trace x2, y2 et points sont aussi des décalages depuis ce centre), et déplacement, rotation, échelle et opacité du parent s'ajoutent aux siens, donc un parent qui tourne fait tourner son enfant autour de lui. Utile pour une étiquette qui suit un point, un satellite, une flèche attachée. Étape 20, précomposition : un élément de type groupe contient enfants, la liste de ses éléments, dont le x et le y sont des décalages depuis le centre du groupe ; le groupe a ses propres images clés et bouge, tourne, grandit et s'efface d'un bloc pendant que chaque enfant garde ses images clés, et un groupe peut contenir un groupe. Utile pour une carte complète, un badge, un personnage simple réutilisé. Dans un groupe, parent vise un frère du même groupe. Ids uniques dans toute la scène, cycles de parentage refusés. Étape 21, caméra de scène : camera { imagesCles: liste de { t, x, y, zoom, rotation, courbe } } filme toute la scène, t en secondes depuis le début du plan, x et y décalage du centre visé en % du cadre (0 et 0 au centre, x positif vise vers la droite et la scène glisse vers la gauche), zoom 1 vue normale, 2 zoom deux fois, rotation en degrés de la caméra (la scène tourne en sens inverse). Exemple zoom carte : { t: 0, zoom: 1 } puis { t: 3, x: 15, y: 5, zoom: 2.2, courbe: standard } plonge vers le point visé. profondeur sur chaque élément, de -2 à 2, règle la parallaxe quand la caméra bouge : 0 plan normal, 1 premier plan qui traverse plus fort, -1 fond qui bouge moins, -2 collé à l'écran, la caméra ne le bouge pas, parfait pour un titre fixe pendant un zoom. La profondeur d'un groupe ou d'un parent s'ajoute à celle de l'enfant. Sans caméra, ou caméra au repos, la profondeur ne change rien à l'image : compose la scène, puis filme. Étape 22, particules : un élément de type particules est un émetteur, x et y son centre, largeur et hauteur sa zone d'émission en % du cadre, couleur la couleur des particules. Son champ particules règle l'effet : effet parmi poussiere, etincelles, pluie, neige, personnalise, puis au choix nombre (particules vivantes au plus, plafond technique 240 par émetteur et 600 dans la scène pour le téléphone), debit (naissances par seconde, 120 au plus), vitesse en % de hauteur par seconde, direction en degrés (0 droite, 90 bas, -90 haut), dispersion en degrés, gravite en % de hauteur par seconde carrée (positive vers le bas), vent vers la droite, taille en px sur 1080, couleur2 mélangée à la première, opacite, dureeVie en secondes, balancement latéral, graine, debut en secondes, dureeEmission, boucle. Tout réglage absent prend la valeur du préréglage : { type: particules, particules: { effet: pluie } } suffit pour une pluie. La graine rend le tirage déterministe : même graine et même instant, même image dans render_frame et dans l'export, change la graine pour un autre tirage. En boucle, l'effet est déjà plein au début, comme une pluie déjà tombée. Sans boucle, une seule salve : les étincelles partent au debut et retombent avec la gravité, parfait pour un impact ou une révélation. La pluie et la neige naissent en haut de la zone et tombent, la poussière flotte dans la zone, les étincelles partent du centre. Un émetteur peut suivre un parent, vivre dans un groupe, avoir ses images clés et une profondeur de parallaxe comme les autres éléments ; la gravité reste vers le bas de l'écran même sous la caméra. Étape 22, lumière : lueur { couleur, rayon en px sur 1080, intensite de 0 à 1 } pose un halo autour d'un élément, couleur absente égale couleur de l'élément. ombre { couleur, decalageX, decalageY, flou en px sur 1080, opacite } pose une ombre portée réglable. Lueur et ombre valent pour texte, formes, image, ligne, fleche, trace, compteur et particules, pas pour le groupe lui-même : pose-les sur ses enfants. Étape 23, masque libre : masqueLibre { points, inverser, douceur, imagesCles } découpe l'élément selon un polygone. points est la liste des sommets en % de la boîte de l'élément (largeur et hauteur) : 0 et 0 en haut à gauche de la boîte, 100 et 100 en bas à droite, au-delà accepté, au moins 3 points dans l'ordre du tour. Exemple losange : points [{x:50,y:0},{x:100,y:50},{x:50,y:100},{x:0,y:50}]. Seule la partie dans le polygone reste visible ; inverser true creuse l'intérieur et garde le reste. douceur adoucit le bord, en px sur 1080, 0 bord net. imagesCles anime le polygone point par point : liste de { t, points, courbe }, chaque forme à son instant en secondes, chaque point voyage vers le point de même rang de la forme suivante avec la courbe d'arrivée ; les formes peuvent avoir un nombre de points différent, un triangle peut devenir un losange. Sans image clé, la forme de base reste fixe. Le masque vaut pour tous les types et suit l'élément, son parent, son groupe et la caméra. Sur un groupe, la boîte est celle du groupe et le masque découpe tous les enfants d'un bloc, parfait pour révéler une carte entière dans une forme ; un enfant peut porter en plus son propre masque, les deux se croisent. Utile pour une fenêtre en forme libre, un iris qui s'ouvre, une découpe diagonale animée. Étape 23, déformation : deformation { echelleX, echelleY, inclinaisonX, inclinaisonY, rotationX, rotationY, perspective, courbure, imagesCles } pour texte, compteur, image, rectangle, cercle et forme-extrudee, refusée sur groupe, ligne, fleche, trace et particules. echelleX et echelleY étirent séparément, 1 neutre. inclinaisonX penche le haut, inclinaisonY penche le côté, en degrés. rotationY tourne comme une porte, rotationX bascule vers le haut ou le bas, perspective est la distance de l'œil en px sur 1080, 900 par défaut, plus petite effet plus fort : une affiche posée sur un mur en biais, un titre qui se redresse. courbure, texte et compteur seulement, pose le texte en arc : positive milieu relevé et bords plus bas, négative l'inverse, de -100 à 100. imagesCles anime la déformation : liste de { t, echelleX, echelleY, inclinaisonX, inclinaisonY, rotationX, rotationY, courbure, courbe }, un champ absent dans une image vaut sa valeur neutre, échelles 1 et angles 0. Sans image clé, les valeurs de base restent fixes. Le masque se pose dans le cadre : un élément déformé bouge sous sa fenêtre de masque, qui suit sa position mais pas son étirement. Dans render_frame, le masque et l'arc sont exacts, la perspective est approchée en écrasement, l'export fait la vraie perspective. Étape 24, flou de mouvement : flouMouvement { intensite, seuil, maxFlou, imagesCles } sur un élément, sur un groupe (transmis aux enfants sans réglage propre), ou en paramètre de scène dans add_free_scene et set_free_scene (réglage par défaut de tous les éléments, un élément avec son propre réglage garde le sien). La vitesse réelle de l'élément à l'écran est mesurée, parent, groupe et caméra compris : plus il va vite, plus le flou gaussien s'étire dans le sens du mouvement, comme une vraie caméra. intensite de 0 à 2, 0 éteint, 1 rendu caméra habituel. seuil : vitesse en % de hauteur du cadre par seconde sous laquelle rien ne floute, 25 par défaut, pour garder les mouvements lents nets. maxFlou borne la longueur du flou en px sur 1080, 36 par défaut, 80 au plus, plafond technique pour le téléphone avec 60 éléments flous au plus dans la scène. imagesCles anime intensite et maxFlou : liste de { t, intensite, maxFlou, courbe }. Pose-le sur les éléments rapides, un titre qui traverse, une flèche qui fonce, un zoom de caméra ; un élément immobile ou lent reste net tout seul. Ne pas confondre avec le flou de mouvement du plan entier. Limite : flou gaussien directionnel selon les composantes de la vitesse, pas une traînée échantillonnée image par image. Étape 24, étalonnage : etalonnage { contraste, saturation, temperature, teinte, niveauNoir, niveauBlanc, grain, vignettage, graineGrain, imagesCles } en paramètre de scène, ou sur un élément, ou sur un groupe (transmis aux enfants sans réglage propre, sans cumul). contraste et saturation valent 1 au neutre, saturation 0 donne du noir et blanc. temperature de -1 froid vers le bleu à 1 chaud vers le rouge. teinte tourne les couleurs en degrés, de -180 à 180. niveauNoir et niveauBlanc resserrent les niveaux : sous niveauNoir tout devient noir, au-dessus de niveauBlanc tout devient blanc, par exemple niveauNoir 0,08 et niveauBlanc 0,92 donnent une image plus punchy. grain de 0 à 1 et vignettage de 0 à 1 sont des effets de cadre, étalonnage de scène seulement, refusés sur un élément : le grain est déterministe par graineGrain, même graine et même instant même grain dans render_frame et dans l'export, et il bouge d'une image à l'autre comme un grain de film ; le vignettage assombrit les coins. imagesCles anime chaque réglage : liste de { t, contraste, saturation, temperature, teinte, niveauNoir, niveauBlanc, grain, vignettage, courbe }, un champ absent dans une image vaut sa valeur neutre, parfait pour passer d'une image froide et plate à une image chaude et contrastée pendant le plan. Même filtre couleur dans render_frame et dans l'export. Étape 25, expressions simples : chaque élément peut porter expressions, une liste de règles sûres en liste fermée, aucun code libre. Sept règles seulement. suivre { regle: suivre, cible, retard, amorti, force, decalageX, decalageY } : le centre de l'élément suit le centre de la cible du même niveau, retard en secondes (0,3 par défaut, 5 au plus), amorti adoucit en moyennant la cible passée (0 à 2), force de 0 à 1 mélange avec sa propre animation, decalageX et decalageY en % posent l'élément à côté de la cible. Parfait pour un halo, une ombre ou une étiquette qui traîne derrière un sujet. regarder { regle: regarder, cible, decalageAngle, force } : la rotation vise la cible du même niveau, l'axe vers la droite de l'élément pointe vers elle, decalageAngle corrige si le dessin pointe ailleurs, 90 si le dessin pointe vers le haut. Parfait pour une flèche, un œil ou un personnage qui suit du regard. osciller { regle: osciller, propriete, amplitude, periode, phase, debut, forme } : va-et-vient régulier sur x, y, rotation, echelle ou opacite, amplitude en % pour x et y (50 au plus), en degrés pour rotation, en part pour echelle et opacite (1 au plus, 0,12 donne un pulse de 12 %), periode en secondes, phase de 0 à 1 pour décaler plusieurs éléments, forme sinus ou triangle. Une règle osciller par propriété. boucle { regle: boucle, periode, mode, debut } : rejoue les images clés de l'élément toutes les periode secondes, mode boucle ou aller-retour, debut en secondes. Il faut des images clés. progression { regle: progression, propriete, de, a, debut, duree, courbe } : lie opacite, echelle, rotation, x ou y à l'avancement du plan, de la valeur de vers la valeur a ; sans duree, de debut jusqu'à la fin du plan. opacite remplace l'opacité (0 à 1), echelle multiplie l'échelle (0 à 4), rotation en degrés, x et y en % s'ajoutent. Une règle progression par propriété. compteur-progression { regle: compteur-progression, de, a, debut, duree, courbe } : seulement sur un élément compteur, la valeur suit l'avancement du plan au lieu du debut et de la duree du compteur, de et a absents gardent ceux du compteur. decalage-cles { regle: decalage-cles, cible, decalage, force } : copie les images clés de la cible du même niveau, décalées de decalage secondes (positif en retard, négatif en avance, 10 au plus), mélangées par force ; la boucle de la cible est copiée aussi. Parfait pour une vague, des barres ou des lettres qui rebondissent à tour de rôle : anime le premier, les autres copient avec un décalage croissant. Ordre de calcul fixe : boucle, decalage-cles, suivre, regarder, osciller, progression, donc un osciller s'ajoute après un suivre. Règles strictes, refusées avec un message clair : cible existante au même niveau (dans un groupe, la cible est un frère du groupe), jamais soi-même, aucun cycle entre parentage et expressions, chaîne de dépendances de 6 maillons au plus, une seule règle suivre, regarder, boucle, decalage-cles et compteur-progression par élément, 8 expressions par élément et 120 dans la scène au plus, aucun champ inconnu. Tout est déterministe, sans hasard ni état : même scène et même instant, même image dans render_frame et dans l'export. Exemple combiné : un soleil traverse en images clés, un halo le suit avec retard et amorti en pulsant par osciller echelle, une flèche le regarde, un titre grandit par progression echelle, trois points rebondissent par boucle et decalage-cles, un compteur monte par compteur-progression. Étape 26, suivi de mouvement sur vidéo : videoFond { src, debutSource, vitesse, volume, recadrageX, recadrageY, nom, auteur, licence, pageSource } pose une vraie vidéo derrière les éléments, plein cadre recadré, le moment source vaut debutSource plus le moment du plan fois vitesse. pistesSuivi est la liste des pistes, chacune { id, nom, source correlation, manuelle ou ia, etat prete ou a-analyser, depart { t, x, y }, rayonMotif, rayonRecherche, pasAnalyse, points: liste de { t, x, y, confiance, echelle } } avec x et y en % du cadre et t en secondes depuis le début du plan, points dans l'ordre du temps, 8 pistes et 600 points par piste au plus. Un élément se colle à une piste par suivi { piste, decalageX, decalageY, force, suivreEchelle } : son centre, ou le départ pour ligne et fleche, se pose sur le point suivi plus le décalage, parfait pour une étiquette, une flèche ou un halo collés à un sujet qui bouge. Plusieurs éléments peuvent partager la même piste. Suivi seulement au niveau le plus haut, sans parent, pas dans un groupe. Caméra de scène et vidéo de fond ensemble sont refusées, car la caméra déplace les éléments, pas la vidéo. Pour faire suivre un point réel : pose videoFond, puis appelle track_motion avec le plan, l'élément et le point de départ en % du cadre au moment choisi, puis dis à Maxime d'ouvrir l'éditeur, section Suivi de mouvement du plan, et de toucher Lancer le suivi : l'analyse par corrélation de motif tourne gratuitement dans son navigateur, sans compte ni clé, le serveur ne décode pas la vidéo. Si tu connais déjà les positions, donne les points à track_motion ou dans pistesSuivi avec source ia et etat prete. Limites : un seul point par piste, motif avec du détail, pas de rotation ni de changement d'échelle suivis par la corrélation, point perdu si le sujet sort ou passe derrière quelque chose, confiance de chaque point gardée, correction au doigt dans l'éditeur. Dans render_frame, les éléments suivis sont à leur vraie position mais la vidéo de fond n'est pas décodée, elle se voit dans l'éditeur et dans l'export. Étape 27, rotoscopie simple : un élément image ou video peut porter detourage { mode personne, fond-uni ou masque-anime, etat a-detourer ou prete, seuil, douceurBord, retrecir, pasAnalyse, couleurFond } et son contour vit dans masqueLibre, polygone fixe pour une image, images clés de polygones pour une vidéo, 100 points et 60 contours au plus, 4 sujets détourés par scène au plus. Le détourage se calcule gratuitement dans le navigateur du téléphone de Maxime, section Rotoscopie de l'éditeur : personne avec le modèle libre MediaPipe Selfie Segmentation chargé à la demande sans compte ni clé, fond-uni par distance de couleur pour un objet devant un fond uni, masque-anime posé et animé à la main. Le serveur ne décode ni image ni vidéo. Pour désigner un sujet, appelle plutôt cutout_subject, puis dis à Maxime de lancer le détourage dans l'éditeur, sauf si tu fournis toi-même les contours datés à cutout_subject, alors le sujet est prêt tout de suite. Compose le fond, la carte ou les particules sous le sujet avec un ordre plus petit, le sujet devant avec un ordre plus grand. Dans render_frame, le contour est le vrai, une vidéo sujet y est un cadre nommé car le serveur ne la décode pas. Limites : un seul sujet, portrait bien visible pour le mode personne, contour simplifié pas cheveu par cheveu, geste vidéo très rapide interpolé entre contours. Étape 28, ressorts et physique : chaque élément, groupe compris, peut porter physique, qui s'ajoute après ses images clés et ses expressions, autour de sa place posée par x et y. Deux modes. ressort { mode: ressort, debut, departX, departY, raideur, amortissement, masse, vitesseX, vitesseY, echelleDepart, rotationDepart } : l'élément part du décalage departX et departY en % du cadre par rapport à sa place, par exemple departX -70 pour arriver de la gauche ou departY -35 pour arriver d'en haut, et un ressort le ramène à sa place en dépassant puis en se posant. debut est le délai en secondes, parfait pour faire arriver les éléments un par un. raideur règle la vitesse du retour, 120 par défaut, plus grand plus rapide. amortissement règle les rebonds, 0,35 par défaut, petit rebondit beaucoup, 1 se pose sans dépasser, plus de 1 revient lentement sans rebond. masse, 1 par défaut, ralentit le ressort à raideur égale, un élément lourd arrive plus lentement. vitesseX et vitesseY lancent l'élément au départ en % du cadre par seconde. echelleDepart, 0,6 par exemple, et rotationDepart en degrés partent décalées et reviennent à la normale avec le même ressort, parfait pour une carte ou un badge qui arrive en grossissant. chute { mode: chute, debut, hauteur, departX, sol, gravite, rebond, vitesseX, vitesseY, frottement, ecrasement, rotationVitesse } : l'élément part hauteur % au-dessus de son sol, 45 par défaut, et tombe sous gravite en % de hauteur du cadre par seconde carrée, 220 par défaut, puis rebondit sur le sol de plus en plus bas jusqu'à se poser. Pose l'élément à sa place finale, sol vaut 0 par défaut, ou décale sol en % si le point de pose est sous ou sur sa place. rebond est la part de vitesse gardée à chaque impact, 0,65 par défaut, 0 pose sans rebond pour un titre qui tombe et se pose, proche de 0,9 pour une balle qui rebondit longtemps. departX et vitesseX lancent de côté, vitesseY négative lance vers le haut. frottement retire une part de la vitesse horizontale à chaque impact et fait glisser jusqu'à l'arrêt une fois posé. ecrasement, 0,25 par défaut, écrase en hauteur au moment de l'impact comme une balle molle, éléments en boîte. rotationVitesse tourne pendant la chute en degrés par seconde et s'arrête à la pose. Avant debut, l'élément attend à son point de départ : pour le cacher avant, pose une image clé opacité 0 au début puis opacité 1 au debut. Un groupe avec physique bouge d'un bloc, un enfant peut rebondir dans son groupe ou sous son parent, et les expressions restent possibles, par exemple osciller après la pose. Physique et suivi de mouvement ensemble sont refusés. 60 éléments avec physique au plus dans une scène, plafond technique. Tout est déterministe, formules directes sans hasard ni état : même scène et même instant, même image dans render_frame et dans l'export. Exemple : un titre en chute rebond 0,42 qui se pose avec un petit rebond, une balle en chute rebond 0,72 lancée de côté, une carte groupe en ressort departX -85 avec echelleDepart 0,85. Ces valeurs sont des choix techniques modifiables, règle-les selon le rendu voulu et vérifie avec render_frame à plusieurs instants, pendant la chute et après la pose. Étape 29, audio qui pilote l'animation : pistesAudio est la liste des pistes de niveaux sonores de la scène, chacune { id, nom, source calque, video-fond, ia ou manuelle, etat prete ou a-analyser, calqueId, src, debutSource, vitesse, decalage, pas, niveaux } avec niveaux liste de nombres de 0 silence à 1 plus fort, un toutes les pas secondes depuis le début du plan plus decalage, 0,05 par défaut, 4 pistes et 3600 niveaux par piste au plus. Un élément se pilote par audioPilote { piste, propriete, force, seuil, lissage, inverser } : propriete echelle grandit l'élément avec le son, facteur 1 plus force fois le niveau, parfait pour un cercle qui pulse sur la voix ou un titre qui respire, force 0,35 par défaut, 0 à 2. propriete echelleY grandit la hauteur seule, parfait pour une barre qui suit la musique, éléments en boîte seulement (texte, compteur, image, vidéo, rectangle, cercle, forme-extrudee), pas sur un groupe ni un parent suivi, force 1,2 par défaut. propriete opacite fait suivre l'opacité, de 1 moins force dans le silence à 1 au plus fort, force 0,7 par défaut, 0 à 1. propriete x ou y glisse la position de force % du cadre au plus fort, force négative pour monter ou partir à gauche quand le son monte, -6 en y par défaut pour un petit saut sur les temps forts, -50 à 50. seuil de 0 à 0,95 ignore les niveaux sous lui, bruit de fond compris, puis remet le reste de 0 à 1, 0,08 par défaut. lissage en secondes adoucit le niveau autour de l'instant, 0 suit chaque attaque, 0,12 par défaut, 0,3 mouvement doux. inverser true retourne le niveau, le silence donne 1 et le plus fort 0, pour un halo qui s'efface quand la voix parle. Le pilotage s'ajoute après images clés, expressions et physique, autour de la place posée. Un groupe piloté bouge d'un bloc sauf en echelleY, plusieurs éléments peuvent partager la même piste avec des propriétés et forces différentes, 60 éléments pilotés au plus. Pour piloter avec un vrai son du projet, appelle plutôt audio_drive : il désigne l'élément et le calque son, la piste part a-analyser et Maxime lance l'analyse gratuite dans l'éditeur, section Audio qui pilote l'animation, car le serveur ne décode pas le son. Si tu connais déjà les niveaux, donne-les dans pistesAudio avec source ia et etat prete, le pulse est vrai tout de suite dans render_frame. La piste gardée dans le projet rend le même pulse dans l'aperçu du téléphone, render_frame et l'export, sans redécoder. Si le son bouge dans le projet après l'analyse, relancer l'analyse dans l'éditeur. Exemple : un cercle echelle force 0,45 seuil 0,1 sur la voix, une barre echelleY force 1,6 lissage 0,05 sur la musique, un titre echelle force 0,12 lissage 0,3 seuil 0,2 qui respire sur les temps forts. extrusion, texte 3D et formes extrudées, étape 31 : pose extrusion sur un texte, un compteur, un rectangle ou un cercle, ou crée un élément forme-extrudee, pour donner une épaisseur avec côtés ombrés et ombre au sol, calculée en SVG sans WebGL, même image dans l'aperçu, render_frame et l'export. Exemple titre 3D : { id: titre, type: texte, x: 50, y: 32, largeur: 92, hauteur: 24, texte: STUDIO MONTAGE, tailleTexte: 120, couleur: #efeeea, extrusion: { police: titre, epaisseur: 56, couleurFace: #efeeea, couleurCote: #1f3fe0, rotationY: -24, rotationX: -12, lumiereAngle: -55, imagesCles: [{ t: 0, rotationY: 48, epaisseur: 20 }, { t: 1.4, rotationY: -26, epaisseur: 64, courbe: entree }] } } : le titre tourne puis se pose, épaisseur visible. Exemple forme : { id: etoile, type: forme-extrudee, x: 50, y: 64, largeur: 38, hauteur: 21, couleur: #e0a31f, extrusion: { forme: etoile, branches: 5, epaisseur: 72, couleurFace: #e0a31f, couleurCote: #8a5a00, rotationY: -30 } }. forme vaut rectangle, cercle, anneau, etoile ou polygone pour forme-extrudee, un rectangle ou un cercle extrudé garde sa forme. police vaut titre (Anton, titres courts en capitales), texte (Inter) ou mono (JetBrains Mono), texte et compteur seulement, 4 lignes au plus. epaisseur de 0 à 160 px sur 1080, 40 à 80 donne une vraie présence, 0 face plate. profondeur de -60 à 60 avance ou recule l'élément, la position dans la scène reste x et y, la taille largeur et hauteur, en % du cadre. couleurFace absente vaut couleur de l'élément, couleurCote absente vaut la face assombrie, couleurArriere pour la face arrière. lumiereAngle dit d'où vient la lumière en degrés, 0 par la droite, -90 par le haut, lumiereIntensite de 0 à 1 règle le contraste des côtés. ombre { couleur, decalageX, decalageY, flou, opacite } règle l'ombre au sol, absente ombre douce par défaut, opacite 0 la coupe. rotationY négative montre le côté droit, positive le gauche, rotationX négative montre le côté bas, positive le dessus, de -80 à 80, à 0 et 0 face de front épaisseur cachée, donc garde un angle pour montrer l'épaisseur. branches de 3 à 12 pour les pointes de l'étoile ou les côtés du polygone, rayonInterieur de 0,15 à 0,9 pour le trou de l'anneau ou le creux de l'étoile, biseau de 0 à 24 pour le liseré de lumière du bord. extrusion.imagesCles anime epaisseur, profondeur, rotationX, rotationY et lumiereAngle, un champ absent y vaut la valeur de base, parfait pour un titre qui tourne puis se pose ou une forme qui se retourne. Le texte extrudé est en couches décalées propres, pas en vraie géométrie de lettres, les formes sont de vraies extrusions polygone par polygone, et le plan 3D de add_plan_3d reste pour un vrai modèle qui tourne. Courbure en arc et révélation par bord refusées avec extrusion, 40 éléments extrudés au plus par scène. Un élément extrudé peut aussi vivre dans les elements d'une transition libre. imagesCles : liste de { t, x, y, echelle, rotation, opacite, courbe }, t en secondes depuis le début du plan, x et y décalages en % ajoutés à la position, courbe entree, sortie, standard ou lineaire. fond : sombre, clair ou accent. Après création, regarde render_frame au milieu du plan et corrige avec set_free_scene si besoin.";

  server.registerTool(
    "add_free_scene",
    {
      title: "Créer une animation libre composée par l'IA (étapes 15 à 31)",
      description: DESCRIPTION_SCENE_LIBRE + " index : place du plan, par défaut à la fin. camera, etalonnage, flouMouvement, videoFond, pistesSuivi et pistesAudio de scène sont facultatifs : sans eux, vue fixe, image neutre, pas de flou et fond de couleur. Note : lire et écrire les projets demande SUPABASE_SERVICE_ROLE_KEY dans Vercel.",
      inputSchema: {
        projetId: z.string().min(1),
        duree: z.number().positive().max(120).default(4),
        fond: z.enum(FONDS_3D).default("sombre"),
        elements: z.array(z.record(z.string(), z.unknown())).min(1).max(120),
        camera: z.record(z.string(), z.unknown()).optional(),
        etalonnage: z.record(z.string(), z.unknown()).optional(),
        flouMouvement: z.record(z.string(), z.unknown()).optional(),
        videoFond: z.record(z.string(), z.unknown()).optional(),
        pistesSuivi: z.array(z.record(z.string(), z.unknown())).max(8).optional(),
        pistesAudio: z.array(z.record(z.string(), z.unknown())).max(4).optional(),
        index: z.number().int().min(0).optional(),
      },
    },
    async ({ projetId, duree, fond, elements, camera, etalonnage, flouMouvement, videoFond, pistesSuivi, pistesAudio, index }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) return fail(`Projet invalide : ${v.erreurs.join(" ; ")}`);
        const contenu = schemaContenuSceneLibre.parse({
          type: "scene-libre",
          fond,
          elements,
          ...(camera ? { camera: schemaCameraScene.parse(camera) } : {}),
          ...(etalonnage ? { etalonnage: schemaEtalonnage.parse(etalonnage) } : {}),
          ...(flouMouvement ? { flouMouvement: schemaFlouMouvement.parse(flouMouvement) } : {}),
          ...(videoFond ? { videoFond: schemaVideoFond.parse(videoFond) } : {}),
          ...(pistesSuivi ? { pistesSuivi: pistesSuivi.map((pt) => schemaPisteSuivi.parse(pt)) } : {}),
          ...(pistesAudio ? { pistesAudio: pistesAudio.map((pt) => schemaPisteAudio.parse(pt)) } : {}),
        });
        const plan: Plan = {
          id: `libre-${randomUUID().slice(0, 6)}`,
          duree,
          contenu,
          imagesCles: [],
          transition: { type: "coupe", duree: 0.4 },
          flouMouvement: false,
        };
        if (index !== undefined && index <= v.projet.plans.length) v.projet.plans.splice(index, 0, plan);
        else v.projet.plans.push(plan);
        const apres = verifierProjet(v.projet);
        if (!apres.ok) return fail(`Projet invalide après ajout : ${apres.erreurs.join(" ; ")}`);
        await ecrireProjetEspace(espace, projetId, apres.projet);
        const debutPlan = apres.projet.plans.slice(0, apres.projet.plans.findIndex((p) => p.id === plan.id)).reduce((t, p) => t + p.duree, 0);
        return json({
          ok: true,
          planId: plan.id,
          elements: contenu.elements.length,
          camera: contenu.camera ? contenu.camera.imagesCles.length : 0,
          emetteursParticules: contenu.elements.filter((e) => e.type === "particules").length,
          masques: compterElementsAvec(contenu.elements, (e) => !!e.masqueLibre),
          deformations: compterElementsAvec(contenu.elements, (e) => !!e.deformation),
          etalonnages: compterElementsAvec(contenu.elements, (e) => !!e.etalonnage) + (contenu.etalonnage ? 1 : 0),
          flousMouvement: compterElementsAvec(contenu.elements, (e) => !!e.flouMouvement) + (contenu.flouMouvement ? 1 : 0),
          expressions: compterElementsAvec(contenu.elements, (e) => (e.expressions?.length ?? 0) > 0),
          videoFond: !!contenu.videoFond,
          pistesSuivi: contenu.pistesSuivi.length,
          elementsSuivis: compterElementsAvec(contenu.elements, (e) => !!e.suivi),
          sujetsDetoures: compterElementsAvec(contenu.elements, (e) => !!e.detourage),
          physiques: compterElementsAvec(contenu.elements, (e) => !!e.physique),
          pistesAudio: contenu.pistesAudio.length,
          pistesAudioAAnalyser: contenu.pistesAudio.filter((pt) => pt.etat === "a-analyser").length,
          elementsPilotesAudio: compterElementsAvec(contenu.elements, (e) => !!e.audioPilote),
          extrusions: compterElementsAvec(contenu.elements, (e) => !!e.extrusion || e.type === "forme-extrudee"),
          debutPlan,
          apercuA: Number((debutPlan + duree / 2).toFixed(2)),
          suite: "Regarde render_frame à apercuA secondes, puis corrige avec set_free_scene si besoin.",
          dureeTotale: dureeTotale(apres.projet),
          editorUrl: lienEditeur(projetId),
        });
      }),
  );

  server.registerTool(
    "set_free_scene",
    {
      title: "Corriger une scène libre (étapes 17 à 31)",
      description: DESCRIPTION_SCENE_LIBRE + " Remplace les éléments du plan scene-libre désigné par planId, et son fond si donné. camera, etalonnage, flouMouvement, videoFond, pistesSuivi et pistesAudio donnés remplacent ceux de la scène, absents ils gardent les actuels, null les retire. Utilise-le après avoir regardé render_frame, pour corriger positions, textes, couleurs et mouvements sans recréer le plan.",
      inputSchema: {
        projetId: z.string().min(1),
        planId: z.string().min(1),
        fond: z.enum(FONDS_3D).optional(),
        elements: z.array(z.record(z.string(), z.unknown())).min(1).max(120),
        camera: z.record(z.string(), z.unknown()).nullable().optional(),
        etalonnage: z.record(z.string(), z.unknown()).nullable().optional(),
        flouMouvement: z.record(z.string(), z.unknown()).nullable().optional(),
        videoFond: z.record(z.string(), z.unknown()).nullable().optional(),
        pistesSuivi: z.array(z.record(z.string(), z.unknown())).max(8).nullable().optional(),
        pistesAudio: z.array(z.record(z.string(), z.unknown())).max(4).nullable().optional(),
      },
    },
    async ({ projetId, planId, fond, elements, camera, etalonnage, flouMouvement, videoFond, pistesSuivi, pistesAudio }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) return fail(`Projet invalide : ${v.erreurs.join(" ; ")}`);
        const plan = v.projet.plans.find((p) => p.id === planId);
        if (!plan) return fail("Plan introuvable.");
        if (plan.contenu.type !== "scene-libre") return fail("Ce plan n'est pas une scène libre.");
        plan.contenu = schemaContenuSceneLibre.parse({
          type: "scene-libre",
          fond: fond ?? plan.contenu.fond,
          elements,
          // Caméra absente : on garde celle du plan. Null : on la retire.
          ...(camera === undefined
            ? plan.contenu.camera
              ? { camera: plan.contenu.camera }
              : {}
            : camera === null
              ? {}
              : { camera: schemaCameraScene.parse(camera) }),
          // Même règle pour l'étalonnage et le flou de scène.
          ...(etalonnage === undefined
            ? plan.contenu.etalonnage
              ? { etalonnage: plan.contenu.etalonnage }
              : {}
            : etalonnage === null
              ? {}
              : { etalonnage: schemaEtalonnage.parse(etalonnage) }),
          ...(flouMouvement === undefined
            ? plan.contenu.flouMouvement
              ? { flouMouvement: plan.contenu.flouMouvement }
              : {}
            : flouMouvement === null
              ? {}
              : { flouMouvement: schemaFlouMouvement.parse(flouMouvement) }),
          // Même règle pour la vidéo de fond et les pistes de suivi.
          ...(videoFond === undefined
            ? plan.contenu.videoFond
              ? { videoFond: plan.contenu.videoFond }
              : {}
            : videoFond === null
              ? {}
              : { videoFond: schemaVideoFond.parse(videoFond) }),
          ...(pistesSuivi === undefined
            ? { pistesSuivi: plan.contenu.pistesSuivi }
            : pistesSuivi === null
              ? { pistesSuivi: [] }
              : { pistesSuivi: pistesSuivi.map((pt) => schemaPisteSuivi.parse(pt)) }),
          // Même règle pour les pistes audio.
          ...(pistesAudio === undefined
            ? { pistesAudio: plan.contenu.pistesAudio }
            : pistesAudio === null
              ? { pistesAudio: [] }
              : { pistesAudio: pistesAudio.map((pt) => schemaPisteAudio.parse(pt)) }),
        });
        const apres = verifierProjet(v.projet);
        if (!apres.ok) return fail(`Projet invalide après correction : ${apres.erreurs.join(" ; ")}`);
        await ecrireProjetEspace(espace, projetId, apres.projet);
        const debutPlan = apres.projet.plans.slice(0, apres.projet.plans.findIndex((p) => p.id === planId)).reduce((t, p) => t + p.duree, 0);
        return json({
          ok: true,
          planId,
          elements: elements.length,
          masques: plan.contenu.type === "scene-libre" ? compterElementsAvec(plan.contenu.elements, (e) => !!e.masqueLibre) : 0,
          deformations: plan.contenu.type === "scene-libre" ? compterElementsAvec(plan.contenu.elements, (e) => !!e.deformation) : 0,
          etalonnages: plan.contenu.type === "scene-libre" ? compterElementsAvec(plan.contenu.elements, (e) => !!e.etalonnage) + (plan.contenu.etalonnage ? 1 : 0) : 0,
          flousMouvement: plan.contenu.type === "scene-libre" ? compterElementsAvec(plan.contenu.elements, (e) => !!e.flouMouvement) + (plan.contenu.flouMouvement ? 1 : 0) : 0,
          expressions: plan.contenu.type === "scene-libre" ? compterElementsAvec(plan.contenu.elements, (e) => (e.expressions?.length ?? 0) > 0) : 0,
          videoFond: plan.contenu.type === "scene-libre" ? !!plan.contenu.videoFond : false,
          pistesSuivi: plan.contenu.type === "scene-libre" ? plan.contenu.pistesSuivi.length : 0,
          elementsSuivis: plan.contenu.type === "scene-libre" ? compterElementsAvec(plan.contenu.elements, (e) => !!e.suivi) : 0,
          sujetsDetoures: plan.contenu.type === "scene-libre" ? compterElementsAvec(plan.contenu.elements, (e) => !!e.detourage) : 0,
          physiques: plan.contenu.type === "scene-libre" ? compterElementsAvec(plan.contenu.elements, (e) => !!e.physique) : 0,
          pistesAudio: plan.contenu.type === "scene-libre" ? plan.contenu.pistesAudio.length : 0,
          pistesAudioAAnalyser: plan.contenu.type === "scene-libre" ? plan.contenu.pistesAudio.filter((pt) => pt.etat === "a-analyser").length : 0,
          elementsPilotesAudio: plan.contenu.type === "scene-libre" ? compterElementsAvec(plan.contenu.elements, (e) => !!e.audioPilote) : 0,
          extrusions: plan.contenu.type === "scene-libre" ? compterElementsAvec(plan.contenu.elements, (e) => !!e.extrusion || e.type === "forme-extrudee") : 0,
          apercuA: Number((debutPlan + plan.duree / 2).toFixed(2)),
          suite: "Regarde render_frame à apercuA secondes pour vérifier la correction.",
          editorUrl: lienEditeur(projetId),
        });
      }),
  );


  // Étape 26 : suivi de mouvement sur vidéo. L'IA désigne le plan vidéo,
  // l'élément et le point de départ. Le serveur ne décode pas la vidéo :
  // sans points fournis, la piste part en etat a-analyser et l'analyse
  // par corrélation de motif se lance dans le navigateur du téléphone,
  // section Suivi de mouvement de l'éditeur, gratuite et sans clé. Avec
  // des points fournis, la piste est prête tout de suite, collée à
  // l'élément ou convertie en images clés.
  server.registerTool(
    "track_motion",
    {
      title: "Coller un élément à un point qui bouge dans une vidéo (étape 26)",
      description:
        "Suivi de mouvement : colle un élément libre (texte, fleche, forme) à un point qui bouge dans la vidéo de fond d'un plan scene-libre. Donne projetId, planId du plan scene-libre, elementId au niveau le plus haut et sans parent, et depart { t, x, y } : le moment en secondes depuis le début du plan et le point de départ en % du cadre (50 et 50 au milieu). videoFond { src, debutSource, vitesse, volume, recadrageX, recadrageY } pose ou remplace la vidéo derrière les éléments, si le plan n'en a pas encore. Sans points, la piste est créée en etat a-analyser : dis ensuite à Maxime d'ouvrir l'éditeur, le plan, section Suivi de mouvement, de vérifier le point au doigt et de toucher Lancer le suivi. L'analyse par corrélation de motif tourne dans son navigateur, gratuite, sans compte ni clé, car le serveur ne décode pas la vidéo. Avec points, liste de { t, x, y, confiance, echelle } dans l'ordre du temps, la piste est prête tout de suite. decalageX et decalageY en % posent l'élément à côté du point, par exemple decalageY -12 pour une étiquette au-dessus. force de 0 à 1 mélange avec sa propre animation. suivreEchelle multiplie son échelle par l'échelle des points. mode piste colle l'élément à la piste réutilisable, mode images-cles convertit les points fournis en images clés de l'élément, 50 au plus après simplification, et garde la piste pour la réutiliser. rayonMotif et rayonRecherche en px sur l'image d'analyse de 180 de large, pasAnalyse en secondes entre deux points calculés. Choisis un point avec du détail, un coin ou un bord du sujet, pas le milieu d'une surface unie. Limites : un seul point, pas de rotation suivie, point perdu si le sujet sort ou passe derrière quelque chose, confiance gardée par point, correction au doigt dans l'éditeur. Dans render_frame, l'élément suivi est à sa vraie position mais la vidéo de fond n'est pas décodée.",
      inputSchema: {
        projetId: z.string().min(1),
        planId: z.string().min(1),
        elementId: z.string().min(1),
        nom: z.string().max(60).optional(),
        videoFond: z.record(z.string(), z.unknown()).optional(),
        depart: z.object({
          t: z.number().min(0).max(3600).default(0),
          x: z.number().min(-50).max(150),
          y: z.number().min(-50).max(150),
        }),
        points: z.array(z.record(z.string(), z.unknown())).min(1).max(600).optional(),
        decalageX: z.number().min(-100).max(100).default(0),
        decalageY: z.number().min(-100).max(100).default(0),
        force: z.number().min(0).max(1).default(1),
        suivreEchelle: z.boolean().default(false),
        mode: z.enum(["piste", "images-cles"]).default("piste"),
        rayonMotif: z.number().int().min(3).max(30).default(8),
        rayonRecherche: z.number().int().min(4).max(60).default(18),
        pasAnalyse: z.number().min(0.02).max(1).default(0.1),
      },
    },
    async ({ projetId, planId, elementId, nom, videoFond, depart, points, decalageX, decalageY, force, suivreEchelle, mode, rayonMotif, rayonRecherche, pasAnalyse }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) return fail(`Projet invalide : ${v.erreurs.join(" ; ")}`);
        const plan = v.projet.plans.find((pl) => pl.id === planId);
        if (!plan) return fail("Plan introuvable.");
        if (plan.contenu.type !== "scene-libre")
          return fail("Ce plan n'est pas une scène libre : crée d'abord la scène avec add_free_scene, avec videoFond pour la vidéo derrière les éléments.");
        const contenu = plan.contenu;
        const element = contenu.elements.find((e) => e.id === elementId);
        if (!element)
          return fail(`Élément introuvable au niveau le plus haut : ${elementId}. Le suivi vaut seulement au niveau le plus haut, pas dans un groupe.`);
        if (element.parent)
          return fail(`${elementId} suit déjà un parent : suivi de mouvement et parent en même temps refusés, retire le parent avec set_free_scene.`);
        if (videoFond) contenu.videoFond = schemaVideoFond.parse(videoFond);
        if (!contenu.videoFond && !points)
          return fail("Pas de vidéo de fond sur ce plan : donne videoFond avec le lien de la vidéo, ou des points déjà connus.");
        const pisteId = `suivi-${elementId}`.slice(0, 60);
        const piste = schemaPisteSuivi.parse({
          id: pisteId,
          nom: nom ?? `Suivi de ${elementId}`,
          source: points ? "ia" : "correlation",
          etat: points ? "prete" : "a-analyser",
          depart,
          rayonMotif,
          rayonRecherche,
          pasAnalyse,
          points: points ?? [{ t: depart.t, x: depart.x, y: depart.y, confiance: 1 }],
        });
        const indexPiste = contenu.pistesSuivi.findIndex((pt) => pt.id === pisteId);
        if (indexPiste >= 0) contenu.pistesSuivi[indexPiste] = piste;
        else {
          if (contenu.pistesSuivi.length >= 8)
            return fail("Huit pistes de suivi déjà dans cette scène, plafond technique pour le téléphone.");
          contenu.pistesSuivi.push(piste);
        }
        let imagesCles = 0;
        if (mode === "images-cles" && points) {
          element.imagesCles = imagesClesDepuisPiste(piste, element, { x: decalageX, y: decalageY });
          element.suivi = undefined;
          imagesCles = element.imagesCles.length;
        } else {
          element.suivi = { piste: pisteId, decalageX, decalageY, force, suivreEchelle };
        }
        const apres = verifierProjet(v.projet);
        if (!apres.ok) return fail(`Projet invalide après suivi : ${apres.erreurs.join(" ; ")}`);
        await ecrireProjetEspace(espace, projetId, apres.projet);
        const debutPlan = apres.projet.plans
          .slice(0, apres.projet.plans.findIndex((pl) => pl.id === planId))
          .reduce((t, pl) => t + pl.duree, 0);
        const confiances = piste.points
          .map((pt) => pt.confiance)
          .filter((c): c is number => c !== undefined);
        return json({
          ok: true,
          planId,
          elementId,
          pisteId,
          etat: piste.etat,
          mode,
          points: piste.points.length,
          imagesCles,
          confianceMoyenne: confiances.length
            ? Number((confiances.reduce((a, b) => a + b, 0) / confiances.length).toFixed(3))
            : null,
          apercuA: Number((debutPlan + plan.duree / 2).toFixed(2)),
          suite:
            piste.etat === "a-analyser"
              ? "Dis à Maxime d'ouvrir l'éditeur, ce plan, section Suivi de mouvement, de vérifier le point de départ au doigt sur la vidéo et de toucher Lancer le suivi. L'analyse tourne dans son navigateur, gratuite et sans clé."
              : mode === "images-cles" && points
                ? "Points convertis en images clés de l'élément, piste gardée pour la réutiliser. Regarde render_frame à apercuA secondes."
                : "Élément collé à la piste. Regarde render_frame à apercuA secondes, la vidéo de fond n'y est pas décodée mais la position suivie est la vraie.",
          editorUrl: lienEditeur(projetId),
        });
      }),
  );


  // Étape 27 : rotoscopie simple. L'IA désigne ou pose le sujet image
  // ou vidéo dans une scène libre, devant le fond, la carte ou les
  // particules. Le serveur ne décode ni image ni vidéo : sans contours
  // fournis, le sujet part en etat a-detourer et le détourage gratuit
  // se lance dans le navigateur du téléphone, section Rotoscopie de
  // l'éditeur, modèle libre MediaPipe pour une personne, fond uni pour
  // un objet, masque animé à la main sinon. Avec des contours datés
  // fournis, le sujet est prêt tout de suite.
  server.registerTool(
    "cutout_subject",
    {
      title: "Détourer une personne ou un objet dans une scène libre (étape 27)",
      description:
        "Rotoscopie simple : pose ou désigne un sujet image ou vidéo dans un plan scene-libre, devant le fond, une carte ou des particules composés avec add_free_scene. Donne projetId et planId. Soit elementId d'un élément image ou video déjà dans la scène, soit src avec typeElement image ou video pour créer le sujet, avec x et y centre en % du cadre, largeur et hauteur en % du cadre, ordre d'empilement plus grand devant. mode personne : modèle libre MediaPipe Selfie Segmentation, portrait bien visible, un seul sujet. mode fond-uni : objet ou personne devant un fond uni propre, couleurFond facultative lue aux coins sinon. mode masque-anime : contour posé et animé à la main dans l'éditeur. seuil de 0,05 à 0,95, douceurBord en px sur 1080, retrecir positif resserre le contour, pasAnalyse secondes entre contours vidéo. debutSource et vitesse pour une vidéo sujet. Sans contours, le sujet part a-detourer : dis ensuite à Maxime d'ouvrir l'éditeur, ce plan, l'élément sujet, section Rotoscopie, et de toucher Lancer le détourage. Le calcul tourne gratuitement dans son navigateur, sans compte ni clé, le serveur ne décode ni image ni vidéo. Si tu connais déjà le contour, donne contours, liste de { t, points } avec points en % de la boîte du sujet, 100 points et 60 contours au plus : le sujet est prêt tout de suite, contour fixe si un seul, animé si plusieurs. Le résultat gardé est léger, un polygone ou des images clés de polygones dans masqueLibre, pas une image détourée lourde. Limites : contour simplifié, pas cheveu par cheveu, geste vidéo très rapide interpolé entre contours. Dans render_frame le contour est le vrai, une vidéo sujet y est un cadre nommé. Note : lire et écrire les projets demande SUPABASE_SERVICE_ROLE_KEY dans les réglages Vercel du serveur ; sans elle, cet outil échoue proprement.",
      inputSchema: {
        projetId: z.string().min(1),
        planId: z.string().min(1),
        elementId: z.string().min(1).max(60).optional(),
        src: z.string().url().optional(),
        typeElement: z.enum(["image", "video"]).optional(),
        nom: z.string().max(60).optional(),
        mode: z.enum(["personne", "fond-uni", "masque-anime"]).default("personne"),
        seuil: z.number().min(0.05).max(0.95).default(0.5),
        douceurBord: z.number().min(0).max(30).default(4),
        retrecir: z.number().int().min(-8).max(8).default(0),
        pasAnalyse: z.number().min(0.1).max(2).default(0.34),
        couleurFond: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
        x: z.number().min(-100).max(200).optional(),
        y: z.number().min(-100).max(200).optional(),
        largeur: z.number().min(0.5).max(200).optional(),
        hauteur: z.number().min(0.5).max(200).optional(),
        ordre: z.number().int().min(-100).max(100).optional(),
        debutSource: z.number().min(0).max(21600).optional(),
        vitesse: z.number().min(0.25).max(4).optional(),
        contours: z
          .array(
            z.object({
              t: z.number().min(0).max(3600),
              points: z
                .array(z.object({ x: z.number().min(-100).max(200), y: z.number().min(-100).max(200) }))
                .min(3)
                .max(100),
            }),
          )
          .min(1)
          .max(60)
          .optional(),
      },
    },
    async ({ projetId, planId, elementId, src, typeElement, nom, mode, seuil, douceurBord, retrecir, pasAnalyse, couleurFond, x, y, largeur, hauteur, ordre, debutSource, vitesse, contours }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) return fail(`Projet invalide : ${v.erreurs.join(" ; ")}`);
        const plan = v.projet.plans.find((pl) => pl.id === planId);
        if (!plan) return fail("Plan introuvable.");
        if (plan.contenu.type !== "scene-libre")
          return fail("Ce plan n'est pas une scène libre : crée d'abord la scène avec add_free_scene, fond, carte ou particules dessous, puis désigne le sujet.");
        const contenu = plan.contenu;
        type ElementScene = (typeof contenu.elements)[number];
        const chercher = (niveau: ElementScene[]): ElementScene | undefined => {
          for (const e of niveau) {
            if (e.id === elementId) return e;
            const dedans = chercher(e.enfants as ElementScene[]);
            if (dedans) return dedans;
          }
          return undefined;
        };
        let sujet = elementId ? chercher(contenu.elements) : undefined;
        if (elementId && !sujet)
          return fail(`Élément introuvable dans la scène : ${elementId}.`);
        if (sujet && sujet.type !== "image" && sujet.type !== "video")
          return fail(`${elementId} est un élément ${sujet.type} : le détourage vaut pour une image ou une vidéo. Donne src et typeElement pour créer le sujet.`);
        if (!sujet) {
          if (!src || !typeElement)
            return fail("Donne elementId d'une image ou vidéo de la scène, ou src avec typeElement image ou video pour créer le sujet.");
          const id = `sujet-${randomUUID().slice(0, 6)}`;
          sujet = {
            id,
            type: typeElement,
            x: x ?? 50,
            y: y ?? 54,
            largeur: largeur ?? 72,
            hauteur: hauteur ?? 72,
            couleur: "#efeeea",
            texte: nom ?? "Sujet détouré",
            tailleTexte: 64,
            gras: true,
            epaisseur: 8,
            rayon: 0,
            src,
            debutSource: debutSource ?? 0,
            vitesse: vitesse ?? 1,
            volume: 0,
            points: [],
            texteMode: "aucun",
            texteDebut: 0,
            textePas: 0.06,
            ordre: ordre ?? Math.max(0, ...contenu.elements.map((e) => e.ordre)) + 1,
            profondeur: 0,
            imagesCles: [],
            expressions: [],
            enfants: [],
          } as ElementScene;
          contenu.elements.push(sujet);
        } else {
          if (src) sujet.src = src;
          if (nom) sujet.texte = nom;
          if (x !== undefined) sujet.x = x;
          if (y !== undefined) sujet.y = y;
          if (largeur !== undefined) sujet.largeur = largeur;
          if (hauteur !== undefined) sujet.hauteur = hauteur;
          if (ordre !== undefined) sujet.ordre = ordre;
          if (debutSource !== undefined) sujet.debutSource = debutSource;
          if (vitesse !== undefined) sujet.vitesse = vitesse;
        }
        if (!sujet.src)
          return fail("Sujet sans lien source : donne src de l'image ou de la vidéo.");
        const masque = contours ? masqueLibreDepuisContours(contours, douceurBord) : null;
        if (contours && !masque)
          return fail("Contours invalides : au moins un contour de 3 points ou plus.");
        if (masque) sujet.masqueLibre = masque;
        sujet.detourage = schemaDetourage.parse({
          mode,
          etat: masque ? "prete" : "a-detourer",
          seuil,
          douceurBord,
          retrecir,
          pasAnalyse,
          ...(couleurFond ? { couleurFond } : {}),
          ...(nom ? { sourceNom: nom } : {}),
        });
        const apres = verifierProjet(v.projet);
        if (!apres.ok) return fail(`Projet invalide après détourage : ${apres.erreurs.join(" ; ")}`);
        await ecrireProjetEspace(espace, projetId, apres.projet);
        const debutPlan = apres.projet.plans
          .slice(0, apres.projet.plans.findIndex((pl) => pl.id === planId))
          .reduce((t, pl) => t + pl.duree, 0);
        return json({
          ok: true,
          planId,
          elementId: sujet.id,
          typeElement: sujet.type,
          mode,
          etat: sujet.detourage.etat,
          contours: contours?.length ?? 0,
          apercuA: Number((debutPlan + plan.duree / 2).toFixed(2)),
          suite: masque
            ? "Sujet détouré prêt, contour posé dans masqueLibre. Regarde render_frame à apercuA secondes, le contour y est le vrai."
            : "Dis à Maxime d'ouvrir l'éditeur, ce plan, l'élément sujet, section Rotoscopie, de vérifier le mode et de toucher Lancer le détourage. Le calcul tourne dans son navigateur, gratuit et sans clé, puis le sujet se pose devant la scène.",
          editorUrl: lienEditeur(projetId),
        });
      }),
  );


  // Étape 29 : audio qui pilote l'animation. L'IA désigne le plan,
  // l'élément et la source son. Le serveur ne décode pas le son : sans
  // niveaux fournis, la piste part en etat a-analyser et l'analyse des
  // niveaux se lance gratuitement dans le navigateur du téléphone,
  // section Audio qui pilote l'animation de l'éditeur. Avec des niveaux
  // fournis, la piste est prête tout de suite. La piste gardée dans le
  // projet pilote le même pulse dans l'aperçu, render_frame et l'export.
  server.registerTool(
    "audio_drive",
    {
      title: "Piloter un élément par le niveau sonore (étape 29)",
      description:
        "Audio qui pilote l'animation : le niveau d'une voix ou d'une musique fait pulser, grandir, s'effacer ou bouger un élément libre d'un plan scene-libre. Donne projetId, planId et elementId, dans un groupe ou sous un parent accepté. source calque par défaut : calqueId du calque son qui porte la voix ou la musique, ou rien si le projet n'a qu'un seul calque son, ou src lien direct du fichier son. source video-fond : le son de la vidéo de fond de la scène. propriete echelle : la taille grandit avec le son, un cercle qui pulse sur la voix, un titre qui respire, force 0,35 par défaut, 0 à 2. propriete echelleY : la hauteur seule grandit, une barre qui suit la musique, éléments en boîte seulement, pas un groupe ni un parent suivi, force 1,2 par défaut. propriete opacite : de 1 moins force dans le silence à 1 au plus fort, force 0,7 par défaut, 0 à 1. propriete x ou y : la position glisse de force % du cadre au plus fort, force négative pour monter ou partir à gauche, -6 en y par défaut, -50 à 50. seuil de 0 à 0,95 ignore le bruit de fond, 0,08 par défaut. lissage en secondes adoucit le niveau, 0 attaque nette, 0,12 par défaut, 0,3 doux. inverser true : le silence donne le maximum, le plus fort le minimum. Sans niveaux, la piste est créée en etat a-analyser : dis ensuite à Maxime d'ouvrir l'éditeur, ce plan, l'élément, section Audio qui pilote l'animation, et de toucher Analyser le son. Le décodage et le calcul tournent gratuitement dans son navigateur, sans compte ni clé, car le serveur ne décode pas le son. Avec niveaux, liste de nombres de 0 à 1, un toutes les pas secondes depuis le début du plan plus decalage, la piste est prête tout de suite et render_frame montre le vrai pulse. La piste de niveaux est légère et gardée dans le projet : même pulse dans l'aperçu du téléphone, render_frame et l'export. Plusieurs éléments peuvent partager la même source avec des propriétés différentes, appelle l'outil une fois par élément. Si le son bouge dans le projet après l'analyse, relancer l'analyse dans l'éditeur. Limites : un seul niveau par piste, pas de grave et aigu séparés, le site du fichier peut bloquer la lecture dans le navigateur, alors importer le son depuis le téléphone ou fournir les niveaux. Note : lire et écrire les projets demande SUPABASE_SERVICE_ROLE_KEY dans les réglages Vercel du serveur ; sans elle, cet outil échoue proprement.",
      inputSchema: {
        projetId: z.string().min(1),
        planId: z.string().min(1),
        elementId: z.string().min(1).max(60),
        nom: z.string().max(60).optional(),
        source: z.enum(["calque", "video-fond"]).default("calque"),
        calqueId: z.string().min(1).max(60).optional(),
        src: z.string().url().optional(),
        propriete: z.enum(["echelle", "echelleY", "opacite", "x", "y"]).default("echelle"),
        force: z.number().min(-50).max(50).optional(),
        seuil: z.number().min(0).max(0.95).default(0.08),
        lissage: z.number().min(0).max(1).default(0.12),
        inverser: z.boolean().default(false),
        niveaux: z.array(z.number().min(0).max(1)).min(1).max(3600).optional(),
        pas: z.number().min(0.02).max(0.5).default(0.05),
        decalage: z.number().min(-3600).max(3600).default(0),
      },
    },
    async ({ projetId, planId, elementId, nom, source, calqueId, src, propriete, force, seuil, lissage, inverser, niveaux, pas, decalage }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) return fail(`Projet invalide : ${v.erreurs.join(" ; ")}`);
        const plan = v.projet.plans.find((pl) => pl.id === planId);
        if (!plan) return fail("Plan introuvable.");
        if (plan.contenu.type !== "scene-libre")
          return fail("Ce plan n'est pas une scène libre : crée d'abord la scène avec add_free_scene, puis désigne l'élément à piloter.");
        const contenu = plan.contenu;
        type ElementScene = (typeof contenu.elements)[number];
        const chercher = (niveau: ElementScene[]): ElementScene | undefined => {
          for (const e of niveau) {
            if (e.id === elementId) return e;
            const dedans = chercher(e.enfants as ElementScene[]);
            if (dedans) return dedans;
          }
          return undefined;
        };
        const element = chercher(contenu.elements);
        if (!element) return fail(`Élément introuvable dans la scène : ${elementId}.`);
        // Source son : calque du projet, lien direct, ou vidéo de fond.
        // Avec des niveaux fournis, la source reste gardée pour relancer
        // une analyse plus tard, mais la piste est prête tout de suite.
        let pisteBrute: Record<string, unknown>;
        if (source === "video-fond") {
          if (!contenu.videoFond && !niveaux)
            return fail("Pas de vidéo de fond sur cette scène : pose videoFond avec add_free_scene ou set_free_scene, ou choisis source calque avec un calque son.");
          pisteBrute = {
            source: niveaux ? "ia" : "video-fond",
            ...(contenu.videoFond
              ? {
                  src: contenu.videoFond.src,
                  debutSource: contenu.videoFond.debutSource,
                  vitesse: contenu.videoFond.vitesse,
                }
              : {}),
          };
        } else {
          const sons = v.projet.calques.filter(
            (calque): calque is Extract<typeof calque, { type: "son" }> =>
              calque.type === "son",
          );
          const calque = calqueId
            ? sons.find((son) => son.id === calqueId)
            : sons.length === 1
              ? sons[0]
              : undefined;
          if (calqueId && !calque)
            return fail(
              `Calque son introuvable : ${calqueId}. Calques son du projet : ${sons.map((son) => son.id).join(", ") || "aucun"}.`,
            );
          if (!calque && !src && !niveaux)
            return fail(
              sons.length
                ? `Plusieurs calques son dans le projet, donne calqueId : ${sons.map((son) => `${son.id}${son.nom ? ` (${son.nom})` : ""}`).join(", ")}.`
                : "Aucun calque son dans le projet : pose la voix ou la musique avec add_sound ou add_voiceover, ou donne src du fichier, ou des niveaux.",
            );
          pisteBrute = {
            source: niveaux ? "ia" : "calque",
            ...(calque
              ? { calqueId: calque.id, src: calque.src, debutSource: calque.debutSource }
              : src
                ? { src }
                : {}),
          };
        }
        const pisteId = `audio-${elementId}`.slice(0, 60);
        const piste = schemaPisteAudio.parse({
          id: pisteId,
          nom: nom ?? `Niveau pour ${elementId}`,
          etat: niveaux ? "prete" : "a-analyser",
          pas,
          decalage,
          niveaux: niveaux ?? [],
          ...pisteBrute,
        });
        const indexPiste = contenu.pistesAudio.findIndex((pt) => pt.id === pisteId);
        if (indexPiste >= 0) contenu.pistesAudio[indexPiste] = piste;
        else {
          if (contenu.pistesAudio.length >= 4)
            return fail("Quatre pistes audio déjà dans cette scène, plafond technique pour le téléphone.");
          contenu.pistesAudio.push(piste);
        }
        element.audioPilote = {
          ...piloteAudioDefaut(pisteId, propriete),
          force: force ?? FORCE_AUDIO_DEFAUT[propriete],
          seuil,
          lissage,
          inverser,
        };
        const apres = verifierProjet(v.projet);
        if (!apres.ok) return fail(`Projet invalide après pilotage audio : ${apres.erreurs.join(" ; ")}`);
        await ecrireProjetEspace(espace, projetId, apres.projet);
        const debutPlan = apres.projet.plans
          .slice(0, apres.projet.plans.findIndex((pl) => pl.id === planId))
          .reduce((t, pl) => t + pl.duree, 0);
        return json({
          ok: true,
          planId,
          elementId,
          pisteId,
          etat: piste.etat,
          source: piste.source,
          propriete,
          force: element.audioPilote.force,
          niveaux: piste.niveaux.length,
          apercuA: Number((debutPlan + plan.duree / 2).toFixed(2)),
          suite:
            piste.etat === "a-analyser"
              ? "Dis à Maxime d'ouvrir l'éditeur, ce plan, l'élément, section Audio qui pilote l'animation, et de toucher Analyser le son. Le calcul tourne dans son navigateur, gratuit et sans clé, puis joue l'aperçu pour voir le pulse."
              : "Piste prête, l'élément suit déjà le niveau. Regarde render_frame à apercuA secondes, puis à un moment fort et un moment calme pour régler la force.",
          editorUrl: lienEditeur(projetId),
        });
      }),
  );

  server.registerTool(
    "set_transition",
    {
      title: "Composer la transition entre deux plans (étape 30)",
      description:
        "Transition libre entre deux plans : tu composes le passage avec les briques libres au lieu de choisir dans une liste fermée. Donne projetId et planId du plan qui entre, la transition vit sur ce plan et joue pendant les dernières secondes du plan d'avant, en chevauchement borné par les deux plans, durée totale du montage inchangée. duree de 0,1 à 4 secondes pour une libre. Quatre façons : retirer true remet une coupe franche. type coupe, fondu, glisse-gauche, glisse-droite, glisse-haut, glisse-bas, zoom ou flash pose une ancienne transition, toujours valide. composition prete pose un point de départ retouchable : masque-ouvre une forme ronde qui s'ouvre et révèle le plan suivant avec un anneau, zoom-photo zoome dans le plan qui sort pendant que le suivant arrive de plus grand, dechirure un bord dentelé qui traverse avec son tracé clair, fleche-regard une flèche qui se dessine et un texte qui mènent le regard pendant que les plans glissent. libre compose tout toi-même : nom libre, entree images clés du plan qui entre, sortie images clés du plan qui sort, masqueEntree et masqueSortie polygones animés point par point en % du cadre avec inverser et douceur en px sur 1080, elements éléments libres posés par-dessus les deux plans pendant le passage seulement, mêmes types et champs que les scènes libres, texte, rectangle, cercle, ligne, fleche, image, video, trace, compteur, groupe, particules, forme-extrudee, parent, masqueLibre, deformation, expressions, physique, extrusion (texte 3D et formes extrudées, mêmes réglages que les scènes libres), et camera qui filme ces éléments. Tous les moments t, debut et duree comptent depuis le début de la transition, entre 0 et duree. Une image clé vaut { t, x, y, echelle, rotation, opacite, courbe }, x et y en % du cadre, courbe entree, sortie, standard ou lineaire. La dernière image clé d'entrée tombe à duree et est neutre, x 0, y 0, echelle 1, rotation 0, opacite 1. La première de sortie tombe à 0 et est neutre. Sans entree ni masqueEntree, le plan qui entre couvre tout dès le début : pose un masque ou une opacité d'entrée pour révéler. Exemple masque qui révèle : libre { nom: Cercle qui révèle, masqueEntree: { points: cercle fermé autour du sujet, douceur: 18, imagesCles: [{ t: 0, points: petit cercle }, { t: duree, points: rectangle au-delà du cadre }] }, entree: [{ t: 0, echelle: 1.06 }, { t: duree }] }. Exemple zoom photo : libre { sortie: [{ t: 0 }, { t: duree, echelle: 1.8, opacite: 0 }], entree: [{ t: 0, echelle: 1.35, opacite: 0 }, { t: duree }] }. Exemple flèche : elements [{ id: fleche, type: fleche, x: 18, y: 72, x2: 78, y2: 38, couleur: #1f3fe0, epaisseur: 14, dessin: { debut: 0, duree: moitié de duree }, imagesCles: [{ t: 0, opacite: 1 }, { t: duree, opacite: 0 }] }] avec entree en opacité. Changer seulement duree étire ou resserre la composition au prorata. Pas de suivi de mouvement, pas de pilotage audio et pas de détourage à calculer dans les éléments, ils demandent les pistes ou le calcul d'une scène libre, un contour déjà prêt passe. Même rendu dans l'aperçu du téléphone, render_frame au milieu du passage à apercuA et l'export. Retouche éditeur : plan qui entre, section Transition d'entrée, choix, compositions prêtes, durée, retirer. Note : lire et écrire les projets demande SUPABASE_SERVICE_ROLE_KEY dans Vercel.",
      inputSchema: {
        projetId: z.string().min(1),
        planId: z.string().min(1).describe("Plan qui entre, la transition joue avant lui sur la fin du plan d'avant."),
        type: z.enum(TRANSITIONS).optional(),
        duree: z.number().min(0.1).max(4).optional(),
        composition: z.enum(COMPOSITIONS_TRANSITION).optional(),
        libre: z.record(z.string(), z.unknown()).nullable().optional(),
        retirer: z.boolean().optional(),
      },
    },
    async ({ projetId, planId, type, duree, composition, libre, retirer }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) return fail(`Projet invalide : ${v.erreurs.join(" ; ")}`);
        const index = v.projet.plans.findIndex((pl) => pl.id === planId);
        if (index < 0)
          return fail(`Plan introuvable : ${planId}. Plans du projet : ${v.projet.plans.map((pl) => pl.id).join(", ")}.`);
        const plan = v.projet.plans[index];
        const ancienne = plan.transition;
        if (retirer) {
          plan.transition = { type: "coupe", duree: ancienne.duree };
        } else if (composition) {
          const d = duree ?? 0.9;
          plan.transition = {
            type: "libre",
            duree: d,
            libre: transitionLibrePrete(composition, d, v.projet.couleurs),
          };
        } else if (libre) {
          plan.transition = {
            type: "libre",
            duree: duree ?? (ancienne.type === "libre" ? ancienne.duree : 0.9),
            libre: schemaTransitionLibre.parse(libre),
          };
        } else if (type && type !== "libre") {
          plan.transition = { type, duree: duree ?? ancienne.duree };
        } else if (duree !== undefined && ancienne.type === "libre" && ancienne.libre) {
          plan.transition = {
            type: "libre",
            duree,
            libre: etirerTransitionLibre(ancienne.libre, ancienne.duree, duree),
          };
        } else if (duree !== undefined) {
          plan.transition = { ...ancienne, duree };
        } else {
          return fail(
            "Donne retirer, type, composition, libre, ou seulement duree pour régler la transition actuelle. Compositions prêtes : masque-ouvre, zoom-photo, dechirure, fleche-regard.",
          );
        }
        const apres = verifierProjet(v.projet);
        if (!apres.ok) return fail(`Projet invalide après transition : ${apres.erreurs.join(" ; ")}`);
        await ecrireProjetEspace(espace, projetId, apres.projet);
        const planApres = apres.projet.plans[index];
        const debutPlan = apres.projet.plans.slice(0, index).reduce((t, pl) => t + pl.duree, 0);
        const chevauchement = chevauchementTransition(
          planApres,
          index > 0 ? apres.projet.plans[index - 1].duree : undefined,
        );
        return json({
          ok: true,
          planId,
          planPrecedent: index > 0 ? apres.projet.plans[index - 1].id : null,
          type: planApres.transition.type,
          duree: planApres.transition.duree,
          chevauchement: Number(chevauchement.toFixed(2)),
          nom: planApres.transition.libre?.nom ?? null,
          elements: planApres.transition.libre?.elements.length ?? 0,
          masqueEntree: !!planApres.transition.libre?.masqueEntree,
          masqueSortie: !!planApres.transition.libre?.masqueSortie,
          debutTransition: Number(Math.max(0, debutPlan - chevauchement).toFixed(2)),
          apercuA: Number(Math.max(0, debutPlan - chevauchement / 2).toFixed(2)),
          suite:
            planApres.transition.type === "coupe"
              ? "Coupe franche posée, les deux plans se suivent sans passage."
              : "Regarde render_frame à apercuA secondes, au milieu du passage, puis corrige avec set_transition si besoin.",
          dureeTotale: dureeTotale(apres.projet),
          editorUrl: lienEditeur(projetId),
        });
      }),
  );

  server.registerTool(
    "search_sounds",
    {
      title: "Chercher des sons gratuits (banque SFX)",
      description:
        "Banque de sons gratuite Openverse, sans compte ni clé : cherche des effets sonores par mots (en anglais si possible, par exemple whoosh, pop, ui click, impact, notification, riser, glitch, ambience, applause, rain) ou par catégorie. Seules les licences CC0 et domaine public sont gardées : usage libre dans une vidéo, même commerciale, sans crédit obligatoire. Chaque résultat donne le titre, l'auteur, la licence, la durée en secondes, le lien direct du fichier et la page d'origine. Choisis un son, puis pose-le dans le projet avec add_sound. Les mêmes sons existent dans l'éditeur, bouton Son.",
      inputSchema: {
        requete: z.string().min(1).max(120).optional().describe("Mots cherchés, par exemple whoosh ou camera shutter."),
        categorie: z
          .enum(CATEGORIES_SONS.map((c) => c.id) as [string, ...string[]])
          .optional()
          .describe("Catégorie prête : whoosh, pop, clic, impact, notification, riser, glitch, ambiance, applaudissements, rire, photo, argent, porte, pluie."),
        nombre: z.number().int().min(1).max(20).optional().describe("Nombre de résultats, 10 par défaut, 20 au plus."),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ requete, categorie, nombre }) =>
      guard(async () => {
        const cat = CATEGORIES_SONS.find((c) => c.id === categorie);
        const mots = requete?.trim() || cat?.requete;
        if (!mots) {
          return fail(
            `Donne requete (des mots) ou categorie. Catégories : ${CATEGORIES_SONS.map((c) => c.id).join(", ")}.`,
          );
        }
        const sons = await chercherSons(mots, nombre ?? 10);
        return json({
          ok: true,
          requete: mots,
          source: "Openverse, licences CC0 et domaine public seulement",
          sons,
          suite: "Pose le son choisi avec add_sound : projetId, url, debut en secondes, volume si besoin.",
        });
      }),
  );

  server.registerTool(
    "add_sound",
    {
      title: "Ajouter un son de la banque au projet",
      description:
        "Pose un son trouvé avec search_sounds dans le projet, comme calque son au moment debut (en secondes). Donne url (lien direct du fichier), et si tu les as titre, auteur, licence et page : ils sont gardés dans le projet pour revérifier la licence. duree : durée du son en secondes, celle de search_sounds ; absente, 2 secondes. volume : 0 à 2, 1 par défaut, baisse les effets sous une voix (par exemple 0,4). fondu : fondu au début et à la fin, en secondes. Le son part dans l'export MP4. Note : lire et écrire les projets demande SUPABASE_SERVICE_ROLE_KEY dans les réglages Vercel du serveur ; sans elle, cet outil échoue proprement.",
      inputSchema: {
        projetId: z.string().min(1),
        url: z.string().url().describe("Lien direct du fichier son, donné par search_sounds."),
        debut: z.number().min(0).describe("Moment du début dans le projet, en secondes."),
        duree: z.number().positive().max(3600).optional(),
        volume: z.number().min(0).max(2).optional(),
        fondu: z.number().min(0).max(10).optional(),
        titre: z.string().max(200).optional(),
        auteur: z.string().max(200).optional(),
        licence: z.string().max(60).optional(),
        page: z.string().url().optional().describe("Page d'origine du son, donnée par search_sounds."),
      },
    },
    async ({ projetId, url, debut, duree, volume, fondu, titre, auteur, licence, page }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) return fail(`Projet invalide : ${v.erreurs.join(" ; ")}`);
        const calque: Calque = {
          id: `son-${randomUUID().slice(0, 6)}`,
          type: "son",
          debut,
          duree: duree ?? 2,
          src: url,
          debutSource: 0,
          volume: volume ?? 1,
          fondu: fondu ?? 0,
          nom: titre,
          auteur,
          licence,
          pageSource: page,
        };
        v.projet.calques.push(calque);
        const apres = verifierProjet(v.projet);
        if (!apres.ok) return fail(`Projet invalide après ajout : ${apres.erreurs.join(" ; ")}`);
        await ecrireProjetEspace(espace, projetId, apres.projet);
        return json({
          ok: true,
          calqueId: calque.id,
          debut,
          duree: calque.duree,
          volume: calque.volume,
          titre: titre ?? null,
          licence: licence ?? null,
          dureeTotale: dureeTotale(apres.projet),
          editorUrl: lienEditeur(projetId),
        });
      }),
  );

  server.registerTool(
    "search_media",
    {
      title: "Chercher des images et vidéos libres (banque médias)",
      description:
        "Banque d'images et de vidéos libres, sans compte ni clé : images Openverse et archives Wikimedia Commons, vidéos d'archive Internet Archive et Commons. Seules les licences CC0 et domaine public sont gardées : usage libre dans une vidéo, même commerciale, sans crédit obligatoire. requete : mots cherchés, en anglais ou en français selon le sujet, par exemple trenches 1916, Bataille de Verdun, ocean waves, city aerial. type : image ou video. Chaque résultat donne titre, auteur, licence, source, lien direct du fichier, aperçu, page d'origine, taille et durée pour une vidéo. Choisis un média, puis pose-le comme plan avec add_media. Pour un documentaire : écris le script, génère la voix avec add_voiceover, cherche un média par passage, pose chaque plan avec add_media dans l'ordre du récit, ajoute les sons avec add_sound, contrôle avec check_video, exporte avec export_video. Les mêmes médias existent dans l'éditeur, bouton Média.",
      inputSchema: {
        requete: z.string().min(1).max(120).describe("Mots cherchés, par exemple trenches 1916 ou ocean waves."),
        type: z.enum(["image", "video"]).describe("image ou video."),
        nombre: z.number().int().min(1).max(20).optional().describe("Nombre de résultats, 12 par défaut, 20 au plus."),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ requete, type, nombre }) =>
      guard(async () => {
        const medias = await chercherMedias(requete, type, nombre ?? 12);
        return json({
          ok: true,
          requete,
          type,
          source:
            type === "image"
              ? "Openverse et Wikimedia Commons, licences CC0 et domaine public seulement"
              : "Internet Archive et Wikimedia Commons, licences CC0 et domaine public seulement",
          medias,
          suite:
            medias.length > 0
              ? "Pose le média choisi avec add_media : projetId, type, url, et titre, auteur, licence, page si tu les as. position : fin par défaut, ou un numéro de plan pour insérer dans le récit."
              : "Aucun média libre trouvé pour ces mots. Essaie des mots plus simples, en anglais, ou l'autre type.",
        });
      }),
  );

  server.registerTool(
    "add_media",
    {
      title: "Ajouter une image ou vidéo libre comme plan",
      description:
        "Pose une image ou une vidéo trouvée avec search_media comme plan dans le projet. type : image ou video. url : lien direct du fichier. duree : durée du plan en secondes, 4 par défaut pour une image, 6 par défaut pour une vidéo, à régler sur la longueur du passage de voix qu'il illustre. debutSource : pour une vidéo, moment de la vidéo source où le plan commence, 0 par défaut, utile pour sauter un début d'archive. volume : pour une vidéo, 0 par défaut sous une voix off, monte-le seulement si le son d'archive compte. position : fin par défaut, ou numéro de plan (1 = tout au début) pour insérer dans l'ordre du récit. titre, auteur, licence et page sont gardés dans le projet pour revérifier la licence. Le plan part dans l'export MP4. Lire et écrire les projets demande SUPABASE_SERVICE_ROLE_KEY dans les réglages Vercel du serveur ; sans elle, cet outil échoue proprement.",
      inputSchema: {
        projetId: z.string().min(1),
        type: z.enum(["image", "video"]),
        url: z.string().url().describe("Lien direct du fichier, donné par search_media."),
        duree: z.number().positive().max(3600).optional(),
        debutSource: z.number().min(0).optional(),
        volume: z.number().min(0).max(2).optional(),
        position: z.number().int().min(1).optional().describe("Numéro de plan où insérer, 1 = début. Absent : à la fin."),
        titre: z.string().max(200).optional(),
        auteur: z.string().max(200).optional(),
        licence: z.string().max(60).optional(),
        page: z.string().url().optional().describe("Page d'origine du média, donnée par search_media."),
      },
    },
    async ({ projetId, type, url, duree, debutSource, volume, position, titre, auteur, licence, page }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) return fail(`Projet invalide : ${v.erreurs.join(" ; ")}`);
        const source = { nom: titre, auteur, licence, pageSource: page };
        const plan: Plan = {
          id: `plan-${randomUUID().slice(0, 6)}`,
          duree: duree ?? (type === "image" ? 4 : 6),
          contenu:
            type === "image"
              ? { type: "image", src: url, noirEtBlanc: false, zoom: true, ...source }
              : {
                  type: "video",
                  src: url,
                  vitesse: 1,
                  debutSource: debutSource ?? 0,
                  volume: volume ?? 0,
                  noirEtBlanc: false,
                  zoom: false,
                  ...source,
                },
          imagesCles: [],
          transition: { type: "coupe", duree: 0.4 },
          flouMouvement: false,
        };
        const index =
          position === undefined ? v.projet.plans.length : Math.min(position - 1, v.projet.plans.length);
        v.projet.plans.splice(index, 0, plan);
        const apres = verifierProjet(v.projet);
        if (!apres.ok) return fail(`Projet invalide après ajout : ${apres.erreurs.join(" ; ")}`);
        await ecrireProjetEspace(espace, projetId, apres.projet);
        return json({
          ok: true,
          planId: plan.id,
          position: index + 1,
          type,
          duree: plan.duree,
          titre: titre ?? null,
          licence: licence ?? null,
          plansCount: apres.projet.plans.length,
          dureeTotale: dureeTotale(apres.projet),
          editorUrl: lienEditeur(projetId),
        });
      }),
  );

  server.registerTool(
    "list_voices",
    {
      title: "Lister les voix off AI33PRO / OpenSpeaker",
      description:
        "Liste les voix du compte AI33PRO de Maxime, devenu OpenSpeaker, pour la voix off. fournisseur : edge (bas coût, 0,56 crédit par caractère, par défaut), elevenlabs, minimax, fishaudio, vbee (haute qualité, 1,12 crédit par caractère) ou clone (ses voix clonées). langue : fr pour le français, ht pour le créole haïtien, quand le fournisseur en propose. recherche : mots libres, par exemple un nom de voix. Chaque voix donne son identifiant exact à passer à add_voiceover, son nom, sa langue et un aperçu quand le service en donne un. La clé vit dans la variable AI33PRO_API_KEY de Vercel ; sans elle, cet outil dit quoi ajouter, sans jamais demander la clé dans le chat.",
      inputSchema: {
        fournisseur: z
          .enum(FOURNISSEURS_VOIX.map((f) => f.id) as [string, ...string[]])
          .optional()
          .describe("edge par défaut (bas coût), elevenlabs, minimax, fishaudio, vbee ou clone."),
        langue: z.enum(["fr", "ht"]).optional().describe("fr : français, ht : créole haïtien."),
        recherche: z.string().max(120).optional(),
        page: z.number().int().min(1).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ fournisseur, langue, recherche, page }) =>
      guard(async () => {
        const resultat = await listerVoix({
          fournisseur: (fournisseur ?? "edge") as FournisseurVoix,
          langue,
          recherche,
          page,
        });
        return json({
          ok: true,
          fournisseur: fournisseur ?? "edge",
          langue: langue ?? null,
          voix: resultat.voix,
          suite:
            resultat.voix.length > 0
              ? "Génère et pose la voix off avec add_voiceover : projetId, texte, voixId exact d'une voix ci-dessus, debut en secondes. Annonce le coût estimé à Maxime avant, chaque génération dépense ses crédits OpenSpeaker."
              : "Aucune voix trouvée pour ces critères chez ce fournisseur. Essaie un autre fournisseur ou sans langue.",
        });
      }),
  );

  server.registerTool(
    "add_voiceover",
    {
      title: "Générer une voix off et la poser dans le projet",
      description:
        "Génère une voix off avec le compte AI33PRO / OpenSpeaker de Maxime et la pose comme calque son au moment debut (en secondes). voixId : identifiant exact donné par list_voices. vitesse : 0,5 à 1,5, 1 par défaut. volume : 0 à 2, 1 par défaut. fondu : fondu au début et à la fin, en secondes. Coût : voix Edge 0,56 crédit par caractère, haute qualité 1,12 crédit par caractère (tarif officiel OpenSpeaker) ; annonce le coût estimé à Maxime avant de générer, et au-delà de 10 000 crédits estimés, demande son oui puis rappelle avec confirmerCout à true. La génération est asynchrone : si elle n'est pas finie au bout de l'attente, l'outil renvoie tacheId et etat en_cours ; rappelle alors add_voiceover avec les mêmes réglages et tacheId pour poser le son quand il est prêt, sans régénérer ni repayer. L'audio est copié dans le stockage de l'outil quand c'est possible, et il part dans l'export MP4. Lire et écrire les projets demande SUPABASE_SERVICE_ROLE_KEY dans Vercel, générer demande AI33PRO_API_KEY dans Vercel ; sans elles, l'outil dit quoi ajouter.",
      inputSchema: {
        projetId: z.string().min(1),
        texte: z.string().min(1).max(20000).describe("Le texte à dire, en français ou en créole selon la voix choisie."),
        voixId: z.string().min(1).describe("Identifiant exact de la voix, donné par list_voices."),
        debut: z.number().min(0).describe("Moment du début dans le projet, en secondes."),
        vitesse: z.number().min(0.5).max(1.5).optional(),
        volume: z.number().min(0).max(2).optional(),
        fondu: z.number().min(0).max(10).optional(),
        nomVoix: z.string().max(200).optional().describe("Nom lisible de la voix, gardé dans le projet."),
        confirmerCout: z.boolean().optional().describe("true seulement après le oui de Maxime si le coût estimé dépasse 10 000 crédits."),
        tacheId: z.string().optional().describe("Numéro de tâche renvoyé quand la génération était encore en cours : reprend sans régénérer."),
      },
    },
    async ({ projetId, texte, voixId, debut, vitesse, volume, fondu, nomVoix, confirmerCout, tacheId }) =>
      guard(async () => {
        const coutEstime = coutEstimeCredits(texte, voixId);
        if (!tacheId && coutEstime > 10000 && !confirmerCout) {
          return json({
            ok: false,
            confirmationRequise: true,
            coutEstimeCredits: coutEstime,
            caracteres: texte.length,
            message:
              "Coût estimé au-delà de 10 000 crédits OpenSpeaker. Annonce ce coût à Maxime, demande son oui, puis rappelle add_voiceover avec confirmerCout à true. Rien n'a été généré ni dépensé.",
          });
        }
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) return fail(`Projet invalide : ${v.erreurs.join(" ; ")}`);

        let numeroTache = tacheId ?? "";
        if (!numeroTache) {
          const creation = await creerGeneration({ texte, voixId, vitesse });
          numeroTache = creation.tacheId;
        }
        // Attente courte dans la limite du serveur, puis reprise par tacheId.
        let etat = await etatGeneration(numeroTache);
        const debutAttente = Date.now();
        while (etat.etat === "en_cours" && Date.now() - debutAttente < 40000) {
          await new Promise((r) => setTimeout(r, 3000));
          etat = await etatGeneration(numeroTache);
        }
        if (etat.etat === "erreur") return fail(etat.message);
        if (etat.etat !== "termine") {
          return json({
            ok: true,
            etat: "en_cours",
            tacheId: numeroTache,
            coutEstimeCredits: coutEstime,
            message:
              "Génération en cours chez OpenSpeaker. Rappelle add_voiceover avec les mêmes réglages et ce tacheId dans quelques secondes pour poser le son, sans régénérer.",
          });
        }
        const audio = await conserverAudio(etat.audioUrl);
        const duree = audio.duree || etat.duree;
        const calque: Calque = {
          id: `voix-${randomUUID().slice(0, 6)}`,
          type: "son",
          debut,
          duree: duree > 0 ? Math.max(0.1, Math.round(duree * 10) / 10) : 5,
          src: audio.url,
          debutSource: 0,
          volume: volume ?? 1,
          fondu: fondu ?? 0,
          nom: nomVoix ? `Voix off : ${nomVoix}`.slice(0, 200) : "Voix off AI33PRO",
          origine: "voix-off",
          voix: voixId.slice(0, 200),
          texteVoix: texte.slice(0, 20000),
        };
        v.projet.calques.push(calque);
        const apres = verifierProjet(v.projet);
        if (!apres.ok) return fail(`Projet invalide après ajout : ${apres.erreurs.join(" ; ")}`);
        await ecrireProjetEspace(espace, projetId, apres.projet);
        return json({
          ok: true,
          etat: "termine",
          calqueId: calque.id,
          debut,
          duree: calque.duree,
          dureeMesuree: duree > 0,
          volume: calque.volume,
          coutEstimeCredits: coutEstime,
          audioConserve: audio.conserve,
          note: audio.note,
          dureeTotale: dureeTotale(apres.projet),
          editorUrl: lienEditeur(projetId),
        });
      }),
  );

  server.registerTool(
    "check_video",
    {
      title: "Contrôler le projet avant export",
      description:
        "Vérifie le projet avec les règles des monteurs et le style choisi. Les erreurs bloquent le rendu ; les avertissements doivent être corrigés ou justifiés.",
      inputSchema: { projetId: z.string().min(1) },
      annotations: { readOnlyHint: true },
    },
    async ({ projetId }) =>
      guard(async () => {
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) {
          return json({ pret: false, erreurs: v.erreurs, avertissements: [] });
        }
        const avis = [...controlerProjet(v.projet), ...controlerStyle(v.projet)];
        const erreurs = avis.filter((a) => a.niveau === "erreur");
        const avertissements = avis.filter((a) => a.niveau === "attention");
        return json({
          pret: erreurs.length === 0,
          erreurs,
          avertissements,
          dureeTotale: dureeTotale(v.projet),
        });
      }),
  );

  server.registerTool(
    "export_video",
    {
      title: "Exporter la vidéo en MP4",
      description:
        "Lance le rendu MP4 sur GitHub Actions après contrôle, ou vérifie l'avancement d'un rendu déjà lancé (en passant 'depuis') pour obtenir le lien du MP4.",
      inputSchema: {
        projetId: z.string().min(1),
        depuis: z.string().optional().describe("Horodatage retourné au lancement pour suivre le rendu et obtenir le lien MP4."),
        justifications: z.string().optional().describe("Obligatoire s'il reste des avertissements non corrigés."),
      },
    },
    async ({ projetId, depuis, justifications }) =>
      guard(async () => {
        if (depuis) {
          return json(await statutRendu(depuis, publicUrl));
        }
        const rec = await lireProjetEspace(espace, projetId);
        if (!rec) return fail("Projet introuvable.");
        const v = verifierProjet(rec.projet);
        if (!v.ok) {
          return fail(`Projet invalide : ${v.erreurs.join(" ; ")}`);
        }
        const avis = [...controlerProjet(v.projet), ...controlerStyle(v.projet)];
        const erreurs = avis.filter((a) => a.niveau === "erreur");
        if (erreurs.length > 0) {
          return fail(
            `Export bloqué (${erreurs.length} erreur(s)) : ${erreurs.map((e) => e.message).join(" ; ")}`,
          );
        }
        const avertissements = avis.filter((a) => a.niveau === "attention");
        if (avertissements.length > 0 && !justifications?.trim()) {
          return fail(
            `Il reste ${avertissements.length} avertissement(s) à corriger ou justifier : ${avertissements.map((a) => a.message).join(" ; ")}`,
          );
        }
        const res = await lancerRendu(v.projet);
        return json({
          ...res,
          etat: "en_attente",
          message:
            "Rendu lancé sur GitHub Actions. Rappelle export_video avec 'depuis' dans 30 à 60 secondes pour suivre et récupérer le lien MP4.",
        });
      }),
  );

  return server;
}
