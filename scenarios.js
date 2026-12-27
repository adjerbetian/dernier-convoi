/* Situations précises des règles, avec des dés imposés. */
require('./engine.js'); require('./reach.js');
const { Game } = globalThis.Convois, assert = require('assert');
let done = 0;
/** Partie à 2, manche 2, plateaux connus, véhicules posés à la main. */
function sit({ pieces, dice, rolls = [], plates = ['1A', '4B', '2A'], tokens = {}, dmg = [], road = 2, last = false, n = 2, round = 2, mods, fire = [], acid = [], chiefs = {}, cards = {}, kinds }) {
  const g = new Game({ names: ['A', 'B', 'C', 'D'].slice(0, n), seed: 5, cards: true, quiet: true, mods, kinds }), S = g.S;
  S.plates = plates.map((face, i) => ({ face, base: i * 10 }));
  S.danger.out = []; S.tokens = {};
  for (const k in tokens) S.tokens[k] = { type: tokens[k], up: false };
  S.pieces.forEach(p => { p.alive = false; });
  for (const [id, r, x, d = 0] of pieces) { const p = S.pieces[id]; p.alive = true; p.waiting = false; p.r = r; p.x = x; p.dmg = Array(d).fill().map(() => ({ type: 'bosse' })); }
  for (const id of fire) P(g, id).fire = true;
  for (const id of acid) P(g, id).acid = true;
  for (const i in chiefs) S.players[i].chief = chiefs[i];
  for (const id in cards) P(g, id).card = { id: cards[id], used: false };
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

/* ---------- module A : Routes infernales ---------- */
const A = o => sit({ plates: ['1A', '7A', '4B'], mods: ['routes'], ...o }), far = [3, 5, 2];
const way = (g, r, x) => globalThis.ConvoisReach.reach(g.view(), g.request, (v, r, x) => g.terrain(r, x)).find(c => c.r === r && c.x === x);
const roll = (g, die = 0, piece = 0) => { g.answer({ die, piece }); if (g.request && g.request.type === 'order') g.answer({ order: null }); };
// Tremplin de face : le saut est gratuit, on survole les rochers et on continue avec ses points
g = A({ pieces: [[0, 1, 11], far], dice: [3, 5, 5, 5], rolls: [['cascade', 4]] });
roll(g); g.go(1); assert.deepEqual(pos(g, 0), [1, 16, true]); assert.equal(g.S.mv.pts, 2); g.go(1, 1); assert.deepEqual(pos(g, 0), [1, 18, true]); g.end0();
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
// Brûlure : un dégât, pas de déplacement, mais le tir reste possible
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 10], [3, 1, 11]], dice: [4, 5, 5, 5], rolls: [['brasier', 'brulure']], fire: [0], dmg: [{ type: 'bosse' }] });
roll(g); assert.deepEqual(pos(g, 0), [1, 10, true]); assert.equal(g.request.type, 'shoot'); g.answer({ target: null }); g.end0();
// La boue ordinaire éteint le feu
g = A({ plates: ['1A', '7A', '4B'], pieces: [[0, 4, 13], far], dice: [3, 5, 5, 5], rolls: [['brasier', 'panique']], fire: [0] });
roll(g); g.go(1, 1); assert.equal(P(g, 0).fire, false); g.go(1); g.end0();
// Collision : le feu se transmet avant les dés
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 10], [3, 1, 11]], dice: [1, 5, 5, 5], rolls: [['collision', 'dessous'], ['direction', 0]], fire: [3] });
roll(g); g.go(1); assert.equal(P(g, 0).fire, true); g.answer({ target: null }); g.end0();
// Réparation : retire le feu à la place d'un dégât
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 10], far], dice: [1, 6, 5, 5], fire: [0] });
g.answer({ die: 0, piece: 0 }); assert.deepEqual(g.request.orders.reparation.pieces, [0]); g.answer({ order: 'reparation', die: 1, piece: 0, token: 'fire' }); assert.equal(P(g, 0).fire, false); g.go(1); g.answer({ yes: false }); g.end0();
// Flaque toxique : corrodé, sans coût supplémentaire à la révélation, puis la case coûte 2
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 14], far], dice: [3, 5, 5, 5], tokens: { '1,15': 'toxique' } });
roll(g); g.go(1); assert.equal(g.S.mv.pts, 2); assert.equal(P(g, 0).acid, true); assert.equal(g.terrain(1, 15), 'x'); g.go(1, 1); g.end0();
// Citerne : le véhicule et ses voisins, dans l'ordre, épaves comprises
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 14], [3, 1, 16], [4, 0, 15]], dice: [3, 5, 5, 5], tokens: { '1,15': 'citerne' }, dmg: [{ type: 'bosse' }, { type: 'pneu' }, { type: 'bosse' }] });
roll(g); g.go(1); assert.deepEqual([0, 3, 4].map(i => P(g, i).dmg.map(t => t.type).join()), ['bosse', 'pneu', 'bosse']); g.answer({ target: null }); g.end0();
// Caisse de pièces : au choix, puis le trajet continue
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 14, 1], far], dice: [1, 5, 5, 5], tokens: { '1,15': 'caisse' } });
roll(g); g.go(1); assert.equal(P(g, 0).dmg.length, 0); g.answer({ yes: false }); g.end0();
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 14, 1], far], dice: [3, 5, 5, 5], tokens: { '1,15': 'caisse' }, acid: [0] });
roll(g); g.go(1); assert.equal(g.request.type, 'pick'); g.answer({ pick: 1 }); assert.equal(P(g, 0).acid, false); assert.equal(P(g, 0).dmg.length, 1); g.go(1); g.answer({ yes: false }); g.end0();
// Pneu crevé : pas de bonus de route. Fuite corrosive : la case devient toxique
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 10], far], dice: [2, 5, 5, 5] }); P(g, 0).dmg = [{ type: 'pneu' }];
roll(g); g.go(1, 1); g.end0();
g = A({ plates: ['1A', '4B', '7A'], pieces: [[0, 1, 14], far], dice: [3, 5, 5, 5], tokens: { '1,15': 'mine' }, dmg: [{ type: 'fuite' }] });
roll(g); g.go(1); assert.equal(P(g, 0).acid, true); assert.equal(g.terrain(1, 15), 'x'); g.end0();

