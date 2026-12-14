import { useEffect, useMemo, useRef, useState } from "react";
import { Player, type PlayerRef } from "@remotion/player";
import { Montage } from "../../src/Montage";
import { ANIMATIONS, type Champ } from "../../src/animations";
import {
  FPS,
  NOMS_ANIMATIONS,
  dimensions,
  dureeTotale,
  verifierProjet,
  type Calque,
  type NomAnimation,
  type Plan,
  type Projet,
} from "../../src/projet";
import exemple from "../../projets/exemple-decryptage.json";

const CLE = "montage-projet";
const LIEN_RENDU = "https://github.com/Maxesca2325/montage-rendu/actions/workflows/rendu-projet.yml";

type Choix = { type: "plan" | "calque"; id: string } | null;

const id = () => Math.random().toString(36).slice(2, 9);
const arrondi = (n: number) => Math.round(n * 10) / 10;

const projetVide = (): Projet => ({
  version: 1,
  titre: "Nouveau montage",
  format: "9:16",
  pack: "decryptage",
  couleurs: { accent: "#1f3fe0", clair: "#efeeea", sombre: "#0b0d12" },
  plans: [{ id: id(), duree: 2, contenu: { type: "animation", animation: "accroche", reglages: {} } }],
  calques: [],
});

const charger = (): Projet => {
  try {
    const brut = localStorage.getItem(CLE);
    if (brut) {
      const r = verifierProjet(JSON.parse(brut));
      if (r.ok) return r.projet;
    }
  } catch {
    // projet abîmé : on repart de l'exemple
  }
  const r = verifierProjet(exemple);
  return r.ok ? r.projet : projetVide();
};

/** Début de chaque plan, en secondes. */
const debutsPlans = (plans: Plan[]) => {
  let t = 0;
  return plans.map((p) => {
    const d = t;
    t += p.duree;
    return d;
  });
};

const nomPlan = (p: Plan) =>
  p.contenu.type === "animation" ? ANIMATIONS[p.contenu.animation].libelle : p.contenu.type === "image" ? "Photo" : "Vidéo";

