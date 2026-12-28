/* La route en 3D — habillage Mad Max / bande dessinée « Poussière et boulons ».
   Même interface que board.js (vue du dessus, gardée en secours sans WebGL) :
   draw(vue, {cells, live, focus, paths, shooter}), burst(événement), center(colonne).
   Repère : +X vers l'avant de la course, +Z vers la droite (ligne F), +Y vers le haut. */
(function (root) {
'use strict';
if (!root.THREE) return;
root.THREE.ColorManagement.legacyMode = false;   // couleurs fidèles à THEME
const T = root.THREE, { BLAZE_SIGN, BLAZE_NAME, ROOM, PLATES, ARC, step } = root.Convois, { terrain } = root.ConvoisBoard;

const SIDE = 122;   // largeur des cartes de joueur en portrait, comme --side-w dans style.css

/* ---------- style : tout ce qui change d'une piste graphique à l'autre ---------- */
const THEME = {
  ink: 0x17121f, ground: 0xe9a558, dune: [0xf0b469, 0xd98a45, 0xc97538], joint: 0x8d7f8f,
  road: [0xb9a8b4, 0xb2a0ad, 0xc0afba], side: [0xf3c574, 0xefbd69, 0xf6cd82], mud: [0x7a4d33, 0x714530], fog: [0xcdc6cf, 0xc8c1cb, 0xd2cbd3], rock: [0xb5562c, 0xc96a38, 0xa04a26],
  players: [0xe8412e, 0x2b8fd0, 0xf7c21c, 0x8f55c0, 0x2f9e4f, 0xe56aa8], wreck: 0x6d6470,
  metal: 0xa59fb0, dark: 0x37303f, tyre: 0x2a2432, glass: 0x9fe0e6, cream: 0xf6ead0, cactus: 0x3f9160,
  dust: [0xffecc4, 0xfbdca6, 0xf4cd90], smoke: [0x4a4350, 0x5d5563, 0x38323e], fire: [0xffe04a, 0xff9d1f, 0xf0432a, 0xfff3b0],
  weld: [0xa8f4ff, 0xffffff, 0x56d8ff, 0xffe04a], oil: [0x1c132a, 0x3b285c, 0x5d4591],
  acid: [0x8fae1f, 0x7f9f1a, 0x9dbd2a], ramp: [0xd8a25a, 0xcf9850, 0xdfab66], glaze: [0x2f8fa3, 0x2b879b, 0x3597ab], salt: [0xf1e9ee, 0xeae1e8, 0xf6f0f3], pit: [0x3a2430],
  sign: 0xe3151b, pick: 0xffffff, go: 0x1fae3c, plus: 0xffffff, risk: 0xff7a00, aim: 0xffd21f, bad: 0xff2f1f, sun: 0xfff0d2, sky: 0xffd9a0, shade: 0x9a6a8a,
};
const W = Math.sqrt(3), H = 1.5, MID = 2.5 * H;
/** Deux motos sur une case se rangent côte à côte : décalage de chacune. */
const beside = (v, p) => { const two = p.size === 'B' ? v.pieces.filter(q => q.size === 'B' && !q.waiting && q.r === p.r && q.x === p.x) : []; return two.length > 1 ? [[0.12, -0.3], [-0.12, 0.3], [0, 0]][two.indexOf(p)] || [0, 0] : [0, 0]; };
/** Pièces hautes : leurs étiquettes se placent plus haut. */
const tall = p => 'PTUC'.includes(p.size);
/** Angle d'une remorque du Mastodonte, tournée vers la section qui la tire. */
const towed = (v, p) => {
  const to = 'UC'.includes(p.size) && v.pieces.find(q => q.owner === p.owner && q.size === (p.size === 'U' ? 'T' : 'U') && !q.waiting);
  return to ? -Math.atan2(pz(to.r) - pz(p.r), px(to.r, to.x) - px(p.r, p.x)) : 0;
};
const px = (r, x) => (x + (r & 1) / 2 + 0.5) * W, pz = r => r * H;
const hash = (a, b = 0, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- atelier : des pièces simples fondues en un seul maillage coloré ---------- */
class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.o = []; }
  add(geo, color, at = [0, 0, 0], rot = [0, 0, 0], round = 0) {
    geo = geo.index ? geo.toNonIndexed() : geo; geo.computeVertexNormals(); geo.computeBoundingBox();
    const mid = geo.boundingBox.getCenter(new T.Vector3()), half = geo.boundingBox.getSize(new T.Vector3()).multiplyScalar(0.5);
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)), v = new T.Vector3(), k = new T.Color(color), P = geo.attributes.position, N = geo.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      const o = round ? v.clone().sub(mid).normalize() : v.clone().sub(mid).divide(half).normalize();
      v.applyMatrix4(m); this.p.push(v.x + at[0], v.y + at[1], v.z + at[2]);
      v.fromBufferAttribute(N, i).applyMatrix4(m); this.n.push(v.x, v.y, v.z);
      o.applyMatrix4(m); this.o.push(o.x, o.y, o.z);
      this.c.push(k.r, k.g, k.b);
    }
    return this;
  }
  /** Bloc : front et top rétrécissent l'avant et le dessus. */
  box(l, h, w, color, at, { front = 1, top = 1, rot } = {}) {
    const g = new T.BoxGeometry(l, h, w), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      if (P.getX(i) > 0) P.setZ(i, P.getZ(i) * front);
      if (P.getY(i) > 0) { P.setX(i, P.getX(i) * top); P.setZ(i, P.getZ(i) * top); }
    }
    return this.add(g, color, at, rot);
  }
  rod(r, len, color, at, rot, n = 8, r2 = r) { return this.add(new T.CylinderGeometry(r2, r, len, n), color, at, rot); }
  ball(r, color, at, d = 0) { return this.add(new T.IcosahedronGeometry(r, d), color, at, [0, 0, 0], 1); }
  wheel(r, w, x, z) { return this.rod(r, w, THEME.tyre, [x, r, z], [Math.PI / 2, 0, 0], 12).rod(r * 0.5, w + 0.03, THEME.metal, [x, r, z], [Math.PI / 2, 0, 0], 8); }
  geometry() {
    const g = new T.BufferGeometry(), a = (n, d) => g.setAttribute(n, new T.Float32BufferAttribute(d, 3));
    a('position', this.p); a('normal', this.n); a('color', this.c); a('push', this.o); return g;
  }
}
const X = [0, 0, -Math.PI / 2];   // cylindre couché dans le sens de la route

/* ---------- ferraille : pièces communes aux véhicules rafistolés ---------- */
const Z = [Math.PI / 2, 0, 0], SIDES = [-1, 1], RUST = 0xa9552b, RUST2 = 0x7a3b22, STEEL = 0x7f7888, CLOTH = 0xc79a62, TAN = 0x8a6a48, SKIN = 0xd99a6c, LAMP = 0xfff0b0;
const spike = (k, col, x, y, z, rot, len = 0.2, r = 0.05) => k.rod(r, len, col, [x, y, z], rot, 5, 0);
/** Pilote ou tireur : casque, lunettes, foulard au vent. */
function driver(k, x, y, z, scarf, s = 1) {
  k.box(0.17 * s, 0.17 * s, 0.24 * s, TAN, [x, y - 0.16 * s, z], { top: 0.8 }).ball(0.105 * s, SKIN, [x, y, z], 1);
  k.box(0.17 * s, 0.09 * s, 0.2 * s, THEME.dark, [x - 0.02 * s, y + 0.07 * s, z], { top: 0.75 }).box(0.05 * s, 0.05 * s, 0.17 * s, 0xff9d1f, [x + 0.095 * s, y + 0.01 * s, z]);
  k.box(0.24 * s, 0.05 * s, 0.07 * s, scarf, [x - 0.2 * s, y - 0.06 * s, z + 0.03 * s], { rot: [0, 0.25, 0.25] });
}
/** Moteur à l'air libre : compresseur rouge et pipes de chaque côté. */
function engine(k, x, y, n = 3, w = 0.17) {
  k.box(n * 0.13, 0.17, 0.26, STEEL, [x, y, 0]).box(n * 0.09, 0.1, 0.17, THEME.dark, [x, y + 0.13, 0]).box(0.16, 0.09, 0.2, THEME.metal, [x + 0.03, y + 0.22, 0], { top: 0.8 }).box(0.03, 0.07, 0.17, 0xf0432a, [x + 0.12, y + 0.22, 0]);
  for (const s of SIDES) for (let i = 0; i < n; i++) k.rod(0.026, 0.26, THEME.metal, [x - n * 0.065 + 0.035 + i * 0.13, y + 0.1, s * w], [s * 0.75, 0, 0.35], 6);
}
const drum = (k, x, y, z, col, rot, r = 0.105, h = 0.25) => k.rod(r, h, col, [x, y, z], rot, 10).rod(r * 1.08, 0.03, STEEL, [x, y, z], rot, 10);
/** Crâne à cornes. */
function skull(k, x, y, z, s = 1) {
  k.box(0.2 * s, 0.13 * s, 0.17 * s, THEME.cream, [x, y, z], { front: 0.55, rot: [0, 0, -0.35] });
  for (const q of SIDES) k.box(0.05 * s, 0.05 * s, 0.04 * s, THEME.ink, [x + 0.03 * s, y + 0.05 * s, z + q * 0.062 * s]).rod(0.032 * s, 0.24 * s, THEME.cream, [x - 0.05 * s, y + 0.09 * s, z + q * 0.18 * s], [q * 1.05, 0, 0], 5, 0.004);
}
/** Tôle rivetée sur un flanc (q : côté). */
function patch(k, x, y, z, l, h, col, q, tilt = 0) {
  k.box(l, h, 0.035, col, [x, y, z], { rot: [0, 0, tilt] });
  for (const a of SIDES) for (const b of SIDES) k.box(0.035, 0.035, 0.03, THEME.dark, [x + a * l * 0.38 - b * h * 0.36 * Math.sin(tilt), y + b * h * 0.34 + a * l * 0.38 * Math.sin(tilt), z + q * 0.022]);
}
/** Pneu à crampons, à l'échelle 0,24 x 0,18 attendue par model(). */
function tyre(hub) {
  const k = new Kit().rod(0.24, 0.18, THEME.tyre, [0, 0, 0], Z, 12).rod(0.125, 0.22, hub, [0, 0, 0], Z, 6).rod(0.045, 0.27, THEME.dark, [0, 0, 0], Z, 6);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.2; k.box(0.065, 0.045, 0.195, THEME.dark, [Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0], { rot: [0, 0, a + Math.PI / 2] }); }
  return k;
}
/** Points d'attache propres à chaque silhouette : flammes d'échappement, phares, feu de capot, icônes. */
const FIT = {
  L: { pipes: [[-0.6, 0.66, -0.26], [-0.6, 0.66, 0.26]], lamp: [0.75, 0.33, 0.15], hood: [0.42, 0.44], icons: 1.15 },
  M: { pipes: [[0.42, 0.72, -0.27], [0.42, 0.72, 0.27]], lamp: [0.76, 0.43, 0.23], hood: [0.5, 0.74], icons: 1.3 },
  P: { pipes: [[0.05, 1.52, -0.39], [0.05, 1.52, 0.39]], lamp: [0.95, 0.6, 0.17], hood: [0.72, 0.8], icons: 1.75 },
};

/** Positions des roues séparées par modèle (#4 roues qui tournent et braquent). */
const WHEEL_SPEC = {   // x, y, z, rayon, largeur, braque
  L: SIDES.flatMap(q => [[-0.46, 0.27, q * 0.38, 0.27, 0.2, 0], [0.5, 0.17, q * 0.34, 0.17, 0.12, 1]]),
  M: SIDES.flatMap(q => [[-0.48, 0.25, q * 0.42, 0.25, 0.2, 0], [0.46, 0.22, q * 0.42, 0.22, 0.2, 1]]),
  P: SIDES.flatMap(q => [[-0.72, 0.23, q * 0.43, 0.23, 0.22, 0], [-0.27, 0.23, q * 0.43, 0.23, 0.22, 0], [0.52, 0.23, q * 0.43, 0.23, 0.22, 1]]),
};

/** Accessoires de ferraille uniques par clan (#2) : 0 Rouge (cornes + ailerons), 1 Bleu (antennes + cage), 2 Jaune (mât + gyrophare), 3 Violet (échappements V + pics de roue). */
function addClanKit(k, kind, owner, c) {
  const { metal, dark } = THEME;
  if (owner === 0) {
    // Crâne / cornes chromées à l'avant + ailerons agressifs à l'arrière
    if (kind === 'M') skull(k, 0.8, 0.52, 0, 1.05);   // S et L portent déjà un crâne
    for (const s of [-1, 1]) {
      k.box(0.32, 0.22, 0.05, c, [kind === 'P' ? -0.78 : -0.52, kind === 'P' ? 0.98 : kind === 'M' ? 0.78 : 0.7, s * (kind === 'L' ? 0.38 : 0.31)], { front: 0.4, top: 0.35 });
    }
  } else if (owner === 1) {
    // Double antenne radio + barres de blindage latérales
    const rx = kind === 'L' ? -0.52 : kind === 'M' ? -0.58 : -0.72, ry = kind === 'P' ? 1.15 : 0.72;
    for (const s of [-1, 1]) {
      k.rod(0.018, 0.62, metal, [rx, ry + 0.22, s * 0.22], [s * 0.14, 0, 0.16], 5, 0.008);
      k.ball(0.045, THEME.glass, [rx - 0.05, ry + 0.52, s * 0.26], 0);
      k.box(0.55, 0.06, 0.06, metal, [0.04, kind === 'P' ? 0.42 : 0.36, s * (kind === 'L' ? 0.24 : 0.36)]);
    }
  } else if (owner === 2) {
    // Grand mât de fanion à l'arrière + gyrophare ambre sur le toit
    const rx = kind === 'L' ? -0.55 : kind === 'M' ? -0.56 : -0.76, ry = kind === 'P' ? 1.05 : 0.58;
    k.rod(0.025, 0.95, dark, [rx, ry + 0.44, -0.16], [0, 0, 0.14], 6);
    k.rod(0.08, 0.12, 0xff8a00, [kind === 'L' ? -0.22 : kind === 'M' ? 0.12 : 0.44, kind === 'L' ? 0.86 : kind === 'M' ? 0.8 : 1.05, 0], [0, 0, 0], 8);
  } else if (owner === 3) {
    // Tuyaux d'échappement géants en V chromés + pare-chocs à pointes
    const ex = kind === 'L' ? -0.56 : kind === 'M' ? -0.26 : 0.1, ey = kind === 'P' ? 1.08 : 0.72;
    for (const s of [-1, 1]) {
      k.rod(0.045, 0.56, metal, [ex, ey + 0.16, s * 0.26], [s * 0.36, 0, 0.28], 7);
      k.rod(0.055, 0.1, dark, [ex - 0.08, ey + 0.42, s * 0.35], [s * 0.36, 0, 0.28], 7);
    }
    const fx = kind === 'L' ? 0.76 : kind === 'M' ? 0.86 : 1.1;
    for (const z of [-0.22, 0, 0.22]) k.rod(0.055, 0.22, metal, [fx, 0.25, z], X, 5, 0);
  }
}

