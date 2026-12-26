/* Situations précises des règles, avec des dés imposés. */
require('./engine.js');
const { Game } = globalThis.Convois, assert = require('assert');
let done = 0;
/** Partie à 2, manche 2, plateaux connus, véhicules posés à la main. */
function sit({ pieces, dice, rolls = [], plates = ['1A', '4B', '2A'], tokens = {}, dmg = [], road = 2, last = false, n = 2, round = 2 }) {
  const g = new Game({ names: ['A', 'B', 'C', 'D'].slice(0, n), seed: 5, cards: true, quiet: true }), S = g.S;
  S.plates = plates.map((face, i) => ({ face, base: i * 10 }));
  S.danger.out = []; S.tokens = {};
  for (const k in tokens) S.tokens[k] = { type: tokens[k], up: false };
  S.pieces.forEach(p => { p.alive = false; });
  for (const [id, r, x, d = 0] of pieces) { const p = S.pieces[id]; p.alive = true; p.waiting = false; p.r = r; p.x = x; p.dmg = Array(d).fill().map(() => ({ type: 'bosse' })); }
  S.round = round; S.road = road; S.last = last; S.active = 0;
  S.players.forEach(p => { p.dice = dice.map(v => ({ v, used: null })); });
  g.roll = die => { assert(rolls.length, 'dé inattendu : ' + die); const [d, v] = rolls.shift(); assert.equal(die, d); return v; };
  const next = g.advance.bind(g);   // les dés sont imposés : chaque lancer demandé part tout seul
  g.shown = [];
  g.advance = a => { next(a); while (g.request && ['roll', 'reveal'].includes(g.request.type)) { if (g.request.type === 'reveal') { g.shown.push([g.request.what, g.request.player]); assert(g.refuse(g.request, {})); next({ reveal: true }); continue; } assert.equal(g.refuse(g.request, {}), 'Il faut lancer les dés'); next({ roll: true }); } };
  const dmgs = [...dmg], draw = g.draw.bind(g);
  g.draw = deck => deck === S.damage && dmgs.length ? dmgs.shift() : draw(deck);
  g.gen = (function* () { try { yield* g.takeTurn(S.players[0]); g.endTurn(S.players[0]); } catch (e) { if (!g.over) throw e; } })();
  g.advance();
  g.end0 = () => { assert.equal(g.request, null); assert.equal(rolls.length, 0, 'dés non lancés'); done++; };
  g.go = (...ds) => { for (const d of ds) g.answer({ option: d }); }; // 0 avant-gauche, 1 avant, 2 avant-droite
  return g;
}
const P = (g, i) => g.S.pieces[i], pos = (g, i) => [P(g, i).r, P(g, i).x, P(g, i).alive];
// 0 L, 1 M, 2 P du joueur A ; 3 L, 4 M, 5 P du joueur B. Plateau 4B en colonnes 10 à 19.
let g;
// §21 : l'exemple complet. Moyen en C4, lourd adverse en C10 de la Ligne droite.
g = sit({ pieces: [[1, 2, 13], [5, 2, 19]], dice: [4, 1, 2, 2], rolls: [['tir', 'MP']], dmg: [{ type: 'embardee', dir: 1 }] });
g.answer({ die: 0, piece: 1 }); assert.equal(g.request.type, 'order'); g.answer({ order: null });
g.go(1, 1, 1, 1); assert.deepEqual(g.request.n, 2); g.answer({ yes: true }); g.go(0, 1);
assert.deepEqual(pos(g, 1), [1, 18, true]); assert.deepEqual(g.request.targets, [5]); g.answer({ target: 5 });
assert.deepEqual(pos(g, 5), [3, 19, true]); assert.equal(P(g, 5).dmg.length, 1); g.end0();
// Turbo : total 3 + 2, dépensé entièrement ; bas-côté => pas de bonus
g = sit({ pieces: [[0, 1, 10], [3, 5, 2]], dice: [3, 2, 6, 6] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: 'turbo', die: 1 }); g.go(0, 0, 0, 0, 0); assert.deepEqual(pos(g, 0), [0, 15, true]); g.end0();
// Boue avec un seul point : on entre et on s'arrête, bonus perdu
g = sit({ pieces: [[0, 1, 21], [3, 5, 2]], dice: [1, 6, 6, 6], plates: ['1A', '4B', '2A'] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); assert.equal(g.terrain(1, 22), '~'); g.end0();
// Collision : le véhicule du dessous est poussé, le lourd peut relancer une fois
g = sit({ pieces: [[0, 2, 13], [5, 2, 14]], dice: [3, 6, 6, 6], rolls: [['collision', 'dessous'], ['direction', 0], ['collision', 'dessus'], ['direction', 3]] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1);
assert.equal(g.request.type, 'reroll'); assert.equal(g.request.player, 1); g.answer({ yes: true });
assert.deepEqual(pos(g, 0), [2, 13, true]); assert.deepEqual(pos(g, 5), [2, 14, true]); assert.equal(g.request.type, 'shoot'); g.answer({ target: null }); g.end0();
// Même taille : pas de relance ; réaction en chaîne vers l'infranchissable
g = sit({ pieces: [[0, 5, 16], [3, 5, 17], [4, 1, 5]], dice: [1, 6, 6, 6], rolls: [['collision', 'dessous'], ['direction', 0]] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); assert.equal(P(g, 3).alive, false); assert.equal(P(g, 0).alive, true); g.end0();
// Dérapage : traverse le premier, puis collision avec le second
g = sit({ pieces: [[0, 2, 12], [3, 2, 13], [4, 2, 15]], dice: [4, 3, 6, 6], rolls: [['collision', 'dessus'], ['direction', 3]] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: 'derapage', die: 1 }); g.go(1, 1, 1); g.answer({ yes: false }); assert.deepEqual(pos(g, 0), [2, 14, true]); g.answer({ target: null }); g.end0();
// Dérapage sans point pour repartir : collision normale
g = sit({ pieces: [[0, 2, 12], [3, 2, 13]], dice: [1, 3, 6, 6], rolls: [['collision', 'dessus'], ['direction', 3]] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: 'derapage', die: 1 }); g.go(1); assert.deepEqual(pos(g, 0), [2, 12, true]); g.answer({ target: null }); g.end0();
// Mine : dégât, points perdus, pas de bonus. Explosion : cases survolées sans effet
g = sit({ pieces: [[0, 2, 11], [3, 2, 14]], dice: [5, 6, 6, 6], tokens: { '2,12': 'mine' }, dmg: [{ type: 'explosion' }], rolls: [['direction', 0], ['cascade', 3]] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); assert.deepEqual(pos(g, 0), [2, 15, true]); assert.equal(g.S.tokens['2,12'], undefined); g.end0();
// Huile : glisse puis continue ; le jeton reste visible
g = sit({ pieces: [[0, 2, 11], [3, 5, 2]], dice: [2, 6, 6, 6], tokens: { '2,12': 'huile' }, rolls: [['direction', 5]] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); assert.deepEqual(pos(g, 0), [1, 12, true]); g.go(1); assert.equal(g.request.type, 'bonus'); g.answer({ yes: false }); assert.equal(g.S.tokens['2,12'].up, true); g.end0();
// Jeton épave : collision contre l'épave ; relance possible pour un moyen
g = sit({ pieces: [[1, 2, 11], [3, 5, 2]], dice: [4, 6, 6, 6], tokens: { '2,12': 'epave' }, rolls: [['collision', 'dessous'], ['direction', 0]] });
g.answer({ die: 0, piece: 1 }); g.answer({ order: null }); g.go(1); assert.equal(g.request.type, 'reroll'); g.answer({ yes: false }); assert.deepEqual(g.S.pieces[6].x, 13); g.answer({ target: null }); g.end0();
// Jeton boue : entrée volontaire, un point de plus perdu
g = sit({ pieces: [[0, 2, 11], [3, 5, 2]], dice: [3, 6, 6, 6], tokens: { '2,12': 'boue' } });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); assert.equal(g.S.mv.pts, 1); g.go(1); assert.deepEqual(pos(g, 0), [2, 13, true]); g.end0();
// Hors service puis nouveau dégât : éliminé sans piocher. Éclats touchent au loin
g = sit({ pieces: [[0, 2, 11], [3, 2, 13, 1], [5, 2, 18, 2], [4, 5, 2]], dice: [1, 6, 6, 6], dmg: [{ type: 'eclats' }], rolls: [['tir', 'LMP'], ['direction', 0]] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); g.answer({ yes: false }); g.answer({ target: 3 }); assert.equal(P(g, 3).dmg.length, 2); assert.equal(P(g, 5).alive, false); g.end0();
// Sonné : un dé de direction avant chaque pas
g = sit({ pieces: [[0, 2, 11], [5, 2, 13], [3, 5, 2]], dice: [1, 6, 6, 6], dmg: [{ type: 'sonne' }], rolls: [['tir', 'P'], ['cascade', 2], ['direction', 0], ['direction', 5]] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); g.answer({ yes: false }); g.answer({ target: 5 }); assert.deepEqual(pos(g, 5), [1, 14, true]); g.end0();
// Réparation d'un hors service, et frappe avec tir du drone
g = sit({ pieces: [[0, 2, 11], [1, 2, 3, 2], [3, 5, 2]], dice: [1, 6, 6, 6] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: 'reparation', die: 1, piece: 1, token: 0 }); assert(g.ok(P(g, 1))); g.go(1); g.answer({ yes: false }); g.end0();
g = sit({ pieces: [[0, 2, 11], [5, 3, 5], [3, 5, 2]], dice: [1, 6, 6, 6], rolls: [['tir', 'P']], dmg: [{ type: 'bosse' }] });
g.answer({ die: 0, piece: 0 }); assert(g.refuse(g.request, { order: 'frappe', die: 1, r: 3, x: 5 })); g.answer({ order: 'frappe', die: 1, r: 3, x: 4 }); g.answer({ target: 5 }); assert.equal(P(g, 5).dmg.length, 1); g.go(1); g.answer({ yes: false }); g.end0();
// Drone : son propre véhicule qui finit dessous est éliminé
g = sit({ pieces: [[0, 2, 11], [1, 2, 3], [3, 5, 2]], dice: [1, 6, 6, 6] });
g.S.players[0].drone = { r: 2, x: 12 }; g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); g.answer({ yes: false }); assert.equal(P(g, 0).alive, false); g.end0();
// Défilement : l'arrière disparaît, le véhicule arrive en colonne 1 avec ses points restants
g = sit({ pieces: [[0, 2, 29], [1, 2, 3], [3, 2, 15]], dice: [2, 6, 6, 6] });
g.S.tokens = {}; g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); assert.equal(g.S.base, 10); assert.equal(P(g, 0).x, 30); assert.equal(P(g, 1).alive, false); assert.equal(g.request.type, 'move'); done++;
// Arrivée, et victoire par la survie
g = sit({ pieces: [[0, 2, 29], [3, 2, 15]], dice: [2, 6, 6, 6], last: true });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); assert.equal(g.over.how, 'course'); assert.equal(g.over.winner, 0); g.end0();
g = sit({ pieces: [[0, 2, 11], [3, 2, 13, 1]], dice: [1, 6, 6, 6], rolls: [['tir', 'LMP']], dmg: [{ type: 'bosse' }] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); g.answer({ yes: false }); g.answer({ target: 3 }); assert.equal(g.over.how, 'survie'); g.end0();
// À 3 : première élimination => dernier plateau
g = sit({ n: 3, pieces: [[0, 2, 11], [3, 2, 13, 1], [6, 5, 2]], dice: [1, 6, 6, 6], rolls: [['tir', 'LMP']], dmg: [{ type: 'bosse' }] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); g.answer({ yes: false }); g.answer({ target: 3 }); assert.equal(g.S.last, true); assert.equal(g.over, null); g.end0();
// Roue libre : une case, sans ordre ni bonus, puis tir ; pas de tir en manche 1
g = sit({ pieces: [[0, 2, 11], [3, 2, 13]], dice: [1, 6, 6, 6] });
P(g, 0).played = true; g.gen = g.takeTurn(g.S.players[0]); g.advance(); assert(g.request.wheel); g.answer({ die: 1, piece: 0 }); assert.equal(g.request.type, 'move'); g.go(1); assert.equal(g.request.type, 'shoot'); done++;
g = sit({ round: 1, pieces: [[0, 2, 11], [3, 2, 13]], dice: [1, 6, 6, 5] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); g.answer({ yes: false }); g.end0();
// Poussé sur un danger après une collision : son propriétaire le retourne, et il agit
g = sit({ pieces: [[0, 2, 13], [3, 2, 14], [4, 5, 2]], dice: [3, 6, 6, 6], tokens: { '2,15': 'mine' }, dmg: [{ type: 'bosse' }], rolls: [['collision', 'dessous'], ['direction', 0]] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); assert.deepEqual(g.shown, [['danger', 1], ['degat', 1]]); assert.equal(P(g, 3).dmg.length, 1); assert.equal(g.S.tokens['2,15'], undefined); g.answer({ target: null }); g.end0();
g = sit({ pieces: [[0, 2, 13], [3, 2, 14], [4, 5, 2]], dice: [3, 6, 6, 6], tokens: { '2,15': 'boue' }, rolls: [['collision', 'dessous'], ['direction', 0]] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); assert.deepEqual(g.shown, [['danger', 1]]); assert.equal(g.terrain(2, 15), '~'); assert.deepEqual(pos(g, 3), [2, 15, true]); g.answer({ target: null }); g.end0();
console.log(done + ' situations conformes aux règles');
