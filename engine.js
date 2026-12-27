/* Dernier Convoi : moteur de règles, sans affichage.
   Une partie = une configuration + une graine + la liste des réponses des joueurs.
   Rejouer la même liste redonne exactement la même partie (annulation, reprise, jeu en ligne).
   Les numéros de section renvoient aux règles. */
(function (root) {
'use strict';

const DIRS = ['avant', 'avant-droite', 'arrière-droite', 'arrière', 'arrière-gauche', 'avant-gauche'];
const ARC = [5, 0, 1];
const ROWS = 'ABCDEF';
const SIZE = { B: 0, L: 1, E: 1, M: 2, P: 3, T: 3, U: 3, C: 3 };
const KIND = { L: 'S', M: 'M', P: 'L', E: 'épave', B: 'moto', T: 'tracteur', U: 'tourelle', C: 'citerne' };   // affichage : S petit, M moyen, L gros ; les codes L, M, P (léger, moyen, lourd) restent internes
/** Équipes possibles pour un joueur : cfg.kinds en donne une par joueur, un convoi si rien n'est dit. */
const TEAMS = { convoi: { name: 'Convoi', about: '3 véhicules et un drone' }, meute: { name: 'La Meute', about: '5 motos', mod: 'meute' }, camion: { name: 'Le Mastodonte', about: '1 camion et 2 remorques', mod: 'camion' } };
/** Pièces d'une équipe au départ. T, U, C : tracteur, tourelle et citerne du Mastodonte, dans l'ordre où elles se suivent. */
const CREW = { convoi: 'LMP', meute: 'BBBBB', camion: 'TUC' };
/** « de Rouge », mais « d’Alexandre ». */
const of = name => (/^[aeiouyàâäéèêëîïôöùûüœæ]/i.test(name) ? 'd’' : 'de ') + name;
const DICE = {
  mouvement: [1, 2, 3, 4, 5, 6],
  route: [1, 1, 2, 2, 3, 3],
  tir: ['LM', 'M', 'P', 'P', 'P', 'LMP'],
  collision: ['dessous', 'dessous', 'dessous', 'dessous', 'dessus', 'dessus'],
  direction: [0, 1, 2, 3, 4, 5],
  cascade: [1, 2, 2, 3, 3, 4],
  brasier: ['eteint', 'eteint', 'panique', 'panique', 'fournaise', 'brulure'],
};
/** Dé de tir d'avant le format 4, pour rejouer les coups déjà joués avec lui (voir migration.js). */
const OLD_SHOT = ['', '', 'P', 'MP', 'MP', 'LMP'];
const DANGER = { mine: 8, huile: 6, epave: 5, boue: 5, route: 4 };
const DAMAGE = { bosse: 6, embardee: 6, eclats: 4, sonne: 4, explosion: 4 };
// module A, Routes infernales : jetons ajoutés, marqueurs disponibles
const DANGER_A = { nappe: 4, toxique: 4, tremplin: 3, citerne: 3, caisse: 2 };
const DAMAGE_A = { incendie: 4, fuite: 2, pneu: 2 };
const FIRES = 16, ACIDS = 12;
const DANGER_NAME = { mine: 'Mine', huile: 'Huile', epave: 'Épave', boue: 'Boue', route: 'Route dégagée', nappe: 'Nappe en feu', toxique: 'Flaque toxique', tremplin: 'Tremplin', citerne: 'Citerne', caisse: 'Caisse de pièces' };
const DAMAGE_NAME = { bosse: 'Bosse', embardee: 'Embardée', eclats: 'Éclats', sonne: 'Sonné', explosion: 'Explosion', incendie: 'Incendie', fuite: 'Fuite corrosive', pneu: 'Pneu crevé' };
/** Effet de chaque face du dé de brasier, en très court. */
const BLAZE_SIGN = { eteint: 'éteint', panique: '+1', fournaise: '+2', brulure: '1 dégât' };
const BLAZE_NAME = { eteint: 'Éteint', panique: 'Panique', fournaise: 'Fournaise', brulure: 'Brûlure' };
/** Extensions qu'on peut choisir à la création : cfg.mods en est la liste. */
const MODS = {
  routes: { name: 'Routes infernales', about: 'Feu, corrosion, tremplins et 8 nouveaux tronçons de route.' },
  brutale: { name: 'Variante brutale', about: 'Après le départ, uniquement les nouveaux tronçons.', of: 'routes' },
  chefs: { name: 'Chefs', about: 'Chaque joueur choisit un chef, avec un atout et un ordre spécial.' },
  cartes: { name: 'Améliorations', about: 'Chaque véhicule reçoit une carte, choisie au départ parmi celles qui circulent.' },
  meute: { name: 'La Meute', about: 'Un joueur remplace son convoi par cinq motos. Une place de plus à table.' },
  brume: { name: 'Explorateurs', about: 'La carte se découvre à 2 cases des véhicules. La route se sépare, et certaines branches sont barrées de dangers.' },
  camion: { name: 'Le Mastodonte', about: 'Un joueur remplace son convoi par un camion à deux remorques, qui écrase tout. Une place de plus à table.' },
};
const MAX_WRECKS = 5;
const ORDER_DICE = { frappe: [1, 2, 3, 4, 5, 6], turbo: [1, 2, 3], derapage: [3, 4, 5], reparation: [6] };
/** Ordres de la Meute (module D). */
const PACK_DICE = { ralliement: [1, 2, 3, 4, 5, 6], turbo: [1, 2, 3], abordage: [4, 5], renfort: [6] };
const ROOM = p => (p.size === 'T' ? 3 : 2);
/** Ordres du Mastodonte (module C) et nombre de marqueurs Décombres. */
const TRUCK_DICE = { roquette: [1, 2, 3, 4, 5, 6], gaz: [1, 2], largage: [3, 4], atelier: [5, 6] };
const RUBBLE = 8;
const chief = (name, role, perk, special, title, about, turbo, derapage, reparation, dice) => ({ name, role, perk, special, title, about, dice: { frappe: [1, 2, 3, 4, 5, 6], turbo, derapage, reparation, [special]: dice } });
/** Module B, les chefs : un atout (perk), les valeurs de leurs ordres (dice) et un ordre spécial. */
const CHIEFS = {
  solveig: chief('Solveig Marteau', 'la mécanicienne', 'Sa Réparation retire aussi le feu et la corrosion.', 'pieces', 'Pièces de rechange', 'Passe un dégât d’un de tes véhicules à un autre, sans son effet.', [1, 2], [3], [5, 6], [4]),
  bastien: chief('Bastien Plomb', 'l’artilleur', 'Une fois par manche, il peut relancer un tir raté.', 'double', 'Double cible', 'Ce véhicule peut tirer sur deux cibles différentes.', [1, 2], [3], [6], [4, 5]),
  nour: chief('Nour Kilomètre', 'la pilote d’endurance', 'Son bonus de route vaut une case de plus.', 'aspiration', 'Aspiration', 'Si la case devant est occupée : 2 points de plus, et tu traverses l’obstacle.', [1, 2, 3], [4], [6], [5]),
  oskar: chief('Oskar Rempart', 'l’éperonneur', 'Il peut faire relancer toute collision d’un de ses véhicules.', 'charge', 'Charge', 'Au premier véhicule percuté, pas de dés : tu le pousses où tu veux vers l’avant.', [1, 2], [3], [6], [4, 5]),
  iris: chief('Iris Rotor', 'la télépilote', 'Son drone vise les six cases voisines.', 'escorte', 'Escorte', 'Déplace ton drone d’une à trois cases, puis tire.', [1, 2], [3], [6], [4, 5]),
  tibor: chief('Tibor Cendre', 'le saboteur', 'À chaque manche, il ignore la première mine révélée.', 'piege', 'Piège', 'Pioche un danger, regarde-le et pose-le caché à côté du véhicule.', [1, 2], [3], [6], [4, 5]),
  maelle: chief('Maëlle Hasard', 'la joueuse', 'Au début de chaque manche, elle peut relancer un de ses dés.', 'quitte', 'Quitte ou double', 'Relance le dé dépensé : sur 4, 5 ou 6, 4 points de plus. Sinon, rien.', [1, 2, 3], [3, 4], [6], [5]),
  anselme: chief('Anselme Carapace', 'le blindeur', 'À chaque manche, il choisit entre deux cartes pour son premier dégât.', 'bouclier', 'Bouclier', 'Annule le prochain dégât d’un de tes véhicules, jusqu’à la fin de la manche suivante.', [1, 2], [3], [6], [4, 5]),
};
/** Module B, les améliorations : [nom, effet, usage] ; usage vaut manche, partie, ou rien si l'effet est permanent. */
const CARDS = {
  1: ['Compresseur', 'Si le dé affecté est un 1 ou un 2, un point de plus.'],
  2: ['Frein moteur', 'Tu peux t’arrêter avec un point non dépensé.', 'manche'],
  3: ['Chenilles', 'La boue et la boue toxique coûtent 1.'],
  4: ['Pneus cloutés', 'Le véhicule ignore l’huile.'],
  5: ['Suspension haute', 'Le bas-côté ne fait pas perdre le bonus de route.'],
  6: ['Réservoir auxiliaire', 'En roue libre, le véhicule avance d’une ou deux cases.'],
  7: ['Marche arrière', 'Le premier pas peut viser une des trois cases arrière.', 'manche'],
  8: ['Stabilisateurs', 'Embardée et Sonné ne déplacent pas le véhicule.'],
  9: ['Canon long', 'Le véhicule peut aussi viser la deuxième case droit devant lui.'],
  10: ['Tourelle', 'Le véhicule peut viser ses six cases voisines.'],
  11: ['Viseur', 'Relance un tir raté de ce véhicule.', 'manche'],
  12: ['Harpon', 'Sur un tir réussi, tu peux pousser la cible d’une case au lieu du dégât.'],
  13: ['Mitraille', 'Contre un S ou une épave, la face « M » touche aussi.'],
  14: ['Semeur', 'Après le déplacement, pose un danger caché sur la case arrière.', 'manche'],
  15: ['Canon de poupe', 'Le véhicule peut aussi viser ses trois cases arrière.'],
  16: ['Double détente', 'Tire deux fois sur la même cible.', 'partie'],
  17: ['Pare-buffle', 'Quand ce véhicule percute, tu peux décaler d’un cran la direction de la poussée.'],
  18: ['Plaques soudées', 'Annule un dégât.', 'partie'],
  19: ['Ancre', 'Si une collision doit pousser ce véhicule, c’est l’autre qui est poussé.', 'manche'],
  20: ['Détecteur', 'Le véhicule ignore les mines.'],
  21: ['Arceau', 'Si une collision doit le pousser contre un obstacle ou hors de la route, relance la direction.', 'partie'],
  22: ['Leurre', 'Fais relancer un tir réussi d’un adversaire contre ce véhicule.', 'manche'],
  23: ['Kit de secours', 'Quand le véhicule passe hors service, retire ensuite un de ses dégâts.', 'partie'],
  24: ['Lest', 'En collision, le véhicule compte comme une taille de plus.'],
};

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
  // module A : * brasier, x boue toxique, > tremplin
  '6A': ['Raffinerie', '.!.##..*..', '===?==**==', '==>===?===', '===**===?=', '=?====>===', '..##.!....'],
  '6B': ['Bassins de rejet', '.xx...!.x.', '==x==?====', '=?==xx==>=', '====xx====', '==?====x=?', '.x..!..xx.'],
  '7A': ['Grand saut', '..!.##..!.', '==>=##====', '=?>=##=?==', '==>=##====', '====.~==?=', '.!..~~....'],
  '7B': ['Fournaise', '.**.!..**.', '==*==?==*=', '?===*=====', '===*===?==', '=?====*==~', '.~*..!.**.'],
  '8A': ['Casse automobile', '#..!..#..#', '==?==#==?=', '=#===?====', '==>=?==#==', '=?==#====?', '#...!.#...'],
  '8B': ['Digue', 'xxxx###xxx', '.==?===>=.', '==>===?===', '===?=====?', '.====?==..', 'xxx###xxxx'],
  '9A': ['Dépôt de carburant', '...!..#...', '=?==?==*==', '==?=#=?===', '==*==?==?=', '=?==>=====', '..#...!*..'],
  '9B': ['Faille', '##...!.###', '==?=x==>==', '=>==#=====', '===?##=?==', '==x=#==*=?', '##..!..###'],
  // extension Explorateurs : la route se sépare ; certaines branches sont barrées de dangers, aucune n'est fermée
  '10A': ['Fourche', '..====~==.', '====?=~===', '==######==', '==######==', '====??====', '..==??==..'],
  '10B': ['Barrage nord', '..==???=..', '====???===', '==######==', '==######==', '===~=~====', '..#.~..!..'],
  '11A': ['Trident', '..=~~==~..', '==#######=', '===??==?==', '==#######=', '====?=====', '..==?==#..'],
  '11B': ['Pont miné', '...~=~=...', '==.####.==', '===??=?===', '===??=?===', '==.####.==', '...~=~=...'],
  '12A': ['Chicane', '..=??==.~.', '===??=====', '==####=##=', '==###==##=', '=======??=', '..#.~==??.'],
  '12B': ['Champ de mines', '..~~~~~~..', '==~####~==', '==######==', '==######==', '===?=?=?==', '..!#?#!#..'],
  '13A': ['Boucle', '..===?==..', '=====?====', '===####===', '===####===', '===??=====', '..=??==~..'],
  '13B': ['Rideau', '..==??==..', '====??====', '====??====', '====??====', '====.~====', '..#.~..#..'],
  '14A': ['Delta', '.....==?..', '=======?==', '==.==.====', '==??======', '==??==~===', '..??...#..'],
  '14B': ['Route emportée', '.....====.', '===.==##==', '====##?===', '====??====', '==~~??~===', '..~~##.~..'],
  // anciens plateaux à culs-de-sac : seulement pour les parties commencées avec eux (cfg.impasses, voir migration.js)
  '20A': ['Fourche', '..====?=..', '====?=====', '==########', '==########', '===?==?###', '..=====###'],
  '20B': ['Impasse nord', '..==?==###', '=====?=###', '==#######=', '==##~####=', '====~?====', '..#...=?=.'],
  '21A': ['Trident', '.=====?=#.', '==#######=', '===??=??==', '==#######=', '===~~=~===', '..#.~~.#..'],
  '21B': ['Pont coupé', '...===?...', '==.#####==', '=======###', '====?==###', '==.#####==', '...==?=...'],
  '22A': ['Dédale', '..#==?=#..', '===#=##===', '==#==?===#', '===##=##?=', '==?==#====', '..=?=##.=.'],
  '22B': ['Champ de mines', '..~~~~~~..', '==~#####==', '==######==', '==######==', '==?!??!?==', '..#?#=#?..'],
  '23A': ['Boucle', '..=====?==', '===######=', '==#==?=##=', '==#=##=##=', '====####==', '..#===?=#.'],
  '23B': ['Grand cul-de-sac', '..########', '========##', '==?=?===##', '==######==', '==.=?=.===', '..######..'],
  '24A': ['Delta', '.==?====?.', '===##=###=', '==####==?#', '==###===##', '===##=####', '.==?====?.'],
  '24B': ['Route emportée', '.....?====', '==.=####==', '=====?####', '======####', '==~~####==', '..~~~~!...'],
};
/** Ordres d'un joueur et valeurs de dé de chacun. */
const ordersOf = pl => (pl.kind === 'meute' ? PACK_DICE : pl.kind === 'camion' ? TRUCK_DICE : pl.chief ? CHIEFS[pl.chief].dice : ORDER_DICE);
/** Points que coûte l'entrée dans un terrain. */
const COST = { '~': 2, x: 2 };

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

/** Nombre de cases entre deux cases. */
function gap(r, x, s, y) {
  const dr = s - r, dq = y - (s - (s & 1)) / 2 - x + (r - (r & 1)) / 2;
  return Math.max(Math.abs(dr), Math.abs(dq), Math.abs(dr + dq));
}

const WIN = Symbol('fin');

/** Terrain que devient la case d'un jeton révélé. */
const GROUND = { boue: '~', route: '=', nappe: '*', toxique: 'x', tremplin: '>' };

/** Ce qui est demandé à ce joueur, seul ou en même temps que d'autres (also) ; rien s'il n'a rien à faire. */
const forPlayer = (q, id) => (q.player === id ? q : (q.also || []).find(o => o.player === id));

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
    this.look();
  }
  answer(a) {
    if (!this.request) throw new Error('La partie est terminée');
    const why = this.refuse(this.request, a);
    if (why) throw new Error(why);
    this.marks.push({ info: this.info, player: a.by == null ? this.request.player : a.by });
    this.answers.push(a);
    this.advance(a);
  }
  refuse(q, a) {
    if (!a || typeof a !== 'object') return 'Réponse vide';
    if (q.type === 'roll') return a.roll === true ? '' : 'Il faut lancer les dés';
    if (q.type === 'pick') { const own = a.by == null ? q : forPlayer(q, a.by); return own && Number.isInteger(a.pick) && own.options[a.pick] ? '' : 'Choix impossible'; }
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
        if (!p || !(a.token === 'fire' || a.token === 'acid' ? p[a.token] : Number.isInteger(a.token) && p.dmg[a.token])) return 'Dégât introuvable';
      }
    } else if (q.type === 'move') {
      if (a.stop === true) return q.stop ? '' : 'Il faut avancer';
      if (!Number.isInteger(a.option) || !q.options[a.option]) return 'Case hors de portée';
    } else if (q.type === 'shoot') {
      if (a.target != null && !q.targets.includes(a.target)) return 'Cible hors de portée';
    } else if (typeof a.yes !== 'boolean') return 'Réponse attendue : oui ou non';
    return '';
  }
  canUndo() {
    const m = this.marks[this.marks.length - 1];
    return !!m && m.info === this.info && !!this.request && (!!this.request.also || m.player === this.request.player);
  }
  /** Joueur qui a donné la dernière réponse : lui seul peut l'annuler. */
  last() { const m = this.marks[this.marks.length - 1]; return m ? m.player : null; }
  undone() { return new Game(this.cfg, this.answers.slice(0, -1)); }

  /** Ce que tout le monde peut voir : les jetons cachés restent cachés. */
  view() {
    const S = this.S, tokens = {};
    for (const k in S.tokens) if (!S.seen || S.seen[k]) tokens[k] = S.tokens[k].up ? S.tokens[k].type : '?';
    return structuredClone({
      players: S.players, pieces: S.pieces.filter(p => p.alive), tokens, plates: S.plates, base: S.base,
      ...(S.seen && { seen: S.seen }), acid: S.acid, rubble: S.rubble, last: S.last, round: S.round, turn: S.turn, active: S.active, first: S.first, road: S.road, mv: S.mv, car: S.car, mate: S.mate,
      wrecks: S.pieces.filter(p => p.alive && p.size === 'E').length, over: this.over,
    });
  }
  /** Extension Explorateurs : découvre, pour tout le monde, les cases à deux cases au plus de chaque véhicule, et l'entrée de la route. */
  look() {
    const S = this.S;
    if (!S || !S.seen) return;
    const see = (r, x) => { if (r >= 0 && r < 6 && x >= S.base && x < this.end()) S.seen[r + ',' + x] = 1; };
    if (S.base === 0) for (let r = 0; r < 6; r++) { see(r, 0); see(r, 1); }
    for (const p of S.pieces) if (p.alive && !p.waiting && !p.air && p.owner >= 0) {
      see(p.r, p.x);
      for (let d = 0; d < 6; d++) { const c = step(p.r, p.x, d); see(...c); for (let e = 0; e < 6; e++) see(...step(...c, e)); }
    }
  }
  /** Case déjà découverte ? Toujours vrai sans l'extension Explorateurs. */
  known(r, x) { return !this.S.seen || !!this.S.seen[r + ',' + x]; }
  /** Cul-de-sac : rien que des rochers devant ce véhicule. */
  stuck(p) { return !p.waiting && ARC.map(d => step(p.r, p.x, d)).every(([r, x]) => r < 0 || r > 5 || this.terrain(r, x) === '#'); }
  say(kind, text, extra) {
    this.look();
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
  /** Le coup en cours a-t-il été joué avec les règles d'avant le format 4 ? cfg.avant : nombre de ces coups. */
  before() { return this.answers.length <= (this.cfg.avant || 0); }
  /** Nombre de dés de mouvement d'un joueur. cfg.quatre : nombre de coups joués quand la Meute n'en avait que quatre (voir migration.js) ; absent d'une partie neuve. */
  handSize(pl) { return pl.kind === 'meute' && this.answers.length > (this.cfg.quatre ?? -1) ? 6 : 4; }
  roll(die) { return (die === 'tir' && this.before() ? OLD_SHOT : DICE[die])[this.rnd(6)]; }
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
    const c = this.S.rubble[r + ',' + x] ? '.' : this.printed(r, x);
    if (this.S.acid[r + ',' + x] && c !== '#') return 'x';
    if (t && t.up && GROUND[t.type]) return GROUND[t.type];
    if (c === '?') return '=';
    if (c === '!') return '.';
    if (c >= '2' && c <= '4') return r === 0 || r === 5 ? '.' : '=';
    return c;
  }
  at(r, x, not) {
    return this.S.pieces.find(p => p.alive && !p.waiting && !p.air && p.r === r && p.x === x && p !== not);
  }
  /** Tout ce qui se trouve sur une case : une pièce, ou deux motos. */
  on(r, x, not) { return this.S.pieces.filter(p => p.alive && !p.waiting && !p.air && p.r === r && p.x === x && p !== not); }
  droneAt(r, x) { return this.S.players.find(p => p.drone && p.drone.r === r && p.drone.x === x); }
  isFree(r, x) {
    const t = this.terrain(r, x);
    return t != null && t !== '#' && this.known(r, x) && !this.S.tokens[r + ',' + x] && !this.at(r, x) && !this.droneAt(r, x);
  }
  has(mod) { return !!this.cfg.mods && this.cfg.mods.includes(mod); }
  ok(p) { return p.alive && p.size !== 'E' && p.dmg.length < this.room(p); }
  /** Emplacements de dégât : le dernier met hors service, ou détruit une section du Mastodonte. */
  room(p) { return ROOM(p); }
  /** Section du Mastodonte : 1 tracteur, 2 tourelle, 3 citerne ; 0 pour tout le reste. */
  rig(p) { return 'TUC'.indexOf(p.size) + 1; }
  /** Sections encore en jeu du camion de cette pièce, dans l'ordre. */
  parade(p) { return this.S.pieces.filter(q => q.alive && q.owner === p.owner && this.rig(q)); }
  /** Pièce qui porte le feu et la corrosion : le tracteur pour tout le camion. */
  lead(p) { return this.rig(p) ? this.parade(p)[0] || p : p; }
  fleet(o) { return this.S.pieces.filter(p => p.owner === o && this.ok(p)); }
  /** Pièces visables depuis une case, par un véhicule ou par le drone de ce joueur. */
  targets(r, x, pl, v) {
    const all = v ? v.size === 'U' || this.card(v, 10) || this.card(v, 15) : pl.chief === 'iris', cells = (all ? [0, 1, 2, 3, 4, 5] : v && v.size === 'C' ? [2, 3, 4] : ARC).map(d => step(r, x, d));
    if (v && this.card(v, 9)) cells.push([r, x + 2]);
    return cells.flatMap(c => this.on(...c)).map(p => p.id);
  }
  /** Ce véhicule a-t-il cette amélioration, prête à servir ? */
  card(p, n) { return !!p.card && p.card.id === n && !p.card.used && this.ok(p); }
  /** Se sert d'une amélioration : inclinée jusqu'à la manche suivante, ou défaussée. */
  spend(p) { this.say('order', CARDS[p.card.id][0] + ' : carte utilisée par ' + this.name(p) + '.', { piece: p.id }); if (CARDS[p.card.id][2] === 'partie') p.card = null; else p.card.used = true; }
  /** Le chef du propriétaire de cette pièce, s'il est encore en course. */
  boss(p) { const o = this.S.players[p.owner]; return o && o.alive ? o.chief : null; }
  cost(p, t) { return this.rig(p) || this.card(p, 3) || (this.S.mv && this.S.mv.cases) ? 1 : COST[t] || 1; }
  smooth(p, t) { return t === '=' || (t === '.' && this.card(p, 5)); }
  weight(p) { return SIZE[p.size] + (this.card(p, 24) ? 1 : 0); }
  stock(deck) { return deck.pile.length + deck.out.length; }
  around(r, x) { return [0, 1, 2, 3, 4, 5].map(d => step(r, x, d)).filter(c => this.isFree(...c)); }
  /** Pose une question à choix et renvoie l'option retenue. */
  *choose(player, piece, ask, options, extra) {
    const a = yield { type: 'pick', player, piece, ask, options, ...extra };
    return options[a.pick];
  }
  /** Des choix secrets faits en même temps. ask(joueur) enchaîne les questions d'un joueur ; on repart quand tous ont fini.
      La réponse dit qui a choisi (by) ; sans cela, c'est le premier qui n'a pas fini. */
  *together(players, ask) {
    const next = (o, x) => { const { done, value } = o.it.next(x); o.q = done ? null : { ...value, secret: true }; return o; };
    const all = players.map(pl => next({ pl, it: ask(pl) }));
    for (let left; (left = all.filter(o => o.q)).length;) {
      this.S.active = left[0].pl.id;
      const a = yield { ...left[0].q, also: left.slice(1).map(o => o.q) }, who = a.by == null ? left[0] : left.find(o => o.pl.id === a.by);
      next(who, a);
    }
    this.info++;   // les choix sont révélés ou les cartes ont changé de main : on ne revient plus dessus
  }
  *yes(player, piece, ask, yes, no) { return (yield* this.choose(player, piece, ask, [{ token: true, text: yes }, { token: false, text: no }])).token; }
  where(r, x) {
    const S = this.S, pl = S.plates[Math.floor((x - S.base) / 10)];
    return ROWS[r] + (((x % 10) + 10) % 10 + 1) + (pl ? ' (' + PLATES[pl.face][0] + ')' : '');
  }
  name(p) {
    return p.size === 'E' ? 'l’épave' : p.size === 'B' ? 'la moto ' + p.num + ' ' + of(this.S.players[p.owner].name) : ('UC'.includes(p.size) ? 'la ' : 'le ') + KIND[p.size] + ' ' + of(this.S.players[p.owner].name);
  }
  /** Accord : l'épave, la moto et les remorques sont au féminin. */
  fem(p) { return 'EBUC'.includes(p.size) ? 'e' : ''; }
  Name(p) { const n = this.name(p); return n[0].toUpperCase() + n.slice(1); }

  /* ---------- 7. mise en place ---------- */
  *setup() {
    const n = this.cfg.names.length;
    const make = o => { const pile = []; for (const k in o) for (let i = 0; i < o[k]; i++) pile.push(k === 'embardee' ? { type: k, dir: i } : { type: k }); return this.shuffle(pile); };
    const S = this.S = {
      n, players: this.cfg.names.map((name, id) => ({ id, name, alive: true, dice: [], order: null, drone: null, chief: null, used: {}, kind: (this.cfg.kinds || [])[id] || 'convoi' })),
      pieces: [], tokens: {}, acid: {}, rubble: {}, plates: [], base: 0, laid: 0, last: false,
      danger: { pile: make(this.has('routes') ? { ...DANGER, ...DANGER_A } : DANGER), out: [] }, damage: { pile: make(this.has('routes') ? { ...DAMAGE, ...DAMAGE_A } : DAMAGE), out: [] },
      deck: [], round: 0, turn: 0, active: 0, first: 0, road: 0, mv: null, car: null, mate: null,
    };
    for (const pl of S.players) for (const [i, size] of [...CREW[pl.kind]].entries())
      S.pieces.push({ id: S.pieces.length, owner: pl.id, size, ...(size === 'B' ? { num: i + 1 } : {}), r: 0, x: -1, waiting: true, alive: true, dmg: [], die: 0, played: false, wheels: 0, stop: 0, card: null, shield: 0 });
    if (this.has('brume')) S.seen = {};
    const roads = this.has('brume') ? this.trails() : !this.has('routes') ? [2, 3, 4, 5] : this.shuffle(this.has('brutale') ? [6, 7, 8, 9] : [2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 4);
    S.deck = this.shuffle(roads.map(k => k + 'AB'[this.rnd(2)]));
    const start = this.cfg.start === 'A' || this.cfg.start === 'B' ? this.cfg.start : 'AB'[this.rnd(2)];
    this.lay('1' + start); this.lay(S.deck.shift()); this.lay(S.deck.shift());
    if (this.has('chefs')) yield* this.chiefs();
    if (this.has('cartes')) yield* this.draft();
    // Premier joueur : total le plus faible, les ex æquo relancent.
    // Seuls les quatre premiers dés comptent : les dés en plus de la Meute fausseraient la comparaison.
    const sum = p => p.dice.slice(0, 4).reduce((a, d) => a + d.v, 0);
    let tied = S.players;
    for (;;) {
      for (const p of tied) p.dice = [];
      for (const p of tied) yield* this.hand(p, tied.length < S.n ? 'Égalité ! Relance tes %d dés.' : 'Lance tes %d dés. Le plus petit total commence' + (this.handSize(p) > 4 ? ', sur les quatre premiers.' : '.'), true);
      const low = Math.min(...tied.map(sum));
      tied = tied.filter(p => sum(p) === low);
      if (tied.length === 1) break;
    }
    S.first = S.active = tied[0].id;
  }
  /** Extension Explorateurs : quatre plateaux à embranchements ; avec les Routes infernales, deux de chaque. */
  trails() {
    const forks = this.shuffle(this.cfg.impasses ? [20, 21, 22, 23, 24] : [10, 11, 12, 13, 14]);
    if (!this.has('routes')) return forks.slice(0, 4);
    const others = this.shuffle(this.has('brutale') ? [6, 7, 8, 9] : [2, 3, 4, 5, 6, 7, 8, 9]);
    return this.shuffle([...forks.slice(0, 2), ...others.slice(0, 2)]);
  }
  /** Chacun garde un chef sur deux, en secret, puis tous les révèlent. */
  *chiefs() {
    const S = this.S, pile = this.shuffle(Object.keys(CHIEFS)), kept = {}, crews = S.players.filter(p => p.kind === 'convoi');
    const hands = new Map(crews.map(pl => [pl, pile.splice(0, 2)])), self = this;
    yield* this.together(crews, function* (pl) {
      const two = hands.get(pl).map(token => ({ token, text: CHIEFS[token].name + ', ' + CHIEFS[token].role, about: ['Atout : ' + CHIEFS[token].perk, CHIEFS[token].title + ' (' + CHIEFS[token].dice[CHIEFS[token].special].join(' ou ') + ') : ' + CHIEFS[token].about] }));
      kept[pl.id] = (yield* self.choose(pl.id, null, pl.name + ', choisis ton chef.', two)).token;
    });
    for (const pl of crews) { pl.chief = kept[pl.id]; this.say('order', 'Le chef ' + of(pl.name) + ' est ' + CHIEFS[pl.chief].name + ', ' + CHIEFS[pl.chief].role + '.'); }
  }
  /** Quatre cartes chacun : on en garde une, on passe le reste à gauche, trois fois. Puis une carte par véhicule. */
  *draft() {
    const S = this.S, pile = this.shuffle(Object.keys(CARDS).map(Number)), crews = S.players.filter(p => p.kind === 'convoi'), kept = crews.map(() => []), given = [];
    const see = token => ({ token, text: CARDS[token][0], about: [CARDS[token][1] + (CARDS[token][2] ? ' Une fois par ' + CARDS[token][2] + '.' : '')] });
    let hands = crews.map(() => pile.splice(0, 4));
    const self = this, take = k => function* (pl) {
      const i = crews.indexOf(pl);
      const { token } = yield* self.choose(pl.id, null, pl.name + ', garde une amélioration (' + k + ' sur 3).' + (kept[i].length ? ' Déjà gardé : ' + kept[i].map(c => CARDS[c][0]).join(', ') + '.' : ''), hands[i].map(see));
      kept[i].push(token); hands[i] = hands[i].filter(c => c !== token);
    };
    for (let k = 1; k <= 3; k++) {
      yield* this.together(crews, take(k));
      hands = hands.map((_, i) => hands[(i + crews.length - 1) % crews.length]);
    }
    yield* this.together(crews, function* (pl) {
      const mine = S.pieces.filter(p => p.owner === pl.id), left = kept[crews.indexOf(pl)];
      for (const p of mine) {
        const token = left.length > 1 ? (yield* self.choose(pl.id, p.id, 'Quelle amélioration pour ton ' + KIND[p.size] + ' ?', left.map(see))).token : left[0];
        given.push([p, token]); left.splice(left.indexOf(token), 1);
      }
    });
    for (const [p, id] of given) p.card = { id, used: false };
    for (const pl of crews) this.say('order', 'Améliorations ' + of(pl.name) + ' : ' + S.pieces.filter(p => p.owner === pl.id).map(p => KIND[p.size] + ' ' + CARDS[p.card.id][0]).join(', ') + '.');
  }
  /** Lance tous les dés de mouvement d'un joueur. ask : la consigne, où %d devient le nombre de dés. total : pour désigner le premier joueur. */
  *hand(p, ask, total) {
    this.S.active = p.id;
    const n = this.handSize(p), v = yield* this.toss(p.id, Array(n).fill('mouvement'), ask.replace('%d', n === 6 ? 'six' : 'quatre'));
    p.dice = v.map(v => ({ v, used: null }));
    this.say('dice', p.name + ' lance ses dés' + (total ? ', total ' + v.slice(0, 4).reduce((a, b) => a + b) + (n > 4 ? ' sur les quatre premiers' : '') : '') + '.', { roller: p.id, dice: v.map(v => ['mouvement', v]) });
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
        for (const p of S.players) { p.order = null; p.used = {}; }
        for (const p of S.pieces) {
          p.die = 0; p.played = false; p.wheels = 0; p.blaze = null;
          if (p.card) p.card.used = false;
          if (p.shield && p.shield < S.round - 1) p.shield = 0;
        }
        S.active = S.first; S.turn = 1; S.road = 0;
        if (S.round > 1) for (const p of S.players) p.dice = [];
        this.say('round', 'Manche ' + S.round + '. ' + S.players[S.first].name + (S.round > 1 ? ' commence.' : ' a le plus petit total et commence.'));
        if (S.round > 1) for (let i = 0; i < S.n; i++) { const p = S.players[(S.first + i) % S.n]; if (p.alive) yield* this.hand(p, 'Nouvelle manche : lance tes %d dés.'); }
        for (const p of S.players) if (p.alive && p.chief === 'maelle') yield* this.luck(p);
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

  /** Maëlle Hasard relance un de ses dés au début de la manche. */
  *luck(pl) {
    this.S.active = pl.id;
    const { token } = yield* this.choose(pl.id, null, CHIEFS.maelle.name + ' peut relancer un de tes dés.', [...pl.dice.map((d, token) => ({ token, text: 'Relancer le ' + d.v })), { token: null, text: 'Garder mes dés' }]);
    if (token == null) return;
    const old = pl.dice[token].v, [v] = yield* this.toss(pl.id, ['mouvement'], 'Relance ton ' + old + '.');
    pl.dice[token].v = v;
    this.say('dice', pl.name + ' relance un ' + old + ' et obtient ' + v + '.', { roller: pl.id, dice: [['mouvement', v]] });
  }

  /* ---------- 9. tour ---------- */
  *takeTurn(pl) {
    if (pl.kind === 'camion') return yield* this.truckTurn(pl);
    if (pl.kind === 'meute' && pl.dice.length > 4) return yield* this.packTurn(pl);
    const S = this.S, mine = this.fleet(pl.id), fresh = mine.filter(p => !p.played), wheel = !fresh.length;
    const dice = () => pl.dice.map((d, i) => d.used ? -1 : i).filter(i => i >= 0);
    const a = yield { type: 'assign', player: pl.id, wheel, dice: dice(), pieces: (wheel ? mine.filter(p => p.wheels < 2) : fresh).map(p => p.id) };
    const v = S.pieces[a.piece], die = pl.dice[a.die];
    S.car = v.id;   // véhicule dont c'est le tour
    const moves = v.moves || 0;
    let twice = false;
    if (wheel) {
      die.used = 'roue libre'; v.wheels++;
      this.say('assign', pl.name + ' joue ' + this.name(v) + ' en roue libre.', { piece: v.id });
      yield* this.freewheel(v);
    } else if (pl.kind === 'meute') {
      return yield* this.oldPackTurn(pl, v, die, fresh, dice);
    } else {
      die.used = v.size; v.played = true; v.die = die.v;
      this.say('assign', pl.name + ' affecte un ' + die.v + ' à son ' + KIND[v.size] + '.', { piece: v.id });
      const boost = yield* this.order(pl, v, dice());
      if (this.ok(v)) {
        yield* this.advanceBy(v, die.v, boost);
        twice = boost.twice;
      }
    }
    S.mv = null;
    if (this.card(v, 14) && !v.waiting && (v.moves || 0) > moves && this.stock(S.danger)) {
      const [r, x] = step(v.r, v.x, 3);
      if (this.isFree(r, x) && (yield* this.yes(pl.id, v.id, 'Semeur : poser un danger caché derrière ' + this.name(v) + ' ?', 'Semer un danger', 'Non'))) {
        S.tokens[r + ',' + x] = { type: this.draw(S.danger).type, up: false };
        this.spend(v);
      }
    }
    if (this.ok(v) && !v.waiting && S.round > 1) yield* this.shoot(pl, v.r, v.x, v, twice, v.size === 'B' ? [v] : null);
    v.charge = false;
  }
  /** Roue libre : une seule case, quel que soit le terrain. */
  *freewheel(v) {
    const S = this.S;
    S.mv = { id: v.id, pts: 1, road: false, skid: false, halt: false, wheel: true, safe: [v.r, v.x, v.waiting] };
    if (yield* this.blaze(v)) {
      yield* this.oneStep(v);
      if (!S.mv.halt && this.card(v, 6)) { S.mv.pts = 1; S.mv.more = true; yield* this.oneStep(v, 'S’arrêter là'); }
    }
    yield* this.settle(v);
  }
  /** Fait rouler un véhicule qui a reçu un dé : cartes, feu, corrosion, puis déplacement. */
  *advanceBy(v, n, boost) {
    const heat = yield* this.blaze(v);
    if (!heat) return;
    let pts = n + boost.pts + heat.pts;
    if (n <= 2 && this.card(v, 1)) { pts++; this.say('order', 'Compresseur : un point de plus.', { piece: v.id }); }
    if (v.acid && pts > 1) { pts--; this.say('order', 'Corrosion : un point de moins.', { piece: v.id }); }
    yield* this.drive(v, pts, boost);
  }

  /* ---------- module D : la Meute ---------- */
  /** Deux dés par tour, un par moto ; une fois par manche, le second paie un ordre à la place. Puis chaque moto roule et tire, dans l'ordre choisi. */
  *packTurn(pl) {
    const S = this.S, runs = [], dice = () => pl.dice.map((d, i) => d.used ? -1 : i).filter(i => i >= 0);
    let boost = null;
    for (let second = false; ; second = true) {
      const mine = this.fleet(pl.id), fresh = mine.filter(p => !p.played), wheel = !fresh.length, able = wheel ? mine.filter(p => p.wheels < 4) : fresh;
      if (!able.length || !dice().length) break;
      const a = yield { type: 'assign', player: pl.id, wheel, dice: dice(), pieces: able.map(p => p.id), second }, v = S.pieces[a.piece], die = pl.dice[a.die];
      if (second) S.mate = v.id === S.car ? null : v.id; else S.car = v.id;
      if (wheel) { die.used = 'roue libre'; v.wheels++; } else { die.used = 'Moto ' + v.num; v.played = true; v.die = die.v; }
      this.say('assign', pl.name + (wheel ? ' joue ' + this.name(v) + ' en roue libre.' : ' affecte un ' + die.v + ' à sa moto ' + v.num + '.'), { piece: v.id });
      runs.push({ v, n: die.v, wheel });
      if (second) break;
      if (wheel) continue;   // pas d'ordre en roue libre
      boost = yield* this.order(pl, v, dice(), [v]);
      if (boost.given) break;
    }
    if (runs.length > 1 && runs[0].v !== runs[1].v) {
      const { token } = yield* this.choose(pl.id, S.car, 'Quelle moto roule et tire en premier ?', runs.map(({ v, wheel, n }) => ({ ...this.bike(v), text: 'Moto ' + v.num + (wheel ? ', en roue libre' : ', avec le ' + n) })));
      if (token !== runs[0].v.id) runs.reverse();
    }
    for (const { v, n, wheel } of runs) {
      if (!this.ok(v)) continue;
      S.car = v.id; if (S.mate === v.id) S.mate = null;
      if (wheel) yield* this.freewheel(v); else { yield* this.advanceBy(v, n, boost || { pts: 0 }); yield* this.settle(v); }
      S.mv = null;
      if (S.round > 1) yield* this.shoot(pl, 0, 0, null, false, [v]);
    }
  }
  /** Tour d'avant le format 5, pour les manches commencées avec quatre dés : un dé pour une ou deux motos, un ordre, et une seule tire. */
  *oldPackTurn(pl, v, die, fresh, dice) {
    const S = this.S, left = fresh.filter(p => p !== v), team = [v];
    die.used = 'Motos';
    if (left.length) {
      const { token } = yield* this.choose(pl.id, v.id, 'Donner aussi ce ' + die.v + ' à une deuxième moto ?', [...left.map(p => this.bike(p)), { token: null, text: 'Une seule moto' }]);
      if (token != null) team.push(S.pieces[token]);
    }
    for (const p of team) { p.played = true; p.die = die.v; }
    S.mate = team[1] ? team[1].id : null;
    this.say('assign', pl.name + ' affecte un ' + die.v + (team[1] ? ' aux motos ' + v.num + ' et ' + team[1].num : ' à sa moto ' + v.num) + '.', { piece: v.id });
    const boost = yield* this.order(pl, v, dice(), team);
    for (const p of team) {
      if (!this.ok(p)) continue;
      S.car = p.id; if (S.mate === p.id) S.mate = null;
      yield* this.advanceBy(p, die.v, { ...boost, pts: boost.who === p.id ? boost.pts : 0 });
      yield* this.settle(p);
      S.mv = null;
    }
    if (S.round > 1) yield* this.shoot(pl, 0, 0, null, false, team);
  }
  bike(p) { return { token: p.id, text: 'Moto ' + p.num, ...(p.waiting ? {} : { cell: [p.r, p.x] }) }; }
  /** Fin de déplacement d'une moto : jamais trois sur une case, jamais sur un jeton caché. */
  *settle(p) {
    const S = this.S, mv = S.mv;
    if (p.size !== 'B' || !p.alive || p.waiting || !mv) return;
    if (this.on(p.r, p.x, p).length > 1 && mv.safe) {
      [p.r, p.x, p.waiting] = mv.safe;
      this.say('move', this.Name(p) + ' s’arrête avant : il y a déjà deux motos sur la case.', { piece: p.id });
    }
    const tk = !p.waiting && S.tokens[p.r + ',' + p.x];
    if (tk && !tk.up) yield* this.goTo(p, p.r, p.x, false, mv.dir, true);
  }
  /** Motos voisines d'un véhicule adverse : [moto, véhicule]. */
  raids(pl) {
    return this.fleet(pl.id).filter(p => !p.waiting).flatMap(p => DIRS.flatMap((_, d) => this.on(...step(p.r, p.x, d))).filter(q => q.owner >= 0 && q.owner !== pl.id).map(q => [p, q]));
  }
  /** Cases de route libres de la première colonne, où une moto éliminée peut revenir. */
  gates() { return [0, 1, 2, 3, 4, 5].map(r => [r, this.S.base]).filter(c => this.terrain(...c) === '=' && this.isFree(...c)); }
  *packOrder(o, pl, v, res, team) {
    const S = this.S;
    if (o === 'ralliement') {
      const all = this.fleet(pl.id).filter(p => !team.includes(p)), p = all.length > 1 ? S.pieces[(yield* this.choose(pl.id, v.id, 'Quelle moto avance de deux cases ?', all.map(p => this.bike(p)))).token] : all[0];
      this.say('order', 'Ralliement : ' + this.name(p) + ' avance de deux cases.', { piece: p.id });
      S.car = p.id;
      const mv = S.mv = { id: p.id, pts: 2, road: false, skid: false, halt: false, wheel: false, cases: true, bonusRoad: 0, safe: [p.r, p.x, p.waiting] };
      while (mv.pts > 0 && !mv.halt) yield* this.oneStep(p);
      yield* this.settle(p);
      S.mv = null; S.car = v.id;
    } else if (o === 'abordage') {
      const all = this.raids(pl), { token: [a, b] } = all.length > 1 ? yield* this.choose(pl.id, v.id, 'Quelle moto sacrifier, contre quel véhicule ?', all.map(([p, q]) => ({ token: [p.id, q.id], text: 'Moto ' + p.num + ' contre ' + this.name(q) }))) : { token: all[0].map(p => p.id) };
      const p = S.pieces[a], q = S.pieces[b];
      this.say('crash', 'Abordage : ' + this.name(p) + ' se jette sur ' + this.name(q) + ' !', { cell: [q.r, q.x], by: p.owner, to: q.owner, size: q.size });
      this.kill(p, 'est sacrifiée');
      yield* this.damage(q);
    } else {
      const p = S.pieces.find(p => p.owner === pl.id && !p.alive), all = this.gates();
      const [r, x] = all.length > 1 ? (yield* this.choose(pl.id, v.id, 'Renfort : où revient ' + this.name(p) + ' ? Touche une case.', all.map(([r, x]) => ({ token: [r, x], text: 'Ligne ' + ROWS[r], cell: [r, x] })))).token : all[0];
      Object.assign(p, { alive: true, waiting: false, r, x, played: false, die: 0, wheels: 0 });
      this.say('order', 'Renfort : ' + this.name(p) + ' revient en ' + this.where(r, x) + '.', { piece: p.id });
    }
  }

  /* ---------- module C : le Mastodonte ---------- */
  /** Trois tours par manche avec le même camion : un dé, un ordre, le déplacement, puis le tir d'une seule section. */
  *truckTurn(pl) {
    const S = this.S, v = this.fleet(pl.id)[0], dice = () => pl.dice.map((d, i) => d.used ? -1 : i).filter(i => i >= 0);
    const a = yield { type: 'assign', player: pl.id, wheel: false, dice: dice(), pieces: [v.id] };
    const die = pl.dice[a.die], pts = Math.ceil(die.v / 2);
    S.car = v.id; die.used = 'Camion'; v.die = die.v; v.played = S.turn === 3;
    this.say('assign', pl.name + ' affecte un ' + die.v + ' à son camion : ' + pts + (pts > 1 ? ' points.' : ' point.'), { piece: v.id });
    const boost = yield* this.order(pl, v, dice());
    const heat = v.alive && (yield* this.blaze(v));
    if (heat && v.alive) {
      let n = pts + boost.pts + heat.pts;
      if (v.acid && n > 1) { n--; this.say('order', 'Corrosion : un point de moins.', { piece: v.id }); }
      const mv = S.mv = { id: v.id, pts: n, road: false, skid: false, halt: false, wheel: false, bonusRoad: 0, rubble: this.markers() };
      while (mv.pts > 0 && v.alive) yield* this.oneStep(v);
      S.mv = null;
    }
    if (v.alive && S.round > 1) yield* this.shoot(pl, 0, 0, null, false, this.parade(v));
  }
  /** Le tracteur entre dans une case : les remorques suivent, puis il écrase ce qui s'y trouve. Rien ne l'arrête. */
  *crush(p, r, x) {
    const S = this.S, mv = S.mv, key = r + ',' + x;
    if (x >= this.end()) { if (S.last) return this.finish(p); this.scroll(p); }
    let spot = p.waiting ? null : [p.r, p.x];
    p.r = r; p.x = x; p.waiting = false; p.moves = (p.moves || 0) + 1; mv.pts--;
    for (const q of this.parade(p).slice(1)) {
      if (!spot) break;
      const left = q.waiting ? null : [q.r, q.x];
      [q.r, q.x] = spot; q.waiting = false; spot = left;
    }
    this.say('move', '', { piece: p.id });
    if (this.terrain(r, x) === '#') {
      S.rubble[key] = true; mv.rubble = this.markers();
      this.say('order', this.Name(p) + ' pulvérise l’obstacle : la case devient du bas-côté.', { piece: p.id, cell: [r, x] });
      yield* this.damage(p);
      if (!p.alive) return;
    }
    const own = this.droneAt(r, x), tk = S.tokens[key];
    if (own) { own.drone = null; this.say('order', this.Name(p) + ' écarte le drone ' + of(own.name) + ', qui le récupère.', { cell: [r, x] }); }
    if (tk) {
      if (!tk.up) {
        yield* this.turnOver(p, 'danger', this.Name(p) + ' roule sur un danger. Retourne la carte !', [r, x]);
        tk.up = true; this.info++;
      }
      const hurts = tk.type === 'mine' || tk.type === 'citerne';
      this.say('token', DANGER_NAME[tk.type] + (hurts ? ' sous les roues ' : ' écrasée sans effet ').replace(/écrasée/, tk.type === 'tremplin' ? 'écrasé' : 'écrasée') + 'en ' + this.where(r, x) + '.', { cell: [r, x], token: tk.type, card: { kind: 'danger', type: tk.type } });
      delete S.tokens[key]; S.danger.out.push({ type: tk.type });
      const hurt = tk.type === 'citerne' ? [p, ...DIRS.flatMap((_, d) => this.on(...step(r, x, d), p))] : hurts ? [p] : [];
      for (const q of hurt) if (q.alive) yield* this.damage(q);
      if (!p.alive) return;
    }
    const now = this.terrain(r, x);
    if (now === '~' && p.fire) { p.fire = false; this.say('order', 'La boue éteint le feu du camion.', { piece: p.id }); }
    if (now === '*') this.ignite(p);
    if (now === 'x') this.corrode(p);
    for (const q of this.on(r, x, p)) {
      if (!p.alive) return;
      if (!q.alive || q.r !== r || q.x !== x) continue;
      if (q.size === 'E') this.kill(q, 'est écrasée par le camion'); else yield* this.ram(p, q);
    }
  }
  /** Marqueurs Décombres encore disponibles. */
  markers() { return RUBBLE - Object.keys(this.S.rubble).length; }
  /** Direction dans laquelle un véhicule est éjecté par le camion : jamais vers une autre section. */
  veer(q) {
    for (;;) { const d = this.roll('direction'); if (!this.on(...step(q.r, q.x, d)).some(o => this.rig(o))) return d; }
  }
  /** Collision avec le camion : c'est toujours l'autre qui est poussé. p arrive sur o. */
  *ram(p, o) {
    const S = this.S, big = this.rig(p) ? p : o, hit = big === p ? o : p, top = this.lead(big), ask = { type: 'roll', player: this.keeper(p), dice: ['direction'], piece: p.id, ask: 'Collision ! ' + this.Name(hit) + ' est poussé' + this.fem(hit) + ', mais vers où ?' };
    let dir;
    const cast = () => { dir = this.veer(hit); this.say('dice', this.Name(hit) + ' est poussé' + this.fem(hit) + ' vers l’' + DIRS[dir] + '.', { piece: hit.id, dice: [['direction', dir]] }); };
    this.halt(hit);
    this.say('crash', 'Collision : ' + this.name(p) + ' percute ' + this.name(o) + '.', { cell: [p.r, p.x], by: p.owner, to: o.owner, size: o.size });
    if (!!top.fire !== !!hit.fire) this.ignite(top.fire ? hit : top);
    yield ask;
    cast();
    for (const q of [big, hit]) {
      if (q.owner < 0 || !S.players[q.owner].alive || (q === hit && this.boss(q) !== 'oskar')) continue;
      const a = yield { type: 'reroll', player: q.owner, piece: q.id, pushed: hit.id, dir, to: step(hit.r, hit.x, dir), ...(q === hit ? { why: CHIEFS.oskar.name } : {}) };
      if (a.yes) { this.say('order', S.players[q.owner].name + ' exige une relance.'); cast(); }
    }
    [, dir] = yield* this.brace(p, o, hit === p ? 'dessus' : 'dessous', dir, true);
    yield* this.goTo(hit, ...step(hit.r, hit.x, dir), false, dir);
  }
  /** Cibles de la roquette : à trois cases au plus d'une section. */
  range(pl) {
    const from = this.S.pieces.filter(p => p.alive && p.owner === pl.id && !p.waiting);
    return this.S.pieces.filter(q => q.alive && !q.waiting && q.owner !== pl.id && from.some(p => gap(p.r, p.x, q.r, q.x) <= 3)).map(q => q.id);
  }
  /** Ce que l'atelier peut retirer. */
  repairs(pl) {
    return this.S.pieces.filter(p => p.alive && p.owner === pl.id).flatMap(p => [
      ...p.dmg.map((t, i) => ({ token: [p.id, i], text: DAMAGE_NAME[t.type] + ('UC'.includes(p.size) ? ' de la ' : ' du ') + KIND[p.size] })),
      ...(p.fire ? [{ token: [p.id, 'fire'], text: 'Feu' }] : []), ...(p.acid ? [{ token: [p.id, 'acid'], text: 'Corrosion' }] : [])]);
  }
  *truckOrder(o, pl, v, res) {
    const S = this.S;
    if (o === 'roquette') {
      const targets = this.range(pl);
      const a = yield { type: 'shoot', player: pl.id, piece: v.id, from: [v.r, v.x], targets, odds: targets.map(id => DICE.tir.filter(f => this.hits(f, S.pieces[id])).length), rocket: true };
      if (a.target == null) return;
      const t = S.pieces[a.target], gun = this.parade(v).filter(p => !p.waiting).sort((p, q) => gap(p.r, p.x, t.r, t.x) - gap(q.r, q.x, t.r, t.x))[0];
      this.say('order', 'Roquette sur ' + this.name(t) + ' !', { piece: v.id });
      yield* this.volley(pl, gun.r, gun.x, t, null);
    } else if (o === 'gaz') {
      res.pts = 2; this.say('order', 'Plein gaz : 2 points de plus.', { piece: v.id });
    } else if (o === 'largage') {
      const p = this.parade(v).at(-1), { r, x } = p;
      this.say('order', 'Largage : ' + this.name(p) + ' est abandonnée et explose !', { piece: p.id });
      for (const q of DIRS.flatMap((_, d) => this.on(...step(r, x, d)))) if (q.alive && q.size !== 'E' && q.owner !== pl.id) yield* this.damage(q);
      if (p.alive) { this.kill(p, 'est larguée'); this.wreck(r, x); }
    } else {
      const all = this.repairs(pl), { token: [id, token] } = all.length > 1 ? yield* this.choose(pl.id, v.id, 'Atelier : que retires-tu du camion ?', all) : all[0];
      this.mend(S.pieces[id], token, 'Atelier');
    }
  }
  /** Pose une épave, s'il en reste une et si la case est libre. */
  wreck(r, x) {
    const S = this.S;
    if (this.at(r, x) || S.pieces.filter(q => q.alive && q.size === 'E').length >= MAX_WRECKS) return;
    S.pieces.push({ id: S.pieces.length, owner: -1, size: 'E', r, x, waiting: false, alive: true, dmg: [], stop: 0 });
  }

  /* ---------- 10. ordres ---------- */
  *order(pl, v, dice, team) {
    const S = this.S, res = { pts: 0, skid: false, twice: false, ghost: null, who: v.id }, ranges = ordersOf(pl);
    if (pl.order) return res;
    const orders = {};
    for (const o in ranges) {
      const d = dice.filter(i => ranges[o].includes(pl.dice[i].v));
      if (!d.length || (o === 'frappe' && S.round === 1) || !this.useful(o, pl, v, team)) continue;
      orders[o] = { dice: d };
      if (o === 'reparation') {
        orders[o].pieces = S.pieces.filter(p => p.alive && p.owner === pl.id && (p.dmg.length || p.fire || p.acid)).map(p => p.id);
        if (!orders[o].pieces.length) delete orders[o];
      }
    }
    if (!Object.keys(orders).length) return res;
    const a = yield { type: 'order', player: pl.id, piece: v.id, orders };
    if (a.order == null) return res;
    const d = pl.dice[a.die];
    d.used = a.order; pl.order = a.order; res.given = true;
    if (a.order === 'turbo') {
      res.pts = d.v;
      if (team && team.length > 1) res.who = (yield* this.choose(pl.id, v.id, 'Quelle moto prend le Turbo ?', team.map(p => this.bike(p)))).token;
      this.say('order', 'Turbo : ' + d.v + (d.v > 1 ? ' points' : ' point') + ' de plus' + (team ? ' pour ' + this.name(S.pieces[res.who]) : '') + '.', { piece: res.who });
    } else if (a.order === 'derapage') {
      res.skid = true;
      this.say('order', 'Dérapage : le premier véhicule rencontré sera traversé.', { piece: v.id });
    } else if (a.order === 'reparation') {
      const p = S.pieces[a.piece];
      this.mend(p, a.token, 'Réparation');
      if (pl.chief === 'solveig') for (const k of ['fire', 'acid']) if (p[k]) this.mend(p, k, CHIEFS.solveig.name);
    } else if (team) {
      yield* this.packOrder(a.order, pl, v, res, team);
    } else if (pl.kind === 'camion') {
      yield* this.truckOrder(a.order, pl, v, res);
    } else if (a.order !== 'frappe') {
      yield* this.special(a.order, pl, v, res);
    } else {
      pl.drone = { r: a.r, x: a.x };
      this.say('order', 'Frappe : le drone ' + of(pl.name) + ' se pose en ' + this.where(a.r, a.x) + '.', { cell: [a.r, a.x] });
      yield* this.shoot(pl, a.r, a.x);
    }
    return res;
  }

  /* ---------- module B : ordres spéciaux des chefs ---------- */
  /** Dégâts qu'on peut passer d'un véhicule à un autre. */
  parts(pl) {
    const mine = this.S.pieces.filter(p => p.alive && p.owner === pl.id), room = mine.filter(p => p.dmg.length < 2);
    return mine.flatMap(p => p.dmg.map((t, i) => ({ token: [p.id, i], text: DAMAGE_NAME[t.type] + ' du ' + KIND[p.size], to: room.filter(q => q !== p) }))).filter(o => o.to.length);
  }
  hover(pl) {
    const near = new Map(), far = new Map([[pl.drone.r + ',' + pl.drone.x, [pl.drone.r, pl.drone.x]]]);
    for (let i = 0; i < 3; i++) for (const c of [...far.values()]) for (let d = 0; d < 6; d++) {
      const [r, x] = step(...c, d), k = r + ',' + x;
      if (this.terrain(r, x) == null || far.has(k)) continue;
      far.set(k, [r, x]); if (this.isFree(r, x)) near.set(k, [r, x]);
    }
    return [...near.values()];
  }
  /** Cet ordre peut-il servir maintenant ? */
  useful(o, pl, v, team) {
    const S = this.S;
    switch (o) {
      case 'pieces': return this.parts(pl).length > 0;
      case 'double': return S.round > 1;
      case 'aspiration': return !v.waiting && !!this.at(...step(v.r, v.x, 0));
      case 'escorte': return S.round > 1 && !!pl.drone && this.hover(pl).length > 0;
      case 'piege': return !v.waiting && this.around(v.r, v.x).length > 0 && this.stock(S.danger) > 0;
      case 'bouclier': return S.pieces.some(p => p.alive && p.owner === pl.id && !p.shield);
      case 'ralliement': return this.fleet(pl.id).some(p => !team.includes(p));
      case 'abordage': return S.round > 1 && this.raids(pl).length > 0;
      case 'renfort': return S.pieces.some(p => p.owner === pl.id && !p.alive) && this.gates().length > 0;
      case 'roquette': return S.round > 1 && this.range(pl).length > 0;
      case 'largage': { const p = this.parade(v).at(-1); return p !== v && !p.waiting; }
      case 'atelier': return this.repairs(pl).length > 0;
      default: return true;
    }
  }
  *special(o, pl, v, res) {
    const S = this.S, title = CHIEFS[pl.chief].title, cells = list => list.map(([r, x]) => ({ token: [r, x], text: this.where(r, x), cell: [r, x] }));
    if (o === 'pieces') {
      const all = this.parts(pl), from = all.length > 1 ? yield* this.choose(pl.id, v.id, 'Quel dégât veux-tu déplacer ?', all.map(({ token, text }) => ({ token, text }))) : all[0];
      const [id, i] = from.token, p = S.pieces[id], to = all.find(a => a.token[0] === id && a.token[1] === i).to;
      const q = to.length > 1 ? S.pieces[(yield* this.choose(pl.id, v.id, 'Vers quel véhicule ?', to.map(q => ({ token: q.id, text: 'Ton ' + KIND[q.size] })))).token] : to[0];
      const [t] = p.dmg.splice(i, 1); q.dmg.push(t);
      this.say('order', title + ' : ' + DAMAGE_NAME[t.type] + ' passe du ' + KIND[p.size] + ' au ' + KIND[q.size] + ' ' + of(pl.name) + (this.ok(q) ? '.' : ', hors service !'), { piece: q.id });
    } else if (o === 'double') {
      res.twice = true; this.say('order', title + ' : ' + this.name(v) + ' pourra tirer sur deux cibles.', { piece: v.id });
    } else if (o === 'aspiration') {
      const q = this.at(...step(v.r, v.x, 0));
      res.pts = 2; res.ghost = q.id; this.say('order', title + ' : 2 points de plus, et ' + this.name(v) + ' peut traverser ' + this.name(q) + '.', { piece: v.id });
    } else if (o === 'charge') {
      v.charge = true; this.say('order', title + ' : ' + this.name(v) + ' va choisir où pousser le premier véhicule percuté.', { piece: v.id });
    } else if (o === 'escorte') {
      const { token: [r, x] } = yield* this.choose(pl.id, null, 'Où envoyer ton drone ? Touche une case.', cells(this.hover(pl)));
      pl.drone = { r, x };
      this.say('order', title + ' : le drone ' + of(pl.name) + ' vole jusqu’en ' + this.where(r, x) + '.', { cell: [r, x] });
      yield* this.shoot(pl, r, x);
    } else if (o === 'piege') {
      const t = this.draw(S.danger), { token: [r, x] } = yield* this.choose(pl.id, v.id, 'Tu as pioché : ' + DANGER_NAME[t.type] + '. Touche la case où cacher cette carte.', cells(this.around(v.r, v.x)), { secret: true, card: { kind: 'danger', type: t.type } });
      S.tokens[r + ',' + x] = { type: t.type, up: false };
      this.say('order', title + ' : ' + pl.name + ' cache un danger en ' + this.where(r, x) + '.', { cell: [r, x] });
    } else if (o === 'quitte') {
      const [n] = yield* this.toss(pl.id, ['mouvement'], title + ' : il faut 4, 5 ou 6.', { piece: v.id });
      if (n >= 4) res.pts = 4;
      this.say('dice', title + ' : ' + n + (n >= 4 ? ', 4 points de plus !' : ', rien de plus.'), { piece: v.id, dice: [['mouvement', n]] });
    } else {
      const mine = S.pieces.filter(p => p.alive && p.owner === pl.id && !p.shield);
      const p = mine.length > 1 ? S.pieces[(yield* this.choose(pl.id, v.id, 'Quel véhicule protéger ?', mine.map(p => ({ token: p.id, text: 'Ton ' + KIND[p.size] })))).token] : mine[0];
      p.shield = S.round; this.say('order', title + ' : le prochain dégât ' + of(this.name(p)).replace('de le ', 'du ') + ' sera annulé.', { piece: p.id });
    }
  }

  /** Retire un jeton dégât (son rang), le feu ou la corrosion. */
  mend(p, token, why) {
    const was = this.ok(p);
    let what;
    if (token === 'fire' || token === 'acid') { p[token] = false; what = token === 'fire' ? 'feu éteint' : 'corrosion nettoyée'; }
    else { const [t] = p.dmg.splice(token, 1); this.S.damage.out.push(t); what = DAMAGE_NAME[t.type] + ' retiré'; }
    this.say('order', why + ' : ' + what + ', ' + this.name(p) + (!was && this.ok(p) ? ' repart.' : p.dmg.length || p.fire || p.acid ? ' va mieux.' : ' est remis à neuf.'), { piece: p.id });
  }

  /* ---------- module A : feu, corrosion, tremplins ---------- */
  ignite(p) {
    p = this.lead(p);
    if (p.fire || p.size === 'E' || this.S.pieces.filter(q => q.alive && q.fire).length >= FIRES) return;
    p.fire = true; this.say('fire', this.Name(p) + ' prend feu !', { piece: p.id, cell: [p.r, p.x] });
  }
  acids() { return Object.keys(this.S.acid).length + this.S.pieces.filter(q => q.alive && q.acid).length; }
  corrode(p) {
    p = this.lead(p);
    if (p.acid || p.size === 'E' || this.acids() >= ACIDS) return;
    p.acid = true; this.say('acid', this.Name(p) + ' est corrodé : un point de moins à chaque déplacement.', { piece: p.id, cell: [p.r, p.x] });
  }
  /** Dé de brasier d'un véhicule en feu, avant de rouler. Renvoie les points gagnés, ou null si le véhicule ne roule pas. */
  *blaze(v) {
    v.blaze = null;   // dernier dé de brasier, affiché sur le véhicule avec son dé : [face, points gagnés]
    if (!v.fire) return { pts: 0 };
    const [f] = yield* this.toss(v.owner, ['brasier'], this.Name(v) + ' est en feu : lance le dé de brasier.', { piece: v.id });
    const pts = { panique: 1, fournaise: 2 }[f] || 0, wheel = !!this.S.mv;
    if (f === 'eteint') v.fire = false;
    v.blaze = [f, wheel ? 0 : pts];
    this.say('dice', { eteint: 'Éteint : ' + this.name(v) + ' ne brûle plus.', brulure: 'Brûlure : ' + this.name(v) + ' subit un dégât et ne roule pas.' }[f] || BLAZE_NAME[f] + ' : ' + (wheel ? 'sans effet en roue libre.' : pts + (pts > 1 ? ' points de plus.' : ' point de plus.')), { piece: v.id, dice: [['brasier', f]] });
    if (f === 'brulure') { yield* this.damage(v); return null; }
    return { pts };
  }
  /** Tremplin pris de face : vol en ligne droite, puis atterrissage. */
  *jump(p) {
    const S = this.S, two = p.size === 'B', all = yield* this.fate(p, two ? ['cascade', 'cascade'] : ['cascade'], this.Name(p) + ' prend le tremplin : saut de combien de cases ?'), far = n => n + (n > 1 ? ' cases' : ' case');
    let [n, m] = all;
    this.say('dice', this.Name(p) + ' s’envole' + (two && n !== m ? ' : ' + n + ' ou ' + m + ' cases.' : ' sur ' + far(n) + ' !'), { piece: p.id, dice: all.map(n => ['cascade', n]) });
    if (two && n !== m) n = (yield* this.choose(this.keeper(p), p.id, 'Quel saut choisis-tu ?', all.map(n => ({ token: n, text: far(n) })))).token;
    const r = p.r, x = p.x + n;
    p.air = true;
    while (x >= this.end()) { if (S.last) { p.air = false; return this.finish(p); } this.scroll(p); }
    if (this.terrain(r, x) !== '#') for (const o of this.on(r, x, p)) {
      if (two && o.size === 'B') continue;
      this.say('crash', this.Name(p) + ' retombe sur ' + this.name(o) + '.', { cell: [r, x], by: p.owner, to: o.owner, size: o.size });
      yield* this.damage(o);
    }
    p.air = false;
    yield* this.goTo(p, r, x, false, 0);
  }

  /* ---------- 11. déplacement ---------- */
  *drive(v, pts, { skid, ghost }) {
    const mv = this.S.mv = { id: v.id, pts, road: v.waiting || this.smooth(v, this.terrain(v.r, v.x)), skid, halt: false, wheel: false, ghost, bonusRoad: this.S.road + (this.boss(v) === 'nour' ? 1 : 0), safe: [v.r, v.x, v.waiting] };
    while (mv.pts > 0 && !mv.halt) yield* this.oneStep(v, mv.pts === 1 && this.card(v, 2) ? 'Frein moteur : s’arrêter là' : '');
    if (mv.halt || !mv.road || !this.ok(v) || v.dmg.some(t => t.type === 'pneu')) return;
    const a = yield { type: 'bonus', player: v.owner, piece: v.id, n: mv.bonusRoad };
    if (!a.yes) return;
    mv.pts = mv.bonusRoad; mv.bonus = true;
    this.say('bonus', 'Bonus de route : ' + mv.pts + (mv.pts > 1 ? ' cases.' : ' case.'), { piece: v.id });
    while (mv.pts > 0 && !mv.halt) yield* this.oneStep(v);
  }
  /** stop : texte du bouton qui permet de ne pas faire ce pas. */
  *oneStep(v, stop = '') {
    const S = this.S, first = !S.mv.rolled;
    if (S.seen && !first && !this.rig(v) && this.stuck(v)) {   // Explorateurs : on finit au fond du cul-de-sac ; il faudra s'écraser au prochain déplacement
      S.mv.pts = 0; S.mv.halt = true;
      this.say('order', 'Cul-de-sac : ' + this.name(v) + ' s’arrête au pied des rochers. Son prochain déplacement lui sera fatal.', { piece: v.id });
      return;
    }
    const back = first && !v.waiting && this.card(v, 7);
    S.mv.rolled = true; S.mv.back = back;
    const cells = v.waiting ? [0, 1, 2, 3, 4, 5].map(r => [r, S.base]) : ARC.map(d => step(v.r, v.x, d)).filter(c => c[0] >= 0 && c[0] <= 5);
    const ahead = cells.length;
    if (back) for (const d of [2, 3, 4]) { const c = step(v.r, v.x, d), t = this.terrain(...c); if (t != null && t !== '#') cells.push(c); }
    if (this.rig(v) && !S.mv.rubble) for (let i = cells.length; i--;) if (this.terrain(...cells[i]) === '#') cells.splice(i, 1);
    if (!cells.length) { S.mv.pts = 0; this.say('order', this.Name(v) + ' est bloqué : plus de décombres pour passer.', { piece: v.id }); return; }
    const options = cells.map(([r, x]) => {
      const t = this.terrain(r, x);
      return { r, x, terrain: t, cost: S.mv.wheel ? 0 : this.cost(v, t) };
    });
    const a = yield { type: 'move', player: v.owner, piece: v.id, options, ...(stop ? { stop } : {}) };
    if (a.stop) {
      S.mv.pts = 0; if (this.card(v, 2) && !S.mv.wheel) this.spend(v);
      return;
    }
    if (a.option >= ahead) this.spend(v);
    S.mv.back = false;
    const c = options[a.option], dir = v.waiting ? 0 : [5, 0, 1, 2, 3, 4].find(d => step(v.r, v.x, d).join() === c.r + ',' + c.x);
    yield* this.goTo(v, c.r, c.x, true, dir);
  }
  /** Fait entrer une pièce dans une case, volontairement ou non, et applique tout ce qui en découle. dir : direction d'entrée. */
  *goTo(p, r, x, vol, dir, again) {
    if (this.rig(p)) return yield* this.crush(p, r, x);
    const S = this.S, mv = S.mv && S.mv.id === p.id ? S.mv : null;
    if (r < 0 || r > 5 || x < S.base) return this.kill(p, 'sort de la route');
    if (x >= this.end()) { if (S.last) return this.finish(p); this.scroll(p); }
    p.r = r; p.x = x; p.waiting = false; const visit = p.moves = (p.moves || 0) + 1;
    if (mv) mv.dir = dir;
    const t = this.terrain(r, x);
    if (vol && mv) mv.pts = mv.wheel ? 0 : Math.max(0, mv.pts - this.cost(p, t));
    if (!again) this.say('move', '', { piece: p.id });
    if (t === '#') return this.kill(p, 's’écrase contre un obstacle');
    const key = r + ',' + x, tk = (yield* this.dodge(p, S.tokens[key], vol, mv)) ? null : S.tokens[key];
    let stay = true;
    if (tk) {
      const fresh = !tk.up;
      if (fresh) {
        yield* this.turnOver(p, 'danger', this.Name(p) + ' arrive sur un danger. Retourne la carte !', [r, x]);
        tk.up = true; this.info++;
        this.say('token', DANGER_NAME[tk.type] + ' révélée en ' + this.where(r, x) + '.', { cell: [r, x], token: tk.type, card: { kind: 'danger', type: tk.type } });
      }
      if (tk.type === 'mine' || tk.type === 'epave' || tk.type === 'citerne' || tk.type === 'caisse') { delete S.tokens[key]; S.danger.out.push({ type: tk.type }); }
      if (tk.type === 'boue' && fresh && vol && mv && mv.pts > 0 && !mv.cases && !this.card(p, 3)) mv.pts--;
      if (tk.type === 'epave' && S.pieces.filter(q => q.alive && q.size === 'E').length < MAX_WRECKS)
        S.pieces.push({ id: S.pieces.length, owner: -1, size: 'E', r, x, waiting: false, alive: true, dmg: [], stop: 0 });
      if (mv && !this.smooth(p, this.terrain(r, x))) mv.road = false;
      if (tk.type === 'mine') {
        const own = S.players[p.owner];
        if (this.card(p, 20)) this.say('order', 'Détecteur : ' + this.name(p) + ' ignore la mine.', { piece: p.id });
        else if (this.boss(p) === 'tibor' && !own.used.mine) { own.used.mine = true; this.say('order', CHIEFS.tibor.name + ' désamorce la mine : aucun effet.', { piece: p.id }); }
        else { stay = false; yield* this.damage(p); }
      }
      if (tk.type === 'citerne') {
        stay = false;
        const hurt = [p, ...DIRS.flatMap((_, d) => this.on(...step(r, x, d), p))];
        for (const q of hurt) if (q.alive) yield* this.damage(q);
      }
      if (tk.type === 'caisse' && p.size !== 'E') yield* this.crate(p);
      if (tk.type === 'huile' && this.card(p, 4)) this.say('order', 'Pneus cloutés : ' + this.name(p) + ' ignore l’huile.', { piece: p.id });
      else if (tk.type === 'huile') {
        stay = false;
        const [d] = yield* this.fate(p, ['direction'], this.Name(p) + ' glisse sur l’huile : vers où ?');
        this.say('dice', this.Name(p) + ' glisse vers l’' + DIRS[d] + '.', { piece: p.id, dice: [['direction', d]] });
        yield* this.goTo(p, ...step(r, x, d), false, d);
      }
    } else if (mv && !this.smooth(p, t)) mv.road = false;
    // Une carte posée par un joueur peut couvrir de la boue, un brasier ou un tremplin : le terrain agit après elle, si le véhicule est encore là.
    if (!stay && p.moves === visit && tk.type !== 'huile' && '~*x>'.includes(this.terrain(r, x))) stay = true;
    if (!stay || !p.alive) return;
    const now = this.terrain(r, x);
    if (now === '~' && p.fire) { p.fire = false; this.say('order', 'La boue éteint le feu : ' + this.name(p) + ' ne brûle plus.', { piece: p.id }); }
    if (now === '*') this.ignite(p);
    if (now === 'x') this.corrode(p);
    if (now === '>') {
      if (dir === 0) return yield* this.jump(p);
      if (!this.before()) return this.kill(p, 'prend le tremplin de travers et se retourne');
      // Ancienne règle, pour les coups joués avant son changement (voir migration.js).
      this.say('order', this.Name(p) + ' prend le tremplin de travers et se retourne à moitié.', { piece: p.id });
      yield* this.damage(p);
      if (!p.alive || p.moves !== visit) return;
    }
    const here = this.on(r, x, p), o = p.size === 'B' ? here.find(q => q.size !== 'B') : here[0];
    if (!o) {   // des motos entre elles : elles se faufilent, mais jamais trois au repos
      if (here.length < 2) { if (mv && !(S.tokens[key] && !S.tokens[key].up)) mv.safe = [r, x, false]; return; }
      if (vol && mv) return;
      this.say('order', 'Déjà deux motos ici : ' + this.name(p) + ' est poussée plus loin.', { piece: p.id });
      return yield* this.goTo(p, ...step(r, x, dir), false, dir);
    }
    const on = mv && mv.pts > 0 && !(S.seen && this.stuck(p));   // au fond d'un cul-de-sac, on ne passe pas à travers l'obstacle
    if (on && mv.skid) {
      mv.skid = false;
      this.say('order', this.Name(p) + ' dérape et évite ' + this.name(o) + '.', { piece: p.id });
      return;
    }
    if (on && here.some(q => q.id === mv.ghost)) {
      mv.ghost = null;
      this.say('order', 'Aspiration : ' + this.name(p) + ' traverse ' + this.name(o) + '.', { piece: p.id });
      return;
    }
    if (this.rig(o)) return yield* this.ram(p, o);
    if (p.size === 'B') return yield* this.bump(p, o);
    if (o.size !== 'B') return yield* this.collide(p, o);
    for (const q of here) if (p.alive && q.alive && [p, q].every(z => z.r === r && z.x === x)) yield* this.bump(p, q);
  }
  /** Une moto peut esquiver un jeton caché. Renvoie vrai si le jeton reste caché. */
  *dodge(p, tk, vol, mv) {
    if (p.size !== 'B' || !tk || tk.up || !vol || !mv) return false;
    const more = mv.pts > 0 || (!mv.bonus && !mv.wheel && mv.road && mv.bonusRoad > 0 && this.smooth(p, this.terrain(p.r, p.x)));
    if (!more) return false;   // elle finirait dessus : il faut le révéler
    if (!(yield* this.choose(p.owner, p.id, this.Name(p) + ' arrive sur un danger caché. Tenter de l’esquiver ? Il faut 4, 5 ou 6.', [{ token: true, text: 'Esquiver' }, { token: false, text: 'Retourner la carte' }], { dodge: true })).token) return false;
    const [n] = yield* this.toss(p.owner, ['mouvement'], 'Esquive : il faut 4, 5 ou 6.', { piece: p.id, dodge: true });
    this.say('dice', 'Esquive : ' + n + (n >= 4 ? ', le danger reste caché.' : ', raté !'), { piece: p.id, dice: [['mouvement', n]] });
    return n >= 4;
  }
  /** Caisse de pièces : un dégât, le feu ou la corrosion en moins, au choix. */
  *crate(p) {
    const options = [...p.dmg.map((t, token) => ({ token, text: DAMAGE_NAME[t.type] })), ...(p.fire ? [{ token: 'fire', text: 'Feu' }] : []), ...(p.acid ? [{ token: 'acid', text: 'Corrosion' }] : [])];
    if (!options.length) return;
    const a = options.length > 1 ? yield { type: 'pick', player: this.keeper(p), piece: p.id, ask: 'Caisse de pièces : que retires-tu ' + of(this.name(p)).replace('de le ', 'du ') + ' ?', options } : { pick: 0 };
    this.mend(p, options[a.pick].token, 'Caisse de pièces');
  }
  halt(p) { if (this.rig(p)) return; p.stop++; const mv = this.S.mv; if (mv && mv.id === p.id) { mv.pts = 0; mv.halt = true; } }

  /* ---------- 13. collisions ---------- */
  *collide(p, o) {
    const S = this.S;
    this.halt(p); this.halt(o);
    let who, dir;
    const dice = ['collision', 'direction'], cast = found => {
      [who, dir] = found;
      const hit = who === 'dessus' ? p : o;
      this.say('dice', this.Name(hit) + ' est poussé' + this.fem(hit) + ' vers l’' + DIRS[dir] + '.', { piece: hit.id, dice: [['collision', who], ['direction', dir]] });
    };
    this.say('crash', 'Collision : ' + this.name(p) + ' percute ' + this.name(o) + '.', { cell: [p.r, p.x], by: p.owner, to: o.owner, size: o.size });
    if (!!p.fire !== !!o.fire) this.ignite(p.fire ? o : p);
    if (p.charge) {
      p.charge = false;
      const all = ARC.map(d => ({ token: d, text: 'Vers l’' + DIRS[d] })).filter((_, i) => { const r = step(o.r, o.x, ARC[i])[0]; return r >= 0 && r <= 5; }).map(c => ({ ...c, cell: step(o.r, o.x, c.token) }));
      who = 'dessous'; dir = (yield* this.choose(p.owner, p.id, 'Charge : où pousses-tu ' + this.name(o) + ' ?', all)).token;
      this.say('order', 'Charge : ' + this.name(o) + ' est poussé' + this.fem(o) + ' vers l’' + DIRS[dir] + '.', { piece: o.id });
      [who] = yield* this.brace(p, o, who, dir, false);
    } else {
      cast(yield* this.fate(p, dice, 'Collision ! Qui est poussé, et vers où ?'));
      // Qui peut faire relancer : le plus gros, et Oskar Rempart quelle que soit la taille. Le plus gros passe en premier.
      const claims = [], [a, b] = [this.weight(p), this.weight(o)];
      if (a !== b) claims.push({ q: a > b ? p : o });
      for (const q of [p, o]) if (this.boss(q) === 'oskar' && !claims.some(c => c.q.owner === q.owner)) claims.push({ q, why: CHIEFS.oskar.name });
      claims.sort((c, d) => this.weight(d.q) - this.weight(c.q));
      for (const { q, why } of claims) {
        if (q.owner < 0 || !S.players[q.owner].alive) continue;
        const pushed = who === 'dessus' ? p : o, to = step(pushed.r, pushed.x, dir);
        const a = yield { type: 'reroll', player: q.owner, piece: q.id, pushed: pushed.id, dir, to, ...(why ? { why } : {}) };
        if (a.yes) { this.say('order', S.players[q.owner].name + ' exige une relance.'); cast(dice.map(d => this.roll(d))); }
      }
      [who, dir] = yield* this.brace(p, o, who, dir, true);
    }
    const hit = who === 'dessus' ? p : o;
    yield* this.goTo(hit, ...step(hit.r, hit.x, dir), false, dir);
  }

  /** Une moto et un véhicule ou une épave : seule la moto est déplacée, et seul le dé de direction est lancé. p arrive sur o. */
  *bump(p, o) {
    const S = this.S, bike = p.size === 'B' ? p : o, big = bike === p ? o : p;
    let dir;
    const cast = d => { dir = d; this.say('dice', this.Name(bike) + ' est poussée vers l’' + DIRS[dir] + '.', { piece: bike.id, dice: [['direction', dir]] }); };
    this.halt(p); this.halt(o);
    this.say('crash', 'Collision : ' + this.name(p) + ' percute ' + this.name(o) + '.', { cell: [p.r, p.x], by: p.owner, to: o.owner, size: o.size });
    if (!!p.fire !== !!o.fire) this.ignite(p.fire ? o : p);
    if (p.charge) {
      p.charge = false;
      const all = ARC.map(d => ({ token: d, text: 'Vers l’' + DIRS[d], cell: step(o.r, o.x, d) })).filter(c => c.cell[0] >= 0 && c.cell[0] <= 5);
      dir = (yield* this.choose(p.owner, p.id, 'Charge : où pousses-tu ' + this.name(o) + ' ?', all)).token;
      this.say('order', 'Charge : ' + this.name(o) + ' est poussée vers l’' + DIRS[dir] + '.', { piece: o.id });
    } else {
      cast((yield* this.fate(p, ['direction'], 'Collision ! La moto est poussée, mais vers où ?'))[0]);
      if (big.owner >= 0 && S.players[big.owner].alive) {
        const a = yield { type: 'reroll', player: big.owner, piece: big.id, pushed: bike.id, dir, to: step(bike.r, bike.x, dir) };
        if (a.yes) { this.say('order', S.players[big.owner].name + ' exige une relance.'); cast(this.roll('direction')); }
      }
      [, dir] = yield* this.brace(p, o, bike === p ? 'dessus' : 'dessous', dir, true);
    }
    yield* this.goTo(bike, ...step(bike.r, bike.x, dir), false, dir);
  }

  /** Améliorations qui changent le résultat d'une collision : Pare-buffle, Ancre, puis Arceau. */
  *brace(p, o, who, dir, dice) {
    const S = this.S, bad = (q, d) => { const [r, x] = step(q.r, q.x, d); return r < 0 || r > 5 || x < S.base || this.terrain(r, x) === '#'; };
    let hit = who === 'dessus' ? p : o;
    const truck = this.rig(p) || this.rig(o);   // contre le camion, seul l'arceau sert
    if (dice && !truck && this.card(p, 17)) {
      const { token } = yield* this.choose(p.owner, p.id, 'Pare-buffle : ' + this.name(hit) + ' part vers l’' + DIRS[dir] + '. Décaler ?', [0, 5, 1].map(k => ({ token: (dir + k) % 6, text: (k ? 'Plutôt vers l’' : 'Garder : vers l’') + DIRS[(dir + k) % 6] })));
      if (token !== dir) { dir = token; this.say('order', 'Pare-buffle : ' + this.name(hit) + ' part plutôt vers l’' + DIRS[dir] + '.', { piece: hit.id }); }
    }
    if (!truck && this.card(hit, 19)) {
      const other = hit === p ? o : p;
      if (yield* this.yes(hit.owner, hit.id, 'Ancre : faire pousser ' + this.name(other) + ' vers l’' + DIRS[dir] + ' à la place ' + of(this.name(hit)).replace('de le ', 'du ') + ' ?', 'Utiliser l’ancre', 'Non')) {
        this.spend(hit); hit = other;
        this.say('order', this.Name(hit) + ' est poussé' + this.fem(hit) + ' vers l’' + DIRS[dir] + '.', { piece: hit.id });
      }
    }
    if (dice && this.card(hit, 21) && bad(hit, dir) && (yield* this.yes(hit.owner, hit.id, 'Arceau : ' + this.name(hit) + ' va être éliminé. Relancer la direction ?', 'Relancer', 'Non'))) {
      this.spend(hit); dir = truck ? this.veer(hit) : this.roll('direction');
      this.say('dice', this.Name(hit) + ' part vers l’' + DIRS[dir] + '.', { piece: hit.id, dice: [['direction', dir]] });
    }
    return [hit === p ? 'dessus' : 'dessous', dir];
  }

  /* ---------- 14. tir ---------- */
  /** Faces du dé de tir qui touchent cette pièce, pour ce véhicule (v) ou pour un drone. */
  hits(face, t, v) { return face.includes('EB'.includes(t.size) ? 'L' : this.rig(t) ? 'P' : t.size) || (!!v && this.card(v, 13) && SIZE[t.size] < 2 && face === 'M'); }
  /** Tir d'un véhicule (v) ou, sans lui, du drone posé en r, x. twice : deux cibles différentes. pack : motos déplacées ou sections du camion, dont une seule tire. */
  *shoot(pl, r, x, v, twice, pack) {
    const S = this.S, done = [];
    if (pack) {
      const sight = p => this.targets(p.r, p.x, pl, p).filter(id => S.pieces[id].owner !== pl.id), guns = pack.filter(p => this.ok(p) && !p.waiting && sight(p).length), targets = [...new Set(guns.flatMap(sight))];
      if (!targets.length) return;
      const a = yield { type: 'shoot', player: pl.id, piece: guns[0].id, from: [guns[0].r, guns[0].x], targets, odds: targets.map(id => DICE.tir.filter(f => this.hits(f, S.pieces[id])).length), pack: true };
      if (a.target == null) return;
      const gun = guns.find(p => sight(p).includes(a.target));
      return yield* this.volley(pl, gun.r, gun.x, S.pieces[a.target], gun, pl.kind === 'meute' && this.fleet(pl.id).some(p => p !== gun && !p.waiting && sight(p).includes(a.target)));
    }
    for (let i = 0; i < (twice ? 2 : 1); i++) {
      if (v) { if (!this.ok(v)) return; r = v.r; x = v.x; }
      const targets = this.targets(r, x, pl, v).filter(id => !done.includes(id));
      if (!targets.length) return;
      const a = yield { type: 'shoot', player: pl.id, piece: v ? v.id : null, from: [r, x], targets, odds: targets.map(id => DICE.tir.filter(f => this.hits(f, S.pieces[id], v)).length) };
      if (a.target == null) return;
      done.push(a.target);
      const t = S.pieces[a.target];
      yield* this.volley(pl, r, x, t, v);
      if (v && t.alive && this.card(v, 16) && (yield* this.yes(pl.id, v.id, 'Double détente : tirer encore sur ' + this.name(t) + ' ?', 'Tirer encore', 'Garder la carte'))) { this.spend(v); yield* this.volley(pl, v.r, v.x, t, v); }
    }
  }
  /** Un tir, avec les relances du tireur puis du visé, chacune une seule fois. */
  *volley(pl, r, x, t, v, cross) {
    const own = this.S.players[t.owner];
    for (;;) {
      const face = this.roll('tir'), hit = this.hits(face, t, v), lure = hit && t.owner !== pl.id && own && own.alive && this.card(t, 22);
      const again = !hit && (v && this.card(v, 11) ? 'viseur' : pl.chief === 'bastien' && !pl.used.shot ? 'bastien' : cross ? 'cross' : '');
      this.say('shot', (hit ? 'Touché : ' : 'Raté : ') + this.name(t) + (lure || again ? '' : hit ? ' subit un dégât' : ' s’en sort') + ' (le dé touche ' + ({ '': 'personne', P: 'les L', M: 'les M', LM: 'les S et M', MP: 'les M et L', LMP: 'toutes les tailles' })[face] + ').', { from: [r, x], cell: [t.r, t.x], hit, by: pl.id, to: t.owner, size: t.size, dice: [['tir', face]] });
      if (again && (yield* this.yes(pl.id, v ? v.id : null, ({ viseur: 'Viseur', cross: 'Tir croisé' }[again] || CHIEFS.bastien.name) + ' : relancer ce tir raté ?', 'Relancer le tir', 'Non'))) {
        if (again === 'viseur') this.spend(v); else if (again === 'cross') { cross = false; this.say('order', 'Tir croisé : ' + pl.name + ' relance.'); } else { pl.used.shot = true; this.say('order', CHIEFS.bastien.name + ' relance son tir.'); }
        continue;
      }
      if (lure && (yield* this.yes(t.owner, t.id, 'Leurre : faire relancer ce tir réussi contre ' + this.name(t) + ' ?', 'Faire relancer', 'Non'))) { this.spend(t); continue; }
      if (!hit) return;
      if (v && this.card(v, 12) && !this.rig(t)) {
        const dirs = [0, 1, 2, 3, 4, 5].map(d => ({ token: d, text: 'Pousser vers l’' + DIRS[d], cell: step(t.r, t.x, d) })).map(({ cell, ...o }) => (this.terrain(...cell) == null ? o : { ...o, cell }));
        const { token } = yield* this.choose(pl.id, v.id, 'Harpon : infliger le dégât, ou pousser ' + this.name(t) + ' d’une case ?', [{ token: null, text: 'Infliger le dégât' }, ...dirs]);
        if (token != null) { this.say('order', 'Harpon : ' + this.name(t) + ' est poussé' + this.fem(t) + ' vers l’' + DIRS[token] + '.', { piece: t.id }); return yield* this.goTo(t, ...step(t.r, t.x, token), false, token); }
      }
      return yield* this.damage(t);
    }
  }

  /* ---------- 15. dégâts ---------- */
  *damage(p) {
    const S = this.S, pl = S.players[p.owner], calm = this.card(p, 8), kit = this.card(p, 23) && p.dmg.length === 1;
    if (p.shield) { p.shield = 0; this.say('order', 'Bouclier : ' + this.name(p) + ' ne subit pas ce dégât.', { piece: p.id }); return; }
    if (this.card(p, 18) && (yield* this.yes(p.owner, p.id, 'Plaques soudées : annuler ce dégât sur ' + this.name(p) + ' ?', 'Annuler le dégât', 'Garder la carte'))) { this.spend(p); return; }
    this.halt(p);
    if (p.size === 'E' || p.size === 'B') return this.kill(p, 'est détruite');
    if (this.rig(p) && p.dmg.length + 1 >= this.room(p)) {
      const { r, x } = p;
      this.kill(p, p.size === 'T' ? 'explose : tout le camion est perdu' : 'est détruite');
      if (p.size !== 'T') this.wreck(r, x);
      return;
    }
    if (p.dmg.length >= 2) return this.kill(p, 'était déjà hors service et explose');
    yield* this.turnOver(p, 'degat', this.Name(p) + ' est touché' + this.fem(p) + '. Retourne la carte dégât !', [p.r, p.x]);
    let t = this.draw(S.damage);
    if (this.boss(p) === 'anselme' && !pl.used.armor && this.stock(S.damage)) {
      pl.used.armor = true;
      const two = [t, this.draw(S.damage)];
      const { token } = yield* this.choose(pl.id, p.id, CHIEFS.anselme.name + ' : quel dégât prends-tu ?', two.map((t, token) => ({ token, text: DAMAGE_NAME[t.type] + (t.type === 'embardee' ? ' vers l’' + DIRS[t.dir] : '') })));
      t = two[token]; S.damage.out.push(two[1 - token]);
    }
    p.dmg.push(t);
    this.say('damage', this.Name(p) + ' : ' + DAMAGE_NAME[t.type] + (t.type === 'embardee' ? ' vers l’' + DIRS[t.dir] : '') + (p.dmg.length === 2 ? '. Hors service !' : '.'), { piece: p.id, cell: [p.r, p.x], card: { kind: 'degat', type: t.type, dir: t.dir } });
    yield* this.suffer(p, t, calm);
    if (!kit || !p.alive || p.dmg.length < 2 || !p.card) return;
    const { token } = yield* this.choose(p.owner, p.id, 'Kit de secours : quel dégât retirer ' + of(this.name(p)).replace('de le ', 'du ') + ' ?', p.dmg.map((t, token) => ({ token, text: DAMAGE_NAME[t.type] })));
    p.card = null; this.mend(p, token, 'Kit de secours');
  }
  /** Effet immédiat d'un jeton dégât. calm : le véhicule a des stabilisateurs. */
  *suffer(p, t, calm) {
    const S = this.S;
    if (t.type === 'incendie') this.ignite(p);
    if (t.type === 'fuite') {
      const key = p.r + ',' + p.x;
      this.corrode(p);
      if (!this.rig(p) && !S.acid[key] && this.terrain(p.r, p.x) !== '#' && this.acids() < ACIDS) { S.acid[key] = true; this.say('acid', 'La case devient de la boue toxique.', { cell: [p.r, p.x] }); }
    }
    if (this.rig(p) && t.type !== 'eclats') return;   // le camion ne bouge pas : le jeton occupe seulement un emplacement
    if (calm && (t.type === 'embardee' || t.type === 'sonne')) this.say('order', 'Stabilisateurs : ' + this.name(p) + ' ne bouge pas.', { piece: p.id });
    else if (t.type === 'embardee') yield* this.goTo(p, ...step(p.r, p.x, t.dir), false, t.dir);
    else if (t.type === 'eclats') {
      const [d] = yield* this.fate(p, ['direction'], 'Éclats : dans quelle direction partent-ils ?');
      let [r, x] = step(p.r, p.x, d), o = null;
      while (!o && this.terrain(r, x) != null) { o = this.at(r, x); if (o && this.rig(p) && o.owner === p.owner) o = null; if (!o) [r, x] = step(r, x, d); }
      this.say('dice', 'Éclats vers l’' + DIRS[d] + (o ? ' : ' + this.name(o) + ' est touché.' : ' : personne n’est touché.'), { piece: p.id, dice: [['direction', d]], ...(o ? { cell: [o.r, o.x] } : {}) });
      if (o) yield* this.damage(o);
    } else if (t.type === 'sonne') {
      const [n] = yield* this.fate(p, ['cascade'], this.Name(p) + ' est sonné : combien de cases en zigzag ?');
      this.say('dice', this.Name(p) + ' part en zigzag sur ' + n + (n > 1 ? ' cases.' : ' case.'), { piece: p.id, dice: [['cascade', n]] });
      for (let i = 0; i < n; i++) {
        const mark = p.stop, [d] = yield* this.fate(p, ['direction'], 'Zigzag, case ' + (i + 1) + ' sur ' + n + ' : vers où ?');
        this.say('dice', 'Zigzag vers l’' + DIRS[d] + '.', { piece: p.id, dice: [['direction', d]] });
        yield* this.goTo(p, ...step(p.r, p.x, d), false, d);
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
      yield* this.goTo(p, r, x, false, d);
    }
  }

  /* ---------- 18 à 20. défilement, éliminations, fin ---------- */
  scroll(p) {
    const S = this.S, old = S.plates[0], cut = old.base + 10;
    for (const q of S.pieces) if (q.alive && !q.waiting && !q.air && q !== p && q.x < cut) this.kill(q, 'est abandonné' + this.fem(q) + ' derrière le convoi');
    for (const q of S.pieces) if (q.alive && q.waiting && this.rig(q) && !this.lead(q).waiting) this.kill(q, 'est restée derrière la route');
    for (const pl of S.players) if (pl.drone && pl.drone.x < cut) pl.drone = null;
    for (const k in S.tokens) if (+k.split(',')[1] < cut) { S.danger.out.push({ type: S.tokens[k].type }); delete S.tokens[k]; }
    for (const all of [S.acid, S.rubble, S.seen || {}]) for (const k in all) if (+k.split(',')[1] < cut) delete all[k];
    S.deck.push(old.face.slice(0, -1) + (old.face.endsWith('A') ? 'B' : 'A'));
    S.plates.shift(); S.base += 10;
    this.lay(S.deck.shift());
    this.say('scroll', 'La route défile : ' + (S.seen ? (S.last ? 'dernier plateau, encore inconnu.' : 'un plateau inconnu se dessine au loin.') : PLATES[S.plates[2].face][0] + (S.last ? ' est le dernier plateau.' : ' apparaît.')));
  }
  finish(p) {
    if (this.ok(p)) { p.x = this.end(); p.waiting = false; this.win(this.S.players[p.owner], 'course'); }
    this.kill(p, 'quitte la route par l’avant');
  }
  kill(p, why) {
    this.halt(p);
    p.alive = false; p.fire = p.acid = p.air = false; p.card = null; p.shield = 0;
    this.S.damage.out.push(...p.dmg); p.dmg = [];
    this.say('kill', this.Name(p) + ' ' + why + '.', p.waiting ? {} : { cell: [p.r, p.x] });
    if (this.rig(p)) for (const q of this.parade(p)) if (this.rig(q) > this.rig(p)) this.kill(q, 'est perdue avec le reste');
  }
  endTurn(active) {
    const S = this.S;
    S.car = S.mate = null;
    for (const p of S.pieces) if (p.alive && !p.waiting && this.droneAt(p.r, p.x)) this.kill(p, 'est détruit' + this.fem(p) + ' par le drone');
    for (const pl of S.players) if (pl.alive && !this.fleet(pl.id).length) {
      pl.alive = false; pl.drone = null;
      this.say('out', pl.name + ' est éliminé.');
      if (S.n > 2 && !S.last) { S.last = true; this.say('scroll', 'Le plateau de tête devient le dernier : ligne d’arrivée en vue.'); }
    }
    const left = S.players.filter(p => p.alive);
    if (left.length <= 1) this.win(left[0] || active, 'survie');
  }
}

root.Convois = { forPlayer, MODS, TEAMS, CREW, ROOM, gap, ordersOf, CHIEFS, CARDS, GROUND, COST, BLAZE_NAME, BLAZE_SIGN, of, Game, DICE, PLATES, DIRS, ARC, ROWS, KIND, SIZE, step, DANGER_NAME, DAMAGE_NAME, ORDER_DICE };
})(typeof window === 'undefined' ? globalThis : window);
