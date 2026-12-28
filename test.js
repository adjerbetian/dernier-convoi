require('./engine.js'); require('./bot.js'); require('./reach.js');
const { Game, step, PLATES } = globalThis.Convois, assert = require('assert');
// plateaux bien formés
for (const k in PLATES) { assert.equal(PLATES[k].length, 7); PLATES[k].slice(1).forEach(l => assert.equal(l.length, 10, k)); }
// plateaux à embranchements : toujours une sortie, quelle que soit la ligne d'entrée
for (const k in PLATES) if (parseInt(k) > 9) {
  const at = (r, x) => (r < 0 || r > 5 ? '#' : x > 9 ? 'fin' : PLATES[k][r + 1][x]), out = (r, x) => x > 9 || [5, 0, 1].map(d => step(r, x, d)).some(c => at(...c) !== '#' && out(...c));
  for (let r = 0; r < 5; r++) assert(out(r, 0), k + ' sans issue depuis la ligne ' + r);
  for (let r = 0; r < 6; r++) for (let x = 0; x < 10; x++) if (at(r, x) !== '#') assert([5, 0, 1].some(d => at(...step(r, x, d)) !== '#'), k + ' : cul-de-sac');
  assert(PLATES[k].slice(1).join('').match(/[?!]/g).length <= 8, k + ' : trop de dangers pour la pioche');
}
// géométrie : aller-retour
for (let r = 0; r < 6; r++) for (let d = 0; d < 6; d++) assert.deepEqual(step(...step(r, 5, d), (d + 3) % 6), [r, 5]);
// exemple §21
assert.deepEqual(step(2, 7, 5), [1, 7]); // C8 -> B8
assert.deepEqual([5, 0, 1].map(d => step(1, 8, d)), [[0, 9], [1, 9], [2, 9]]); // B9 -> A10 B10 C10
assert.deepEqual(step(2, 9, 1), [3, 9]); // C10 -> D10

