/* Situations précises des règles, avec des dés imposés. */
require('./engine.js'); require('./reach.js');
const { Game } = globalThis.Convois, assert = require('assert');
let done = 0;
/** Partie à 2, manche 2, plateaux connus, véhicules posés à la main. */
function sit({ pieces, dice, rolls = [], plates = ['1A', '4B', '2A'], tokens = {}, dmg = [], road = 2, last = false, n = 2, round = 2, mods, fire = [], acid = [], chiefs = {}, cards = {}, scars = {}, kinds }) {
  const g = new Game({ names: ['A', 'B', 'C', 'D'].slice(0, n), seed: 5, quiet: true, mods, kinds }), S = g.S;
  S.plates = plates.map((face, i) => ({ face, base: i * 10 }));
  S.danger.out = []; S.tokens = {};
  for (const k in tokens) S.tokens[k] = { type: tokens[k], up: false };
  S.pieces.forEach(p => { p.alive = false; });
  for (const [id, r, x, d = 0] of pieces) { const p = S.pieces[id]; p.alive = true; p.waiting = false; p.r = r; p.x = x; p.dmg = Array(d).fill().map(() => ({ type: 'bosse' })); }
  for (const id of fire) P(g, id).fire = true;
  for (const id of acid) P(g, id).acid = true;
  for (const i in chiefs) S.players[i].chief = chiefs[i];
  for (const id in cards) g.equip(P(g, id), cards[id]);
  for (const id in scars) P(g, id).dmg.push({ type: 'sequelle', card: scars[id] });
  S.round = round; S.road = road; S.last = last; S.active = 0;
  S.players.forEach(p => { p.dice = dice.map(v => ({ v, used: null })); });
  g.roll = die => { assert(rolls.length, 'dé inattendu : ' + die); const [d, v] = rolls.shift(); assert.equal(die, d); return v; };
  const next = g.advance.bind(g);   // les dés sont imposés : chaque lancer demandé part tout seul
  g.shown = [];
  g.advance = a => { next(a); while (g.request && ['roll', 'reveal'].includes(g.request.type)) { if (g.request.type === 'reveal') { g.shown.push([g.request.what, g.request.player]); assert(g.refuse(g.request, {})); next({ reveal: true }); continue; } assert.equal(g.refuse(g.request, {}), 'Il faut lancer les dés'); next({ roll: true }); } };
  const dmgs = [...dmg], draw = g.draw.bind(g);
  g.draw = deck => (deck === S.damage || deck === S.scars) && dmgs.length ? dmgs.shift() : draw(deck);
  g.gen = (function* () { try { yield* g.takeTurn(S.players[0]); yield* g.endTurn(S.players[0]); } catch (e) { if (!g.over) throw e; } })();
  g.advance();
  g.end0 = () => { assert.equal(g.request, null, 'encore une demande'); assert.equal(rolls.length, 0, 'dés non lancés'); done++; };
  g.go = (...ds) => { for (const d of ds) g.answer({ option: d }); }; // 0 avant-gauche, 1 avant, 2 avant-droite
  return g;
}
const P = (g, i) => g.S.pieces[i], pos = (g, i) => [P(g, i).r, P(g, i).x, P(g, i).alive];
// 0 L, 1 M, 2 P du joueur A ; 3 L, 4 M, 5 P du joueur B. Plateau 4B en colonnes 10 à 19.
let g;
// §21 : l'exemple complet. Moyen en C4, lourd adverse en C10 de la Ligne droite.
g = sit({ pieces: [[1, 2, 13], [5, 2, 19]], dice: [4, 1, 2, 2], rolls: [['tir', 'P']], dmg: [{ type: 'embardee', dir: 1 }] });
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
// Hors service, il ignore tout nouveau dégât et n'est plus une cible. Éclats touchent au loin
const late = { pieces: [[0, 2, 11], [3, 2, 13, 1], [5, 2, 18, 2], [4, 5, 2]], dice: [1, 6, 6, 6], dmg: [{ type: 'eclats' }], rolls: [['tir', 'LMP'], ['direction', 0]] };
g = sit(late); g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); g.answer({ yes: false }); g.answer({ target: 3 }); assert.equal(P(g, 3).dmg.length, 2); assert(P(g, 5).alive); g.end0();
g = sit({ pieces: [[0, 2, 11], [3, 2, 13, 2], [4, 1, 12]], dice: [1, 6, 6, 6] }); g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); g.answer({ yes: false }); assert.deepEqual(g.request.targets, [4]); done++;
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