const MODELS = {
  /** Moto et son pilote. */
  B(c) {
    const k = new Kit(), { metal, dark, cream } = THEME;
    k.wheel(0.19, 0.15, -0.4, 0).wheel(0.19, 0.1, 0.42, 0);
    k.box(0.62, 0.14, 0.17, c, [0, 0.34, 0], { front: 0.7 }).box(0.24, 0.16, 0.2, metal, [-0.04, 0.22, 0]).box(0.26, 0.1, 0.14, dark, [-0.24, 0.45, 0]);
    for (const s of [-1, 1]) k.rod(0.025, 0.42, metal, [0.35, 0.36, s * 0.07], [0, 0, 0.42]).rod(0.035, 0.46, metal, [-0.32, 0.26, s * 0.13], [0, 0, 1.45]);
    k.rod(0.022, 0.42, dark, [0.24, 0.57, 0], [Math.PI / 2, 0, 0]);
    k.box(0.22, 0.34, 0.3, c, [-0.12, 0.64, 0], { top: 0.85, rot: [0, 0, -0.3] }).box(0.05, 0.2, 0.2, cream, [-0.25, 0.64, 0], { rot: [0, 0, -0.3] }).ball(0.13, c, [0, 0.9, 0], 1).box(0.05, 0.06, 0.17, cream, [0.1, 0.9, 0]);
    for (const s of [-1, 1]) k.rod(0.04, 0.34, c, [0.09, 0.66, s * 0.15], [0, 0, 1.15]).rod(0.045, 0.32, dark, [-0.02, 0.4, s * 0.13], [0, 0, 0.5]);
    return k.box(0.1, 0.16, 0.03, metal, [0.52, 0.2, 0.1]).box(0.1, 0.16, 0.03, metal, [0.52, 0.2, -0.1]);
  },
  /** Le Squelette : châssis nu et rouillé, moteur énorme, crâne à cornes. */
  L(c, owner = 0) {
    const k = new Kit(), { dark, cream } = THEME;
    k.rod(0.04, 0.72, dark, [-0.46, 0.27, 0], Z).rod(0.03, 0.64, dark, [0.5, 0.18, 0], Z);
    for (const s of SIDES) {
      k.rod(0.032, 1.25, RUST, [0, 0.24, s * 0.17], X, 6).rod(0.028, 0.5, cream, [-0.2, 0.5, s * 0.19], [0, 0, 0.08], 6).rod(0.028, 0.52, cream, [0.06, 0.52, s * 0.18], [0, 0, 0.85], 6).rod(0.024, 0.45, cream, [-0.42, 0.55, s * 0.17], [0, 0, -0.75], 6);
      k.rod(0.055, 0.03, LAMP, [0.74, 0.33, s * 0.15], X, 8).rod(0.065, 0.07, dark, [0.7, 0.33, s * 0.15], X, 8);
    }
    k.rod(0.028, 0.42, cream, [-0.22, 0.74, 0], Z, 6);
    k.box(0.5, 0.12, 0.34, c, [0.44, 0.31, 0], { front: 0.6, rot: [0.05, 0, -0.06] }).box(0.17, 0.03, 0.15, RUST, [0.42, 0.385, 0.05], { rot: [0.05, 0.3, -0.06] });
    k.box(0.5, 0.05, 0.36, RUST2, [-0.02, 0.24, 0]).box(0.34, 0.2, 0.04, c, [0, 0.36, -0.2], { rot: [0, 0, 0.1] }); patch(k, 0.02, 0.34, 0.2, 0.3, 0.17, c, 1, -0.12);
    engine(k, -0.5, 0.42, 3); driver(k, -0.08, 0.57, 0, c);
    k.box(0.36, 0.035, 0.46, c, [-0.1, 0.79, 0], { rot: [0.04, 0, -0.05] }).box(0.05, 0.2, 0.5, c, [-0.76, 0.42, 0], { rot: [0, 0, 0.2] }); for (const s of SIDES) k.box(0.34, 0.035, 0.22, c, [-0.46, 0.58, s * 0.38], { rot: [0, 0, s * 0.06] });
    skull(k, 0.68, 0.42, 0, 0.95); drum(k, -0.18, 0.3, 0.3, RUST2, X, 0.07, 0.24);
    addClanKit(k, 'L', owner, c);
    return k;
  },
  /** Le Rafistolé : pièces dépareillées, moteur à nu, tireur derrière une plaque. */
  M(c, owner = 0) {
    const k = new Kit(), { metal, dark, cream, ink } = THEME;
    k.box(1.35, 0.16, 0.6, RUST2, [0, 0.33, 0]).box(0.44, 0.34, 0.6, c, [0.08, 0.57, 0], { top: 0.8 }).box(0.36, 0.15, 0.6, ink, [0.09, 0.63, 0], { top: 0.93 });
    for (const z of [-0.18, -0.06, 0.06, 0.18]) k.rod(0.016, 0.22, metal, [0.29, 0.62, z], [0, 0, 0.25], 5);
    k.box(0.16, 0.03, 0.2, RUST, [0.05, 0.755, 0.08], { rot: [0.05, 0.2, 0] });
    patch(k, 0.06, 0.45, 0.32, 0.4, 0.24, RUST, 1, 0.05); patch(k, 0.06, 0.45, -0.32, 0.4, 0.24, c, -1);
    for (const s of SIDES) k.box(0.42, 0.1, 0.1, c, [0.47, 0.48, s * 0.3], { rot: [0, 0, s * 0.07 - 0.04] }).rod(0.07, 0.07, s > 0 ? LAMP : ink, [0.72, 0.43, s * 0.23], X, 8);
    engine(k, 0.5, 0.45, 3, 0.15);
    // benne en planches, tourelle derrière un bouclier
    k.box(0.6, 0.05, 0.56, c, [-0.42, 0.43, 0]).box(0.06, 0.26, 0.6, c, [-0.73, 0.56, 0], { rot: [0.05, 0, 0.08] }).box(0.07, 0.12, 0.16, RUST, [-0.735, 0.6, 0.12], { rot: [0.2, 0, 0.08] }); for (const s of SIDES) k.box(0.36, 0.04, 0.2, c, [-0.48, 0.56, s * 0.42]);
    for (const s of SIDES) { k.box(0.62, 0.11, 0.05, s > 0 ? c : CLOTH, [-0.42, 0.52, s * 0.29], { rot: [0, 0, s * 0.04] }).box(0.58, 0.09, 0.05, s > 0 ? RUST : c, [-0.43, 0.65, s * 0.29], { rot: [0, 0, -s * 0.05] }); }
    driver(k, -0.52, 0.86, 0, c, 1.05);
    k.rod(0.05, 0.3, dark, [-0.3, 0.6, 0], [0, 0, 0], 6);
    // pare-chocs tordu : rail et dents
    k.box(0.09, 0.15, 0.8, metal, [0.79, 0.3, 0], { rot: [0.07, 0.07, 0] });
    for (const [z, l] of [[-0.33, 0.24], [-0.12, 0.17], [0.1, 0.26], [0.32, 0.18]]) spike(k, cream, 0.83 + l / 2, 0.3 + z * -0.06, z, X, l, 0.06);
    drum(k, -0.34, 0.6, -0.14, RUST, [0, 0, 0], 0.08, 0.24);
    addClanKit(k, 'M', owner, c);
    return k;
  },
  /** Tourelle pivotante du Rafistolé (montée sur [-0.3, 0.6, 0]). */
  turretM() {
    const k = new Kit(), { metal, dark } = THEME;
    k.box(0.045, 0.3, 0.4, STEEL, [0.1, 0.26, 0], { rot: [0, 0, 0.18] }).box(0.05, 0.12, 0.14, RUST, [0.12, 0.3, 0.12], { rot: [0, 0, 0.18] });
    return k.rod(0.045, 0.66, dark, [0.32, 0.3, 0], X, 7).rod(0.07, 0.12, metal, [0.64, 0.3, 0], X, 7);
  },
  /** La Vieille Citerne : cuve rapiécée, passerelle, soc en poutrelles. */
  P(c, owner = 0) {
    const k = new Kit(), { metal, dark, cream, ink } = THEME;
    k.box(1.6, 0.13, 0.54, dark, [-0.06, 0.33, 0]).rod(0.37, 1.0, 0xd9c5a0, [-0.44, 0.74, 0], X, 14).rod(0.3, 1.1, RUST, [-0.44, 0.74, 0], X, 12);
    k.rod(0.39, 0.15, c, [-0.82, 0.74, 0], X, 14).rod(0.39, 0.09, RUST2, [-0.5, 0.74, 0], X, 14).rod(0.39, 0.2, c, [-0.12, 0.74, 0], X, 14);
    patch(k, -0.62, 0.8, 0.385, 0.3, 0.2, RUST, 1, 0.12); patch(k, -0.36, 0.64, 0.38, 0.22, 0.2, STEEL, 1, -0.1); patch(k, -0.5, 0.74, -0.39, 0.34, 0.24, RUST, -1, 0.08);
    k.box(0.8, 0.04, 0.2, TAN, [-0.44, 1.13, 0]).rod(0.13, 0.12, STEEL, [-0.68, 1.18, 0], [0, 0, 0], 8).rod(0.03, 0.26, dark, [-0.68, 1.27, 0], Z, 5);
    driver(k, -0.34, 1.35, 0, c); k.rod(0.035, 0.5, dark, [-0.02, 1.31, 0.02], X, 6).rod(0.24, 0.05, c, [-0.96, 0.74, 0], X, 12).box(0.04, 0.22, 0.32, RUST, [-0.17, 1.26, 0], { rot: [0, 0, 0.15] });
    k.box(0.44, 0.58, 0.66, c, [0.42, 0.7, 0], { top: 0.88 }).box(0.36, 0.17, 0.67, ink, [0.45, 0.82, 0], { top: 0.96 }).box(0.3, 0.3, 0.5, RUST2, [0.74, 0.54, 0]).box(0.24, 0.05, 0.42, c, [0.72, 0.72, 0.03], { rot: [0.08, 0, 0.12] });
    k.box(0.2, 0.05, 0.3, STEEL, [0.38, 1.0, 0.1], { rot: [0.05, 0.3, 0] }); patch(k, 0.4, 0.55, 0.35, 0.32, 0.22, RUST, 1, 0.06);
    for (const s of SIDES) { k.rod(0.055, 0.72, metal, [0.12, 1.02, s * 0.35], [s * 0.06, 0, 0.1], 8).rod(0.07, 0.14, dark, [0.08, 1.4, s * 0.37], [s * 0.06, 0, 0.25], 8).rod(0.075, 0.06, s > 0 ? LAMP : ink, [0.92, 0.6, s * 0.17], X, 8).rod(0.035, 0.7, STEEL, [-0.34, 0.42, s * 0.36], X, 6); }
    for (const s of SIDES) k.box(0.6, 0.11, 0.07, metal, [0.99, 0.24, s * 0.25], { rot: [0, s * 0.85, 0] }).box(0.52, 0.09, 0.07, RUST, [0.97, 0.42, s * 0.23], { rot: [0, s * 0.85, 0] });
    spike(k, cream, 1.27, 0.32, 0, X, 0.24, 0.09); skull(k, 1.02, 0.6, 0, 1.05);
    addClanKit(k, 'P', owner, c);
    return k;
  },
  /** Le Mastodonte : tracteur à étrave, puis deux remorques attelées par l'avant. */
  T(c) {
    const k = new Kit(), { metal, dark, glass, cream } = THEME;
    for (const x of [-0.62, -0.2]) for (const s of [-1, 1]) k.wheel(0.25, 0.24, x, s * 0.42);
    for (const s of [-1, 1]) k.wheel(0.25, 0.2, 0.52, s * 0.43);
    k.box(1.6, 0.16, 0.5, dark, [-0.05, 0.36, 0]).rod(0.17, 0.1, metal, [-0.6, 0.48, 0]);
    k.box(0.5, 0.74, 0.76, c, [0.02, 0.8, 0], { top: 0.9 }).box(0.4, 0.24, 0.78, glass, [0.07, 0.98, 0], { top: 0.96 }).box(0.56, 0.42, 0.62, c, [0.5, 0.62, 0], { front: 0.86, top: 0.94 }).box(0.06, 0.34, 0.5, metal, [0.79, 0.6, 0]);
    k.box(0.2, 0.1, 0.8, cream, [0.02, 1.2, 0]);
    for (const s of [-1, 1]) k.rod(0.06, 1.05, metal, [-0.3, 1.0, s * 0.34]).rod(0.08, 0.16, dark, [-0.3, 1.5, s * 0.34]).box(0.36, 0.44, 0.05, metal, [0.0, 0.62, s * 0.42], { rot: [0, 0, 0.08] });
    k.box(0.42, 0.42, 1.2, metal, [0.98, 0.3, 0], { front: 0.1, top: 0.75 });
    for (const z of [-0.42, -0.2, 0.2, 0.42]) k.rod(0.06, 0.3, cream, [0.98, 0.56, z], [0, 0, -0.9], 5, 0);
    return k;
  },
  U(c) {
    const k = new Kit(), { metal, dark, cream } = THEME;
    for (const x of [-0.56, -0.12]) for (const s of [-1, 1]) k.wheel(0.23, 0.22, x, s * 0.42);
    k.rod(0.05, 0.6, metal, [0.86, 0.36, 0], X).box(1.4, 0.2, 0.76, c, [-0.02, 0.48, 0]).box(1.2, 0.06, 0.64, dark, [-0.02, 0.6, 0]);
    for (const s of [-1, 1]) for (const x of [-0.5, 0, 0.5]) k.box(0.4, 0.26, 0.06, x ? metal : cream, [x, 0.7, s * 0.37], { rot: [0, 0, x * 0.1] });
    return k.rod(0.34, 0.16, metal, [0, 0.72, 0], [0, 0, 0], 12);
  },
  /** Tourelle double canon 360° du Mastodonte (montée sur [0, 0.72, 0]). */
  turretU(c) {
    const k = new Kit(), { metal, dark } = THEME;
    k.box(0.52, 0.32, 0.5, c, [-0.04, 0.23, 0], { front: 0.7, top: 0.8 });
    for (const s of [-1, 1]) k.rod(0.055, 0.8, dark, [0.48, 0.26, s * 0.12], X).rod(0.075, 0.12, metal, [0.86, 0.26, s * 0.12], X);
    return k.rod(0.12, 0.06, dark, [-0.1, 0.41, 0]);
  },
  C(c) {
    const k = new Kit(), { metal, dark, cream } = THEME;
    for (const x of [-0.56, -0.12]) for (const s of [-1, 1]) k.wheel(0.23, 0.22, x, s * 0.42);
    k.rod(0.05, 0.6, metal, [0.86, 0.36, 0], X).box(1.4, 0.14, 0.6, dark, [-0.02, 0.42, 0]);
    k.rod(0.4, 1.36, cream, [-0.02, 0.84, 0], X, 16);
    for (const x of [-0.58, 0, 0.56]) k.rod(0.42, 0.14, c, [x, 0.84, 0], X, 16);
    k.rod(0.14, 0.12, metal, [-0.28, 1.27, 0]).rod(0.14, 0.12, metal, [0.28, 1.27, 0]).box(1.1, 0.04, 0.1, metal, [0, 1.25, 0.2]);
    for (const s of [-1, 1]) k.rod(0.06, 0.26, metal, [-0.76, 0.84, s * 0.2], [0, 0, Math.PI / 2], 5, 0);
    return k;
  },
  E() {
    const k = new Kit(), { wreck, dark, metal } = THEME;
    return k.box(0.9, 0.24, 0.5, wreck, [0, 0.22, 0], { front: 0.7, rot: [0.12, 0.3, 0.1] }).box(0.4, 0.26, 0.42, dark, [-0.05, 0.44, 0.03], { top: 0.6, rot: [0, 0.3, 0.18] })
      .rod(0.2, 0.16, THEME.tyre, [0.42, 0.1, 0.42], [0.2, 0, 0.1], 12).rod(0.2, 0.16, THEME.tyre, [-0.45, 0.2, -0.32], [1.3, 0, 0.3], 12).rod(0.03, 0.5, metal, [0.25, 0.5, -0.1], [0.5, 0, 0.7]);
  },
  drone(c) {
    const k = new Kit(), { dark, glass } = THEME;
    k.box(0.44, 0.2, 0.32, c, [0, 0, 0], { front: 0.7, top: 0.75 }).ball(0.08, glass, [0.2, -0.02, 0], 1).rod(0.035, 0.34, dark, [0.24, -0.13, 0], X);
    for (const a of [1, 3, 5, 7]) k.rod(0.03, 0.5, dark, [Math.cos(a * Math.PI / 4) * 0.3, 0.03, Math.sin(a * Math.PI / 4) * 0.3], [0, -a * Math.PI / 4, -Math.PI / 2]).rod(0.06, 0.12, dark, [Math.cos(a * Math.PI / 4) * 0.52, 0.06, Math.sin(a * Math.PI / 4) * 0.52]);
    return k;
  },
  rock() {
    const g = new T.IcosahedronGeometry(0.78, 1), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), s = 0.82 + 0.36 * hash(Math.round(x * 50), Math.round(y * 50), Math.round(z * 50)); P.setXYZ(i, x * s, Math.max(-0.05, y * s * 0.95), z * s); }
    return new Kit().add(g, 0xffffff, [0, 0, 0], [0, 0, 0], 1);
  },
  cactus() {
    const g = THEME.cactus, k = new Kit().rod(0.17, 1.5, g, [0, 0.75, 0], [0, 0, 0], 8, 0.14);
    return k.rod(0.1, 0.4, g, [0.28, 0.7, 0], X).rod(0.1, 0.5, g, [0.45, 0.93, 0]).rod(0.09, 0.32, g, [-0.24, 0.95, 0], X).rod(0.09, 0.4, g, [-0.37, 1.12, 0]);
  },
  wheel() { return tyre(STEEL); },
  wheelRust() { return tyre(RUST); },
  wheelSpiked() {
    const k = tyre(STEEL);
    for (const s of [-1, 1]) k.rod(0.055, 0.2, THEME.metal, [0, 0, s * 0.16], [s * Math.PI / 2, 0, 0], 5, 0);
    return k;
  },
  scrap() {
    return new Kit().box(0.46, 0.07, 0.32, THEME.metal, [0, 0, 0], { front: 0.65, rot: [0.2, 0.3, 0.15] }).box(0.26, 0.08, 0.2, THEME.dark, [0.1, 0.04, 0.04], { rot: [0, 0.5, -0.2] });
  },
  /* Décors thématiques par plateau (#3) */
  barrier() {
    const k = new Kit();
    for (const z of [-0.55, 0.55]) k.box(0.14, 0.85, 0.14, THEME.dark, [0, 0.42, z]);
    k.box(0.12, 0.28, 1.45, 0xff7a00, [0, 0.68, 0]);
    for (const z of [-0.4, 0, 0.4]) k.box(0.14, 0.29, 0.18, 0xfff4dc, [0, 0.68, z]);
    return k;
  },
  cone() {
    return new Kit().box(0.38, 0.06, 0.38, THEME.dark, [0, 0.03, 0]).rod(0.17, 0.55, 0xff6200, [0, 0.32, 0], [0, 0, 0], 7, 0.04).rod(0.11, 0.11, 0xfff4dc, [0, 0.38, 0], [0, 0, 0], 7, 0.085);
  },
  pillar() {
    return new Kit().box(0.9, 2.3, 0.9, 0x8f828a, [0, 1.0, 0], { top: 0.85 }).box(1.5, 0.42, 1.1, 0x736972, [0.25, 2.1, 0], { rot: [0.1, 0.15, -0.22] }).rod(0.05, 0.7, THEME.rock[0], [0.85, 2.1, 0.25], [0, 0, -1.1]);
  },
  crane() {
    return new Kit().box(0.85, 0.65, 0.85, 0xc86e28, [0, 0.32, 0]).box(0.24, 2.6, 0.24, 0xa85522, [0.35, 1.5, 0], { rot: [0, 0, -0.42] }).rod(0.03, 1.1, THEME.dark, [0.9, 1.95, 0]).box(0.45, 0.32, 0.45, THEME.metal, [0.9, 1.3, 0]);
  },
  reed() {
    const k = new Kit();
    for (const [x, z, h] of [[0, 0, 1.4], [0.22, 0.18, 1.15], [-0.2, 0.15, 1.25], [0.12, -0.22, 1.05]]) {
      k.rod(0.035, h, 0x5c7c34, [x, h / 2, z], [(x - z) * 0.4, 0, z * 0.5], 5).rod(0.07, 0.26, 0x5a3520, [x, h - 0.16, z], [0, 0, 0], 6);
    }
    return k;
  },
  drum() {
    return new Kit().rod(0.32, 0.88, 0xc84528, [0, 0.44, 0], [0, 0, 0], 10).rod(0.34, 0.07, THEME.dark, [0, 0.24, 0], [0, 0, 0], 10).rod(0.34, 0.07, THEME.dark, [0, 0.64, 0], [0, 0, 0], 10);
  },
  signpost() {
    return new Kit().rod(0.07, 1.9, THEME.metal, [0, 0.95, 0], [0, 0, 0.12], 6).box(0.1, 0.72, 1.1, 0xf7c21c, [0.1, 1.65, 0], { rot: [0.08, 0, 0.12] }).box(0.12, 0.12, 0.8, THEME.ink, [0.12, 1.65, 0], { rot: [0.08, 0, 0.12] });
  },
};

const gradient = (() => { const t = new T.DataTexture(new Uint8Array([150, 215, 255]), 3, 1, T.RedFormat); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; })();
const toon = o => new T.MeshToonMaterial({ gradientMap: gradient, ...o });
const outline = w => new T.ShaderMaterial({
  side: T.BackSide, uniforms: { w: { value: w }, c: { value: new T.Color(THEME.ink) } },
  vertexShader: 'attribute vec3 push; uniform float w; void main(){ vec4 p = vec4(position + push * w, 1.0);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\ngl_Position = projectionMatrix * modelViewMatrix * p; }',
  fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0); }',
});
const MAT = {
  done: toon({ vertexColors: true, color: 0xaaa3aa }),
  paint: toon({ vertexColors: true }), faded: toon({ vertexColors: true, color: 0x8a7f86 }), dead: toon({ vertexColors: true, color: 0x6b636b }),
  line: outline(0.045), rockline: outline(0.05),
  flameOut: new T.MeshBasicMaterial({ color: 0xff8a1f, transparent: true, opacity: 0.92 }),
  flameIn: new T.MeshBasicMaterial({ color: 0xfff7b8, transparent: true, opacity: 0.95 }),
  flameTurbo: new T.MeshBasicMaterial({ color: 0x56d8ff, transparent: true, opacity: 0.92 }),
  beam: new T.MeshBasicMaterial({ color: 0xfff1b8, transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide }),
  lamp: new T.MeshBasicMaterial({ color: 0xfff8d6 }),
  laser: new T.MeshBasicMaterial({ color: 0xff2b1f, transparent: true, opacity: 0.55, depthWrite: false }),
  vulture: new T.MeshBasicMaterial({ color: THEME.ink, side: T.DoubleSide }),
  tumble: toon({ color: 0x8d5b32 }),
  flag: new T.MeshBasicMaterial({ color: 0xf7c21c, side: T.DoubleSide }),
  dangerBorder: new T.MeshBasicMaterial({ color: 0xff2b1f, transparent: true, opacity: 0.65, depthWrite: false }),
  sandStreak: new T.MeshBasicMaterial({ color: 0xffd29a, transparent: true, opacity: 0.36, depthWrite: false }),
  shieldDome: new T.MeshBasicMaterial({ color: 0x4aa3ff, transparent: true, opacity: 0.24, wireframe: false, depthWrite: false, side: T.DoubleSide }),
  shieldRing: new T.MeshBasicMaterial({ color: 0x8be2ff, transparent: true, opacity: 0.72, depthWrite: false }),
  hitch: toon({ color: 0x6f687a }),
  rocket: toon({ color: 0xe8412e }),
  acidGlow: new T.MeshBasicMaterial({ color: 0xb6e02c, transparent: true, opacity: 0.42, depthWrite: false }),
  harpoonBar: new T.MeshBasicMaterial({ color: 0xd8dce8 }),
  harpoonHead: toon({ color: 0xffd21f }),
  dangerSlab: toon({ color: 0x2b1822 }),
  acidPuff: [0xb6e02c, 0x8fae1f, 0xdcf774],
};
const shapes = {}, SCALE = { B: 0.56, L: 0.54, M: 0.76, P: 0.94, E: 0.78, T: 0.94, U: 0.84, C: 0.84, drone: 0.82 };
const shape = (kind, owner = 0) => shapes[kind + ':' + owner] || (shapes[kind + ':' + owner] = MODELS[kind](THEME.players[owner], owner).geometry());

/* ---------- géométries partagées pour effets spéciaux ---------- */
const FXGEO = {
  flame: new T.ConeGeometry(0.11, 0.58, 6).rotateZ(Math.PI / 2).translate(-0.29, 0, 0),
  beam: new T.ConeGeometry(0.55, 2.7, 10, 1, true).rotateZ(Math.PI / 2).translate(1.35, 0, 0),
  lamp: new T.SphereGeometry(0.065, 6, 6),
  laser: new T.CylinderGeometry(0.025, 0.06, 1, 6, 1, true).translate(0, -0.5, 0),
  track: new T.PlaneGeometry(0.42, 0.14).rotateX(-Math.PI / 2),
  wing: (() => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, -0.35, 0.04, 0.18, -0.22, 0, 0.58, 0.16, 0, 0.24], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g; })(),
  tumble: new T.IcosahedronGeometry(0.32, 0),
  crater: new T.PlaneGeometry(1.55, 1.55).rotateX(-Math.PI / 2),
  scorch: new T.PlaneGeometry(0.68, 0.54).rotateX(-Math.PI / 2),
  acidRing: new T.RingGeometry(0.36, 0.78, 18).rotateX(-Math.PI / 2),
  shockwave: new T.RingGeometry(0.68, 1.0, 26).rotateX(-Math.PI / 2),
  harpoonBar: new T.BoxGeometry(1, 0.05, 0.05),
  harpoonHead: new T.ConeGeometry(0.16, 0.42, 4).rotateZ(-Math.PI / 2),
  shrapnel: new T.OctahedronGeometry(0.2, 0),
  flag: (() => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 0.16, 0, 0, -0.16, 0, -0.52, 0.02, 0, -0.34, -0.14, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); g.computeVertexNormals(); return g; })(),
  chevron: (() => { const s = new T.Shape(); s.moveTo(0.32, 0); s.lineTo(-0.18, 0.28); s.lineTo(-0.04, 0); s.lineTo(-0.18, -0.28); s.closePath(); return new T.ShapeGeometry(s).rotateX(-Math.PI / 2); })(),
  streak: new T.BoxGeometry(1.6, 0.045, 0.045),
  dome: new T.SphereGeometry(0.92, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
  domeRing: new T.TorusGeometry(0.92, 0.045, 6, 20).rotateX(Math.PI / 2),
  hitch: new T.BoxGeometry(1, 0.1, 0.14),
  rocket: new T.CylinderGeometry(0.06, 0.12, 0.56, 7).rotateZ(-Math.PI / 2),
};

/* ---------- sprites BD : badges, onomatopées, étoiles, clé à molette, cratère, crâne ---------- */
const labels = {}, comics = {};
/** Flammes dessinées à l'encre, en six images qui bouclent. Elles servent aux brasiers et aux véhicules en feu. */
const FLAMES = 6, fireMats = [];
function fireMat(i) {
  i = ((i % FLAMES) + FLAMES) % FLAMES;
  if (fireMats[i]) return fireMats[i];
  const c = document.createElement('canvas'), g = c.getContext('2d'), a = i / FLAMES * Math.PI * 2; c.width = 160; c.height = 192; g.lineJoin = 'round';
  // trois langues : pointe gauche, grande pointe, pointe droite ; chacune ondule à son rythme
  const l = [30 + 5 * Math.sin(a), 78 + 13 * Math.cos(a)], m = [80 + 11 * Math.sin(a + 1), 16 + 8 * Math.cos(a + 2)], n = [128 + 5 * Math.sin(a + 3), 64 + 14 * Math.cos(a + 4)];
  const body = new Path2D(`M80 180C38 180 14 158 16 126C17 108 32 100 ${l}C40 92 46 100 50 108C52 78 ${m[0] - 22} 58 ${m}C${m[0] + 6} 48 108 66 106 100C114 94 122 84 ${n}C132 88 146 104 145 128C144 160 122 180 80 180Z`);
  const lick = (k, color) => { g.save(); g.translate(80 + 3 * Math.sin(a + k * 5), 176); g.scale(k, k * (0.95 + 0.07 * Math.sin(a + k * 9))); g.translate(-80, -180); g.fillStyle = color; g.fill(body); g.restore(); };
  g.lineWidth = 13; g.strokeStyle = '#17121f'; g.stroke(body); g.fillStyle = '#e8321c'; g.fill(body);
  lick(0.8, '#ff7a14'); lick(0.56, '#ffc21f'); lick(0.32, '#fff3b0');
  // une flammèche se détache et monte
  const u = (i + 0.5) / FLAMES, y = 62 - 48 * u, q = 9 * (1 - u * 0.6); g.beginPath(); g.ellipse(128 - 8 * u, y, q * 0.7, q, 0.2, 0, 7); g.lineWidth = 7; g.stroke(); g.fillStyle = '#ff9d1f'; g.fill();
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
  return (fireMats[i] = new T.SpriteMaterial({ map: t, transparent: true, alphaTest: 0.35 }));
}
/** Une flamme posée sur sa base, toujours face à la caméra. */
function flame(size, i = 0) { const s = new T.Sprite(fireMat(i)); s.center.set(0.5, 0.07); s.scale.set(size * 0.83, size, 1); return s; }
/** Nappe de brume pâle aux bords fondus, posée à plat sur les cases pas encore découvertes. */
function mistMat() {
  if (shapes.mist) return shapes.mist;
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 256;
  const blob = (x, y, rad, color, a) => { const f = g.createRadialGradient(x, y, 0, x, y, rad); f.addColorStop(0, `rgba(${color},${a})`); f.addColorStop(0.55, `rgba(${color},${a * 0.75})`); f.addColorStop(1, `rgba(${color},0)`); g.fillStyle = f; g.fillRect(0, 0, 256, 256); };
  for (let i = 0; i < 7; i++) { const a = i * 0.9, d = 46 + 14 * hash(i, 21); blob(128 + d * Math.cos(a), 132 + d * Math.sin(a), 62, '222,216,220', 0.3); }   // voile
  for (const [x, y, rad] of [[100, 118, 58], [156, 108, 50], [138, 150, 46], [84, 150, 34], [186, 138, 32]]) blob(x, y, rad, '250,247,244', 0.5);   // volutes
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
  return (shapes.mist = new T.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.8, depthWrite: false }));
}
/** Ornière en sol meuble : fond creusé, crampons marqués, bourrelet clair de chaque côté. Teintée selon le terrain (RUT). */
const RUT = { s: 0xe2d8d6, '.': 0xffe9b4, '*': 0xffe9b4, '~': 0xcf9868, x: 0xdcf26e };
function rutMat() {
  if (shapes.rut) return shapes.rut;
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 128; c.height = 64;
  const band = (y, h, color) => { g.fillStyle = color; g.fillRect(0, y, 128, h); };
  band(2, 60, '#ffffff'); band(11, 42, '#a87a55'); band(11, 7, '#7c5236'); band(18, 31, '#bd8e62');
  g.strokeStyle = '#8a6040'; g.lineWidth = 9;
  for (let x = -32; x < 150; x += 42.667) { g.beginPath(); g.moveTo(x, 18); g.lineTo(x + 18, 33); g.lineTo(x, 49); g.stroke(); }
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4;
  return (shapes.rut = new T.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.85, depthWrite: false }));
}
/** Sable noirci et braises, au pied d'un brasier. */
function scorchMat() {
  if (shapes.scorch) return shapes.scorch;
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 256; g.translate(128, 128);
  const blot = (rad, rough, color, seed) => { g.beginPath(); for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, d = rad * (1 - rough * hash(i, seed)); g.lineTo(d * Math.cos(a), d * Math.sin(a)); } g.closePath(); g.fillStyle = color; g.fill(); };
  blot(118, 0.3, '#c98a45', 1); blot(100, 0.32, '#6b3a26', 2); blot(80, 0.3, '#2c1a20', 3);
  for (let i = 0; i < 22; i++) { const a = i * 2.4, d = 22 + 62 * hash(i, 5); g.beginPath(); g.arc(d * Math.cos(a), d * Math.sin(a), 3 + 5 * hash(i, 6), 0, 7); g.fillStyle = i % 3 ? '#ff6a14' : '#ffc21f'; g.fill(); }
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
  return (shapes.scorch = new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
}
function label(text, bg, fg) {
  const key = text + bg + fg;
  if (!labels[key]) {
    const c = document.createElement('canvas'), n = text.length > 4 ? 290 : text.length > 2 || text === '**' ? 200 : 128; c.width = n; c.height = 128;
    const g = c.getContext('2d'); g.lineWidth = 9; g.strokeStyle = '#17121f'; g.fillStyle = bg;
    g.beginPath(); g.arc(64, 64, 54, Math.PI / 2, Math.PI * 1.5); g.arc(n - 64, 64, 54, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = fg;
    if (text[0] === '*') for (let k = 0; k < text.length; k++) { const x = n / 2 + (k - (text.length - 1) / 2) * 62; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, q = i % 2 ? 15 : 34; g.lineTo(x + q * Math.cos(a), 64 + q * Math.sin(a)); } g.fill(); }
    else { g.font = '900 ' + (text.length > 2 ? 66 : 74) + 'px "Barlow Semi Condensed","Arial Narrow",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, n / 2, 68); }
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
    labels[key] = { mat: new T.SpriteMaterial({ map: t, depthTest: false, transparent: true }), k: n / 128 };
  }
  const s = new T.Sprite(labels[key].mat); s.scale.set(0.62 * labels[key].k, 0.62, 1); s.renderOrder = 10; return s;
}

function comicTex(text, bg, fg) {
  const key = text + '|' + bg + '|' + fg;
  if (!comics[key]) {
    const c = document.createElement('canvas'); c.width = 360; c.height = 200;
    const g = c.getContext('2d'), cx = 180, cy = 100;
    const star = (ox, oy, fill, stroke) => {
      g.beginPath();
      const pts = 16;
      for (let i = 0; i < pts; i++) {
        const a = (i / pts) * Math.PI * 2 - 0.12;
        const rx = i % 2 ? 114 : 166, ry = i % 2 ? 54 : 86;
        const x = cx + ox + Math.cos(a) * rx, y = cy + oy + Math.sin(a) * ry;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.closePath();
      if (fill) { g.fillStyle = fill; g.fill(); }
      if (stroke) { g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = stroke; g.stroke(); }
    };
    star(7, 8, '#17121f', null);
    star(0, 0, bg, '#17121f');
    g.save(); g.translate(cx, cy + 4); g.rotate(-0.07);
    g.font = '400 ' + (text.length > 7 ? 42 : text.length > 5 ? 50 : 58) + 'px "Bowlby One",Impact,"Arial Black",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = fg === '#17121f' ? '#fff' : '#17121f'; g.strokeText(text, 0, 0);   // lettres encre : contour blanc, sinon illisibles
    g.fillStyle = fg; g.fillText(text, 0, 0);
    g.restore();
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
    comics[key] = t;
  }
  return comics[key];
}

/** Le dé affecté à un véhicule, posé à côté de lui jusqu'à la fin de la manche. */
function dieTex(n, owner, done) {
  const key = 'die:' + n + owner + done;
  if (!comics[key]) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), hex = v => '#' + v.toString(16).padStart(6, '0');
    g.globalAlpha = done ? 0.85 : 1; g.lineWidth = 10; g.strokeStyle = '#17121f'; g.fillStyle = done ? '#cfc8cf' : hex(THEME.players[owner]);
    g.beginPath(); g.roundRect(10, 10, 108, 108, 22); g.fill(); g.stroke();
    g.fillStyle = done || owner === 2 ? '#17121f' : '#fff';
    for (const k of { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[n]) { g.beginPath(); g.arc(36 + (k % 3) * 28, 36 + Math.floor(k / 3) * 28, 10.5, 0, 7); g.fill(); }
    comics[key] = new T.CanvasTexture(c); comics[key].encoding = T.sRGBEncoding;
  }
  return comics[key];
}
function iconTex(kind) {
  const key = 'ico:' + kind;
  if (!comics[key]) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    if (kind === 'star') {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 22 : 52;
        i ? g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r) : g.moveTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
      }
      g.closePath(); g.fillStyle = '#ffe04a'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#17121f'; g.stroke();
    } else if (kind === 'shield') {
      const p = new Path2D('M64 10l44 14v34c0 30-20 50-44 60-24-10-44-30-44-60V24z');
      g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = '#17121f'; g.stroke(p); g.fillStyle = '#4aa3ff'; g.fill(p);
    } else if (kind === 'fire' || kind === 'acid') {
      const p = new Path2D(kind === 'fire' ? 'M64 8c6 26 40 36 40 70a40 40 0 0 1-80 0c0-20 13-27 16-44 10 6 14 14 14 22 9-13 13-30 10-48z' : 'M64 8c22 34 38 52 38 76a38 38 0 0 1-76 0c0-24 16-42 38-76z');
      g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = '#17121f'; g.stroke(p); g.fillStyle = kind === 'fire' ? '#ff6a14' : '#b6e02c'; g.fill(p);
      g.fillStyle = kind === 'fire' ? '#ffe04a' : '#ffffffb0'; g.beginPath(); g.ellipse(kind === 'fire' ? 64 : 50, 88, kind === 'fire' ? 17 : 8, kind === 'fire' ? 20 : 14, 0, 0, 7); g.fill();
    } else if (kind === 'wrench') {
      g.save(); g.translate(64, 64); g.rotate(-Math.PI / 4);
      g.fillStyle = '#a8f4ff'; g.strokeStyle = '#17121f'; g.lineWidth = 8; g.lineJoin = 'round';
      g.beginPath(); g.roundRect(-14, -44, 28, 88, 10); g.fill(); g.stroke();
      g.beginPath(); g.arc(0, -40, 26, 0.35 * Math.PI, 2.65 * Math.PI); g.fill(); g.stroke();
      g.fillStyle = '#17121f'; g.fillRect(-9, -62, 18, 22);
      g.restore();
    } else if (kind === 'skull') {
      g.fillStyle = '#ff2b1f'; g.strokeStyle = '#17121f'; g.lineWidth = 8;
      g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#fff4dc';
      g.beginPath(); g.arc(64, 54, 28, Math.PI, 0); g.lineTo(86, 86); g.lineTo(42, 86); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#17121f';
      g.beginPath(); g.arc(53, 56, 7, 0, 7); g.arc(75, 56, 7, 0, 7); g.fill();
      g.fillRect(54, 72, 5, 12); g.fillRect(62, 72, 5, 12); g.fillRect(70, 72, 5, 12);
    } else if (kind === 'reticle') {
      g.strokeStyle = '#ff2b1f'; g.lineWidth = 8;
      g.beginPath(); g.arc(64, 64, 46, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#17121f'; g.lineWidth = 4;
      g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#ff2b1f'; g.lineWidth = 7;
      for (const [x1, y1, x2, y2] of [[64, 6, 64, 30], [64, 98, 64, 122], [6, 64, 30, 64], [98, 64, 122, 64]]) {
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      }
    } else if (kind === 'upg' || kind === 'upgUsed') {
      g.fillStyle = kind === 'upgUsed' ? '#8d8179' : '#ffd21f'; g.strokeStyle = '#17121f'; g.lineWidth = 9;
      g.beginPath(); g.arc(64, 64, 48, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 14 : 30;
        i ? g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r) : g.moveTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
      }
      g.closePath(); g.fillStyle = kind === 'upgUsed' ? '#cfc8cf' : '#fff4dc'; g.fill(); g.lineWidth = 5; g.stroke();
    } else if (kind === 'crater') {
      const grad = g.createRadialGradient(64, 64, 8, 64, 64, 58);
      grad.addColorStop(0, 'rgba(23,18,31,0.92)');
      grad.addColorStop(0.55, 'rgba(42,26,34,0.72)');
      grad.addColorStop(0.78, 'rgba(92,48,32,0.35)');
      grad.addColorStop(1, 'rgba(23,18,31,0)');
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
      g.strokeStyle = 'rgba(23,18,31,0.8)'; g.lineWidth = 3;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + 0.15;
        g.beginPath(); g.moveTo(64 + Math.cos(a) * 18, 64 + Math.sin(a) * 18);
        g.lineTo(64 + Math.cos(a) * (44 + (i % 3) * 6), 64 + Math.sin(a) * (44 + (i % 3) * 6)); g.stroke();
      }
    }
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
    comics[key] = t;
  }
  return comics[key];
}

