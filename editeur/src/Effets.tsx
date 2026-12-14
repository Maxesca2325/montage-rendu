// Étape 5 dans l'éditeur : transition d'entrée, mouvement (images clés), couleur et vitesse d'un plan.
// Étape 12 : LUT, masque et fond vert, réglés ici et rendus dans src/Montage.tsx.
// Étape 13 : les réglages propres au plan 3D sont dans App.tsx (ReglagesPlan),
// le recadrage et le fond vert ne concernent que les plans vidéo et image.
import {
  FONDS_RECADRAGE,
  FORMES_MASQUE,
  LUTS,
  TRANSITIONS,
  type FondRecadrage,
  type FondVert,
  type FormeMasque,
  type ImageCle,
  type Masque,
  type NomLut,
  type NomTransition,
  type Plan,
} from "../../src/projet";
import { LUT_CATALOGUE } from "../../src/effetsAvances";
import {
  COMPOSITIONS_TRANSITION,
  NOMS_COMPOSITIONS_TRANSITION,
  etirerTransitionLibre,
  transitionLibrePrete,
  type CompositionTransition,
} from "../../src/transitionLibre";

const NOMS_FORMES: Record<FormeMasque, string> = {
  rectangle: "Rectangle",
  cercle: "Cercle",
  bande: "Bande",
};

const MASQUE_DEFAUT: Masque = { forme: "cercle", x: 50, y: 50, largeur: 70, hauteur: 70, douceur: 10, inverser: false };
const FOND_VERT_DEFAUT: FondVert = { couleur: "#00b140", tolerance: 0.25, douceur: 0.15 };

const NOMS_FONDS: Record<FondRecadrage, string> = {
  plein: "Plein cadre recadré",
  flou: "Fond flouté, image entière",
  couleur: "Couleur du projet, image entière",
};

const NOMS_TRANSITIONS: Record<NomTransition, string> = {
  coupe: "Coupe franche",
  fondu: "Fondu",
  "glisse-gauche": "Glisse depuis la droite",
  "glisse-droite": "Glisse depuis la gauche",
  "glisse-haut": "Glisse depuis le bas",
  "glisse-bas": "Glisse depuis le haut",
  zoom: "Zoom",
  flash: "Flash blanc",
  libre: "Libre, composée par l'IA ou ci-dessous",
};

type Cle = Omit<ImageCle, "t">;
const CLE: Cle = { x: 0, y: 0, echelle: 1, rotation: 0, opacite: 1, courbe: "standard" };

// Mouvements tout prêts : une image clé au début, une à la fin du plan.
const MOUVEMENTS: { id: string; nom: string; debut: Partial<Cle>; fin: Partial<Cle> }[] = [
  { id: "zoom-avant", nom: "Zoom avant", debut: { echelle: 1 }, fin: { echelle: 1.15 } },
  { id: "zoom-arriere", nom: "Zoom arrière", debut: { echelle: 1.15 }, fin: { echelle: 1 } },
  { id: "pop", nom: "Arrivée qui grandit", debut: { echelle: 0.6, opacite: 0 }, fin: { echelle: 1, opacite: 1, courbe: "entree" } },
  { id: "glisse", nom: "Glissement lent", debut: { x: -4 }, fin: { x: 4 } },
  { id: "monte", nom: "Montée", debut: { y: 8, opacite: 0 }, fin: { y: 0, opacite: 1, courbe: "entree" } },
  { id: "rotation", nom: "Petite rotation", debut: { rotation: -4, echelle: 1.05 }, fin: { rotation: 0, echelle: 1 } },
];

export const Curseur: React.FC<{ libelle: string; valeur: number; min: number; max: number; pas: number; memoriser: () => void; changer: (v: number) => void }> = ({
  libelle,
  valeur,
  min,
  max,
  pas,
  memoriser,
  changer,
}) => (
  <div className="curseur">
    <span>
      {libelle} <b>{String(Math.round(valeur * 100) / 100).replace(".", ",")}</b>
    </span>
    <input type="range" min={min} max={max} step={pas} value={valeur} onPointerDown={memoriser} onChange={(e) => changer(Number(e.target.value))} />
  </div>
);