/* ---------- module A : Routes infernales ---------- */
const A = o => sit({ plates: ['1A', '7A', '4B'], mods: ['routes'], ...o }), far = [3, 5, 2];
const way = (g, r, x) => globalThis.ConvoisReach.reach(g.view(), g.request, (v, r, x) => g.terrain(r, x)).find(c => c.r === r && c.x === x);
const roll = (g, die = 0, piece = 0) => { g.answer({ die, piece }); if (g.request && g.request.type === 'order') g.answer({ order: null }); };
// Tremplin de face : on survole les rochers, et les points restants sont perdus à l'atterrissage
g = A({ pieces: [[0, 1, 11], far], dice: [3, 5, 5, 5], rolls: [['cascade', 4]] });
roll(g); g.go(1); assert.deepEqual(pos(g, 0), [1, 16, true]); g.end0();
// Saut trop court : on retombe sur un rocher
g = A({ pieces: [[0, 1, 11], [1, 5, 11], far], dice: [3, 5, 5, 5], rolls: [['cascade', 2]] });
roll(g); g.go(1); assert.equal(P(g, 0).alive, false); g.end0();
// Tremplin de travers : éliminé, et l'écran l'annonce
g = A({ pieces: [[0, 0, 12], [1, 5, 11], far], dice: [3, 5, 5, 5] });
roll(g); assert.equal(way(g, 1, 12).tone, 'bad'); g.go(1); assert.equal(P(g, 0).alive, false); g.end0();
// Trajet vers une case : on contourne la boue et les dangers cachés quand c'est possible
g = A({ pieces: [[0, 2, 11], far], plates: ['1A', '4B', '7A'], dice: [4, 5, 5, 5], tokens: { '2,12': 'mine', '1,12': 'boue' } });
g.S.tokens['1,12'].up = true; roll(g);
assert(!way(g, 2, 14).path.some(c => ['2,12', '1,12'].includes(c.r + ',' + c.x))); assert.equal(way(g, 2, 14).tone, 'go'); done++;
// Retomber sur un véhicule : il prend un dégât ; s'il quitte la case, pas de collision
g = A({ pieces: [[0, 1, 11], [3, 1, 16]], dice: [1, 5, 5, 5], rolls: [['cascade', 4]], dmg: [{ type: 'embardee', dir: 1 }] });
roll(g); g.go(1); assert.deepEqual(pos(g, 0), [1, 16, true]); assert.deepEqual(pos(g, 3), [2, 17, true]);
assert.deepEqual(g.request.targets, [3]); g.answer({ target: null }); g.end0();
// S'il y reste, la collision a lieu
g = A({ pieces: [[0, 1, 11], [3, 1, 16]], dice: [1, 5, 5, 5], rolls: [['cascade', 4], ['collision', 'dessus'], ['direction', 0]], dmg: [{ type: 'bosse' }] });
roll(g); g.go(1); assert.deepEqual(pos(g, 0), [1, 17, true]); assert.equal(P(g, 3).dmg.length, 1); g.end0();
// Pousser vers l'avant sur un tremplin fait sauter
g = A({ pieces: [[0, 1, 10], [3, 1, 11]], dice: [1, 5, 5, 5], rolls: [['collision', 'dessous'], ['direction', 0], ['cascade', 4]] });
roll(g); g.go(1); assert.deepEqual(pos(g, 3), [1, 16, true]); assert.deepEqual(pos(g, 0), [1, 11, true]); g.end0();
// Un saut au-delà du plateau de tête fait défiler la route, atterrissage sur la case exacte
g = A({ plates: ['1A', '4B', '9B'], pieces: [[0, 1, 26], [3, 1, 15]], dice: [1, 5, 5, 5], rolls: [['cascade', 4]] });
g.S.deck = ['4B', '2A']; roll(g); g.go(1); assert.deepEqual(pos(g, 0), [1, 31, true]); assert.equal(g.S.base, 10); g.end0();
// Brasier : prend feu, perd le bonus
g = A({ plates: ['1A', '7B', '4B'], pieces: [[0, 1, 11], far], dice: [1, 5, 5, 5] });
roll(g); g.go(1); assert.equal(P(g, 0).fire, true); g.end0();
// Dé de brasier : Panique donne un point, et la corrosion en retire un ensuite
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 10], far], dice: [2, 5, 5, 5], rolls: [['brasier', 'panique']], fire: [0], acid: [0] });
roll(g); assert.equal(g.S.mv.pts, 2); g.go(1, 1); g.answer({ yes: false }); assert.equal(P(g, 0).fire, true); g.end0();
// Fournaise : deux points ; corrosion seule : jamais moins d'un point
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 10], far], dice: [1, 5, 5, 5], rolls: [['brasier', 'fournaise']], fire: [0] });
roll(g); assert.equal(g.S.mv.pts, 3); g.go(1, 1, 1); g.answer({ yes: false }); g.end0();
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 10], far], dice: [1, 5, 5, 5], acid: [0] });
roll(g); assert.equal(g.S.mv.pts, 1); g.go(1); g.answer({ yes: false }); g.end0();
// La boue ordinaire éteint le feu
g = A({ plates: ['1A', '7A', '4B'], pieces: [[0, 4, 13], far], dice: [3, 5, 5, 5], rolls: [['brasier', 'panique']], fire: [0] });
roll(g); g.go(1, 1); assert.equal(P(g, 0).fire, false); g.go(1); g.end0();
// Collision : le feu se transmet avant les dés
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 10], [3, 1, 11]], dice: [1, 5, 5, 5], rolls: [['collision', 'dessous'], ['direction', 0]], fire: [3] });
roll(g); g.go(1); assert.equal(P(g, 0).fire, true); g.answer({ target: null }); g.end0();
// Réparation : retire le feu à la place d'un dégât
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 10], far], dice: [1, 6, 5, 5], fire: [0] });
g.answer({ die: 0, piece: 0 }); assert.deepEqual(g.request.orders.reparation.pieces, [0]); g.answer({ order: 'reparation', die: 1, piece: 0, token: 'fire' }); assert.equal(P(g, 0).fire, false); g.go(1); g.answer({ yes: false }); g.end0();
// Boue toxique : une case de coût 1 qui arrête net, sans corrosion ni bonus
const L = (row, o) => { const g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 2, 11], far], dice: [4, 5, 5, 5], ...o }), t = g.terrain.bind(g); g.terrain = (r, x) => (r === 2 && x > 11 && x < 12 + row.length && !g.S.tokens[r + ',' + x]?.up && !g.S.rubble[r + ',' + x] ? row[x - 12] : t(r, x)); return g; };
g = L('=x=='); roll(g); assert.deepEqual([way(g, 2, 13).tone, way(g, 2, 13).end], ['go', true]); assert(!way(g, 2, 14).path.some(c => c.r === 2 && c.x === 13)); g.go(1, 1); assert.deepEqual(pos(g, 0), [2, 13, true]); assert(!P(g, 0).acid); g.end0();
// Sol vitrifié : une case de plus dans la même direction, gratuite, en chaîne, et mortelle contre un rocher
g = L('=v=='); roll(g); g.go(1); assert.deepEqual([way(g, 2, 13).tone, way(g, 2, 13).end], ['risk', true]); g.go(1); assert.deepEqual(pos(g, 0), [2, 14, true]); assert.equal(g.S.mv.pts, 2); g.go(1, 1); g.end0();
g = L('vv==', { dice: [1, 5, 5, 5] }); roll(g); g.go(1); assert.deepEqual(pos(g, 0), [2, 14, true]); g.end0();
g = L('v#==', { dice: [1, 5, 5, 5], road: 0 }); roll(g); assert.equal(way(g, 2, 12).tone, 'bad'); g.go(1); assert.equal(P(g, 0).alive, false); g.end0();
g = L('v===', { pieces: [[0, 2, 11], [3, 2, 13], far.map((n, i) => (i ? n : 4))], dice: [1, 5, 5, 5], rolls: [['collision', 'dessous'], ['direction', 0]] }); roll(g); g.go(1); assert.deepEqual([pos(g, 0), pos(g, 3)], [[2, 13, true], [2, 14, true]]); g.answer({ target: null }); g.end0();
// Poussé sur du sol vitrifié : la glissade suit la poussée
g = L('=v==', { pieces: [[0, 2, 11], [3, 2, 12]], dice: [1, 5, 5, 5], rolls: [['collision', 'dessous'], ['direction', 0]] }); roll(g); g.go(1); assert.deepEqual(pos(g, 3), [2, 14, true]); g.end0();
// Plaine de sel : le bonus de route est acquis pour ce tour, même après un passage hors route et même si on la quitte
g = L('.s.='); roll(g); assert(way(g, 2, 16).path.includes('bonus')); g.go(1, 1, 1, 1); assert.equal(g.request.type, 'bonus'); g.answer({ yes: false }); g.end0();
g = L('.===', { dice: [2, 5, 5, 5] }); roll(g); g.go(1, 1); g.end0();
// Danger « Sol vitrifié » : la case le devient, et on glisse aussitôt
g = L('====', { tokens: { '2,12': 'verre' } }); roll(g); g.go(1); assert.equal(g.terrain(2, 12), 'v'); assert.deepEqual(pos(g, 0), [2, 13, true]); assert.equal(g.S.mv.pts, 3); g.go(1, 1, 1); g.end0();
// Fosse : le dé de tir décide ; elle reste infranchissable
g = L('====', { tokens: { '2,12': 'fosse' }, rolls: [['tir', 'P']] }); roll(g); g.go(1); assert(P(g, 0).alive); assert.equal(g.terrain(2, 12), '#'); assert.equal(g.S.mv.pts, 3); g.go(1, 1, 1); g.end0();
g = L('====', { tokens: { '2,12': 'fosse' }, rolls: [['tir', 'LM']] }); roll(g); g.go(1); assert(!P(g, 0).alive); g.end0();
// Huile : une glissade au hasard, puis la case devient de la route, et la carte retourne dans la pioche comme huile
g = L('.===', { tokens: { '2,12': 'huile' }, rolls: [['direction', 0]] }); roll(g); g.go(1); assert.equal(g.terrain(2, 12), '='); assert.deepEqual(pos(g, 0), [2, 13, true]); g.scrap('2,12'); assert.deepEqual(g.S.danger.out, [{ type: 'huile' }]); g.go(1, 1, 1); g.answer({ yes: false }); g.end0();
// Citerne : le véhicule et ses voisins, dans l'ordre, épaves comprises
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 14], [3, 1, 16], [4, 0, 15]], dice: [3, 5, 5, 5], tokens: { '1,15': 'citerne' }, dmg: [{ type: 'bosse' }, { type: 'incendie' }, { type: 'bosse' }] });
roll(g); g.go(1); assert.deepEqual([0, 3, 4].map(i => P(g, i).dmg.map(t => t.type).join()), ['bosse', 'incendie', 'bosse']); g.answer({ target: null }); g.end0();
// Caisse de pièces : au choix, puis le trajet continue
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 14, 1], far], dice: [1, 5, 5, 5], tokens: { '1,15': 'caisse' } });
roll(g); g.go(1); assert.equal(P(g, 0).dmg.length, 0); g.answer({ yes: false }); g.end0();
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 14, 1], far], dice: [3, 5, 5, 5], tokens: { '1,15': 'caisse' }, acid: [0] });
roll(g); g.go(1); assert.equal(g.request.type, 'pick'); g.answer({ pick: 1 }); assert.equal(P(g, 0).acid, false); assert.equal(P(g, 0).dmg.length, 1); g.go(1); g.answer({ yes: false }); g.end0();
const pickOn = (g, text) => { assert.equal(g.request.type, 'pick', 'choix attendu'); const i = g.request.options.findIndex(o => o.text.includes(text)); assert(i >= 0, text + ' absent de ' + g.request.options.map(o => o.text)); g.answer({ pick: i }); };
/* ---------- les 27 améliorations ---------- */
const C = (n, o, who = 0) => sit({ mods: ['cartes'], cards: { [who]: n }, dice: [1, 5, 5, 5], pieces: [[0, 2, 11], far], ...o }), start = g => { g.answer({ die: 0, piece: 0 }); if (g.request && g.request.type === 'order') g.answer({ order: null }); };
const skip = g => { if (g.request && g.request.type === 'bonus') g.answer({ yes: false }); }, hit = [['tir', 'LMP']], plain = [{ type: 'bosse' }];
// 1 Béquet : le dé de route vaut 2, qu'il soit plus petit ou plus grand
for (const road of [1, 3]) { g = C(1, { road }); start(g); g.go(1); assert.equal(g.request.n, 2); g.answer({ yes: true }); g.go(1, 1); assert.deepEqual(pos(g, 0), [2, 14, true]); g.end0(); }
// 2 Semelles : on passe sur un danger caché, qui reste caché ; pas sur la case d'arrivée ; pas avec un dé de 4
g = C(2, { road: 0, dice: [2, 5, 5, 5], tokens: { '2,12': 'mine', '2,13': 'boue' } }); start(g); assert.equal(way(g, 2, 13).tone, 'risk'); g.go(1); assert.equal(g.S.tokens['2,12'].up, false); g.go(1); assert.equal(g.S.tokens['2,13'].up, true); assert.deepEqual(g.shown, [['danger', 0]]); g.end0();
g = C(2, { tokens: { '2,12': 'route' } }); start(g); g.go(1); assert.equal(g.S.tokens['2,12'].up, false); g.answer({ yes: false }); assert.equal(g.S.tokens['2,12'].up, true); g.end0();
g = C(2, { dice: [4, 5, 5, 5], tokens: { '2,12': 'route' } }); start(g); g.go(1); assert.equal(g.S.tokens['2,12'].up, true); done++;
// 3 Compresseur
g = C(3); start(g); assert.equal(g.S.mv.pts, 2); done++;
// 4 Frein moteur : on s'arrête quand on veut
g = C(4, { dice: [3, 5, 5, 5] }); start(g); assert(way(g, 2, 12).end); g.go(1); assert(g.request.stop); g.answer({ stop: true }); assert.deepEqual(pos(g, 0), [2, 12, true]); g.answer({ yes: false }); g.end0();
g = C(3); start(g); assert(g.refuse(g.request, { stop: true })); done++;
// 5 Glisse contrôlée : deux points de plus avec Dérapage, rien sans lui
g = C(5, { dice: [1, 3, 5, 5] }); g.answer({ die: 0, piece: 0 }); g.answer({ order: 'derapage', die: 1 }); assert.equal(g.S.mv.pts, 3); done++;
g = C(5); start(g); assert.equal(g.S.mv.pts, 1); done++;
// 6 Pneus cloutés : la boue compte comme de la route
g = C(6, { dice: [2, 5, 5, 5], pieces: [[0, 2, 23], far] }); start(g); assert.equal(g.terrain(2, 24), '~'); assert.equal(way(g, 2, 25).tone, 'go'); g.go(1); assert.equal(g.S.mv.pts, 1); assert(g.S.mv.road); done++;
// 7 Suspension haute : partie de la route, elle garde le bonus ; partie du bas-côté, non
g = C(7, { pieces: [[0, 1, 11], far] }); start(g); assert.equal(way(g, 0, 13).tone, 'plus'); g.go(0); assert.equal(g.terrain(0, 12), '.'); assert.equal(g.request.type, 'bonus'); done++;
g = C(7, { pieces: [[0, 0, 11], far] }); start(g); g.go(1); assert.equal(g.request, null); done++;
// 8 Canon long : jusqu'à deux cases vers l'avant. 12 Mortier : trois cases tout droit. 9 Tourelle : les six voisines
g = C(8, { pieces: [[0, 2, 11], [3, 2, 14], [4, 0, 13], [5, 2, 15]] }); start(g); g.go(1); skip(g); assert.deepEqual([...g.request.targets].sort(), [3, 4]); done++;
g = C(12, { pieces: [[0, 2, 11], [3, 2, 14], [4, 0, 13], [5, 2, 15]] }); start(g); g.go(1); skip(g); assert.deepEqual([...g.request.targets].sort(), [3, 5]); done++;
g = C(9, { pieces: [[0, 2, 11], [3, 5, 11], [4, 1, 11]] }); start(g); g.go(1); skip(g); assert.deepEqual(g.request.targets, [4]); done++;
// 10 Harpon : après le dégât, on peut échanger les places
g = C(10, { pieces: [[0, 2, 11], [3, 2, 13]], rolls: [...hit], dmg: [...plain] }); start(g); g.go(1); skip(g); g.answer({ target: 3 }); assert.equal(P(g, 3).dmg.length, 1); pickOn(g, 'Échanger'); assert.deepEqual([pos(g, 0), pos(g, 3)], [[2, 13, true], [2, 12, true]]); g.end0();
// 11 Viseur : une relance par tir
g = C(11, { pieces: [[0, 2, 11], [3, 2, 13]], rolls: [['tir', 'P'], ['tir', 'M']] }); start(g); g.go(1); skip(g); g.answer({ target: 3 }); pickOn(g, 'Relancer'); assert.equal(P(g, 3).dmg.length, 0); g.end0();
// 13 et 14 : une flaque ou une mine visible à côté, trois fois ; elle ne vient pas de la pioche
g = C(13); start(g); g.go(1); skip(g); pickOn(g, 'C2'); assert.deepEqual(g.S.tokens['2,11'], { type: 'huile', up: true, extra: true }); assert.equal(P(g, 0).card.left, 2); g.end0();
g = C(14, { dice: [2, 5, 5, 5], tokens: { '2,12': 'mine' }, dmg: [...plain] }); Object.assign(g.S.tokens['2,12'], { up: true, extra: true }); P(g, 0).card.left = 1; start(g); assert.equal(way(g, 2, 12).tone, 'risk'); const out = g.S.danger.out.length; g.go(1); assert.equal(P(g, 0).dmg.length, 1); assert.equal(g.S.danger.out.length, out); pickOn(g, 'C2'); assert.equal(g.S.tokens['2,11'].type, 'mine'); assert(P(g, 0).card.used); g.end0();
// 15 Arceau : envoyé sur un véhicule, on choisit une case libre voisine
g = C(15, { pieces: [[0, 2, 11], [3, 2, 12], [4, 2, 13]], rolls: [['collision', 'dessus'], ['direction', 0]] }); start(g); g.go(1); pickOn(g, 'B2'); assert.deepEqual([pos(g, 0), pos(g, 4)], [[1, 11, true], [2, 13, true]]); done++;
// 16 Lame de déblai : on écarte un hors service et on continue
g = C(16, { dice: [2, 5, 5, 5], pieces: [[0, 2, 11], [3, 2, 12, 2], [4, 5, 2]] }); start(g); g.go(1); pickOn(g, 'B2'); assert.deepEqual(pos(g, 3), [1, 11, true]); g.go(1); skip(g); assert.deepEqual(pos(g, 0), [2, 13, true]); g.end0();
// 17 Pare-chocs clouté : une case de plus pour l'autre
g = C(17, { pieces: [[0, 2, 11], [3, 2, 12]], rolls: [['collision', 'dessous'], ['direction', 0]] }); start(g); g.go(1); assert.deepEqual(pos(g, 3), [2, 14, true]); g.end0();
// 18 Lest : l'adversaire plus gros ne peut pas relancer
g = C(18, { pieces: [[0, 2, 11], [5, 2, 12]], rolls: [['collision', 'dessous'], ['direction', 0]] }); start(g); g.go(1); assert.equal(g.request.type, 'shoot'); done++;
// 19 Stabilisateurs : une relance de la direction, en collision comme sur l'huile
g = C(19, { pieces: [[0, 2, 11], [3, 2, 12]], rolls: [['collision', 'dessus'], ['direction', 5], ['direction', 3]] }); start(g); g.go(1); assert.deepEqual([g.request.type, g.request.why], ['reroll', 'Stabilisateurs']); g.answer({ yes: true }); assert.deepEqual(pos(g, 0), [2, 11, true]); g.answer({ target: null }); g.end0();
g = C(19, { tokens: { '2,12': 'huile' }, rolls: [['direction', 5]] }); start(g); g.go(1); assert.equal(g.request.type, 'reroll'); g.answer({ yes: false }); assert.deepEqual(pos(g, 0), [1, 12, true]); done++;
// 20 Plaques soudées : S 1 sur 6, M 2, L 3
for (const [id, n] of [[3, 1], [4, 2], [5, 3]]) { g = C(20, { pieces: [[0, 2, 11], [id, 2, 13]], rolls: [...hit] }, id); start(g); g.go(1); skip(g); assert.deepEqual(g.request.odds, [n]); g.answer({ target: id }); assert.equal(P(g, id).dmg.length, 0); g.end0(); }
// 21 Bâche : pas de tir s'il y a une autre cible adverse
g = C(21, { pieces: [[0, 2, 11], [3, 2, 13], [4, 1, 12]] }, 3); start(g); g.go(1); skip(g); assert.deepEqual(g.request.targets, [4]); done++;
g = C(21, { pieces: [[0, 2, 11], [3, 2, 13], [1, 1, 12]] }, 3); start(g); g.go(1); skip(g); assert.deepEqual([...g.request.targets].sort(), [1, 3]); done++;
// 22 Longerons doublés : hors service au troisième dégât
g = C(22, { pieces: [[0, 2, 11, 2], far], tokens: { '2,12': 'mine' }, dmg: [...plain] }); assert(g.ok(P(g, 0))); start(g); g.go(1); assert.deepEqual([P(g, 0).dmg.length, g.ok(P(g, 0))], [3, false]); g.end0();
// 23 Fumigènes : pas de tir depuis la case juste derrière, mais de biais oui
g = C(23, { pieces: [[0, 2, 11], [3, 2, 13]] }, 3); start(g); g.go(1); skip(g); assert.equal(g.request, null); done++;
g = C(23, { pieces: [[0, 2, 11], [3, 1, 12]] }, 3); start(g); g.go(1); skip(g); assert.deepEqual(g.request.targets, [3]); done++;
// 24 Autodestruction : les voisins et les drones partent avec
g = C(24, { pieces: [[0, 2, 11], [3, 2, 13, 1], [4, 2, 14], [1, 5, 2]], rolls: [...hit], dmg: [...plain] }, 3); g.S.players[0].drone = { r: 1, x: 13 }; start(g); g.go(1); skip(g); g.answer({ target: 3 }); assert.equal(g.request.player, 1); pickOn(g, 'Tout faire sauter'); assert.deepEqual([0, 3, 4, 1].map(i => P(g, i).alive), [false, false, false, true]); assert.equal(g.S.players[0].drone, null); done++;
// 25 Boîte noire : les dégâts comptent, sans effet
g = C(25, { dice: [3, 5, 5, 5], tokens: { '2,12': 'mine' }, dmg: [{ type: 'explosion' }] }); start(g); g.go(1); assert.deepEqual([pos(g, 0), P(g, 0).dmg[0].type], [[2, 12, true], 'muet']); g.end0();
// 26 Radar : on s'écarte du drone
g = C(26); g.S.players[1].drone = { r: 2, x: 12 }; start(g); g.go(1); skip(g); pickOn(g, 'B2'); assert.deepEqual(pos(g, 0), [1, 11, true]); g.end0();
// 27 Carrosserie molle : on garde un dégât sur deux
g = C(27, { dice: [3, 5, 5, 5], tokens: { '2,12': 'mine' }, dmg: [{ type: 'explosion' }, { type: 'bosse' }] }); start(g); g.go(1); pickOn(g, 'Bosse'); assert.deepEqual(P(g, 0).dmg.map(t => t.type), ['bosse']); assert.equal(g.S.damage.out.length, 1); g.end0();
// La carte d'un véhicule hors service ne sert plus
g = C(20, { pieces: [[0, 2, 11, 2], far] }); assert(!g.card(P(g, 0), 20)); done++;