/** Texture hexagonale pleine pour les cases de danger caché : masque totalement le terrain en dessous. */
function dangerTileTex(behind) {
  const key = 'dangerHex:' + (behind ? 1 : 0);
  if (!comics[key]) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'), cx = 128, cy = 128, R = 122;
    const hexPath = r => {
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + i * Math.PI / 3;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.closePath();
    };
    hexPath(R); g.fillStyle = '#f8e2b2'; g.fill();
    g.save(); g.clip();
    // Légères hachures BD diagonales façon tôle peinte
    g.strokeStyle = 'rgba(227,21,27,0.12)'; g.lineWidth = 10;
    for (let d = -260; d < 520; d += 28) { g.beginPath(); g.moveTo(d, 0); g.lineTo(d - 256, 256); g.stroke(); }
    g.restore();
    // Bordure extérieure encre + liseré rouge de danger en pointillés
    hexPath(R - 4); g.lineWidth = 12; g.strokeStyle = '#17121f'; g.stroke();
    hexPath(R - 17); g.save(); g.setLineDash([18, 10]); g.lineWidth = 7; g.strokeStyle = '#e3151b'; g.stroke(); g.restore();
    // Grand triangle rouge de danger centré et orienté vers la caméra
    g.save(); g.translate(cx, cy); if (behind) g.rotate(Math.PI / 2);
    const tri = (r, oy) => {
      g.beginPath();
      g.moveTo(0, oy - r); g.lineTo(r * 0.94, oy + r * 0.68); g.lineTo(-r * 0.94, oy + r * 0.68);
      g.closePath();
    };
    g.lineJoin = 'round';
    tri(78, 8); g.fillStyle = '#e3151b'; g.fill(); g.lineWidth = 11; g.strokeStyle = '#17121f'; g.stroke();
    tri(49, 10); g.fillStyle = '#fff9eb'; g.fill();
    // Point d'exclamation BD bien lisible
    g.fillStyle = '#17121f';
    g.beginPath(); g.moveTo(-10, -24); g.lineTo(10, -24); g.lineTo(6, 17); g.lineTo(-6, 17); g.closePath(); g.fill();
    g.beginPath(); g.arc(0, 31, 8.5, 0, Math.PI * 2); g.fill();
    g.restore();
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
    comics[key] = new T.MeshBasicMaterial({ map: t });
  }
  return comics[key];
}

function model(kind, owner) {
  const g = new T.Group(), geo = shape(kind, owner), body = new T.Mesh(geo, MAT.paint), edge = new T.Mesh(geo, MAT.line);
  body.castShadow = true;
  const chassis = new T.Group(); chassis.add(body, edge); g.add(chassis);
  g.scale.setScalar(SCALE[kind]); g.body = body; g.edge = edge; g.chassis = chassis;

  if (kind === 'M' || kind === 'U') {
    const tgeo = shape(kind === 'M' ? 'turretM' : 'turretU', owner);
    const turret = new T.Group(), gun = new T.Group();
    const tb = new T.Mesh(tgeo, MAT.paint), te = new T.Mesh(tgeo, MAT.line);
    tb.castShadow = true; gun.add(tb, te); turret.add(gun);
    turret.position.set(kind === 'M' ? -0.3 : 0, kind === 'M' ? 0.6 : 0.72, 0);
    chassis.add(turret);
    g.turret = turret; g.turretGun = gun; g.turretBody = tb;
  }

  if (kind === 'L' || kind === 'M' || kind === 'P') {
    // Roues séparées qui tournent et braquent (#4) + pics pour le clan Violet (#2)
    const fit = FIT[kind];
    g.wheels = [];
    for (const [wx, wy, wz, wr, ww, front] of WHEEL_SPEC[kind]) {
      const wgeo = shape(owner === 3 ? 'wheelSpiked' : wx * wz > 0 ? 'wheelRust' : 'wheel', 0);
      const pivot = new T.Group(); pivot.position.set(wx, wy, wz);
      const spin = new T.Group();
      const wm = new T.Mesh(wgeo, MAT.paint), we = new T.Mesh(wgeo, MAT.line);
      wm.castShadow = true; spin.add(wm, we);
      spin.scale.set(wr / 0.24, wr / 0.24, ww / 0.18);
      pivot.add(spin); g.add(pivot);
      g.wheels.push({ pivot, spin, front, r: wr });
    }
    // Fanion flottant au vent pour le clan Jaune (#2)
    if (owner === 2) {
      const rx = kind === 'L' ? -0.58 : kind === 'M' ? -0.59 : -0.79, ry = kind === 'P' ? 1.85 : 1.38;
      const flg = new T.Mesh(FXGEO.flag, MAT.flag); flg.position.set(rx, ry, -0.16);
      chassis.add(flg); g.flag = flg;
    }
    // Flammes d'échappement (#6, #8 Turbo)
    const pipes = fit.pipes;
    const fl = new T.Group(); fl.visible = false;
    for (const [x, y, z] of pipes) {
      const f = new T.Group(); f.position.set(x, y, z);
      const out = new T.Mesh(FXGEO.flame, MAT.flameOut), inn = new T.Mesh(FXGEO.flame, MAT.flameIn);
      inn.scale.set(0.65, 0.55, 0.55); f.add(out, inn); f.out = out;
      f.rotation.z = kind === 'P' ? -Math.PI / 2.2 : -0.5;
      fl.add(f);
    }
    chassis.add(fl); g.flames = fl;
    // Phares avant (#6, #19 coucher de soleil)
    const [frontX, lampY, lampZ] = fit.lamp;
    const lg = new T.Group(); lg.visible = false;
    for (const s of [-1, 1]) {
      const lm = new T.Mesh(FXGEO.lamp, MAT.lamp); lm.position.set(frontX, lampY, s * lampZ);
      const bm = new T.Mesh(FXGEO.beam, MAT.beam); bm.position.set(frontX, lampY - 0.05, s * lampZ); bm.rotation.z = -0.06; bm.renderOrder = 4;
      lg.add(lm, bm);
    }
    chassis.add(lg); g.lights = lg;
    // Flammes de capot : petites sur un véhicule hors service (#14), grandes s'il est en feu
    const hf = flame(0.5);
    hf.position.set(fit.hood[0], fit.hood[1], 0); hf.visible = false;
    chassis.add(hf); g.hoodFire = hf;
    // Étoiles qui tournent sur « Sonné » (#13)
    const st = new T.Group(); st.visible = false; st.position.y = fit.icons;
    const smat = new T.SpriteMaterial({ map: iconTex('star'), depthTest: false, transparent: true });
    for (let i = 0; i < 3; i++) {
      const sp = new T.Sprite(smat); sp.scale.setScalar(0.32); sp.renderOrder = 12;
      const a = (i / 3) * Math.PI * 2; sp.position.set(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45);
      st.add(sp);
    }
    chassis.add(st); g.stars = st;
    // Clé à molette BD sur « Réparation » (#8)
    const wr = new T.Sprite(new T.SpriteMaterial({ map: iconTex('wrench'), depthTest: false, transparent: true }));
    wr.scale.setScalar(0.55); wr.position.set(0, fit.icons, 0); wr.renderOrder = 12; wr.visible = false;
    chassis.add(wr); g.wrench = wr;
    // Tête de mort BD si menacé par l'effondrement du plateau arrière (#9)
    const sk = new T.Sprite(new T.SpriteMaterial({ map: iconTex('skull'), depthTest: false, transparent: true }));
    sk.scale.setScalar(0.52); sk.position.set(0.32, fit.icons + 0.15, 0); sk.renderOrder = 13; sk.visible = false;
    chassis.add(sk); g.skull = sk;
  } else if (kind === 'B' || kind === 'T' || kind === 'U' || kind === 'C') {
    const pipes = kind === 'B' ? [[-0.55, 0.28, -0.14], [-0.55, 0.28, 0.14]] : kind === 'T' ? [[-0.3, 1.58, -0.34], [-0.3, 1.58, 0.34]] : [];
    if (pipes.length) {
      const fl = new T.Group(); fl.visible = false;
      for (const [x, y, z] of pipes) {
        const f = new T.Group(); f.position.set(x, y, z);
        const out = new T.Mesh(FXGEO.flame, MAT.flameOut), inn = new T.Mesh(FXGEO.flame, MAT.flameIn);
        inn.scale.set(0.65, 0.55, 0.55); f.add(out, inn); f.out = out;
        f.rotation.z = kind === 'T' ? -Math.PI / 2.15 : -0.15;
        if (kind === 'B') f.scale.setScalar(0.68);
        fl.add(f);
      }
      chassis.add(fl); g.flames = fl;
    }
    if (kind === 'T' || kind === 'B') {
      const lg = new T.Group(); lg.visible = false;
      const zs = kind === 'B' ? [0] : [-0.25, 0.25], fx = kind === 'B' ? 0.52 : 0.82, fy = kind === 'B' ? 0.48 : 0.58;
      for (const z of zs) {
        const lm = new T.Mesh(FXGEO.lamp, MAT.lamp); lm.position.set(fx, fy, z);
        const bm = new T.Mesh(FXGEO.beam, MAT.beam); bm.position.set(fx, fy - 0.04, z); bm.rotation.z = -0.06; bm.renderOrder = 4;
        if (kind === 'B') bm.scale.setScalar(0.7);
        lg.add(lm, bm);
      }
      chassis.add(lg); g.lights = lg;
      const hf = flame(0.5);
      hf.position.set(kind === 'T' ? 0.55 : 0.05, kind === 'T' ? 0.92 : 0.52, 0); hf.visible = false;
      chassis.add(hf); g.hoodFire = hf;
    }
    const sk = new T.Sprite(new T.SpriteMaterial({ map: iconTex('skull'), depthTest: false, transparent: true }));
    sk.scale.setScalar(0.5); sk.position.set(0.28, kind === 'B' ? 1.25 : 1.75, 0); sk.renderOrder = 13; sk.visible = false;
    chassis.add(sk); g.skull = sk;
    const wr = new T.Sprite(new T.SpriteMaterial({ map: iconTex('wrench'), depthTest: false, transparent: true }));
    wr.scale.setScalar(0.55); wr.position.set(0, kind === 'B' ? 1.15 : 1.65, 0); wr.renderOrder = 12; wr.visible = false;
    chassis.add(wr); g.wrench = wr;
  }
  // Dôme Bouclier 3D translucide + stigmates de dégâts progressifs (capot noirci, flaque toxique)
  if ('LMPBTUC'.includes(kind)) {
    const sh = new T.Group(); sh.visible = false;
    const dome = new T.Mesh(FXGEO.dome, MAT.shieldDome); dome.renderOrder = 8;
    const ring = new T.Mesh(FXGEO.domeRing, MAT.shieldRing); ring.position.y = 0.08; ring.renderOrder = 8;
    sh.add(dome, ring);
    const sx = kind === 'B' ? 0.68 : 'PTUC'.includes(kind) ? 1.28 : 1.05;
    sh.scale.set(sx, kind === 'B' ? 0.92 : 'PTUC'.includes(kind) ? 1.38 : 1.05, kind === 'B' ? 0.62 : 0.9);
    chassis.add(sh); g.shieldDome = sh;
    // Capot noirci dès 1 dégât
    const scMat = shapes.scorchDecal || (shapes.scorchDecal = new T.MeshBasicMaterial({ map: iconTex('crater'), transparent: true, opacity: 0.78, depthWrite: false }));
    const sc = new T.Mesh(FXGEO.scorch, scMat);
    sc.position.set(kind === 'P' ? 0.65 : kind === 'T' ? 0.45 : kind === 'M' ? 0.35 : 0.25, kind === 'P' ? 0.78 : kind === 'T' ? 0.87 : kind === 'M' ? 0.61 : kind === 'B' ? 0.44 : 0.41, 0);
    sc.scale.setScalar(kind === 'B' ? 0.55 : 'PTUC'.includes(kind) ? 1.15 : 0.85);
    sc.visible = false; sc.renderOrder = 5; chassis.add(sc); g.scorch = sc;
    // Halo toxique au sol si corrodé
    const ar = new T.Mesh(FXGEO.acidRing, MAT.acidGlow);
    ar.position.y = 0.04; ar.scale.setScalar(kind === 'B' ? 0.7 : 'PTUC'.includes(kind) ? 1.25 : 0.95);
    ar.visible = false; ar.renderOrder = 3; g.add(ar); g.acidRing = ar;
  }
  if (kind === 'drone') {
    g.rotors = [1, 3, 5, 7].map(a => { const m = new T.Mesh(new T.CylinderGeometry(0.27, 0.27, 0.02, 14), new T.MeshBasicMaterial({ color: 0xfff6e2, transparent: true, opacity: 0.62 })); m.position.set(Math.cos(a * Math.PI / 4) * 0.52, 0.14, Math.sin(a * Math.PI / 4) * 0.52); const b = new T.Mesh(new T.BoxGeometry(0.5, 0.03, 0.05), new T.MeshBasicMaterial({ color: THEME.ink })); m.add(b); chassis.add(m); return m; });
    const beacon = new T.Mesh(FXGEO.lamp, new T.MeshBasicMaterial({ color: 0xff2b1f })); beacon.position.set(0.18, -0.14, 0); chassis.add(beacon); g.beacon = beacon;
    const laser = new T.Mesh(FXGEO.laser, MAT.laser); laser.position.set(0.24, -0.14, 0); laser.visible = false; laser.renderOrder = 5; chassis.add(laser); g.laser = laser;
  }
  return g;
}

const hexShape = r => { const s = new T.Shape(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; s[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a)); } s.closePath(); return s; };
const flat = g => g.rotateX(-Math.PI / 2);
function hexCapGeo(r) {
  const g = new T.ShapeGeometry(hexShape(r)), P = g.attributes.position, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) U.setXY(i, 0.5 + P.getX(i) / (2 * r), 0.5 + P.getY(i) / (2 * r));
  return flat(g);
}
const ringShape = (() => { const s = hexShape(0.93); s.holes.push(hexShape(0.76)); return s; })();
const GEO = {
  fill: flat(new T.ShapeGeometry(hexShape(0.93))),
  ring: flat(new T.ShapeGeometry(ringShape)),
  puff: new T.IcosahedronGeometry(1, 1),
  tile: new T.CylinderGeometry(0.975, 0.985, 0.4, 6).translate(0, -0.2, 0),
  dangerSlab: new T.CylinderGeometry(0.975, 0.985, 0.08, 6).translate(0, 0.04, 0),
  dangerCap: hexCapGeo(0.96),
};
const HALO = { focus: new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }), live: new T.MeshBasicMaterial({ color: THEME.aim, transparent: true, depthWrite: false }) };
const height = { v: 0, s: 0.04, '*': 0.1, x: -0.05, '>': 0, '=': 0, '.': 0.1, '~': -0.07, '#': 0.1, '°': 0.02 };

const MAX = 760;
const MAX_TRACKS = 900, OIL_TRACK = 0x1b112c;
const MAX_SAND = 70;

class Board3D {
  constructor(el, onPick) {
    this.el = el; this.onPick = onPick; this.items = new Map(); this.picks = []; this.sig = ''; this.pan = 0; this.look = null;
    this.shake = 0; this.time = 0; this.hitstop = 0; this.slowmo = null; this.actionCam = null; this.prevBase = null; this.sunset = 0;
    this.camMode = 'classic';   // classic | chase | heli (#5)
    this.paths = null; this.shooter = null; this.hoverPick = null; this.hoverCellKey = ''; this.rearDoom = false; this.lightningT = 0; this.nextBolt = 4.5;

    const gl = this.gl = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    gl.outputEncoding = T.sRGBEncoding; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
    this.canvas = gl.domElement; this.canvas.tabIndex = 0; this.canvas.setAttribute('role', 'application'); this.canvas.setAttribute('aria-label', 'Route en 3D. Flèches pour choisir une case, Entrée pour valider.');
    el.replaceChildren(this.canvas); el.classList.add('three');
    const sc = this.scene = new T.Scene(); sc.background = new T.Color(THEME.ground);
    this.cam = new T.PerspectiveCamera(34, 1, 1, 260);
    this.hemi = new T.HemisphereLight(THEME.sky, THEME.shade, 0.66); sc.add(this.hemi);
    const sun = this.sun = new T.DirectionalLight(THEME.sun, 0.8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03; sc.add(sun, sun.target);
    this.flash = new T.PointLight(0xffa030, 0, 12, 1.4); sc.add(this.flash);
    this.groundMat = toon({ color: THEME.ground });
    this.ground = new T.Mesh(flat(new T.PlaneGeometry(400, 160)), this.groundMat); this.ground.position.y = -0.36; this.ground.receiveShadow = true; sc.add(this.ground);
    this.mirage = new T.Mesh(new T.PlaneGeometry(240, 2.2), new T.MeshBasicMaterial({ color: 0xffe4b0, transparent: true, opacity: 0.16, depthWrite: false, side: T.DoubleSide }));
    this.mirage.position.set(0, 0.9, -18); sc.add(this.mirage);

    this.world = new T.Group(); this.marks = new T.Group(); this.guides = new T.Group(); this.cars = new T.Group(); this.hitches = new T.Group(); this.fx = new T.Group(); this.ambient = new T.Group();
    sc.add(this.world, this.marks, this.guides, this.cars, this.hitches, this.fx, this.ambient);
    this.puffs = new T.InstancedMesh(GEO.puff, toon({}), MAX); this.puffs.frustumCulled = false; this.puffs.setColorAt(0, new T.Color(1, 1, 1)); sc.add(this.puffs);
    this.trackMesh = new T.InstancedMesh(FXGEO.track, new T.MeshBasicMaterial({ transparent: true, opacity: 0.58, depthWrite: false }), MAX_TRACKS);
    this.trackMesh.frustumCulled = false; this.trackMesh.count = 0; this.trackMesh.renderOrder = 1; this.trackMesh.setColorAt(0, new T.Color(0x221b28)); sc.add(this.trackMesh);
    this.rutMesh = new T.InstancedMesh(FXGEO.track, rutMat(), MAX_TRACKS);   // les mêmes traces, creusées dans le sable et la boue
    this.rutMesh.frustumCulled = false; this.rutMesh.count = 0; this.rutMesh.renderOrder = 1; this.rutMesh.setColorAt(0, new T.Color(1, 1, 1)); sc.add(this.rutMesh);
    // Tempête de sable (#8) : traînées diagonales sur le dernier plateau
    this.sandMesh = new T.InstancedMesh(FXGEO.streak, MAT.sandStreak, MAX_SAND);
    this.sandMesh.frustumCulled = false; this.sandMesh.count = 0; this.sandMesh.renderOrder = 9; sc.add(this.sandMesh);
    // Bordure rouge pulsée de « Zone mortelle » sur le plateau arrière (#9)
    this.doomBorder = new T.Group(); this.doomBorder.visible = false;
    const dLine = (l, w, x, z) => { const m = new T.Mesh(new T.PlaneGeometry(l, w).rotateX(-Math.PI / 2), MAT.dangerBorder); m.position.set(x, 0.14, z); m.renderOrder = 4; this.doomBorder.add(m); };
    dLine(10 * W, 0.28, 5 * W, -1.05); dLine(10 * W, 0.28, 5 * W, 5 * H + 1.05); dLine(0.32, 5 * H + 2.3, 10 * W, MID);
    sc.add(this.doomBorder);

    this.tracks = []; this.bits = []; this.pops = []; this.debris = []; this.shrapnel = []; this.rockets = []; this.craters = []; this.falling = []; this.fireworks = []; this.acidCells = [];
    this.flips = []; this.shockwaves = []; this.harpoons = []; this.biomeZones = []; this.dominantBiome = 'sand'; this.lastShotFrom = null;
    this.wall = 0; this.stormSurge = 0; this.finishX = null; this.nextRocket = false;
    this.initAmbient();
    this.input();
    new ResizeObserver(() => this.resize()).observe(el);
    let last = 0;
    const loop = t => {
      requestAnimationFrame(loop);
      if (document.hidden || !el.clientWidth || !this.v) return;
      if (t - last < 15) return;
      const dt = Math.min(0.05, (t - last) / 1000); last = t; this.frame(dt);
    };
    requestAnimationFrame(loop);
  }
  setCam(mode) { this.camMode = mode || 'classic'; this.look = null; if (this.v) this.frame(0); }
  /** Capture d'une image nette du canvas 3D pour le Photo-Finish BD (#10). */
  snapshot() {
    if (!this.v) return '';
    this.gl.render(this.scene, this.cam);
    try { return this.canvas.toDataURL('image/png'); } catch { return ''; }
  }
  initAmbient() {
    this.vultures = [];
    for (let i = 0; i < 6; i++) {
      const g = new T.Group(), lw = new T.Mesh(FXGEO.wing, MAT.vulture), rw = new T.Mesh(FXGEO.wing, MAT.vulture);
      rw.scale.z = -1; g.add(lw, rw); g.visible = false; this.ambient.add(g);
      this.vultures.push({ g, lw, rw, angle: i * 1.1, phase: i * 1.7 });
    }
    this.tumbleweeds = [];
    for (let i = 0; i < 4; i++) {
      const m = new T.Mesh(FXGEO.tumble, MAT.tumble); m.castShadow = true;
      const e = new T.Mesh(FXGEO.tumble, outline(0.03)); m.add(e);
      m.visible = false; this.ambient.add(m);
      this.tumbleweeds.push({ m, x: 0, z: i % 2 ? 10.5 + i : -4.5 - i * 1.2, vx: 1.4 + i * 0.35, phase: i * 2.1, active: false });
    }
    this.sandDrops = Array.from({ length: MAX_SAND }, (_, i) => ({ x: hash(i, 1) * 48, y: 0.5 + hash(i, 2) * 5.2, z: -6 + hash(i, 3) * 20, spd: 18 + hash(i, 4) * 14 }));
  }
  cue(detail) { this.el.dispatchEvent(new CustomEvent('convois:fx', { detail })); }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.gl.setPixelRatio(Math.min(devicePixelRatio, w > 1500 ? 1.5 : 2)); this.gl.setSize(w, h, false);
    this.cam.aspect = w / h; this.look = null; if (this.v) this.frame(0);
  }

