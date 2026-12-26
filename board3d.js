/* La route en 3D. Même interface que board.js (vue du dessus, gardée en secours sans WebGL) :
   draw(vue, {cells, live, focus}), burst(événement), center(colonne).
   Repère : +X vers l'avant de la course, +Z vers la droite (ligne F), +Y vers le haut. */
(function (root) {
'use strict';
if (!root.THREE) return;
root.THREE.ColorManagement.legacyMode = false;   // couleurs fidèles à THEME
const T = root.THREE, { PLATES, step } = root.Convois, { terrain } = root.ConvoisBoard;

const SIDE = 122;   // largeur des cartes de joueur en portrait, comme --side-w dans style.css

/* ---------- style : tout ce qui change d'une piste graphique à l'autre ---------- */
const THEME = {
  ink: 0x17121f, ground: 0xe9a558, dune: [0xf0b469, 0xd98a45, 0xc97538], joint: 0x8d7f8f,
  road: [0xb9a8b4, 0xb2a0ad, 0xc0afba], side: [0xf3c574, 0xefbd69, 0xf6cd82], mud: [0x7a4d33, 0x714530], rock: [0xb5562c, 0xc96a38, 0xa04a26],
  players: [0xe8412e, 0x2b8fd0, 0xf7c21c, 0x8f55c0], wreck: 0x6d6470,
  metal: 0xa59fb0, dark: 0x37303f, tyre: 0x2a2432, glass: 0x9fe0e6, cream: 0xf6ead0, cactus: 0x3f9160,
  dust: [0xffecc4, 0xfbdca6, 0xf4cd90], smoke: [0x4a4350, 0x5d5563, 0x38323e], fire: [0xffe04a, 0xff9d1f, 0xf0432a, 0xfff3b0],
  sign: 0xe3151b, pick: 0xffffff, go: 0x1fae3c, plus: 0xffffff, risk: 0xff7a00, aim: 0xffd21f, bad: 0xff2f1f, sun: 0xfff0d2, sky: 0xffd9a0, shade: 0x9a6a8a,
};
const W = Math.sqrt(3), H = 1.5, MID = 2.5 * H;
const px = (r, x) => (x + (r & 1) / 2 + 0.5) * W, pz = r => r * H;
const hash = (a, b = 0, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
const calm = matchMedia('(prefers-reduced-motion: reduce)');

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
const MODELS = {
  L(c) {
    const k = new Kit(), { metal, dark, cream } = THEME;
    k.wheel(0.21, 0.2, -0.4, 0.37).wheel(0.21, 0.2, -0.4, -0.37).wheel(0.15, 0.13, 0.42, 0.33).wheel(0.15, 0.13, 0.42, -0.33);
    k.rod(0.035, 0.7, dark, [-0.4, 0.21, 0], [Math.PI / 2, 0, 0]).rod(0.03, 0.62, dark, [0.42, 0.15, 0], [Math.PI / 2, 0, 0]);
    k.box(0.72, 0.17, 0.38, c, [-0.12, 0.27, 0], { front: 0.85 }).box(0.5, 0.15, 0.32, c, [0.46, 0.25, 0], { front: 0.35, top: 0.9 });
    k.box(0.26, 0.24, 0.3, metal, [-0.52, 0.42, 0], { top: 0.8 });
    for (const s of [-1, 1]) k.rod(0.035, 0.36, dark, [-0.62, 0.58, s * 0.12], [0, 0, 0.5]).rod(0.025, 0.36, cream, [-0.24, 0.52, s * 0.17]).rod(0.025, 0.42, cream, [0.08, 0.48, s * 0.15], [0, 0, 0.75]);
    k.rod(0.025, 0.36, cream, [-0.24, 0.69, 0], [Math.PI / 2, 0, 0]);
    return k.ball(0.11, cream, [-0.12, 0.48, 0], 1).box(0.1, 0.05, 0.17, dark, [-0.04, 0.5, 0]).box(0.05, 0.05, 0.62, c, [0.68, 0.2, 0]);
  },
  M(c) {
    const k = new Kit(), { metal, dark, glass } = THEME;
    for (const x of [-0.42, 0.42]) for (const s of [-1, 1]) k.wheel(0.21, 0.19, x, s * 0.4);
    k.box(1.3, 0.22, 0.64, c, [-0.02, 0.33, 0], { front: 0.9 }).box(0.44, 0.27, 0.56, c, [0.12, 0.56, 0], { top: 0.76 }).box(0.36, 0.17, 0.585, glass, [0.12, 0.56, 0], { top: 0.88 });
    k.box(0.3, 0.09, 0.32, dark, [0.45, 0.48, 0], { top: 0.8 });
    k.box(0.5, 0.05, 0.46, dark, [-0.39, 0.46, 0]);
    for (const s of [-1, 1]) k.box(0.56, 0.12, 0.06, c, [-0.38, 0.5, s * 0.29]).rod(0.035, 0.42, metal, [-0.14, 0.66, s * 0.31]);
    k.rod(0.15, 0.14, metal, [-0.4, 0.55, 0]).rod(0.045, 0.62, dark, [-0.08, 0.78, 0], X).box(0.22, 0.17, 0.17, metal, [-0.4, 0.74, 0]);
    k.box(0.09, 0.2, 0.74, metal, [0.68, 0.27, 0]);
    for (const z of [-0.3, -0.1, 0.1, 0.3]) k.rod(0.06, 0.2, metal, [0.81, 0.27, z], X, 5, 0);
    return k;
  },
  P(c) {
    const k = new Kit(), { metal, dark, glass, cream } = THEME;
    for (const x of [-0.62, -0.24, 0.5]) for (const s of [-1, 1]) k.wheel(0.21, 0.2, x, s * 0.42);
    k.box(1.5, 0.14, 0.56, dark, [-0.05, 0.3, 0]);
    k.rod(0.36, 0.94, cream, [-0.4, 0.68, 0], X, 14);
    for (const x of [-0.78, -0.4, -0.02]) k.rod(0.38, 0.13, c, [x, 0.68, 0], X, 14);
    k.box(0.46, 0.6, 0.68, c, [0.42, 0.62, 0], { top: 0.88 }).box(0.36, 0.2, 0.7, glass, [0.46, 0.74, 0], { top: 0.96 }).box(0.24, 0.3, 0.58, c, [0.72, 0.46, 0]);
    for (const s of [-1, 1]) k.rod(0.05, 0.75, metal, [0.14, 0.9, s * 0.36]);
    k.box(0.36, 0.34, 0.95, metal, [0.92, 0.26, 0], { front: 0.12, top: 0.8 });
    k.rod(0.14, 0.12, metal, [-0.4, 1.08, 0]);
    for (const s of [-1, 1]) k.rod(0.04, 0.5, dark, [-0.12, 1.14, s * 0.07], X);
    for (const x of [-0.6, -0.2]) for (const s of [-1, 1]) k.rod(0.06, 0.22, metal, [x, 0.7, s * 0.44], [s * Math.PI / 2, 0, 0], 5, 0);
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
};
const gradient = (() => { const t = new T.DataTexture(new Uint8Array([150, 215, 255]), 3, 1, T.RedFormat); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; })();
const toon = o => new T.MeshToonMaterial({ gradientMap: gradient, ...o });
const outline = w => new T.ShaderMaterial({
  side: T.BackSide, uniforms: { w: { value: w }, c: { value: new T.Color(THEME.ink) } },
  vertexShader: 'attribute vec3 push; uniform float w; void main(){ vec4 p = vec4(position + push * w, 1.0);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\ngl_Position = projectionMatrix * modelViewMatrix * p; }',
  fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0); }',
});
const MAT = { paint: toon({ vertexColors: true }), faded: toon({ vertexColors: true, color: 0x8a7f86 }), dead: toon({ vertexColors: true, color: 0x6b636b }), line: outline(0.045), rockline: outline(0.05) };
const shapes = {}, SCALE = { L: 1.24, M: 1.2, P: 1.08, E: 1.15, drone: 1.15 };
const shape = (kind, owner) => shapes[kind + owner] || (shapes[kind + owner] = MODELS[kind](THEME.players[owner]).geometry());
function model(kind, owner) {
  const g = new T.Group(), geo = shape(kind, owner), body = new T.Mesh(geo, MAT.paint), edge = new T.Mesh(geo, MAT.line);
  body.castShadow = true; g.add(body, edge); g.scale.setScalar(SCALE[kind]); g.body = body; g.edge = edge;
  if (kind === 'drone') {
    g.rotors = [1, 3, 5, 7].map(a => { const m = new T.Mesh(new T.CylinderGeometry(0.27, 0.27, 0.02, 14), new T.MeshBasicMaterial({ color: 0xfff6e2, transparent: true, opacity: 0.62 })); m.position.set(Math.cos(a * Math.PI / 4) * 0.52, 0.14, Math.sin(a * Math.PI / 4) * 0.52); const b = new T.Mesh(new T.BoxGeometry(0.5, 0.03, 0.05), new T.MeshBasicMaterial({ color: THEME.ink })); m.add(b); g.add(m); return m; });
  }
  return g;
}
const labels = {};
function label(text, bg, fg) {
  const key = text + bg + fg;
  if (!labels[key]) {
    const c = document.createElement('canvas'), n = text.length > 2 || text === '**' ? 200 : 128; c.width = n; c.height = 128;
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
const hexShape = r => { const s = new T.Shape(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; s[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a)); } s.closePath(); return s; };
const flat = g => g.rotateX(-Math.PI / 2);
const ringShape = (() => { const s = hexShape(0.93); s.holes.push(hexShape(0.76)); return s; })();
const GEO = { fill: flat(new T.ShapeGeometry(hexShape(0.93))), ring: flat(new T.ShapeGeometry(ringShape)), puff: new T.IcosahedronGeometry(1, 1), tile: new T.CylinderGeometry(0.975, 0.985, 0.4, 6).translate(0, -0.2, 0) };
const HALO = { focus: new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }), live: new T.MeshBasicMaterial({ color: THEME.aim, transparent: true, depthWrite: false }) };
const height = { '=': 0, '.': 0.1, '~': -0.07, '#': 0.1 };

const MAX = 420;   // bouffées de poussière, fumée, feu et débris simultanées
class Board3D {
  constructor(el, onPick) {
    this.el = el; this.onPick = onPick; this.items = new Map(); this.picks = []; this.sig = ''; this.pan = 0; this.look = null; this.shake = 0; this.time = 0;
    const gl = this.gl = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    gl.outputEncoding = T.sRGBEncoding; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
    this.canvas = gl.domElement; this.canvas.tabIndex = 0; this.canvas.setAttribute('role', 'application'); this.canvas.setAttribute('aria-label', 'Route en 3D. Flèches pour choisir une case, Entrée pour valider.');
    el.replaceChildren(this.canvas); el.classList.add('three');
    const sc = this.scene = new T.Scene(); sc.background = new T.Color(THEME.ground);
    this.cam = new T.PerspectiveCamera(34, 1, 1, 260);
    sc.add(new T.HemisphereLight(THEME.sky, THEME.shade, 0.66));
    const sun = this.sun = new T.DirectionalLight(THEME.sun, 0.8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03; sc.add(sun, sun.target);
    this.flash = new T.PointLight(0xffa030, 0, 9, 1.6); sc.add(this.flash);
    this.ground = new T.Mesh(flat(new T.PlaneGeometry(400, 160)), toon({ color: THEME.ground })); this.ground.position.y = -0.36; this.ground.receiveShadow = true; sc.add(this.ground);
    this.world = new T.Group(); this.marks = new T.Group(); this.cars = new T.Group(); this.fx = new T.Group(); sc.add(this.world, this.marks, this.cars, this.fx);
    this.puffs = new T.InstancedMesh(GEO.puff, toon({}), MAX); this.puffs.frustumCulled = false; this.puffs.setColorAt(0, new T.Color(1, 1, 1)); sc.add(this.puffs);
    this.bits = []; this.wall = 0;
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
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.gl.setPixelRatio(Math.min(devicePixelRatio, w > 1500 ? 1.5 : 2)); this.gl.setSize(w, h, false);
    this.cam.aspect = w / h; this.look = null; if (this.v) this.frame(0);
  }

  /* ---------- décor ---------- */
  build(v) {
    this.world.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.userData.own) { o.geometry.dispose(); } }); this.world.clear();
    const at = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), col = new T.Color(), up = [], put = (m, i, x, y, z, ry, s) => { q.setFromEuler(e.set(0, ry, 0)); at.compose(new T.Vector3(x, y, z), q, Array.isArray(s) ? new T.Vector3(...s) : new T.Vector3(s, s, s)); m.setMatrixAt(i, at); };
    const tiles = new T.InstancedMesh(GEO.tile, toon({}), 180); tiles.receiveShadow = true;
    const rocks = [], ruts = [], cracks = [];
    let i = 0;
    for (let c = v.base; c < v.base + 30; c++) for (let r = 0; r < 6; r++) {
      const t = terrain(v, r, c), p = t === '=' ? THEME.road : t === '.' ? THEME.side : t === '~' ? THEME.mud : THEME.rock, x = px(r, c), z = pz(r), h = hash(r, c);
      put(tiles, i, x, height[t], z, 0, 1); tiles.setColorAt(i++, col.set(p[Math.floor(h * p.length)]));
      if (t === '#') rocks.push([x, 0, z, h * 6, 0.95 + h * 0.3, h]);
      if (t === '~') ruts.push([x, z, h]);
      if (t === '=' && h > 0.72) cracks.push([x, z, h]);
      if (t === '.' && h > 0.8) up.push([x + 0.35, z - 0.3, h]);
      const k = v.tokens[r + ',' + c];
      if (k) this.token(k, x, height[t], z);
    }
    this.world.add(tiles);
    // bas-côtés naturels, de part et d'autre de la route
    const far = [];
    for (let c = v.base - 14; c < v.base + 48; c++) for (const s of [0, 1]) {
      const h = hash(c, s, 3), z = s ? 5 * H + 2.6 + hash(c, s, 4) * 6 : -2.8 - hash(c, s, 4) * 8, x = c * W;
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
    // dunes
    const dg = new T.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), dm = new T.InstancedMesh(dg, toon({}), 14); dm.receiveShadow = true; dm.frustumCulled = false;
    const b0 = Math.floor(v.base / 10);
    for (let n = 0; n < 14; n++) { const k = b0 * 2 - 3 + (n >> 1), s = n % 2; put(dm, n, k * 8.7 + hash(k, s) * 6, -0.4, s ? 18 + hash(k, s, 1) * 4 : -11.5 - hash(k, s, 1) * 5, 0, [9 + hash(k, s, 2) * 7, 1 + hash(k, s, 3) * 1.6, 6]); dm.setColorAt(n, col.set(THEME.dune[Math.floor(hash(k, s, 4) * 3)])); }
    this.world.add(dm);
    // séparations entre plateaux, puis arrivée
    for (const pl of v.plates.slice(1)) for (let r = 0; r < 6; r++) { const m = new T.Mesh(new T.BoxGeometry(0.07, 0.03, 0.62), toon({ color: THEME.ink })); m.position.set(px(r, pl.base) - W / 2, 0.11, pz(r)); m.userData.own = 1; this.world.add(m); }
    if (v.last) this.finish(px(0, v.base + 30) - W / 2 + 0.5);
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
  token(kind, x, y, z) {
    if (kind === '?') {
      // panneau de danger : triangle rouge à fond blanc, dressé face à la caméra
      if (!shapes.sign) {
        const up = [-Math.PI / 2, 0, 0], tri = (r, h) => new T.CylinderGeometry(r, r, h, 3);
        shapes.sign = new Kit().add(tri(0.72, 0.1), THEME.sign, [0, 0, 0], up).add(tri(0.44, 0.04), 0xffffff, [0, 0, 0.045], up).geometry();
        const c = document.createElement('canvas'); c.width = c.height = 128; const d = c.getContext('2d'); d.fillStyle = '#17121f';
        d.beginPath(); d.moveTo(47, 8); d.lineTo(81, 8); d.lineTo(73, 82); d.lineTo(55, 82); d.fill(); d.beginPath(); d.arc(64, 105, 15, 0, 7); d.fill();
        const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; shapes.bang = new T.MeshBasicMaterial({ map: t, transparent: true }); shapes.pane = new T.PlaneGeometry(0.42, 0.42);
      }
      const g = new T.Group(), m = new T.Mesh(shapes.sign, MAT.paint), s = new T.Mesh(shapes.pane, shapes.bang); m.castShadow = true; s.position.set(0, 0.03, 0.07); g.add(m, new T.Mesh(shapes.sign, MAT.line), s);
      g.rotation.order = 'YXZ'; g.rotation.set(-0.55, this.behind() ? -Math.PI / 2 : document.body.classList.contains('tv') ? 0 : -0.6, 0); g.position.set(x, y + 0.36, z); this.world.add(g);
    } else if (kind === 'huile') {
      if (!shapes.oil) { shapes.oil = new T.SphereGeometry(0.5, 18, 6); shapes.oilm = new T.MeshPhongMaterial({ color: 0x15101c, specular: 0xb9a8ff, shininess: 60 }); }
      for (const [a, b, s] of [[0, 0, 1.1], [0.42, 0.3, 0.55], [-0.4, 0.28, 0.5], [0.2, -0.42, 0.45]]) { const m = new T.Mesh(shapes.oil, shapes.oilm); m.scale.set(s, 0.06, s * 0.85); m.position.set(x + a, y + 0.01, z + b); this.world.add(m); }
    }
  }

  /* ---------- état de la partie ---------- */
  draw(v, { cells = [], live = [], focus = null } = {}) {
    const first = !this.v; this.v = v; this.focus = focus;
    const sig = JSON.stringify([v.plates, v.tokens, v.last, this.behind(), document.body.className]);
    if (sig !== this.sig) { this.sig = sig; this.build(v); }
    if (first) this.wall = v.base * W;
    const msig = JSON.stringify([cells, live]);
    if (msig !== this.msig) {
      this.msig = msig; this.marks.clear(); this.picks = []; this.cursor = -1;
      for (const c of cells) {
        const tone = ['bad', 'aim', 'go', 'plus', 'risk'].includes(c.tone) ? c.tone : 'pick', dim = c.dim || c.tone === 'free', t = terrain(v, c.r, c.x), y = (height[t] || 0) + 0.04, x = px(c.r, c.x), z = pz(c.r), key = tone + (c.dim ? '-f' : c.tone === 'free' ? 'f' : '');
        const m = this.tones || (this.tones = {});
        if (!m[key]) m[key] = [new T.MeshBasicMaterial({ color: THEME[tone], transparent: true, opacity: c.dim ? 0.2 : dim ? 0.12 : 0.5, depthWrite: false }), new T.MeshBasicMaterial({ color: THEME[tone], transparent: true, opacity: c.dim ? 0.55 : dim ? 0.35 : 1, depthWrite: false })];
        for (const [g, mat] of [[GEO.fill, m[key][0]], [GEO.ring, m[key][1]]]) { const o = new T.Mesh(g, mat); o.position.set(x, y, z); o.renderOrder = 2; this.marks.add(o); }
        if (c.label) { const s = tone === 'bad' ? label('✕', '#ff2f1f', '#fff') : tone === 'aim' ? label(String(c.label), '#ffd21f', '#17121f') : label(String(c.label), '#17121f', '#fff'); const occ = v.pieces.some(p => !p.waiting && p.r === c.r && p.x === c.x); s.position.set(x, occ ? 1.75 : y + 0.35, z); this.marks.add(s); }
        if (c.pick) this.picks.push({ pick: c.pick, x, y, z, aria: c.aria });
      }
      for (const id of live) { const p = v.pieces.find(q => q.id === id); if (p && !p.waiting) this.picks.push({ pick: 'piece:' + id, x: px(p.r, p.x), y: 0.35, z: pz(p.r), aria: 'Véhicule' }); }
    }
    const seen = new Set();
    const put = (key, make, r, x) => {
      seen.add(key); let it = this.items.get(key); const tx = px(r, x), tz = pz(r);
      if (!it) { it = make(); it.g.position.set(tx, 0, tz); it.x = tx; it.z = tz; it.yaw = 0; it.lift = 0; this.cars.add(it.g); this.items.set(key, it); }
      if (it.x !== tx || it.z !== tz) { const d = Math.hypot(tx - it.g.position.x, tz - it.g.position.z); it.from = [it.g.position.x, it.g.position.z]; it.x = tx; it.z = tz; it.t = 0; it.dur = d > 2.4 ? 0.75 : 0.3; it.arc = d > 2.4 ? 1.1 + d * 0.22 : 0; it.dist = d; }
      return it;
    };
    for (const p of v.pieces) {
      if (p.waiting) continue;
      const it = put('p' + p.id, () => { const g = model(p.size, p.owner); const pips = new T.Group(), halo = new T.Mesh(GEO.ring, HALO.focus); halo.position.y = 0.13; halo.renderOrder = 3; g.add(pips, halo); return { g, pips, halo, size: p.size }; }, p.r, p.x);
      it.owner = p.owner; it.out = p.dmg.length > 1; it.hurt = p.dmg.length; it.dead = p.owner >= 0 && !v.players[p.owner].alive;
      it.g.body.material = it.dead ? MAT.dead : it.out ? MAT.faded : MAT.paint; it.halo.visible = live.includes(p.id) || focus === p.id; it.halo.material = live.includes(p.id) ? HALO.live : HALO.focus;
      if (it.n !== p.dmg.length) { it.n = p.dmg.length; it.pips.clear(); if (it.n) { const s = label('*'.repeat(it.n), '#ff4a2e', '#fff'); s.scale.multiplyScalar(0.72); s.position.set(-0.1, p.size === 'P' ? 1.75 : 1.35, 0); it.pips.add(s); } }
    }
    for (const pl of v.players) if (pl.drone) put('d' + pl.id, () => {
      const g = new T.Group(), d = model('drone', pl.id); g.add(d);
      const ring = new T.Mesh(GEO.ring, new T.MeshBasicMaterial({ color: THEME.players[pl.id], transparent: true, opacity: 0.9, depthWrite: false })); ring.position.y = 0.13; g.add(ring); return { g, drone: d };
    }, pl.drone.r, pl.drone.x);
    for (const [k, it] of this.items) if (!seen.has(k)) { this.cars.remove(it.g); this.items.delete(k); }
  }
  burst(e) {
    if (e.kind === 'shot') {
      const a = new T.Vector3(px(...e.from), 0.75, pz(e.from[0])), b = new T.Vector3(px(...e.cell), 0.5, pz(e.cell[0]));
      if (!e.hit) b.add(new T.Vector3(0.6, 0.5, 0.7));
      for (let i = 0; i < 5; i++) { const m = new T.Mesh(new T.BoxGeometry(0.42, 0.07, 0.07), new T.MeshBasicMaterial({ color: i % 2 ? 0xfff3b0 : 0xffa21f })); m.lookAt(b.clone().sub(a)); m.rotateY(Math.PI / 2); m.userData = { a, b, t: -0.1 * i }; m.visible = false; this.fx.add(m); }
      this.puff(a.x + 0.7, 0.75, a.z, 5, THEME.fire, 0.16, 1.2, 0.3);
      return;
    }
    if (!e.cell) return;
    const x = px(...e.cell), z = pz(e.cell[0]);
    if (e.kind === 'token' && e.token !== 'route') this.puff(x, 0.2, z, 8, e.token === 'mine' ? THEME.fire : THEME.dust, 0.22, 1.6, 0.6);
    if (e.kind === 'crash') { this.puff(x, 0.5, z, 16, [0xfff3b0, 0xffd21f, 0xffffff], 0.13, 4.5, 0.5, 5); this.puff(x, 0.3, z, 8, THEME.dust, 0.3, 1.8, 0.8); this.shake = 0.16; }
    if (e.kind === 'damage' || e.kind === 'kill') this.boom(x, z, e.kind === 'kill' ? 1.45 : 0.85);
  }
  boom(x, z, k) {
    this.puff(x, 0.5, z, 30 * k, THEME.fire, 0.3 * k, 5.2 * k, 0.75); this.puff(x, 0.5, z, 6, [0xfff3b0], 0.42 * k, 1.6, 0.35); this.puff(x, 0.9, z, 14 * k, THEME.smoke, 0.34 * k, 2.4 * k, 1.5, -0.9, false, 0.32);
    this.puff(x, 0.6, z, 14 * k, [THEME.ink, THEME.metal, THEME.dark], 0.1, 5.5 * k, 1, 9); this.puff(x, 0.1, z, 12 * k, THEME.dust, 0.32 * k, 3.4 * k, 0.9, 0, true);
    this.flash.position.set(x, 1.6, z); this.flash.intensity = 1.8 * k; this.shake = Math.max(this.shake, 0.24 * k);
  }
  puff(x, y, z, n, colors, size, speed, life, fall = 0, low = false, wait = 0) {
    for (let i = 0; i < n && this.bits.length < MAX; i++) {
      const a = Math.random() * 6.283, u = low ? 0.08 : Math.random() * 0.9 + 0.1, s = speed * (0.4 + Math.random() * 0.6), c = Math.sqrt(1 - u * u);
      this.bits.push({ x, y, z, vx: Math.cos(a) * c * s, vy: u * s, vz: Math.sin(a) * c * s, s: size * (0.6 + Math.random() * 0.8), t: -wait * (0.6 + Math.random() * 0.8), life: life * (0.6 + Math.random() * 0.6), fall, c: new T.Color(colors[Math.floor(Math.random() * colors.length)]) });
    }
  }

  /* ---------- caméra ---------- */
  /** Vue plateau sur un écran en hauteur : la route monte, les joueurs sont de chaque côté (voir .three-on en portrait dans style.css). */
  tall() { return document.body.classList.contains('tv') && matchMedia('(orientation:portrait)').matches; }
  /** L'avant de la route est-il en haut de l'écran ? */
  behind() { return document.body.classList.contains('tv') ? this.tall() : this.el.clientWidth < this.el.clientHeight * 1.7; }
  center(x) { this.pan = 0; this.at = x; if (!this.look) this.aim(1); }
  aim(k) {
    const b = this.v.base * W, tv = document.body.classList.contains('tv'), tall = this.tall(), back = this.behind(), key = tall ? 'tall' : tv ? 'tv' : back ? 'back' : 'side';
    const x = Math.max(b, Math.min(b + 30 * W, ((this.at == null ? this.v.base + 1 : this.at) + 0.2) * W + this.pan)); this.goal = x;
    const dir = tall ? [-0.3, 1, 0] : tv ? [0, 0.82, 0.62] : back ? [-0.8, 0.92, 0] : [-0.42, 0.72, 0.62], d = new T.Vector3(...dir).normalize();
    const lo = -1, hi = 5 * H + 1, pts = tv ? [[b, lo], [b + 31 * W, lo], [b, hi], [b + 31 * W, hi]] : back ? [[x - 1.5, lo + 0.5], [x - 1.5, hi - 0.5], [x + 7, lo], [x + 7, hi]] : [[x - 5, lo], [x + 12, lo], [x - 4, hi], [x + 9, hi]];
    const mid = new T.Vector3(tv ? b + 15.5 * W : back ? x + 3.6 : x + 3.2, 0, tv ? MID : MID);
    const c = this.probe || (this.probe = new T.PerspectiveCamera()); c.fov = tv ? 24 : back ? 40 : 30; c.aspect = this.cam.aspect; c.updateProjectionMatrix(); c.up.set(0, 1, 0);
    const wide = tall ? 1 - 2 * SIDE / this.el.clientWidth : 0.985;   // les cartes des joueurs couvrent les bords
    let near = 4, far = 170; const p = new T.Vector3();
    for (let i = 0; i < 14; i++) {
      const m = (near + far) / 2; c.position.copy(mid).addScaledVector(d, m); c.lookAt(mid); c.updateMatrixWorld();
      if (pts.every(([a, z]) => { p.set(a, 0, z).project(c); return Math.abs(p.x) < wide && Math.abs(p.y) < (tv ? 0.9 : 1.02) && p.z < 1; })) far = m; else near = m;
    }
    const pos = mid.clone().addScaledVector(d, far);
    if (!this.look || this.lookKey !== key || k === 1) { this.look = { pos, mid }; this.lookKey = key; } else { this.look.pos.lerp(pos, k); this.look.mid.lerp(mid, k); }
    if (this.cam.fov !== c.fov || this.cam.aspectWas !== c.aspect) { this.cam.fov = c.fov; this.cam.aspectWas = c.aspect; this.cam.updateProjectionMatrix(); }
    const r = tv ? 30 : 13, s = this.sun.shadow.camera;
    if (s.right !== r) { s.left = -r; s.right = r; s.top = tv ? 14 : r; s.bottom = tv ? -14 : -r; s.near = 1; s.far = 80; s.updateProjectionMatrix(); }
  }
  frame(dt) {
    this.time += dt; const t = this.time;
    this.aim(1 - Math.exp(-dt * 5));
    const { pos, mid } = this.look, sh = calm.matches ? 0 : this.shake; this.shake = Math.max(0, this.shake - dt * 0.7);
    this.cam.position.copy(pos).add(new T.Vector3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh)); this.cam.lookAt(mid);
    this.sun.target.position.copy(mid); this.sun.position.set(mid.x - 13, 22, mid.z - 11); this.ground.position.x = mid.x;
    this.flash.intensity = Math.max(0, this.flash.intensity - dt * 5);
    for (const it of this.items.values()) {
      const g = it.g;
      if (it.t != null) {
        it.t = Math.min(1, it.t + dt / it.dur); const u = it.arc ? it.t : it.t * it.t * (3 - 2 * it.t), dx = it.x - it.from[0], dz = it.z - it.from[1];
        g.position.set(it.from[0] + dx * u, it.arc * 4 * u * (1 - u), it.from[1] + dz * u);
        it.yaw = Math.abs(dx) > 0.1 && dx > 0 ? -Math.atan2(dz, dx) * 0.8 * Math.sin(Math.PI * Math.min(1, it.t * 1.05)) : 0; g.rotation.z = it.arc ? -u * Math.PI * 2 : 0;
        if (!it.drone && Math.random() < dt * 40) this.puff(g.position.x - 0.6, 0.12, g.position.z + (Math.random() - 0.5) * 0.6, 1, THEME.dust, 0.24, 0.7, 0.8);
        if (it.t === 1) { if (it.arc) { this.puff(it.x, 0.1, it.z, 14, THEME.dust, 0.3, 2.6, 0.8, 0, true); this.shake = Math.max(this.shake, 0.12); } it.t = null; g.rotation.z = 0; it.yaw = 0; }
      }
      if (it.drone) { it.drone.position.y = 1.15 + Math.sin(t * 2.2 + it.x) * 0.08; it.drone.rotors.forEach((m, i) => { m.rotation.y = t * 23 * (i % 2 ? 1 : -1); }); continue; }
      const turn = it.out ? Math.PI : 0; it.spin = it.spin == null ? turn : it.spin + (turn - it.spin) * Math.min(1, dt * 6);
      g.rotation.y = it.yaw + it.spin;
      const idle = !it.out && it.owner >= 0 && !calm.matches ? Math.sin(t * 31 + it.z) * 0.008 : 0; if (it.t == null) g.position.y = idle; it.halo.scale.setScalar((calm.matches ? 1 : 1 + Math.sin(t * 5) * 0.05) / SCALE[it.size]);
      if ((it.out || it.owner < 0) && Math.random() < dt * 5) this.puff(g.position.x, 0.7, g.position.z, 1, THEME.smoke, 0.2, 0.5, 1.5, -1.2);
      else if (it.hurt === 1 && Math.random() < dt * 1.6) this.puff(g.position.x - 0.2, 0.7, g.position.z, 1, THEME.smoke, 0.12, 0.35, 1.1, -0.9);
    }
    for (const m of [...this.fx.children]) { const u = m.userData; u.t += dt / 0.22; m.visible = u.t > 0; m.position.lerpVectors(u.a, u.b, Math.max(0, u.t)); if (u.t >= 1) { this.fx.remove(m); m.geometry.dispose(); m.material.dispose(); } }
    // nuage de poussière qui avale l'arrière de la route
    const wall = this.v.base * W; this.wall += (wall - this.wall) * Math.min(1, dt * 2.5);
    const M = new T.Matrix4(), q = new T.Quaternion(); let n = 0;
    const dust = this.dustColors || (this.dustColors = THEME.dust.map(c => new T.Color(c)));
    for (let i = 0; i < 26; i++) { const s = 1.1 + hash(i, 1) * 1 + (calm.matches ? 0 : Math.sin(t * 1.3 + i * 2) * 0.13); M.compose(new T.Vector3(this.wall - 1.9 - hash(i, 2) * 2.6 , hash(i, 3) * 0.7 - 0.2, -3.2 + i * 0.56), q, new T.Vector3(s, s * 0.9, s)); this.puffs.setMatrixAt(n, M); this.puffs.setColorAt(n++, dust[i % 3]); }
    this.bits = this.bits.filter(b => (b.t += dt) < b.life);
    for (const b of this.bits) {
      if (n >= MAX) break;
      if (b.t < 0) continue;
      b.vy -= b.fall * dt; const drag = b.fall > 0 ? 1 : Math.exp(-dt * 2.4); b.vx *= drag; b.vz *= drag; if (!b.fall) b.vy *= drag;
      b.x += b.vx * dt; b.y = Math.max(0.03, b.y + b.vy * dt); b.z += b.vz * dt;
      const u = b.t / b.life, s = b.s * (b.fall > 0 ? 1 - u * 0.6 : Math.min(1, 0.45 + u * 4) * (u > 0.55 ? 1 - (u - 0.55) / 0.45 : 1)); M.compose(new T.Vector3(b.x, b.y, b.z), q, new T.Vector3(s, s, s)); this.puffs.setMatrixAt(n, M); this.puffs.setColorAt(n++, b.c);
    }
    this.puffs.count = n; this.puffs.instanceMatrix.needsUpdate = true; this.puffs.instanceColor.needsUpdate = true;
    const pulse = calm.matches ? 1 : 0.8 + Math.sin(t * 5) * 0.2; if (this.tones) for (const k in this.tones) if (!k.endsWith('f')) this.tones[k][0].opacity = (k === 'go' || k === 'plus' || k === 'risk' ? 0.62 : 0.34) * pulse;
    this.gl.render(this.scene, this.cam);
  }

  /* ---------- toucher, glisser, clavier ---------- */
  screen(p) { const v = new T.Vector3(p.x, p.y, p.z).project(this.cam); return [(v.x + 1) / 2 * this.el.clientWidth, (1 - v.y) / 2 * this.el.clientHeight]; }
  hit(cx, cy) {
    const r = this.canvas.getBoundingClientRect(), a = cx - r.left, b = cy - r.top; let best = null;
    for (const p of this.picks) {
      const [x, y] = this.screen(p), [x2, y2] = this.screen({ x: p.x, y: p.y, z: p.z + 0.9 }), size = Math.max(26, Math.hypot(x2 - x, y2 - y)), d = Math.hypot(a - x, b - y);
      if (d < size && (!best || d < best.d)) best = { d, p };
    }
    return best && best.p;
  }
  input() {
    const c = this.canvas; let from = null;
    c.addEventListener('pointerdown', e => { from = { x: e.clientX, y: e.clientY, pan: (this.goal || 0) - ((this.at == null ? this.v.base + 1 : this.at) + 0.2) * W, drag: false }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => {
      if (!from) { c.style.cursor = this.hit(e.clientX, e.clientY) ? 'pointer' : 'grab'; return; }
      const dx = e.clientX - from.x, dy = e.clientY - from.y;
      if (Math.hypot(dx, dy) > 9) from.drag = true;
      if (from.drag && !document.body.classList.contains('tv')) this.pan = from.pan + (this.behind() ? dy : -dx) * 0.034 * (this.behind() ? 420 / this.el.clientHeight : 1);
    });
    c.addEventListener('pointerup', e => { const f = from; from = null; if (f && !f.drag) { const p = this.hit(e.clientX, e.clientY); if (p) this.onPick(p.pick); } });
    c.addEventListener('pointercancel', () => { from = null; });
    c.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], n = this.picks.length;
      if (!n || (!d && e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      if (!d) { const p = this.picks[this.cursor]; if (p) this.onPick(p.pick); return; }
      this.cursor = this.cursor < 0 ? (d > 0 ? 0 : n - 1) : (this.cursor + d + n) % n; const p = this.picks[this.cursor];
      if (!this.ring) { this.ring = new T.Mesh(GEO.ring, new T.MeshBasicMaterial({ color: THEME.ink, depthTest: false, transparent: true })); this.ring.renderOrder = 11; }
      this.ring.position.set(p.x, p.y + 0.05, p.z); this.marks.add(this.ring); c.setAttribute('aria-label', p.aria || 'Case'); this.at = p.x / W - 0.2;
    });
  }
}