/* ---------- les 21 séquelles ---------- */
const Q = (k, o, who = 0) => sit({ scars: { [who]: k }, dice: [2, 5, 5, 5], pieces: [[0, 2, 11], [1, 5, 11], far], ...o });
// Le jeton Séquelle fait retourner une seconde carte, et la réparation la rend
g = sit({ dice: [2, 6, 5, 5], pieces: [[0, 2, 11], far], tokens: { '2,12': 'mine' }, dmg: [{ type: 'sequelle' }, { type: 'gomme' }] }); start(g); g.go(1); assert.deepEqual(g.shown, [['danger', 0], ['degat', 0], ['sequelle', 0]]); assert.deepEqual(P(g, 0).dmg, [{ type: 'sequelle', card: 'gomme' }]); g.mend(P(g, 0), 0, 'Essai'); assert.deepEqual([g.S.scars.out.at(-1), g.S.damage.out.at(-1)], [{ type: 'gomme' }, { type: 'sequelle' }]); g.end0();
g = Q('coussin', { tokens: { '2,12': 'route' } }); start(g); assert.equal(way(g, 2, 12).tone, 'bad'); g.go(1); assert.equal(P(g, 0).alive, false); assert.equal(g.S.tokens['2,12'].up, false); g.end0();
g = Q('batterie', { pieces: [[0, 2, 29], [1, 2, 28], far] }, 1); start(g); g.go(1); assert.equal(P(g, 1).alive, false); done++;
g = Q('folle', { rolls: [['direction', 5]] }); start(g); assert.deepEqual(pos(g, 0), [1, 11, true]); g.go(1, 1); skip(g); g.end0();
g = Q('chassis', { dice: [1, 5, 5, 5], pieces: [[0, 2, 11], [5, 2, 12]], rolls: [['direction', 0]] }, 5); start(g); g.go(1); assert.deepEqual(pos(g, 5), [2, 13, true]); g.answer({ target: null }); g.end0();
g = Q('force', {}, 1); assert.deepEqual(g.request.pieces, [1]); done++;
g = Q('turbo', { dice: [1, 5, 5, 5], pieces: [[0, 2, 11], [1, 5, 11], [3, 2, 17]] }); start(g); assert.equal(g.S.mv.pts, 6); assert.equal(way(g, 2, 17).tone, 'bad'); g.go(1, 1, 1, 1, 1, 1); assert.deepEqual([P(g, 0).alive, pos(g, 3)], [false, [2, 17, true]]); g.end0();
g = Q('vide', { dice: [1, 6, 5, 5] }); g.answer({ die: 0, piece: 0 }); assert(!g.request.orders.reparation); done++;
g = Q('vide', { dice: [1, 6, 5, 5], pieces: [[0, 2, 11], [1, 2, 12], far] }); g.answer({ die: 0, piece: 0 }); assert.deepEqual(g.request.orders.reparation.pieces, [0]); done++;
g = Q('boite', { dice: [6, 2, 5, 5] }); g.answer({ die: 0, piece: 0 }); g.answer({ order: 'turbo', die: 1 }); assert.equal(g.S.mv.pts, 3); g.go(1, 1, 1); g.end0();
g = Q('vitre', { tokens: { '2,12': 'mine' }, dmg: [{ type: 'explosion' }] }); start(g); g.go(1); assert.equal(P(g, 0).alive, false); g.end0();
g = Q('gomme', { dice: [1, 5, 5, 5], pieces: [[0, 2, 11], [3, 2, 12]], rolls: [['collision', 'dessous'], ['direction', 0]] }, 3); start(g); g.go(1); assert.deepEqual(pos(g, 3), [2, 14, true]); g.end0();
g = Q('radar', { dice: [1, 5, 5, 5], pieces: [[0, 2, 11], [3, 2, 13]], rolls: [['tir', 'P'], ['tir', 'LMP']], dmg: [{ type: 'bosse' }] }, 3); start(g); g.go(1); skip(g); g.answer({ target: 3 }); pickOn(g, 'Relancer'); assert.equal(P(g, 3).dmg.length, 2); done++;
// Démarrage forcé ne vaut que pour le premier tour du joueur dans la manche, et seulement si ce véhicule peut rouler
g = Q('force', {}, 1); P(g, 0).played = true; g.gen = g.takeTurn(g.S.players[0]); g.advance(); assert.deepEqual(g.request.pieces, [1]); done++;
g = Q('force', { pieces: [[0, 2, 11], [1, 5, 11, 1], far] }, 1); assert.deepEqual(g.request.pieces, [0]); done++;

