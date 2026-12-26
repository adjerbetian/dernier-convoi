/* Dernier Convoi : moteur de règles, sans affichage.
   Une partie = une configuration + une graine + la liste des réponses des joueurs.
   Rejouer la même liste redonne exactement la même partie (annulation, reprise, jeu en ligne).
   Les numéros de section renvoient aux règles. */
(function (root) {
'use strict';

const DIRS = ['avant', 'avant-droite', 'arrière-droite', 'arrière', 'arrière-gauche', 'avant-gauche'];
const ARC = [5, 0, 1];
const ROWS = 'ABCDEF';
const SIZE = { L: 1, E: 1, M: 2, P: 3 };
const KIND = { L: 'S', M: 'M', P: 'L', E: 'épave' };   // affichage : S petit, M moyen, L gros ; les codes L, M, P (léger, moyen, lourd) restent internes
/** « de Rouge », mais « d’Alexandre ». */
const of = name => (/^[aeiouyàâäéèêëîïôöùûüœæ]/i.test(name) ? 'd’' : 'de ') + name;
const DICE = {
  mouvement: [1, 2, 3, 4, 5, 6],
  route: [1, 1, 2, 2, 3, 3],
  tir: ['', '', 'P', 'MP', 'MP', 'LMP'],
  collision: ['dessous', 'dessous', 'dessous', 'dessous', 'dessus', 'dessus'],
  direction: [0, 1, 2, 3, 4, 5],
  cascade: [1, 2, 2, 3, 3, 4],
};
const DANGER = { mine: 8, huile: 6, epave: 5, boue: 5, route: 4 };
const DAMAGE = { bosse: 6, embardee: 6, eclats: 4, sonne: 4, explosion: 4 };
const DANGER_NAME = { mine: 'Mine', huile: 'Huile', epave: 'Épave', boue: 'Boue', route: 'Route dégagée' };
const DAMAGE_NAME = { bosse: 'Bosse', embardee: 'Embardée', eclats: 'Éclats', sonne: 'Sonné', explosion: 'Explosion' };
const MAX_WRECKS = 5;
const ORDER_DICE = { frappe: [1, 2, 3, 4, 5, 6], turbo: [1, 2, 3], derapage: [3, 4, 5], reparation: [6] };

const PLATES = {
  '1A': ['Esplanade', '....3.....', '===2====4=', '=====3====', '====4==2==', '==2====3==', '.....4..2.'],
  '1B': ['Piste fendue', '..#...3...', '====2===4=', '==3==##===', '====4====2', '===2==3===', '...~~...4.'],
  '2A': ['Gué boueux', '.~~.!....#', '==~~==?===', '=?==~~====', '====?=~==?', '==~=====~=', '..#.!...~.'],
  '2B': ['Double virage', '...##.....', '?==..==?==', '===?..====', '====...=?=', '=?===..===', '.!.....##.'],
  '3A': ['Carrière', '#...!...#.', '===?==..==', '==##===?==', '==##==?===', '=?=====..=', '...~!.#...'],
  '3B': ['Pont rompu', '####...#..', '.=?=====?=', '===?=##===', '=====##=?=', '.==?====..', '####.!....'],
  '4A': ['Marécage', '~~..#..~~.', '~==?==~~==', '===~~==?==', '=?==~~====', '==~===?=~?', '.~~.!...~~'],
  '4B': ['Ligne droite', '.!......!.', '=====?====', '==?=====?=', '=====?====', '==?=======', '....!...#.'],
  '5A': ['Défilé', '####..####', '.===?==.#.', '==?=#==?==', '===?#=?===', '.=====?=..', '###....###'],
  '5B': ['Chantier', '..!..#....', '==?=~=.===', '=..==?==#=', '==#===?=..', '?===~====?', '..#...!...'],
};

function step(r, x, d) {
  const odd = r & 1;
  switch (d) {
    case 0: return [r, x + 1];
    case 1: return [r + 1, x + odd];
    case 2: return [r + 1, x - 1 + odd];
    case 3: return [r, x - 1];
    case 4: return [r - 1, x - 1 + odd];
    default: return [r - 1, x + odd];
  }
}

const WIN = Symbol('fin');

class Game {
  constructor(cfg, answers = []) {
    this.cfg = cfg;
    this.seed = cfg.seed >>> 0;
    this.info = 0;            // augmente dès qu'une information nouvelle apparaît (dé, jeton)
    this.events = [];
    this.log = [];            // tout ce qui a été annoncé depuis le début, retrouvé en rejouant
    this.answers = [];
    this.marks = [];
    this.quiet = true;
    this.S = null;
    this.over = null;
    this.gen = this.play();
    this.advance();
    for (const a of answers) this.answer(a);
    this.quiet = !!cfg.quiet;
    if (answers.length) this.events = [];
  }

  /* ---------- dialogue avec l'extérieur ---------- */
  advance(a) {
    const n = this.gen.next(a);
    this.request = n.done ? null : n.value;
  }
  answer(a) {
    if (!this.request) throw new Error('La partie est terminée');
    const why = this.refuse(this.request, a);
    if (why) throw new Error(why);
    this.marks.push({ info: this.info, player: this.request.player });
    this.answers.push(a);
    this.advance(a);
  }
  refuse(q, a) {
    if (!a || typeof a !== 'object') return 'Réponse vide';
    if (q.type === 'roll') return a.roll === true ? '' : 'Il faut lancer les dés';
    if (q.type === 'reveal') return a.reveal === true ? '' : 'Il faut retourner la carte';
    const S = this.S;
    if (q.type === 'assign') {
      if (!q.dice.includes(a.die)) return 'Dé indisponible';
      if (!q.pieces.includes(a.piece)) return 'Véhicule indisponible';
    } else if (q.type === 'order') {
      if (a.order == null) return '';
      const o = Object.hasOwn(q.orders, a.order) && q.orders[a.order];
      if (!o || !o.dice.includes(a.die)) return 'Ordre impossible';
      if (a.order === 'frappe' && !(Number.isInteger(a.r) && Number.isInteger(a.x) && this.isFree(a.r, a.x))) return 'Case occupée';
      if (a.order === 'reparation') {
        const p = o.pieces.includes(a.piece) && S.pieces[a.piece];
        if (!p || !Number.isInteger(a.token) || !p.dmg[a.token]) return 'Dégât introuvable';
      }
    } else if (q.type === 'move') {
      if (!Number.isInteger(a.option) || !q.options[a.option]) return 'Case hors de portée';
    } else if (q.type === 'shoot') {
      if (a.target != null && !q.targets.includes(a.target)) return 'Cible hors de portée';
    } else if (typeof a.yes !== 'boolean') return 'Réponse attendue : oui ou non';
    return '';
  }
  canUndo() {
    const m = this.marks[this.marks.length - 1];
    return !!m && m.info === this.info && !!this.request && m.player === this.request.player;
  }
  undone() { return new Game(this.cfg, this.answers.slice(0, -1)); }

  /** Ce que tout le monde peut voir : les jetons cachés restent cachés. */
  view() {
    const S = this.S, tokens = {};
    for (const k in S.tokens) tokens[k] = S.tokens[k].up ? S.tokens[k].type : '?';
    return structuredClone({
      players: S.players, pieces: S.pieces.filter(p => p.alive), tokens, plates: S.plates, base: S.base,
      last: S.last, round: S.round, turn: S.turn, active: S.active, first: S.first, road: S.road, mv: S.mv,
      wrecks: S.pieces.filter(p => p.alive && p.size === 'E').length, over: this.over,
    });
  }
  say(kind, text, extra) {
    if (text) this.log.push({ kind, text, player: this.S.active, round: this.S.round, dice: extra && extra.dice });
    if (!this.quiet) this.events.push({ kind, text, ...extra, view: this.view() });
  }

  /* ---------- hasard ---------- */
  rnd(n) {
    this.info++;
    let t = this.seed = (this.seed + 0x6D2B79F5) | 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * n);
  }
  roll(die) { return DICE[die][this.rnd(6)]; }
  /** Attend que ce joueur lance ces dés, puis renvoie les résultats. ask : pourquoi il les lance. */
  *toss(player, dice, ask, extra) {
    yield { type: 'roll', player, dice, ask, ...extra };
    return dice.map(d => this.roll(d));
  }
  /** Attend que le joueur concerné retourne une carte : what vaut danger ou degat. Les parties commencées avant cette règle (cfg.cards absent) s'en passent. */
  *turnOver(p, what, ask, cell) {
    if (!this.cfg.cards) return;
    yield { type: 'reveal', player: this.keeper(p), what, piece: p.id, cell, ask };
  }
  keeper(p) { const own = this.S.players[p.owner]; return own && own.alive ? own.id : this.S.active; }
  /** Les dés qui décident du sort d'une pièce : son propriétaire les lance, le joueur actif pour une épave. */
  *fate(p, dice, ask) {
    return yield* this.toss(this.keeper(p), dice, ask, { piece: p.id });
  }
  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = this.rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  draw(deck) {
    if (!deck.pile.length) { deck.pile = this.shuffle(deck.out); deck.out = []; }
    this.info++;
    return deck.pile.pop();
  }

  /* ---------- lecture du plateau ---------- */
  end() { return this.S.base + 30; }
  printed(r, x) {
    const S = this.S, pl = S.plates[Math.floor((x - S.base) / 10)];
    if (!pl || r < 0 || r > 5 || x < S.base) return null;
    return PLATES[pl.face][r + 1][x - pl.base];
  }
  terrain(r, x) {
    const t = this.S.tokens[r + ',' + x];
    if (t && t.up && t.type === 'boue') return '~';
    if (t && t.up && t.type === 'route') return '=';
    const c = this.printed(r, x);
    if (c === '?') return '=';
    if (c === '!') return '.';
    if (c >= '2' && c <= '4') return r === 0 || r === 5 ? '.' : '=';
    return c;
  }
  at(r, x, not) {
    return this.S.pieces.find(p => p.alive && !p.waiting && p.r === r && p.x === x && p !== not);
  }
  droneAt(r, x) { return this.S.players.find(p => p.drone && p.drone.r === r && p.drone.x === x); }
  isFree(r, x) {
    const t = this.terrain(r, x);
    return t != null && t !== '#' && !this.S.tokens[r + ',' + x] && !this.at(r, x) && !this.droneAt(r, x);
  }
  ok(p) { return p.alive && p.size !== 'E' && p.dmg.length < 2; }
  fleet(o) { return this.S.pieces.filter(p => p.owner === o && this.ok(p)); }
  targets(r, x) {
    return ARC.map(d => this.at(...step(r, x, d))).filter(Boolean).map(p => p.id);
  }
  where(r, x) {
    const S = this.S, pl = S.plates[Math.floor((x - S.base) / 10)];
    return ROWS[r] + (((x % 10) + 10) % 10 + 1) + (pl ? ' (' + PLATES[pl.face][0] + ')' : '');
  }
  name(p) {
    return p.size === 'E' ? 'l’épave' : 'le ' + KIND[p.size] + ' ' + of(this.S.players[p.owner].name);
  }
  Name(p) { const n = this.name(p); return n[0].toUpperCase() + n.slice(1); }

  /* ---------- 7. mise en place ---------- */
  *setup() {
    const n = this.cfg.names.length;
    const make = o => { const pile = []; for (const k in o) for (let i = 0; i < o[k]; i++) pile.push(k === 'embardee' ? { type: k, dir: i } : { type: k }); return this.shuffle(pile); };
    const S = this.S = {
      n, players: this.cfg.names.map((name, id) => ({ id, name, alive: true, dice: [], order: null, drone: null })),
      pieces: [], tokens: {}, plates: [], base: 0, laid: 0, last: false,
      danger: { pile: make(DANGER), out: [] }, damage: { pile: make(DAMAGE), out: [] },
      deck: [], round: 0, turn: 0, active: 0, first: 0, road: 0, mv: null,
    };
    for (const pl of S.players) for (const size of 'LMP')
      S.pieces.push({ id: S.pieces.length, owner: pl.id, size, r: 0, x: -1, waiting: true, alive: true, dmg: [], die: 0, played: false, wheels: 0, stop: 0 });
    S.deck = this.shuffle([2, 3, 4, 5].map(k => k + 'AB'[this.rnd(2)]));
    const start = this.cfg.start === 'A' || this.cfg.start === 'B' ? this.cfg.start : 'AB'[this.rnd(2)];
    this.lay('1' + start); this.lay(S.deck.shift()); this.lay(S.deck.shift());
    // Premier joueur : total le plus faible, les ex æquo relancent.
    const sum = p => p.dice.reduce((a, d) => a + d.v, 0);
    let tied = S.players;
    for (;;) {
      for (const p of tied) p.dice = [];
      for (const p of tied) yield* this.four(p, tied.length < S.n ? 'Égalité ! Relance tes quatre dés.' : 'Lance tes quatre dés. Le plus petit total commence.', true);
      const low = Math.min(...tied.map(sum));
      tied = tied.filter(p => sum(p) === low);
      if (tied.length === 1) break;
    }
    S.first = S.active = tied[0].id;
  }
  *four(p, ask, total) {
    this.S.active = p.id;
    const v = yield* this.toss(p.id, Array(4).fill('mouvement'), ask);
    p.dice = v.map(v => ({ v, used: null }));
    this.say('dice', p.name + ' lance ses dés' + (total ? ', total ' + v.reduce((a, b) => a + b) : '') + '.', { roller: p.id, dice: v.map(v => ['mouvement', v]) });
  }
  lay(face) {
    const S = this.S, base = S.base + S.plates.length * 10;
    S.plates.push({ face, base }); S.laid++;
    PLATES[face].slice(1).forEach((line, r) => [...line].forEach((c, i) => {
      if (c === '?' || c === '!' || (c >= '2' && c <= '4' && +c <= S.n)) {
        const t = this.draw(S.danger);
        if (t) S.tokens[r + ',' + (base + i)] = { type: t.type, up: false };
      }
    }));
    if (S.n === 2 && S.laid === 5) S.last = true;
  }

  /* ---------- 8. manche ---------- */
  *play() {
    yield* this.setup();
    const S = this.S;
    try {
      for (;;) {
        S.round++;
        for (const p of S.players) p.order = null;
        for (const p of S.pieces) { p.die = 0; p.played = false; p.wheels = 0; }
        S.active = S.first; S.turn = 1; S.road = 0;
        if (S.round > 1) for (const p of S.players) p.dice = [];
        this.say('round', 'Manche ' + S.round + '. ' + S.players[S.first].name + (S.round > 1 ? ' commence.' : ' a le plus petit total et commence.'));
        if (S.round > 1) for (let i = 0; i < S.n; i++) { const p = S.players[(S.first + i) % S.n]; if (p.alive) yield* this.four(p, 'Nouvelle manche : lance tes quatre dés.'); }
        S.active = S.first;
        [S.road] = yield* this.toss(S.first, ['route'], 'Tu es premier joueur : lance le dé de route.');
        this.say('dice', 'Le dé de route indique ' + S.road + '.', { roller: S.first, dice: [['route', S.road]] });
        for (S.turn = 1; S.turn <= 3; S.turn++)
          for (let i = 0; i < S.n; i++) {
            const pl = S.players[(S.first + i) % S.n];
            if (!pl.alive) continue;
            S.active = pl.id;
            yield* this.takeTurn(pl);
            this.endTurn(pl);
          }
        do S.first = (S.first + 1) % S.n; while (!S.players[S.first].alive);
      }
    } catch (e) {
      if (e !== WIN) throw e;
      S.mv = null;
      this.say('win', this.over.text);
    }
  }
  win(pl, how) {
    this.over = { winner: pl.id, how, text: pl.name + (how === 'course' ? ' franchit la ligne d’arrivée et gagne !' : ' est le dernier convoi en course et gagne !') };
    throw WIN;
  }

  /* ---------- 9. tour ---------- */
  *takeTurn(pl) {
    const S = this.S, mine = this.fleet(pl.id), fresh = mine.filter(p => !p.played), wheel = !fresh.length;
    const dice = () => pl.dice.map((d, i) => d.used ? -1 : i).filter(i => i >= 0);
    const a = yield { type: 'assign', player: pl.id, wheel, dice: dice(), pieces: (wheel ? mine.filter(p => p.wheels < 2) : fresh).map(p => p.id) };
    const v = S.pieces[a.piece], die = pl.dice[a.die];
    if (wheel) {
      die.used = 'roue libre'; v.wheels++;
      this.say('assign', pl.name + ' joue ' + this.name(v) + ' en roue libre.', { piece: v.id });
      S.mv = { id: v.id, pts: 1, road: false, skid: false, halt: false, wheel: true };
      yield* this.oneStep(v);
    } else {
      die.used = v.size; v.played = true; v.die = die.v;
      this.say('assign', pl.name + ' affecte un ' + die.v + ' à son ' + KIND[v.size] + '.', { piece: v.id });
      const boost = yield* this.order(pl, v, dice());
      if (this.ok(v)) yield* this.drive(v, die.v + boost.turbo, boost.skid);
    }
    S.mv = null;
    if (this.ok(v) && !v.waiting && S.round > 1) yield* this.shoot(pl, v.r, v.x, v.id);
  }

  /* ---------- 10. ordres ---------- */
  *order(pl, v, dice) {
    const S = this.S, res = { turbo: 0, skid: false };
    if (pl.order) return res;
    const orders = {};
    for (const o in ORDER_DICE) {
      const d = dice.filter(i => ORDER_DICE[o].includes(pl.dice[i].v));
      if (!d.length || (o === 'frappe' && S.round === 1)) continue;
      orders[o] = { dice: d };
      if (o === 'reparation') {
        orders[o].pieces = S.pieces.filter(p => p.alive && p.owner === pl.id && p.dmg.length).map(p => p.id);
        if (!orders[o].pieces.length) delete orders[o];
      }
    }
    if (!Object.keys(orders).length) return res;
    const a = yield { type: 'order', player: pl.id, piece: v.id, orders };
    if (a.order == null) return res;
    const d = pl.dice[a.die];
    d.used = a.order; pl.order = a.order;
    if (a.order === 'turbo') {
      res.turbo = d.v;
      this.say('order', 'Turbo : ' + d.v + ' points de plus.', { piece: v.id });
    } else if (a.order === 'derapage') {
      res.skid = true;
      this.say('order', 'Dérapage : le premier véhicule rencontré sera traversé.', { piece: v.id });
    } else if (a.order === 'reparation') {
      const p = S.pieces[a.piece], was = this.ok(p), t = p.dmg.splice(a.token, 1)[0];
      S.damage.out.push(t);
      this.say('order', 'Réparation : ' + DAMAGE_NAME[t.type] + ' retiré, ' + this.name(p) + (was ? ' est remis à neuf.' : ' repart.'), { piece: p.id });
    } else {
      pl.drone = { r: a.r, x: a.x };
      this.say('order', 'Frappe : le drone ' + of(pl.name) + ' se pose en ' + this.where(a.r, a.x) + '.', { cell: [a.r, a.x] });
      yield* this.shoot(pl, a.r, a.x, null);
    }
    return res;
  }

  /* ---------- 11. déplacement ---------- */
  *drive(v, pts, skid) {
    const mv = this.S.mv = { id: v.id, pts, road: v.waiting || this.terrain(v.r, v.x) === '=', skid, halt: false, wheel: false };
    while (mv.pts > 0 && !mv.halt) yield* this.oneStep(v);
    if (mv.halt || !mv.road || !this.ok(v)) return;
    const a = yield { type: 'bonus', player: v.owner, piece: v.id, n: this.S.road };
    if (!a.yes) return;
    mv.pts = this.S.road; mv.bonus = true;
    this.say('bonus', 'Bonus de route : ' + mv.pts + (mv.pts > 1 ? ' cases.' : ' case.'), { piece: v.id });
    while (mv.pts > 0 && !mv.halt) yield* this.oneStep(v);
  }
  *oneStep(v) {
    const S = this.S;
    const cells = v.waiting ? [0, 1, 2, 3, 4, 5].map(r => [r, S.base]) : ARC.map(d => step(v.r, v.x, d)).filter(c => c[0] >= 0 && c[0] <= 5);
    const options = cells.map(([r, x]) => {
      const t = this.terrain(r, x);
      return { r, x, terrain: t, cost: S.mv.wheel ? 0 : t === '~' ? 2 : 1 };
    });
    const a = yield { type: 'move', player: v.owner, piece: v.id, options };
    const c = options[a.option];
    yield* this.goTo(v, c.r, c.x, true);
  }
  /** Fait entrer une pièce dans une case, volontairement ou non, et applique tout ce qui en découle. */
  *goTo(p, r, x, vol) {
    const S = this.S, mv = S.mv && S.mv.id === p.id ? S.mv : null;
    if (r < 0 || r > 5 || x < S.base) return this.kill(p, 'sort de la route');
    if (x >= this.end()) { if (S.last) return this.finish(p); this.scroll(p); }
    p.r = r; p.x = x; p.waiting = false;
    const t = this.terrain(r, x);
    if (vol && mv) mv.pts = mv.wheel ? 0 : Math.max(0, mv.pts - (t === '~' ? 2 : 1));
    this.say('move', '', { piece: p.id });
    if (t === '#') return this.kill(p, 's’écrase contre un obstacle');
    const key = r + ',' + x, tk = S.tokens[key];
    let stay = true;
    if (tk) {
      const fresh = !tk.up;
      if (fresh) {
        yield* this.turnOver(p, 'danger', this.Name(p) + ' arrive sur un danger. Retourne la carte !', [r, x]);
        tk.up = true; this.info++;
        this.say('token', DANGER_NAME[tk.type] + ' révélée en ' + this.where(r, x) + '.', { cell: [r, x], token: tk.type, card: { kind: 'danger', type: tk.type } });
      }
      if (tk.type === 'mine' || tk.type === 'epave') { delete S.tokens[key]; S.danger.out.push({ type: tk.type }); }
      if (tk.type === 'boue' && fresh && vol && mv && mv.pts > 0) mv.pts--;
      if (tk.type === 'epave' && S.pieces.filter(q => q.alive && q.size === 'E').length < MAX_WRECKS)
        S.pieces.push({ id: S.pieces.length, owner: -1, size: 'E', r, x, waiting: false, alive: true, dmg: [], stop: 0 });
      if (mv && this.terrain(r, x) !== '=') mv.road = false;
      if (tk.type === 'mine') { stay = false; yield* this.damage(p); }
      if (tk.type === 'huile') {
        stay = false;
        const [d] = yield* this.fate(p, ['direction'], this.Name(p) + ' glisse sur l’huile : vers où ?');
        this.say('dice', this.Name(p) + ' glisse vers l’' + DIRS[d] + '.', { piece: p.id, dice: [['direction', d]] });
        yield* this.goTo(p, ...step(r, x, d), false);
      }
    } else if (mv && t !== '=') mv.road = false;
    if (!stay || !p.alive) return;
    const o = this.at(r, x, p);
    if (!o) return;
    if (mv && mv.skid && mv.pts > 0) {
      mv.skid = false;
      this.say('order', this.Name(p) + ' dérape et évite ' + this.name(o) + '.', { piece: p.id });
      return;
    }
    yield* this.collide(p, o);
  }
  halt(p) { p.stop++; const mv = this.S.mv; if (mv && mv.id === p.id) { mv.pts = 0; mv.halt = true; } }

  /* ---------- 13. collisions ---------- */
  *collide(p, o) {
    const S = this.S;
    this.halt(p); this.halt(o);
    let who, dir;
    const dice = ['collision', 'direction'], cast = found => {
      [who, dir] = found;
      const hit = who === 'dessus' ? p : o;
      this.say('dice', this.Name(hit) + ' est poussé' + (hit.size === 'E' ? 'e' : '') + ' vers l’' + DIRS[dir] + '.', { piece: hit.id, dice: [['collision', who], ['direction', dir]] });
    };
    this.say('crash', 'Collision : ' + this.name(p) + ' percute ' + this.name(o) + '.', { cell: [p.r, p.x], by: p.owner, to: o.owner, size: o.size });
    cast(yield* this.fate(p, dice, 'Collision ! Qui est poussé, et vers où ?'));
    if (SIZE[p.size] !== SIZE[o.size]) {
      const big = SIZE[p.size] > SIZE[o.size] ? p : o;
      if (S.players[big.owner].alive) {
        const pushed = who === 'dessus' ? p : o, to = step(pushed.r, pushed.x, dir);
        const a = yield { type: 'reroll', player: big.owner, piece: big.id, pushed: pushed.id, dir, to };
        if (a.yes) { this.say('order', S.players[big.owner].name + ' exige une relance.'); cast(dice.map(d => this.roll(d))); }
      }
    }
    const hit = who === 'dessus' ? p : o;
    yield* this.goTo(hit, ...step(hit.r, hit.x, dir), false);
  }

  /* ---------- 14. tir ---------- */
  *shoot(pl, r, x, piece) {
    const targets = this.targets(r, x);
    if (!targets.length) return;
    const a = yield { type: 'shoot', player: pl.id, piece, from: [r, x], targets };
    if (a.target == null) return;
    const t = this.S.pieces[a.target], face = this.roll('tir'), hit = face.includes(t.size === 'E' ? 'L' : t.size);
    this.say('shot', (hit ? 'Touché : ' : 'Raté : ') + this.name(t) + (hit ? ' subit un dégât' : ' s’en sort') + ' (le dé touche ' + ({ '': 'personne', P: 'les L', MP: 'les M et L', LMP: 'toutes les tailles' })[face] + ').', { from: [r, x], cell: [t.r, t.x], hit, by: pl.id, to: t.owner, size: t.size, dice: [['tir', face]] });
    if (hit) yield* this.damage(t);
  }

  /* ---------- 15. dégâts ---------- */
  *damage(p) {
    const S = this.S;
    this.halt(p);
    if (p.size === 'E') return this.kill(p, 'est détruite');
    if (p.dmg.length >= 2) return this.kill(p, 'était déjà hors service et explose');
    yield* this.turnOver(p, 'degat', this.Name(p) + ' est touché. Retourne la carte dégât !', [p.r, p.x]);
    const t = this.draw(S.damage);
    p.dmg.push(t);
    this.say('damage', this.Name(p) + ' : ' + DAMAGE_NAME[t.type] + (t.type === 'embardee' ? ' vers l’' + DIRS[t.dir] : '') + (p.dmg.length === 2 ? '. Hors service !' : '.'), { piece: p.id, cell: [p.r, p.x], card: { kind: 'degat', type: t.type, dir: t.dir } });
    if (t.type === 'embardee') yield* this.goTo(p, ...step(p.r, p.x, t.dir), false);
    else if (t.type === 'eclats') {
      const [d] = yield* this.fate(p, ['direction'], 'Éclats : dans quelle direction partent-ils ?');
      let [r, x] = step(p.r, p.x, d), o = null;
      while (!o && this.terrain(r, x) != null) { o = this.at(r, x); if (!o) [r, x] = step(r, x, d); }
      this.say('dice', 'Éclats vers l’' + DIRS[d] + (o ? ' : ' + this.name(o) + ' est touché.' : ' : personne n’est touché.'), { piece: p.id, dice: [['direction', d]], ...(o ? { cell: [o.r, o.x] } : {}) });
      if (o) yield* this.damage(o);
    } else if (t.type === 'sonne') {
      const [n] = yield* this.fate(p, ['cascade'], this.Name(p) + ' est sonné : combien de cases en zigzag ?');
      this.say('dice', this.Name(p) + ' part en zigzag sur ' + n + (n > 1 ? ' cases.' : ' case.'), { piece: p.id, dice: [['cascade', n]] });
      for (let i = 0; i < n; i++) {
        const mark = p.stop, [d] = yield* this.fate(p, ['direction'], 'Zigzag, case ' + (i + 1) + ' sur ' + n + ' : vers où ?');
        this.say('dice', 'Zigzag vers l’' + DIRS[d] + '.', { piece: p.id, dice: [['direction', d]] });
        yield* this.goTo(p, ...step(p.r, p.x, d), false);
        if (!p.alive || p.stop !== mark) break;
      }
    } else if (t.type === 'explosion') {
      const [d, n] = yield* this.fate(p, ['direction', 'cascade'], this.Name(p) + ' explose : projeté où, et de combien de cases ?');
      this.say('dice', this.Name(p) + ' est projeté de ' + n + (n > 1 ? ' cases' : ' case') + ' vers l’' + DIRS[d] + '.', { piece: p.id, dice: [['direction', d], ['cascade', n]] });
      let r = p.r, x = p.x;
      for (let i = 0; i < n; i++) {
        [r, x] = step(r, x, d);
        if (r < 0 || r > 5 || x < S.base) return this.kill(p, 'est projeté hors de la route');
        if (x >= this.end()) { if (S.last) return this.finish(p); this.scroll(p); }
      }
      yield* this.goTo(p, r, x, false);
    }
  }

  /* ---------- 18 à 20. défilement, éliminations, fin ---------- */
  scroll(p) {
    const S = this.S, old = S.plates[0], cut = old.base + 10;
    for (const q of S.pieces) if (q.alive && !q.waiting && q !== p && q.x < cut) this.kill(q, 'est abandonné derrière le convoi');
    for (const pl of S.players) if (pl.drone && pl.drone.x < cut) pl.drone = null;
    for (const k in S.tokens) if (+k.split(',')[1] < cut) { S.danger.out.push({ type: S.tokens[k].type }); delete S.tokens[k]; }
    S.deck.push(old.face[0] + (old.face[1] === 'A' ? 'B' : 'A'));
    S.plates.shift(); S.base += 10;
    this.lay(S.deck.shift());
    this.say('scroll', 'La route défile : ' + PLATES[S.plates[2].face][0] + (S.last ? ' est le dernier plateau.' : ' apparaît.'));
  }
  finish(p) {
    if (this.ok(p)) { p.x = this.end(); p.waiting = false; this.win(this.S.players[p.owner], 'course'); }
    this.kill(p, 'quitte la route par l’avant');
  }
  kill(p, why) {
    this.halt(p);
    p.alive = false;
    this.S.damage.out.push(...p.dmg); p.dmg = [];
    this.say('kill', this.Name(p) + ' ' + why + '.', p.waiting ? {} : { cell: [p.r, p.x] });
  }
  endTurn(active) {
    const S = this.S;
    for (const p of S.pieces) if (p.alive && !p.waiting && this.droneAt(p.r, p.x)) this.kill(p, 'est détruit par le drone');
    for (const pl of S.players) if (pl.alive && !this.fleet(pl.id).length) {
      pl.alive = false; pl.drone = null;
      this.say('out', pl.name + ' est éliminé.');
      if (S.n > 2 && !S.last) { S.last = true; this.say('scroll', 'Le plateau de tête devient le dernier : ligne d’arrivée en vue.'); }
    }
    const left = S.players.filter(p => p.alive);
    if (left.length <= 1) this.win(left[0] || active, 'survie');
  }
}

root.Convois = { of, Game, DICE, PLATES, DIRS, ARC, ROWS, KIND, SIZE, step, DANGER_NAME, DAMAGE_NAME, ORDER_DICE };
})(typeof window === 'undefined' ? globalThis : window);
