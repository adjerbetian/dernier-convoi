/* node migration.test.js : des parties de l'ancien format, à tous les stades et avec des annulations, gardent exactement le même plateau. */
'use strict';
require('./engine.js'); require('./bot.js'); require('./migration.js');
const assert = require('assert'), { Game } = globalThis.Convois, { FORMAT, UNDO, upgrade, replay } = globalThis.ConvoisMigration;
let more = 0;
for (let s = 0; s < 120; s++) {
  const cfg = { names: ['a', 'b', 'c', 'd'].slice(0, 2 + s % 3), seed: s * 7919 + 1, start: null }, log = [];
  let g = new Game(cfg);
  for (let i = 0; g.request && i < 5 + s * 4; i++) {
    const a = globalThis.ConvoisBot.choose(g);
    g.answer(a); log.push(JSON.stringify(a));
    if (i % 17 === 5 && g.canUndo()) { g = g.undone(); log.push(UNDO); }
  }
  const old = { v: 2, cfg, bots: cfg.names.map(() => false), log }, now = upgrade(old);
  assert.equal(now.v, FORMAT); assert.equal(replay(now), replay(old)); assert(now.log.length >= old.log.length);
  assert.equal(upgrade(now), now); more += now.log.length - old.log.length;
}
assert(more > 100);
console.log('120 parties converties sans changement de plateau');