// Chefs et améliorations se choisissent au départ, en secret, et chacun reçoit trois cartes différentes
{
  const h = new Game({ names: ['A', 'B', 'C', 'D'], seed: 11, quiet: true, mods: ['chefs', 'cartes'] }); let n = 0;
  for (; h.request.type === 'pick' && h.request.secret; n++) { assert(!h.view().players.some(p => p.chief) || n >= 4); assert(!h.view().pieces.some(p => p.card)); h.answer({ pick: h.request.options.length - 1 }); }
  assert.equal(n, 4 + 12 + 8); assert.equal(new Set(h.S.players.map(p => p.chief)).size, 4); assert.equal(new Set(h.S.pieces.map(p => p.card.id)).size, 12); done++;
}

const away = [5, 5, 2], rigs = [[0, 2, 13], [1, 2, 12], [2, 2, 11]];
/* ---------- Explorateurs : la carte se découvre ---------- */
const X = o => { const g = sit({ mods: ['brume'], dice: [3, 5, 5, 5], plates: ['1A', '10A', '11A'], road: 0, ...o }); g.S.seen = {}; g.look(); return g; };
// On découvre à deux cases, en roulant, et ce qui est inconnu ne fuit pas dans la vue
g = X({ pieces: [[0, 2, 11], [5, 4, 3]], tokens: { '2,14': 'mine', '1,13': 'huile' } });
assert(g.known(2, 13) && !g.known(2, 14) && !g.known(0, 5)); assert.deepEqual(g.view().tokens, {}); start(g);
{ const hid = (w, r, x) => (g.known(r, x) ? g.terrain(r, x) : '°'); assert(globalThis.ConvoisReach.reach(g.view(), g.request, hid).every(c => g.known(c.r, c.x))); }
g.go(0); assert(g.known(1, 13)); assert.deepEqual(Object.keys(g.view().tokens), ['1,13']); assert(!g.isFree(1, 19)); done++;

