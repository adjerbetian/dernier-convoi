/* Le format des parties enregistrées : { v, cfg, bots, log }, où log est la liste des coups, avec UNDO pour une annulation.
   Pour changer les règles, l'ordre des tirages ou les demandes : augmenter FORMAT et écrire dans STEPS le passage depuis l'ancien format.
   Un passage ne doit jamais raccourcir la liste des coups, sinon un appareil en retard pourrait écrire au mauvais endroit.
   OLDEST : plus ancien format encore jouable. Le format 10 a changé trop de règles : la mise en ligne supprime les parties plus anciennes. */
(function (root) {
'use strict';
const { Game } = root.Convois;
const FORMAT = 10, OLDEST = 10, UNDO = 'annule';
const STEPS = {};
/** Cette partie peut-elle encore se jouer ? Celles commencées avant la correction des terrains (vieux) suivaient d'autres règles. */
const playable = (v, saved) => v >= OLDEST && !(saved && saved.cfg && saved.cfg.vieux);

/** Amène une partie au format actuel. Lève une erreur si elle est illisible. */
function upgrade(g) {
  if (!playable(g.v, g)) throw Error('partie trop ancienne');
  while (g.v < FORMAT) { if (!STEPS[g.v]) throw Error('format ' + g.v + ' inconnu'); g = STEPS[g.v](g); }
  return g;
}
/** Rejoue une partie et renvoie son état, pour vérifier qu'un passage n'a rien changé. */
function replay(g) {
  const answers = [];
  for (const e of g.log) if (e === UNDO) answers.pop(); else answers.push(JSON.parse(e));
  const game = new Game(g.cfg, answers);
  return JSON.stringify([game.S, game.request, game.over]);
}
root.ConvoisMigration = { FORMAT, OLDEST, playable, UNDO, STEPS, upgrade, replay };
})(typeof window === 'undefined' ? globalThis : window);