  /* ---------- décor + accessoires thématiques & biomes par plateau ---------- */
  build(v) {
    this.blazes = []; this.acidCells = []; this.biomeZones = [];
    this.world.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.userData.own) { o.geometry.dispose(); } }); this.world.clear();
    const at = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), col = new T.Color(), up = [], put = (m, i, x, y, z, ry, s) => { q.setFromEuler(e.set(0, ry, 0)); at.compose(new T.Vector3(x, y, z), q, Array.isArray(s) ? new T.Vector3(...s) : new T.Vector3(s, s, s)); m.setMatrixAt(i, at); };
    const tiles = new T.InstancedMesh(GEO.tile, toon({}), 180); tiles.receiveShadow = true;
    const rocks = [], ruts = [], cracks = [], dust = [];   // dust : brume sur les cases pas encore découvertes
    let i = 0;
    for (let c = v.base; c < v.base + 30; c++) for (let r = 0; r < 6; r++) {
      const k = v.tokens[r + ',' + c], hid = k === '?';
      const t = terrain(v, r, c), p = t === '=' ? THEME.road : t === '.' || t === '*' ? THEME.side : t === '~' ? THEME.mud : t === 'x' ? THEME.acid : t === 'v' ? THEME.glaze : t === 's' ? THEME.salt : k === 'fosse' ? THEME.pit : t === '>' ? THEME.ramp : t === '°' ? THEME.fog : THEME.rock, x = px(r, c), z = pz(r), h = hash(r, c);
      // Case danger caché : hauteur et socle uniformes pour ne rien révéler du terrain en dessous
      put(tiles, i, x, hid ? 0.06 : height[t], z, 0, 1); tiles.setColorAt(i++, col.set(hid ? 0x2b1822 : p[Math.floor(h * p.length)]));
      if (hid) {
        this.token('?', x, 0.06, z);
        continue;
      }
      if (t === '#' && k !== 'fosse') rocks.push([x, 0, z, h * 6, 0.95 + h * 0.3, h]);
      if (t === '°') for (let j = 0; j < 2; j++) dust.push([x + (hash(r, c, j + 7) - 0.5) * 0.7, z + (hash(c, r, j + 7) - 0.5) * 0.6, 0.85 + hash(r, c, j + 9) * 0.3, h * 6 + j * 2.2, 0.16 + j * 0.1]);
      if (v.rubble && v.rubble[r + ',' + c]) for (let j = 0; j < 5; j++) { const a = j * 1.26 + h * 6, d = 0.62 + 0.2 * hash(r, c, j); rocks.push([x + Math.cos(a) * d, 0.06, z + Math.sin(a) * d, a * 3, 0.15 + 0.13 * hash(c, r, j), h]); }
      if (t === '~') ruts.push([x, z, h]);
      if (t === 'x') this.acidCells.push([x, z]);
      if (t === '=' && h > 0.72) cracks.push([x, z, h]);
      if (t === '.' && h > 0.8) up.push([x + 0.35, z - 0.3, h]);
      if ('*x>vs'.includes(t)) this.hazard(t, x, height[t], z, h);
      if (k) this.token(k, x, height[t], z);
    }
    this.world.add(tiles);

    // Accessoires de bord de route + météo de biome par plateau
    const propBuckets = { barrier: [], cone: [], pillar: [], crane: [], reed: [], drum: [], signpost: [] };
    for (const pl of v.plates) {
      const title = PLATES[pl.face][0];
      const biome = /Fournaise|Raffinerie|carburant/.test(title) ? 'fire'
        : /rejet|Digue/.test(title) ? 'acid'
        : /Marécage|boueux/.test(title) ? 'swamp'
        : /Casse|Défilé|Faille|Carrière|Pont|Chantier/.test(title) ? 'rust' : 'sand';
      this.biomeZones.push({ minX: pl.base * W, maxX: (pl.base + 10) * W, kind: biome });
      for (let j = 0; j < 6; j++) {
        const s = j % 2, x = (pl.base + 1 + j * 1.55 + hash(pl.base, j) * 0.6) * W;
        const z = s ? 5 * H + 2.1 + hash(pl.base, j, 2) * 2.1 : -2.2 - hash(pl.base, j, 2) * 2.2;
        const ry = (hash(pl.base, j, 3) - 0.5) * 1.4;
        if (title === 'Chantier') {
          propBuckets[j % 2 ? 'barrier' : 'cone'].push([x, -0.34, z, ry, j % 2 ? 1.05 : 1.15]);
        } else if (title === 'Pont rompu') {
          if (j < 4) propBuckets.pillar.push([x, -0.36, z, ry, 1.0 + hash(j, pl.base) * 0.25]);
        } else if (title === 'Carrière') {
          if (j === 1 || j === 4) propBuckets.crane.push([x, -0.36, z, s ? Math.PI : 0, 1.15]);
          else rocks.push([x, -0.36, z, ry * 4, 1.3 + hash(j, pl.base) * 0.8, 0.5]);
        } else if (title === 'Marécage' || title === 'Gué boueux') {
          propBuckets.reed.push([x, -0.36, z, ry, 1.1 + hash(j, pl.base) * 0.35]);
        } else if (title === 'Défilé') {
          rocks.push([x, -0.36, z * 0.9, ry * 3, 1.7 + hash(j, pl.base) * 0.9, 0.2]);
        } else {
          if (j === 1 || j === 4) propBuckets.signpost.push([x, -0.36, z, s ? 0.3 : -0.3, 1.0]);
          else if (j === 2 || j === 5) propBuckets.drum.push([x, -0.36, z, ry, 1.0]);
        }
      }
    }
    const specialZone = this.biomeZones.find(z => z.kind !== 'sand');
    this.dominantBiome = specialZone ? specialZone.kind : 'sand';
    for (const key in propBuckets) {
      const list = propBuckets[key];
      if (!list.length) continue;
      const g = shape(key, 0), pm = new T.InstancedMesh(g, MAT.paint, list.length), pl = new T.InstancedMesh(g, MAT.line, list.length);
      pm.castShadow = true; pm.frustumCulled = pl.frustumCulled = false;
      list.forEach((o, n) => { for (const m of [pm, pl]) put(m, n, o[0], o[1], o[2], o[3], o[4]); });
      this.world.add(pm, pl);
    }

    // bas-côtés naturels, de part et d'autre de la route
    const far = [];
    for (let c = v.base - 14; c < v.base + 48; c++) for (const s of [0, 1]) {
      const h = hash(c, s, 3), z = s ? 5 * H + 3.4 + hash(c, s, 4) * 6 : -3.4 - hash(c, s, 4) * 8, x = c * W;
      if (h < 0.27) rocks.push([x, -0.36, z, h * 30, 0.6 + hash(c, s, 5) * 1.3, h * 5]);
      else if (h < 0.45) far.push([x, z, h * 40, 0.8 + hash(c, s, 6) * 0.7]);
      else if (h < 0.75) up.push([x, z, h, -0.36]);
    }
    const rg = shape('rock', 0), rm = new T.InstancedMesh(rg, toon({ vertexColors: true }), rocks.length), rl = new T.InstancedMesh(rg, MAT.rockline, rocks.length); rm.castShadow = rm.receiveShadow = true;
    rocks.forEach((o, n) => { for (const m of [rm, rl]) put(m, n, o[0], o[1], o[2], o[3], o[4]); rm.setColorAt(n, col.set(THEME.rock[Math.floor(o[5] * 2.99) % 3])); });
    const cg = shape('cactus', 0), cm = new T.InstancedMesh(cg, MAT.paint, far.length), cl = new T.InstancedMesh(cg, MAT.line, far.length); cm.castShadow = true;
    far.forEach((o, n) => { for (const m of [cm, cl]) put(m, n, o[0], -0.36, o[1], o[2], o[3]); });
    const tuft = new T.InstancedMesh(new T.ConeGeometry(0.05, 0.34, 4), toon({ color: 0x6f8a3c }), up.length * 3);
    up.forEach((o, n) => { for (let j = 0; j < 3; j++) { q.setFromEuler(e.set((j - 1) * 0.5, 0, (hash(n, j) - 0.5) * 0.9)); at.compose(new T.Vector3(o[0] + (j - 1) * 0.02, (o[3] === undefined ? 0.1 : o[3]) + 0.14, o[1] + (j - 1) * 0.09), q, new T.Vector3(1, 1, 1)); tuft.setMatrixAt(n * 3 + j, at); } });
    const pud = new T.InstancedMesh(new T.SphereGeometry(0.36, 12, 6), toon({ color: 0x4f2d1d }), ruts.length * 2);
    ruts.forEach((o, n) => { put(pud, n * 2, o[0] - 0.22, -0.07, o[1] - 0.2, o[2] * 6, [1.1, 0.12, 0.8]); put(pud, n * 2 + 1, o[0] + 0.3, -0.07, o[1] + 0.28, o[2] * 9, [0.7, 0.12, 0.6]); });
    const cr = new T.InstancedMesh(new T.BoxGeometry(0.5, 0.012, 0.045), toon({ color: 0x8d7c8b }), cracks.length * 2);
    cracks.forEach((o, n) => { const a = o[2] * 40; put(cr, n * 2, o[0], 0.004, o[1], a, 1); put(cr, n * 2 + 1, o[0] + Math.cos(a + 0.9) * 0.3, 0.004, o[1] - Math.sin(a + 0.9) * 0.3, a + 1.3, 0.8); });
    for (const m of [rm, rl, cm, cl, tuft, pud, cr]) { m.frustumCulled = false; this.world.add(m); }
    tiles.frustumCulled = false;
    this.mist = null;
    if (dust.length) {
      if (!shapes.mistPlane) shapes.mistPlane = flat(new T.PlaneGeometry(2.5, 2.2));
      const dc = this.mist = new T.InstancedMesh(shapes.mistPlane, mistMat(), dust.length); dc.frustumCulled = false; dc.renderOrder = 2;
      dust.forEach((o, n) => put(dc, n, o[0], o[4], o[1], o[3], o[2]));
      this.world.add(dc);
    }
    // dunes
    const dg = new T.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), dm = new T.InstancedMesh(dg, toon({}), 14); dm.receiveShadow = true; dm.frustumCulled = false;
    const b0 = Math.floor(v.base / 10);
    for (let n = 0; n < 14; n++) { const k = b0 * 2 - 3 + (n >> 1), s = n % 2; put(dm, n, k * 8.7 + hash(k, s) * 6, -0.4, s ? 18 + hash(k, s, 1) * 4 : -11.5 - hash(k, s, 1) * 5, 0, [9 + hash(k, s, 2) * 7, 1 + hash(k, s, 3) * 1.6, 6]); dm.setColorAt(n, col.set(THEME.dune[Math.floor(hash(k, s, 4) * 3)])); }
    this.world.add(dm);
    // séparations entre plateaux, puis arrivée
    for (const pl of v.plates.slice(1)) for (let r = 0; r < 6; r++) { const m = new T.Mesh(new T.BoxGeometry(0.07, 0.03, 0.62), toon({ color: THEME.ink })); m.position.set(px(r, pl.base) - W / 2, 0.11, pz(r)); m.userData.own = 1; this.world.add(m); }
    this.finishX = v.last ? px(0, v.base + 30) - W / 2 + 0.5 : null;
    if (v.last) this.finish(this.finishX);
    const minX = v.base * W - 2;
    this.tracks = this.tracks.filter(tr => tr.x >= minX);
    this.rebuildTracks(true);
    this.craters = this.craters.filter(cr2 => { if (cr2.x < minX) { this.fx.remove(cr2.m); cr2.m.material.dispose(); return false; } return true; });
  }
  finish(x) {
    const n = 14, w = 5 * H + 2.4, cell = new T.InstancedMesh(new T.BoxGeometry(0.5, 0.06, w / n), toon({}), n * 3), m = new T.Matrix4();
    for (let i = 0; i < n * 3; i++) { const a = i % 3, b = Math.floor(i / 3); cell.setMatrixAt(i, m.setPosition(x + a * 0.5, 0.08, -1.2 + (b + 0.5) * w / n)); cell.setColorAt(i, new T.Color((a + b) % 2 ? 0x17121f : 0xffffff)); }
    cell.frustumCulled = false; this.world.add(cell);
    const k = new Kit(); for (const z of [-1.7, 5 * H + 1.7]) k.box(0.3, 3.4, 0.3, THEME.metal, [x + 0.5, 1.4, z], { top: 0.7 }).ball(0.24, THEME.players[0], [x + 0.5, 3.25, z], 1);
    k.box(0.16, 0.95, 5 * H + 3.6, THEME.players[0], [x + 0.5, 2.7, MID]);
    const g = k.geometry(), a = new T.Mesh(g, MAT.paint), l = new T.Mesh(g, MAT.line); a.userData.own = 1; a.castShadow = true; this.world.add(a, l);
    const c = document.createElement('canvas'); c.width = 1024; c.height = 120; const d = c.getContext('2d'); d.fillStyle = '#fff6e2'; d.font = '110px "Bowlby One",Impact,sans-serif'; d.textAlign = 'center'; d.textBaseline = 'middle'; d.fillText('ARRIVÉE', 512, 66);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; const s = new T.Mesh(new T.PlaneGeometry(6.8, 0.8), new T.MeshBasicMaterial({ map: t, transparent: true })); s.rotation.y = -Math.PI / 2; s.position.set(x + 0.4, 2.7, MID); s.userData.own = 1; this.world.add(s);
  }
  /** Terrains de Routes infernales : brasier, boue toxique, tremplin. */
  hazard(t, x, y, z, h) {
    const add = (geo, mat, at, s = 1, rot) => { const m = new T.Mesh(geo, mat); m.position.set(x + at[0], y + at[1], z + at[2]); if (Array.isArray(s)) m.scale.set(...s); else m.scale.setScalar(s); if (rot) m.rotation.set(...rot); this.world.add(m); return m; };
    if (!shapes.bubble) {
      shapes.scorchTile = flat(new T.PlaneGeometry(1.5, 1.5)); shapes.coal = new Kit().add(new T.DodecahedronGeometry(0.13, 0), 0x3a2a30).geometry(); shapes.bubble = new T.SphereGeometry(0.16, 10, 6);
      shapes.slime = toon({ color: 0xc8ee3c });
      const k = new Kit(), wedge = new T.BufferGeometry(), a = [-0.62, 0, -0.5], b = [-0.62, 0, 0.5], c = [0.62, 0, -0.5], d = [0.62, 0, 0.5], e = [0.62, 0.42, -0.5], f = [0.62, 0.42, 0.5];
      wedge.setAttribute('position', new T.Float32BufferAttribute([a, b, f, a, f, e, c, e, f, c, f, d, a, e, c, b, d, f].flat(), 3)); shapes.wedge = k.add(wedge, 0xb98046);
      for (const s of [-0.3, 0.1]) k.box(0.1, 0.03, 0.72, 0xffe04a, [s, (s + 0.62) / 1.24 * 0.42 + 0.03, 0], { rot: [0, 0, Math.atan2(0.42, 1.24)] });
      shapes.wedge = k.geometry();
    }
    if (t === '*') {
      add(shapes.scorchTile, scorchMat(), [0, 0.012, 0], 1, [0, h * 6, 0]);
      for (let k = 0; k < 6; k++) { const a = k * 1.05 + h * 6, at = [Math.cos(a) * 0.5, 0.04, Math.sin(a) * 0.5], s = 0.7 + 0.6 * hash(k, h * 99 | 0), rot = [a, a * 2, 0]; add(shapes.coal, MAT.paint, at, s, rot).castShadow = true; add(shapes.coal, MAT.line, at, s, rot); }
      [[-0.32, -0.12, 0.72], [0.34, -0.06, 0.62], [0.02, 0.16, 1.12]].forEach(([a, b, s], k) => { const m = flame(s * (0.92 + h * 0.16), k * 2); m.position.set(x + a, y, z + b); this.world.add(m); this.blazes.push([m, h * 6 + k * 2.3]); });
    }
    if (t === 'x') for (const [a, b, s] of [[-0.3, 0.2, 1.1], [0.32, -0.18, 1.4], [0.1, 0.42, 0.7], [-0.1, -0.4, 0.8]]) add(shapes.bubble, shapes.slime, [a, 0.01, b], [s, s * 0.55, s]);
    if (t === 'v') {
      if (!shapes.gloss) { shapes.gloss = new T.CylinderGeometry(0.84, 0.84, 0.03, 6); shapes.streak = new T.BoxGeometry(0.62, 0.012, 0.07); shapes.glossMat = toon({ color: 0x4fb9cc }); shapes.streakMat = new T.MeshBasicMaterial({ color: 0xffffff }); }
      add(shapes.gloss, shapes.glossMat, [0, 0.005, 0]).receiveShadow = true;
      for (const [a, b, s] of [[-0.18, -0.2, 1], [0.12, 0.06, 0.7], [0.3, 0.32, 0.45]]) add(shapes.streak, shapes.streakMat, [a, 0.026, b], [s, 1, 1], [0, 0.9, 0]);
    }
    if (t === 's') {
      if (!shapes.crust) { shapes.crust = flat(new T.RingGeometry(0.3, 0.335, 6)); shapes.crustMat = new T.MeshBasicMaterial({ color: 0xb9a6b6 }); }
      for (const [a, b, s] of [[-0.3, -0.24, 1], [0.27, -0.24, 0.95], [-0.02, 0.26, 1.05]]) add(shapes.crust, shapes.crustMat, [a, 0.012, b], s, [0, h * 2, 0]);
    }
    if (t === '>') { const m = add(shapes.wedge, MAT.paint, [0, 0, 0]); m.castShadow = true; add(shapes.wedge, MAT.line, [0, 0, 0]); }
  }
  token(kind, x, y, z) {
    if (kind === '?') {
      // Dalle hexagonale pleine recouvrant toute la case pour cacher complètement le dessous
      const g = new T.Group();
      const slab = new T.Mesh(GEO.dangerSlab, MAT.dangerSlab); slab.castShadow = true; slab.receiveShadow = true;
      const cap = new T.Mesh(GEO.dangerCap, dangerTileTex(this.behind())); cap.position.y = 0.084;
      g.add(slab, cap); g.position.set(x, y, z); this.world.add(g);
    } else if (kind === 'huile') {
      if (!shapes.oil) { shapes.oil = new T.SphereGeometry(0.5, 18, 6); shapes.oilm = new T.MeshPhongMaterial({ color: 0x15101c, specular: 0xb9a8ff, shininess: 60 }); }
      for (const [a, b, s] of [[0, 0, 1.1], [0.42, 0.3, 0.55], [-0.4, 0.28, 0.5], [0.2, -0.42, 0.45]]) { const m = new T.Mesh(shapes.oil, shapes.oilm); m.scale.set(s, 0.06, s * 0.85); m.position.set(x + a, y + 0.01, z + b); this.world.add(m); }
    } else if (kind === 'fosse') {
      if (!shapes.pit) { shapes.pit = new T.CylinderGeometry(0.76, 0.76, 0.02, 9); shapes.pitMat = new T.MeshBasicMaterial({ color: 0x120a16 }); shapes.pitRim = flat(new T.RingGeometry(0.72, 0.86, 9)); shapes.pitRimMat = toon({ color: 0x8a5636 }); }
      const hole = new T.Mesh(shapes.pit, shapes.pitMat), rim = new T.Mesh(shapes.pitRim, shapes.pitRimMat);
      hole.position.set(x, y + 0.004, z); rim.position.set(x, y + 0.03, z); this.world.add(hole, rim);
    } else if (kind === 'mine') {   // posée par le Semeur de mines, bien visible
      if (!shapes.mine) {
        const k = new Kit().ball(0.34, 0xe3151b, [0, 0.2, 0], 1);
        for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; k.ball(0.09, THEME.dark, [Math.cos(a) * 0.4, 0.24, Math.sin(a) * 0.4], 1); }
        shapes.mine = k.ball(0.1, 0xffe04a, [0, 0.46, 0], 1).geometry();
      }
      for (const mat of [MAT.paint, MAT.line]) { const m = new T.Mesh(shapes.mine, mat); m.position.set(x, y, z); m.castShadow = mat === MAT.paint; this.world.add(m); }
    }
  }

  /* ---------- trajectoire fantôme & arc de visée 3D au survol (#6) ---------- */
  updateGuides(pickKey) {
    if (pickKey === this.lastGuide) return;
    this.lastGuide = pickKey;
    while (this.guides.children.length) { const ch = this.guides.children.pop(); if (ch.material && ch.userData.ownMat) ch.material.dispose(); if (ch.geometry && ch.userData.ownGeo) ch.geometry.dispose(); }
    for (const it of this.items.values()) it.aimYaw = null;
    if (!pickKey || !this.v) return;
    if (pickKey.startsWith('way:') && this.paths && this.paths[pickKey]) {
      const { pts, tone } = this.paths[pickKey];
      const col = THEME[tone] || THEME.go;
      const mat = new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false });
      for (let i = 0; i < pts.length - 1; i++) {
        const [r1, x1] = pts[i], [r2, x2] = pts[i + 1];
        const ax = px(r1, x1), az = pz(r1), bx = px(r2, x2), bz = pz(r2);
        const yaw = -Math.atan2(bz - az, bx - ax);
        for (const f of [0.35, 0.72]) {
          const ch = new T.Mesh(FXGEO.chevron, mat);
          ch.position.set(lerp(ax, bx, f), 0.14, lerp(az, bz, f));
          ch.rotation.y = yaw; ch.renderOrder = 6; ch.userData = { ownMat: i === 0 && f === 0.35, phase: i * 0.7 + f };
          this.guides.add(ch);
        }
      }
    } else if ((pickKey.startsWith('target:') || pickKey.startsWith('piece:')) && this.shooter) {
      const id = +pickKey.split(':')[1], tgt = this.v.pieces.find(p => p.id === id && !p.waiting);
      if (!tgt) return;
      const a = new T.Vector3(px(...this.shooter), 0.85, pz(this.shooter[0]));
      const b = new T.Vector3(px(tgt.r, tgt.x), 0.55, pz(tgt.r));
      const mid = a.clone().lerp(b, 0.5); mid.y += 1.45;
      const curve = new T.QuadraticBezierCurve3(a, mid, b);
      const geo = new T.TubeGeometry(curve, 18, 0.06, 6, false);
      const mat = new T.MeshBasicMaterial({ color: 0xff2b1f, transparent: true, opacity: 0.85, depthWrite: false });
      const tube = new T.Mesh(geo, mat); tube.renderOrder = 7; tube.userData = { ownGeo: true, ownMat: true };
      const ret = new T.Mesh(new T.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: iconTex('reticle'), transparent: true, depthWrite: false }));
      ret.position.set(b.x, 0.16, b.z); ret.renderOrder = 7; ret.userData = { spin: true, ownGeo: true, ownMat: true };
      this.guides.add(tube, ret);
      // Oriente la tourelle 3D du tireur (M ou U) vers la cible visée
      const shPiece = this.v.pieces.find(p => !p.waiting && p.r === this.shooter[0] && p.x === this.shooter[1] && (p.size === 'M' || p.size === 'U'));
      const shItem = shPiece && this.items.get('p' + shPiece.id);
      if (shItem && shItem.g.turret) shItem.aimYaw = -Math.atan2(b.z - a.z, b.x - a.x) - (shItem.g.rotation.y || 0);
    }
  }

  /* ---------- effondrement du plateau arrière (#10) ---------- */
  spawnCollapse(oldBase) {
    if (calm.matches) return;
    const mesh = new T.InstancedMesh(GEO.tile, toon({}), 60);
    mesh.frustumCulled = false;
    const tiles = [], col = new T.Color();
    for (let c = oldBase; c < oldBase + 10; c++) for (let r = 0; r < 6; r++) {
      const h = hash(r, c), idx = tiles.length;
      const color = (r === 0 || r === 5) ? THEME.side[Math.floor(h * 3)] : THEME.road[Math.floor(h * 3)];
      mesh.setColorAt(idx, col.set(color));
      tiles.push({ x: px(r, c), y: 0, z: pz(r), vy: 0, rx: 0, rz: 0, vrx: (h - 0.5) * 4, vrz: 1.5 + h * 2.5, delay: (c - oldBase) * 0.055 + hash(r, c, 9) * 0.08 });
    }
    mesh.instanceColor.needsUpdate = true;
    this.fx.add(mesh);
    this.falling.push({ mesh, tiles, t: 0 });
    this.stormSurge = 1.4;
    this.shake = Math.max(this.shake, 0.18);
    for (let r = 0; r < 6; r++) this.puff(px(r, oldBase + 9), 0.4, pz(r), 7, [0xf4a950, 0xd98a45, 0xffecc4], 0.55, 3.8, 1.4, -0.6);
  }

  /* ---------- traces de pneus proportionnelles au gabarit (B / S / M / L / Mastodonte) & cratères ---------- */
  addTrack(x, z, yaw, color, size = 'M', drift = false, long = 0) {
    const spec = size === 'L' ? [0.42, 0.22, 0.72] : 'TUC'.includes(size) ? [1.65, 0.44, 1.15] : size === 'P' ? [1.45, 0.41, 1.08] : size === 'B' ? [0.34, 0, 0.68] : [0.86, 0.34, 0.88];
    const [thick, axle] = spec, len = long ? long / 0.42 : spec[2];
    const mul = drift ? 1.35 : 1;
    const sides = axle ? [-1, 1] : [0];
    for (const s of sides) this.tracks.push({ x: x - Math.sin(yaw) * s * axle, z: z + Math.cos(yaw) * s * axle, yaw, color, sx: len * mul, sz: thick * mul });
    while (this.tracks.length > MAX_TRACKS) this.tracks.shift();
    if (!long) this.rebuildTracks();
  }
  /** Trace continue entre deux points du trajet, en petits morceaux qui suivent chacun leur terrain. */
  layTracks(from, to, color, size, drift) {
    const dx = to[0] - from[0], dz = to[1] - from[1], d = Math.hypot(dx, dz), n = Math.ceil(d / 0.36), yaw = Math.atan2(-dz, dx) + (drift ? 0.5 : 0);
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; this.addTrack(from[0] + dx * u, from[1] + dz * u, yaw, color, size, drift, d / n); }
    if (n) this.rebuildTracks();
  }
  /** Sol sous un point du plateau : terrain, hauteur, et pente sur un tremplin. */
  groundAt(x, z) {
    const v = this.v, r = Math.round(z / H); let best = 9, cell = null;
    for (const a of [r - 1, r, r + 1]) { const c = Math.round(x / W - (a & 1) / 2 - 0.5), d = Math.hypot(px(a, c) - x, pz(a) - z); if (d < best) { best = d; cell = [a, c]; } }
    const t = v && terrain(v, ...cell);
    if (t && v.tokens[cell.join()] === '?') return { t: '?', y: 0.06, tilt: 0 };
    const dx = x - px(...cell);
    if (t === '>' && Math.abs(dx) < 0.62 && Math.abs(z - pz(cell[0])) < 0.5) return { t, y: (dx + 0.62) / 1.24 * 0.42 + 0.05, tilt: Math.atan2(0.42, 1.24) };
    return { t, y: (height[t] || 0) + (t === '~' ? 0.03 : 0), tilt: 0 };   // au-dessus des flaques de boue
  }
  /** fresh : le plateau a changé, on relit le sol sous chaque trace. */
  rebuildTracks(fresh = false) {
    const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), c = new T.Color();
    let n = 0, k = 0;
    for (const tr of this.tracks) {
      const { t, y, tilt } = (!fresh && tr.ground) || (tr.ground = this.groundAt(tr.x, tr.z)), rut = tr.color !== OIL_TRACK && RUT[t];
      q.setFromEuler(e.set(0, tr.yaw, tilt));
      m.compose(new T.Vector3(tr.x, y + 0.018, tr.z), q, new T.Vector3(tr.sx, 1, rut ? tr.sz * 1.3 + 0.35 : tr.sz));
      if (rut) { this.rutMesh.setMatrixAt(k, m); this.rutMesh.setColorAt(k++, c.set(rut)); }
      else { this.trackMesh.setMatrixAt(n, m); this.trackMesh.setColorAt(n++, c.set(tr.color)); }
    }
    this.trackMesh.count = n; this.rutMesh.count = k;
    this.trackMesh.instanceMatrix.needsUpdate = this.rutMesh.instanceMatrix.needsUpdate = true;
    if (n) this.trackMesh.instanceColor.needsUpdate = true;
    if (k) this.rutMesh.instanceColor.needsUpdate = true;
  }
  addCrater(x, z) {
    const mat = new T.MeshBasicMaterial({ map: iconTex('crater'), transparent: true, opacity: 0.9, depthWrite: false });
    const m = new T.Mesh(FXGEO.crater, mat);
    m.position.set(x, 0.025, z); m.rotation.y = Math.random() * 6.283; m.renderOrder = 2;
    this.fx.add(m);
    this.craters.push({ m, x, z, age: 0 });
    while (this.craters.length > 18) { const old = this.craters.shift(); this.fx.remove(old.m); old.m.material.dispose(); }
  }

  /* ---------- onomatopées BD, débris 3D, éclats & roquette fumante ---------- */
  popComic(text, x, y, z, bg = '#ffe04a', fg = '#17121f', scale = 1.6, dur = 1.15) {
    if (calm.matches) return;
    const mat = new T.SpriteMaterial({ map: comicTex(text, bg, fg), depthTest: false, transparent: true });
    const s = new T.Sprite(mat);
    s.position.set(x, y, z); s.renderOrder = 20; s.scale.set(0.01, 0.01, 1);
    this.fx.add(s);
    this.pops.push({ s, mat, x, y, z, vy: 1.35, t: 0, dur, scale });
  }
  spawnDebris(x, z, count = 3) {
    if (calm.matches) return;
    for (let i = 0; i < count; i++) {
      const isWheel = i === 0 || Math.random() < 0.45;
      const geo = shape(isWheel ? 'wheel' : 'scrap', 0);
      const g = new T.Group();
      g.add(new T.Mesh(geo, MAT.paint), new T.Mesh(geo, MAT.line));
      g.position.set(x, 0.55, z);
      const a = Math.random() * Math.PI * 2, spd = 2.6 + Math.random() * 3.8;
      this.fx.add(g);
      this.debris.push({
        g, vx: Math.cos(a) * spd, vy: 3.8 + Math.random() * 3.2, vz: Math.sin(a) * spd,
        rx: (Math.random() - 0.5) * 12, ry: (Math.random() - 0.5) * 8, rz: (Math.random() - 0.5) * 12,
        r: isWheel ? 0.24 : 0.14, t: 0, life: 3.1 + Math.random() * 0.9,
      });
    }
    while (this.debris.length > 26) { const old = this.debris.shift(); this.fx.remove(old.g); }
  }
  spawnShrapnel(ax, az, bx, bz) {
    const m = new T.Mesh(FXGEO.shrapnel, new T.MeshBasicMaterial({ color: 0xffa21f }));
    const e = new T.Mesh(FXGEO.shrapnel, outline(0.05)); m.add(e);
    m.position.set(ax, 0.8, az); this.fx.add(m);
    this.shrapnel.push({ m, ax, az, bx, bz, t: 0, dur: 0.46 });
  }
  spawnRocket(ax, az, bx, bz, hit = true) {
    const g = new T.Group();
    g.add(new T.Mesh(FXGEO.rocket, MAT.rocket), new T.Mesh(FXGEO.rocket, outline(0.04)));
    const tip = new T.Mesh(FXGEO.flame, MAT.flameOut); tip.position.set(-0.28, 0, 0); tip.scale.setScalar(0.8); g.add(tip);
    g.position.set(ax, 1.1, az); this.fx.add(g);
    this.rockets.push({ g, ax, az, bx, bz, hit, t: 0, dur: 0.52 });
  }
  spawnTokenFlip(x, z) {
    if (calm.matches) return;
    const g = new T.Group();
    const slab = new T.Mesh(GEO.dangerSlab, MAT.dangerSlab);
    const cap = new T.Mesh(GEO.dangerCap, dangerTileTex(this.behind())); cap.position.y = 0.084;
    g.add(slab, cap); g.position.set(x, 0.12, z);
    this.fx.add(g);
    this.flips.push({ g, x, z, t: 0, dur: 0.56 });
  }
  spawnShockwave(x, z, color = 0xffa21f, maxR = 2.9, dur = 0.52) {
    if (calm.matches) return;
    const mat = new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, depthWrite: false, side: T.DoubleSide });
    const m = new T.Mesh(FXGEO.shockwave, mat);
    m.position.set(x, 0.15, z); m.scale.setScalar(0.25); m.renderOrder = 6;
    this.fx.add(m);
    this.shockwaves.push({ m, mat, maxR, t: 0, dur });
  }
  spawnHarpoon(ax, az, bx, bz) {
    if (calm.matches) return;
    const g = new T.Group();
    const bar = new T.Mesh(FXGEO.harpoonBar, MAT.harpoonBar);
    const head = new T.Mesh(FXGEO.harpoonHead, MAT.harpoonHead);
    head.add(new T.Mesh(FXGEO.harpoonHead, outline(0.03)));
    g.add(bar, head); this.fx.add(g);
    this.harpoons.push({ g, bar, head, ax, az, bx, bz, t: 0, dur: 0.62 });
  }
  spawnFireworks(x, z, winnerColor) {
    const palette = [winnerColor, 0xffe04a, 0xffffff, 0xff5a2e, 0x56d8ff];
    for (let b = 0; b < 5; b++) {
      this.fireworks.push({ x: x + (Math.random() - 0.5) * 4, y: 2.8 + Math.random() * 2.2, z: z + (Math.random() - 0.5) * 6, delay: b * 0.32, colors: palette });
    }
    if (this.finishX != null) for (const pz2 of [-1.7, 5 * H + 1.7]) this.puff(this.finishX + 0.5, 3.3, pz2, 24, [winnerColor, 0xfff3b0, 0xffffff], 0.36, 2.8, 2.1, -1.2);
  }
  focusAction(x, z, dur = 1.15, strength = 0.32, tag = '') {
    if (calm.matches || !document.body.classList.contains('tv')) return;
    this.actionCam = { x, z, t: 0, dur, strength, sweep: (Math.random() < 0.5 ? 1 : -1) * 0.24 };
    if (tag) this.cue({ kind: 'cinema', tag, dur: Math.round(dur * 1000) });
  }

  /* ---------- état de la partie ---------- */
  resetFx() {
    this.tracks = []; this.rebuildTracks();
    for (const cr of this.craters) { this.fx.remove(cr.m); cr.m.material.dispose(); } this.craters = [];
    for (const p of this.pops) { this.fx.remove(p.s); p.mat.dispose(); } this.pops = [];
    for (const d of this.debris) this.fx.remove(d.g); this.debris = [];
    for (const sh of this.shrapnel) { this.fx.remove(sh.m); sh.m.material.dispose(); } this.shrapnel = [];
    for (const rk of this.rockets) this.fx.remove(rk.g); this.rockets = [];
    for (const fl of this.flips) this.fx.remove(fl.g); this.flips = [];
    for (const sw of this.shockwaves) { this.fx.remove(sw.m); sw.mat.dispose(); } this.shockwaves = [];
    for (const hp of this.harpoons) this.fx.remove(hp.g); this.harpoons = [];
    for (const f of this.falling) { this.fx.remove(f.mesh); f.mesh.dispose(); } this.falling = [];
    this.hitches.clear();
    this.fireworks = []; this.bits = []; this.actionCam = null; this.slowmo = null; this.hitstop = 0; this.stormSurge = 0; this.nextRocket = false; this.lastShotFrom = null;
  }
  /** Dessine un trajet : liste de cases, dans l'ordre. Vide : efface. */
  trail(cells = []) {
    if (!this.way) { this.way = new T.Group(); this.scene.add(this.way); this.ink = [new T.MeshBasicMaterial({ color: THEME.ink, depthTest: false, transparent: true }), new T.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true })]; this.bar = new T.BoxGeometry(1, 0.02, 1); this.dot = new T.CylinderGeometry(1, 1, 0.02, 20); }
    this.way.clear();
    const at = cells.map(([r, x]) => [px(r, x), this.v && this.v.tokens[r + ',' + x] === '?' ? 0.19 : (height[terrain(this.v, r, x)] || 0) + 0.12, pz(r)]);
    this.ink.forEach((mat, k) => at.forEach(([x, y, z], i) => {
      const add = (geo, sx, sz, X, Z, turn) => { const o = new T.Mesh(geo, mat); o.scale.set(sx, 1, sz); o.position.set(X, y, Z); o.rotation.y = turn; o.renderOrder = 12 + k; this.way.add(o); };
      const size = (i === at.length - 1 ? 0.27 : 0.15) - k * 0.06; add(this.dot, size, size, x, z, 0);
      if (i) { const [a, , b] = at[i - 1]; add(this.bar, Math.hypot(x - a, z - b), 0.17 - k * 0.09, (x + a) / 2, (z + b) / 2, -Math.atan2(z - b, x - a)); }
    }));
  }
  draw(v, { cells = [], live = [], focus = null, paths = null, shooter = null } = {}) {
    const first = !this.v;
    const reset = !first && ((v.round === 0 && (this.prevRound || 0) > 0) || (this.prevBase != null && v.base < this.prevBase));
    if (reset) this.resetFx();
    else if (!first && this.prevBase != null && v.base === this.prevBase + 10) this.spawnCollapse(this.prevBase);
    this.prevBase = v.base; this.prevRound = v.round;
    this.v = v; this.focus = focus; this.paths = paths; this.shooter = shooter;
    const sig = JSON.stringify([v.plates, v.tokens, v.rubble, v.last, v.seen, this.behind(), document.body.className]);
    if (sig !== this.sig) { this.sig = sig; this.build(v); }
    if (v.seen) {   // la brume se dissipe sur les cases qu'on vient de découvrir
      const old = this.known; this.known = new Set(Object.keys(v.seen));
      if (old && !reset) for (const k of this.known) if (!old.has(k)) { const [r, x] = k.split(',').map(Number); this.puff(px(r, x), 0.3, pz(r), 3, THEME.fog, 0.26, 1.8, 0.6); }
    } else this.known = null;
    if (first || reset) this.wall = v.base * W;
    this.targetSunset = Math.min(1, Math.max(0, ((v.round || 1) - 1) / 6) + (v.last ? 0.42 : 0));
    if (first || reset) this.sunset = this.targetSunset;

    // Zone mortelle sur le plateau arrière dès qu'un leader approche de la sortie (#9)
    const maxCarX = v.pieces.reduce((m, p) => (!p.waiting && p.owner >= 0 && p.x > m ? p.x : m), v.base);
    this.rearDoom = !v.last && maxCarX >= v.base + 25;
    this.doomBorder.visible = this.rearDoom;
    this.doomBorder.position.x = v.base * W;
    document.body.classList.toggle('storm', !!v.last);

    const msig = JSON.stringify([cells, live, !!shooter]);
    if (msig !== this.msig) {
      this.msig = msig; this.trail(); this.marks.clear(); this.picks = []; this.cursor = -1; this.updateGuides(null);
      for (const c of cells) {
        const tone = ['bad', 'aim', 'go', 'plus', 'risk'].includes(c.tone) ? c.tone : 'pick', dim = c.dim || c.tone === 'free', t = terrain(v, c.r, c.x), hid = v.tokens[c.r + ',' + c.x] === '?', y = hid ? 0.165 : (height[t] || 0) + 0.04, x = px(c.r, c.x), z = pz(c.r), key = tone + (c.dim ? '-f' : c.tone === 'free' ? 'f' : '');
        const m = this.tones || (this.tones = {});
        if (!m[key]) m[key] = [new T.MeshBasicMaterial({ color: THEME[tone], transparent: true, opacity: c.dim ? 0.2 : dim ? 0.12 : 0.5, depthWrite: false }), new T.MeshBasicMaterial({ color: THEME[tone], transparent: true, opacity: c.dim ? 0.55 : dim ? 0.35 : 1, depthWrite: false })];
        for (const [g, mat] of [[GEO.fill, m[key][0]], [GEO.ring, m[key][1]]]) { const o = new T.Mesh(g, mat); o.position.set(x, y, z); o.renderOrder = 2; this.marks.add(o); }
        if (c.label) { const s = tone === 'bad' ? label('✕', '#ff2f1f', '#fff') : tone === 'aim' ? label(String(c.label), '#ffd21f', '#17121f') : label(String(c.label), '#17121f', '#fff'); const occ = v.pieces.some(p => !p.waiting && p.r === c.r && p.x === c.x); s.position.set(x, occ ? 1.75 : y + 0.35, z); this.marks.add(s); }
        if (c.pick) this.picks.push({ pick: c.pick, x, y, z, aria: c.aria });
      }
      for (const id of live) { const p = v.pieces.find(q => q.id === id); if (p && !p.waiting) { const [ox, oz] = beside(v, p); this.picks.push({ pick: 'piece:' + id, x: px(p.r, p.x) + ox, y: 0.35, z: pz(p.r) + oz, aria: p.size === 'B' ? 'Moto ' + p.num : 'Véhicule' }); } }
      // En phase de tir, pré-affiche automatiquement la ligne de visée sur la première cible (#6)
      if (shooter) {
        const firstTgt = this.picks.find(p => p.pick.startsWith('target:'));
        if (firstTgt) this.updateGuides(firstTgt.pick);
      }
    }
    const seen = new Set();
    const put = (key, make, r, x, [ox, oz] = [0, 0]) => {
      seen.add(key); let it = this.items.get(key); const tx = px(r, x) + ox, tz = pz(r) + oz;
      if (!it) {
        it = make(); it.g.position.set(tx, 0, tz); it.x = tx; it.z = tz; it.r = r; it.cx = x; it.yaw = 0; it.lift = 0;
        it.turboT = 0; it.driftT = 0; it.repairT = 0; it.oilT = 0; it.dizzyT = 0; it.droneDropT = it.drone ? 0.55 : 0; it.trackAcc = 0; it.bounceT = 0; it.brakeT = 0; it.wheelRot = 0; it.corkscrew = false;
        it.turretYaw = 0; it.turretHold = 0; it.recoilT = 0; it.aimYaw = null;
        this.cars.add(it.g); this.items.set(key, it);
      }
      if (it.x !== tx || it.z !== tz) {
        const prevTerrain = terrain(v, it.r, it.cx);
        const d = Math.hypot(tx - it.g.position.x, tz - it.g.position.z);
        const aloft = it.t != null && it.arc, fly = d > 2.4 || it.fly; it.fly = false;   // un saut d'une seule case est un vol aussi
        it.from = [it.g.position.x, it.g.position.z]; it.x = tx; it.z = tz; it.r = r; it.cx = x; it.t = 0;
        it.dur = d > 2.4 ? 0.75 : fly ? 0.55 : 0.3; it.arc = fly ? 1.1 + d * 0.22 : 0; it.dist = d; it.trackAcc = 0; it.trail = it.arc || aloft ? null : [...it.from];   // en l'air, aucune trace
        it.corkscrew = fly && prevTerrain === '>';
        if (!it.drone && terrain(v, r, x) === '~') this.puff(tx, 0.12, tz, 10, THEME.mud, 0.2, 2.4, 0.65, 6);
        if (!it.drone && terrain(v, r, x) === 'x') this.puff(tx, 0.14, tz, 12, MAT.acidPuff, 0.2, 2.6, 0.75, 5);
      }
      return it;
    };
    for (const p of v.pieces) {
      if (p.waiting) continue;
      const it = put('p' + p.id, () => { const g = model(p.size, p.owner); const pips = new T.Group(), halo = new T.Mesh(GEO.ring, HALO.focus); halo.position.y = 0.13; halo.renderOrder = 3; g.add(pips, halo); return { g, pips, halo, size: p.size }; }, p.r, p.x, beside(v, p));
      it.owner = p.owner; it.turn = towed(v, p); it.out = p.dmg.length >= ROOM(p); it.hurt = p.dmg.length; it.fire = !!p.fire; it.acid = !!p.acid; it.shield = !!p.shield;
      it.flatTire = p.dmg.some(d => d.card === 'gomme' || d.card === 'folle');
      it.dead = p.owner >= 0 && !v.players[p.owner].alive;
      it.doomed = this.rearDoom && p.owner >= 0 && p.x < v.base + 10;
      const lead = 'UC'.includes(p.size) ? v.pieces.find(q => q.owner === p.owner && q.size === (p.size === 'U' ? 'T' : 'U') && !q.waiting) : null;
      it.leadKey = lead ? 'p' + lead.id : null;
      it.g.body.material = it.dead ? MAT.dead : it.out ? MAT.faded : MAT.paint; it.halo.visible = live.includes(p.id) || focus === p.id; it.halo.material = live.includes(p.id) ? HALO.live : HALO.focus;
      const done = p.played && v.car !== p.id && v.mate !== p.id && !it.out && !it.dead;
      if (done) it.g.body.material = MAT.done;
      if (it.g.turretBody) it.g.turretBody.material = it.g.body.material;
      const mark = (p.die || '') + (done ? 'd' : '') + p.dmg.length + (p.fire ? 'f' : '') + (p.acid ? 'c' : '') + (p.shield ? 's' : '') + (p.card ? 'u' + (p.card.used ? '1' : '0') : '') + (p.blaze || '');
      if (it.mark !== mark) {
        it.mark = mark; it.n = p.dmg.length; it.pips.clear();
        const inv = 1 / SCALE[p.size], topY = p.size === 'B' ? 0.92 : p.size === 'L' ? 0.95 : tall(p) ? 1.55 : 1.15;
        it.pips.scale.setScalar(inv);
        if (p.size === 'B') { const s = label(String(p.num), '#' + THEME.players[p.owner].toString(16).padStart(6, '0'), p.owner === 2 || p.owner === 5 ? '#17121f' : '#fff'); s.scale.multiplyScalar(0.58); s.position.set(-0.32, topY, 0); it.pips.add(s); }
        if (p.die) { const s = new T.Sprite(new T.SpriteMaterial({ map: dieTex(p.die, p.owner, done), depthTest: false, transparent: true })); s.scale.setScalar(0.46); s.renderOrder = 11; s.position.set(0.52, p.size === 'T' ? 1.45 : topY, 0); it.pips.add(s); }
        if (p.blaze && (p.blaze[1] || !/panique|fournaise/.test(p.blaze[0]))) { const s = label(BLAZE_SIGN[p.blaze[0]], '#ff6a14', '#17121f'); s.scale.multiplyScalar(0.8); s.position.set(0.52, (p.size === 'T' ? 1.45 : topY) + 0.5, 0); it.pips.add(s); }
        if (p.card) { const s = new T.Sprite(new T.SpriteMaterial({ map: iconTex(p.card.used ? 'upgUsed' : 'upg'), depthTest: false, transparent: true })); s.scale.setScalar(0.38); s.renderOrder = 11; s.position.set(-0.48, topY, 0); it.pips.add(s); }
        ['fire', 'acid', 'shield'].filter(k => p[k] && !(k === 'fire' && it.g.hoodFire)).forEach((k, i, l) => { const s = new T.Sprite(new T.SpriteMaterial({ map: iconTex(k), depthTest: false, transparent: true })); s.scale.setScalar(0.5); s.renderOrder = 11; s.position.set(-0.08, topY + 0.18 + (it.n ? 0.45 : 0), (i - (l.length - 1) / 2) * 0.48); it.pips.add(s); });
        if (it.n) { const s = label('*'.repeat(it.n), '#ff4a2e', '#fff'); s.scale.multiplyScalar(0.7); s.position.set(-0.08, topY + 0.18, 0); it.pips.add(s); } }
    }
    for (const pl of v.players) if (pl.drone) {
      const it = put('d' + pl.id, () => {
        const g = new T.Group(), d = model('drone', pl.id); g.add(d);
        const ring = new T.Mesh(GEO.ring, new T.MeshBasicMaterial({ color: THEME.players[pl.id], transparent: true, opacity: 0.9, depthWrite: false })); ring.position.y = 0.13; g.add(ring);
        // Viseur danger tournant sous chaque drone (#9)
        const hazard = new T.Mesh(new T.PlaneGeometry(1.55, 1.55).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: iconTex('reticle'), transparent: true, opacity: 0.8, depthWrite: false }));
        hazard.position.y = 0.15; hazard.renderOrder = 3; g.add(hazard);
        return { g, drone: d, ring, hazard, owner: pl.id };
      }, pl.drone.r, pl.drone.x);
      it.target = null;
      for (const d of pl.chief === 'iris' ? [0, 1, 2, 3, 4, 5] : ARC) {
        const [tr, tx2] = step(pl.drone.r, pl.drone.x, d);
        const foe = v.pieces.find(q => !q.waiting && q.owner !== pl.id && q.owner >= 0 && q.r === tr && q.x === tx2);
        if (foe) { it.target = [px(tr, tx2), pz(tr)]; break; }
      }
    }
    for (const [k, it] of this.items) if (!seen.has(k)) { this.cars.remove(it.g); this.items.delete(k); }
  }

  burst(e) {
    const it = e.piece != null ? this.items.get('p' + e.piece) : null;
    if (it && /s’envole|est projeté de/.test(e.text || '')) it.fly = true;   // son prochain déplacement se fait en l'air
    if (e.kind === 'shot') {
      const a = new T.Vector3(px(...e.from), 0.75, pz(e.from[0])), b = new T.Vector3(px(...e.cell), 0.5, pz(e.cell[0]));
      this.lastShotFrom = [a.x, a.z];
      // Braquage + recul instantané de la tourelle 3D du tireur (M ou U)
      const shPiece = this.v && this.v.pieces.find(p => !p.waiting && p.r === e.from[0] && p.x === e.from[1] && (p.size === 'M' || p.size === 'U'));
      const shItem = (shPiece && this.items.get('p' + shPiece.id)) || it;
      if (shItem && shItem.g.turret) {
        shItem.turretYaw = -Math.atan2(b.z - a.z, b.x - a.x) - (shItem.g.rotation.y || 0);
        shItem.turretHold = 1.15;
        shItem.recoilT = 0.28;
      }
      if (!e.hit) b.add(new T.Vector3(0.6, 0.5, 0.7));
      if (this.nextRocket) {
        this.nextRocket = false;
        this.spawnRocket(a.x, a.z, b.x, b.z, !!e.hit);
      } else {
        for (let i = 0; i < 6; i++) { const m = new T.Mesh(new T.BoxGeometry(0.46, 0.08, 0.08), new T.MeshBasicMaterial({ color: i % 2 ? 0xfff3b0 : 0xffa21f })); m.lookAt(b.clone().sub(a)); m.rotateY(Math.PI / 2); m.userData = { a, b, t: -0.09 * i }; m.visible = false; this.fx.add(m); }
      }
      this.puff(a.x + 0.7, 0.75, a.z, 7, THEME.fire, 0.18, 1.5, 0.3);
      if (e.hit) {
        this.popComic('CLANG!', b.x, 1.85, b.z, '#ffd21f', '#17121f', 1.65);
        this.puff(b.x, 0.65, b.z, 14, [0xfff3b0, 0xffd21f, 0xffffff], 0.12, 4.2, 0.45, 7);
        if (!calm.matches) this.hitstop = 0.065;
        this.focusAction(b.x, b.z, 1.1, 0.28);
        this.cue({ kind: 'flash', tone: 'hit' });
      } else {
        this.popComic('ZING!', b.x, 1.5, b.z, '#fff4dc', '#17121f', 1.2, 0.9);
      }
      return;
    }
    if (e.kind === 'dice' && it && e.dice && e.dice[0][0] === 'brasier') {
      const f = e.dice[0][1], sign = f === 'eteint' ? '' : ' ' + BLAZE_SIGN[f];
      this.popComic(BLAZE_NAME[f].toUpperCase() + sign, it.x, 2.1, it.z, f === 'eteint' ? '#fff4dc' : '#ff6a14', '#17121f', 1.75, 1.6);
    }
    if (e.kind === 'order') {
      const txt = e.text || '';
      if (/^(Turbo|Plein gaz|Aspiration)/.test(txt) && it) {
        it.turboT = 1.6;
        this.popComic(txt.startsWith('Plein gaz') ? 'PLEIN GAZ!' : txt.startsWith('Aspiration') ? 'ASPIRATION!' : 'TURBO!', it.x, 1.9, it.z, '#ff8a00', '#fff', 1.75);
        this.puff(it.x - 0.7, 0.55, it.z, 18, [0x56d8ff, 0xffe04a, 0xff8a00], 0.22, 3.8, 0.55);
        this.cue({ kind: 'speed', tone: 'turbo' });
      } else if (txt.startsWith('Dérapage') || txt.includes('dérape')) {
        if (it) {
          it.driftT = 1.4;
          this.popComic('SKRRR!', it.x, 1.8, it.z, '#ffd21f', '#17121f', 1.65);
          this.puff(it.x - 0.3, 0.2, it.z, 20, [0xfff6e2, 0xeae2d2, 0xd8cec0], 0.3, 2.2, 1.0, -0.4);
          this.addTrack(it.x, it.z, 0.65, 0x1e1824, it.size, true);
        }
        this.cue({ kind: 'speed', tone: 'drift' });
      } else if (txt.startsWith('Harpon') && it) {
        const from = this.lastShotFrom || [it.x - 2.6, it.z];
        this.spawnHarpoon(from[0], from[1], it.x, it.z);
        this.popComic('HARPON!', it.x, 2.0, it.z, '#ffd21f', '#17121f', 1.75);
        this.puff(it.x, 0.65, it.z, 16, THEME.weld, 0.14, 4.0, 0.55, 7);
        this.focusAction(it.x, it.z, 1.15, 0.28);
      } else if (/^(Réparation|Atelier|Pièces)/.test(txt) && it) {
        it.repairT = 1.4; it.bounceT = 0.45;
        this.popComic('CLAC!', it.x, 2.0, it.z, '#a8f4ff', '#17121f', 1.55);
        this.puff(it.x, 0.85, it.z, 24, THEME.weld, 0.11, 4.4, 0.75, 8);
      } else if (/^(Frappe|Escorte)/.test(txt) && e.cell) {
        const x = px(...e.cell), z = pz(e.cell[0]);
        this.popComic('LOCK!', x, 2.1, z, '#e3151b', '#fff', 1.55);
        this.puff(x, 0.15, z, 14, THEME.dust, 0.28, 3.2, 0.7, 0, true);
        this.focusAction(x, z, 0.9, 0.24);
      } else if (txt.startsWith('Roquette') && it) {
        this.nextRocket = true;
        this.popComic('ROQUETTE!', it.x, 2.15, it.z, '#e3151b', '#ffe04a', 1.8);
        this.puff(it.x - 0.5, 1.1, it.z, 18, THEME.smoke, 0.26, 2.8, 0.9, -0.6);
      } else if (txt.startsWith('Largage') && it) {
        this.boom(it.x, it.z, 1.45); this.spawnDebris(it.x, it.z, 4); this.spawnShockwave(it.x, it.z, 0xff6a14, 3.4, 0.58);
        this.popComic('LARGAGE!', it.x, 2.2, it.z, '#ff6a14', '#fff', 1.95);
        this.focusAction(it.x, it.z, 1.3, 0.34, 'LARGAGE !');
        this.cue({ kind: 'flash', tone: 'boom' });
      } else if (txt.includes('pulvérise') && e.cell) {
        const rx = px(...e.cell), rz = pz(e.cell[0]);
        this.puff(rx, 0.4, rz, 22, THEME.rock, 0.24, 4.8, 0.85, 8);
        this.popComic('CRUSH!', rx, 2.0, rz, '#b5562c', '#ffe04a', 1.8);
        this.shake = Math.max(this.shake, 0.22);
      } else if (txt.startsWith('Bouclier') && it) {
        this.popComic('BOUCLIER!', it.x, 2.05, it.z, '#4aa3ff', '#fff', 1.65);
        this.puff(it.x, 0.7, it.z, 16, [0x4aa3ff, 0x8be2ff, 0xffffff], 0.16, 3.0, 0.7, 0, true);
      } else if (txt.startsWith('Ralliement') && it) {
        it.turboT = 1.1;
        this.popComic('MEUTE!', it.x, 1.85, it.z, '#2f9e4f', '#fff', 1.55);
        this.puff(it.x, 0.2, it.z, 12, THEME.dust, 0.24, 2.6, 0.65, 0, true);
      } else if (txt.startsWith('Renfort') && it) {
        it.bounceT = 0.55;
        this.popComic('RENFORT!', it.x, 1.9, it.z, '#ffe04a', '#17121f', 1.65);
        this.puff(it.x, 0.25, it.z, 16, THEME.dust, 0.28, 3.0, 0.8, 0, true);
      }
      return;
    }
    if (e.kind === 'fire' && e.cell) {
      const fx = px(...e.cell), fz = pz(e.cell[0]);
      this.popComic('EN FEU!', fx, 2.0, fz, '#ff6a14', '#ffe04a', 1.7);
      this.puff(fx, 0.5, fz, 18, THEME.fire, 0.24, 3.2, 0.8, -1.2);
      return;
    }
    if (e.kind === 'acid' && e.cell) {
      const ax = px(...e.cell), az = pz(e.cell[0]);
      this.popComic('TOXIQUE!', ax, 1.95, az, '#8fae1f', '#17121f', 1.65);
      this.puff(ax, 0.35, az, 18, MAT.acidPuff, 0.2, 3.0, 0.85, 4);
      return;
    }
    if (e.kind === 'bonus' && it) {
      it.turboT = Math.max(it.turboT, 1.1);
      this.popComic('VROUM!', it.x, 1.85, it.z, '#1fae3c', '#fff', 1.55);
      this.cue({ kind: 'speed', tone: 'bonus' });
      return;
    }
    if (e.kind === 'dice') {
      const txt = e.text || '';
      if (txt.startsWith('Éclats') && it && e.cell) {
        const bx = px(...e.cell), bz = pz(e.cell[0]);
        this.spawnShrapnel(it.x, it.z, bx, bz);
        this.popComic('VRAC!', it.x, 1.9, it.z, '#ff8a00', '#17121f', 1.5);
        this.focusAction((it.x + bx) / 2, (it.z + bz) / 2, 1.1, 0.25);
      } else if (txt.includes('s’envole') && it) {
        it.corkscrew = true;
        this.popComic('ENVOL!', it.x, 2.2, it.z, '#ffd21f', '#17121f', 1.8);
        this.cue({ kind: 'speed', tone: 'turbo' });
      } else if (txt.includes('glisse') && it) {
        it.oilT = 1.4;
        this.popComic('SLIP!', it.x, 1.75, it.z, '#8f55c0', '#fff', 1.45);
        this.puff(it.x, 0.15, it.z, 14, THEME.oil, 0.16, 2.8, 0.7, 7);
      } else if (txt.includes('zigzag') && it) {
        it.dizzyT = 3.2;
      }
      return;
    }
    if (e.kind === 'win') {
      const winner = e.view && e.view.over ? e.view.over.winner : 0;
      const wcol = THEME.players[winner] || THEME.aim;
      const winCar = e.view && e.view.pieces.find(p => p.owner === winner && !p.waiting);
      const fx = this.finishX != null ? this.finishX : winCar ? px(winCar.r, winCar.x) : this.wall + 16;
      const fz = winCar ? pz(winCar.r) : MID;
      this.spawnFireworks(fx, fz, wcol);
      this.popComic('VICTOIRE!', fx, 2.7, fz, '#ffd21f', '#17121f', 2.3, 2.6);
      if (!calm.matches) this.slowmo = { t: 0, dur: 1.1, rate: 0.3 };
      this.focusAction(fx, fz, 2.1, 0.32, 'PHOTO-FINISH !');
      return;
    }
    if (e.kind === 'out') {
      if (!calm.matches) { this.hitstop = 0.08; this.slowmo = { t: 0, dur: 0.75, rate: 0.35 }; }
      this.cue({ kind: 'flash', tone: 'ko' });
      return;
    }
    if (!e.cell) return;
    const x = px(...e.cell), z = pz(e.cell[0]);
    if (e.kind === 'token') {
      this.spawnTokenFlip(x, z);
      if (e.token === 'route') { this.popComic('OUF!', x, 1.75, z, '#1fae3c', '#fff', 1.45); this.puff(x, 0.4, z, 12, [0x4be36d, 0xfff3b0, 0xffffff], 0.16, 2.4, 0.7, 2); }
      else if (e.token === 'mine') { this.popComic('MINE!', x, 1.9, z, '#e3151b', '#ffe04a', 1.7); this.puff(x, 0.25, z, 14, THEME.fire, 0.25, 2.4, 0.65); this.spawnShockwave(x, z, 0xe3151b, 2.5, 0.48); }
      else if (e.token === 'boue') { this.popComic('SPLASH!', x, 1.65, z, '#7a4d33', '#fff4dc', 1.45); this.puff(x, 0.15, z, 16, THEME.mud, 0.22, 2.8, 0.75, 7); }
      else if (e.token === 'huile') { this.popComic('GLISS!', x, 1.65, z, '#2a1d3d', '#ffd21f', 1.45); this.puff(x, 0.15, z, 14, THEME.oil, 0.18, 2.6, 0.7, 6); }
      else if (e.token === 'epave') { this.popComic('ÉPAVE!', x, 1.85, z, '#6d6470', '#fff', 1.55); this.puff(x, 0.2, z, 12, THEME.dust, 0.24, 2.0, 0.7); }
      else if (e.token === 'nappe') { this.popComic('BRASIER!', x, 1.95, z, '#ff6a14', '#ffe04a', 1.75); this.puff(x, 0.3, z, 20, THEME.fire, 0.28, 3.2, 0.85, -1); }
      else if (e.token === 'toxique') { this.popComic('SPLORCH!', x, 1.8, z, '#8fae1f', '#17121f', 1.65); this.puff(x, 0.2, z, 18, MAT.acidPuff, 0.22, 3.0, 0.85, 5); }
      else if (e.token === 'tremplin') { this.popComic('SAUT!', x, 2.0, z, '#ffd21f', '#17121f', 1.75); this.puff(x, 0.2, z, 14, THEME.dust, 0.24, 3.2, 0.65, 2); }
      else if (e.token === 'verre') { this.popComic('ZIIIP!', x, 1.8, z, '#2aa3ad', '#fff', 1.6); this.puff(x, 0.2, z, 14, [0xffffff, 0xa6e6e8, 0x7fcfd4], 0.16, 3.0, 0.7, 4); }
      else if (e.token === 'fosse') { this.popComic('GOUFFRE!', x, 2.0, z, '#3a2430', '#ffd21f', 1.75); this.puff(x, 0.2, z, 22, THEME.dust, 0.26, 2.6, 0.9, 3); }
      else if (e.token === 'citerne') { this.boom(x, z, 1.45); this.spawnShockwave(x, z, 0xff6a14, 3.6, 0.6); this.popComic('KABOOM!', x, 2.2, z, '#e3151b', '#ffe04a', 2.1); this.focusAction(x, z, 1.25, 0.34, 'KABOOM !'); }
      else if (e.token === 'caisse') { this.popComic('BONUS!', x, 1.85, z, '#1fae3c', '#fff', 1.6); this.puff(x, 0.4, z, 16, THEME.weld, 0.14, 3.4, 0.7, 4); }
      return;
    }
    if (e.kind === 'crash') {
      const abordage = (e.text || '').startsWith('Abordage');
      this.puff(x, 0.5, z, abordage ? 28 : 20, [0xfff3b0, 0xffd21f, 0xffffff], 0.14, 4.8, 0.55, 6);
      this.puff(x, 0.3, z, 10, abordage ? THEME.fire : THEME.dust, 0.32, 2.4, 0.85);
      this.spawnDebris(x, z, abordage ? 4 : 2);
      if (abordage) this.spawnShockwave(x, z, 0xff7a00, 2.6, 0.48);
      this.popComic(abordage ? 'ABORDAGE!' : 'CRASH!', x, 1.95, z, abordage ? '#e3151b' : '#ff7a00', abordage ? '#ffe04a' : '#fff', abordage ? 2.0 : 1.85);
      this.shake = Math.max(this.shake, abordage ? 0.28 : 0.22);
      if (!calm.matches) this.hitstop = 0.07;
      this.focusAction(x, z, 1.2, 0.32, abordage ? 'ABORDAGE !' : '');
      this.cue({ kind: 'flash', tone: abordage ? 'boom' : 'crash' });
      return;
    }
    if (e.kind === 'damage') {
      const tp = e.card && e.card.type;
      this.boom(x, z, tp === 'explosion' ? 1.35 : 0.9);
      const word = { explosion: 'KABOOM!', sonne: 'BING!', embardee: 'WHAM!', eclats: 'CRAC!', bosse: 'PAF!', incendie: 'FLAMME!', sequelle: 'CRRRK!' }[tp] || 'BAM!';
      this.popComic(word, x, 2.0, z, tp === 'explosion' || tp === 'incendie' ? '#e3151b' : '#ffe04a', tp === 'explosion' || tp === 'incendie' ? '#ffe04a' : '#17121f', tp === 'explosion' ? 2.05 : 1.6);
      if (tp === 'sonne' && it) it.dizzyT = 3.8;
      if (it) it.bounceT = 0.55;
      if (tp === 'explosion') { this.spawnDebris(x, z, 4); this.spawnShockwave(x, z, 0xff9d1f, 3.0, 0.55); if (!calm.matches) this.hitstop = 0.08; this.focusAction(x, z, 1.25, 0.34, 'KABOOM !'); this.cue({ kind: 'flash', tone: 'boom' }); }
      return;
    }
    if (e.kind === 'kill') {
      this.boom(x, z, 1.55); this.spawnDebris(x, z, 5); this.addCrater(x, z); this.spawnShockwave(x, z, 0xff2b1f, 3.6, 0.62);
      this.popComic('K.O.!', x, 2.25, z, '#e3151b', '#ffe04a', 2.2, 1.45);
      if (!calm.matches) { this.hitstop = 0.085; this.slowmo = { t: 0, dur: 0.72, rate: 0.32 }; }
      this.focusAction(x, z, 1.45, 0.36, 'K.O. !'); this.cue({ kind: 'flash', tone: 'ko' });
    }
  }
  boom(x, z, k) {
    this.puff(x, 0.5, z, 34 * k, THEME.fire, 0.32 * k, 5.4 * k, 0.78);
    this.puff(x, 0.5, z, 8, [0xfff3b0], 0.44 * k, 1.7, 0.36);
    this.puff(x, 0.9, z, 16 * k, THEME.smoke, 0.36 * k, 2.5 * k, 1.55, -0.9, false, 0.3);
    this.puff(x, 0.6, z, 16 * k, [THEME.ink, THEME.metal, THEME.dark], 0.11, 5.6 * k, 1, 9);
    this.puff(x, 0.1, z, 14 * k, THEME.dust, 0.34 * k, 3.6 * k, 0.92, 0, true);
    this.flash.position.set(x, 1.6, z); this.flash.intensity = 2.2 * k; this.shake = Math.max(this.shake, 0.28 * k);
  }
  puff(x, y, z, n, colors, size, speed, life, fall = 0, low = false, wait = 0) {
    for (let i = 0; i < n && this.bits.length < MAX - 40; i++) {
      const a = Math.random() * 6.283, u = low ? 0.08 : Math.random() * 0.9 + 0.1, s = speed * (0.4 + Math.random() * 0.6), c = Math.sqrt(1 - u * u);
      this.bits.push({ x, y, z, vx: Math.cos(a) * c * s, vy: u * s, vz: Math.sin(a) * c * s, s: size * (0.6 + Math.random() * 0.8), t: -wait * (0.6 + Math.random() * 0.8), life: life * (0.6 + Math.random() * 0.6), fall, c: new T.Color(colors[Math.floor(Math.random() * colors.length)]) });
    }
  }

  /* ---------- caméra + sélecteur 3 modes (#5 : classic, chase, heli) ---------- */
  tall() { return document.body.classList.contains('tv') && matchMedia('(orientation:portrait)').matches; }
  behind() { return document.body.classList.contains('tv') ? this.tall() : this.el.clientWidth < this.el.clientHeight * 1.7; }
  center(x) { this.pan = 0; this.at = x; if (!this.look) this.aim(1); }
  aim(k) {
    const b = this.v.base * W, tv = document.body.classList.contains('tv'), tall = this.tall(), back = this.behind(), cm = this.camMode;
    const key = cm + ':' + (tall ? 'tall' : tv ? 'tv' : back ? 'back' : 'side');
    const x = Math.max(b, Math.min(b + 30 * W, ((this.at == null ? this.v.base + 1 : this.at) + 0.2) * W + this.pan)); this.goal = x;

    let dir, fov;
    if (cm === 'chase') {
      dir = tv ? [-0.36, 0.44, 0.82] : back ? [-0.94, 0.34, 0.06] : [-0.82, 0.36, 0.45];
      fov = tv ? 28 : back ? 48 : 40;
    } else if (cm === 'heli') {
      dir = tall ? [-0.08, 0.99, 0] : [0, 0.99, 0.12];
      fov = tv ? 26 : 34;
    } else {
      dir = tall ? [-0.3, 1, 0] : tv ? [0, 0.82, 0.62] : back ? [-0.8, 0.92, 0] : [-0.42, 0.72, 0.62];
      fov = tv ? 24 : back ? 40 : 30;
    }
    const d = new T.Vector3(...dir).normalize();
    const lo = -1, hi = 5 * H + 1, pts = tv ? [[b, lo], [b + 31 * W, lo], [b, hi], [b + 31 * W, hi]] : back ? [[x - 1.5, lo + 0.5], [x - 1.5, hi - 0.5], [x + 7, lo], [x + 7, hi]] : [[x - 5, lo], [x + 12, lo], [x - 4, hi], [x + 9, hi]];
    const mid = new T.Vector3(tv ? b + 15.5 * W : back ? x + 3.6 : x + 3.2, cm === 'chase' ? 0.55 : 0, MID);
    const c = this.probe || (this.probe = new T.PerspectiveCamera()); c.fov = fov; c.aspect = this.cam.aspect; c.updateProjectionMatrix(); c.up.set(0, 1, 0);
    const wide = tall ? 1 - 2 * SIDE / this.el.clientWidth : 0.985;
    let near = 4, far = 170; const p = new T.Vector3();
    for (let i = 0; i < 14; i++) {
      const m = (near + far) / 2; c.position.copy(mid).addScaledVector(d, m); c.lookAt(mid); c.updateMatrixWorld();
      if (pts.every(([a, z]) => { p.set(a, 0, z).project(c); return Math.abs(p.x) < wide && Math.abs(p.y) < (tv ? 0.9 : 1.02) && p.z < 1; })) far = m; else near = m;
    }
    if (cm === 'chase' && !tv) far *= 0.82;
    if (tv && this.actionCam && !calm.matches) {
      const ac = this.actionCam, u = ac.t / ac.dur;
      const w = u < 0.2 ? u / 0.2 : u > 0.65 ? (1 - u) / 0.35 : 1;
      const ease = w * w * (3 - 2 * w);
      mid.x = lerp(mid.x, ac.x, ease * 0.55); mid.z = lerp(mid.z, ac.z, ease * 0.45);
      d.x += (ac.sweep || 0) * Math.sin(u * Math.PI) * ease; d.normalize();
      far *= 1 - ac.strength * ease;
    }
    const pos = mid.clone().addScaledVector(d, far);
    if (!this.look || this.lookKey !== key || k === 1) { this.look = { pos, mid }; this.lookKey = key; } else { this.look.pos.lerp(pos, k); this.look.mid.lerp(mid, k); }
    if (this.cam.fov !== c.fov || this.cam.aspectWas !== c.aspect) { this.cam.fov = c.fov; this.cam.aspectWas = c.aspect; this.cam.updateProjectionMatrix(); }
    const r = tv ? 30 : 13, s = this.sun.shadow.camera;
    if (s.right !== r) { s.left = -r; s.right = r; s.top = tv ? 14 : r; s.bottom = tv ? -14 : -r; s.near = 1; s.far = 80; s.updateProjectionMatrix(); }
  }

  /* ---------- cycle lumineux Midi → Coucher de soleil + teinte de biome + éclairs ---------- */
  updateLighting(dt, mid) {
    const target = this.targetSunset || 0;
    this.sunset += (target - this.sunset) * Math.min(1, dt * 1.4);
    const s = this.sunset;
    let bolt = 0;
    if (this.v && this.v.last && !calm.matches) {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) { this.lightningT = 0.22; this.nextBolt = 5.5 + Math.random() * 4.5; }
      if (this.lightningT > 0) { this.lightningT = Math.max(0, this.lightningT - dt); bolt = Math.sin((this.lightningT / 0.22) * Math.PI) * 0.45; }
    }
    const noonBg = new T.Color(THEME.ground), duskBg = new T.Color(0xc95e3a);
    const noonSun = new T.Color(THEME.sun), duskSun = new T.Color(0xff7236);
    const noonSky = new T.Color(THEME.sky), duskSky = new T.Color(0xff8c4a);
    const noonShade = new T.Color(THEME.shade), duskShade = new T.Color(0x5b2b5c);
    const biomeTint = { fire: 0xd95428, acid: 0xc2c85c, swamp: 0xbba868, rust: 0xd67c46 }[this.dominantBiome];
    this.scene.background.copy(noonBg).lerp(duskBg, s * 0.85);
    if (biomeTint) this.scene.background.lerp(new T.Color(biomeTint), 0.14);
    this.scene.background.lerp(new T.Color(0xfff4e0), bolt);
    this.groundMat.color.copy(noonBg).lerp(duskBg, s * 0.55);
    if (biomeTint) this.groundMat.color.lerp(new T.Color(biomeTint), 0.1);
    this.sun.color.copy(noonSun).lerp(duskSun, s);
    this.sun.intensity = lerp(0.8, 1.05, s) + bolt * 0.9;
    this.hemi.color.copy(noonSky).lerp(duskSky, s);
    this.hemi.groundColor.copy(noonShade).lerp(duskShade, s);
    this.sun.target.position.copy(mid);
    this.sun.position.set(mid.x - lerp(13, 21, s), lerp(22, 8.5, s), mid.z - lerp(11, 15, s));
    this.ground.position.x = mid.x;
    this.mirage.position.x = mid.x;
    this.mirage.material.opacity = calm.matches ? 0 : (0.11 + s * 0.12) * (0.75 + 0.25 * Math.sin(this.time * 3.1));
  }

  frame(rawDt) {
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - rawDt);
      const { pos, mid } = this.look || { pos: this.cam.position, mid: new T.Vector3() };
      const sh = calm.matches ? 0 : this.shake;
      this.cam.position.copy(pos).add(new T.Vector3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh));
      this.cam.lookAt(mid); this.gl.render(this.scene, this.cam);
      return;
    }
    let dt = rawDt;
    if (this.slowmo) {
      this.slowmo.t += rawDt;
      const u = this.slowmo.t / this.slowmo.dur;
      if (u >= 1) this.slowmo = null;
      else dt = rawDt * (u < 0.7 ? this.slowmo.rate : lerp(this.slowmo.rate, 1, (u - 0.7) / 0.3));
    }
    if (this.actionCam) { this.actionCam.t += rawDt; if (this.actionCam.t >= this.actionCam.dur) this.actionCam = null; }

    this.time += dt; const t = this.time;
    this.aim(1 - Math.exp(-rawDt * 5.5));
    const { pos, mid } = this.look, sh = calm.matches ? 0 : this.shake; this.shake = Math.max(0, this.shake - rawDt * 0.75);
    this.cam.position.copy(pos).add(new T.Vector3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh)); this.cam.lookAt(mid);
    this.updateLighting(rawDt, mid);
    this.flash.intensity = Math.max(0, this.flash.intensity - dt * 5.2);
    const lightsOn = this.sunset > 0.42;

    // Pulsation zone mortelle arrière (#9)
    if (this.doomBorder.visible) MAT.dangerBorder.opacity = calm.matches ? 0.55 : 0.35 + 0.4 * Math.abs(Math.sin(t * 4.5));
    // Animation des chevrons de trajectoire et réticule de visée (#6)
    for (const ch of this.guides.children) {
      if (ch.userData.spin && !calm.matches) ch.rotation.y += rawDt * 2.2;
      else if (ch.userData.phase != null && !calm.matches) ch.scale.setScalar(0.85 + 0.25 * Math.sin(t * 6 - ch.userData.phase));
    }

    const wreckTargets = [];
    for (const it of this.items.values()) {
      const g = it.g;
      let moving = false, steer = 0, stepDist = 0;
      if (it.t != null) {
        moving = true;
        const prevT = it.t;
        it.t = Math.min(1, it.t + dt / it.dur); const u = it.arc ? it.t : it.t * it.t * (3 - 2 * it.t), dx = it.x - it.from[0], dz = it.z - it.from[1];
        stepDist = (it.t - prevT) * it.dist;
        g.position.set(it.from[0] + dx * u, it.arc * 4 * u * (1 - u), it.from[1] + dz * u);
        it.yaw = Math.abs(dx) > 0.1 && dx > 0 ? -Math.atan2(dz, dx) * 0.8 * Math.sin(Math.PI * Math.min(1, it.t * 1.05)) : 0;
        steer = Math.max(-0.48, Math.min(0.48, it.yaw * 1.3));
        g.rotation.z = it.arc ? -u * Math.PI * 2 : 0;
        if (!it.drone) {
          it.trackAcc += dt;
          if (it.trail && (it.trackAcc > 0.045 || it.t === 1)) {
            it.trackAcc = 0;
            const at = [g.position.x, g.position.z];
            this.layTracks(it.trail, at, it.oilT > 0 ? OIL_TRACK : tall(it) ? 0x17121f : 0x221b28, it.size, it.driftT > 0); it.trail = at;
          }
          if (!it.arc && Math.random() < dt * 45) this.puff(g.position.x - 0.6, 0.12, g.position.z + (Math.random() - 0.5) * 0.6, 1, it.driftT > 0 ? [0xfff6e2, 0xeae2d2] : THEME.dust, it.driftT > 0 ? 0.3 : 0.24, 0.75, 0.85);
        }
        if (it.t === 1) {
          if (it.arc) { this.puff(it.x, 0.1, it.z, 18, THEME.dust, 0.32, 2.8, 0.85, 0, true); this.shake = Math.max(this.shake, 0.15); it.bounceT = 0.55; }
          else it.brakeT = 0.26;
          it.t = null; g.rotation.z = 0; it.yaw = 0; it.corkscrew = false;
        }
      }
      if (it.drone) {
        it.droneDropT = Math.max(0, (it.droneDropT || 0) - dt);
        const drop = it.droneDropT > 0 ? Math.pow(it.droneDropT / 0.55, 2) * 5.2 : 0;
        it.drone.position.y = 1.15 + drop + Math.sin(t * 2.2 + it.x) * 0.08;
        it.drone.rotors.forEach((m, i) => { m.rotation.y = t * 23 * (i % 2 ? 1 : -1); });
        if (it.hazard && !calm.matches) it.hazard.rotation.y = t * 1.6;
        if (it.drone.beacon) it.drone.beacon.visible = Math.sin(t * 9) > 0;
        if (it.drone.laser) {
          if (it.target && !calm.matches) {
            const dx = it.target[0] - it.x, dz = it.target[1] - it.z, dy = it.drone.position.y - 0.35;
            const len = Math.hypot(dx, dy, dz);
            it.drone.laser.visible = true; it.drone.laser.scale.set(1, len, 1);
            it.drone.laser.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), new T.Vector3(dx, -dy, dz).normalize());
          } else it.drone.laser.visible = false;
        }
        continue;
      }

      it.turboT = Math.max(0, (it.turboT || 0) - dt);
      it.driftT = Math.max(0, (it.driftT || 0) - dt);
      it.repairT = Math.max(0, (it.repairT || 0) - dt);
      it.oilT = Math.max(0, (it.oilT || 0) - dt);
      it.dizzyT = Math.max(0, (it.dizzyT || 0) - dt);
      it.bounceT = Math.max(0, (it.bounceT || 0) - dt);
      it.brakeT = Math.max(0, (it.brakeT || 0) - dt);
      it.turretHold = Math.max(0, (it.turretHold || 0) - dt);
      it.recoilT = Math.max(0, (it.recoilT || 0) - dt);

      // Rotation des roues, braquage, roue voilée (pneu crevé) & roues affaissées (hors service)
      if (g.wheels) {
        it.wheelRot = (it.wheelRot || 0) - stepDist * 4.5 - (it.turboT > 0 ? dt * 16 : 0);
        g.wheels.forEach((w, wi) => {
          w.spin.rotation.z = it.wheelRot / (w.r / 0.21);
          if (w.front) w.pivot.rotation.y += (steer - w.pivot.rotation.y) * Math.min(1, dt * 14);
          w.pivot.rotation.x = it.flatTire && wi === 0 && !calm.matches ? Math.sin(t * (moving ? 26 : 6)) * 0.22 : 0;
          w.pivot.rotation.z = it.out ? (wi % 2 ? 1 : -1) * 0.28 : 0;
        });
      }
      // Tourelle pivotante & recul au tir (Rafistolé M & Tourelle du Mastodonte U)
      if (g.turret) {
        const want = it.turretHold > 0 ? (it.turretYaw || 0) : it.aimYaw != null ? it.aimYaw : 0;
        let diff = want - g.turret.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        g.turret.rotation.y += diff * Math.min(1, dt * 12);
        if (g.turretGun) g.turretGun.position.x = it.recoilT > 0 && !calm.matches ? -Math.sin((it.recoilT / 0.28) * Math.PI) * 0.22 : 0;
      }
      // Suspensions rebondissantes + dégâts progressifs (rattle à 1 dégât, châssis affaissé si hors service)
      if (g.chassis) {
        const bounce = it.bounceT > 0 && !calm.matches ? -Math.sin((it.bounceT / 0.55) * Math.PI * 2.5) * 0.14 * (it.bounceT / 0.55) : 0;
        const rattle = it.hurt === 1 ? 0.022 : 0.009;
        const idle = !it.out && it.owner >= 0 && !calm.matches ? Math.sin(t * (it.hurt === 1 ? 42 : 31) + it.z) * rattle : 0;
        const slump = it.out ? -0.065 : 0;
        g.chassis.position.y = bounce + idle + slump;
        const brakeDive = it.brakeT > 0 && !calm.matches ? -Math.sin((it.brakeT / 0.26) * Math.PI) * 0.12 : 0;
        g.chassis.rotation.z = brakeDive;
      }
      if (g.scorch) g.scorch.visible = it.hurt >= 1 && !it.dead;
      if (g.acidRing) {
        g.acidRing.visible = !!it.acid && !it.dead;
        if (g.acidRing.visible && !calm.matches) g.acidRing.scale.setScalar((it.size === 'B' ? 0.7 : 'PTUC'.includes(it.size) ? 1.25 : 0.95) * (0.94 + 0.1 * Math.sin(t * 5 + it.x)));
      }
      // Fanion au vent du clan Jaune (#2)
      if (g.flag && !calm.matches) g.flag.rotation.y = Math.sin(t * (this.v.last ? 18 : 9) + it.x) * (this.v.last ? 0.45 : 0.25);

      const turn = it.out ? Math.PI : 0; it.spin = it.spin == null ? turn : it.spin + (turn - it.spin) * Math.min(1, dt * 6);
      const driftYaw = it.driftT > 0 && !calm.matches ? 0.78 * Math.sin(Math.min(1, it.driftT) * Math.PI * 0.5) : 0;
      const oilYaw = it.oilT > 0 && !calm.matches ? Math.sin(t * 16) * 0.65 * Math.min(1, it.oilT) : 0;
      g.rotation.y = it.yaw + (it.turn || 0) + it.spin + driftYaw + oilYaw;

      // Inclinaison MotoGP sur La Meute (B), vrille tremplin, ou boitement pneu crevé
      const bikeLean = it.size === 'B' && moving && !calm.matches ? Math.max(-0.52, Math.min(0.52, -it.yaw * 1.25)) : 0;
      const corkRoll = it.corkscrew && it.t != null && !calm.matches ? it.t * Math.PI * 2 : 0;
      const tiltX = it.out ? 0.14 : it.flatTire ? -0.14 : it.hurt === 1 ? 0.08 : 0;
      const wobbleX = (it.dizzyT > 0 || it.oilT > 0) && !calm.matches ? Math.sin(t * 14) * 0.16 : 0;
      g.rotation.x = tiltX + wobbleX + bikeLean + corkRoll;
      if (!it.arc) {
        const wheelie = it.turboT > 0 && !calm.matches ? (it.size === 'B' ? 0.42 : 0.24) * Math.min(1, it.turboT * 1.4) : 0;
        const hurtPitch = it.hurt === 1 ? -0.04 : it.out ? -0.07 : 0;
        g.rotation.z = wheelie + hurtPitch;
      }

      if (g.flames) {
        const showFlames = !it.out && !it.dead && (it.turboT > 0 || moving) && !calm.matches;
        g.flames.visible = showFlames;
        if (showFlames) {
          const boost = it.turboT > 0 ? 1.55 : 0.75;
          const flick = boost * (0.75 + 0.45 * Math.sin(t * 48 + it.z * 3));
          g.flames.children.forEach(f => { f.scale.set(flick, 0.8 + 0.3 * Math.cos(t * 36), 0.8 + 0.3 * Math.cos(t * 36)); f.out.material = it.turboT > 0 ? MAT.flameTurbo : MAT.flameOut; });
        }
      }
      if (g.lights) g.lights.visible = lightsOn && !it.out && !it.dead && it.owner >= 0;
      if (g.shieldDome) {
        g.shieldDome.visible = !!it.shield && !it.dead;
        if (g.shieldDome.visible && !calm.matches) {
          g.shieldDome.rotation.y = t * 1.8;
          MAT.shieldDome.opacity = 0.2 + 0.08 * Math.sin(t * 5);
        }
      }
      if (g.hoodFire) {
        g.hoodFire.visible = (it.fire || (it.out && !calm.matches)) && !it.dead;
        if (g.hoodFire.visible) { const k = it.fire ? 1.05 : 0.5; g.hoodFire.scale.set(k * 0.83, k, 1); if (!calm.matches) g.hoodFire.material = fireMat(Math.floor(t * 11 + it.x)); }
      }
      if (g.stars) { g.stars.visible = it.dizzyT > 0 && !calm.matches; if (g.stars.visible) g.stars.rotation.y = t * 5.5; }
      if (g.wrench) {
        g.wrench.visible = it.repairT > 0 && !calm.matches;
        if (g.wrench.visible) {
          g.wrench.position.y = (tall(it) ? 1.55 : 1.2) + Math.sin(t * 14) * 0.14;
          g.wrench.material.rotation = Math.sin(t * 12) * 0.55;
        }
      }
      if (g.skull) {
        g.skull.visible = !!it.doomed;
        if (g.skull.visible && !calm.matches) g.skull.scale.setScalar(0.5 + Math.sin(t * 7) * 0.08);
      }
      if (it.t == null) g.position.y = it.turboT > 0 && !calm.matches ? 0.06 : 0;
      it.halo.scale.setScalar((calm.matches ? 1 : 1 + Math.sin(t * 5) * 0.05) / SCALE[it.size]);

      if (it.acid && !it.dead && !calm.matches) {
        if (Math.random() < dt * 2.8) this.puff(g.position.x + (Math.random() - 0.5) * 0.5, 0.35, g.position.z + (Math.random() - 0.5) * 0.4, 1, MAT.acidPuff, 0.13, 0.55, 0.9, -0.8);
        if (Math.random() < dt * 4.5) this.puff(g.position.x + (Math.random() - 0.5) * 0.7, 0.42, g.position.z + (Math.random() - 0.5) * 0.45, 1, MAT.acidPuff, 0.085, 0.45, 0.45, 7.5);
      }
      if (it.out || it.owner < 0) {
        wreckTargets.push([g.position.x, g.position.z]);
        if (Math.random() < dt * 8.5) this.puff(g.position.x, 0.72, g.position.z, 1, THEME.smoke, 0.25, 0.6, 1.65, -1.25);
      } else if (it.hurt === 1) {
        if (Math.random() < dt * 2.2) this.puff(g.position.x - 0.2, 0.7, g.position.z, 1, THEME.smoke, 0.14, 0.35, 1.15, -0.9);
        if (!calm.matches && Math.random() < dt * 1.2) this.puff(g.position.x + 0.2, 0.65, g.position.z, 3, [0xffe04a, 0xffffff], 0.07, 2.2, 0.35, 8);
      }
    }

    // Attelages articulés 3D entre Tracteur ↔ Tourelle ↔ Citerne du Mastodonte (#3)
    let hi = 0;
    for (const it of this.items.values()) {
      if (!it.leadKey) continue;
      const lead = this.items.get(it.leadKey);
      if (!lead) continue;
      const a = lead.g.position, b = it.g.position, dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
      if (len < 0.2 || len > 5.5) continue;
      let bar = this.hitches.children[hi];
      if (!bar) {
        bar = new T.Group();
        bar.add(new T.Mesh(FXGEO.hitch, MAT.hitch), new T.Mesh(FXGEO.hitch, MAT.line));
        this.hitches.add(bar);
      }
      bar.visible = true;
      bar.position.set((a.x + b.x) / 2, 0.36 + (a.y + b.y) / 2, (a.z + b.z) / 2);
      bar.rotation.y = -Math.atan2(dz, dx);
      bar.scale.set(Math.max(0.3, len - 0.55), 1, 1);
      hi++;
    }
    for (; hi < this.hitches.children.length; hi++) this.hitches.children[hi].visible = false;

    if (this.mist && !calm.matches) this.mist.position.set(0.14 * Math.sin(t * 0.5), 0, 0.09 * Math.cos(t * 0.37));   // la brume dérive doucement
    if (!calm.matches) {
      for (const [m, o] of this.blazes || []) m.material = fireMat(Math.floor(t * 9 + o));
      if (this.blazes && this.blazes.length && Math.random() < dt * 5) { const [m] = this.blazes[Math.floor(Math.random() * this.blazes.length)], p = m.position; this.puff(p.x, p.y + m.scale.y * 0.8, p.z, 1, Math.random() < 0.5 ? THEME.smoke : THEME.fire, 0.07, 0.5, 0.7); }
      // Bulles vert fluo sur les cases de boue toxique (#3)
      for (const [ax, az] of this.acidCells || []) {
        if (Math.random() < dt * 1.1) this.puff(ax + (Math.random() - 0.5) * 0.9, 0.08, az + (Math.random() - 0.5) * 0.9, 1, MAT.acidPuff, 0.14, 0.65, 1.0, -0.7);
      }
      // Météo & particules d'ambiance par biome de plateau (braises, brume acide, marais, poussière rouille)
      for (const bz of this.biomeZones || []) {
        if (bz.kind === 'sand') continue;
        const rx = lerp(bz.minX, bz.maxX, Math.random()), rz = -2.2 + Math.random() * (5 * H + 4.4);
        if (bz.kind === 'fire' && Math.random() < dt * 6.5) this.puff(rx, 0.25 + Math.random() * 0.6, rz, 1, [0xff7a14, 0xffe04a, 0xe3151b], 0.095, 0.9, 1.35, -1.65);
        else if (bz.kind === 'acid' && Math.random() < dt * 4.2) this.puff(rx, 0.18, rz, 1, MAT.acidPuff, 0.22, 0.45, 1.6, -0.55);
        else if (bz.kind === 'swamp' && Math.random() < dt * 3.8) this.puff(rx, 0.35 + Math.random() * 0.7, rz, 1, [0xd4de9e, 0x99b36b, 0xebe4be], 0.15, 0.55, 1.5, -0.35);
        else if (bz.kind === 'rust' && Math.random() < dt * 3.6) this.puff(rx, 0.15 + Math.random() * 0.5, rz, 1, [0xc96a38, 0xa9552b, 0xf4cd90], 0.17, 1.35, 1.25, -0.2);
      }
    }
    // Vautours au-dessus des épaves / véhicules hors-service (#11)
    this.vultures.forEach((vu, i) => {
      const tgt = wreckTargets.length ? wreckTargets[i % wreckTargets.length] : null;
      if (!tgt || calm.matches || i >= wreckTargets.length * 2) { vu.g.visible = false; return; }
      vu.g.visible = true; vu.angle += dt * (0.9 + (i % 3) * 0.18);
      const rad = 1.3 + (i % 2) * 0.65;
      vu.g.position.set(tgt[0] + Math.cos(vu.angle) * rad, 3.4 + (i % 3) * 0.45 + Math.sin(t * 2 + vu.phase) * 0.18, tgt[1] + Math.sin(vu.angle) * rad);
      vu.g.rotation.y = -vu.angle;
      const flap = Math.sin(t * 6.5 + vu.phase) * 0.42; vu.lw.rotation.x = flap; vu.rw.rotation.x = -flap;
    });

    if (!calm.matches && this.v) {
      const minX = this.v.base * W - 6, maxX = (this.v.base + 34) * W;
      for (const tw of this.tumbleweeds) {
        if (!tw.active) { tw.x = minX + Math.random() * (maxX - minX); tw.active = true; tw.m.visible = true; }
        tw.x += tw.vx * (this.v.last ? 2.2 : 1) * dt; tw.z += Math.sin(t * 0.8 + tw.phase) * 0.15 * dt;
        if (tw.x > maxX) tw.x = minX;
        tw.m.position.set(tw.x, -0.05 + Math.abs(Math.sin(t * 4.2 + tw.phase)) * 0.35, tw.z);
        tw.m.rotation.z -= dt * 5.2; tw.m.rotation.x += dt * 1.4;
      }
    }

    // Tempête de sable diagonale sur le dernier plateau (#8)
    if (this.v && this.v.last && !calm.matches) {
      const sm = new T.Matrix4(), sq = new T.Quaternion().setFromEuler(new T.Euler(0, 0.32, -0.08));
      const baseX = this.v.base * W;
      for (let i = 0; i < MAX_SAND; i++) {
        const sd = this.sandDrops[i];
        sd.x = (sd.x - sd.spd * dt + 52) % 52;
        sd.z = ((sd.z + sd.spd * 0.32 * dt + 8) % 22) - 6;
        sm.compose(new T.Vector3(baseX + sd.x, sd.y, sd.z), sq, new T.Vector3(1, 1, 1));
        this.sandMesh.setMatrixAt(i, sm);
      }
      this.sandMesh.count = MAX_SAND; this.sandMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.sandMesh.count = 0;
    }

    for (const m of [...this.fx.children]) {
      const u = m.userData;
      if (!u || u.a == null) continue;
      u.t += dt / 0.22; m.visible = u.t > 0; m.position.lerpVectors(u.a, u.b, Math.max(0, u.t));
      if (u.t >= 1) { this.fx.remove(m); m.geometry.dispose(); m.material.dispose(); }
    }

    this.rockets = this.rockets.filter(rk => {
      rk.t += dt; const u = Math.min(1, rk.t / rk.dur), arc = Math.sin(u * Math.PI) * 2.4;
      const nx = lerp(rk.ax, rk.bx, u), ny = 0.85 + arc, nz = lerp(rk.az, rk.bz, u);
      const dy = Math.cos(u * Math.PI) * 2.4 * Math.PI;
      rk.g.position.set(nx, ny, nz);
      rk.g.rotation.set(0, -Math.atan2(rk.bz - rk.az, rk.bx - rk.ax), Math.atan2(dy, Math.hypot(rk.bx - rk.ax, rk.bz - rk.az) + 0.1) * 0.45);
      if (Math.random() < dt * 70) {
        this.puff(nx, ny, nz, 1, THEME.smoke, 0.22, 0.7, 0.9, -0.5);
        this.puff(nx, ny, nz, 1, THEME.fire, 0.14, 0.6, 0.35);
      }
      if (u >= 1) {
        if (rk.hit) { this.boom(rk.bx, rk.bz, 1.15); this.spawnShockwave(rk.bx, rk.bz, 0xff7a00, 2.6, 0.5); }
        else this.puff(rk.bx, 0.5, rk.bz, 16, THEME.dust, 0.28, 3.2, 0.7);
        this.fx.remove(rk.g); return false;
      }
      return true;
    });

    this.flips = this.flips.filter(fl => {
      fl.t += rawDt; const u = Math.min(1, fl.t / fl.dur);
      fl.g.position.set(fl.x, 0.12 + Math.sin(u * Math.PI) * 2.15, fl.z);
      fl.g.rotation.set(u * Math.PI * 1.75, 0, u * 0.85);
      fl.g.scale.setScalar(u > 0.72 ? Math.max(0.01, (1 - u) / 0.28) : 1);
      if (u >= 1) { this.fx.remove(fl.g); return false; }
      return true;
    });

    this.shockwaves = this.shockwaves.filter(sw => {
      sw.t += rawDt; const u = Math.min(1, sw.t / sw.dur), ease = 1 - Math.pow(1 - u, 3);
      sw.m.scale.setScalar(lerp(0.25, sw.maxR, ease));
      sw.mat.opacity = 0.92 * (1 - u);
      if (u >= 1) { this.fx.remove(sw.m); sw.mat.dispose(); return false; }
      return true;
    });

    this.harpoons = this.harpoons.filter(hp => {
      hp.t += rawDt; const u = Math.min(1, hp.t / hp.dur);
      const ext = u < 0.28 ? u / 0.28 : u > 0.72 ? (1 - u) / 0.28 : 1;
      const ex = lerp(hp.ax, hp.bx, ext), ez = lerp(hp.az, hp.bz, ext);
      const dx = ex - hp.ax, dz = ez - hp.az, len = Math.max(0.05, Math.hypot(dx, dz)), yaw = -Math.atan2(dz, dx);
      hp.bar.position.set((hp.ax + ex) / 2, 0.65, (hp.az + ez) / 2);
      hp.bar.rotation.y = yaw; hp.bar.scale.set(len, 1, 1);
      hp.head.position.set(ex, 0.65, ez); hp.head.rotation.y = yaw;
      if (u >= 1) { this.fx.remove(hp.g); return false; }
      return true;
    });

    this.shrapnel = this.shrapnel.filter(sh2 => {
      sh2.t += dt; const u = Math.min(1, sh2.t / sh2.dur);
      sh2.m.position.set(lerp(sh2.ax, sh2.bx, u), 0.75 + Math.sin(u * Math.PI) * 2.6, lerp(sh2.az, sh2.bz, u));
      sh2.m.rotation.x += dt * 15; sh2.m.rotation.z += dt * 11;
      if (Math.random() < dt * 55) this.puff(sh2.m.position.x, sh2.m.position.y, sh2.m.position.z, 1, THEME.fire, 0.14, 0.8, 0.35);
      if (u >= 1) { this.puff(sh2.bx, 0.65, sh2.bz, 16, [0xfff3b0, 0xff8a00, 0xffffff], 0.14, 4.2, 0.5, 7); this.fx.remove(sh2.m); sh2.m.material.dispose(); return false; }
      return true;
    });

    this.debris = this.debris.filter(d => {
      d.t += dt; d.vy -= 14 * dt;
      d.g.position.x += d.vx * dt; d.g.position.y += d.vy * dt; d.g.position.z += d.vz * dt;
      if (d.g.position.y < d.r) {
        d.g.position.y = d.r;
        if (Math.abs(d.vy) > 1.2) this.puff(d.g.position.x, 0.08, d.g.position.z, 3, THEME.dust, 0.18, 1.2, 0.45);
        d.vy *= -0.52; d.vx *= 0.82; d.vz *= 0.82;
      }
      d.g.rotation.x += d.rx * dt; d.g.rotation.y += d.ry * dt; d.g.rotation.z += d.rz * dt;
      d.g.scale.setScalar(d.t > d.life - 0.5 ? Math.max(0.01, (d.life - d.t) / 0.5) : 1);
      if (d.t >= d.life) { this.fx.remove(d.g); return false; }
      return true;
    });

    this.pops = this.pops.filter(p => {
      p.t += rawDt; const u = p.t / p.dur;
      if (u >= 1) { this.fx.remove(p.s); p.mat.dispose(); return false; }
      const pop = u < 0.18 ? lerp(0.15, 1.22, u / 0.18) : u < 0.3 ? lerp(1.22, 1.0, (u - 0.18) / 0.12) : 1.0;
      p.s.scale.set(p.scale * pop * 1.45, p.scale * pop * 0.8, 1); p.s.position.y = p.y + u * p.vy;
      p.mat.opacity = u > 0.72 ? (1 - u) / 0.28 : 1;
      return true;
    });

    const fm = new T.Matrix4(), fq = new T.Quaternion(), fe = new T.Euler();
    this.falling = this.falling.filter(f => {
      f.t += dt;
      for (let i = 0; i < f.tiles.length; i++) {
        const tl = f.tiles[i];
        if (f.t > tl.delay) { tl.vy -= 13 * dt; tl.y += tl.vy * dt; tl.rx += tl.vrx * dt; tl.rz += tl.vrz * dt; }
        fq.setFromEuler(fe.set(tl.rx, 0, tl.rz)); fm.compose(new T.Vector3(tl.x, tl.y, tl.z), fq, new T.Vector3(1, 1, 1));
        f.mesh.setMatrixAt(i, fm);
      }
      f.mesh.instanceMatrix.needsUpdate = true;
      if (f.t > 1.75) { this.fx.remove(f.mesh); f.mesh.dispose(); return false; }
      return true;
    });

    this.fireworks = this.fireworks.filter(fw => {
      fw.delay -= rawDt;
      if (fw.delay <= 0) { this.puff(fw.x, fw.y, fw.z, 28, fw.colors, 0.22, 5.2, 1.25, 3.8); this.flash.position.set(fw.x, fw.y, fw.z); this.flash.intensity = 1.4; return false; }
      return true;
    });

    this.stormSurge = Math.max(0, this.stormSurge - dt);
    const wall = this.v.base * W; this.wall += (wall - this.wall) * Math.min(1, dt * 2.5);
    const M = new T.Matrix4(), q = new T.Quaternion(); let n = 0;
    const dust = this.dustColors || (this.dustColors = THEME.dust.map(c => new T.Color(c)));
    const surge = 1 + this.stormSurge * 0.45;
    for (let i = 0; i < 28; i++) {
      const s = (1.1 + hash(i, 1) * 1 + (calm.matches ? 0 : Math.sin(t * (1.3 + this.stormSurge * 2) + i * 2) * 0.16)) * surge;
      M.compose(new T.Vector3(this.wall - 1.9 - hash(i, 2) * 2.6 + this.stormSurge * 0.9, hash(i, 3) * 0.9 - 0.15, -3.2 + i * 0.54), q, new T.Vector3(s, s * 0.92, s));
      this.puffs.setMatrixAt(n, M); this.puffs.setColorAt(n++, dust[i % 3]);
    }
    if (!calm.matches) {
      for (let d2 = 0; d2 < 2; d2++) {
        const bx = this.v.base * W + ((t * 1.4 + d2 * 22) % 44), bz = d2 ? 12.2 : -6.2;
        for (let k2 = 0; k2 < 5 && n < MAX; k2++) {
          const ang = t * 6 + k2 * 1.3, rad = 0.25 + k2 * 0.14;
          M.compose(new T.Vector3(bx + Math.cos(ang) * rad, 0.15 + k2 * 0.42, bz + Math.sin(ang) * rad), q, new T.Vector3(0.24 + k2 * 0.08, 0.22, 0.24 + k2 * 0.08));
          this.puffs.setMatrixAt(n, M); this.puffs.setColorAt(n++, dust[k2 % 3]);
        }
      }
    }
    this.bits = this.bits.filter(b => (b.t += dt) < b.life);
    for (const b of this.bits) {
      if (n >= MAX) break;
      if (b.t < 0) continue;
      b.vy -= b.fall * dt; const drag = b.fall > 0 ? 1 : Math.exp(-dt * 2.4); b.vx *= drag; b.vz *= drag; if (!b.fall) b.vy *= drag;
      b.x += b.vx * dt; b.y = Math.max(0.03, b.y + b.vy * dt); b.z += b.vz * dt;
      const u = b.t / b.life, s = b.s * (b.fall > 0 ? 1 - u * 0.6 : Math.min(1, 0.45 + u * 4) * (u > 0.55 ? 1 - (u - 0.55) / 0.45 : 1));
      M.compose(new T.Vector3(b.x, b.y, b.z), q, new T.Vector3(s, s, s));
      this.puffs.setMatrixAt(n, M); this.puffs.setColorAt(n++, b.c);
    }
    this.puffs.count = n; this.puffs.instanceMatrix.needsUpdate = true; this.puffs.instanceColor.needsUpdate = true;
    const pulse = calm.matches ? 1 : 0.8 + Math.sin(t * 5) * 0.2;
    if (this.tones) for (const k in this.tones) if (!k.endsWith('f')) this.tones[k][0].opacity = (k === 'go' || k === 'plus' || k === 'risk' ? 0.62 : 0.34) * pulse;
    this.gl.render(this.scene, this.cam);
  }

  /* ---------- toucher, glisser, survol, clavier ---------- */
  screen(p) { const v = new T.Vector3(p.x, p.y, p.z).project(this.cam); return [(v.x + 1) / 2 * this.el.clientWidth, (1 - v.y) / 2 * this.el.clientHeight]; }
  hit(cx, cy) {
    const r = this.canvas.getBoundingClientRect(), a = cx - r.left, b = cy - r.top; let best = null;
    for (const p of this.picks) {
      const [x, y] = this.screen(p), [x2, y2] = this.screen({ x: p.x, y: p.y, z: p.z + 0.9 }), size = Math.max(26, Math.hypot(x2 - x, y2 - y)), d = Math.hypot(a - x, b - y);
      if (d < size && (!best || d < best.d)) best = { d, p };
    }
    return best && best.p;
  }
  /** Case sous ce point de l'écran, ou celle du véhicule ou du drone qu'on y voit : [r, x], ou rien hors de la route. */
  cellAt(cx, cy) {
    const v = this.v, b = this.canvas.getBoundingClientRect(), a = cx - b.left, o = cy - b.top; let best = null;
    if (!v) return null;
    for (const p of [...v.pieces.filter(p => !p.waiting), ...v.players.filter(p => p.drone).map(p => p.drone)]) {
      const at = { x: px(p.r, p.x), y: 0.45, z: pz(p.r) }, [x, y] = this.screen(at), [x2, y2] = this.screen({ ...at, z: at.z + 0.9 }), d = Math.hypot(a - x, o - y);
      if (d < Math.max(16, Math.hypot(x2 - x, y2 - y) * 0.65) && (!best || d < best.d)) best = { d, r: p.r, x: p.x };
    }
    if (best) return [best.r, best.x];
    const ray = new T.Raycaster(); ray.setFromCamera({ x: a / b.width * 2 - 1, y: 1 - o / b.height * 2 }, this.cam);
    const g = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -0.1), new T.Vector3());
    if (!g) return null;
    for (let r = 0; r < 6; r++) { const x = Math.round(g.x / W - 0.5 - (r & 1) / 2), d = Math.hypot(px(r, x) - g.x, pz(r) - g.z); if (d < 1 && x >= v.base && x <= v.base + 30 && (!best || d < best.d)) best = { d, r, x }; }
    return best && [best.r, best.x];
  }
  input() {
    const c = this.canvas; let from = null;
    let timer = 0, last = '';
    const show = (e, buzz) => {   // montre le trajet vers la case touchée, sans y aller
      const cell = buzz ? this.cellAt(e.clientX, e.clientY) : null; let p = this.hit(e.clientX, e.clientY);
      if (p && cell && Math.hypot(p.x - px(...cell), p.z - pz(cell[0])) > 0.7) p = null;   // doigt maintenu : la case exacte, pas la case jouable la plus proche
      const k = p ? p.pick : '', key = k + '/' + (cell || '');
      if (key === last) return !!k || !!cell;
      last = key; const ok = !!this.onHold && this.onHold(k, cell, !buzz);
      if (ok && buzz && navigator.vibrate) navigator.vibrate(12);
      return ok;
    };
    const scanHover = cell => {
      const k = cell ? cell[0] + ',' + cell[1] : '';
      if (k === this.hoverCellKey) return;
      this.hoverCellKey = k;
      if (this.onHoverCell) this.onHoverCell(cell);
    };
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('pointerleave', e => { this.updateGuides(null); scanHover(null); if (e.pointerType === 'mouse' && !from && last) show({ clientX: -1e4, clientY: -1e4 }); });
    c.addEventListener('pointerdown', e => { last = ''; scanHover(null); clearTimeout(timer); timer = setTimeout(() => { if (from && !from.drag && show(e, true)) from.hold = true; }, 320); from = { x: e.clientX, y: e.clientY, pan: (this.goal || 0) - ((this.at == null ? this.v.base + 1 : this.at) + 0.2) * W, drag: false }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => {
      if (!from) {
        const h = this.hit(e.clientX, e.clientY);
        c.style.cursor = h ? 'pointer' : 'grab';
        this.updateGuides(h ? h.pick : null);
        if (e.pointerType === 'mouse') { show(e); scanHover(this.cellAt(e.clientX, e.clientY)); }
        return;
      }
      if (from.hold) { show(e, true); return; }
      const dx = e.clientX - from.x, dy = e.clientY - from.y;
      if (Math.hypot(dx, dy) > 9) from.drag = true;
      if (from.drag && !document.body.classList.contains('tv')) this.pan = from.pan + (this.behind() ? dy : -dx) * 0.034 * (this.behind() ? 420 / this.el.clientHeight : 1);
    });
    c.addEventListener('pointerup', e => { const f = from; from = null; clearTimeout(timer); if (f && !f.drag && !f.hold) { const p = this.hit(e.clientX, e.clientY); if (p) this.onPick(p.pick); else { const at = this.onCell && this.cellAt(e.clientX, e.clientY); if (at) this.onCell(at); } } });
    c.addEventListener('pointercancel', () => { from = null; clearTimeout(timer); });
    c.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], n = this.picks.length;
      if (!n || (!d && e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      if (!d) { const p = this.picks[this.cursor]; if (p) this.onPick(p.pick); return; }
      this.cursor = this.cursor < 0 ? (d > 0 ? 0 : n - 1) : (this.cursor + d + n) % n; const p = this.picks[this.cursor];
      if (!this.ring) { this.ring = new T.Mesh(GEO.ring, new T.MeshBasicMaterial({ color: THEME.ink, depthTest: false, transparent: true })); this.ring.renderOrder = 11; }
      this.ring.position.set(p.x, p.y + 0.05, p.z); this.marks.add(this.ring); c.setAttribute('aria-label', p.aria || 'Case'); this.at = p.x / W - 0.2;
      this.updateGuides(p.pick);
    });
  }
}