/* ---------- choix en même temps ---------- */
// Améliorations : chacun répond quand il veut, les cartes ne passent que quand tous ont choisi, et l'ordre des réponses ne change rien
{
  const cfg = { names: ['A', 'B', 'C'], seed: 9, quiet: true, mods: ['cartes'] }, h = new Game(cfg), k = new Game(cfg), hand = (g, id) => [g.request, ...g.request.also].find(q => q.player === id);
  const passed = hand(h, 0).options.slice(1).map(o => o.token);
  h.answer({ pick: 0, by: 2 }); assert(!hand(h, 2)); assert.equal(h.refuse(h.request, { pick: 0, by: 2 }), 'Choix impossible'); assert(h.canUndo()); assert.equal(h.last(), 2);
  h.answer({ pick: 0, by: 0 }); assert.equal(h.request.player, 1); h.answer({ pick: 0, by: 1 }); assert(!h.canUndo());
  assert.deepEqual(hand(h, 1).options.map(o => o.token), passed);
  for (let i = 0; i < 3; i++) k.answer({ pick: 0 });
  assert.deepEqual(h.request, k.request); done++;
}

/* ---------- chefs, jetons Ordre ---------- */
const N = (chief, o) => sit({ mods: ['chefs', 'cartes', 'routes'], plates: ['1A', '4B', '2A'], chiefs: { 0: chief }, dice: [1, 5, 5, 5], pieces: [[0, 2, 11], far], ...o });
const gems = (g, n) => { g.S.players[0].gems = g.S.players[0].due = n; return g; }, coin = (g, name) => g.answer({ order: name, gem: true });
const first = (g, n = 0) => g.answer({ die: n, piece: 0 }), none = g => { if (g.request && g.request.type === 'order') g.answer({ order: null }); };
// Un jeton par tour, en plus d'un dé, sur un ordre encore libre, et il vaut la plus basse valeur
g = N('nina'); gems(g, 2); first(g); assert.equal(g.request.type, 'order'); assert.deepEqual(g.request.orders.turbo, { dice: [], gem: true }); assert.equal(g.refuse(g.request, { order: 'turbo', die: 1 }), 'Ordre impossible');
coin(g, 'turbo'); assert.equal(g.S.players[0].gems, 1); assert.equal(g.request.type, 'order'); assert(!g.request.orders.turbo && !g.request.orders.frappe?.gem); g.answer({ order: null }); assert.equal(g.S.mv.pts, 2); g.go(1, 1); g.answer({ yes: false }); g.end0();
g = N('nina', { dice: [1, 3, 5, 5] }); gems(g, 1); first(g); g.answer({ order: 'turbo', die: 1 }); assert.deepEqual(Object.values(g.request.orders).map(o => o.dice.length), Object.values(g.request.orders).map(() => 0)); coin(g, 'derapage'); assert.equal(g.S.mv.pts, 4); assert(g.S.mv.skid); done++;
// Un ordre « étoile » ne se donne qu'avec un jeton ; pas de jeton en roue libre
g = N('eclair', { dice: [1, 6, 6, 6], pieces: [[0, 2, 11, 1], far] }); gems(g, 0); first(g); assert(!g.request.orders?.reparation); done++;
g = N('eclair', { dice: [1, 6, 6, 6], pieces: [[0, 2, 11, 1], far] }); gems(g, 1); first(g); g.answer({ order: 'reparation', gem: true, piece: 0, token: 0 }); assert.equal(P(g, 0).dmg.length, 0); done++;
// Les jetons valent pour toute la partie : rien ne revient à la manche suivante, sauf pour les coups joués avec l'ancienne règle (cfg.recharge)
{
  const h = N('plomb'), p = h.S.players[0], next = (round, gone, due) => { h.S.round = round; h.answers = Array(gone).fill({}); p.gems = p.due = due; h.purse(p); return p.gems; };
  assert.equal(next(1, 5, 0), 3); assert.equal(next(2, 50, 3), 3); assert.equal(next(3, 90, 1), 1); assert.equal(next(4, 120, 0), 0);
  h.cfg = { ...h.cfg, recharge: 100 }; assert.equal(next(3, 90, -1), 3); assert.equal(next(4, 120, -1), 0); assert.equal(p.due, 0); assert.equal(next(4, 120, 2), 2); done++;
}
g = N('eclair'); gems(g, 2); P(g, 0).played = true; g.gen = g.takeTurn(g.S.players[0]); g.advance(); first(g); assert.equal(g.request.type, 'move'); done++;
// Nina : la cible touche aussi un autre de ses véhicules, le tir réussit sans dé
g = N('nina', { pieces: [[0, 2, 11], [1, 1, 13], [3, 2, 13]], dmg: [{ type: 'bosse' }] }); first(g); none(g); g.go(1); g.answer({ yes: false }); assert.deepEqual(g.request.odds, [6]); g.answer({ target: 3 }); assert.equal(P(g, 3).dmg.length, 1); g.end0();
g = N('nina', { pieces: [[0, 2, 11], [1, 1, 13, 2], [3, 2, 13]] }); first(g); none(g); g.go(1); g.answer({ yes: false }); assert.deepEqual(g.request.odds, [2]); done++;
// Anselme : dégât sans effet ni carte retournée, mais deux mettent hors service
g = N('carapace', { dice: [3, 5, 5, 5], tokens: { '2,12': 'mine' }, dmg: [{ type: 'explosion' }] }); first(g); none(g); g.go(1); assert.deepEqual([pos(g, 0), P(g, 0).dmg[0].type, g.shown.length], [[2, 12, true], 'muet', 1]); g.end0();
// Solveig : Bricolage remplace une carte, son gros véhicule en porte deux
g = N('marteau', { cards: { 2: 3 } }); g.S.cards = { pile: [20], out: [] }; P(g, 2).alive = true; g.equip(P(g, 2), 9); assert(g.card(P(g, 2), 3) && g.card(P(g, 2), 9)); g.gen = g.takeTurn(g.S.players[0]); g.advance(); first(g); g.answer({ order: 'bricolage', die: 1 }); pickOn(g, 'Tourelle'); assert.deepEqual(g.cards(P(g, 2)).map(c => c.id), [3, 20]); assert.deepEqual(g.S.cards.out, [9]); done++;
// Bastien : huit cases vers l'avant
g = N('plomb', { pieces: [[0, 2, 11], [3, 2, 14], [4, 0, 13], [5, 2, 15]] }); first(g); none(g); g.go(1); g.answer({ yes: false }); assert.deepEqual([...g.request.targets].sort(), [3, 4]); done++;
// Corbin : un tir réussi lui retire un dégât ; Transfert
g = N('siphon', { pieces: [[0, 2, 11, 1], [3, 2, 13]], rolls: [['tir', 'LMP']], dmg: [{ type: 'bosse' }] }); first(g); none(g); g.go(1); g.answer({ yes: false }); g.answer({ target: 3 }); assert.deepEqual([P(g, 0).dmg.length, P(g, 3).dmg.length], [0, 1]); g.end0();
g = N('siphon', { dice: [1, 6, 5, 5], pieces: [[0, 2, 11], [1, 5, 11, 2], far] }); first(g); g.answer({ order: 'transfert', die: 1 }); pickOn(g, 'Bosse'); assert.deepEqual([P(g, 0).dmg.length, P(g, 1).dmg.length], [1, 1]); done++;
// Tibor : ignore l'Explosion ; Étincelle ; Lance-flammes
g = N('cendre', { fire: [0], rolls: [['brasier', 'souffle']] }); first(g); none(g); assert(P(g, 0).alive); g.go(1); g.answer({ yes: false }); g.end0();
g = N('cendre', { rolls: [['brasier', 'fournaise']] }); first(g); g.answer({ order: 'petard', die: 1 }); assert.equal(g.S.mv.pts, 3); assert(P(g, 0).fire); done++;
g = N('cendre', { pieces: [[0, 2, 11], [3, 2, 13]], rolls: [['tir', 'LMP']], dmg: [{ type: 'bosse' }] }); first(g); g.answer({ order: 'flammes', die: 1 }); g.go(1); g.answer({ yes: false }); g.answer({ target: 3 }); assert(P(g, 3).fire); assert.equal(g.S.players[0].flames, false); g.end0();
// Oskar : relance la direction quand il est poussé ; Éperon
g = N('rempart', { pieces: [[0, 2, 11], [3, 2, 12]], rolls: [['collision', 'dessus'], ['direction', 5], ['direction', 3]] }); first(g); none(g); g.go(1); assert.deepEqual([g.request.type, g.request.player], ['reroll', 0]); g.answer({ yes: true }); assert.deepEqual(pos(g, 0), [2, 11, true]); g.answer({ target: null }); g.end0();
g = N('rempart', { dice: [1, 6, 5, 5], pieces: [[0, 2, 11], [5, 2, 12]], rolls: [['direction', 0]] }); first(g); g.answer({ order: 'belier', die: 1 }); g.go(1); assert.deepEqual([pos(g, 0), pos(g, 5)], [[2, 12, true], [2, 13, true]]); g.answer({ target: null }); g.end0();
// Gaspard : une relance par tir
g = N('rafale', { pieces: [[0, 2, 11], [3, 2, 13]], rolls: [['tir', 'P'], ['tir', 'P']] }); first(g); none(g); g.go(1); g.answer({ yes: false }); g.answer({ target: 3 }); pickOn(g, 'Relancer'); assert.equal(P(g, 3).dmg.length, 0); g.end0();
// Nour : un 6 vaut 7 ; Emballement
g = N('eclair', { dice: [6, 5, 1, 2] }); first(g); assert.equal(g.request.type, 'order'); g.answer({ order: 'emballement', die: 1 }); assert.deepEqual(g.S.players[0].dice.map(d => d.v), [6, 5, 5, 5]); assert.equal(g.S.mv.pts, 7); done++;
// Maëlle : regarde un danger, sans rien dire aux autres ; Dans le mille
g = N('voyante', { tokens: { '2,14': 'mine' } }); g.gen = g.peek(g.S.players[0]); g.advance(); pickOn(g, ''); assert(g.request.secret && g.request.ask.includes('Mine')); g.answer({ pick: 0 }); assert.equal(g.request, null); assert(!g.log.some(l => l.text.includes('Mine'))); assert.equal(g.view().tokens['2,14'], '?'); done++;
g = N('voyante', { dice: [1, 6, 5, 5], pieces: [[0, 2, 11], [3, 2, 13]], dmg: [{ type: 'bosse' }] }); first(g); g.answer({ order: 'mille', die: 1 }); g.go(1); g.answer({ yes: false }); assert.deepEqual(g.request.odds, [6]); g.answer({ target: 3 }); assert.equal(P(g, 3).dmg.length, 1); g.end0();
// Marcel : un danger caché rapporte un jeton
g = N('ferraille', { dice: [2, 5, 5, 5], tokens: { '2,12': 'route' } }); first(g); none(g); g.go(1); assert.equal(g.S.players[0].gems, 1); done++;
// Au départ : Solveig pioche une quatrième carte ; Solveig ne sort pas sans les améliorations
{
  let two = 0;
  for (let seed = 1; seed < 60; seed++) {
    const h = new Game({ names: ['A', 'B', 'C', 'D'], seed, quiet: true, mods: ['chefs', 'cartes', 'routes'] });
    while (h.request.type === 'pick') h.answer({ pick: Math.max(0, h.request.options.findIndex(o => o.token === 'marteau')) });
    const boss = h.S.players.find(p => p.chief === 'marteau'), all = h.S.pieces.flatMap(p => h.cards(p));
    assert.equal(all.length, boss ? 13 : 12); assert.equal(all.length + h.S.cards.pile.length + h.S.cards.out.length, 27); assert.equal(new Set(all.map(c => c.id)).size, all.length);
    if (boss) { assert(h.S.pieces.find(p => p.owner === boss.id && p.size === 'P').card2); two++; }
    const k = new Game({ names: ['A', 'B', 'C', 'D'], seed, quiet: true, mods: ['chefs'] });
    while (k.request.type === 'pick') { assert(!k.request.options.some(o => o.token === 'marteau')); k.answer({ pick: 0 }); }
  }
  assert(two > 5); done++;
}

