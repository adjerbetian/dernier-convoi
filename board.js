/* Dessin de la route. Ne connaît que la vue publique d'une partie : c'est ici, et dans style.css,
   que se branchera le style graphique choisi. */
(function (root) {
'use strict';
const { ROOM, GROUND, PLATES, ROWS } = root.Convois;
const R = 34, W = Math.sqrt(3) * R, H = 1.5 * R, TOP = 30;
const cx = (r, x) => (x + (r & 1) / 2 + 0.5) * W, cy = r => TOP + R + r * H;
const hex = k => [0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 6 + i * Math.PI / 3; return (R * k * Math.cos(a)).toFixed(1) + ',' + (R * k * Math.sin(a)).toFixed(1); }).join(' ');
const HEX = hex(1.01), INNER = hex(0.86);
const NS = 'http://www.w3.org/2000/svg';

const wheels = (l, w) => [-1, 1].map(s => [-0.32, 0.32].map(f => `<rect class="tyre" x="${f * l - 5}" y="${s * w / 2 - 3}" width="10" height="6" rx="2"/>`).join('')).join('');
const CAR = {
  L: wheels(34, 20) + '<path class="body" d="M-15-7h20l11 4v6l-11 4h-20z"/><rect class="glass" x="-4" y="-5" width="8" height="10" rx="2"/>',
  M: wheels(42, 26) + '<rect class="body" x="-22" y="-11" width="43" height="22" rx="5"/><rect class="shade" x="-19" y="-8" width="17" height="16" rx="2"/><path class="glass" d="M3-8h6l3 3v10l-3 3h-6z"/>',
  P: wheels(50, 32) + '<rect class="body" x="-27" y="-14" width="36" height="28" rx="3"/><path class="shade" d="M-23-10h28v4h-28zM-23-2h28v4h-28zM-23 6h28v4h-28z"/><rect class="body" x="11" y="-12" width="16" height="24" rx="4"/><rect class="glass" x="18" y="-9" width="5" height="18" rx="2"/>',
  B: '<rect class="wheel" x="-15" y="-3" width="10" height="6" rx="2"/><rect class="wheel" x="6" y="-2" width="10" height="4" rx="2"/><path class="body" d="M-9-4h12l6 4-6 4h-12z"/><circle class="glass" r="4"/>',
  T: wheels(54, 32) + '<path class="shade" d="M20-17h8l6 17-6 17h-8z"/><rect class="body" x="-10" y="-13" width="32" height="26" rx="4"/><rect class="glass" x="10" y="-10" width="6" height="20" rx="2"/><rect class="shade" x="-28" y="-8" width="17" height="16" rx="2"/>',
  U: wheels(50, 30) + '<path class="shade" d="M24-2h12v4H24z"/><rect class="body" x="-25" y="-13" width="50" height="26" rx="3"/><circle class="shade" r="10"/><rect class="glass" x="2" y="-3" width="24" height="6" rx="2"/>',
  C: wheels(50, 30) + '<path class="shade" d="M24-2h12v4H24z"/><rect class="body" x="-27" y="-13" width="52" height="26" rx="13"/><path class="shade" d="M-14-13h5v26h-5zM6-13h5v26H6z"/>',
  E: '<path class="wreck" d="M-16-6l8-5 6 4 9-5 9 8-3 9-10 4-6-3-9 4-6-7z"/><path class="wreck2" d="M-8-3l7 3 6-4 4 5-7 5z"/>',
};
const DRONE = '<path class="arm" d="M-11-11L11 11M11-11L-11 11"/><circle class="rotor" cx="-11" cy="-11" r="6"/><circle class="rotor" cx="11" cy="-11" r="6"/><circle class="rotor" cx="-11" cy="11" r="6"/><circle class="rotor" cx="11" cy="11" r="6"/><circle class="core" r="7"/>';
const TOKEN = {
  nappe: '', toxique: '', verre: '', fosse: '<polygon class="pit" points="' + INNER + '"/><path class="pit2" d="M-20-8l9 4 8-7 9 6 13-5"/>', tremplin: '', citerne: '', caisse: '',
  '?': '<polygon class="danger-rim" points="' + INNER + '"/><path class="hidden-token" d="M0-21L22 17H-22z"/><path class="tk" d="M-3-9h6l-1.2 13.5h-3.6z"/><circle class="tk" cy="10.5" r="2.8"/>',
  huile: '<path class="oil" d="M-20 2c0-12 12-15 19-12s17 0 18 9-9 9-14 14-23 1-23-11z"/><path class="oil2" d="M-10-2c3-5 9-6 13-4"/>',
  mine: '<g stroke="#17121f" stroke-width="3" stroke-linecap="round"><path d="M0-19V19M-19 0H19M-13-13L13 13M13-13L-13 13"/><circle r="12" fill="#e3151b"/></g><circle cx="-4" cy="-4" r="3" fill="#fff"/>',
  epave: '', boue: '', route: '',
};
const cls = { '*': 'blaze', x: 'acid', v: 'glaze', s: 'salt', '>': 'ramp', '=': 'road', '.': 'side', '~': 'mud', '#': 'rock', '°': 'fog' };
const DECO = { v: '<path class="shine" d="M-16 8L4-14M-6 14L14-8M8 14l6-6"/>', s: '<path class="crust" d="M-18-4l10-8 9 6 3 12-10 8-11-5zM4 6l14-4M1-6l9-11"/>', '*': '<path class="flame" d="M0-16c2 8 12 11 12 21a12 12 0 0 1-24 0c0-6 4-8 5-13 3 2 4 4 4 6 3-4 4-9 3-14z"/>', x: '<path class="slime" d="M-14 5q5-7 11-2t13-3M-10-8q6-5 12 0"/><circle class="slime2" cx="-5" cy="10" r="3"/><circle class="slime2" cx="9" cy="-9" r="4"/>', '>': '<path class="chev" d="M-12-12L-1 0-12 12M1-12L12 0 1 12"/>', '=': '', '.': '', '~': '<path class="blob" d="M-14 5q5-7 11-2t13-3M-10-8q6-5 12 0"/>', '#': '<path class="stone" d="M-18 11l3-19 12-9 14 6 7 14-6 11-16 4z"/><path class="stone2" d="M-3-17l14 6 7 14-14-3z"/>' };

function terrain(v, r, x) {
  const t = v.tokens[r + ',' + x];
  const pl = v.plates[Math.floor((x - v.base) / 10)];
  if (!pl || r < 0 || r > 5) return null;
  if (v.seen && !v.seen[r + ',' + x]) return '°';   // Explorateurs : pas encore découverte
  const c = v.rubble && v.rubble[r + ',' + x] ? '.' : PLATES[pl.face][r + 1][x - pl.base];
  if (GROUND[t]) return GROUND[t];
  return c === '?' ? '=' : c === '!' ? '.' : c >= '2' && c <= '4' ? (r === 0 || r === 5 ? '.' : '=') : c;
}

class Board {
  constructor(el, onPick) {
    this.el = el; this.pieces = new Map(); this.sig = '';
    el.innerHTML = `<svg class="route" role="group" aria-label="Route"><g class="world"><g class="ground"></g><g class="marks"></g><g class="cars"></g><g class="fx"></g></g></svg>`;
    this.svg = el.firstChild; this.g = c => el.querySelector('.' + c);
    const pick = e => { const t = e.target.closest('[data-pick]'); if (t) onPick(t.dataset.pick); };
    let timer = 0, held = false;
    const at = t => { const c = t && t.closest('[data-cell]'); return c ? c.dataset.cell.split(',').map(Number) : null; };
    const show = (t, hover) => !!this.onHold && this.onHold(t && t.dataset.pick || '', at(t), hover);
    el.addEventListener('pointerdown', e => { held = false; clearTimeout(timer); const t = e.target; timer = setTimeout(() => { held = show(t.closest('[data-pick]') || t); }, 320); });
    for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, () => clearTimeout(timer));
    el.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') show(e.target.closest('[data-pick]'), true); });
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('click', e => { if (held) held = false; else if (e.target.closest('[data-pick]')) pick(e); else if (this.onCell && at(e.target)) this.onCell(at(e.target)); });
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { if (e.target.closest('[data-pick]')) e.preventDefault(); pick(e); } });
  }
  /** cells : [{r, x, label, tone, pick}], live : véhicules que l'on peut choisir, focus : véhicule mis en avant. */
  draw(v, { cells = [], live = [], focus = null } = {}) {
    this.v = v;
    const full = (31.6) * W, hgt = cy(5) + R + 6;
    this.svg.setAttribute('viewBox', `0 0 ${full.toFixed(0)} ${hgt.toFixed(0)}`);
    this.g('world').setAttribute('transform', `translate(${(-v.base * W).toFixed(1)} 0)`);
    const sig = JSON.stringify([v.plates, v.tokens, v.rubble, v.last, v.seen]);
    if (sig !== this.sig) {
      this.sig = sig;
      let s = '';
      for (const pl of v.plates) {
        if (!v.seen || Object.keys(v.seen).some(k => { const x = +k.split(',')[1]; return x >= pl.base && x < pl.base + 10; })) s += `<text class="plate" x="${cx(0, pl.base) - W / 2 + 6}" y="20">${PLATES[pl.face][0]}</text>`;
        for (let r = 0; r < 6; r++) for (let i = 0; i < 10; i++) {
          const x = pl.base + i, t = terrain(v, r, x), k = v.tokens[r + ',' + x], hidden = k === '?';
          s += `<g data-cell="${r},${x}" transform="translate(${cx(r, x).toFixed(1)} ${cy(r)})"><polygon class="hex ${hidden ? 'danger-hex' : cls[t]}${i === 0 ? ' seam' : ''}" points="${HEX}"/>${hidden ? '' : DECO[t] || ''}${k ? TOKEN[k] : ''}${i === 0 ? `<text class="coord" x="${-W / 2 + 5}" y="4">${ROWS[r]}</text>` : ''}</g>`;
        }
      }
      if (v.last) for (let r = 0; r < 6; r++) for (let q = 0; q < 8; q++)
        s += `<rect class="${q % 2 ? 'fin1' : 'fin2'}" x="${cx(r, v.base + 30) - W / 2 + 2 + (q % 2) * 0}" y="${cy(r) - H / 2 + q * H / 8}" width="9" height="${H / 8}"/><rect class="${q % 2 ? 'fin2' : 'fin1'}" x="${cx(r, v.base + 30) - W / 2 + 11}" y="${cy(r) - H / 2 + q * H / 8}" width="9" height="${H / 8}"/>`;
      this.g('ground').innerHTML = s;
    }
    this.g('marks').innerHTML = cells.map(c => `<g data-cell="${c.r},${c.x}" class="mark ${c.tone || ''}${c.dim ? " dim" : ""}" ${c.pick ? `data-pick="${c.pick}" tabindex="0" role="button" aria-label="${c.aria || c.label || ''}"` : ''} transform="translate(${cx(c.r, c.x).toFixed(1)} ${cy(c.r)})"><polygon points="${INNER}"/></g>`).join('');
    // véhicules et drones
    const seen = new Set(), put = (key, r, x, make, c, dy = 0) => {
      seen.add(key);
      let g = this.pieces.get(key);
      if (!g) { g = document.createElementNS(NS, 'g'); g.innerHTML = make; this.g('cars').append(g); this.pieces.set(key, g); }
      g.setAttribute('class', c); g.dataset.cell = r + ',' + x; g.style.transform = `translate(${cx(r, x).toFixed(1)}px,${cy(r) + dy}px)`;
      return g;
    };
    for (const p of v.pieces) {
      if (p.waiting) continue;
      const out = p.dmg.length >= ROOM(p), dead = p.owner >= 0 && !v.players[p.owner].alive;
      const two = p.size === 'B' ? v.pieces.filter(q => q.size === 'B' && !q.waiting && q.r === p.r && q.x === p.x) : [];
      const g = put('p' + p.id, p.r, p.x, `<g class="spin">${CAR[p.size]}</g><g class="pips"></g>`, `car c${p.owner} ${out ? 'broken' : ''} ${dead ? 'dead' : ''} ${focus === p.id ? 'focus' : ''} ${live.includes(p.id) ? 'live' : ''}`, two.length > 1 ? (two.indexOf(p) ? 12 : -12) : 0);
      g.lastChild.innerHTML = p.dmg.map((_, i) => `<circle cx="${-4 + i * 9}" cy="-20" r="4"/>`).join('');
      if (live.includes(p.id)) { g.dataset.pick = 'piece:' + p.id; g.setAttribute('tabindex', 0); g.setAttribute('role', 'button'); g.setAttribute('aria-label', 'Véhicule'); }
      else { delete g.dataset.pick; g.removeAttribute('tabindex'); g.removeAttribute('role'); }
    }
    for (const pl of v.players) if (pl.drone) put('d' + pl.id, pl.drone.r, pl.drone.x, DRONE, 'drone c' + pl.id);
    for (const [k, g] of this.pieces) if (!seen.has(k)) { g.remove(); this.pieces.delete(k); }
    this.g('fx').innerHTML = cells.filter(c => c.label).map(c => `<g class="mark-label ${c.tone || ''}" transform="translate(${cx(c.r, c.x).toFixed(1)} ${cy(c.r) + R * 0.62})"><rect x="-13" y="-10" width="26" height="19" rx="9"/><text y="5">${c.label}</text></g>`).join('');
  }
  /** Dessine un trajet : liste de cases, dans l'ordre. Vide : efface. */
  trail(cells = []) {
    for (const o of this.g('fx').querySelectorAll('.trail')) o.remove();
    const at = cells.map(([r, x]) => cx(r, x).toFixed(1) + ',' + cy(r)).join(' ');
    if (at) this.g('fx').insertAdjacentHTML('beforeend', `<polyline class="trail out" points="${at}"/><polyline class="trail" points="${at}"/>`);
  }
  burst(e) {
    if (e.kind === 'shot') this.g('fx').insertAdjacentHTML('beforeend', `<line class="shot ${e.hit ? 'hit' : ''}" x1="${cx(...e.from)}" y1="${cy(e.from[0])}" x2="${cx(...e.cell)}" y2="${cy(e.cell[0])}"/>`);
    if (['crash', 'kill', 'damage'].includes(e.kind) && e.cell) this.g('fx').insertAdjacentHTML('beforeend', `<circle class="boom ${e.kind}" cx="${cx(...e.cell)}" cy="${cy(e.cell[0])}" r="26"/>`);
  }
  /** Centre la route sur une colonne (vue téléphone). */
  center(x, smooth) {
    const k = this.svg.clientWidth / (31.6 * W), left = (cx(0, x - this.v.base) * k) - this.el.clientWidth / 2;
    this.el.scrollTo({ left, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  }
}
root.ConvoisBoard = { Board, CAR, DRONE, terrain };
})(window);