function check(g) {
  const S = g.S, seen = {};
  for (const p of S.pieces) if (p.alive && !p.waiting) {
    const k = p.r + ',' + p.x;
    const over = S.mv && [p.id, seen[k]?.id].includes(S.mv.id);
    if (seen[k] && !['reroll', 'roll', 'reveal', 'pick'].includes(g.request?.type)) assert(over && S.mv.pts > 0, 'deux pièces en ' + k);
    seen[k] = p;
    assert(p.x >= S.base && p.x < g.end() + (g.over ? 1 : 0), 'hors route'); assert(p.r >= 0 && p.r < 6);
    if (p.x < g.end()) assert(g.terrain(p.r, p.x) !== '#' || g.S.tokens[k]?.type === 'fosse');   // on peut rester au bord d'une fosse qu'on vient de révéler
    assert(p.dmg.length <= g.room(p));
  }
  // cartes au complet, sauf celles qu'un joueur a en main pendant un choix (Carrosserie molle)
  const hand = g.request?.type === 'pick' ? 2 : 0, all = S.pieces.flatMap(p => p.dmg.map(t => t.was || t)), whole = (n, all, held) => assert(n === all || (held && n === all - held), 'cartes perdues : ' + n + ' sur ' + all);
  whole(S.damage.pile.length + S.damage.out.length + all.filter(t => !/panne|simple/.test(t.type)).length, 30, hand);
  assert.equal(S.scars.pile.length + S.scars.out.length + all.filter(t => t.card).length, 21); assert(![...S.damage.pile, ...S.damage.out].some(t => t.card));
  assert.equal(S.danger.pile.length + S.danger.out.length + Object.values(S.tokens).filter(t => !t.extra).length, g.has('routes') ? 44 : 28);
  const held = S.pieces.flatMap(p => g.cards(p).map(c => c.id)); assert.equal(new Set(held).size, held.length); if (S.cards && S.round) assert.equal(held.length + S.cards.pile.length + S.cards.out.length, 27, 'améliorations perdues');
  assert(S.pieces.filter(p => p.fire).length <= 16 && g.acids() <= 12); assert(!S.pieces.some(p => !p.alive && (p.fire || p.acid || p.air)));
  assert.equal(S.deck.length, 2); assert(S.pieces.filter(p => p.alive && p.size === 'E').length <= 5);
}
/** Trajets d'un seul appui : une case verte ou blanche est atteinte exactement comme annoncé, sans surprise ni choc. */
const { reach } = globalThis.ConvoisReach, runs = { go: 0, plus: 0, risk: 0, bad: 0 };
function drive(g) {
  const v = g.view(), all = reach(v, g.request, (w, r, x) => (g.known(r, x) ? g.terrain(r, x) : '°'));
  if (g.request.type === 'move') g.request.options.forEach(o => { if (o.terrain !== '#') assert(all.some(c => c.r === o.r && c.x === o.x), 'case voisine oubliée'); });
  if (!all.length) return false;
  const c = pick(all), id = g.request.piece, p = g.S.pieces[id], sure = c.tone === 'go' || c.tone === 'plus'; runs[c.tone]++;
  for (const s of c.path) {
    const q = g.request;
    if (s === 'bonus') { if (!sure && (!q || q.type !== 'bonus' || q.piece !== id)) return true; assert.equal(q.type, 'bonus'); g.answer({ yes: true }); check(g); continue; }
    if (!sure && (!q || q.type !== 'move' || q.piece !== id)) return true;
    const i = q.options.findIndex(o => o.r === s.r && o.x === s.x);
    if (!sure && i < 0) return true;
    assert(i >= 0, 'étape hors de portée'); g.answer({ option: i }); check(g);
    if (sure && !g.over) { assert.deepEqual([p.alive, p.r, p.x], [true, s.r, s.x]); if (g.S.mv && g.S.mv.id === id && !g.S.mv.wheel) assert.equal(g.S.mv.pts, s.pts); }
  }
  return true;
}
let z = 7; const R = n => (z = (z * 1103515245 + 12345) & 0x7fffffff, (z >> 8) % n), pick = a => a[R(a.length)];
function any(g) {
  const q = g.request, S = g.S;
  if (q.type === 'roll') return { roll: true };
  if (q.type === 'reveal') return { reveal: true };
  if (q.type === 'pick' && q.also) { const o = pick([q, ...q.also]); return { pick: R(o.options.length), by: o.player }; }   // choix en même temps, dans n'importe quel ordre
  if (q.type === 'pick') return { pick: R(q.options.length) };
  if (q.type === 'assign') return { die: pick(q.dice), piece: pick(q.pieces) };
  if (q.type === 'order') {
    const o = pick([null, ...Object.keys(q.orders)]); if (!o) return { order: null };
    const { dice, gem } = q.orders[o], a = gem && (!dice.length || R(2)) ? { order: o, gem: true } : { order: o, die: pick(dice) };
    if (o === 'frappe') do { a.r = R(6); a.x = S.base + R(30); } while (!g.isFree(a.r, a.x));
    if (o === 'reparation') { a.piece = pick(q.orders[o].pieces); const p = S.pieces[a.piece]; a.token = pick([...p.dmg.keys(), ...['fire', 'acid'].filter(k => p[k])]); }
    return a;
  }
  if (q.type === 'move') { const ok = q.options.map((o, i) => i).filter(i => q.options[i].terrain !== '#'); if (q.stop && !R(3)) return { stop: true }; return { option: ok.length && R(9) ? pick(ok) : R(q.options.length) }; }
  if (q.type === 'shoot') return { target: pick([null, ...q.targets]) };
  return { yes: !R(2) };
}
/** Une partie sur trois avec chaque équipe spéciale ; à cinq et six, il en faut une ou deux. */
const teams = (n, s) => {
  const k = Array(n).fill('convoi'), a = s % n, b = (s + 1) % n;
  if (n > 5 || s % 5 === 4) { k[a] = 'meute'; k[b] = 'camion'; } else if (n > 4 || s % 5 > 1) k[a] = s % 5 % 2 ? 'camion' : 'meute';
  return k;
};
for (const [name, ai] of [['hasard', any], ['ordinateur', globalThis.ConvoisBot.choose]]) for (const n of [2, 3, 4, 5, 6]) {
  if (process.argv[3] && process.argv[3] !== name + n) continue; // node test.js 1000 hasard2
  const st = { course: 0, survie: 0 }; let rounds = 0, ans = 0, types = {};
  const N = +process.argv[2] || 2000;
  for (let s = 0; s < N; s++) {
    const g = new Game({ names: ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n), kinds: teams(n, s), seed: s * 7919 + n, quiet: true, mods: [[], ['chefs'], ['routes', 'cartes'], ['routes', 'brutale', 'chefs', 'cartes'], ['cartes'], ['chefs', 'cartes'], ['routes'], ['routes', 'chefs']][s % 8].concat(s % 3 === 2 ? ['brume'] : []) });
    let i = 0;
    while (g.request) { types[g.request.type] = (types[g.request.type] || 0) + 1; if (!(ai === any && /move|bonus/.test(g.request.type) && drive(g))) g.answer(ai(g)); check(g); if (++i > 5000) throw Error('sans fin ' + s); }
    st[g.over.how]++; rounds += g.S.round; ans += i;
    if (s % 100 === 0) { const h = new Game(g.cfg, g.answers); assert.deepEqual(h.over, g.over); assert.deepEqual(h.S, g.S); }
  }
  console.log(name, n, st, 'manches', (rounds / N).toFixed(1), 'décisions', (ans / N).toFixed(0), JSON.stringify(types));
}
if (runs.go) console.log('trajets d’un appui vérifiés', JSON.stringify(runs));