// Dé de brasier : l'explosion élimine le véhicule, et le camion y perd un ordre
g = N('nina', { fire: [0], pieces: [[0, 2, 11], [1, 5, 11], far], rolls: [['brasier', 'souffle']] }); first(g); none(g); assert.equal(P(g, 0).alive, false); g.end0();
{ const f = []; for (let i = 0; i < 600; i++) { const h = new Game({ names: ['A', 'B'], seed: i, quiet: true }); f.push(h.roll('brasier')); } const n = k => f.filter(x => x === k).length; assert(n('fournaise') > 150 && n('panique') < 140 && n('souffle') > 60 && n('eteint') > 150 && !n('brulure')); done++; }

/* ---------- la Meute ---------- */
const M = o => sit({ mods: ['meute'], kinds: ['meute', 'convoi'], dice: [2, 5, 5, 5, 5, 5], pieces: [[0, 2, 11], [1, 5, 11], away], ...o });
const solo = (g, order) => { g.answer({ die: 0, piece: 0 }); g.answer(order); };   // une moto, et le deuxième dé sur un ordre
// Un dégât met une moto hors service ; Réparation la remet en marche
g = M({ tokens: { '2,12': 'mine' }, dice: [1, 1, 5, 5, 5, 5], dmg: [{ type: 'bosse' }] }); solo(g, { order: 'turbo', die: 1 }); g.go(1); pickOn(g, 'Retourner'); assert.deepEqual([P(g, 0).alive, P(g, 0).dmg.length, g.ok(P(g, 0))], [true, 1, false]); g.end0();
g = M({ dice: [1, 6, 5, 5, 5, 5], pieces: [[0, 2, 11], [1, 5, 11, 1], away] }); g.answer({ die: 0, piece: 0 }); g.answer({ order: 'reparation', die: 1, piece: 1, token: 0 }); assert(g.ok(P(g, 1))); done++;
// Turbo 1 ou 2, et Frappe
g = M({ dice: [1, 3, 5, 5, 5, 5] }); g.answer({ die: 0, piece: 0 }); assert.deepEqual(Object.keys(g.request.orders), ['frappe']); g.answer({ order: 'frappe', die: 1, r: 3, x: 15 }); assert.deepEqual(g.S.players[0].drone, { r: 3, x: 15 }); done++;
// Elle traverse les véhicules, et ne heurte que celui de sa dernière case ; elle seule est poussée, sans relance
g = M({ road: 0, dice: [3, 1, 5, 5, 5, 5], pieces: [[0, 2, 11], [5, 2, 12], [6, 2, 13], [7, 2, 15]], rolls: [['direction', 3]] }); solo(g, { order: 'turbo', die: 1 }); assert.equal(way(g, 2, 14).tone, 'go'); assert.equal(way(g, 2, 15).tone, 'risk'); g.go(1, 1, 1, 1); assert.deepEqual([pos(g, 0), pos(g, 7)], [[2, 14, true], [2, 15, true]]); assert.equal(g.request.type, 'shoot'); g.answer({ target: null }); g.end0();
// Deux motos du même joueur : il choisit laquelle est poussée
g = M({ dice: [1, 1, 5, 5, 5, 5], pieces: [[0, 2, 11], [1, 2, 13], away], rolls: [['direction', 0]] }); solo(g, { order: 'turbo', die: 1 }); g.go(1, 1); pickOn(g, 'Moto 2'); assert.deepEqual([pos(g, 0), pos(g, 1)], [[2, 13, true], [2, 14, true]]); g.end0();
// Toutes hors service : l'équipe est éliminée
g = sit({ mods: ['meute'], kinds: ['convoi', 'meute'], dice: [1, 5, 5, 5], pieces: [[0, 2, 11], [3, 2, 13], [4, 5, 12, 1]], rolls: [['tir', 'LM']], dmg: [{ type: 'bosse' }] }); start(g); g.go(1); g.answer({ yes: false }); assert.deepEqual(g.request.targets, [3]); g.answer({ target: 3 }); assert.equal(g.over.winner, 0); g.end0();

