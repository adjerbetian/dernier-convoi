/* Le format des parties enregistrées : { v, cfg, bots, log }, où log est la liste des coups, avec UNDO pour une annulation.
   Pour changer les règles, l'ordre des tirages ou les demandes : augmenter FORMAT et écrire dans STEPS le passage depuis l'ancien format.
   Un passage ne doit jamais raccourcir la liste des coups, sinon un appareil en retard pourrait écrire au mauvais endroit.
   OLDEST : plus ancien format encore jouable. Le format 8 a changé trop de règles : la mise en ligne supprime les parties plus anciennes. */
(function (root) {
'use strict';
const { Game } = root.Convois;
const FORMAT = 10, OLDEST = 8, UNDO = 'annule';
const STEPS = {
  /** 8 → 9 : les jetons Ordre valent pour toute la partie. La manche en cours garde les siens (cfg.recharge : nombre de coups joués avant). */
  8(g) { return { ...g, v: 9, cfg: { ...g.cfg, recharge: g.log.reduce((n, e) => n + (e === UNDO ? -1 : 1), 0) } }; },
  /** 9 → 10 : les terrains changent (boue toxique, huile, tremplin, camion) et d'autres arrivent. Une partie commencée finit avec les siens. */
  9(g) { return { ...g, v: 10, cfg: { ...g.cfg, vieux: true } }; },
};

/** Amène une partie au format actuel. Lève une erreur si elle est illisible. */
function upgrade(g) {
  while (g.v < FORMAT) { if (!STEPS[g.v]) throw Error('format ' + g.v + ' inconnu'); g = STEPS[g.v](g); }
  return g;
}
/** Rejoue une partie et renvoie son état, pour vérifier qu'un passage n'a rien changé. */
function replay(g) {
  const answers = [];
  for (const e of g.log) if (e === UNDO) answers.pop(); else answers.push(JSON.parse(e));
  const game = new Game({ ...g.cfg, ...(g.v < 9 && { recharge: 1e9 }), ...(g.v < 10 && { vieux: true }) }, answers);
  return JSON.stringify([game.S, game.request, game.over]);
}
root.ConvoisMigration = { FORMAT, OLDEST, UNDO, STEPS, upgrade, replay };
})(typeof window === 'undefined' ? globalThis : window);