/** Démo 3D vivante en fond de l'écran d'accueil (#1). */
class HomeDemo {
  constructor(el) {
    this.el = el; this.active = false; this.t = 0;
    const gl = this.gl = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    gl.outputEncoding = T.sRGBEncoding;
    el.replaceChildren(gl.domElement);
    const sc = this.scene = new T.Scene(); sc.background = new T.Color(0xd97342); sc.fog = new T.Fog(0xd97342, 18, 46);
    this.cam = new T.PerspectiveCamera(42, 1, 0.5, 90);
    sc.add(new T.HemisphereLight(0xffa65c, 0x62305a, 0.85));
    const sun = new T.DirectionalLight(0xffcf88, 1.05); sun.position.set(-14, 10, -10); sc.add(sun);
    const ground = new T.Mesh(flat(new T.PlaneGeometry(140, 80)), toon({ color: 0xde8c49 })); ground.position.y = -0.35; sc.add(ground);
    // Ruban de route qui défile
    this.road = new T.Group();
    const tiles = new T.InstancedMesh(GEO.tile, toon({}), 120), m = new T.Matrix4(), c = new T.Color();
    let idx = 0;
    for (let x = -8; x < 12; x++) for (let r = 0; r < 6; r++) {
      const road = r > 0 && r < 5;
      m.setPosition(px(r, x), road ? 0 : 0.08, pz(r) - MID);
      tiles.setMatrixAt(idx, m); tiles.setColorAt(idx++, c.set(road ? THEME.road[(x + r + 20) % 3] : THEME.side[(x + r + 20) % 3]));
    }
    this.road.add(tiles); sc.add(this.road);
    // Décor latéral qui défile (rochers + cactus)
    this.props = [];
    for (let i = 0; i < 16; i++) {
      const isCac = i % 3 === 0, g = shape(isCac ? 'cactus' : 'rock', 0), grp = new T.Group();
      grp.add(new T.Mesh(g, isCac ? MAT.paint : toon({ color: THEME.rock[i % 3] })), new T.Mesh(g, MAT.line));
      grp.position.set(-16 + i * 3.2, -0.35, (i % 2 ? 1 : -1) * (5.2 + hash(i, 7) * 5));
      grp.scale.setScalar(0.8 + hash(i, 9) * 0.7);
      sc.add(grp); this.props.push(grp);
    }
    // 4 bolides Mad Max aux skins de clan (#2) qui se tirent la bourre !
    this.cars = [
      { m: model('P', 0), x: 1.5, z: -0.9, spd: 1.0, ph: 0 },
      { m: model('M', 1), x: -0.6, z: 1.35, spd: 1.15, ph: 1.7 },
      { m: model('L', 2), x: 2.3, z: 1.9, spd: 0.9, ph: 3.1 },
      { m: model('M', 3), x: -1.8, z: -2.1, spd: 1.08, ph: 4.5 },
    ];
    for (const car of this.cars) {
      if (car.m.flames) car.m.flames.visible = true;
      if (car.m.lights) car.m.lights.visible = true;
      sc.add(car.m);
    }
    // Poussière derrière les roues
    this.puffs = new T.InstancedMesh(GEO.puff, toon({ color: 0xfbdca6 }), 48); sc.add(this.puffs);
    this.bits = Array.from({ length: 48 }, (_, i) => ({ x: -2 - (i % 12) * 0.9, y: 0.25, z: (i % 4 - 1.5) * 1.4, life: hash(i, 3), car: i % 4 }));
    new ResizeObserver(() => this.resize()).observe(el);
    let last = 0;
    const loop = t => {
      requestAnimationFrame(loop);
      if (!this.active || document.hidden || !el.clientWidth) return;
      if (t - last < 22) return;
      const dt = Math.min(0.05, (t - last) / 1000); last = t; this.frame(dt);
    };
    requestAnimationFrame(loop);
  }
  setActive(on) { this.active = on; this.el.hidden = !on; if (on) { this.resize(); this.frame(0); } }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 1.5)); this.gl.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  frame(dt) {
    this.t += dt; const t = this.t, speed = calm.matches ? 0 : 9.5;
    this.road.position.x = -((t * speed) % (2 * W));
    for (const p of this.props) { p.position.x -= speed * dt; if (p.position.x < -18) p.position.x += 50; }
    for (const car of this.cars) {
      const m = car.m;
      m.position.set(car.x + Math.sin(t * 0.9 + car.ph) * 0.9, 0, car.z + Math.cos(t * 0.65 + car.ph) * 0.35);
      if (m.chassis) m.chassis.position.y = Math.sin(t * 24 + car.ph) * 0.014;
      if (m.wheels && !calm.matches) for (const w of m.wheels) w.spin.rotation.z -= dt * 16;
      if (m.flag && !calm.matches) m.flag.rotation.y = Math.sin(t * 14 + car.ph) * 0.38;
      if (m.flames && !calm.matches) m.flames.children.forEach(f => f.scale.set(0.9 + 0.5 * Math.sin(t * 42 + car.ph), 0.9, 0.9));
    }
    const M = new T.Matrix4(), q = new T.Quaternion();
    this.bits.forEach((b, i) => {
      b.life += dt * 1.3;
      if (b.life >= 1) {
        b.life = 0; const cm = this.cars[b.car].m.position;
        b.x = cm.x - 0.8; b.y = 0.22; b.z = cm.z + (Math.random() - 0.5) * 0.6;
      } else { b.x -= speed * dt * 0.85; b.y += dt * 0.8; }
      const s = 0.22 + b.life * 0.55;
      M.compose(new T.Vector3(b.x, b.y, b.z), q, new T.Vector3(s, s, s));
      this.puffs.setMatrixAt(i, M);
    });
    this.puffs.instanceMatrix.needsUpdate = true;
    this.cam.position.set(-7.6 + Math.sin(t * 0.35) * 0.5, 3.1 + Math.cos(t * 0.45) * 0.2, 4.4 + Math.sin(t * 0.25) * 0.9);
    this.cam.lookAt(1.8, 0.55, 0);
    this.gl.render(this.scene, this.cam);
  }
}

