/* node migration.test.js : une partie du format actuel ou du précédent est relue telle quelle, à tous les stades et avec des annulations ; un format trop ancien est refusé. */
'use strict';
require('./engine.js'); require('./bot.js'); require('./migration.js');
const assert = require('assert'), { Game, MODS } = globalThis.Convois, { FORMAT, OLDEST, UNDO, upgrade, replay } = globalThis.ConvoisMigration;
for (let s = 0; s < 120; s++) {
  const kinds = [['convoi', 'convoi'], ['convoi', 'meute'], ['camion', 'convoi']][s % 3], cfg = { names: ['a', 'b'], seed: s * 7919 + 1, start: null, mods: s % 2 ? Object.keys(MODS) : [], kinds }, log = [];
  let g = new Game(cfg);
  for (let i = 0; g.request && i < 5 + s * 4; i++) {
    const a = globalThis.ConvoisBot.choose(g);
    g.answer(a); log.push(JSON.stringify(a));
    if (i % 17 === 5 && g.canUndo()) { g = g.undone(); log.push(UNDO); }
  }
  const saved = { v: FORMAT, cfg, bots: [false, false], log };
  assert.equal(upgrade(saved), saved); assert.equal(replay(saved), JSON.stringify([g.S, g.request, g.over]));
}
// 8 → 9 : la manche en cours ne change pas, puis plus aucun jeton Ordre dépensé ne revient
let spent = 0;
for (let s = 0; s < 60; s++) {
  const cfg = { names: ['a', 'b', 'c'], seed: s * 104729 + 3, start: null, mods: ['chefs', 'cartes', 'routes'], kinds: ['convoi', 'convoi', 'convoi'] }, log = [];
  let g = new Game({ ...cfg, recharge: 1e9, vieux: true });
  for (let i = 0; g.request && i < 20 + s * 6; i++) { const a = globalThis.ConvoisBot.choose(g); g.answer(a); log.push(JSON.stringify(a)); }
  const old = { v: 8, cfg, bots: [false, false, false], log }, now = upgrade(old);
  assert.equal(now.v, FORMAT); assert.deepEqual(now.log, log); assert.equal(replay(now), replay(old)); assert.equal(replay(old), JSON.stringify([g.S, g.request, g.over]));
  g = new Game(now.cfg, log.map(e => JSON.parse(e)));
  for (let round = g.S.round, had = null; g.request;) {
    g.answer(globalThis.ConvoisBot.choose(g));
    const own = g.S.players.map(p => p.gems);
    if (had && g.S.round > round) g.S.players.forEach((p, i) => { if (p.chief !== 'ferraille') assert(own[i] <= had[i]); });
    if (g.S.round > round) { round = g.S.round; had = own; spent++; }
  }
}
assert(spent > 50);
assert.throws(() => upgrade({ v: OLDEST - 1, cfg: { names: ['a', 'b'], seed: 1 }, bots: [], log: [] }));
console.log('120 parties relues à l’identique');