export const App = () => {
  const [projet, setProjet] = useState<Projet>(charger);
  const [choix, setChoix] = useState<Choix>(null);
  const [image, setImage] = useState(0);
  const [echelle, setEchelle] = useState(40); // pixels par seconde dans la timeline
  const [ajout, setAjout] = useState(false);
  const [message, setMessage] = useState("");
  const lecteur = useRef<PlayerRef>(null);

  // Le dernier projet valide reste à l'écran pendant qu'on corrige une erreur.
  const verif = useMemo(() => verifierProjet(projet), [projet]);
  const [valide, setValide] = useState<Projet>(projet);
  useEffect(() => {
    if (verif.ok) {
      setValide(verif.projet);
      localStorage.setItem(CLE, JSON.stringify(projet));
    }
  }, [verif, projet]);

  useEffect(() => {
    const l = lecteur.current;
    if (!l) return;
    const suivre = (e: { detail: { frame: number } }) => setImage(e.detail.frame);
    l.addEventListener("frameupdate", suivre);
    l.addEventListener("seeked", suivre);
    return () => {
      l.removeEventListener("frameupdate", suivre);
      l.removeEventListener("seeked", suivre);
    };
  });

  const total = dureeTotale(valide);
  const { width, height } = dimensions(valide.format);
  const debuts = debutsPlans(projet.plans);
  const temps = image / FPS;

  const aller = (secondes: number) => lecteur.current?.seekTo(Math.max(0, Math.round(secondes * FPS)));
  const changer = (f: (p: Projet) => Projet) => setProjet((p) => f(structuredClone(p)));
  const dire = (texte: string) => {
    setMessage(texte);
    window.setTimeout(() => setMessage(""), 3500);
  };

  const planChoisi = choix?.type === "plan" ? projet.plans.find((p) => p.id === choix.id) : undefined;
  const calqueChoisi = choix?.type === "calque" ? projet.calques.find((c) => c.id === choix.id) : undefined;

  const modifierPlan = (planId: string, f: (p: Plan) => void) =>
    changer((p) => {
      const plan = p.plans.find((x) => x.id === planId);
      if (plan) f(plan);
      return p;
    });
  const modifierCalque = (calqueId: string, f: (c: Calque) => void) =>
    changer((p) => {
      const c = p.calques.find((x) => x.id === calqueId);
      if (c) f(c);
      return p;
    });

  const ajouterPlan = (plan: Plan) => {
    const position = planChoisi ? projet.plans.indexOf(planChoisi) + 1 : projet.plans.length;
    changer((p) => {
      p.plans.splice(position, 0, plan);
      return p;
    });
    setChoix({ type: "plan", id: plan.id });
    setAjout(false);
    aller(debuts[position] ?? total);
  };

  const ajouterMedia = (type: "image" | "video") => {
    const src = window.prompt(
      type === "image" ? "Lien de la photo (https://…)" : "Lien de la vidéo MP4 (https://…)",
    );
    if (!src) return;
    ajouterPlan({
      id: id(),
      duree: 3,
      contenu:
        type === "image"
          ? { type: "image", src, noirEtBlanc: false, zoom: true }
          : { type: "video", src, debutSource: 0, volume: 1, noirEtBlanc: false, zoom: false },
    });
  };

  const ajouterCalque = (type: "sous-titre" | "son") => {
    let calque: Calque;
    if (type === "sous-titre") {
      calque = { id: id(), type, debut: arrondi(temps), duree: 2, texte: "Nouveau sous-titre" };
    } else {
      const src = window.prompt("Lien du son ou de la musique (https://…)");
      if (!src) return;
      calque = { id: id(), type, debut: arrondi(temps), duree: Math.max(2, arrondi(total - temps)), src, debutSource: 0, volume: 1, fondu: 1 };
    }
    changer((p) => {
      p.calques.push(calque);
      return p;
    });
    setChoix({ type: "calque", id: calque.id });
  };

  const deplacer = (sens: -1 | 1) => {
    if (!planChoisi) return;
    changer((p) => {
      const i = p.plans.findIndex((x) => x.id === planChoisi.id);
      const j = i + sens;
      if (j < 0 || j >= p.plans.length) return p;
      [p.plans[i], p.plans[j]] = [p.plans[j], p.plans[i]];
      return p;
    });
  };

  const supprimer = () => {
    if (planChoisi && projet.plans.length === 1) return dire("Un projet garde au moins un plan.");
    changer((p) => {
      if (choix?.type === "plan") p.plans = p.plans.filter((x) => x.id !== choix.id);
      if (choix?.type === "calque") p.calques = p.calques.filter((x) => x.id !== choix.id);
      return p;
    });
    setChoix(null);
  };

  const dupliquer = () => {
    if (!planChoisi) return;
    ajouterPlan({ ...structuredClone(planChoisi), id: id() });
  };

  const exporter = async () => {
    const texte = JSON.stringify(projet, null, 2);
    try {
      await navigator.clipboard.writeText(JSON.stringify(projet));
      dire("Projet copié. Colle-le dans « Rendu d'un projet » sur GitHub.");
    } catch {
      dire("Copie impossible ici : le fichier va se télécharger.");
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([texte], { type: "application/json" }));
    a.download = `${projet.titre.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase() || "projet"}.json`;
    a.click();
  };

  const importer = () => {
    const entree = document.createElement("input");
    entree.type = "file";
    entree.accept = "application/json,.json";
    entree.onchange = async () => {
      const f = entree.files?.[0];
      if (!f) return;
      try {
        const r = verifierProjet(JSON.parse(await f.text()));
        if (!r.ok) return dire(`Projet refusé : ${r.erreurs[0]}`);
        setProjet(r.projet);
        setChoix(null);
        dire("Projet importé.");
      } catch {
        dire("Ce fichier n'est pas un projet.");
      }
    };
    entree.click();
  };

  const largeur = Math.max(total, 10) * echelle + 80;
  const graduations = Array.from({ length: Math.ceil(Math.max(total, 10)) + 1 }, (_, s) => s).filter(
    (s) => s % (echelle < 30 ? 5 : echelle < 60 ? 2 : 1) === 0,
  );

  return (
    <div className="app">
      <div style={{ display: "grid", gap: 12 }}>
        <div className="barre">
          <input
            className="titre"
            value={projet.titre}
            onChange={(e) => changer((p) => ({ ...p, titre: e.target.value }))}
            aria-label="Titre du projet"
          />
          <div className="groupe" role="group" aria-label="Format">
            {(["9:16", "16:9"] as const).map((f) => (
              <button key={f} className={projet.format === f ? "actif" : ""} onClick={() => changer((p) => ({ ...p, format: f }))}>
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="scene">
          <Player
            ref={lecteur}
            component={Montage}
            inputProps={{ projet: valide }}
            durationInFrames={Math.max(1, Math.round(total * FPS))}
            compositionWidth={width}
            compositionHeight={height}
            fps={FPS}
            controls
            clickToPlay
            acknowledgeRemotionLicense
            style={{
              width: "100%",
              maxHeight: valide.format === "9:16" ? "58vh" : undefined,
              aspectRatio: `${width} / ${height}`,
            }}
          />
        </div>

        {!verif.ok ? (
          <div className="erreurs">
            À corriger : {verif.erreurs.slice(0, 3).join(" · ")}
          </div>
        ) : null}
        {message ? <div className="panneau discret">{message}</div> : null}

        <div className="panneau">
          <div className="barre" style={{ justifyContent: "space-between" }}>
            <h2 style={{ margin: 0 }}>Timeline</h2>
            <span className="discret">
              {arrondi(temps)} s / {arrondi(total)} s
            </span>
            <input
              type="range"
              min={15}
              max={120}
              value={echelle}
              onChange={(e) => setEchelle(Number(e.target.value))}
              aria-label="Zoom de la timeline"
              style={{ width: 120, minHeight: 0 }}
            />
          </div>
          <div className="timeline">
            <div className="timeline-contenu" style={{ width: largeur }}>
              <div
                className="regle"
                onClick={(e) => aller((e.clientX - e.currentTarget.getBoundingClientRect().left) / echelle)}
              >
                {graduations.map((s) => (
                  <div key={s} className="graduation" style={{ left: s * echelle }}>
                    {s}s
                  </div>
                ))}
              </div>
              <div className="piste">
                <div className="piste-nom">Plans</div>
                {projet.plans.map((p, i) => (
                  <div
                    key={p.id}
                    className={`bloc ${p.contenu.type} ${choix?.id === p.id ? "choisi" : ""}`}
                    style={{ left: debuts[i] * echelle + 1, width: Math.max(18, p.duree * echelle - 2) }}
                    onClick={() => {
                      setChoix({ type: "plan", id: p.id });
                      aller(debuts[i]);
                    }}
                  >
                    {nomPlan(p)}
                    <small>{p.duree} s</small>
                  </div>
                ))}
              </div>
              <div className="piste">
                <div className="piste-nom">Sous-titres et sons</div>
                {projet.calques.map((c) => (
                  <div
                    key={c.id}
                    className={`bloc ${c.type} ${choix?.id === c.id ? "choisi" : ""}`}
                    style={{ left: c.debut * echelle + 1, width: Math.max(18, c.duree * echelle - 2), top: c.type === "son" ? 30 : 14, height: c.type === "son" ? 26 : 42 }}
                    onClick={() => {
                      setChoix({ type: "calque", id: c.id });
                      aller(c.debut);
                    }}
                  >
                    {c.type === "sous-titre" ? c.texte : "Son"}
                  </div>
                ))}
              </div>
              <div className="tete-lecture" style={{ left: temps * echelle }} />
            </div>
          </div>
          <div className="barre" style={{ marginTop: 10 }}>
            <button className="principal" onClick={() => setAjout((a) => !a)}>
              + Animation
            </button>
            <button onClick={() => ajouterMedia("image")}>+ Photo</button>
            <button onClick={() => ajouterMedia("video")}>+ Vidéo</button>
            <button onClick={() => ajouterCalque("sous-titre")}>+ Sous-titre</button>
            <button onClick={() => ajouterCalque("son")}>+ Son</button>
          </div>
          {ajout ? (
            <div className="liste-animations" style={{ marginTop: 10 }}>
              {NOMS_ANIMATIONS.map((nom) => (
                <button
                  key={nom}
                  onClick={() =>
                    ajouterPlan({ id: id(), duree: 3, contenu: { type: "animation", animation: nom, reglages: {} } })
                  }
                >
                  <strong>{ANIMATIONS[nom].libelle}</strong>
                  <span>{ANIMATIONS[nom].description}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="colonne-droite" style={{ display: "grid", gap: 12 }}>
        <div className="panneau">
          {planChoisi ? (
            <ReglagesPlan
              plan={planChoisi}
              modifier={(f) => modifierPlan(planChoisi.id, f)}
            />
          ) : calqueChoisi ? (
            <ReglagesCalque calque={calqueChoisi} modifier={(f) => modifierCalque(calqueChoisi.id, f)} />
          ) : (
            <>
              <h2>Réglages</h2>
              <p className="discret">Touche un plan ou un sous-titre dans la timeline pour le régler.</p>
            </>
          )}
          {choix ? (
            <div className="barre" style={{ marginTop: 14 }}>
              {planChoisi ? (
                <>
                  <button onClick={() => deplacer(-1)} aria-label="Avancer le plan">
                    ←
                  </button>
                  <button onClick={() => deplacer(1)} aria-label="Reculer le plan">
                    →
                  </button>
                  <button onClick={dupliquer}>Dupliquer</button>
                </>
              ) : null}
              <button className="danger" onClick={supprimer}>
                Supprimer
              </button>
            </div>
          ) : null}
        </div>

        <div className="panneau">
          <h2>Projet</h2>
          <div className="barre">
            <button onClick={exporter} className="principal" disabled={!verif.ok}>
              Copier pour le rendu
            </button>
            <button onClick={importer}>Importer</button>
            <button
              onClick={() => {
                if (window.confirm("Remplacer ton projet par l'exemple ?")) {
                  const r = verifierProjet(exemple);
                  if (r.ok) setProjet(r.projet);
                  setChoix(null);
                }
              }}
            >
              Exemple
            </button>
            <button
              onClick={() => {
                if (window.confirm("Commencer un nouveau projet vide ?")) {
                  setProjet(projetVide());
                  setChoix(null);
                }
              }}
            >
              Nouveau
            </button>
          </div>
          <p className="discret" style={{ marginBottom: 0 }}>
            Ton projet est gardé sur ce téléphone. Pour le MP4 : « Copier pour le rendu », puis colle-le dans le champ
            projet de{" "}
            <a href={LIEN_RENDU} target="_blank" rel="noreferrer" style={{ color: "#9fb0ff" }}>
              Rendu d'un projet
            </a>{" "}
            sur GitHub. Le bouton d'export direct arrive à une prochaine étape.
          </p>
        </div>
      </div>
    </div>
  );
};

const Pas: React.FC<{ valeur: number; changer: (v: number) => void; pas?: number; min?: number }> = ({
  valeur,
  changer,
  pas = 0.5,
  min = 0,
}) => (
  <div className="pas">
    <button onClick={() => changer(Math.max(min, arrondi(valeur - pas)))}>−</button>
    <input
      type="number"
      inputMode="decimal"
      step={pas}
      value={valeur}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (Number.isFinite(v)) changer(Math.max(min, v));
      }}
    />
    <button onClick={() => changer(arrondi(valeur + pas))}>+</button>
  </div>
);

const ReglagesPlan: React.FC<{ plan: Plan; modifier: (f: (p: Plan) => void) => void }> = ({ plan, modifier }) => {
  const c = plan.contenu;
  return (
    <>
      <h2>{nomPlan(plan)}</h2>
      <label>Durée (secondes)</label>
      <Pas valeur={plan.duree} min={0.2} changer={(v) => modifier((p) => void (p.duree = Math.max(0.2, v)))} />

      {c.type === "animation" ? (
        <>
          <label>Animation</label>
          <select
            value={c.animation}
            onChange={(e) =>
              modifier((p) => {
                if (p.contenu.type === "animation") p.contenu.animation = e.target.value as NomAnimation;
              })
            }
          >
            {NOMS_ANIMATIONS.map((n) => (
              <option key={n} value={n}>
                {ANIMATIONS[n].libelle}
              </option>
            ))}
          </select>
          {ANIMATIONS[c.animation].champs.map((champ) => (
            <ChampAnimation
              key={champ.cle}
              champ={champ}
              valeur={c.reglages[champ.cle]}
              changer={(v) =>
                modifier((p) => {
                  if (p.contenu.type !== "animation") return;
                  if (v === undefined) delete p.contenu.reglages[champ.cle];
                  else p.contenu.reglages[champ.cle] = v;
                })
              }
            />
          ))}
          <p className="discret">Un champ vide garde le texte d'exemple de l'animation.</p>
        </>
      ) : (
        <>
          <label>Lien du fichier</label>
          <input
            value={c.src}
            onChange={(e) => modifier((p) => void (p.contenu.type !== "animation" && (p.contenu.src = e.target.value)))}
          />
          <p className="discret">
            Pour l'instant, colle un lien en https. L'envoi des vidéos depuis ton téléphone arrive à la prochaine
            étape.
          </p>
          <label className="coche">
            <input
              type="checkbox"
              checked={c.noirEtBlanc}
              onChange={(e) => modifier((p) => void (p.contenu.type !== "animation" && (p.contenu.noirEtBlanc = e.target.checked)))}
            />
            Noir et blanc
          </label>
          <label className="coche">
            <input
              type="checkbox"
              checked={c.zoom}
              onChange={(e) => modifier((p) => void (p.contenu.type !== "animation" && (p.contenu.zoom = e.target.checked)))}
            />
            Zoom lent
          </label>
          {c.type === "video" ? (
            <>
              <label>Commencer la vidéo à (secondes)</label>
              <Pas
                valeur={c.debutSource}
                changer={(v) => modifier((p) => void (p.contenu.type === "video" && (p.contenu.debutSource = v)))}
              />
              <label>Volume</label>
              <Pas
                valeur={c.volume}
                pas={0.1}
                changer={(v) => modifier((p) => void (p.contenu.type === "video" && (p.contenu.volume = Math.min(2, v))))}
              />
            </>
          ) : null}
        </>
      )}
    </>
  );
};

const ChampAnimation: React.FC<{ champ: Champ; valeur: unknown; changer: (v: unknown) => void }> = ({
  champ,
  valeur,
  changer,
}) => {
  if (champ.type === "nombre") {
    return (
      <>
        <label>{champ.libelle}</label>
        <input
          type="number"
          inputMode="decimal"
          value={typeof valeur === "number" ? valeur : ""}
          onChange={(e) => changer(e.target.value === "" ? undefined : Number(e.target.value))}
        />
      </>
    );
  }
  if (champ.type === "choix") {
    return (
      <>
        <label>{champ.libelle}</label>
        <select value={typeof valeur === "string" ? valeur : champ.options?.[0]} onChange={(e) => changer(e.target.value)}>
          {champ.options?.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      </>
    );
  }
  if (champ.type === "liste") {
    return (
      <>
        <label>{champ.libelle} (un par ligne)</label>
        <textarea
          value={Array.isArray(valeur) ? (valeur as string[]).join("\n") : ""}
          onChange={(e) => {
            const l = e.target.value.split("\n");
            changer(l.some((x) => x.trim()) ? l : undefined);
          }}
        />
      </>
    );
  }
  const long = champ.cle === "texte";
  return (
    <>
      <label>{champ.libelle}</label>
      {long ? (
        <textarea value={typeof valeur === "string" ? valeur : ""} onChange={(e) => changer(e.target.value || undefined)} />
      ) : (
        <input value={typeof valeur === "string" ? valeur : ""} onChange={(e) => changer(e.target.value || undefined)} />
      )}
    </>
  );
};

const ReglagesCalque: React.FC<{ calque: Calque; modifier: (f: (c: Calque) => void) => void }> = ({
  calque,
  modifier,
}) => (
  <>
    <h2>{calque.type === "sous-titre" ? "Sous-titre" : "Son"}</h2>
    {calque.type === "sous-titre" ? (
      <>
        <label>Texte</label>
        <textarea
          value={calque.texte}
          maxLength={120}
          onChange={(e) => modifier((c) => void (c.type === "sous-titre" && (c.texte = e.target.value)))}
        />
      </>
    ) : (
      <>
        <label>Lien du son</label>
        <input value={calque.src} onChange={(e) => modifier((c) => void (c.type === "son" && (c.src = e.target.value)))} />
        <label>Volume</label>
        <Pas valeur={calque.volume} pas={0.1} changer={(v) => modifier((c) => void (c.type === "son" && (c.volume = Math.min(2, v))))} />
        <label>Fondu (secondes)</label>
        <Pas valeur={calque.fondu} changer={(v) => modifier((c) => void (c.type === "son" && (c.fondu = Math.min(10, v))))} />
      </>
    )}
    <div className="ligne-2">
      <div>
        <label>Début (s)</label>
        <Pas valeur={calque.debut} pas={0.1} changer={(v) => modifier((c) => void (c.debut = v))} />
      </div>
      <div>
        <label>Durée (s)</label>
        <Pas valeur={calque.duree} pas={0.1} min={0.1} changer={(v) => modifier((c) => void (c.duree = Math.max(0.1, v)))} />
      </div>
    </div>
  </>
);
