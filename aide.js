/* Explications courtes de tout ce qu'on voit dans le jeu : cases, dangers, dégâts, véhicules, ordres, cartes et dés.
   Un élément de la page dit ce qu'il est avec data-help="sorte:nom" ; app.js montre l'explication. */
(function (root) {
'use strict';
const { CHIEFS, CARDS, DANGER_NAME, DAMAGE_NAME } = root.Convois;

const TEXTS = {
  sol: {
    '=': ['Route', 'Coûte 1 point. Un véhicule qui n’a roulé que sur la route a droit au bonus du dé de route.'],
    '.': ['Bas-côté', 'Coûte 1 point, mais fait perdre le bonus du dé de route.'],
    '~': ['Boue', 'Coûte 2 points et fait perdre le bonus du dé de route. Avec un seul point, on peut y entrer, puis on s’arrête. Elle éteint un véhicule en feu.'],
    '#': ['Rocher', 'Infranchissable : un véhicule qui y entre ou qui y est poussé est éliminé. Seul le Mastodonte peut l’écraser, contre un dégât.'],
    '*': ['Brasier', 'Coûte 1 point. Le véhicule qui y entre prend feu.'],
    x: ['Boue toxique', 'Coûte 2 points. Le véhicule qui y entre est corrodé. Elle n’éteint pas le feu.'],
    '>': ['Tremplin', 'Pris de face, le véhicule saute du nombre de cases du dé de cascade. S’il retombe sur quelqu’un, celui-ci prend un dégât, puis il y a collision. Pris de travers, le véhicule est éliminé.'],
    '°': ['Terre inconnue', 'Personne n’est encore passé par là. Une case se découvre, pour tout le monde, dès qu’un véhicule arrive à deux cases d’elle.'],
    fin: ['Ligne d’arrivée', 'Le premier véhicule en marche qui la franchit gagne la partie.'],
    suite: ['Plateau suivant', 'Dès qu’un véhicule y entre, un nouveau tronçon apparaît et le plateau arrière disparaît, avec tout ce qui s’y trouve.'],
  },
  danger: {
    '?': ['Danger caché', 'Une carte face cachée. Le premier qui arrive dessus la retourne et en subit l’effet. Mine et huile sont les plus fréquentes.'],
    mine: ['Mine', 'Le véhicule prend un dégât et s’arrête. La mine disparaît.'],
    huile: ['Flaque d’huile', 'Le véhicule glisse d’une case dans une direction tirée au dé. Elle reste sur la route.'],
    epave: ['Épave', 'Une épave apparaît sur la case, et le véhicule la percute.'],
    boue: ['Boue', 'La case devient de la boue. Celui qui la découvre perd 1 point de plus.'],
    route: ['Route dégagée', 'Fausse alerte : la case devient de la route.'],
    nappe: ['Nappe en feu', 'La case devient un brasier, et le véhicule prend feu.'],
    toxique: ['Flaque toxique', 'La case devient de la boue toxique, et le véhicule est corrodé.'],
    tremplin: ['Tremplin', 'La case devient un tremplin, qui agit aussitôt.'],
    citerne: ['Citerne', 'Elle explose : le véhicule et tous ceux des six cases voisines prennent un dégât.'],
    caisse: ['Caisse de pièces', 'Le véhicule retire un dégât, le feu ou la corrosion.'],
  },
  degat: {
    bosse: 'Aucun effet immédiat.',
    embardee: 'Le véhicule a été poussé d’une case dans la direction indiquée par la carte.',
    eclats: 'Des éclats sont partis en ligne droite, et le premier véhicule touché a pris un dégât.',
    sonne: 'Le véhicule est parti en zigzag, de une à quatre cases, chacune dans une direction tirée au dé.',
    explosion: 'Le véhicule a été projeté de une à quatre cases en ligne droite.',
    incendie: 'Le véhicule a pris feu.',
    fuite: 'Le véhicule a été corrodé, et sa case est devenue de la boue toxique.',
    pneu: 'Tant qu’il a ce dégât, le véhicule n’a plus droit au bonus de route.',
  },
  etat: {
    feu: ['En feu', 'Avant chaque déplacement, lance le dé de brasier : il peut éteindre le feu, donner 1 ou 2 points de plus, ou infliger un dégât. La boue ordinaire et une Réparation éteignent le feu.'],
    corrosion: ['Corrodé', 'Un point de moins à chaque déplacement, avec un minimum de 1. Une Réparation nettoie la corrosion.'],
    bouclier: ['Bouclier', 'Le prochain dégât de ce véhicule sera annulé, jusqu’à la fin de la manche suivante.'],
    horsservice: ['Hors service', 'Deux dégâts : le véhicule ne roule plus et ne tire plus. Un dégât de plus le détruit. Une Réparation peut le remettre en marche.'],
    culdesac: ['Au fond d’un cul-de-sac', 'Il n’y a plus que des rochers devant lui, et on ne fait pas demi-tour. Il s’écrasera dès qu’il devra rouler, même en roue libre.'],
    joue: ['A joué', 'Ce véhicule a reçu un dé et ne roulera plus cette manche, sauf en roue libre une fois que tous les véhicules de son joueur ont joué : deux fois au plus, quatre pour une moto.'],
  },
  piece: {
    L: ['Petit véhicule (S)', 'Difficile à toucher : 2 fois sur 6. En collision, un plus gros que lui peut faire relancer les dés.'],
    M: ['Véhicule moyen (M)', 'Touché 3 fois sur 6. En collision, le plus gros des deux peut faire relancer les dés.'],
    P: ['Gros véhicule (L)', 'Facile à toucher : 4 fois sur 6. En collision contre un plus petit, il peut faire relancer les dés.'],
    B: ['Moto', 'Touchée 2 fois sur 6, et perdue au moindre dégât. Deux motos peuvent partager une case. En collision, c’est toujours la moto qui est poussée.'],
    T: ['Tracteur', 'Il tire le camion, écrase tout et n’est jamais poussé. Il tire devant lui. Au troisième dégât, tout le camion est perdu.'],
    U: ['Tourelle', 'Première remorque : elle peut tirer sur les six cases voisines. Au deuxième dégât, elle est détruite, avec la citerne.'],
    C: ['Citerne', 'Dernière remorque : elle peut tirer sur les trois cases arrière. Elle est détruite au deuxième dégât.'],
    E: ['Épave', 'Un obstacle qu’on peut percuter et pousser. On peut aussi tirer dessus : 2 chances sur 6, et elle disparaît.'],
    drone: ['Drone', 'Tout véhicule qui finit un tour sur sa case est éliminé, même celui de son propriétaire. Il tire au moment où on le pose.'],
  },
  ordre: {
    frappe: ['Frappe', 'Pose ton drone sur une case libre, et il tire aussitôt. Impossible à la première manche.'],
    turbo: ['Turbo', 'Ajoute la valeur du dé dépensé au déplacement.'],
    derapage: ['Dérapage', 'Le premier véhicule rencontré est traversé sans collision, s’il reste un point pour continuer.'],
    reparation: ['Réparation', 'Retire un dégât, le feu ou la corrosion d’un de tes véhicules.'],
    ralliement: ['Ralliement', 'Une autre moto que celle qui a reçu le dé avance de deux cases.'],
    abordage: ['Abordage', 'Sacrifie une moto voisine d’un véhicule adverse, qui prend un dégât. Impossible à la première manche.'],
    renfort: ['Renfort', 'Une moto perdue revient au début du plateau arrière.'],
    roquette: ['Roquette', 'Tire sur un véhicule ou une épave à trois cases au plus d’une section du camion. Impossible à la première manche.'],
    gaz: ['Plein gaz', 'Le camion gagne 2 points.'],
    largage: ['Largage', 'La dernière remorque explose : les véhicules voisins prennent un dégât, et une épave la remplace. Elle doit être sur la route.'],
    atelier: ['Atelier', 'Retire un dégât d’une section, le feu ou la corrosion du camion.'],
  },
  de: {
    mouvement: ['Dé de mouvement', 'Chacun en lance quatre par manche, six pour la Meute. Un dé fait rouler un véhicule d’autant de points, ou paie un ordre. En gris : déjà dépensé.'],
    route: ['Dé de route', 'Lancé une fois par manche. Un véhicule resté sur la route pendant tout son déplacement peut avancer d’autant de cases en plus.'],
    tir: ['Dé de tir', 'Il montre les tailles touchées. S : 2 fois sur 6, M : 3 sur 6, L : 4 sur 6.'],
    collision: ['Dé de collision', 'Il dit qui est poussé : celui du dessous, déjà sur la case (4 fois sur 6), ou celui du dessus, qui vient d’arriver (2 fois sur 6).'],
    direction: ['Dé de direction', 'Une des six directions, au hasard.'],
    cascade: ['Dé de cascade', 'Un nombre de cases : 1, 2, 2, 3, 3 ou 4.'],
    brasier: ['Dé de brasier', 'Éteint (2 faces), Panique : 1 point de plus (2 faces), Fournaise : 2 points de plus, Brûlure : un dégât et le véhicule ne roule pas.'],
  },
  brasier: {
    eteint: ['Dé de brasier : Éteint', 'Le feu est éteint.'],
    panique: ['Dé de brasier : Panique', '1 point de plus pour ce déplacement. Sans effet en roue libre.'],
    fournaise: ['Dé de brasier : Fournaise', '2 points de plus pour ce déplacement. Sans effet en roue libre.'],
    brulure: ['Dé de brasier : Brûlure', 'Le véhicule prend un dégât et ne roule pas.'],
  },
  jeu: {
    manche: ['Manches et tours', 'Une manche compte trois tours par joueur. À chaque tour : un dé pour un véhicule, un ordre si tu veux (un par manche), le déplacement, puis un tir. Pas de tir à la première manche.'],
    go: ['Vert', 'Trajet sûr.'],
    plus: ['Blanc', 'Trajet sûr, à condition de prendre le bonus du dé de route.'],
    risk: ['Orange', 'Trajet risqué : danger, choc ou route encore inconnue.'],
    course: ['La course en un coup d’œil', 'Chaque pastille montre le véhicule le plus avancé d’un joueur, jusqu’à l’arrivée. La zone hachurée a déjà disparu derrière la tempête. Une pastille cerclée de rouge : ce joueur a un véhicule sur le plateau qui va disparaître.'],
    radio: ['Radio Pirate', 'Un commentateur raconte la course. C’est seulement pour l’ambiance.'],
    diffusion: ['Mode télé', 'Cache la barre du haut pour laisser plus de place à la route. Pour la retrouver, touche le bouton en haut à droite.'],
    camera: ['Angle de caméra', 'Change la façon dont la route est filmée.'],
    son: ['Son', 'Chaque appui passe au réglage suivant : les bruitages, puis les bruitages avec les tambours, puis le silence. Cela ne règle que cet appareil.'],
    way: ['Case pâle', 'Le véhicule devra continuer après cette case, jusqu’à dépenser tous ses points.'],
  },
};
for (const c of Object.values(CHIEFS)) TEXTS.ordre[c.special] = [c.title, c.about];

/** Explication d'un élément : [titre, texte], ou rien si on ne le connaît pas. */
function explain(key) {
  const [kind, id] = key.split(/:(.*)/s), has = o => o && Object.hasOwn(o, id);
  if (kind === 'chef') { const c = has(CHIEFS) && CHIEFS[id]; return c && [c.name + ', ' + c.role, c.perk + ' Ordre spécial, ' + c.title + ' : ' + c.about]; }
  if (kind === 'carte') return has(CARDS) && [CARDS[id][0], CARDS[id][1] + (CARDS[id][2] ? ' Une fois par ' + CARDS[id][2] + '.' : '')];
  if (!has(TEXTS[kind])) return null;
  return kind === 'degat' ? ['Dégât : ' + DAMAGE_NAME[id], TEXTS.degat[id]] : TEXTS[kind][id];
}
root.ConvoisAide = { explain, TEXTS, DANGER_NAME };
})(typeof window === 'undefined' ? globalThis : window);
