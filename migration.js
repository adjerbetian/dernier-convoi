/* Passage des parties enregistrées d'un format au suivant. Le même code sert à la mise en ligne (mise-en-ligne.js, pour toute la base)
   et dans la page (cloud.js, pour la copie gardée sur l'appareil).
   Une partie : { v, cfg, bots, log }, où log est la liste des coups, avec UNDO pour une annulation.
   Pour changer de format : augmenter FORMAT et ajouter dans STEPS le passage depuis l'ancien. Un passage ne doit jamais raccourcir la liste des coups,
   sinon un appareil en retard pourrait écrire au mauvais endroit. */
(function (root) {
'use strict';
const { Game } = root.Convois;
const FORMAT = 7, UNDO = 'annule';

const STEPS = {
  /** 2 → 3 : les cartes danger et dégât se retournent. On ajoute ces gestes après chaque coup qui en demandait. */
  2(g) {
    const cfg = { ...g.cfg, cards: true }, before = { ...cfg, avant: 1e9 }, log = [], sizes = [];
    let game = new Game(before);
    for (const e of g.log) {
      if (e === UNDO) {
        const n = sizes.pop();
        for (let i = 0; i < n; i++) log.push(UNDO);
        game = new Game(before, game.answers.slice(0, game.answers.length - n));
        continue;
      }
      let n = 1;
      game.answer(JSON.parse(e)); log.push(e);
      for (; game.request && game.request.type === 'reveal'; n++) { game.answer({ reveal: true }); log.push('{"reveal":true}'); }
      sizes.push(n);
    }
    return { ...g, v: 3, cfg, log };
  },
  /** 3 → 4 : un tremplin pris de travers élimine, et le dé de tir change. Les coups déjà joués (leur nombre est dans cfg.avant) gardent les anciennes règles. */
  3(g) {
    const done = g.log.reduce((n, e) => n + (e === UNDO ? -1 : 1), 0);
    return { ...g, v: 4, cfg: { ...g.cfg, avant: done } };
  },
  /** 4 → 5 : la Meute lance six dés au lieu de quatre. La manche en cours garde les siens (cfg.quatre : nombre de coups joués avant), la suivante en a six. */
  4(g) {
    const done = g.log.reduce((n, e) => n + (e === UNDO ? -1 : 1), 0);
    return { ...g, v: 5, cfg: { ...g.cfg, quatre: done } };
  },
  /** 5 → 6 : au format 5, une Meute qui lançait les dés la toute première n'en avait encore que quatre. Les parties commencées ainsi gardent ce lancer. */
  5(g) { return { ...g, v: 6, cfg: { ...g.cfg, quatre: g.cfg.quatre || 0 } }; },
  /** 6 → 7 : les plateaux des Explorateurs n'ont plus de cul-de-sac. Une partie commencée finit sur ceux qu'elle a tirés. */
  6(g) { return { ...g, v: 7, cfg: { ...g.cfg, ...((g.cfg.mods || []).includes('brume') && { impasses: true }) } }; },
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
  const game = new Game({ ...g.cfg, ...(g.v < 4 && { avant: 1e9 }), ...(g.v < 5 ? { quatre: 1e9 } : g.v < 6 && { quatre: g.cfg.quatre || 0 }), ...(g.v < 7 && { impasses: true }) }, answers);
  return JSON.stringify([game.S, game.request, game.over]);
}
root.ConvoisMigration = { FORMAT, UNDO, STEPS, upgrade, replay };
})(typeof window === 'undefined' ? globalThis : window);