/** Garage 3D tournant dans l'écran de création de partie (#7). */
class GarageDemo {
  constructor(el) {
    this.el = el; this.active = false; this.t = 0; this.yaw = 0.45; this.drag = null; this.sig = '';
    const gl = this.gl = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power', alpha: true });
    gl.outputEncoding = T.sRGBEncoding;
    gl.domElement.style.cursor = 'grab';
    el.replaceChildren(gl.domElement);
    const sc = this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera(32, 2.2, 0.5, 45);
    sc.add(new T.HemisphereLight(0xffdca8, 0x5c3658, 0.92));
    const sun = new T.DirectionalLight(0xfff0d2, 1.05); sun.position.set(4, 8, 5); sc.add(sun);
    this.stage = new T.Group(); sc.add(this.stage);
    const base = new T.Mesh(new T.CylinderGeometry(3.2, 3.4, 0.24, 24), toon({ color: THEME.ground }));
    base.position.y = -0.13;
    const rim = new T.Mesh(new T.TorusGeometry(3.25, 0.08, 6, 28).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: THEME.ink }));
    rim.position.y = 0;
    this.stage.add(base, rim);
    this.lineup = new T.Group(); this.stage.add(this.lineup);
    gl.domElement.addEventListener('pointerdown', e => { this.drag = { x: e.clientX, yaw: this.yaw }; gl.domElement.setPointerCapture(e.pointerId); });
    gl.domElement.addEventListener('pointermove', e => { if (this.drag) { this.yaw = this.drag.yaw + (e.clientX - this.drag.x) * 0.012; this.frame(0); } });
    gl.domElement.addEventListener('pointerup', () => { this.drag = null; });
    gl.domElement.addEventListener('pointercancel', () => { this.drag = null; });
    new ResizeObserver(() => this.resize()).observe(el);
    let last = 0;
    const loop = t => {
      requestAnimationFrame(loop);
      if (!this.active || document.hidden || !el.clientWidth) return;
      if (t - last < 22) return;
      const dt = Math.min(0.05, (t - last) / 1000); last = t; this.frame(dt);
    };
    requestAnimationFrame(loop);
  }
  setLineup(kind = 'convoi', owner = 0) {
    const key = kind + ':' + owner;
    if (key === this.sig) return;
    this.sig = key; this.lineup.clear(); this.cars = [];
    const put = (k, x, z, ry = 0, sc = 1) => {
      const m = model(k, owner);
      m.position.set(x, 0, z); m.rotation.y = ry; m.scale.multiplyScalar(sc);
      if (m.flames) m.flames.visible = true;
      this.lineup.add(m); this.cars.push(m);
    };
    if (kind === 'meute') {
      [[1.15, 0, 0], [0.25, -0.95, 0.14], [0.25, 0.95, -0.14], [-0.85, -0.62, 0.08], [-0.85, 0.62, -0.08]].forEach(([x, z, r]) => put('B', x, z, r, 1.45));
    } else if (kind === 'camion') {
      put('T', 1.65, 0, 0, 1.0); put('U', -0.05, 0, 0, 1.0); put('C', -1.7, 0, 0, 1.0);
      for (const hx of [0.82, -0.88]) {
        const b = new T.Mesh(FXGEO.hitch, MAT.hitch); b.position.set(hx, 0.3, 0); b.scale.set(0.65, 1, 1); this.lineup.add(b);
      }
    } else {
      put('P', -0.75, 0, 0, 1.15); put('M', 0.9, -1.0, 0.18, 1.15); put('L', 1.05, 1.0, -0.18, 1.15);
    }
    this.frame(0);
  }
  setActive(on) { this.active = on; this.el.hidden = !on; if (on) { this.resize(); this.frame(0); } }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 1.5)); this.gl.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  frame(dt) {
    this.t += dt;
    if (!this.drag && !calm.matches) this.yaw += dt * 0.55;
    this.stage.rotation.y = this.yaw;
    for (let i = 0; i < (this.cars || []).length; i++) {
      const m = this.cars[i];
      if (m.chassis && !calm.matches) m.chassis.position.y = Math.sin(this.t * 22 + i) * 0.012;
      if (m.wheels && !calm.matches) for (const w of m.wheels) w.spin.rotation.z -= dt * 8;
      if (m.flag && !calm.matches) m.flag.rotation.y = Math.sin(this.t * 10 + i) * 0.35;
      if (m.flames && !calm.matches) m.flames.children.forEach(f => f.scale.set(0.75 + 0.35 * Math.sin(this.t * 36 + i), 0.85, 0.85));
    }
    this.cam.position.set(0, 3.0, 7.6);
    this.cam.lookAt(0, 0.55, 0);
    this.gl.render(this.scene, this.cam);
  }
}