export const Effets: React.FC<{
  plan: Plan;
  couleurs?: { accent: string; clair: string };
  memoriser: () => void;
  modifier: (f: (p: Plan) => void) => void;
}> = ({ plan, couleurs = { accent: "#1f3fe0", clair: "#efeeea" }, memoriser, modifier }) => {
  const debut = plan.imagesCles[0];
  const fin = plan.imagesCles[plan.imagesCles.length - 1];
  const couleur = plan.couleur ?? { luminosite: 1, contraste: 1, saturation: 1, temperature: 0 };
  const changerCle = (quelle: 0 | 1, k: keyof Cle, v: number | string) =>
    modifier((p) => {
      if (p.imagesCles.length < 2) p.imagesCles = [{ t: 0, ...CLE }, { t: p.duree, ...CLE }];
      const cible = quelle === 0 ? p.imagesCles[0] : p.imagesCles[p.imagesCles.length - 1];
      (cible as Record<string, unknown>)[k] = v;
    });
  const masque = plan.masque ?? MASQUE_DEFAUT;
  const changerMasque = (patch: Partial<Masque>) =>
    modifier((p) => void (p.masque = { ...MASQUE_DEFAUT, ...p.masque, ...patch }));
  const fondVert = plan.fondVert ?? FOND_VERT_DEFAUT;
  const changerFondVert = (patch: Partial<FondVert>) =>
    modifier((p) => void (p.fondVert = { ...FOND_VERT_DEFAUT, ...p.fondVert, ...patch }));
  const recadrage = plan.recadrage ?? { fond: "plein" as FondRecadrage, x: 0, y: 0 };
  const changerRecadrage = (patch: Partial<typeof recadrage>) =>
    modifier((p) => void (p.recadrage = { ...recadrage, ...p.recadrage, ...patch }));
  return (
    <>
      {plan.contenu.type === "video" || plan.contenu.type === "image" ? (
        <>
          <h3 className="titre-section">Recadrage et fond</h3>
          <p className="discret">
            Utile quand le format du projet ne colle pas à l'image, par exemple une vidéo 16:9 dans un Short 9:16. L'aperçu bouge en direct.
          </p>
          <div className="puces">
            {FONDS_RECADRAGE.map((fond) => (
              <button
                key={fond}
                className={recadrage.fond === fond ? "actif" : ""}
                onClick={() => (memoriser(), changerRecadrage({ fond }))}
              >
                {NOMS_FONDS[fond]}
              </button>
            ))}
          </div>
          <Curseur libelle="Sujet gauche, droite (%)" valeur={recadrage.x} min={-50} max={50} pas={1} memoriser={memoriser} changer={(v) => changerRecadrage({ x: v })} />
          <Curseur libelle="Sujet haut, bas (%)" valeur={recadrage.y} min={-50} max={50} pas={1} memoriser={memoriser} changer={(v) => changerRecadrage({ y: v })} />
          {recadrage.x !== 0 || recadrage.y !== 0 ? (
            <button className="discret" onClick={() => (memoriser(), changerRecadrage({ x: 0, y: 0 }))}>
              Remettre le sujet au centre
            </button>
          ) : null}
        </>
      ) : null}

      <h3 className="titre-section">Transition d'entrée</h3>
      <p className="discret">
        Le passage depuis le plan d'avant vers celui-ci. Joue l'aperçu autour de la coupe pour le voir.
      </p>
      <select
        value={plan.transition.type}
        onFocus={memoriser}
        onChange={(e) =>
          modifier((p) => {
            const type = e.target.value as NomTransition;
            if (type === "libre") {
              const duree = Math.max(0.4, p.transition.duree);
              p.transition = {
                type: "libre",
                duree,
                libre:
                  p.transition.libre ??
                  transitionLibrePrete("masque-ouvre", duree, couleurs),
              };
            } else {
              p.transition = { type, duree: p.transition.duree };
            }
          })
        }
      >
        {TRANSITIONS.map((t) => (
          <option key={t} value={t}>
            {NOMS_TRANSITIONS[t]}
          </option>
        ))}
      </select>
      {plan.transition.type !== "coupe" ? (
        <Curseur
          libelle="Durée (s)"
          valeur={plan.transition.duree}
          min={0.1}
          max={plan.transition.type === "libre" ? 4 : 2}
          pas={0.05}
          memoriser={memoriser}
          changer={(v) =>
            modifier((p) => {
              if (p.transition.type === "libre" && p.transition.libre) {
                p.transition = {
                  type: "libre",
                  duree: v,
                  libre: etirerTransitionLibre(p.transition.libre, p.transition.duree, v),
                };
              } else {
                p.transition.duree = v;
              }
            })
          }
        />
      ) : null}
      {plan.transition.type === "libre" && plan.transition.libre ? (
        <>
          <p className="discret">
            {plan.transition.libre.nom || "Transition libre"}
            {plan.transition.libre.elements.length
              ? `, ${plan.transition.libre.elements.length} élément${plan.transition.libre.elements.length > 1 ? "s" : ""} par-dessus les deux plans`
              : ""}
            {plan.transition.libre.masqueEntree ? ", masque qui révèle" : ""}. Une composition
            prête remplace celle-ci, ton IA peut composer la sienne avec set_transition.
          </p>
          <div className="puces">
            {COMPOSITIONS_TRANSITION.map((composition: CompositionTransition) => (
              <button
                key={composition}
                className={plan.transition.libre?.nom === NOMS_COMPOSITIONS_TRANSITION[composition] ? "actif" : ""}
                onClick={() => {
                  memoriser();
                  modifier((p) => {
                    const duree = Math.max(0.4, p.transition.duree);
                    p.transition = {
                      type: "libre",
                      duree,
                      libre: transitionLibrePrete(composition, duree, couleurs),
                    };
                  });
                }}
              >
                {NOMS_COMPOSITIONS_TRANSITION[composition]}
              </button>
            ))}
          </div>
          <button
            className="discret"
            onClick={() => {
              memoriser();
              modifier((p) => void (p.transition = { type: "coupe", duree: p.transition.duree }));
            }}
          >
            Retirer la transition, coupe franche
          </button>
        </>
      ) : null}

      <h3 className="titre-section">Mouvement</h3>
      <div className="puces">
        <button className={plan.imagesCles.length === 0 ? "actif" : ""} onClick={() => (memoriser(), modifier((p) => void (p.imagesCles = [])))}>
          Aucun
        </button>
        {MOUVEMENTS.map((m) => (
          <button
            key={m.id}
            onClick={() => {
              memoriser();
              modifier((p) => void (p.imagesCles = [{ t: 0, ...CLE, ...m.debut }, { t: p.duree, ...CLE, ...m.fin }]));
            }}
          >
            {m.nom}
          </button>
        ))}
      </div>
      {debut && fin && plan.imagesCles.length >= 2 ? (
        <div className="cles">
          {([0, 1] as const).map((q) => {
            const k = q === 0 ? debut : fin;
            return (
              <div key={q}>
                <strong>{q === 0 ? "Début" : "Fin"}</strong>
                <Curseur libelle="Taille" valeur={k.echelle} min={0} max={3} pas={0.01} memoriser={memoriser} changer={(v) => changerCle(q, "echelle", v)} />
                <Curseur libelle="Gauche, droite (%)" valeur={k.x} min={-100} max={100} pas={1} memoriser={memoriser} changer={(v) => changerCle(q, "x", v)} />
                <Curseur libelle="Haut, bas (%)" valeur={k.y} min={-100} max={100} pas={1} memoriser={memoriser} changer={(v) => changerCle(q, "y", v)} />
                <Curseur libelle="Rotation (°)" valeur={k.rotation} min={-180} max={180} pas={1} memoriser={memoriser} changer={(v) => changerCle(q, "rotation", v)} />
                <Curseur libelle="Opacité" valeur={k.opacite} min={0} max={1} pas={0.01} memoriser={memoriser} changer={(v) => changerCle(q, "opacite", v)} />
              </div>
            );
          })}
          <label>Courbe</label>
          <select value={fin.courbe} onFocus={memoriser} onChange={(e) => changerCle(1, "courbe", e.target.value)}>
            <option value="standard">Douce (Material)</option>
            <option value="entree">Arrivée rapide puis calme</option>
            <option value="sortie">Départ lent puis rapide</option>
            <option value="lineaire">Régulière</option>
          </select>
          {plan.imagesCles.length > 2 ? <p className="discret">Ce plan a {plan.imagesCles.length} images clés : seuls le début et la fin se règlent ici.</p> : null}
        </div>
      ) : null}

      <label className="coche">
        <input
          type="checkbox"
          checked={plan.flouMouvement}
          onChange={(e) => {
            memoriser();
            modifier((p) => void (p.flouMouvement = e.target.checked));
          }}
        />
        Flou de mouvement (le rendu de ce plan prend plus de temps)
      </label>

      <h3 className="titre-section">Couleur</h3>
      {(
        [
          ["luminosite", "Luminosité", 0, 2, 0.01],
          ["contraste", "Contraste", 0, 2, 0.01],
          ["saturation", "Saturation", 0, 3, 0.01],
          ["temperature", "Froid, chaud", -1, 1, 0.01],
        ] as const
      ).map(([k, nom, min, max, pas]) => (
        <Curseur
          key={k}
          libelle={nom}
          valeur={couleur[k]}
          min={min}
          max={max}
          pas={pas}
          memoriser={memoriser}
          changer={(v) => modifier((p) => void (p.couleur = { ...couleur, ...p.couleur, [k]: v }))}
        />
      ))}
      {plan.couleur ? (
        <button className="discret" onClick={() => (memoriser(), modifier((p) => void delete p.couleur))}>
          Couleurs d'origine
        </button>
      ) : null}

      <h3 className="titre-section">LUT, rendu de couleur tout prêt</h3>
      <div className="puces">
        <button
          className={!plan.lut ? "actif" : ""}
          onClick={() => (memoriser(), modifier((p) => void delete p.lut))}
        >
          Aucune
        </button>
        {LUTS.map((lut) => (
          <button
            key={lut}
            className={plan.lut === lut ? "actif" : ""}
            onClick={() => (memoriser(), modifier((p) => void (p.lut = lut as NomLut)))}
          >
            {LUT_CATALOGUE[lut].nom}
          </button>
        ))}
      </div>
      {plan.lut ? <p className="discret">{LUT_CATALOGUE[plan.lut].description} Elle se combine avec les réglages Couleur ci-dessus.</p> : null}

      <h3 className="titre-section">Masque</h3>
      <p className="discret">
        Seule la forme reste visible, le reste laisse voir la couleur sombre du projet. L'aperçu bouge en direct.
      </p>
      <div className="puces">
        <button
          className={!plan.masque ? "actif" : ""}
          onClick={() => (memoriser(), modifier((p) => void delete p.masque))}
        >
          Aucun
        </button>
        {FORMES_MASQUE.map((forme) => (
          <button
            key={forme}
            className={plan.masque?.forme === forme ? "actif" : ""}
            onClick={() => (memoriser(), changerMasque({ forme }))}
          >
            {NOMS_FORMES[forme]}
          </button>
        ))}
      </div>
      {plan.masque ? (
        <>
          {masque.forme !== "bande" ? (
            <>
              <Curseur libelle="Centre gauche, droite (%)" valeur={masque.x} min={0} max={100} pas={1} memoriser={memoriser} changer={(v) => changerMasque({ x: v })} />
              <Curseur libelle="Largeur (%)" valeur={masque.largeur} min={5} max={100} pas={1} memoriser={memoriser} changer={(v) => changerMasque({ largeur: v })} />
            </>
          ) : null}
          <Curseur libelle="Centre haut, bas (%)" valeur={masque.y} min={0} max={100} pas={1} memoriser={memoriser} changer={(v) => changerMasque({ y: v })} />
          <Curseur libelle="Hauteur (%)" valeur={masque.hauteur} min={5} max={100} pas={1} memoriser={memoriser} changer={(v) => changerMasque({ hauteur: v })} />
          <Curseur libelle="Bord doux" valeur={masque.douceur} min={0} max={30} pas={1} memoriser={memoriser} changer={(v) => changerMasque({ douceur: v })} />
          <label className="coche">
            <input
              type="checkbox"
              checked={masque.inverser}
              onChange={(e) => {
                memoriser();
                changerMasque({ inverser: e.target.checked });
              }}
            />
            Inverser : c'est la forme qui devient transparente
          </label>
        </>
      ) : null}

      {plan.contenu.type === "video" || plan.contenu.type === "image" ? (
        <>
          <h3 className="titre-section">Fond vert</h3>
          <p className="discret">
            Retire un fond uni, vert ou bleu, derrière le sujet. Le sujet ne doit pas porter la couleur du fond.
            Si l'aperçu du téléphone ne montre pas le retrait, le rendu final l'applique quand même.
          </p>
          <label className="coche">
            <input
              type="checkbox"
              checked={Boolean(plan.fondVert)}
              onChange={(e) => {
                memoriser();
                modifier((p) => void (e.target.checked ? (p.fondVert = { ...FOND_VERT_DEFAUT }) : delete p.fondVert));
              }}
            />
            Retirer le fond uni de ce plan
          </label>
          {plan.fondVert ? (
            <>
              <div className="puces">
                <button className={fondVert.couleur === "#00b140" ? "actif" : ""} onClick={() => (memoriser(), changerFondVert({ couleur: "#00b140" }))}>
                  Fond vert
                </button>
                <button className={fondVert.couleur === "#0047bb" ? "actif" : ""} onClick={() => (memoriser(), changerFondVert({ couleur: "#0047bb" }))}>
                  Fond bleu
                </button>
              </div>
              <label className="choix-couleur">
                Couleur exacte du fond
                <input type="color" value={fondVert.couleur} onFocus={memoriser} onChange={(e) => changerFondVert({ couleur: e.target.value })} />
              </label>
              <Curseur libelle="Tolérance" valeur={fondVert.tolerance} min={0} max={0.9} pas={0.01} memoriser={memoriser} changer={(v) => changerFondVert({ tolerance: v })} />
              <Curseur libelle="Douceur du bord" valeur={fondVert.douceur} min={0.01} max={1} pas={0.01} memoriser={memoriser} changer={(v) => changerFondVert({ douceur: v })} />
              <label className="coche">
                <input
                  type="checkbox"
                  checked={Boolean(fondVert.fond)}
                  onChange={(e) => {
                    memoriser();
                    modifier((p) => {
                      if (!p.fondVert) return;
                      if (e.target.checked) p.fondVert.fond = "#0b0d12";
                      else delete p.fondVert.fond;
                    });
                  }}
                />
                Mettre une couleur derrière le sujet
              </label>
              {fondVert.fond ? (
                <label className="choix-couleur">
                  Couleur derrière le sujet
                  <input type="color" value={fondVert.fond} onFocus={memoriser} onChange={(e) => changerFondVert({ fond: e.target.value })} />
                </label>
              ) : (
                <p className="discret">Sans couleur de remplacement, on voit la couleur sombre du projet derrière le sujet.</p>
              )}
            </>
          ) : null}
        </>
      ) : null}

      {plan.contenu.type === "video" ? (
        <>
          <h3 className="titre-section">Vitesse</h3>
          <div className="puces">
            {[0.25, 0.5, 1, 1.5, 2, 4].map((v) => (
              <button
                key={v}
                className={plan.contenu.type === "video" && plan.contenu.vitesse === v ? "actif" : ""}
                onClick={() => (memoriser(), modifier((p) => void (p.contenu.type === "video" && (p.contenu.vitesse = v))))}
              >
                {String(v).replace(".", ",")}x
              </button>
            ))}
          </div>
          <p className="discret">En dessous de 1x, c'est un ralenti. Le plan garde sa durée : la vidéo source avance plus ou moins vite.</p>
        </>
      ) : null}
    </>
  );
};
