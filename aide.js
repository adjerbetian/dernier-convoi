/* Explications courtes de tout ce qu'on voit dans le jeu : cases, dangers, dégâts, véhicules, ordres, cartes et dés.
   Un élément de la page dit ce qu'il est avec data-help="sorte:nom" ; app.js montre l'explication. */
(function (root) {
'use strict';
const { CHIEFS, CARDS, SCARS, RIG_ABOUT, faces, DANGER_NAME, DAMAGE_NAME } = root.Convois;

const TEXTS = {
  sol: {
    '=': ['Route', 'Coûte 1 point. Un véhicule qui n’a roulé que sur la route a droit au bonus du dé de route.'],
    '.': ['Bas-côté', 'Coûte 1 point, mais fait perdre le bonus du dé de route.'],
    '~': ['Boue', 'Coûte 2 points et fait perdre le bonus du dé de route. Avec un seul point, on peut y entrer, puis on s’arrête. Elle éteint un véhicule en feu.'],
    '#': ['Rocher', 'Infranchissable : un véhicule qui y entre ou qui y est poussé est éliminé. Seul le Mastodonte peut forcer le passage, contre une avarie : la case devient alors du bas-côté.'],
    '*': ['Brasier', 'Coûte 1 point. Le véhicule qui y entre prend feu, et lancera le dé de brasier avant ses prochains déplacements. Le Mastodonte l’écrase, contre une avarie.'],
    x: ['Boue toxique', 'Coûte 1 point. Le véhicule qui y entre s’arrête net et perd ses points restants. Elle n’éteint pas le feu. Le Mastodonte l’écrase, contre une avarie.'],
    v: ['Sol vitrifié', 'Coûte 1 point. Le véhicule qui y entre glisse d’une case de plus dans la même direction, gratuitement.'],
    s: ['Plaine de sel', 'Coûte 1 point. Le véhicule qui y entre a droit au bonus du dé de route ce tour-ci, même s’il est passé hors de la route.'],
    '>': ['Tremplin', 'Pris de face, le véhicule saute du nombre de cases du dé de cascade, et perd ses points restants. S’il retombe sur quelqu’un, celui-ci prend un dégât, puis il y a collision. Pris de travers, le véhicule est éliminé. Le Mastodonte l’écrase, contre une avarie.'],
    '°': ['Terre inconnue', 'Personne n’est encore passé par là. Une case se découvre, pour tout le monde, dès qu’un véhicule arrive à deux cases d’elle.'],
    fin: ['Ligne d’arrivée', 'Le premier véhicule en marche qui la franchit gagne la partie.'],
    suite: ['Plateau suivant', 'Dès qu’un véhicule y entre, un nouveau tronçon apparaît et le plateau arrière disparaît, avec tout ce qui s’y trouve.'],
  },
  danger: {
    '?': ['Danger caché', 'Une carte face cachée. Le premier qui arrive dessus la retourne et en subit l’effet. Mine et huile sont les plus fréquentes.'],
    mine: ['Mine', 'Le véhicule prend un dégât et s’arrête, puis la mine disparaît. Le Mastodonte y laisse deux avaries, mais continue.'],
    huile: ['Flaque d’huile', 'Le véhicule glisse d’une case dans une direction tirée au dé, puis la case devient de la route.'],
    epave: ['Épave', 'Une épave apparaît sur la case, et le véhicule la percute.'],
    boue: ['Boue', 'La case devient de la boue. Celui qui la découvre perd 1 point de plus.'],
    route: ['Route dégagée', 'Fausse alerte : la case devient de la route.'],
    nappe: ['Nappe en feu', 'La case devient un brasier, et le véhicule prend feu.'],
    toxique: ['Flaque toxique', 'La case devient de la boue toxique, et le véhicule s’arrête net.'],
    verre: ['Sol vitrifié', 'La case devient du sol vitrifié : le véhicule glisse d’une case de plus dans la même direction.'],
    fosse: ['Fosse', 'Le véhicule qui la découvre lance le dé de tir. Si sa taille apparaît, il est éliminé ; sinon il continue. La case devient infranchissable. Le Mastodonte la force, contre une avarie.'],
    tremplin: ['Tremplin', 'La case devient un tremplin, qui agit aussitôt.'],
    citerne: ['Citerne', 'Elle explose : le véhicule et tous ceux des six cases voisines prennent un dégât.'],
    caisse: ['Caisse de pièces', 'Le véhicule retire un dégât ou le feu.'],
  },
  degat: {
    bosse: 'Aucun effet immédiat.',
    embardee: 'Le véhicule a été poussé d’une case dans la direction indiquée par la carte.',
    eclats: 'Des éclats sont partis en ligne droite, et le premier véhicule touché a pris un dégât.',
    sonne: 'Le véhicule est parti en zigzag, de une à quatre cases, chacune dans une direction tirée au dé.',
    explosion: 'Le véhicule a été projeté de une à quatre cases en ligne droite.',
    incendie: 'Le véhicule a pris feu.',
    sequelle: 'Une carte Séquelle est restée sur le véhicule. Son effet dure jusqu’à la réparation.',
    muet: 'Aucun effet, grâce à Anselme Carapace ou à la Boîte noire. Mais ce dégât compte.',
    simple: 'Un dégât simple, sans effet : il met la moto hors service.',
    panne: 'Cet ordre du camion ne marche plus. Un dé posé dessus fait seulement avancer le camion. Une Réparation de la même section le remet en marche.',
  },
  etat: {
    feu: ['En feu', 'Avant chaque déplacement, lance le dé de brasier : il peut éteindre le feu, donner 1 ou 2 points de plus, ou faire exploser le véhicule. La boue ordinaire et une Réparation éteignent le feu.'],
    corrosion: ['Corrodé', 'Ancienne règle, gardée pour finir cette partie. Un point de moins à chaque déplacement, avec un minimum de 1. Une Réparation nettoie la corrosion.'],
    horsservice: ['Hors service', 'Deux dégâts (un seul pour une moto, trois avec les Longerons doublés) : il ne roule plus et ne tire plus. Il ignore les nouveaux dégâts, mais peut encore être poussé. Une Réparation peut le remettre en marche.'],
    joue: ['A joué', 'Ce véhicule a reçu un dé et ne roulera plus cette manche, sauf en roue libre une fois que tous les véhicules de son joueur ont joué : deux fois au plus, quatre pour une moto.'],
  },
  piece: {
    L: ['Petit véhicule (S)', 'Difficile à toucher : 2 fois sur 6. En collision, un plus gros que lui peut faire relancer les dés.'],
    M: ['Véhicule moyen (M)', 'Touché 3 fois sur 6. En collision, le plus gros des deux peut faire relancer les dés.'],
    P: ['Gros véhicule (L)', 'Facile à toucher : 4 fois sur 6. En collision contre un plus petit, il peut faire relancer les dés.'],
    B: ['Moto', 'Touchée 2 fois sur 6. Un seul dégât la met hors service. Elle passe entre les autres véhicules, mais si elle finit sur une case occupée, c’est elle qui est poussée.'],
    T: ['Tracteur', 'La section avant du camion : elle ouvre la route et tire devant elle. Le camion n’est jamais poussé, mais percuter un véhicule l’arrête. Il est perdu à la sixième avarie, ou s’il est entièrement distancé.'],
    U: ['Tourelle', 'La section du milieu. Un tir réussi y met en panne l’ordre visé.'],
    C: ['Citerne', 'La section arrière : elle tire derrière elle. Un tir réussi y met en panne l’ordre visé.'],
    E: ['Épave', 'Un obstacle qu’on peut percuter et pousser. On peut aussi tirer dessus : 2 chances sur 6, et elle disparaît.'],
    drone: ['Drone', 'Tout véhicule qui finit un tour sur sa case est éliminé, même celui de son propriétaire. Il tire au moment où on le pose.'],
  },
  ordre: {
    frappe: ['Frappe', 'Pose ton drone sur une case libre, et il tire aussitôt. Impossible à la première manche.'],
    turbo: ['Turbo', 'Ajoute la valeur du dé dépensé au déplacement.'],
    derapage: ['Dérapage', 'Le premier véhicule rencontré est traversé sans collision, s’il reste un point pour continuer.'],
    reparation: ['Réparation', 'Retire un dégât ou le feu d’un de tes véhicules.'],
  },
  de: {
    mouvement: ['Dé de mouvement', 'Chacun en lance quatre par manche, six pour la Meute. Ceux du Mastodonte vont de 1 à 3. Un dé fait rouler un véhicule d’autant de points, ou paie un ordre. En gris : déjà dépensé.'],
    route: ['Dé de route', 'Lancé une fois par manche. Un véhicule resté sur la route pendant tout son déplacement peut avancer d’autant de cases en plus.'],
    tir: ['Dé de tir', 'Il montre les tailles touchées. S : 2 fois sur 6, M : 3 sur 6, L : 4 sur 6.'],
    collision: ['Dé de collision', 'Il dit qui est poussé : celui du dessous, déjà sur la case (4 fois sur 6), ou celui du dessus, qui vient d’arriver (2 fois sur 6).'],
    direction: ['Dé de direction', 'Une des six directions, au hasard.'],
    cascade: ['Dé de cascade', 'Un nombre de cases : 1, 2, 2, 3, 3 ou 4.'],
    brasier: ['Dé de brasier', 'Éteint (2 faces), Panique : 1 point de plus (1 face), Fournaise : 2 points de plus (2 faces), Explosion : le véhicule est éliminé (1 face). Le camion, lui, perd seulement un ordre.'],
  },
  brasier: {
    eteint: ['Dé de brasier : Éteint', 'Le feu est éteint.'],
    panique: ['Dé de brasier : Panique', '1 point de plus pour ce déplacement. Sans effet en roue libre.'],
    fournaise: ['Dé de brasier : Fournaise', '2 points de plus pour ce déplacement. Sans effet en roue libre.'],
    souffle: ['Dé de brasier : Explosion', 'Le véhicule est éliminé. Le camion perd seulement un ordre.'],
  },
  jeu: {
    jeton: ['Jeton Ordre', 'Il donne un ordre sans dépenser de dé, en plus de l’ordre de la manche. Un seul par tour, jamais en roue libre, sur un ordre pas encore donné. Il vaut la plus petite valeur admise. Les jetons valent pour toute la partie : un jeton dépensé ne revient pas.'],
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
for (const c of Object.values(CHIEFS)) for (const [k, title, about] of c.specials) TEXTS.ordre[k] = [title, about];

/** Explication d'un élément : [titre, texte], ou rien si on ne le connaît pas. */
function explain(key) {
  const [kind, id] = key.split(/:(.*)/s), has = o => o && Object.hasOwn(o, id);
  if (kind === 'chef') { const c = has(CHIEFS) && CHIEFS[id]; return c && [c.name + ', ' + c.role, [c.perk, ...c.specials.map(([k, title, about]) => title + ' (' + faces(c.dice[k]) + ') : ' + about), ...(c.gems == null ? [] : ['Jetons Ordre pour toute la partie : ' + c.gems + '.'])].join(' ')]; }
  if (kind === 'camion') return has(RIG_ABOUT) && [{ eperon: 'Bélier', soin: 'Réparation (dé de 3)', salve: 'Salve', frappe: 'Frappe', adherence: 'Adhérence', visee: 'Visée', semis: 'Semis' }[id], RIG_ABOUT[id] + ' En panne, il fait seulement avancer le camion.'];
  if (kind === 'carte') return has(CARDS) && [CARDS[id][0], CARDS[id][1] + (CARDS[id][2] ? ' ' + CARDS[id][2] + ' fois par partie.' : '')];
  if (kind === 'sequelle') return has(SCARS) && ['Séquelle : ' + SCARS[id][0], SCARS[id][2]];
  if (!has(TEXTS[kind])) return null;
  return kind === 'degat' ? ['Dégât : ' + DAMAGE_NAME[id], TEXTS.degat[id]] : TEXTS[kind][id];
}
root.ConvoisAide = { explain, TEXTS, DANGER_NAME };
})(typeof window === 'undefined' ? globalThis : window);