/* ---------- module B : chefs ---------- */
const pickOn = (g, text) => { assert.equal(g.request.type, 'pick', 'choix attendu'); const i = g.request.options.findIndex(o => o.text.includes(text)); assert(i >= 0, text + ' absent de ' + g.request.options.map(o => o.text)); g.answer({ pick: i }); };
const B = (chief, o) => sit({ mods: ['chefs', 'cartes'], chiefs: { 0: chief }, dice: [1, 5, 5, 5], ...o });
const order = (g, name) => { g.answer({ die: 0, piece: 0 }); g.answer({ order: name, die: g.request.orders[name].dice[0] }); };
// Solveig : Réparation sur 5 et 6, qui retire aussi feu et corrosion ; Pièces de rechange répare un hors service sans effet immédiat
g = B('solveig', { pieces: [[0, 2, 11], [1, 5, 11, 1], far], fire: [1], acid: [1] });
g.answer({ die: 0, piece: 0 }); assert.deepEqual(Object.keys(g.request.orders).sort(), ['frappe', 'reparation']); g.answer({ order: 'reparation', die: 1, piece: 1, token: 0 });
assert.deepEqual([P(g, 1).dmg.length, P(g, 1).fire, P(g, 1).acid], [0, false, false]); g.go(1); g.answer({ yes: false }); g.end0();
g = B('solveig', { dice: [1, 4, 5, 5], pieces: [[0, 2, 11], [1, 5, 11, 2], far] });
order(g, 'pieces'); pickOn(g, 'Bosse'); assert.deepEqual([P(g, 0).dmg.length, P(g, 1).dmg.length], [1, 1]); g.go(1); g.answer({ yes: false }); g.end0();
// Bastien : relance un tir raté une fois par manche ; Double cible
g = B('bastien', { dice: [1, 4, 5, 5], pieces: [[0, 2, 11], [3, 2, 13], [4, 1, 12]], rolls: [['tir', 'P'], ['tir', 'LMP'], ['tir', 'P']], dmg: [{ type: 'bosse' }] });
order(g, 'double'); g.go(1); g.answer({ yes: false }); assert.deepEqual(g.request.targets.sort(), [3, 4]); assert.deepEqual(g.request.odds, [3, 2]);
g.answer({ target: 3 }); pickOn(g, 'Relancer'); assert.equal(P(g, 3).dmg.length, 1); assert.deepEqual(g.request.targets, [4]); g.answer({ target: 4 }); g.end0();
// Nour : bonus de route plus long ; Aspiration traverse l'obstacle devant et donne 2 points
g = B('nour', { dice: [1, 5, 6, 6], pieces: [[0, 2, 11], [3, 2, 12]] });
order(g, 'aspiration'); assert.equal(g.S.mv.pts, 3); assert.equal(way(g, 2, 14).tone, 'go'); g.go(1, 1, 1); assert.equal(g.request.n, 3); g.answer({ yes: true }); g.go(1, 1, 1); assert.deepEqual(pos(g, 0), [2, 17, true]); g.end0();
g = B('nour', { dice: [1, 5, 6, 6], pieces: [[0, 2, 11], far] }); g.answer({ die: 0, piece: 0 }); assert(!g.request.orders.aspiration); done++;
// Oskar : relance même avec un S ; Charge sans dés, vers la case choisie
g = B('oskar', { pieces: [[0, 2, 11], [5, 2, 12]], rolls: [['collision', 'dessus'], ['direction', 3], ['collision', 'dessous'], ['direction', 0], ['collision', 'dessous'], ['direction', 1]] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); assert.deepEqual([g.request.type, g.request.player], ['reroll', 1]); g.answer({ yes: true });
assert.deepEqual([g.request.type, g.request.player], ['reroll', 0]); g.answer({ yes: true }); assert.deepEqual(pos(g, 5), [3, 12, true]); g.answer({ target: null }); g.end0();
g = B('oskar', { pieces: [[0, 2, 11], [5, 2, 12]] });
order(g, 'charge'); g.go(1); pickOn(g, 'avant-gauche'); assert.deepEqual(pos(g, 5), [1, 12, true]); assert.deepEqual(pos(g, 0), [2, 12, true]); g.answer({ target: null }); g.end0();
// Iris : Escorte déplace le drone puis tire dans les six directions
g = B('iris', { pieces: [[0, 2, 11], [5, 4, 14]], rolls: [['tir', 'P']], dmg: [{ type: 'bosse' }] });
g.S.players[0].drone = { r: 4, x: 18 }; order(g, 'escorte'); assert(!g.request.options.some(o => o.cell.join() === '4,14')); g.answer({ pick: g.request.options.findIndex(o => o.cell.join() === '4,15') });
assert.deepEqual(g.request.targets, [5]); g.answer({ target: 5 }); assert.equal(P(g, 5).dmg.length, 1); g.go(1); g.answer({ yes: false }); g.end0();
// Tibor : première mine ignorée, la suivante non ; Piège posé caché
g = B('tibor', { dice: [2, 3, 3, 3], pieces: [[0, 2, 11], far], tokens: { '2,12': 'mine', '2,13': 'mine' }, dmg: [{ type: 'bosse' }] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); assert.equal(P(g, 0).dmg.length, 0); g.go(1); assert.equal(P(g, 0).dmg.length, 1); g.end0();
g = B('tibor', { pieces: [[0, 2, 11], far] }); order(g, 'piege'); assert(g.request.secret && /pioché/.test(g.request.ask)); const trap = g.request.options[0].cell.join(); g.answer({ pick: 0 });
assert.equal(g.S.tokens[trap].up, false); assert.equal(g.view().tokens[trap], '?'); done++;
// Maëlle : Quitte ou double
for (const [n, pts] of [[4, 5], [3, 1]]) { g = B('maelle', { pieces: [[0, 2, 11], far], rolls: [['mouvement', n]] }); order(g, 'quitte'); assert.equal(g.S.mv.pts, pts); done++; }
// Anselme : choisit entre deux dégâts, une fois par manche ; Bouclier
g = B('anselme', { dice: [3, 3, 3, 3], pieces: [[0, 2, 11], far], tokens: { '2,12': 'mine' }, dmg: [{ type: 'explosion' }, { type: 'bosse' }] });
g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); pickOn(g, 'Bosse'); assert.deepEqual(P(g, 0).dmg.map(t => t.type), ['bosse']); assert.equal(g.S.damage.out.length, 1); g.end0();
g = B('anselme', { dice: [2, 4, 3, 3], pieces: [[0, 2, 11], far], tokens: { '2,12': 'mine' } });
order(g, 'bouclier'); g.go(1); assert.equal(P(g, 0).dmg.length, 0); assert.equal(P(g, 0).shield, 0); g.go(1); g.answer({ yes: false }); g.end0();

/* ---------- module B : améliorations ---------- */
const C = (n, o, who = 0) => sit({ mods: ['cartes'], cards: { [who]: n }, dice: [1, 5, 5, 5], pieces: [[0, 2, 11], far], ...o }), start = g => { g.answer({ die: 0, piece: 0 }); if (g.request.type === 'order') g.answer({ order: null }); };
const free = g => { P(g, 0).played = true; g.gen = g.takeTurn(g.S.players[0]); g.advance(); g.answer({ die: 1, piece: 0 }); };
g = C(1); start(g); assert.equal(g.S.mv.pts, 2); done++;
g = C(2, { dice: [2, 5, 5, 5] }); start(g); assert(!g.request.stop); g.go(1); assert(g.request.stop); g.answer({ stop: true }); assert.deepEqual(pos(g, 0), [2, 12, true]); g.answer({ yes: false }); assert(P(g, 0).card.used); g.end0();
g = C(3, { dice: [2, 5, 5, 5], pieces: [[0, 2, 23], far] }); start(g); assert.equal(g.terrain(2, 24), '~'); assert.equal(way(g, 2, 25).tone, 'go'); g.go(1); assert.equal(g.S.mv.pts, 1); done++;
g = C(4, { dice: [2, 5, 5, 5], tokens: { '2,12': 'huile' } }); start(g); g.go(1); assert.deepEqual(pos(g, 0), [2, 12, true]); assert.equal(g.S.mv.pts, 1); done++;
g = C(5, { pieces: [[0, 1, 11], far] }); start(g); g.go(0); assert.equal(g.terrain(0, 12), '.'); assert.equal(g.request.type, 'bonus'); done++;
g = C(6); free(g); g.go(1); assert(g.request.stop); g.go(1); assert.deepEqual(pos(g, 0), [2, 13, true]); g.end0();
g = C(6); free(g); g.go(1); g.answer({ stop: true }); assert.deepEqual(pos(g, 0), [2, 12, true]); g.end0();
g = C(7, { dice: [2, 5, 5, 5] }); start(g); assert.equal(way(g, 2, 10).tone, 'go'); const rear = g.request.options.findIndex(o => o.r === 2 && o.x === 10); assert(rear > 2); g.answer({ option: rear }); assert.equal(g.request.options.length, 3); assert(P(g, 0).card.used); g.go(1); g.answer({ yes: false }); g.end0();
g = C(8, { dice: [3, 5, 5, 5], tokens: { '2,12': 'mine' }, dmg: [{ type: 'embardee', dir: 5 }] }); start(g); g.go(1); assert.deepEqual(pos(g, 0), [2, 12, true]); assert.equal(P(g, 0).dmg.length, 1); g.end0();
g = C(9, { pieces: [[0, 2, 11], [3, 2, 14]] }); start(g); g.go(1); g.answer({ yes: false }); assert.deepEqual(g.request.targets, [3]); done++;
for (const n of [10, 15]) { g = C(n, { pieces: [[0, 2, 11], [3, 2, 11 - 0], [4, 1, 11]] }); P(g, 3).r = 5; start(g); g.go(1); g.answer({ yes: false }); assert.deepEqual(g.request.targets, [4]); done++; }
g = C(11, { pieces: [[0, 2, 11], [3, 2, 13]], rolls: [['tir', 'P'], ['tir', 'M']] }); start(g); g.go(1); g.answer({ yes: false }); g.answer({ target: 3 }); pickOn(g, 'Relancer'); assert(P(g, 0).card.used); g.end0();
g = C(12, { pieces: [[0, 2, 11], [3, 2, 13]], rolls: [['tir', 'LM']] }); start(g); g.go(1); g.answer({ yes: false }); g.answer({ target: 3 }); pickOn(g, 'arrière-gauche'); assert.deepEqual(pos(g, 3), [1, 12, true]); assert.equal(P(g, 3).dmg.length, 0); g.end0();
g = C(13, { pieces: [[0, 2, 11], [3, 2, 13]], rolls: [['tir', 'M']], dmg: [{ type: 'bosse' }] }); start(g); g.go(1); g.answer({ yes: false }); assert.deepEqual(g.request.odds, [3]); g.answer({ target: 3 }); assert.equal(P(g, 3).dmg.length, 1); g.end0();
g = C(14); start(g); g.go(1); g.answer({ yes: false }); pickOn(g, 'Semer'); assert.equal(g.S.tokens['2,11'].up, false); g.end0();
g = C(16, { pieces: [[0, 2, 11], [5, 2, 13]], rolls: [['tir', 'P'], ['tir', 'P']], dmg: [{ type: 'bosse' }, { type: 'bosse' }] }); start(g); g.go(1); g.answer({ yes: false }); g.answer({ target: 5 }); pickOn(g, 'Tirer encore'); assert.equal(P(g, 5).dmg.length, 2); assert.equal(P(g, 0).card, null); assert(g.over); g.end0();
g = C(17, { pieces: [[0, 2, 11], [3, 2, 12]], rolls: [['collision', 'dessous'], ['direction', 0]] }); start(g); g.go(1); pickOn(g, 'Plutôt vers l’avant-gauche'); assert.deepEqual(pos(g, 3), [1, 12, true]); g.answer({ target: null }); g.end0();
g = C(18, { dice: [2, 5, 5, 5], tokens: { '2,12': 'mine' } }); start(g); g.go(1); pickOn(g, 'Annuler'); assert.equal(P(g, 0).dmg.length, 0); assert.equal(P(g, 0).card, null); assert.equal(g.S.mv.pts, 1); g.go(1); g.answer({ yes: false }); g.end0();
g = C(19, { pieces: [[0, 2, 11], [3, 2, 12]], rolls: [['collision', 'dessus'], ['direction', 3]] }); start(g); g.go(1); pickOn(g, 'Utiliser'); assert.deepEqual([pos(g, 0), pos(g, 3)], [[2, 12, true], [2, 11, true]]); g.end0();
g = C(20, { dice: [2, 5, 5, 5], tokens: { '2,12': 'mine' } }); start(g); g.go(1); assert.equal(P(g, 0).dmg.length, 0); assert.equal(g.S.tokens['2,12'], undefined); done++;
g = C(21, { pieces: [[0, 0, 11], [3, 0, 12]], rolls: [['collision', 'dessus'], ['direction', 5], ['direction', 3]] }); start(g); g.go(0); pickOn(g, 'Relancer'); assert.deepEqual(pos(g, 0), [0, 11, true]); g.answer({ target: null }); g.end0();
g = C(22, { pieces: [[0, 2, 11], [3, 2, 13]], rolls: [['tir', 'LMP'], ['tir', 'P']] }, 3); start(g); g.go(1); g.answer({ yes: false }); g.answer({ target: 3 }); assert.equal(g.request.player, 1); pickOn(g, 'Faire relancer'); assert.equal(P(g, 3).dmg.length, 0); g.end0();
g = C(23, { dice: [3, 5, 5, 5], pieces: [[0, 2, 11, 1], far], tokens: { '2,12': 'mine' }, dmg: [{ type: 'embardee', dir: 0 }] }); start(g); g.go(1); assert.deepEqual(pos(g, 0), [2, 13, true]); pickOn(g, 'Embardée'); assert.deepEqual(P(g, 0).dmg.map(t => t.type), ['bosse']); assert.equal(P(g, 0).card, null); g.end0();
g = C(24, { pieces: [[0, 2, 11], [3, 2, 12]], rolls: [['collision', 'dessus'], ['direction', 3]] }); start(g); g.go(1); assert.deepEqual([g.request.type, g.request.player], ['reroll', 0]); g.answer({ yes: false }); g.answer({ target: null }); g.end0();
// Une carte de véhicule hors service ne sert plus ; tout se redresse à la manche suivante
g = C(20, { pieces: [[0, 2, 11, 2], far] }); assert(!g.card(P(g, 0), 20)); done++;
// Chefs et améliorations se choisissent au départ, en secret, et chacun reçoit trois cartes différentes
{
  const h = new Game({ names: ['A', 'B', 'C', 'D'], seed: 11, cards: true, quiet: true, mods: ['chefs', 'cartes'] }); let n = 0;
  for (; h.request.type === 'pick' && h.request.secret; n++) { assert(!h.view().players.some(p => p.chief) || n >= 4); assert(!h.view().pieces.some(p => p.card)); h.answer({ pick: h.request.options.length - 1 }); }
  assert.equal(n, 4 + 12 + 8); assert.equal(new Set(h.S.players.map(p => p.chief)).size, 4); assert.equal(new Set(h.S.pieces.map(p => p.card.id)).size, 12); done++;
}

/* ---------- module D : la Meute ---------- */
// Joueur A : motos 0 à 4 ; joueur B : S 5, M 6, L 7
const D = o => sit({ mods: ['meute'], kinds: ['meute', 'convoi'], dice: [1, 5, 5, 5], ...o }), away = [5, 5, 2];
const ride = (g, mate = 'Une seule', order = null) => { g.answer({ die: 0, piece: 0 }); if (g.request.type === 'pick') pickOn(g, mate); if (g.request && g.request.type === 'order') g.answer(order ? { order, die: g.request.orders[order].dice[0] } : { order: null }); };
// Deux motos roulent de la valeur entière du dé, l'une après l'autre, bonus compris, et une seule tire
g = D({ dice: [2, 5, 5, 5], pieces: [[0, 2, 11], [1, 3, 11], [6, 2, 14]], rolls: [['tir', 'P'], ['tir', 'M']], dmg: [{ type: 'bosse' }] });
ride(g, 'Moto 2'); g.go(1, 1); g.answer({ yes: false }); assert.equal(g.request.piece, 1); g.go(1, 1); g.answer({ yes: false });
assert.deepEqual(g.request.targets, [6]); g.answer({ target: 6 }); pickOn(g, 'Relancer'); assert.equal(P(g, 6).dmg.length, 1); g.end0();
// Se faufiler, partager une case à deux, jamais à trois
g = D({ dice: [2, 5, 5, 5], pieces: [[0, 2, 11], [1, 2, 12], away] }); ride(g); g.go(1, 1); g.answer({ yes: false }); assert.deepEqual(pos(g, 0), [2, 13, true]); g.end0();
g = D({ pieces: [[0, 2, 11], [1, 2, 12], away] }); ride(g); g.go(1); g.answer({ yes: false }); assert.deepEqual(pos(g, 0), [2, 12, true]); g.end0();
g = D({ dice: [2, 5, 5, 5], pieces: [[0, 2, 11], [1, 2, 13], [2, 2, 13], away] }); ride(g); assert.notEqual(way(g, 2, 13).tone, 'go'); g.go(1, 1); g.answer({ yes: false }); assert.deepEqual(pos(g, 0), [2, 12, true]); g.end0();
// Esquive : réussie, le jeton reste caché ; ratée, il agit ; pas d'esquive sur la dernière case
g = D({ dice: [2, 5, 5, 5], pieces: [[0, 2, 11], [1, 5, 12], away], tokens: { '2,12': 'mine' }, rolls: [['mouvement', 4]] }); ride(g); g.go(1); pickOn(g, 'Esquiver'); g.go(1); g.answer({ yes: false }); assert.equal(g.S.tokens['2,12'].up, false); g.end0();
g = D({ dice: [2, 5, 5, 5], pieces: [[0, 2, 11], [1, 5, 12], away], tokens: { '2,12': 'mine' }, rolls: [['mouvement', 3]] }); ride(g); g.go(1); pickOn(g, 'Esquiver'); assert.equal(P(g, 0).alive, false); g.end0();
g = D({ road: 0, pieces: [[0, 2, 11], [1, 5, 12], away], tokens: { '2,12': 'mine' } }); ride(g); g.go(1); assert.equal(P(g, 0).alive, false); g.end0();
// Esquive en fin de course, puis bonus refusé : le jeton est révélé
g = D({ pieces: [[0, 2, 11], [1, 5, 12], away], tokens: { '2,12': 'mine' }, rolls: [['mouvement', 6]] }); ride(g); g.go(1); pickOn(g, 'Esquiver'); g.answer({ yes: false }); assert.equal(P(g, 0).alive, false); g.end0();
// Collision : la moto est toujours déplacée, seul le dé de direction roule, le véhicule peut relancer
g = D({ pieces: [[0, 2, 11], [5, 2, 12]], rolls: [['direction', 3], ['direction', 5]] }); ride(g); g.go(1); assert.deepEqual([g.request.type, g.request.player], ['reroll', 1]); g.answer({ yes: true }); assert.deepEqual([pos(g, 0), pos(g, 5)], [[1, 12, true], [2, 12, true]]); g.end0();
// Contre une épave : pas de relance
g = D({ pieces: [[0, 2, 11], away], tokens: { '2,12': 'epave' }, road: 0, rolls: [['direction', 3]] }); ride(g); g.go(1); assert.deepEqual(pos(g, 0), [2, 11, true]); assert.equal(g.request.type, 'shoot'); done++;
// Véhicule contre deux motos : une direction chacune ; poussée sur deux motos, elle va une case plus loin
g = sit({ mods: ['meute'], kinds: ['convoi', 'meute'], dice: [1, 5, 5, 5], pieces: [[0, 2, 11], [3, 2, 12], [4, 2, 12], [5, 2, 13], [6, 2, 13]], rolls: [['direction', 0], ['direction', 1]] });
start(g); g.go(1); g.answer({ yes: false }); g.answer({ yes: false }); assert.deepEqual([pos(g, 3), pos(g, 4)], [[2, 14, true], [3, 12, true]]); assert.deepEqual(g.request.targets.sort(), [4, 5, 6]); g.answer({ target: null }); g.end0();
// Un tir réussi élimine la moto sans carte
g = sit({ mods: ['meute'], kinds: ['convoi', 'meute'], dice: [1, 5, 5, 5], pieces: [[0, 2, 11], [3, 2, 13], [4, 5, 12]], rolls: [['tir', 'LM']] }); start(g); g.go(1); g.answer({ yes: false }); assert.deepEqual(g.request.odds, [2]); g.answer({ target: 3 }); assert.equal(P(g, 3).alive, false); assert.deepEqual(g.shown, []); g.end0();
// Ralliement : deux cases, boue comprise, sans changer l'état joué
g = D({ dice: [1, 6, 5, 5], pieces: [[0, 2, 11], [1, 2, 23], away] }); ride(g, 'Une seule', 'ralliement'); assert.equal(g.request.piece, 1); g.go(1, 1); assert.deepEqual(pos(g, 1), [2, 25, true]); assert.equal(P(g, 1).played, false); assert.equal(g.request.piece, 0); g.go(1); g.answer({ yes: false }); g.end0();
// Turbo pour une seule des deux motos
g = D({ dice: [1, 2, 5, 5], pieces: [[0, 2, 11], [1, 3, 11], away] }); ride(g, 'Moto 2', 'turbo'); pickOn(g, 'Moto 2'); assert.equal(g.S.mv.pts, 1); g.go(1); g.answer({ yes: false }); assert.equal(g.S.mv.pts, 3); done++;
// Abordage : la moto est sacrifiée, le véhicule touché
g = D({ dice: [1, 4, 5, 5], pieces: [[0, 2, 11], [1, 3, 14], [7, 3, 15]], dmg: [{ type: 'bosse' }] }); ride(g, 'Une seule', 'abordage'); assert.equal(P(g, 1).alive, false); assert.equal(P(g, 7).dmg.length, 1); g.go(1); g.answer({ yes: false }); g.end0();
// Renfort : retour en colonne 1, prête à jouer au tour suivant
g = D({ dice: [1, 6, 5, 5], pieces: [[0, 2, 11], away] }); ride(g, 'Une seule', 'renfort'); assert.equal(g.request.type, 'pick'); g.answer({ pick: 0 }); assert.equal(P(g, 1).x, 0); assert.equal(P(g, 1).played, false); g.go(1); g.answer({ yes: false }); g.end0();
// Brûlure, et tremplin : deux dés de cascade, on choisit
g = D({ mods: ['meute', 'routes'], plates: ['1A', '7A', '4B'], pieces: [[0, 1, 11], [1, 5, 11], away], fire: [0], rolls: [['brasier', 'brulure']] }); ride(g); assert.equal(P(g, 0).alive, false); g.end0();
g = D({ mods: ['meute', 'routes'], plates: ['1A', '7A', '4B'], pieces: [[0, 1, 11], [1, 5, 11], away], rolls: [['cascade', 2], ['cascade', 4]] }); ride(g); g.go(1); pickOn(g, '4 cases'); assert.deepEqual(pos(g, 0), [1, 16, true]); g.end0();
// Six dés : deux par tour, un par moto ; chacune roule puis tire, dans l'ordre choisi
const six = [2, 2, 5, 5, 5, 3];
g = D({ dice: six, pieces: [[0, 2, 11], [1, 3, 11], [6, 2, 14]], rolls: [['tir', 'M'], ['tir', 'M']], dmg: [{ type: 'bosse' }, { type: 'bosse' }] });
g.answer({ die: 1, piece: 0 }); g.answer({ order: null }); assert.deepEqual([g.request.type, g.request.second, g.request.pieces], ['assign', true, [1]]); g.answer({ die: 0, piece: 1 });
pickOn(g, 'Moto 2, avec le 2'); assert.equal(g.request.piece, 1); g.go(1, 1); g.answer({ yes: false }); assert.deepEqual([g.request.type, g.request.piece], ['shoot', 1]); g.answer({ target: 6 }); assert.equal(P(g, 6).dmg.length, 1);
assert.equal(g.request.piece, 0); g.go(1, 1); g.answer({ yes: false }); assert.deepEqual([g.request.type, g.request.piece], ['shoot', 0]); g.answer({ target: 6 }); assert.equal(P(g, 6).dmg.length, 2); g.end0();
// Le deuxième dé sur un ordre : une seule moto roule
g = D({ dice: six, pieces: [[0, 2, 11], [1, 3, 11], away] }); g.answer({ die: 1, piece: 0 }); g.answer({ order: 'turbo', die: 0 }); assert.equal(g.S.mv.pts, 4); g.go(1, 1, 1, 1); g.answer({ yes: false }); assert.equal(g.S.players[0].dice.filter(d => d.used).length, 2); g.end0();
// Une seule moto : un dé, puis quatre roues libres, et le sixième dé est perdu
g = D({ dice: six, pieces: [[0, 2, 11], away] }); g.answer({ die: 1, piece: 0 }); g.answer({ order: null }); assert.deepEqual([g.request.wheel, g.request.second], [true, true]); g.answer({ die: 0, piece: 0 }); g.go(1, 1); g.answer({ yes: false }); assert(g.S.mv.wheel); g.go(1);
assert.deepEqual([pos(g, 0), P(g, 0).wheels], [[2, 14, true], 1]); g.end0();
g = D({ dice: six, pieces: [[0, 2, 11], away] }); P(g, 0).wheels = 4; g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); assert.equal(g.request.type, 'move'); g.go(1, 1); g.answer({ yes: false }); g.end0();
// Une seule moto encore là suffit à rester en jeu, et une moto qui passe la ligne gagne
g = D({ dice: [1, 5, 5, 5], pieces: [[0, 2, 29], away], last: true }); ride(g); g.go(1); assert.equal(g.over.how, 'course'); g.end0();