/** Portrait d'un véhicule pour les fiches, dessiné une seule fois. */
const shots = {};
function portrait(gl, kind, owner) {
  const key = kind + owner;
  if (!shots[key]) {
    const s = new T.Scene(), m = model(kind, owner), c = new T.PerspectiveCamera(17.5, 1.5, 0.1, 30), l = new T.DirectionalLight(THEME.sun, 1.0); l.position.set(-2, 5, 4);
    if ('TUC'.includes(kind)) { m.scale.multiplyScalar(1.06); m.position.y = -0.05; }
    if (kind === 'B') { m.scale.multiplyScalar(2.6); m.position.y = -0.1; }
    if ('LMP'.includes(kind)) m.scale.multiplyScalar({ L: 1.65, M: 1.32, P: 1.0 }[kind]);
    s.add(m, l, new T.HemisphereLight(THEME.sky, THEME.shade, 0.95)); c.position.set(3.2, 2.9, 4.3); c.lookAt(0.05, 0.62, 0);
    const rt = new T.WebGLRenderTarget(240, 160, { samples: 4, encoding: T.sRGBEncoding }), old = gl.getClearAlpha(); gl.setClearAlpha(0); gl.setRenderTarget(rt); gl.clear(); gl.render(s, c);
    const b = new Uint8Array(240 * 160 * 4); gl.readRenderTargetPixels(rt, 0, 0, 240, 160, b); gl.setRenderTarget(null); gl.setClearAlpha(old); rt.dispose();
    const cv = document.createElement('canvas'); cv.width = 240; cv.height = 160; const g = cv.getContext('2d'), im = g.createImageData(240, 160);
    for (let y = 0; y < 160; y++) im.data.set(b.subarray((159 - y) * 960, (160 - y) * 960), y * 960);
    g.putImageData(im, 0, 0); shots[key] = cv.toDataURL();
  }
  return shots[key];
}
root.ConvoisBoard.Board3D = Board3D; root.ConvoisBoard.HomeDemo = HomeDemo; root.ConvoisBoard.GarageDemo = GarageDemo; root.ConvoisBoard.portrait = portrait;
})(window);