/** Portrait d'un véhicule pour les fiches, dessiné une seule fois. */
const shots = {};
function portrait(gl, kind, owner) {
  const key = kind + owner;
  if (!shots[key]) {
    const s = new T.Scene(), m = model(kind, owner), c = new T.PerspectiveCamera(17.5, 1.5, 0.1, 30), l = new T.DirectionalLight(THEME.sun, 1.0); l.position.set(-2, 5, 4);
    s.add(m, l, new T.HemisphereLight(THEME.sky, THEME.shade, 0.95)); c.position.set(3.2, 2.9, 4.3); c.lookAt(0.05, 0.62, 0);
    const rt = new T.WebGLRenderTarget(240, 160, { samples: 4, encoding: T.sRGBEncoding }), old = gl.getClearAlpha(); gl.setClearAlpha(0); gl.setRenderTarget(rt); gl.clear(); gl.render(s, c);
    const b = new Uint8Array(240 * 160 * 4); gl.readRenderTargetPixels(rt, 0, 0, 240, 160, b); gl.setRenderTarget(null); gl.setClearAlpha(old); rt.dispose();
    const cv = document.createElement('canvas'); cv.width = 240; cv.height = 160; const g = cv.getContext('2d'), im = g.createImageData(240, 160);
    for (let y = 0; y < 160; y++) im.data.set(b.subarray((159 - y) * 960, (160 - y) * 960), y * 960);
    g.putImageData(im, 0, 0); shots[key] = cv.toDataURL();
  }
  return shots[key];
}
root.ConvoisBoard.Board3D = Board3D; root.ConvoisBoard.portrait = portrait;
})(window);
