/* Les dés qui roulent : des cubes en CSS 3D, posés par-dessus la route. Chaque cube porte les six vraies faces de son dé. */
(function (root) {
'use strict';
const { DICE, DIRS, KIND } = root.Convois;
const sizes = (v, sep) => [...v].map(k => KIND[k]).join(sep);   // S, M, L
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const pips = n => PIPS[n].map(k => `<i style="grid-area:${Math.floor(k / 3) + 1}/${k % 3 + 1}"></i>`).join('');
// Où est posée chaque face du cube, et la rotation du cube qui l'amène devant.
const SIDE = [[0, 0], [0, 90], [90, 0], [-90, 0], [0, -90], [0, 180]];
const FACE = {
  mouvement: v => `<span class="pp">${pips(v)}</span>`,
  route: v => `<b>${v}</b>`, cascade: v => `<b>${v}</b>`,
  tir: v => (v ? `<b class="s${v.length}">${sizes(v, ' ')}</b>` : '<svg class="none" viewBox="0 0 24 24" role="img" aria-label="ensemble vide : raté"><circle cx="12" cy="12" r="7"/><path d="M5 19 19 5"/></svg>'),
  collision: v => `<em>${v}</em>`,
  direction: v => `<b class="arrow" style="transform:rotate(${v * 60}deg)">➜</b>`,
};
const say = ([kind, v]) => (kind === 'direction' ? DIRS[v] : kind === 'tir' ? (v ? sizes(v, ' ') : 'raté') : v);

/** Un dé à plat, dans une ligne de texte. */
function flat(d) { return `<span class="die d-${d[0]}" role="img" aria-label="${say(d)}">${FACE[d[0]](d[1])}</span>`; }

/** Fait rouler ces dés dans la boîte et les laisse sur leur résultat. ms : durée du roulement. */
function throwDice(box, dice, owner, ms) {
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  box.className = 'c' + owner; box.hidden = false;
  box.innerHTML = dice.map(([kind, v]) => {
    const same = DICE[kind].map((f, i) => (f === v ? i : -1)).filter(i => i >= 0), up = same[Math.floor(Math.random() * same.length)];
    return `<div class="fly"><div class="cube d-${kind}" data-up="${up}">${DICE[kind].map((f, i) => `<div class="side" style="transform:rotateX(${SIDE[i][0]}deg) rotateY(${SIDE[i][1]}deg) translateZ(calc(var(--d)/2))">${FACE[kind](f)}</div>`).join('')}</div></div>`;
  }).join('');
  [...box.children].forEach((fly, i) => {
    const cube = fly.firstChild, [x, y] = SIDE[+cube.dataset.up], end = `rotateY(${-y}deg) rotateX(${-x}deg)`;
    cube.style.transform = end;
    if (calm || !fly.animate || ms < 100) return;
    const time = ms * (0.8 + 0.2 * (i + 1) / dice.length), turn = k => (k + Math.floor(Math.random() * 2)) * 360 * (Math.random() < 0.5 ? -1 : 1);
    cube.animate([{ transform: `rotateX(${turn(2)}deg) rotateY(${turn(1)}deg) rotateZ(${turn(1) / 2}deg) ${end}` }, { transform: `rotateX(0deg) rotateY(0deg) rotateZ(0deg) ${end}` }], { duration: time, easing: 'cubic-bezier(.2,.6,.35,1)' });
    const far = -(140 + Math.random() * 120), side = Math.random() * 60 - 30;
    fly.animate([
      { transform: `translate(${far}%,${side - 130}%) scale(1.35)`, easing: 'ease-in' },
      { transform: `translate(${far * 0.5}%,${side * 0.5}%) scale(1)`, offset: 0.35, easing: 'ease-out' },
      { transform: `translate(${far * 0.22}%,-55%) scale(1.12)`, offset: 0.55, easing: 'ease-in' },
      { transform: `translate(${far * 0.07}%,0) scale(1)`, offset: 0.75, easing: 'ease-out' },
      { transform: 'translate(0,-12%) scale(1.03)', offset: 0.87, easing: 'ease-in' },
      { transform: 'none' }], { duration: time });
  });
}
root.ConvoisDice = { throwDice, flat, pips, say };
})(window);
