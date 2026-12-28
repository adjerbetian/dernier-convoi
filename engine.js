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
const TEAMS = { convoi: { name: 'Convoi', about: '3 véhicules et un drone' }, meute: { name: 'La Meute', about: '5 motos', mod: 'meute' }, camion: { name: 'Le Mastodonte', about: 'Un camion en trois sections', mod: 'camion' } };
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
  camion: [1, 1, 2, 2, 3, 3],
  brasier: ['eteint', 'eteint', 'panique', 'fournaise', 'fournaise', 'souffle'],
};
const DANGER = { mine: 8, huile: 6, epave: 5, boue: 5, route: 4 };
const DAMAGE = { bosse: 3, embardee: 6, sonne: 3, explosion: 5, eclats: 3, incendie: 5, sequelle: 5 };
// module A, Routes infernales : jetons ajoutés, marqueurs disponibles
const DANGER_A = { nappe: 4, verre: 2, fosse: 2, tremplin: 3, citerne: 3, caisse: 2 };
// S.old : partie commencée avant la correction des terrains du 28/12/2026 (cfg.vieux) ; elle finit avec ses règles et sa pioche
const DANGER_OLD = { nappe: 4, toxique: 4, tremplin: 3, citerne: 3, caisse: 2 };
const FIRES = 16, ACIDS = 12;
const DANGER_NAME = { mine: 'Mine', huile: 'Huile', epave: 'Épave', boue: 'Boue', route: 'Route dégagée', nappe: 'Nappe en feu', toxique: 'Flaque toxique', verre: 'Sol vitrifié', fosse: 'Fosse', tremplin: 'Tremplin', citerne: 'Citerne', caisse: 'Caisse de pièces' };
const DAMAGE_NAME = { bosse: 'Bosse', embardee: 'Embardée', eclats: 'Éclats', sonne: 'Sonné', explosion: 'Explosion', incendie: 'Incendie', sequelle: 'Séquelle', muet: 'Dégât sans effet', panne: 'Avarie', simple: 'Dégât' };
/** Les cartes Séquelle : [nom, nombre de cartes, effet]. L'effet dure tant que le véhicule garde ce dégât. */
const SCARS = {
  coussin: ['Coussin piégé', 2, 'S’il entre sur un danger caché, le véhicule est éliminé. Le danger reste caché.'],
  batterie: ['Batterie morte', 2, 'Le véhicule est éliminé quand un autre sort par l’avant de la route.'],
  folle: ['Direction folle', 2, 'Le véhicule glisse d’une case au hasard avant chaque déplacement.'],
  chassis: ['Châssis faible', 2, 'Si un adversaire le percute, c’est toujours lui qui est poussé.'],
  force: ['Démarrage forcé', 1, 'À chaque manche, il doit jouer avant tes autres véhicules, s’il le peut.'],
  turbo: ['Turbo instable', 2, 'Le dé qu’il reçoit vaut 6, mais toute collision l’élimine.'],
  vide: ['Caisse vide', 2, 'Il n’est réparable qu’à côté d’un autre de tes véhicules.'],
  boite: ['Boîte bloquée', 2, 'Le dé qu’il reçoit vaut 3, sans aucun bonus de mouvement.'],
  vitre: ['Vitre fendue', 2, 'Il est éliminé au lieu de passer hors service.'],
  gomme: ['Gomme usée', 2, 'Une case de plus chaque fois que le dé de direction le déplace.'],
  radar: ['Radar trafiqué', 2, 'Un adversaire qui le vise peut relancer son tir une fois.'],
};
/** Effet de chaque face du dé de brasier, en très court. */
const BLAZE_SIGN = { eteint: 'éteint', panique: '+1', fournaise: '+2', souffle: 'explosé' };
const BLAZE_NAME = { eteint: 'Éteint', panique: 'Panique', fournaise: 'Fournaise', souffle: 'Explosion' };
/** Extensions qu'on peut choisir à la création : cfg.mods en est la liste. */
const MODS = {
  routes: { name: 'Routes infernales', about: 'Feu, boue toxique, sol vitrifié, plaines de sel, tremplins et 12 nouveaux tronçons de route.' },
  brutale: { name: 'Variante brutale', about: 'Après le départ, uniquement les nouveaux tronçons.', of: 'routes' },
  chefs: { name: 'Chefs', about: 'Chaque joueur choisit un chef sur deux : un pouvoir, ses propres ordres et des jetons Ordre.' },
  cartes: { name: 'Améliorations', about: 'Chaque véhicule reçoit une carte, choisie au départ parmi celles qui circulent.' },
  meute: { name: 'La Meute', about: 'Un joueur remplace son convoi par cinq motos. Une place de plus à table.' },
  brume: { name: 'Explorateurs', about: 'La carte se découvre à 2 cases des véhicules. La route se sépare, et certaines branches sont barrées de dangers.' },
  camion: { name: 'Le Mastodonte', about: 'Un joueur remplace son convoi par un camion articulé, qui pousse tout ce qu’il rencontre. Une place de plus à table.' },
};
const MAX_WRECKS = 5;
const ORDER_DICE = { frappe: [1, 2, 3, 4, 5, 6], turbo: [1, 2, 3], derapage: [3, 4, 5], reparation: [6] };
/** Ordres de la Meute. */
const PACK_DICE = { frappe: [1, 2, 3, 4, 5, 6], turbo: [1, 2], reparation: [6] };
/** Emplacements de dégât d'une pièce : deux, sauf si p.room dit autre chose (une moto n'en a qu'un, une section du camion n'est jamais pleine). */
const ROOM = p => p.room || 2;
/** Ordres du Mastodonte, section par section. Une avarie neutralise un des deux ordres libres ; Réparation demande un 3. */
const RIG = {
  T: { eperon: 'Bélier', soin: 'Réparation', salve: 'Salve' },
  U: { frappe: 'Frappe', soin: 'Réparation', adherence: 'Adhérence' },
  C: { visee: 'Visée', soin: 'Réparation', semis: 'Semis' },
};
const RIG_ABOUT = {
  eperon: 'Le premier danger rencontré est retiré, ou le premier véhicule est avancé d’une case en diagonale par son propriétaire.',
  salve: 'Après le déplacement, vise la deuxième case droit devant : un tir contre chaque véhicule sur cette case ou à côté.',
  frappe: 'Pose le drone sur une case libre, puis tire.',
  adherence: 'Le bonus du dé de route devient utilisable ce tour-ci.',
  visee: 'Le tir de ce tour peut être relancé une fois.',
  semis: 'Après le déplacement, pose un danger caché derrière le camion.',
  soin: 'Répare un ordre de cette section.',
};
const FREE = size => Object.keys(RIG[size]).filter(o => o !== 'soin');
/** Nombre de marqueurs Décombres. */
const RUBBLE = 8;
/** Les chefs : un pouvoir (perk), leurs jetons Ordre pour toute la partie (gems), les valeurs de leurs ordres (dice) et leurs ordres propres (specials : nom interne, titre, effet).
    Une liste de valeurs vide : l'ordre ne se donne qu'avec un jeton. needs : extension sans laquelle ce chef n'est pas distribué. */
const ANY = [1, 2, 3, 4, 5, 6];
const CHIEFS = {
  nina: { name: 'Nina Ricochet', role: 'la tireuse embusquée', gems: 1, perk: 'Le tir d’un de tes véhicules touche sans lancer de dé si la cible est aussi à côté d’un autre de tes véhicules en marche.', specials: [],
    dice: { frappe: ANY, turbo: [1, 2, 3], derapage: [3, 4], reparation: [5] } },
  carapace: { name: 'Anselme Carapace', role: 'le blindeur', gems: 3, perk: 'Tes cartes dégât n’ont aucun effet. Elles comptent quand même comme des dégâts.', specials: [],
    dice: { frappe: [5, 6], turbo: [2, 3], derapage: [3, 4], reparation: [1] } },
  marteau: { name: 'Solveig Marteau', role: 'la mécanicienne', gems: 2, needs: 'cartes', perk: 'Tu pioches une amélioration de plus, et ton gros véhicule en porte deux.', specials: [['bricolage', 'Bricolage', 'Remplace une de tes améliorations par une nouvelle, piochée, sur le même véhicule.']],
    dice: { frappe: ANY, turbo: [1, 2], reparation: [1, 2, 3], bricolage: [5, 6] } },
  plomb: { name: 'Bastien Plomb', role: 'l’artilleur', gems: 3, perk: 'Tes tirs portent à deux cases vers l’avant.', specials: [],
    dice: { frappe: ANY, turbo: [1, 2], derapage: [2, 3, 4], reparation: [6] } },
  siphon: { name: 'Corbin Sangsue', role: 'le siphonneur', gems: 1, perk: 'Quand tu touches un autre véhicule, un des tiens perd un dégât.', specials: [['transfert', 'Transfert', 'Passe un dégât d’un de tes véhicules à un autre, sans son effet.']],
    dice: { frappe: ANY, turbo: [1, 2], derapage: [2, 3, 4], transfert: [6] } },
  cendre: { name: 'Tibor Cendre', role: 'l’incendiaire', gems: 2, perk: 'Tu ignores la face Explosion du dé de brasier.', specials: [['petard', 'Étincelle', 'Un de tes véhicules prend feu.'], ['flammes', 'Lance-flammes', 'Si ton tir touche ce tour-ci, la cible prend feu.']],
    dice: { frappe: ANY, reparation: [6], petard: ANY, flammes: [5, 6] } },
  rempart: { name: 'Oskar Rempart', role: 'l’éperonneur', gems: 0, perk: 'Si une collision doit pousser un de tes véhicules, tu peux relancer une fois la direction.', specials: [['belier', 'Éperon', 'À la première collision de ce véhicule, c’est toujours l’autre qui est poussé.']],
    dice: { frappe: ANY, turbo: [1, 2], reparation: [6], belier: [6] } },
  rafale: { name: 'Gaspard Rafale', role: 'le tireur têtu', gems: 2, perk: 'Tu peux relancer une fois chacun de tes tirs ratés.', specials: [],
    dice: { frappe: ANY, turbo: [1], derapage: [2, 3, 4, 5], reparation: [6] } },
  eclair: { name: 'Nour Kilomètre', role: 'la fulgurante', gems: 2, perk: 'Un 6 affecté à un véhicule compte comme un 7.', specials: [['emballement', 'Emballement', 'Tous tes dés encore inutilisés prennent la valeur du dé dépensé.']],
    dice: { frappe: ANY, turbo: [1, 2, 3, 4], reparation: [], emballement: [4, 5] } },
  voyante: { name: 'Maëlle Présage', role: 'la voyante', gems: 2, perk: 'Au début de chaque manche, tu regardes en secret un danger de la route.', specials: [['mille', 'Dans le mille', 'Ton prochain tir de ce tour touche à coup sûr.']],
    dice: { frappe: ANY, turbo: [1, 2, 3], reparation: [6], mille: [6] } },
  ferraille: { name: 'Marcel Ferraille', role: 'le récupérateur', gems: 0, perk: 'Quand un de tes véhicules entre sur un danger caché, tu gagnes un jeton Ordre.', specials: [],
    dice: { frappe: ANY, turbo: [2, 3], derapage: [5], reparation: [] } },
};
/** Les 27 améliorations, une carte de chaque : [nom, effet, nombre d'emplois par partie]. Sans nombre, la carte sert autant qu'on veut. */
const CARDS = {
  1: ['Béquet', 'Pour ce véhicule, le dé de route vaut toujours 2.'],
  2: ['Semelles d’acier', 'Avec un dé de 3 ou moins, les dangers cachés traversés restent cachés. Seul celui de la case d’arrivée est retourné.'],
  3: ['Compresseur', 'Un point de plus à chaque déplacement avec un dé.'],
  4: ['Frein moteur', 'Tu peux t’arrêter avant d’avoir dépensé tous tes points.'],
  5: ['Glisse contrôlée', 'Deux points de plus quand le véhicule utilise l’ordre Dérapage.'],
  6: ['Pneus cloutés', 'La boue compte comme de la route.'],
  7: ['Suspension haute', 'S’il démarre sur la route, le véhicule garde le bonus du dé de route même s’il la quitte.'],
  8: ['Canon long', 'Le véhicule tire à deux cases vers l’avant.'],
  9: ['Tourelle', 'Le véhicule tire sur ses six cases voisines.'],
  10: ['Harpon', 'Après un tir réussi et son dégât, tu peux échanger la place du véhicule avec celle de la cible.'],
  11: ['Viseur', 'Relance une fois chaque tir raté de ce véhicule.'],
  12: ['Mortier', 'Le véhicule tire à trois cases, droit devant lui.'],
  13: ['Bidon percé', 'Après le déplacement, tu peux poser une flaque d’huile visible sur une case libre voisine.', 3],
  14: ['Semeur de mines', 'Après le déplacement, tu peux poser une mine visible sur une case libre voisine.', 3],
  15: ['Arceau', 'Si une collision l’envoie sur un autre véhicule, il peut aller sur une case libre voisine à la place.'],
  16: ['Lame de déblai', 'Le véhicule peut écarter un véhicule hors service vers une case libre voisine, et continuer sa route.'],
  17: ['Pare-chocs clouté', 'En collision, l’autre véhicule est poussé d’une case de plus dans la même direction.'],
  18: ['Lest', 'En collision, l’adversaire ne peut relancer aucun dé.'],
  19: ['Stabilisateurs', 'Quand le dé de direction déplace le véhicule, tu peux le relancer une fois.'],
  20: ['Plaques soudées', 'La face « toutes les tailles » du dé de tir rate ce véhicule.'],
  21: ['Bâche couleur sable', 'On ne peut pas viser ce véhicule s’il y a une autre cible.'],
  22: ['Longerons doublés', 'Le véhicule encaisse un dégât de plus avant d’être hors service.'],
  23: ['Fumigènes', 'On ne peut pas viser ce véhicule depuis la case juste derrière lui.'],
  24: ['Autodestruction', 'Quand il passe hors service, tu peux le faire exploser : véhicules, motos et drones voisins sont éliminés avec lui.'],
  25: ['Boîte noire', 'Les dégâts n’ont aucun effet sur ce véhicule. Ils comptent quand même.'],
  26: ['Radar', 'S’il finit un tour sous un drone, le véhicule peut aller sur une case libre voisine.'],
  27: ['Carrosserie molle', 'Pour chaque dégât, tu retournes deux cartes et tu en gardes une.'],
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
  // v sol vitrifié, s plaine de sel
  '15A': ['Lac de verre', '.vv..!.vv.', '==vv==?===', '=?==vv==?=', '====vv=?==', '==?==vv===', '.vv.!..vv.'],
  '15B': ['Grande saline', '.ss.!..ss.', '==?ss=====', '=##==?=ss=', '=ss=?==##=', '=====ss?==', '..ss.!.ss.'],
  '16A': ['Miroir brisé', '..v.!.vs..', '=v==?==v==', '==?=vs==?=', '=xs==?=v==', '==v?====v=', '.sx..!.v..'],
  '16B': ['Désert blanc', '##.ss.!.##', '==s=?=v===', '=?==*==s=?', '==v=*=?===', '=s=?==ss==', '##..!sv.##'],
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
};
/** Ordres d'un joueur et valeurs de dé de chacun. */
const ordersOf = pl => (pl.kind === 'meute' ? PACK_DICE : pl.kind === 'camion' ? {} : pl.chief ? CHIEFS[pl.chief].dice : ORDER_DICE);
const TITLE = { frappe: 'Frappe', turbo: 'Turbo', derapage: 'Dérapage', reparation: 'Réparation' };
/** Valeurs de dé d'un ordre, en toutes lettres. */
const faces = l => (!l.length ? 'jeton seulement' : l.length === 6 ? 'tout dé' : l.length === 1 ? String(l[0]) : l[0] + ' à ' + l[l.length - 1]);
/** Un chef en quelques lignes, pour le choisir. */
const resume = c => ['Pouvoir : ' + c.perk, ...c.specials.map(([k, title, about]) => title + ' (' + faces(c.dice[k]) + ') : ' + about),
  Object.keys(TITLE).map(k => TITLE[k] + ' : ' + (c.dice[k] ? faces(c.dice[k]) : 'non')).join(' · ') + '.', 'Jetons Ordre pour toute la partie : ' + c.gems + '.'];