/* ---------- Explorateurs : carte cachée et culs-de-sac ---------- */
const X = o => { const g = sit({ mods: ['brume'], dice: [3, 5, 5, 5], plates: ['1A', '20A', '21A'], road: 0, ...o }); g.S.seen = {}; g.look(); return g; };
// On découvre à deux cases, en roulant, et ce qui est inconnu ne fuit pas dans la vue
g = X({ pieces: [[0, 2, 11], [5, 4, 3]], tokens: { '2,14': 'mine', '1,13': 'huile' } });
assert(g.known(2, 13) && !g.known(2, 14) && !g.known(0, 5)); assert.deepEqual(g.view().tokens, {}); start(g);
{ const hid = (w, r, x) => (g.known(r, x) ? g.terrain(r, x) : '°'); assert(globalThis.ConvoisReach.reach(g.view(), g.request, hid).every(c => g.known(c.r, c.x))); }
g.go(0); assert(g.known(1, 13)); assert.deepEqual(Object.keys(g.view().tokens), ['1,13']); assert(!g.isFree(1, 19)); done++;
// Au fond d'un cul-de-sac, le véhicule s'arrête et perd ses points
g = X({ pieces: [[0, 5, 15], [5, 4, 3]] }); start(g); g.go(1); assert.deepEqual(pos(g, 0), [5, 16, true]); assert(g.log.some(l => l.text.startsWith('Cul-de-sac'))); g.end0();
// S'il doit repartir de là, il s'écrase
g = X({ pieces: [[0, 5, 16], [5, 4, 3]] }); start(g); assert(g.request.options.every(o => o.terrain === '#')); g.answer({ option: 0 }); assert.equal(P(g, 0).alive, false); g.end0();
/* ---------- module C : le Mastodonte ---------- */
// Joueur A : tracteur 0, tourelle 1, citerne 2 ; joueur B : S 3, M 4, L 5
const C3 = o => sit({ mods: ['camion'], kinds: ['camion', 'convoi'], dice: [1, 5, 5, 5], ...o }), rigs = [[0, 2, 13], [1, 2, 12], [2, 2, 11]];
const sends = (g, piece, order = null) => { g.answer({ die: 0, piece }); if (g.request && g.request.type === 'order') g.answer(order ? { order, die: g.request.orders[order].dice[0] } : { order: null }); };
const truck = (g, order = null, die = 0) => { g.answer({ die, piece: 0 }); if (g.request && g.request.type === 'order') g.answer(order ? { order, die: g.request.orders[order].dice[0] } : { order: null }); };
// Un 5 donne 3 points, les remorques prennent la case quittée, pas de bonus ; la tourelle entre après le tracteur
g = C3({ dice: [5, 5, 5, 5], pieces: [...rigs, far] }); truck(g); assert.equal(way(g, 2, 16).tone, 'go'); g.go(1, 0, 1); assert.deepEqual([0, 1, 2].map(i => pos(g, i)), [[1, 15, true], [1, 14, true], [2, 14, true]]); g.end0();
g = C3({ dice: [3, 5, 5, 5], pieces: [[0, 2, 0], far] }); Object.assign(P(g, 0), { waiting: true, r: 0, x: -1 }); for (const i of [1, 2]) Object.assign(P(g, i), { alive: true, waiting: true }); truck(g); g.go(2, 1); assert.deepEqual([pos(g, 0), pos(g, 1), P(g, 2).waiting], [[2, 1, true], [2, 0, true], true]); g.end0();
// Case infranchissable : un dégât, la case devient du bas-côté, et le camion continue
g = C3({ dice: [3, 5, 5, 5], pieces: [[0, 5, 17], [1, 5, 16], far], dmg: [{ type: 'explosion' }] }); truck(g); assert.equal(way(g, 5, 18).tone, 'risk'); g.go(1, 1); assert.equal(P(g, 0).dmg.length, 1); assert.equal(g.terrain(5, 18), '.'); assert.deepEqual([pos(g, 0), pos(g, 1)], [[5, 19, true], [5, 18, true]]); g.end0();
// Sans marqueur Décombres, l'obstacle n'est plus proposé
g = C3({ pieces: [[0, 5, 17], far] }); for (let i = 0; i < 8; i++) g.S.rubble['0,' + i] = true; truck(g); assert(!g.request.options.some(o => o.terrain === '#')); assert.equal(way(g, 5, 18), undefined); done++;
// Mine : un dégât. Huile : rien. Épave : retirée. Drone : rendu
g = C3({ dice: [5, 5, 5, 5], pieces: [...rigs, far], tokens: { '2,14': 'mine', '2,15': 'huile', '2,16': 'epave' }, dmg: [{ type: 'sonne' }] }); truck(g); g.go(1, 1, 1); assert.deepEqual([pos(g, 0), P(g, 0).dmg.length, Object.keys(g.S.tokens).length], [[2, 16, true], 1, 0]); assert(!g.S.pieces.some(p => p.alive && p.size === 'E')); g.end0();
g = C3({ pieces: [...rigs, far] }); g.S.players[1].drone = { r: 2, x: 14 }; truck(g); g.go(1); assert.equal(g.S.players[1].drone, null); g.end0();
g = C3({ pieces: [...rigs, far] }); g.S.pieces.push({ id: 6, owner: -1, size: 'E', r: 2, x: 14, waiting: false, alive: true, dmg: [], stop: 0 }); truck(g); assert.equal(way(g, 2, 14).tone, 'go'); g.go(1); assert.equal(P(g, 6).alive, false); assert.deepEqual(pos(g, 0), [2, 14, true]); g.end0();
// Citerne : un dégât au tracteur et à la section voisine, le camion continue
g = C3({ dice: [3, 5, 5, 5], mods: ['camion', 'routes'], pieces: [...rigs, far], tokens: { '2,14': 'citerne' }, dmg: [{ type: 'bosse' }, { type: 'bosse' }] }); truck(g); g.go(1, 1); assert.deepEqual([0, 1, 2].map(i => P(g, i).dmg.length), [1, 1, 0]); assert.equal(P(g, 0).x, 15); g.end0();
// Tremplin imprimé ignoré, même de travers ; nappe en feu écrasée ; brasier imprimé : le camion prend feu
g = C3({ mods: ['camion', 'routes'], plates: ['1A', '7A', '4B'], pieces: [[0, 1, 11], far] }); truck(g); g.go(1); assert.deepEqual(pos(g, 0), [1, 12, true]); g.end0();
g = C3({ mods: ['camion', 'routes'], pieces: [...rigs, far], tokens: { '2,14': 'nappe' } }); truck(g); g.go(1); assert(!P(g, 0).fire); g.end0();
g = C3({ mods: ['camion', 'routes'], plates: ['1A', '7B', '4B'], pieces: [[0, 1, 11], far] }); truck(g); g.go(1); assert(P(g, 0).fire); g.end0();
// Le tracteur percute : direction seule, jamais vers une section, relance du camion, et il poursuit
g = C3({ dice: [3, 5, 5, 5], pieces: [...rigs, [5, 2, 14]], rolls: [['direction', 3], ['direction', 0], ['direction', 1]] }); truck(g); g.go(1); assert.deepEqual([g.request.type, g.request.player, g.request.dir], ['reroll', 0, 0]); g.answer({ yes: true }); assert.deepEqual(pos(g, 5), [3, 14, true]); assert.equal(g.request.type, 'move'); g.go(1); assert.deepEqual(pos(g, 0), [2, 15, true]); g.answer({ target: null }); g.end0();
// Un véhicule entre sur une section : il est poussé, le camion ne bouge pas, et c'est le camion qui peut relancer
const vs = o => sit({ mods: ['camion', ...(o.mods || [])], kinds: ['convoi', 'camion'], dice: [1, 5, 5, 5], ...o, mods: ['camion', ...(o.mods || [])] }), rigB = [[3, 2, 14], [4, 2, 13], [5, 2, 12]];
g = vs({ pieces: [[2, 2, 11], ...rigB], rolls: [['direction', 0], ['direction', 4]] }); sends(g, 2); g.go(1); assert.deepEqual([g.request.type, g.request.player], ['reroll', 1]); g.answer({ yes: false }); assert.deepEqual([pos(g, 2), pos(g, 5)], [[1, 11, true], [2, 12, true]]); g.answer({ target: null }); g.end0();
// Dérapage traverse une section
g = vs({ dice: [2, 3, 5, 5], pieces: [[0, 1, 11], ...rigB] }); sends(g, 0, 'derapage'); g.go(2, 2); assert.equal(P(g, 0).alive, true); assert.deepEqual(pos(g, 0).slice(0, 2), [3, 12]); done++;
// Ancre sans effet contre le camion, Harpon : dégât normal
g = vs({ mods: ['cartes'], cards: { 2: 19 }, pieces: [[2, 2, 11], ...rigB], rolls: [['direction', 4]] }); sends(g, 2); g.go(1); assert.equal(g.request.type, 'reroll'); g.answer({ yes: false }); g.answer({ target: null }); g.end0();
g = vs({ mods: ['cartes'], cards: { 2: 12 }, pieces: [[2, 2, 10], ...rigB], rolls: [['tir', 'P']], dmg: [{ type: 'embardee', dir: 0 }] }); sends(g, 2); g.go(1); g.answer({ yes: false }); assert.deepEqual([g.request.targets, g.request.odds], [[5], [4]]); g.answer({ target: 5 }); assert.deepEqual([pos(g, 5), P(g, 5).dmg.length], [[2, 12, true], 1]); g.end0();
// Remorque détruite : elle et celles qui suivent sont perdues, une épave reste ; tracteur détruit au troisième dégât
g = vs({ pieces: [[2, 3, 11], [3, 2, 15], [4, 2, 14, 1], [5, 2, 13]], rolls: [['tir', 'P']] }); sends(g, 2); g.go(1); g.answer({ yes: false }); assert.deepEqual(g.request.targets, [5]); g.answer({ target: null }); done++;
g = vs({ pieces: [[2, 3, 12], [3, 2, 15], [4, 2, 14, 1], [5, 2, 13]], rolls: [['tir', 'P']] }); sends(g, 2); g.go(1); g.answer({ yes: false }); assert.deepEqual(g.request.targets, [4]); g.answer({ target: 4 }); assert.deepEqual([3, 4, 5].map(i => P(g, i).alive), [true, false, false]); assert.equal(g.at(2, 14).size, 'E'); assert.equal(g.at(2, 13), undefined); g.end0();
g = vs({ pieces: [[2, 2, 12], [3, 2, 14, 2], [4, 3, 14], [5, 3, 15]], rolls: [['tir', 'P']] }); sends(g, 2); g.go(1); g.answer({ yes: false }); g.answer({ target: 3 }); assert.equal(g.over.winner, 0); g.end0();
// Tir : une seule section, chacune ses cases, jamais les siennes
g = C3({ pieces: [...rigs, [3, 2, 15], [4, 1, 13], [5, 2, 11 - 1]], rolls: [['tir', 'M']], dmg: [{ type: 'bosse' }] }); P(g, 5).x = 10; truck(g); g.go(1); assert.deepEqual([...g.request.targets].sort(), [3, 4]); g.answer({ target: 4 }); assert.equal(P(g, 4).dmg.length, 1); g.end0();
g = C3({ pieces: [...rigs, [5, 2, 11]] }); P(g, 2).x = 11; P(g, 5).x = 10; g.answer({ die: 0, piece: 0 }); g.answer({ order: null }); g.go(1); assert.equal(g.request, null); done++;
// Roquette à trois cases, Plein gaz, Largage, Atelier
g = C3({ pieces: [...rigs, [4, 2, 16], [5, 2, 18]], dice: [1, 5, 6, 6], rolls: [['tir', 'M']], dmg: [{ type: 'bosse' }] }); truck(g, 'roquette'); assert.deepEqual(g.request.targets, [4]); g.answer({ target: 4 }); assert.equal(P(g, 4).dmg.length, 1); done++;
g = C3({ pieces: [...rigs, far], dice: [1, 2, 6, 6] }); truck(g, 'gaz'); assert.equal(g.S.mv.pts, 3); g.go(1, 1, 1); g.end0();
g = C3({ pieces: [...rigs, [3, 1, 10], [4, 2, 14]], dice: [1, 3, 6, 6], dmg: [{ type: 'bosse' }] }); truck(g, 'largage'); assert.deepEqual([P(g, 3).dmg.length, P(g, 4).dmg.length, P(g, 1).dmg.length, P(g, 2).alive, g.at(2, 11).size], [1, 0, 0, false, 'E']); done++;
g = C3({ pieces: [[0, 2, 13, 1], [1, 2, 12, 1], [2, 2, 11], far], dice: [1, 6, 6, 6] }); truck(g, 'atelier'); pickOn(g, 'Bosse de la tourelle'); assert.deepEqual([0, 1].map(i => P(g, i).dmg.length), [1, 0]); g.go(1); g.end0();
// Feu : un seul pour tout le camion, la brûlure touche le tracteur ; corrosion : un point de moins, jamais moins d'un
g = C3({ mods: ['camion', 'routes'], pieces: [...rigs, far], fire: [0], rolls: [['brasier', 'brulure']], dmg: [{ type: 'pneu' }] }); truck(g); assert.equal(P(g, 0).dmg.length, 1); assert.equal(P(g, 0).x, 13); g.end0();
g = C3({ mods: ['camion', 'routes'], pieces: [...rigs, far], dice: [3, 5, 5, 5], acid: [0] }); truck(g); assert.equal(g.S.mv.pts, 1); g.go(1); g.end0();
// Fuite sur une remorque : le camion est corrodé, pas la case. Éclats : les sections sont ignorées
g = vs({ mods: ['routes'], pieces: [[2, 2, 10], ...rigB], rolls: [['tir', 'P']], dmg: [{ type: 'fuite' }] }); sends(g, 2); g.go(1); g.answer({ yes: false }); g.answer({ target: 5 }); assert(P(g, 3).acid && !P(g, 5).acid); assert.deepEqual(g.S.acid, {}); g.end0();
g = vs({ pieces: [[2, 2, 10], [0, 2, 17], ...rigB], rolls: [['tir', 'P'], ['direction', 0]], dmg: [{ type: 'eclats' }, { type: 'bosse' }] }); sends(g, 2); g.go(1); g.answer({ yes: false }); g.answer({ target: 5 }); assert.equal(P(g, 0).dmg.length, 1); g.end0();
// Défilement : une remorque laissée derrière est perdue ; le tracteur qui passe la ligne gagne
g = C3({ pieces: [[0, 2, 29], [1, 2, 28], [2, 2, 9], far] }); truck(g); g.go(1); assert.deepEqual([0, 1, 2].map(i => P(g, i).alive), [true, true, false]); done++;
g = C3({ pieces: [[0, 2, 29], [1, 2, 28], far], last: true }); truck(g); g.go(1); assert.equal(g.over.how, 'course'); g.end0();
// Trois tours, sans roue libre
g = C3({ pieces: [...rigs, far] }); P(g, 0).played = true; assert.deepEqual([g.request.wheel, g.request.pieces], [false, [0]]); done++;

/* ---------- choix en même temps ---------- */
// Améliorations : chacun répond quand il veut, les cartes ne passent que quand tous ont choisi, et l'ordre des réponses ne change rien
{
  const cfg = { names: ['A', 'B', 'C'], seed: 9, cards: true, quiet: true, mods: ['cartes'] }, h = new Game(cfg), k = new Game(cfg), hand = (g, id) => [g.request, ...g.request.also].find(q => q.player === id);
  const passed = hand(h, 0).options.slice(1).map(o => o.token);
  h.answer({ pick: 0, by: 2 }); assert(!hand(h, 2)); assert.equal(h.refuse(h.request, { pick: 0, by: 2 }), 'Choix impossible'); assert(h.canUndo()); assert.equal(h.last(), 2);
  h.answer({ pick: 0, by: 0 }); assert.equal(h.request.player, 1); h.answer({ pick: 0, by: 1 }); assert(!h.canUndo());
  assert.deepEqual(hand(h, 1).options.map(o => o.token), passed);
  for (let i = 0; i < 3; i++) k.answer({ pick: 0 });
  assert.deepEqual(h.request, k.request); done++;
}

console.log(done + ' situations conformes aux règles');
