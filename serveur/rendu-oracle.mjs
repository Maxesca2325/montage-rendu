// Étape 14 : service de rendu MP4 pour le serveur Oracle gratuit.
// Écoute en local seulement. Le serveur MCP l'appelle avec le jeton partagé
// RENDU_JETON. Aucun secret dans ce fichier, tout vient de l'environnement.
// POST /rendu  { projet: {...} }  ->  { ok: true, fichier: "video-....mp4" }
// GET  /sante                     ->  { ok: true }
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const executer = promisify(execFile);
const PORT = Number(process.env.PORT || 8787);
const JETON = process.env.RENDU_JETON || "";
const DOSSIER = process.env.RENDU_DOSSIER || "/opt/studio-montage/rendus";

function jetonValide(recu) {
  if (!JETON || !recu) return false;
  const a = Buffer.from(recu);
  const b = Buffer.from(JETON);
  return a.length === b.length && timingSafeEqual(a, b);
}

function repondre(res, status, corps) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(corps));
}

let renduEnCours = false;

const serveur = createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/sante") {
    return repondre(res, 200, { ok: true, renduEnCours });
  }
  if (req.method !== "POST" || req.url !== "/rendu") {
    return repondre(res, 404, { ok: false, message: "Route inconnue." });
  }
  const entete = req.headers.authorization || "";
  if (!jetonValide(entete.replace(/^Bearer /, ""))) {
    return repondre(res, 401, { ok: false, message: "Jeton refusé." });
  }
  if (renduEnCours) {
    return repondre(res, 409, { ok: false, message: "Un rendu est déjà en cours." });
  }
  let texte = "";
  for await (const morceau of req) texte += morceau;
  let projet;
  try {
    projet = JSON.parse(texte).projet;
    if (!projet || typeof projet !== "object") throw new Error("projet manquant");
  } catch {
    return repondre(res, 400, { ok: false, message: "Projet JSON invalide." });
  }
  renduEnCours = true;
  const nom = `video-${Date.now()}.mp4`;
  const props = `/tmp/props-${Date.now()}.json`;
  try {
    await mkdir(DOSSIER, { recursive: true });
    await writeFile(props, JSON.stringify(projet));
    await executer("node", ["scripts/verifier.mjs", props], { cwd: process.cwd() });
    await executer(
      "npx",
      ["remotion", "render", "Montage", `${DOSSIER}/${nom}`, `--props=${props}`],
      { cwd: process.cwd(), maxBuffer: 64 * 1024 * 1024 },
    );
    return repondre(res, 200, { ok: true, fichier: nom });
  } catch (e) {
    return repondre(res, 500, {
      ok: false,
      message: `Le rendu a échoué : ${String(e.message || e).slice(0, 300)}`,
    });
  } finally {
    renduEnCours = false;
  }
});

serveur.listen(PORT, "127.0.0.1", () => {
  console.log(`Service de rendu Studio Montage sur 127.0.0.1:${PORT}`);
});
