/* node migration.test.js : des parties de l'ancien format, à tous les stades et avec des annulations, gardent exactement le même plateau. */
'use strict';
require('./engine.js'); require('./bot.js'); require('./migration.js');
const assert = require('assert'), { Game } = globalThis.Convois, { FORMAT, UNDO, upgrade, replay } = globalThis.ConvoisMigration;
let more = 0;
for (let s = 0; s < 120; s++) {
  const cfg = { names: ['a', 'b', 'c', 'd'].slice(0, 2 + s % 3), seed: s * 7919 + 1, start: null }, log = [];
  let g = new Game({ ...cfg, avant: 1e9 });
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
// Format 3 : les coups joués gardent l'ancienne règle du tremplin de travers et l'ancien dé de tir.
let flips = 0;
for (let s = 0; s < 80; s++) {
  const cfg = { names: ['a', 'b'], seed: s * 7919 + 3, start: null, cards: true, mods: ['routes', 'brutale'] }, log = [];
  const g = new Game({ ...cfg, avant: 1e9 });
  for (let i = 0; g.request && i < 60 + s * 4; i++) {
    const q = g.request, side = q.type === 'move' ? q.options.findIndex((o, k) => o.terrain === '>' && !g.S.pieces[q.piece].waiting && o.r !== g.S.pieces[q.piece].r) : -1;
    const a = side >= 0 ? { option: side } : globalThis.ConvoisBot.choose(g);
    g.answer(a); log.push(JSON.stringify(a));
  }
  flips += g.log.filter(l => l.text.includes('de travers')).length;
  const old = { v: 3, cfg, bots: [false, false], log }, now = upgrade(old);
  assert.equal(now.v, FORMAT); assert.equal(replay(now), JSON.stringify([g.S, g.request, g.over])); assert.equal(replay(now), replay(old));
}
assert(flips > 20);
// Format 4 : la Meute finit sa manche avec quatre dés, puis en lance six.
let six = 0;
for (let s = 0; s < 80; s++) {
  const cfg = { names: ['a', 'b'], seed: s * 7919 + 5, start: null, cards: true, mods: ['meute'], kinds: ['convoi', 'meute'] }, log = [];
  let g = new Game({ ...cfg, quatre: 1e9 });
  for (let i = 0; g.request && i < s * 3; i++) {
    const a = globalThis.ConvoisBot.choose(g);
    g.answer(a); log.push(JSON.stringify(a));
    if (i % 17 === 5 && g.canUndo()) { g = g.undone(); log.push(UNDO); }
  }
  const old = { v: 4, cfg, bots: [false, false], log }, now = upgrade(old);
  assert.equal(now.v, FORMAT); assert.equal(replay(now), JSON.stringify([g.S, g.request, g.over])); assert.equal(replay(now), replay(old));
  g = new Game(now.cfg, g.answers);
  const round = g.S.round;
  while (g.request && g.S.players[1].dice.length !== 6 && g.S.round < round + 2) g.answer(globalThis.ConvoisBot.choose(g));
  if (g.S.players[1].dice.length === 6) { assert(!round || g.S.round === round + 1); assert.equal(g.S.players[0].dice.length % 4, 0); six++; }
}
assert(six > 20);
// Format 5 : une Meute premier joueur garde les quatre dés de son tout premier lancer. Une partie neuve en a six d'emblée.
for (let s = 0; s < 40; s++) {
  const cfg = { names: ['a', 'b'], seed: s * 7919 + 7, start: null, cards: true, mods: ['meute'], kinds: s % 2 ? ['convoi', 'meute'] : ['meute', 'convoi'] }, log = [], g = new Game({ ...cfg, quatre: 0 }), neuf = new Game(cfg);
  for (let i = 0; g.request && i < 2 + s * 6; i++) { const a = globalThis.ConvoisBot.choose(g); g.answer(a); log.push(JSON.stringify(a)); }
  const old = { v: 5, cfg, bots: [false, false], log }, now = upgrade(old);
  assert.equal(now.v, FORMAT); assert.equal(replay(now), JSON.stringify([g.S, g.request, g.over])); assert.equal(replay(now), replay(old));
  while (neuf.S.round < 1) neuf.answer({ roll: true });
  assert.deepEqual(neuf.S.players.map(p => p.dice.length), s % 2 ? [4, 6] : [6, 4]);
}
// Format 6 : une partie Explorateurs garde ses plateaux à culs-de-sac ; une partie neuve n'en tire plus.
for (let s = 0; s < 20; s++) {
  const cfg = { names: ['a', 'b'], seed: s * 7919 + 9, start: null, cards: true, mods: s % 2 ? ['brume'] : ['brume', 'routes'] }, log = [], g = new Game({ ...cfg, impasses: true });
  for (let i = 0; g.request && i < 5 + s * 12; i++) { const a = globalThis.ConvoisBot.choose(g); g.answer(a); log.push(JSON.stringify(a)); }
  const old = { v: 6, cfg, bots: [false, false], log }, now = upgrade(old), faces = c => new Game(c).S.plates.map(p => parseInt(p.face));
  assert.equal(now.v, FORMAT); assert.equal(replay(now), JSON.stringify([g.S, g.request, g.over])); assert.equal(replay(now), replay(old));
  assert(faces(now.cfg).every(n => n < 10 || n > 19)); assert(faces(cfg).every(n => n < 15));
}
console.log('340 parties converties sans changement de plateau');