/* ---------- le Mastodonte ---------- */
const T = o => { const g = sit({ mods: ['camion'], kinds: ['camion', 'convoi'], dice: [2, 2, 2, 3], pieces: [...rigs, far], ...o }); return g; };
const drive2 = (g, box, title, die = 1, wheel = 0) => { if (g.request.steer) g.answer({ die: wheel, piece: 0 }); g.answer({ die, piece: box }); pickOn(g, title); };
const broken = (g, i, ...orders) => { P(g, i).dmg = orders.map(order => ({ type: 'panne', order })); };
// La direction fixe le nombre d'écarts de la manche ; sinon tout droit
g = T({ dice: [1, 3, 2, 3] }); drive2(g, 1, 'Adhérence'); assert.equal(g.S.mv.steer, 1); assert.equal(way(g, 1, 12), undefined); assert.equal(g.request.options.length, 3); g.go(0); assert.deepEqual(g.request.options.map(o => [o.r, o.x]), [[1, 14]]); assert.equal(way(g, 0, 14), undefined); g.go(0, 0); assert.equal(g.request.type, 'bonus'); g.answer({ yes: true }); g.go(0, 0); assert.deepEqual([0, 1, 2].map(i => P(g, i).x), [17, 16, 15]); assert.equal(g.S.players[0].steer, 0); g.end0();
// Chaque section une fois par manche ; Réparation demande un 3
g = T(); g.answer({ die: 0, piece: 0 }); assert.deepEqual(g.request.pieces, [0, 1, 2]); g.answer({ die: 1, piece: 2 }); assert.deepEqual(g.request.options.map(o => o.token), ['visee', 'semis']); assert(P(g, 2).played); done++;
g = T({ road: 0 }); broken(g, 2, 'semis'); drive2(g, 2, 'Réparation', 3); assert.equal(P(g, 2).dmg.length, 0); assert.equal(g.S.mv.pts, 3); done++;
// Un ordre en panne fait avancer le camion, sans effet
g = T(); broken(g, 1, 'adherence'); drive2(g, 1, 'Adhérence'); g.go(1, 1); assert.deepEqual(pos(g, 0), [2, 15, true]); g.end0();
// Bélier : le premier danger est retiré, ou le premier véhicule écarté par son propriétaire
g = T({ tokens: { '2,14': 'mine', '2,15': 'mine' } }); drive2(g, 0, 'Bélier'); g.go(1); assert.equal(P(g, 0).dmg.length, 0); assert.equal(g.S.tokens['2,14'], undefined); g.go(1); assert.equal(g.request.type, 'pick'); pickOn(g, 'Salve'); pickOn(g, 'Bélier'); assert.equal(P(g, 0).dmg.length, 2); g.end0();
g = T({ pieces: [...rigs, [3, 2, 14]] }); drive2(g, 0, 'Bélier'); g.go(1); assert.equal(g.request.player, 1); pickOn(g, 'avant-gauche'); assert.deepEqual([pos(g, 3), pos(g, 0)], [[1, 14, true], [2, 14, true]]); done++;
// Salve : la deuxième case devant et ses voisines, un tir chacun
g = T({ pieces: [...rigs, [3, 2, 17], [4, 2, 18], [5, 2, 19]], rolls: [['tir', 'LMP'], ['tir', 'P']], dmg: [{ type: 'bosse' }] }); drive2(g, 0, 'Salve'); g.go(1, 1); assert.deepEqual([3, 4, 5].map(i => P(g, i).dmg.length), [1, 0, 0]); g.end0();
// Visée : une relance. Semis : un danger caché derrière
g = T({ pieces: [...rigs, [4, 2, 16]], rolls: [['tir', 'P'], ['tir', 'M']], dmg: [{ type: 'bosse' }] }); drive2(g, 2, 'Visée'); g.go(1, 1); g.answer({ target: 4 }); pickOn(g, 'Relancer'); assert.equal(P(g, 4).dmg.length, 1); g.end0();
g = T(); drive2(g, 2, 'Semis'); g.go(1, 1); assert.equal(g.request.type, 'pick'); g.answer({ pick: 0 }); assert.equal(Object.keys(g.S.tokens).length, 1); g.end0();
// Frappe du drone
g = T(); drive2(g, 1, 'Frappe'); assert(g.request.options.length > 50 && g.request.options.every(o => o.cell)); g.answer({ pick: 3 }); assert(g.S.players[0].drone); done++;
// Collision : l'autre est poussé, sans relance, et le camion s'arrête
g = T({ pieces: [...rigs, [5, 2, 14]], rolls: [['direction', 0]] }); drive2(g, 2, 'Visée'); g.go(1); assert.equal(g.request.type, 'shoot'); assert.deepEqual([pos(g, 5), pos(g, 0)], [[2, 15, true], [2, 14, true]]); g.answer({ target: null }); g.end0();
// Tir contre le camion : on vise un ordre, qui tombe en panne ; au sixième, tout le camion est perdu
const foe = o => sit({ mods: ['camion'], kinds: ['convoi', 'camion'], dice: [1, 5, 5, 5], pieces: [[0, 2, 10], [3, 2, 14], [4, 2, 13], [5, 2, 12]], ...o });
g = foe({ rolls: [['tir', 'P']] }); start(g); g.go(1); g.answer({ yes: false }); g.answer({ target: 5 }); pickOn(g, 'Semis'); assert.deepEqual(P(g, 5).dmg, [{ type: 'panne', order: 'semis' }]); assert(g.ok(P(g, 5))); g.end0();
g = foe({ rolls: [['tir', 'P']] }); broken(g, 3, 'eperon', 'salve'); broken(g, 4, 'frappe', 'adherence'); broken(g, 5, 'visee'); start(g); g.go(1); g.answer({ yes: false }); g.answer({ target: 5 }); assert.equal(g.over.winner, 0); g.end0();
g = foe(); broken(g, 5, 'visee', 'semis'); start(g); g.go(1); g.answer({ yes: false }); assert.equal(g.request, null); done++;
// Défilement : une section laissée derrière revient avec le camion, qui n'est perdu que tout entier
g = T({ pieces: [[0, 2, 29], [1, 2, 28], [2, 2, 9], far] }); drive2(g, 1, 'Adhérence'); g.go(1); assert.deepEqual([0, 1, 2].map(i => pos(g, i)), [[2, 30, true], [2, 29, true], [2, 28, true]]); done++;
g = T({ mods: ['camion', 'routes'], fire: [0], rolls: [['brasier', 'souffle']] }); drive2(g, 1, 'Adhérence'); pickOn(g, 'Salve'); assert.deepEqual([P(g, 0).alive, P(g, 0).dmg.length, P(g, 0).x], [true, 1, 13]); done++;
// Feu et boue toxique : une avarie, la case devient du bas-côté, et il continue. Sol vitrifié : il glisse tout droit, sans payer
const R = row => { const g = T({ mods: ['camion', 'routes'] }), t = g.terrain.bind(g); g.terrain = (r, x) => (r === 2 && x > 13 && x < 14 + row.length && !g.S.rubble[r + ',' + x] ? row[x - 14] : t(r, x)); return g; };
for (const c of '*x') { g = R(c + '==='); drive2(g, 1, 'Adhérence', 1); g.go(1); pickOn(g, 'Salve'); assert.equal(g.terrain(2, 14), '.'); assert(!P(g, 0).fire && !P(g, 0).acid); g.go(1); assert.deepEqual(pos(g, 0), [2, 15, true]); g.end0(); }
g = R('v==='); drive2(g, 1, 'Adhérence', 1); assert.equal(way(g, 2, 14).tone, 'risk'); g.go(1); assert.deepEqual([pos(g, 0), pos(g, 1), g.S.mv.pts], [[2, 15, true], [2, 14, true], 1]); g.go(1); g.end0();
g = R('s==='); drive2(g, 1, 'Adhérence', 1); g.go(1, 1); assert.equal(g.request.type, 'bonus'); done++;
g = T({ mods: ['camion', 'routes'], tokens: { '2,14': 'fosse' } }); drive2(g, 1, 'Adhérence', 1); g.go(1); pickOn(g, 'Salve'); assert.equal(g.terrain(2, 14), '.'); g.go(1); assert(P(g, 0).alive); g.end0();
// Obstacle : un dégât, et la boue coûte deux points
g = T({ pieces: [[0, 5, 17], [1, 5, 16], [2, 5, 15], far] }); drive2(g, 1, 'Adhérence'); g.go(1); pickOn(g, 'Salve'); assert.equal(g.terrain(5, 18), '.'); g.go(1); g.end0();
g = T({ pieces: [[0, 1, 21], [1, 1, 20], [2, 1, 19], far] }); drive2(g, 1, 'Adhérence'); g.go(1); assert.deepEqual(pos(g, 0), [1, 22, true]); g.end0();
// Tremplin, imprimé ou retourné : une avarie, pas de saut, et la case devient du bas-côté
g = T({ mods: ['camion', 'routes'], plates: ['1A', '7A', '4B'], pieces: [[0, 1, 11], [1, 1, 10], [2, 1, 9], far] }); drive2(g, 1, 'Adhérence', 1); g.go(1); pickOn(g, 'Salve'); assert.equal(g.terrain(1, 12), '.'); assert.deepEqual([P(g, 0).x, P(g, 0).dmg.length], [12, 1]); done++;
g = T({ mods: ['camion', 'routes'], tokens: { '2,14': 'tremplin' } }); drive2(g, 1, 'Adhérence', 1); g.go(1); pickOn(g, 'Salve'); assert.equal(g.terrain(2, 14), '.'); assert.equal(g.S.tokens['2,14'], undefined); g.go(1); g.end0();
// Un véhicule écarté par le Bélier n'arrête pas le camion
g = T({ pieces: [...rigs, [3, 2, 14]] }); drive2(g, 0, 'Bélier'); g.go(1); pickOn(g, 'avant-gauche'); assert.equal(g.request.type, 'move'); g.go(1); assert.equal(P(g, 0).x, 15); done++;
// Rebond : poussé sur une autre section, il est repoussé jusqu'à être seul
g = foe({ pieces: [[0, 2, 11], [3, 2, 14], [4, 2, 13], [5, 2, 12]], rolls: [['direction', 0], ['direction', 0], ['direction', 5]] }); start(g); g.go(1); assert.deepEqual([pos(g, 0), pos(g, 5)], [[1, 14, true], [2, 12, true]]); g.end0();

console.log(done + ' situations conformes aux règles');