/** Points que coûte l'entrée dans un terrain. */
const COST = { '~': 2 };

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
const GROUND = { boue: '~', route: '=', nappe: '*', toxique: 'x', tremplin: '>', verre: 'v', fosse: '#' };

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
      if (!o || !(a.gem === true ? o.gem : o.dice.includes(a.die))) return 'Ordre impossible';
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
      ...(S.old && { old: true }), ...(S.seen && { seen: S.seen }), rubble: S.rubble, last: S.last, round: S.round, turn: S.turn, active: S.active, first: S.first, road: S.road, mv: S.mv, car: S.car, mate: S.mate,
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
  /** Nombre de dés de mouvement d'un joueur. */
  handSize(pl) { return pl.kind === 'meute' ? 6 : 4; }
  roll(die) { return DICE[die][this.rnd(6)]; }
  /** Attend que ce joueur lance ces dés, puis renvoie les résultats. ask : pourquoi il les lance. */
  *toss(player, dice, ask, extra) {
    yield { type: 'roll', player, dice, ask, ...extra };
    return dice.map(d => this.roll(d));
  }
  /** Attend que le joueur concerné retourne une carte : what vaut danger, degat ou sequelle. */
  *turnOver(p, what, ask, cell) {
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
    if (t && t.up && GROUND[t.type]) return GROUND[t.type];
    if (c === '?') return '=';
    if (c === '!') return '.';
    if (c >= '2' && c <= '4') return r === 0 || r === 5 ? '.' : '=';
    return c;
  }
  at(r, x, not) {
    return this.S.pieces.find(p => p.alive && !p.waiting && !p.air && p.r === r && p.x === x && p !== not);
  }
  /** Tout ce qui se trouve sur une case. */
  on(r, x, not) { return this.S.pieces.filter(p => p.alive && !p.waiting && !p.air && p.r === r && p.x === x && p !== not); }
  droneAt(r, x) { return this.S.players.find(p => p.drone && p.drone.r === r && p.drone.x === x); }
  isFree(r, x) {
    const t = this.terrain(r, x);
    return t != null && t !== '#' && this.known(r, x) && !this.S.tokens[r + ',' + x] && !this.at(r, x) && !this.droneAt(r, x);
  }
  has(mod) { return !!this.cfg.mods && this.cfg.mods.includes(mod); }
  /** Ordres libres encore intacts d'une section du camion. */
  intact(p) { return FREE(p.size).filter(o => !p.dmg.some(t => t.order === o)); }
  /** Un tir peut-il lui faire quelque chose ? */
  worth(p) { return p.size === 'E' || (this.rig(p) ? this.intact(p).length > 0 : p.dmg.length < this.room(p)); }
  /** Remet un jeton dégât dans la pioche, et sa carte Séquelle avec les autres ; le camion et les motos n'en piochent pas. */
  bin(...all) {
    for (const t of all) {
      if (t.type === 'panne' || t.type === 'simple') continue;
      if (t.card) this.S.scars.out.push({ type: t.card });
      const { card, ...is } = t.was || t; this.S.damage.out.push(is);
    }
  }
  /** Ce véhicule porte-t-il cette séquelle ? */
  sore(p, k) { return p.dmg.some(t => t.type === 'sequelle' && t.card === k) && !this.card(p, 25); }
  /** Peut-on le réparer ? Avec la séquelle Caisse vide, seulement à côté d'un autre véhicule du même joueur. */
  fixable(p) { return !this.sore(p, 'vide') || (!p.waiting && DIRS.some((_, d) => this.on(...step(p.r, p.x, d)).some(q => q.owner === p.owner))); }
  /** Améliorations d'un véhicule : une, ou deux pour le gros de Solveig Marteau. */
  cards(p) { return [p.card, p.card2].filter(Boolean); }
  ok(p) { return p.alive && p.size !== 'E' && p.dmg.length < this.room(p); }
  /** Emplacements de dégât : le dernier met hors service. */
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
    const S = this.S, cells = (v && this.card(v, 9) ? [0, 1, 2, 3, 4, 5] : v && 'UC'.includes(v.size) ? [2, 3, 4] : ARC).map(d => step(r, x, d));
    if (pl.chief === 'plomb' || (v && this.card(v, 8))) for (const c of ARC.map(d => step(r, x, d))) for (const d of ARC) cells.push(step(...c, d));
    if (v && this.card(v, 12)) cells.push([r, x + 2], [r, x + 3]);
    const all = [...new Set(cells.map(String))].flatMap(c => this.on(...c.split(',').map(Number))).filter(p => p !== v && this.worth(p) && !(this.card(p, 23) && step(p.r, p.x, 3).join() === r + ',' + x));
    return all.filter(p => !this.card(p, 21) || p.owner === pl.id || !all.some(q => q !== p && q.owner !== pl.id && !this.card(q, 21))).map(p => p.id);
  }
  /** Ce véhicule a-t-il cette amélioration, prête à servir ? */
  card(p, n) { return this.cards(p).some(c => c.id === n && !c.used) && this.ok(p); }
  /** Se sert d'une amélioration à emplois comptés. */
  spend(p, n) {
    const c = this.cards(p).find(c => c.id === n);
    c.used = !--c.left;
    this.say('order', CARDS[n][0] + ' : carte utilisée par ' + this.name(p) + (c.left ? ', encore ' + c.left + ' fois.' : ', pour la dernière fois.'), { piece: p.id });
  }
  /** Donne une amélioration à un véhicule, à la place d'une autre (was) s'il y en a une. */
  equip(p, id, was) {
    const c = { id, used: false, ...(CARDS[id][2] && { left: CARDS[id][2] }) };
    p[was ? (p.card.id === was ? 'card' : 'card2') : p.card ? 'card2' : 'card'] = c;
    if (this.cards(p).some(c => c.id === 22)) p.room = 3; else delete p.room;
  }
  /** Le chef du propriétaire de cette pièce, s'il est encore en course. */
  boss(p) { const o = this.S.players[p.owner]; return o && o.alive ? o.chief : null; }
  cost(p, t) { return t === '~' && this.card(p, 6) ? 1 : t === 'x' && this.S.old ? 2 : COST[t] || 1; }
  smooth(p, t) { return t === '=' || (t === '~' && this.card(p, 6)); }
  weight(p) { return SIZE[p.size]; }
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
    const old = !!this.cfg.vieux, S = this.S = {
      ...(old && { old }), n, players: this.cfg.names.map((name, id) => ({ id, name, alive: true, dice: [], order: null, drone: null, chief: null, kind: (this.cfg.kinds || [])[id] || 'convoi', gems: 0, due: 0, marks: [] })),
      pieces: [], tokens: {}, rubble: {}, plates: [], base: 0, laid: 0, last: false,
      danger: { pile: make(this.has('routes') ? { ...DANGER, ...(old ? DANGER_OLD : DANGER_A) } : DANGER), out: [] }, damage: { pile: make(DAMAGE), out: [] },
      scars: { pile: make(Object.fromEntries(Object.entries(SCARS).map(([k, [, n]]) => [k, n]))), out: [] },
      deck: [], round: 0, turn: 0, active: 0, first: 0, road: 0, mv: null, car: null, mate: null,
    };
    for (const pl of S.players) for (const [i, size] of [...CREW[pl.kind]].entries())
      S.pieces.push({ id: S.pieces.length, owner: pl.id, size, ...(size === 'B' ? { num: i + 1 } : {}), r: 0, x: -1, waiting: true, alive: true, dmg: [], die: 0, played: false, wheels: 0, stop: 0, card: null, ...('BTUC'.includes(size) && { room: size === 'B' ? 1 : 3 }) });
    if (this.has('brume')) S.seen = {};
    const roads = this.has('brume') ? this.trails() : !this.has('routes') ? [2, 3, 4, 5] : this.shuffle(this.wild()).slice(0, 4);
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
  /** Plateaux qu'on peut tirer avec les Routes infernales. */
  wild() { return [...(this.has('brutale') ? [] : [2, 3, 4, 5]), 6, 7, 8, 9, ...(this.S.old ? [] : [15, 16])]; }
  /** Extension Explorateurs : quatre plateaux à embranchements ; avec les Routes infernales, deux de chaque. */
  trails() {
    const forks = this.shuffle([10, 11, 12, 13, 14]);
    if (!this.has('routes')) return forks.slice(0, 4);
    const others = this.shuffle(this.wild());
    return this.shuffle([...forks.slice(0, 2), ...others.slice(0, 2)]);
  }
  /** Chacun garde un chef sur deux, en secret, puis tous les révèlent. */
  *chiefs() {
    const S = this.S, pile = this.shuffle(Object.keys(CHIEFS).filter(k => !CHIEFS[k].needs || this.has(CHIEFS[k].needs))), kept = {}, crews = S.players.filter(p => p.kind === 'convoi');
    const hands = new Map(crews.map(pl => [pl, pile.splice(0, 2)])), self = this;
    yield* this.together(crews, function* (pl) {
      const two = hands.get(pl).map(token => ({ token, text: CHIEFS[token].name + ', ' + CHIEFS[token].role, about: resume(CHIEFS[token]) }));
      kept[pl.id] = (yield* self.choose(pl.id, null, pl.name + ', choisis ton chef.', two)).token;
    });
    for (const pl of crews) { pl.chief = kept[pl.id]; this.say('order', 'Le chef ' + of(pl.name) + ' est ' + CHIEFS[pl.chief].name + ', ' + CHIEFS[pl.chief].role + '.'); }
  }
  /** Quatre cartes chacun : on en garde une, on passe le reste à gauche, trois fois. Puis une carte par véhicule. */
  *draft() {
    const S = this.S, pile = this.shuffle(Object.keys(CARDS).map(Number)), crews = S.players.filter(p => p.kind === 'convoi'), kept = crews.map(() => []), given = [];
    const see = token => ({ token, text: CARDS[token][0], about: [CARDS[token][1] + (CARDS[token][2] ? ' ' + CARDS[token][2] + ' fois par partie.' : '')] });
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
    S.cards = { pile, out: hands.flat() };
    for (const [i, pl] of crews.entries()) if (pl.chief === 'marteau') kept[i].push(this.draw(S.cards));
    yield* this.together(crews, function* (pl) {
      const mine = S.pieces.filter(p => p.owner === pl.id), left = kept[crews.indexOf(pl)];
      for (const p of mine) {
        const token = left.length > 1 ? (yield* self.choose(pl.id, p.id, 'Quelle amélioration pour ton ' + KIND[p.size] + ' ?', left.map(see))).token : left[0];
        given.push([p, token]); left.splice(left.indexOf(token), 1);
      }
      if (left.length) given.push([mine.find(p => p.size === 'P'), left[0]]);
    });
    for (const [p, id] of given) this.equip(p, id);
    for (const pl of crews) this.say('order', 'Améliorations ' + of(pl.name) + ' : ' + S.pieces.filter(p => p.owner === pl.id).map(p => KIND[p.size] + ' ' + this.cards(p).map(c => CARDS[c.id][0]).join(' et ')).join(', ') + '.');
  }
  /** Lance tous les dés de mouvement d'un joueur. ask : la consigne, où %d devient le nombre de dés. total : pour désigner le premier joueur. */
  *hand(p, ask, total) {
    this.S.active = p.id;
    const n = this.handSize(p), v = yield* this.toss(p.id, Array(n).fill(p.kind === 'camion' ? 'camion' : 'mouvement'), ask.replace('%d', n === 6 ? 'six' : 'quatre'));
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
  /** Jetons Ordre d'un joueur au début d'une manche : ils valent pour toute la partie.
      cfg.recharge : nombre de coups joués quand ils revenaient encore à chaque manche. Ensuite, il reste ce qui n'a pas été dépensé depuis le départ (due). */
  purse(p) {
    const all = p.chief ? CHIEFS[p.chief].gems : 0;
    if (this.S.round === 1) p.due = all;
    p.gems = this.S.round > 1 && this.answers.length <= (this.cfg.recharge || 0) ? all : (p.due = Math.max(0, p.due));
  }
  *play() {
    yield* this.setup();
    const S = this.S;
    try {
      for (;;) {
        S.round++;
        for (const p of S.players) { p.order = null; this.purse(p); p.marks = []; p.steer = 0; }
        for (const p of S.pieces) { p.die = 0; p.played = false; p.wheels = 0; p.blaze = null; }
        S.active = S.first; S.turn = 1; S.road = 0;
        if (S.round > 1) for (const p of S.players) p.dice = [];
        this.say('round', 'Manche ' + S.round + '. ' + S.players[S.first].name + (S.round > 1 ? ' commence.' : ' a le plus petit total et commence.'));
        if (S.round > 1) for (let i = 0; i < S.n; i++) { const p = S.players[(S.first + i) % S.n]; if (p.alive) yield* this.hand(p, 'Nouvelle manche : lance tes %d dés.'); }
        for (const p of S.players) if (p.alive && p.chief === 'voyante') yield* this.peek(p);
        S.active = S.first;
        [S.road] = yield* this.toss(S.first, ['route'], 'Tu es premier joueur : lance le dé de route.');
        this.say('dice', 'Le dé de route indique ' + S.road + '.', { roller: S.first, dice: [['route', S.road]] });
        for (S.turn = 1; S.turn <= 3; S.turn++)
          for (let i = 0; i < S.n; i++) {
            const pl = S.players[(S.first + i) % S.n];
            if (!pl.alive) continue;
            S.active = pl.id;
            yield* this.takeTurn(pl);
            yield* this.endTurn(pl);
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


  /** Maëlle Présage regarde un danger caché au début de la manche ; elle seule voit la carte. */
  *peek(pl) {
    const S = this.S, all = Object.keys(S.tokens).filter(k => !S.tokens[k].up).map(k => k.split(',').map(Number)).filter(c => this.known(...c)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    if (!all.length) return;
    S.active = pl.id;
    const { token: [r, x] } = yield* this.choose(pl.id, null, CHIEFS.voyante.name + ' : touche le danger que tu veux regarder en secret.', all.map(([r, x]) => ({ token: [r, x], text: this.where(r, x), cell: [r, x] })));
    const { type } = S.tokens[r + ',' + x];
    this.info++;
    yield* this.choose(pl.id, null, 'En ' + this.where(r, x) + ' : ' + DANGER_NAME[type] + '. Toi seul le sais.', [{ token: true, text: 'C’est noté' }], { secret: true, card: { kind: 'danger', type } });
    this.say('order', pl.name + ' a regardé en secret le danger en ' + this.where(r, x) + '.', { cell: [r, x] });
  }

  /* ---------- 9. tour ---------- */
  *takeTurn(pl) {
    if (pl.kind === 'camion') return yield* this.rigTurn(pl);
    if (pl.kind === 'meute') return yield* this.packTurn(pl);
    const S = this.S, mine = this.fleet(pl.id), fresh = mine.filter(p => !p.played), wheel = !fresh.length, forced = mine.some(p => p.played) ? [] : mine.filter(p => this.sore(p, 'force'));
    const dice = () => pl.dice.map((d, i) => d.used ? -1 : i).filter(i => i >= 0);
    const a = yield { type: 'assign', player: pl.id, wheel, dice: dice(), pieces: (wheel ? mine.filter(p => p.wheels < 2) : forced.length ? forced : fresh).map(p => p.id), ...(forced.length && { forced: true }) };
    const v = S.pieces[a.piece], die = pl.dice[a.die];
    S.car = v.id;   // véhicule dont c'est le tour
    const moves = v.moves || 0;
    if (wheel) {
      die.used = 'roue libre'; v.wheels++;
      this.say('assign', pl.name + ' joue ' + this.name(v) + ' en roue libre.', { piece: v.id });
      yield* this.freewheel(v);
    } else {
      die.used = v.size; v.played = true; v.die = die.v;
      this.say('assign', pl.name + ' affecte un ' + die.v + ' à son ' + KIND[v.size] + '.', { piece: v.id });
      const boost = yield* this.order(pl, v, dice());
      if (this.ok(v)) yield* this.advanceBy(v, die.v === 6 && pl.chief === 'eclair' ? 7 : die.v, boost);
    }
    S.mv = null;
    if ((v.moves || 0) > moves) yield* this.sow(pl, v);
    if (this.ok(v) && !v.waiting && S.round > 1) yield* this.shoot(pl, v.r, v.x, v);
    v.ram = false;
  }
  /** Bidon percé et Semeur de mines : un danger visible sur une case libre voisine. Ces jetons ne viennent pas de la pioche (extra). */
  *sow(pl, v) {
    for (const [n, type, ask] of [[13, 'huile', 'Bidon percé : poser une flaque d’huile ?'], [14, 'mine', 'Semeur de mines : poser une mine ?']]) {
      const all = v.waiting || !this.card(v, n) ? [] : this.around(v.r, v.x);
      if (!all.length) continue;
      const { token } = yield* this.choose(pl.id, v.id, ask + ' Touche une case voisine.', [{ token: null, text: 'Garder pour plus tard' }, ...this.spots(all)]);
      if (!token) continue;
      this.S.tokens[token.join()] = { type, up: true, extra: true };
      this.spend(v, n);
    }
  }
  /** Des cases, en options d'un choix. */
  spots(all) { return all.map(([r, x]) => ({ token: [r, x], text: this.where(r, x), cell: [r, x] })); }
  /** Roue libre : une seule case, quel que soit le terrain. */
  *freewheel(v) {
    if (!(yield* this.wander(v))) return;
    this.S.mv = { id: v.id, pts: 1, road: false, skid: false, halt: false, wheel: true };
    if (yield* this.blaze(v)) yield* this.oneStep(v);
    yield* this.settle(v);
  }
  /** Direction folle : une glissade au hasard avant de rouler. Renvoie faux si le véhicule ne peut plus rouler. */
  *wander(v) {
    if (!this.sore(v, 'folle') || v.waiting) return true;
    const [d] = yield* this.fate(v, ['direction'], 'Direction folle : ' + this.name(v) + ' glisse avant de rouler. Vers où ?');
    this.say('dice', 'Direction folle : ' + this.name(v) + ' glisse vers l’' + DIRS[d] + '.', { piece: v.id, dice: [['direction', d]] });
    yield* this.slide(v, yield* this.sturdy(v, d));
    return this.ok(v);
  }
  /** Fait rouler un véhicule qui a reçu un dé : cartes, feu, corrosion, puis déplacement. */
  *advanceBy(v, n, boost) {
    if (!(yield* this.wander(v))) return;
    const heat = yield* this.blaze(v), stuck = this.sore(v, 'boite'), wild = !stuck && this.sore(v, 'turbo');
    if (!heat) return;
    if (stuck || wild) { n = stuck ? 3 : 6; this.say('order', SCARS[stuck ? 'boite' : 'turbo'][0] + ' : le dé ' + of(this.name(v)).replace('de le ', 'du ') + ' vaut ' + n + '.', { piece: v.id }); }
    let pts = n;
    if (!stuck) {
      pts += boost.pts + heat.pts;
      if (this.card(v, 3)) { pts++; this.say('order', 'Compresseur : un point de plus.', { piece: v.id }); }
      if (boost.skid && this.card(v, 5)) { pts += 2; this.say('order', 'Glisse contrôlée : deux points de plus.', { piece: v.id }); }
    }
    if (v.acid && pts > 1) { pts--; this.say('order', 'Corrosion : un point de moins.', { piece: v.id }); }
    yield* this.drive(v, pts, { skid: boost.skid, treads: n <= 3 && this.card(v, 2), bonus: stuck ? 0 : this.card(v, 1) ? 2 : this.S.road });
    yield* this.settle(v);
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
      boost = yield* this.order(pl, v, dice());
      if (boost.given) break;
    }
    if (runs.length > 1 && runs[0].v !== runs[1].v) {
      const { token } = yield* this.choose(pl.id, S.car, 'Quelle moto roule et tire en premier ?', runs.map(({ v, wheel, n }) => ({ ...this.bike(v), text: 'Moto ' + v.num + (wheel ? ', en roue libre' : ', avec le ' + n) })));
      if (token !== runs[0].v.id) runs.reverse();
    }
    for (const { v, n, wheel } of runs) {
      if (!this.ok(v)) continue;
      S.car = v.id; if (S.mate === v.id) S.mate = null;
      if (wheel) yield* this.freewheel(v); else yield* this.advanceBy(v, n, boost || { pts: 0 });
      S.mv = null;
      if (S.round > 1) yield* this.shoot(pl, 0, 0, null, [v]);
    }
  }
  bike(p) { return { token: p.id, text: 'Moto ' + p.num, ...(p.waiting ? {} : { cell: [p.r, p.x] }) }; }
  /** Fin de déplacement : on ne s'arrête jamais sur un danger sans le retourner. */
  *settle(p) {
    const mv = this.S.mv, tk = mv && p.alive && !p.waiting && this.S.tokens[p.r + ',' + p.x];
    if (tk && !tk.up) yield* this.goTo(p, p.r, p.x, false, mv.dir, true);
  }

  /* ---------- le Mastodonte ---------- */
  /** Au premier tour de la manche, un dé pour la direction. Puis, à chaque tour, un dé sur une section : il fait rouler le camion et active un ordre de cette section. */
  *rigTurn(pl) {
    const S = this.S, v = S.pieces.find(p => p.alive && p.owner === pl.id && p.size === 'T'), dice = () => pl.dice.map((d, i) => d.used ? -1 : i).filter(i => i >= 0);
    if (!pl.dice.some(d => d.used)) {
      const a = yield { type: 'assign', player: pl.id, wheel: false, dice: dice(), pieces: [v.id], steer: true }, die = pl.dice[a.die];
      die.used = 'Direction'; pl.steer = die.v;
      this.say('assign', 'Direction : le camion ' + of(pl.name) + ' pourra se décaler ' + die.v + ' fois cette manche.', { piece: v.id });
    }
    const a = yield { type: 'assign', player: pl.id, wheel: false, dice: dice(), pieces: this.parade(v).filter(p => !p.played).map(p => p.id) };
    const box = S.pieces[a.piece], die = pl.dice[a.die], last = () => this.parade(v).filter(p => !p.waiting).at(-1);
    S.car = v.id; die.used = KIND[box.size]; box.played = true; box.die = die.v;
    const { token: o } = yield* this.choose(pl.id, box.id, 'Quel ordre ' + (box.size === 'T' ? 'du ' : 'de la ') + KIND[box.size] + ' ?', Object.keys(RIG[box.size]).filter(k => k !== 'soin' || die.v === 3).map(k => ({
      token: k, text: RIG[box.size][k], about: [box.dmg.some(t => t.order === k) ? 'En panne : le camion avance, sans l’effet.' : S.round === 1 && /salve|frappe|visee/.test(k) ? 'Sans effet : pas de tir à la première manche.' : RIG_ABOUT[k]] })));
    const on = k => o === k && !box.dmg.some(t => t.order === k), war = S.round > 1;
    this.say('assign', pl.name + ' met un ' + die.v + ' sur ' + RIG[box.size][o] + (on(o) ? '.' : ', en panne : le camion avance seulement.'), { piece: box.id });
    if (on('soin')) {
      const all = this.repairs(pl).filter(({ token: [id, what] }) => id === box.id || typeof what === 'string');
      if (all.length) { const { token: [id, what] } = all.length > 1 ? yield* this.choose(pl.id, box.id, 'Réparation : que retires-tu ?', all) : all[0]; this.mend(S.pieces[id], what, 'Réparation'); }
    }
    if (on('frappe') && war) {
      const all = [];
      for (let x = S.base; x < this.end(); x++) for (let r = 0; r < 6; r++) if (this.isFree(r, x)) all.push({ token: [r, x], text: this.where(r, x), cell: [r, x] });
      const { token: [r, x] } = yield* this.choose(pl.id, null, 'Touche la case où poser ton drone.', all);
      pl.drone = { r, x };
      this.say('order', 'Frappe : le drone ' + of(pl.name) + ' se pose en ' + this.where(r, x) + '.', { cell: [r, x] });
      yield* this.shoot(pl, r, x);
    }
    const heat = v.alive && (yield* this.blaze(v));
    if (heat && v.alive) {
      let n = die.v + heat.pts;
      if (v.acid && n > 1) { n--; this.say('order', 'Corrosion : un point de moins.', { piece: v.id }); }
      const mv = S.mv = { id: v.id, pts: n, road: v.waiting || this.smooth(v, this.terrain(v.r, v.x)), skid: false, halt: false, wheel: false, bonusRoad: S.road, rubble: this.markers(), steer: pl.steer, eperon: on('eperon'), grip: on('adherence') };
      while (mv.pts > 0 && v.alive) yield* this.oneStep(v);
      if (mv.grip && mv.road && v.alive && (yield { type: 'bonus', player: pl.id, piece: v.id, n: mv.bonusRoad }).yes) {
        mv.pts = mv.bonusRoad; mv.bonus = true;
        this.say('bonus', 'Bonus de route : ' + mv.pts + (mv.pts > 1 ? ' cases.' : ' case.'), { piece: v.id });
        while (mv.pts > 0 && v.alive) yield* this.oneStep(v);
      }
      pl.steer = mv.steer; S.mv = null;
    }
    if (!v.alive || v.waiting) return;
    if (on('salve') && war) {
      const r = v.r, x = v.x + 2, hit = this.on(r, x).concat(DIRS.flatMap((_, d) => this.on(...step(r, x, d)))).filter(q => q.owner !== pl.id && this.worth(q));
      this.say('order', 'Salve : les roquettes tombent autour de ' + ROWS[r] + (((x % 10) + 10) % 10 + 1) + (hit.length ? ' !' : ', sur personne.'), { piece: v.id, cell: [r, x] });
      for (const q of hit) if (q.alive && v.alive) yield* this.volley(pl, v.r, v.x, q, null);
    }
    if (on('semis') && this.stock(S.danger)) {
      const p = last(), all = [2, 3, 4].map(d => step(p.r, p.x, d)).filter(c => this.isFree(...c)).map(([r, x]) => ({ token: [r, x], text: this.where(r, x), cell: [r, x] }));
      if (all.length) {
        const { token: [r, x] } = all.length > 1 ? yield* this.choose(pl.id, p.id, 'Semis : où poser le danger caché ?', all) : all[0];
        S.tokens[r + ',' + x] = { type: this.draw(S.danger).type, up: false };
        this.say('order', 'Semis : un danger caché tombe en ' + this.where(r, x) + '.', { cell: [r, x] });
      }
    }
    if (war && v.alive) { pl.aim = on('visee'); yield* this.shoot(pl, 0, 0, null, [...new Set([v, last()])]); }
  }
  /** Le tireur choisit l'ordre qu'il vise sur cette section, avant de lancer le dé. */
  *aimAt(player, p) {
    const all = this.intact(p);
    return all.length > 1 ? (yield* this.choose(player, p.id, 'Quel ordre viser sur ' + this.name(p) + ' ?', all.map(token => ({ token, text: RIG[p.size][token], about: [RIG_ABOUT[token]] })))).token : all[0];
  }
  /** Une avarie : elle met un ordre en panne. Sans ordre visé, le propriétaire choisit lequel, sur tout le camion. */
  *breakdown(p, order) {
    const all = this.parade(p), left = all.flatMap(q => this.intact(q).map(o => ({ token: [q.id, o], text: RIG[q.size][o], about: [RIG_ABOUT[o]] })));
    let q = p;
    if (!order) { const { token } = left.length > 1 ? yield* this.choose(p.owner, all[0].id, 'Avarie ! Quel ordre du camion tombe en panne ?', left) : left[0]; q = this.S.pieces[token[0]]; order = token[1]; }
    q.dmg.push({ type: 'panne', order });
    const n = all.reduce((n, q) => n + q.dmg.length, 0);
    this.say('damage', RIG[q.size][order] + ' en panne sur ' + this.name(q) + ' (' + n + ' sur 6).', { piece: q.id, cell: q.waiting ? undefined : [q.r, q.x] });
    if (n >= 6) this.kill(all[0], 'n’a plus un seul ordre en état : tout le camion est perdu');
  }

  /** Le tracteur entre dans une case : les remorques suivent, puis il écrase ce qui s'y trouve. Seul un véhicule percuté l'arrête. */
  *crush(p, r, x, dir, free) {
    const S = this.S, mv = S.mv, key = r + ',' + x;
    if (x >= this.end()) { if (S.last) return this.finish(p); this.scroll(p); }
    let spot = p.waiting ? null : [p.r, p.x];
    p.r = r; p.x = x; p.waiting = false; p.moves = (p.moves || 0) + 1;
    const k = S.tokens[key];
    if (mv.eperon && k && (!k.up || !GROUND[k.type] || k.type === 'tremplin' || k.type === 'fosse')) {
      mv.eperon = false; this.scrap(key);
      this.say('order', 'Bélier : le danger en ' + this.where(r, x) + ' est balayé.', { piece: p.id, cell: [r, x] });
    }
    if (!free) mv.pts = Math.max(0, mv.pts - this.cost(p, this.terrain(r, x)));
    if (!mv.keep && !this.smooth(p, this.terrain(r, x))) mv.road = false;
    for (const q of this.parade(p).slice(1)) {
      if (!spot) break;
      const left = q.waiting ? null : [q.r, q.x];
      [q.r, q.x] = spot; q.waiting = false; spot = left;
    }
    this.say('move', '', { piece: p.id });
    if (this.terrain(r, x) === '#' || (!S.old && '*x'.includes(this.terrain(r, x)))) {
      if (S.tokens[key] && S.tokens[key].up) this.scrap(key);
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
      const rough = tk.type === 'tremplin' || (!S.old && ['nappe', 'toxique', 'fosse'].includes(tk.type)), hurts = rough || tk.type === 'mine' || tk.type === 'citerne';   // rough : une avarie, et la case devient du bas-côté
      this.say('token', DANGER_NAME[tk.type] + (hurts ? ' sous les roues en ' : ' écrasée sans effet en ') + this.where(r, x) + '.', { cell: [r, x], token: tk.type, card: { kind: 'danger', type: tk.type } });
      this.scrap(key);
      if (rough) { S.rubble[key] = true; if (!mv.keep) mv.road = false; }
      const hurt = tk.type === 'citerne' ? [p, ...DIRS.flatMap((_, d) => this.on(...step(r, x, d), p))] : tk.type === 'mine' ? [p, p] : rough ? [p] : [];
      for (const q of hurt) if (q.alive) yield* this.damage(q);
      if (!p.alive) return;
    }
    const now = this.terrain(r, x);
    if (now === '>') {
      S.rubble[key] = true;
      this.say('order', this.Name(p) + ' écrase le tremplin : la case devient du bas-côté.', { piece: p.id, cell: [r, x] });
      yield* this.damage(p);
      if (!p.alive) return;
    }
    if (now === '~' && p.fire) { p.fire = false; this.say('order', 'La boue éteint le feu du camion.', { piece: p.id }); }
    if (now === '*') this.ignite(p);
    if (now === 'x') this.corrode(p);
    if (now === 's' && mv.bonusRoad > 0) mv.road = mv.keep = true;
    let struck = false;
    for (const q of this.on(r, x, p)) {
      if (!p.alive) return;
      if (!q.alive || q.r !== r || q.x !== x) continue;
      if (mv.eperon && q.owner >= 0) {
        mv.eperon = false;
        const all = [5, 1].map(d => ({ token: d, text: 'Vers l’' + DIRS[d], cell: step(r, x, d) })).filter(c => c.cell[0] >= 0 && c.cell[0] <= 5);
        const { token: d } = all.length > 1 ? yield* this.choose(this.keeper(q), q.id, 'Bélier : de quel côté ' + this.name(q) + ' est-' + (this.fem(q) ? 'elle poussée' : 'il poussé') + ' ?', all) : all[0];
        this.say('order', 'Bélier : ' + this.name(q) + ' est écarté' + this.fem(q) + ' vers l’' + DIRS[d] + '.', { piece: q.id });
        yield* this.goTo(q, ...step(r, x, d), false, d);
        continue;
      }
      if (q.size === 'E') this.kill(q, 'est écrasée par le camion'); else { struck = true; yield* this.ram(p, q); }
    }
    // Sol vitrifié : le camion glisse lui aussi, sauf s'il a percuté quelqu'un ou s'il quitterait la route par le côté.
    if (now !== 'v' || struck || !p.alive) return;
    const [r2, x2] = step(r, x, dir);
    if (r2 < 0 || r2 > 5) return;
    this.say('order', 'Sol vitrifié : ' + this.name(p) + ' glisse d’une case de plus.', { piece: p.id });
    yield* this.crush(p, r2, x2, dir, true);
  }
  /** Marqueurs Décombres encore disponibles : sans limite depuis la correction des terrains. */
  markers() { return this.S.old ? RUBBLE - Object.keys(this.S.rubble).length : 99; }
  /** Collision avec le camion : c'est toujours l'autre qui est poussé. p arrive sur o. */
  *ram(p, o) {
    const S = this.S, big = this.rig(p) ? p : o, hit = big === p ? o : p, top = this.lead(big);
    this.halt(hit);
    if (big === p && S.mv && S.mv.id === p.id) { S.mv.pts = 0; S.mv.road = false; }   // un choc arrête le camion
    this.say('crash', 'Collision : ' + this.name(p) + ' percute ' + this.name(o) + '.', { cell: [p.r, p.x], by: p.owner, to: o.owner, size: o.size });
    if (yield* this.blast(p, o)) return;
    if (!!top.fire !== !!hit.fire) this.ignite(top.fire ? hit : top);
    const [dir] = yield* this.fate(hit, ['direction'], 'Collision ! ' + this.Name(hit) + ' est poussé' + this.fem(hit) + ', mais vers où ?');
    this.say('dice', this.Name(hit) + ' est poussé' + this.fem(hit) + ' vers l’' + DIRS[dir] + '.', { piece: hit.id, dice: [['direction', dir]] });
    yield* this.shove(hit, dir, null);   // sans relance ; retombé sur une autre section, il est percuté de nouveau
  }
  /** Ce que l'atelier peut retirer. */
  repairs(pl) {
    return this.S.pieces.filter(p => p.alive && p.owner === pl.id).flatMap(p => [
      ...p.dmg.map((t, i) => ({ token: [p.id, i], text: (t.order ? RIG[p.size][t.order] + ' en panne' : DAMAGE_NAME[t.type]) + ('UC'.includes(p.size) ? ' de la ' : ' du ') + KIND[p.size] })),
      ...(p.fire ? [{ token: [p.id, 'fire'], text: 'Feu' }] : []), ...(p.acid ? [{ token: [p.id, 'acid'], text: 'Corrosion' }] : [])]);
  }

  /* ---------- 10. ordres ---------- */
  *order(pl, v, dice) {
    const S = this.S, res = { pts: 0, skid: false }, ranges = ordersOf(pl);
    // Un ordre par manche avec un dé, et un par tour avec un jeton. Chaque ordre ne sert qu'une fois par manche.
    for (let coin = !pl.order, gem = pl.gems > 0; (coin || gem) && this.ok(v);) {
      const orders = {};
      for (const o in ranges) {
        const d = coin ? dice.filter(i => ranges[o].includes(pl.dice[i].v)) : [];
        if ((!d.length && !gem) || pl.order === o || pl.marks.includes(o) || (o === 'frappe' && S.round === 1) || !this.useful(o, pl)) continue;
        orders[o] = { dice: d, ...(gem && { gem: true }) };
        if (o === 'reparation') {
          orders[o].pieces = S.pieces.filter(p => p.alive && p.owner === pl.id && (p.dmg.length || p.fire || p.acid) && this.fixable(p)).map(p => p.id);
          if (!orders[o].pieces.length) delete orders[o];
        }
      }
      if (!Object.keys(orders).length) return res;
      const a = yield { type: 'order', player: pl.id, piece: v.id, orders };
      if (a.order == null) return res;
      let n;
      if (a.gem === true) { gem = false; pl.gems--; pl.due--; pl.marks.push(a.order); n = ranges[a.order][0] || 0; this.say('order', pl.name + ' pose un jeton Ordre.', { piece: v.id }); }
      else { const d = pl.dice[a.die]; coin = false; d.used = a.order; pl.order = a.order; n = d.v; }
      res.given = true;
      yield* this.give(a, n, pl, v, res);
    }
    return res;
  }
  /** Applique un ordre. n : la valeur du dé dépensé, ou la plus basse admise pour un jeton. */
  *give(a, n, pl, v, res) {
    const S = this.S;
    if (a.order === 'turbo') {
      res.pts += n;
      this.say('order', 'Turbo : ' + n + (n > 1 ? ' points' : ' point') + ' de plus' + (v.size === 'B' ? ' pour ' + this.name(v) : '') + '.', { piece: v.id });
    } else if (a.order === 'derapage') {
      res.skid = true;
      this.say('order', 'Dérapage : le premier véhicule rencontré sera traversé.', { piece: v.id });
    } else if (a.order === 'reparation') {
      this.mend(S.pieces[a.piece], a.token, 'Réparation');
    } else if (a.order !== 'frappe') {
      yield* this.special(a.order, pl, v, n);
    } else {
      pl.drone = { r: a.r, x: a.x };
      this.say('order', 'Frappe : le drone ' + of(pl.name) + ' se pose en ' + this.where(a.r, a.x) + '.', { cell: [a.r, a.x] });
      yield* this.shoot(pl, a.r, a.x);
    }
  }

  /* ---------- module B : ordres spéciaux des chefs ---------- */
  /** Dégâts qu'on peut passer d'un véhicule à un autre. */
  parts(pl) {
    const mine = this.S.pieces.filter(p => p.alive && p.owner === pl.id), room = mine.filter(p => p.dmg.length < this.room(p));
    return mine.flatMap(p => p.dmg.map((t, i) => ({ token: [p.id, i], text: this.hurt(t) + ' du ' + KIND[p.size], to: room.filter(q => q !== p) }))).filter(o => o.to.length);
  }
  /** Cet ordre peut-il servir maintenant ? */
  useful(o, pl) {
    const S = this.S;
    switch (o) {
      case 'bricolage': return S.pieces.some(p => p.owner === pl.id && this.cards(p).length) && this.stock(S.cards) > 0;
      case 'transfert': return this.parts(pl).length > 0;
      case 'petard': return S.pieces.some(p => p.owner === pl.id && this.ok(p) && !p.fire);
      case 'flammes': case 'mille': return S.round > 1;
      case 'emballement': return pl.dice.filter(d => !d.used).length > 1;
      default: return true;
    }
  }
  *special(o, pl, v, value) {
    const S = this.S, title = CHIEFS[pl.chief].specials.find(s => s[0] === o)[1];
    if (o === 'bricolage') {
      const all = S.pieces.filter(p => p.owner === pl.id).flatMap(p => this.cards(p).map(c => ({ token: [p.id, c.id], text: CARDS[c.id][0], about: ['Sur ton ' + KIND[p.size] + '. ' + CARDS[c.id][1]] })));
      const { token: [id, was] } = all.length > 1 ? yield* this.choose(pl.id, v.id, title + ' : quelle amélioration remplacer ?', all) : all[0], p = S.pieces[id], is = this.draw(S.cards);
      this.equip(p, is, was); S.cards.out.push(was);
      this.say('order', title + ' : ' + CARDS[was][0] + ' devient ' + CARDS[is][0] + ' sur ' + this.name(p) + '.', { piece: id });
    } else if (o === 'petard') {
      const all = S.pieces.filter(p => p.owner === pl.id && this.ok(p) && !p.fire), p = all.length > 1 ? S.pieces[(yield* this.choose(pl.id, v.id, title + ' : quel véhicule prend feu ?', all.map(p => ({ token: p.id, text: 'Ton ' + KIND[p.size] })))).token] : all[0];
      this.say('order', title + ' : ' + pl.name + ' joue avec le feu.', { piece: p.id }); this.ignite(p);
    } else if (o === 'flammes') {
      pl.flames = true; this.say('order', title + ' : le prochain véhicule touché ce tour-ci prendra feu.', { piece: v.id });
    } else if (o === 'belier') {
      v.ram = true; this.say('order', title + ' : à sa première collision, ' + this.name(v) + ' ne bougera pas.', { piece: v.id });
    } else if (o === 'emballement') {
      for (const d of pl.dice) if (!d.used) d.v = value;
      this.say('order', title + ' : les dés restants ' + of(pl.name) + ' deviennent des ' + value + '.', { piece: v.id });
    } else if (o === 'mille') {
      pl.sure = true; this.say('order', title + ' : le prochain tir ' + of(pl.name) + ' touchera à coup sûr.', { piece: v.id });
    } else {
      const all = this.parts(pl), from = all.length > 1 ? yield* this.choose(pl.id, v.id, 'Quel dégât veux-tu déplacer ?', all.map(({ token, text }) => ({ token, text }))) : all[0];
      const [id, i] = from.token, p = S.pieces[id], to = all.find(a => a.token[0] === id && a.token[1] === i).to;
      const q = to.length > 1 ? S.pieces[(yield* this.choose(pl.id, v.id, 'Vers quel véhicule ?', to.map(q => ({ token: q.id, text: 'Ton ' + KIND[q.size] })))).token] : to[0];
      const [t] = p.dmg.splice(i, 1); q.dmg.push(t);
      this.say('order', title + ' : ' + this.hurt(t) + ' passe du ' + KIND[p.size] + ' au ' + KIND[q.size] + ' ' + of(pl.name) + (this.ok(q) ? '.' : ', hors service !'), { piece: q.id });
      if (!this.ok(q)) yield* this.wreck(q);
    }
  }

  /** Nom d'un dégât : celui de la séquelle, s'il en porte une. */
  hurt(t) { return t.card ? SCARS[t.card][0] : DAMAGE_NAME[t.type]; }
  /** Retire un jeton dégât (son rang), le feu ou la corrosion. */
  mend(p, token, why) {
    const was = this.ok(p);
    let what;
    if (token === 'fire' || token === 'acid') { p[token] = false; what = token === 'fire' ? 'feu éteint' : 'corrosion nettoyée'; }
    else { const [t] = p.dmg.splice(token, 1); this.bin(t); what = t.order ? RIG[p.size][t.order] + ' réparé' : this.hurt(t) + ' retiré'; }
    this.say('order', why + ' : ' + what + ', ' + this.name(p) + (!was && this.ok(p) ? ' repart.' : p.dmg.length || p.fire || p.acid ? ' va mieux.' : ' est remis à neuf.'), { piece: p.id });
  }

  /* ---------- module A : feu, corrosion, tremplins ---------- */
  ignite(p) {
    p = this.lead(p);
    if (p.fire || p.size === 'E' || this.S.pieces.filter(q => q.alive && q.fire).length >= FIRES) return;
    p.fire = true; this.say('fire', this.Name(p) + ' prend feu !', { piece: p.id, cell: [p.r, p.x] });
  }
  /** Marqueurs de corrosion en jeu. */
  acids() { return this.S.pieces.filter(q => q.alive && q.acid).length; }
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
    if (f === 'souffle' && this.boss(v) === 'cendre') {
      v.blaze = [f, 0]; this.say('dice', 'Explosion : ' + CHIEFS.cendre.name + ' l’ignore.', { piece: v.id, dice: [['brasier', f]] });
      return { pts: 0 };
    }
    if (f === 'eteint') v.fire = false;
    v.blaze = [f, wheel ? 0 : pts];
    this.say('dice', { eteint: 'Éteint : ' + this.name(v) + ' ne brûle plus.', souffle: 'Explosion : le feu atteint le réservoir ' + of(this.name(v)).replace('de le ', 'du ') + ' !' }[f] || BLAZE_NAME[f] + ' : ' + (wheel ? 'sans effet en roue libre.' : pts + (pts > 1 ? ' points de plus.' : ' point de plus.')), { piece: v.id, dice: [['brasier', f]] });
    if (f === 'souffle') { if (this.rig(v)) yield* this.damage(v); else this.kill(v, 'explose'); return null; }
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
      this.say('crash', this.Name(p) + ' retombe sur ' + this.name(o) + '.', { cell: [r, x], by: p.owner, to: o.owner, size: o.size });
      yield* this.damage(o);
    }
    p.air = false;
    if (!S.old && S.mv && S.mv.id === p.id) S.mv.pts = 0;   // les points restants sont perdus à l'atterrissage
    yield* this.goTo(p, r, x, false, 0);
  }

  /* ---------- 11. déplacement ---------- */
  /** skid : ordre Dérapage. treads : traverse les dangers cachés sans les retourner. bonus : valeur du dé de route pour ce véhicule. */
  *drive(v, pts, { skid, treads, bonus }) {
    const road = v.waiting || this.smooth(v, this.terrain(v.r, v.x));
    const mv = this.S.mv = { id: v.id, pts, road: road && bonus > 0, skid: !!skid, halt: false, wheel: false, bonusRoad: bonus, ...(treads && { treads: true }), ...(road && this.card(v, 7) && { keep: true }) };
    while (mv.pts > 0 && !mv.halt) yield* this.oneStep(v);
    if (mv.halt || !mv.road || !this.ok(v)) return;
    const a = yield { type: 'bonus', player: v.owner, piece: v.id, n: mv.bonusRoad };
    if (!a.yes) return;
    mv.pts = mv.bonusRoad; mv.bonus = true;
    this.say('bonus', 'Bonus de route : ' + mv.pts + (mv.pts > 1 ? ' cases.' : ' case.'), { piece: v.id });
    while (mv.pts > 0 && !mv.halt) yield* this.oneStep(v);
  }
  /** Un pas. Avec le Frein moteur, on peut aussi s'arrêter là. */
  *oneStep(v) {
    const S = this.S, stop = this.card(v, 4) && !v.waiting ? 'Frein moteur : s’arrêter là' : '';
    const cells = v.waiting ? [0, 1, 2, 3, 4, 5].map(r => [r, S.base]) : (this.rig(v) && !S.mv.steer ? [0] : ARC).map(d => step(v.r, v.x, d)).filter(c => c[0] >= 0 && c[0] <= 5);
    if (this.rig(v) && !S.mv.rubble) for (let i = cells.length; i--;) if (this.terrain(...cells[i]) === '#') cells.splice(i, 1);
    if (!cells.length) { S.mv.pts = 0; this.say('order', this.Name(v) + ' est bloqué : plus de décombres pour passer.', { piece: v.id }); return; }
    const options = cells.map(([r, x]) => {
      const t = this.terrain(r, x);
      return { r, x, terrain: t, cost: S.mv.wheel ? 0 : this.cost(v, t) };
    });
    const a = yield { type: 'move', player: v.owner, piece: v.id, options, ...(stop ? { stop } : {}) };
    if (a.stop) { S.mv.pts = 0; return; }
    const c = options[a.option], dir = v.waiting ? 0 : ARC.find(d => step(v.r, v.x, d).join() === c.r + ',' + c.x);
    if (this.rig(v) && dir) S.mv.steer--;
    yield* this.goTo(v, c.r, c.x, true, dir);
  }
  /** Fait entrer une pièce dans une case, volontairement ou non, et applique tout ce qui en découle. dir : direction d'entrée. */
  *goTo(p, r, x, vol, dir, again) {
    if (this.rig(p)) return yield* this.crush(p, r, x, dir, !vol);
    const S = this.S, mv = S.mv && S.mv.id === p.id ? S.mv : null;
    if (r < 0 || r > 5 || x < S.base) return this.kill(p, 'sort de la route');
    if (x >= this.end()) { if (S.last) return this.finish(p); this.scroll(p); }
    p.r = r; p.x = x; p.waiting = false; const visit = p.moves = (p.moves || 0) + 1;
    if (mv) mv.dir = dir;
    const t = this.terrain(r, x);
    if (vol && mv) mv.pts = mv.wheel ? 0 : Math.max(0, mv.pts - this.cost(p, t));
    if (!again) this.say('move', '', { piece: p.id });
    if (t === '#') return this.kill(p, 's’écrase contre un obstacle');
    const key = r + ',' + x;
    if (S.tokens[key] && !S.tokens[key].up && this.sore(p, 'coussin')) return this.kill(p, 'saute sur son coussin piégé');
    const tk = (yield* this.dodge(p, S.tokens[key], vol, mv)) ? null : S.tokens[key];
    let stay = true;
    if (tk) {
      const fresh = !tk.up, kind = tk.type;
      if (fresh) {
        if (this.boss(p) === 'ferraille') { S.players[p.owner].gems++; S.players[p.owner].due++; this.say('order', CHIEFS.ferraille.name + ' gagne un jeton Ordre.', { piece: p.id }); }
        yield* this.turnOver(p, 'danger', this.Name(p) + ' arrive sur un danger. Retourne la carte !', [r, x]);
        tk.up = true; this.info++;
        this.say('token', DANGER_NAME[tk.type] + ' révélée en ' + this.where(r, x) + '.', { cell: [r, x], token: tk.type, card: { kind: 'danger', type: tk.type } });
      }
      if (tk.type === 'mine' || tk.type === 'epave' || tk.type === 'citerne' || tk.type === 'caisse') this.scrap(key);
      if (tk.type === 'boue' && fresh && vol && mv && mv.pts > 0 && !this.card(p, 6)) mv.pts--;
      if (tk.type === 'epave' && S.pieces.filter(q => q.alive && q.size === 'E').length < MAX_WRECKS)
        S.pieces.push({ id: S.pieces.length, owner: -1, size: 'E', r, x, waiting: false, alive: true, dmg: [], stop: 0 });
      if (kind === 'fosse') {
        const [f] = yield* this.fate(p, ['tir'], this.Name(p) + ' est au bord d’une fosse ! Si le dé de tir montre sa taille, c’est la chute.'), fall = this.hits(f, p);
        this.say('dice', this.Name(p) + (fall ? ' bascule dans le vide.' : ' passe de justesse.'), { piece: p.id, dice: [['tir', f]] });
        if (fall) return this.kill(p, 'tombe dans la fosse');
      }
      if (kind === 'huile' && !S.old) { tk.was = 'huile'; tk.type = 'route'; }   // l'huile ne sert qu'une fois : la case devient de la route
      if (mv && !mv.keep && !this.smooth(p, this.terrain(r, x))) mv.road = false;
      if (tk.type === 'mine') {
        stay = false;
        if (!fresh) this.say('order', this.Name(p) + ' roule sur la mine en ' + this.where(r, x) + '.', { piece: p.id, cell: [r, x] });
        yield* this.damage(p);
      }
      if (tk.type === 'citerne') {
        stay = false;
        const hurt = [p, ...DIRS.flatMap((_, d) => this.on(...step(r, x, d), p))];
        for (const q of hurt) if (q.alive) yield* this.damage(q);
      }
      if (tk.type === 'caisse' && p.size !== 'E') yield* this.crate(p);
      if (kind === 'huile') {
        stay = false;
        const [d] = yield* this.fate(p, ['direction'], this.Name(p) + ' glisse sur l’huile : vers où ?');
        this.say('dice', this.Name(p) + ' glisse vers l’' + DIRS[d] + '.', { piece: p.id, dice: [['direction', d]] });
        yield* this.slide(p, yield* this.sturdy(p, d));
      }
    } else if (mv && !mv.keep && !this.smooth(p, t)) mv.road = false;
    // Une carte posée par un joueur peut couvrir de la boue, un brasier ou un tremplin : le terrain agit après elle, si le véhicule est encore là.
    if (!stay && p.moves === visit && tk.was !== 'huile' && tk.type !== 'huile' && '~*x>vs'.includes(this.terrain(r, x))) stay = true;
    if (!stay || !p.alive) return;
    const now = this.terrain(r, x);
    if (now === '~' && p.fire) { p.fire = false; this.say('order', 'La boue éteint le feu : ' + this.name(p) + ' ne brûle plus.', { piece: p.id }); }
    if (now === '*') this.ignite(p);
    if (now === 'x') {
      if (S.old) this.corrode(p);
      else {
        if (mv && mv.pts > 0) this.say('order', 'Boue toxique : ' + this.name(p) + ' s’arrête net.', { piece: p.id });
        this.halt(p);
      }
    }
    if (now === 's' && mv && !mv.wheel && mv.bonusRoad > 0) {
      if (!mv.keep) this.say('order', 'Plaine de sel : ' + this.name(p) + ' a droit au bonus du dé de route.', { piece: p.id });
      mv.road = mv.keep = true;
    }
    if (now === '>') {
      if (dir === 0) return yield* this.jump(p);
      return this.kill(p, 'prend le tremplin de travers et se retourne');
    }
    const o = this.at(r, x, p), ice = now === 'v' && dir >= 0;
    if (!o) return ice ? yield* this.glide(p, dir) : undefined;
    if (p.size === 'B') {   // une moto passe entre les autres véhicules, mais ne peut pas finir sur leur case
      if (vol && mv && (mv.pts > 0 || ice)) return ice ? yield* this.glide(p, dir) : undefined;
      if (this.rig(o)) return yield* this.ram(p, o);
      let bike = p;
      if (o.size === 'B' && o.owner === p.owner) bike = S.pieces[(yield* this.choose(p.owner, p.id, 'Deux de tes motos sur la même case : laquelle est poussée ?', [p, o].map(q => ({ token: q.id, text: 'Moto ' + q.num })))).token];
      return yield* this.bump(p, o, bike);
    }
    if (mv && mv.pts > 0 && mv.skid) {
      mv.skid = false;
      this.say('order', this.Name(p) + ' dérape et évite ' + this.name(o) + '.', { piece: p.id });
      return ice ? yield* this.glide(p, dir) : undefined;
    }
    if (vol && mv && this.card(p, 16) && o.owner >= 0 && !this.rig(o) && !this.ok(o)) {
      const all = this.around(r, x);
      const { token } = all.length ? yield* this.choose(p.owner, p.id, 'Lame de déblai : écarter ' + this.name(o) + ' vers une case voisine ?', [{ token: null, text: 'Non, le percuter' }, ...this.spots(all)]) : {};
      if (token) {
        this.say('order', 'Lame de déblai : ' + this.name(o) + ' est écarté' + this.fem(o) + '.', { piece: p.id });
        return yield* this.goTo(o, ...token, false, DIRS.findIndex((_, d) => step(r, x, d).join() === token.join()));
      }
    }
    if (this.rig(o)) return yield* this.ram(p, o);
    yield* (o.size === 'B' ? this.bump(p, o) : this.collide(p, o));
  }
  /** Sol vitrifié : une case de plus dans la même direction, gratuitement. */
  *glide(p, dir) {
    this.say('order', 'Sol vitrifié : ' + this.name(p) + ' glisse d’une case de plus.', { piece: p.id });
    yield* this.goTo(p, ...step(p.r, p.x, dir), false, dir);
  }
  /** Retire un jeton de la route ; il retourne dans la pioche, sauf s'il a été posé par une amélioration. */
  scrap(key) { const t = this.S.tokens[key]; delete this.S.tokens[key]; if (!t.extra) this.S.danger.out.push({ type: t.was || t.type }); }
  /** Une moto peut esquiver un jeton caché, et les Semelles d'acier les traversent. Renvoie vrai si le jeton reste caché. */
  *dodge(p, tk, vol, mv) {
    if ((p.size !== 'B' && !(mv && mv.treads)) || !tk || tk.up || !vol || !mv) return false;
    const more = mv.pts > 0 || (!mv.bonus && !mv.wheel && mv.road && mv.bonusRoad > 0 && (mv.keep || this.smooth(p, this.terrain(p.r, p.x))));
    if (!more) return false;   // il finirait dessus : il faut le révéler
    if (mv.treads) { this.say('order', 'Semelles d’acier : ' + this.name(p) + ' passe sur le danger sans le retourner.', { piece: p.id }); return true; }
    if (!(yield* this.choose(p.owner, p.id, this.Name(p) + ' arrive sur un danger caché. Tenter de l’esquiver ? Il faut 4, 5 ou 6.', [{ token: true, text: 'Esquiver' }, { token: false, text: 'Retourner la carte' }], { dodge: true })).token) return false;
    const [n] = yield* this.toss(p.owner, ['mouvement'], 'Esquive : il faut 4, 5 ou 6.', { piece: p.id, dodge: true });
    this.say('dice', 'Esquive : ' + n + (n >= 4 ? ', le danger reste caché.' : ', raté !'), { piece: p.id, dice: [['mouvement', n]] });
    return n >= 4;
  }
  /** Caisse de pièces : un dégât, le feu ou la corrosion en moins, au choix. */
  *crate(p) {
    if (!this.fixable(p)) { this.say('order', 'Caisse vide : ' + this.name(p) + ' est trop loin des siens pour être réparé.', { piece: p.id }); return; }
    const options = [...p.dmg.map((t, token) => ({ token, text: this.hurt(t) })), ...(p.fire ? [{ token: 'fire', text: 'Feu' }] : []), ...(p.acid ? [{ token: 'acid', text: 'Corrosion' }] : [])];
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
    if (yield* this.blast(p, o)) return;
    if (!!p.fire !== !!o.fire) this.ignite(p.fire ? o : p);
    const sure = p.ram ? 'Éperon' : p.owner >= 0 && p.owner !== o.owner && this.sore(o, 'chassis') ? SCARS.chassis[0] : '';
    if (sure) {   // c'est forcément l'autre qui est poussé : seul le dé de direction est lancé
      p.ram = false; who = 'dessous';
      [dir] = yield* this.fate(p, ['direction'], sure + ' : ' + this.name(o) + ' est poussé' + this.fem(o) + ', mais vers où ?');
      this.say('dice', this.Name(o) + ' est poussé' + this.fem(o) + ' vers l’' + DIRS[dir] + '.', { piece: o.id, dice: [['direction', dir]] });
    } else {
      cast(yield* this.fate(p, dice, 'Collision ! Qui est poussé, et vers où ?'));
      const [a, b] = this.weight(p) > this.weight(o) ? [p, o] : [o, p];   // le plus gros peut faire relancer
      if (this.weight(a) !== this.weight(b) && a.owner >= 0 && S.players[a.owner].alive && !this.firm(a, b)) {
        const pushed = who === 'dessus' ? p : o, to = step(pushed.r, pushed.x, dir);
        if ((yield { type: 'reroll', player: a.owner, piece: a.id, pushed: pushed.id, dir, to }).yes) { this.say('order', S.players[a.owner].name + ' exige une relance.'); cast(dice.map(d => this.roll(d))); }
      }
    }
    const [hit, other] = who === 'dessus' ? [p, o] : [o, p];
    yield* this.shove(hit, yield* this.sturdy(hit, dir, other), other);
  }
  /** Lest : l'adversaire (q) de ce véhicule (o) ne relance aucun dé de collision ni de direction. */
  firm(q, o) { return !!o && q.owner !== o.owner && this.card(o, 18); }
  /** Turbo instable : le moindre choc élimine le véhicule, avant tout lancer. Renvoie vrai si la collision s'arrête là. */
  *blast(...pair) {
    const all = pair.filter(q => this.sore(q, 'turbo'));
    for (const q of all) this.kill(q, 'explose au premier choc : son turbo était instable');
    return all.length > 0;
  }
  /** Relances du dé de direction par celui qu'il déplace : Oskar Rempart, en collision, et les Stabilisateurs. by : l'autre véhicule, s'il y a collision. */
  *sturdy(hit, dir, by) {
    if (!hit.alive || this.firm(hit, by)) return dir;
    for (const why of [...(by !== undefined && this.boss(hit) === 'rempart' ? [CHIEFS.rempart.name] : []), ...(this.card(hit, 19) ? [CARDS[19][0]] : [])]) {
      if (!(yield { type: 'reroll', player: hit.owner, piece: hit.id, pushed: hit.id, dir, to: step(hit.r, hit.x, dir), why }).yes) continue;
      dir = this.roll('direction');
      this.say('dice', why + ' : ' + this.name(hit) + ' part plutôt vers l’' + DIRS[dir] + '.', { piece: hit.id, dice: [['direction', dir]] });
    }
    return dir;
  }
  /** Déplace un véhicule de n cases dans une direction donnée par le dé, une case après l'autre. S'arrête dès qu'il se passe quelque chose en route. */
  *slide(p, dir, n = 1) {
    if (this.sore(p, 'gomme')) { n++; this.say('order', 'Gomme usée : ' + this.name(p) + ' part une case plus loin.', { piece: p.id }); }
    for (let i = 0; i < n; i++) {
      const mark = p.stop, [r, x] = step(p.r, p.x, dir);
      yield* this.goTo(p, r, x, false, dir);
      if (!p.alive || p.stop !== mark || p.r !== r || p.x !== x) return;
    }
  }
  /** Fin d'une collision : hit est poussé. by : l'autre véhicule ; rien contre le camion. */
  *shove(hit, dir, by) {
    const all = this.card(hit, 15) && this.at(...step(hit.r, hit.x, dir), hit) ? this.around(hit.r, hit.x) : [];
    if (all.length) {
      const { token } = yield* this.choose(hit.owner, hit.id, 'Arceau : ' + this.name(hit) + ' va tomber sur ' + this.name(this.at(...step(hit.r, hit.x, dir), hit)) + '. Aller plutôt sur une case libre voisine ?', [{ token: null, text: 'Non, le percuter' }, ...this.spots(all)]);
      if (token) { this.say('order', 'Arceau : ' + this.name(hit) + ' évite le second choc.', { piece: hit.id }); return yield* this.goTo(hit, ...token, false, DIRS.findIndex((_, d) => step(hit.r, hit.x, d).join() === token.join())); }
    }
    const far = !!by && this.card(by, 17);
    if (far) this.say('order', 'Pare-chocs clouté : ' + this.name(hit) + ' part une case plus loin.', { piece: by.id });
    yield* this.slide(hit, dir, far ? 2 : 1);
  }

  /** Une moto et un véhicule ou une épave : seule la moto est déplacée, et seul le dé de direction est lancé. p arrive sur o. */
  *bump(p, o, bike = p.size === 'B' ? p : o) {
    this.halt(p); this.halt(o);
    this.say('crash', 'Collision : ' + this.name(p) + ' percute ' + this.name(o) + '.', { cell: [p.r, p.x], by: p.owner, to: o.owner, size: o.size });
    if (yield* this.blast(p, o)) return;
    if (!!p.fire !== !!o.fire) this.ignite(p.fire ? o : p);
    const [dir] = yield* this.fate(p, ['direction'], 'Collision ! La moto est poussée, mais vers où ?');
    this.say('dice', this.Name(bike) + ' est poussée vers l’' + DIRS[dir] + '.', { piece: bike.id, dice: [['direction', dir]] });
    p.ram = false;
    yield* this.shove(bike, dir, bike === p ? o : p);
  }

  /* ---------- 14. tir ---------- */
  /** Faces du dé de tir qui touchent cette pièce, pour ce véhicule (v) ou pour un drone. */
  hits(face, t) { return face.includes('EB'.includes(t.size) ? 'L' : this.rig(t) ? 'P' : t.size) && !(face === 'LMP' && this.card(t, 20)); }
  /** Raison pour laquelle un tir touche à coup sûr, ou rien. */
  certain(pl, t, v) {
    if (pl.sure) return 'Dans le mille';
    return pl.chief === 'nina' && v && !this.rig(t) && this.fleet(pl.id).some(p => p !== v && p !== t && !p.waiting && gap(p.r, p.x, t.r, t.x) === 1) ? CHIEFS.nina.name : '';
  }
  /** Nombre de faces qui touchent, sur six. */
  odds(pl, t, v) { return this.certain(pl, t, v) ? 6 : DICE.tir.filter(f => this.hits(f, t)).length; }
  /** Tir d'un véhicule (v) ou, sans lui, du drone posé en r, x. pack : motos déplacées ou sections du camion, dont une seule tire. */
  *shoot(pl, r, x, v, pack) {
    const S = this.S, sight = p => this.targets(p.r, p.x, pl, p).filter(id => S.pieces[id].owner !== pl.id);
    const guns = pack && pack.filter(p => this.ok(p) && !p.waiting && sight(p).length), targets = pack ? [...new Set(guns.flatMap(sight))] : this.targets(r, x, pl, v);
    if (!targets.length) return;
    const a = yield { type: 'shoot', player: pl.id, piece: pack ? guns[0].id : v ? v.id : null, from: pack ? [guns[0].r, guns[0].x] : [r, x], targets, odds: targets.map(id => this.odds(pl, S.pieces[id], v)), ...(pack && { pack: true }) };
    if (a.target == null) return;
    const gun = pack ? guns.find(p => sight(p).includes(a.target)) : v;
    if (gun) { r = gun.r; x = gun.x; }
    yield* this.volley(pl, r, x, S.pieces[a.target], gun, pl.kind === 'meute' && this.fleet(pl.id).some(p => p !== gun && !p.waiting && sight(p).includes(a.target)));
  }
  /** Un tir, avec les relances possibles, chacune une seule fois. cross : une autre moto voit aussi la cible. */
  *volley(pl, r, x, t, v, cross) {
    const part = this.rig(t) ? yield* this.aimAt(pl.id, t) : null, sure = this.certain(pl, t, v);
    const tries = [v && this.card(v, 11) && CARDS[11][0], pl.chief === 'rafale' && CHIEFS.rafale.name, pl.aim && 'Visée', t.owner !== pl.id && this.sore(t, 'radar') && SCARS.radar[0], cross && 'Tir croisé'].filter(Boolean);
    pl.sure = pl.aim = false;
    for (;;) {
      const face = sure ? 'LMP' : this.roll('tir'), hit = !!sure || this.hits(face, t), again = !hit && tries.shift();
      this.say('shot', (sure ? sure + ' : ' + this.name(t) + ' est touché' + this.fem(t) + ' à coup sûr.' : (hit ? 'Touché : ' : 'Raté : ') + this.name(t) + (again ? '' : hit ? ' subit un dégât' : ' s’en sort') + ' (' + (!hit && face === 'LMP' ? 'ses plaques soudées tiennent bon' : 'le dé touche ' + { P: 'les L', M: 'les M', LM: 'les S et M', LMP: 'toutes les tailles' }[face]) + ').'), { from: [r, x], cell: [t.r, t.x], hit, by: pl.id, to: t.owner, size: t.size, ...(sure ? {} : { dice: [['tir', face]] }) });
      if (hit) break;
      if (!again || !(yield* this.yes(pl.id, v ? v.id : null, again + ' : relancer ce tir raté ?', 'Relancer le tir', 'Non'))) return;
      this.say('order', again + ' : ' + pl.name + ' relance son tir.');
    }
    if (pl.flames && t.size !== 'E') { pl.flames = false; this.ignite(t); }
    if (pl.chief === 'siphon' && t.owner >= 0 && t.owner !== pl.id) yield* this.drain(pl);
    yield* this.damage(t, part);
    if (v && this.card(v, 10) && t.alive && !t.waiting && !v.waiting && !this.rig(t) && (yield* this.yes(pl.id, v.id, 'Harpon : échanger la place ' + of(this.name(v)).replace('de le ', 'du ') + ' avec celle ' + of(this.name(t)).replace('de le ', 'du ') + ' ?', 'Échanger les places', 'Non'))) {
      [v.r, v.x, t.r, t.x] = [t.r, t.x, v.r, v.x];
      this.say('order', 'Harpon : ' + this.name(v) + ' et ' + this.name(t) + ' échangent leurs places.', { piece: v.id });
    }
  }
  /** Corbin Sangsue : un de ses véhicules perd un dégât. */
  *drain(pl) {
    const all = this.S.pieces.filter(p => p.alive && p.owner === pl.id && this.fixable(p)).flatMap(p => p.dmg.map((t, i) => ({ token: [p.id, i], text: this.hurt(t) + ' du ' + KIND[p.size] })));
    if (!all.length) return;
    const { token: [id, i] } = all.length > 1 ? yield* this.choose(pl.id, null, CHIEFS.siphon.name + ' : quel dégât retires-tu ?', all) : all[0];
    this.mend(this.S.pieces[id], i, CHIEFS.siphon.name);
  }

  /* ---------- 15. dégâts ---------- */
  /** part : l'ordre visé, quand c'est un tir contre le camion. */
  *damage(p, part) {
    if (this.rig(p)) return yield* this.breakdown(p, part);
    if (p.size === 'E') return this.kill(p, 'est détruite');
    if (p.dmg.length >= this.room(p)) { this.say('order', this.Name(p) + ' est déjà hors service : aucun effet.', { piece: p.id }); return; }
    this.halt(p);
    if (p.size === 'B') {   // les motos prennent des dégâts simples, sans carte ni effet
      p.dmg.push({ type: 'simple' });
      this.say('damage', this.Name(p) + ' est touchée. Hors service !', { piece: p.id, cell: [p.r, p.x] });
      return;
    }
    const deaf = this.boss(p) === 'carapace' ? CHIEFS.carapace.name : this.card(p, 25) ? CARDS[25][0] : '', bomb = this.card(p, 24);
    const t = deaf ? { type: 'muet', was: this.draw(this.S.damage) } : yield* this.wound(p);
    if (deaf) p.dmg.push(t);
    const full = p.dmg.length === this.room(p), end = full ? '. Hors service !' : '.';
    if (deaf) this.say('damage', deaf + ' : ' + this.name(p) + ' prend un dégât sans effet' + end, { piece: p.id, cell: [p.r, p.x] });
    else this.say('damage', this.Name(p) + ' : ' + DAMAGE_NAME[t.type] + (t.type === 'embardee' ? ' vers l’' + DIRS[t.dir] : '') + end, { piece: p.id, cell: [p.r, p.x], card: { kind: 'degat', type: t.type, dir: t.dir } });
    if (t.type === 'sequelle') {
      yield* this.turnOver(p, 'sequelle', 'Séquelle ! Retourne la carte ' + of(this.name(p)).replace('de le ', 'du ') + '.', [p.r, p.x]);
      t.card = this.draw(this.S.scars).type;
      this.say('damage', this.Name(p) + ' garde une séquelle : ' + SCARS[t.card][0] + '.', { piece: p.id, cell: [p.r, p.x], card: { kind: 'sequelle', type: t.card } });
    }
    if (full && this.sore(p, 'vitre')) return this.kill(p, 'était trop fragile : sa vitre fendue cède');
    if (!deaf) yield* this.suffer(p, t);
    if (full && p.alive) yield* this.wreck(p, bomb);
  }
  /** Retourne une carte dégât, ou deux avec la Carrosserie molle, et la pose sur le véhicule. */
  *wound(p) {
    const deck = this.S.damage;
    yield* this.turnOver(p, 'degat', this.Name(p) + ' est touché' + this.fem(p) + '. Retourne la carte dégât !', [p.r, p.x]);
    let t = this.draw(deck);
    if (this.card(p, 27) && this.stock(deck)) {
      const two = [t, this.draw(deck)], { token } = yield* this.choose(p.owner, p.id, 'Carrosserie molle : quel dégât gardes-tu ?', two.map((t, token) => ({ token, text: DAMAGE_NAME[t.type] + (t.type === 'embardee' ? ' vers l’' + DIRS[t.dir] : '') })));
      t = two[token]; this.bin(two[1 - token]);
    }
    p.dmg.push(t);
    return t;
  }
  /** Un véhicule vient de passer hors service. bomb : il avait l'Autodestruction. */
  *wreck(p, bomb = this.cards(p).some(c => c.id === 24)) {
    if (this.sore(p, 'vitre')) return this.kill(p, 'était trop fragile : sa vitre fendue cède');
    if (!bomb || p.waiting || !(yield* this.yes(p.owner, p.id, 'Autodestruction : faire exploser ' + this.name(p) + ' et tout ce qui l’entoure ?', 'Tout faire sauter', 'Non'))) return;
    const near = DIRS.map((_, d) => step(p.r, p.x, d));
    this.kill(p, 'explose !');
    for (const c of near) {
      for (const q of this.on(...c)) if (q.size !== 'E' && !this.rig(q)) this.kill(q, 'est emporté' + this.fem(q) + ' par l’explosion');
      const own = this.droneAt(...c);
      if (own) { own.drone = null; this.say('order', 'Le drone ' + of(own.name) + ' est emporté par l’explosion.', { cell: c }); }
    }
  }
  /** Effet immédiat d'un jeton dégât. */
  *suffer(p, t) {
    const S = this.S;
    if (t.type === 'incendie') this.ignite(p);
    if (t.type === 'embardee') yield* this.goTo(p, ...step(p.r, p.x, t.dir), false, t.dir);
    else if (t.type === 'eclats') {
      const [d] = yield* this.fate(p, ['direction'], 'Éclats : dans quelle direction partent-ils ?');
      let [r, x] = step(p.r, p.x, d), o = null;
      while (!o && this.terrain(r, x) != null) { o = this.at(r, x); if (!o) [r, x] = step(r, x, d); }
      this.say('dice', 'Éclats vers l’' + DIRS[d] + (o ? ' : ' + this.name(o) + ' est touché' + this.fem(o) + '.' : ' : personne n’est touché.'), { piece: p.id, dice: [['direction', d]], ...(o ? { cell: [o.r, o.x] } : {}) });
      if (o) yield* this.damage(o);
    } else if (t.type === 'sonne') {
      const [n] = yield* this.fate(p, ['cascade'], this.Name(p) + ' est sonné : combien de cases en zigzag ?');
      this.say('dice', this.Name(p) + ' part en zigzag sur ' + n + (n > 1 ? ' cases.' : ' case.'), { piece: p.id, dice: [['cascade', n]] });
      for (let i = 0; i < n; i++) {
        const mark = p.stop, [d] = yield* this.fate(p, ['direction'], 'Zigzag, case ' + (i + 1) + ' sur ' + n + ' : vers où ?');
        this.say('dice', 'Zigzag vers l’' + DIRS[d] + '.', { piece: p.id, dice: [['direction', d]] });
        yield* this.slide(p, yield* this.sturdy(p, d));
        if (!p.alive || p.stop !== mark) break;
      }
    } else if (t.type === 'explosion') {
      let [d, n] = yield* this.fate(p, ['direction', 'cascade'], this.Name(p) + ' explose : projeté où, et de combien de cases ?');
      this.say('dice', this.Name(p) + ' est projeté de ' + n + (n > 1 ? ' cases' : ' case') + ' vers l’' + DIRS[d] + '.', { piece: p.id, dice: [['direction', d], ['cascade', n]] });
      d = yield* this.sturdy(p, d);
      if (this.sore(p, 'gomme')) { n++; this.say('order', 'Gomme usée : ' + this.name(p) + ' part une case plus loin.', { piece: p.id }); }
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
    const S = this.S, tail = S.plates[0], cut = tail.base + 10;
    this.dead(p);
    for (const q of S.pieces) if (q.alive && !q.waiting && !q.air && q !== p && q.x < cut) if (this.rig(q) && this.lead(q).x >= cut) { q.waiting = true; q.r = 0; q.x = -1; } else this.kill(q, 'est abandonné' + this.fem(q) + ' derrière le convoi');
    for (const pl of S.players) if (pl.drone && pl.drone.x < cut) pl.drone = null;
    for (const k in S.tokens) if (+k.split(',')[1] < cut) this.scrap(k);
    for (const all of [S.rubble, S.seen || {}]) for (const k in all) if (+k.split(',')[1] < cut) delete all[k];
    S.deck.push(tail.face.slice(0, -1) + (tail.face.endsWith('A') ? 'B' : 'A'));
    S.plates.shift(); S.base += 10;
    this.lay(S.deck.shift());
    this.say('scroll', 'La route défile : ' + (S.seen ? (S.last ? 'dernier plateau, encore inconnu.' : 'un plateau inconnu se dessine au loin.') : PLATES[S.plates[2].face][0] + (S.last ? ' est le dernier plateau.' : ' apparaît.')));
  }
  finish(p) {
    if (this.ok(p)) { p.x = this.end(); p.waiting = false; this.win(this.S.players[p.owner], 'course'); }
    this.kill(p, 'quitte la route par l’avant');
    this.dead(p);
  }
  /** Batterie morte : le véhicule est éliminé quand un autre (p) sort par l'avant. */
  dead(p) { for (const q of this.S.pieces) if (q.alive && q !== p && this.sore(q, 'batterie')) this.kill(q, 'tombe en rade : sa batterie est morte'); }
  kill(p, why) {
    this.halt(p);
    p.alive = false; p.fire = p.acid = p.air = false;
    if (this.S.cards) this.S.cards.out.push(...this.cards(p).map(c => c.id));
    p.card = null; if (p.card2) p.card2 = null;
    this.bin(...p.dmg); p.dmg = [];
    this.say('kill', this.Name(p) + ' ' + why + '.', p.waiting ? {} : { cell: [p.r, p.x] });
    if (this.rig(p)) for (const q of this.parade(p)) if (this.rig(q) > this.rig(p)) this.kill(q, 'est perdue avec le reste');
  }
  *endTurn(active) {
    const S = this.S;
    S.car = S.mate = null;
    active.sure = active.aim = active.flames = false;
    for (const p of S.pieces) if (p.alive && !p.waiting && this.card(p, 26) && this.droneAt(p.r, p.x)) {
      const all = this.around(p.r, p.x);
      const { token } = all.length ? yield* this.choose(p.owner, p.id, 'Radar : un drone est au-dessus ' + of(this.name(p)).replace('de le ', 'du ') + ' ! Où l’envoyer ?', [...this.spots(all), { token: null, text: 'Rester sous le drone' }]) : {};
      if (token) { this.say('order', 'Radar : ' + this.name(p) + ' s’écarte du drone.', { piece: p.id }); yield* this.goTo(p, ...token, false, DIRS.findIndex((_, d) => step(p.r, p.x, d).join() === token.join())); }
    }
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

root.Convois = { forPlayer, MODS, TEAMS, CREW, ROOM, RIG, RIG_ABOUT, faces, gap, ordersOf, CHIEFS, CARDS, SCARS, GROUND, COST, BLAZE_NAME, BLAZE_SIGN, of, Game, DICE, PLATES, DIRS, ARC, ROWS, KIND, SIZE, step, DANGER_NAME, DAMAGE_NAME, ORDER_DICE };
})(typeof window === 'undefined' ? globalThis : window);
