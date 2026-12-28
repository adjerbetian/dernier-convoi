/* Les dés qui roulent : des cubes en CSS 3D, posés par-dessus la route. Chaque cube porte les six vraies faces de son dé. */
(function (root) {
'use strict';
const { DICE, DIRS, KIND, BLAZE_NAME, BLAZE_SIGN } = root.Convois;
const sizes = (v, sep) => [...v].map(k => KIND[k]).join(sep);   // S, M, L
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const pips = n => PIPS[n].map(k => `<i style="grid-area:${Math.floor(k / 3) + 1}/${k % 3 + 1}"></i>`).join('');
// Où est posée chaque face du cube, et la rotation du cube qui l'amène devant.
const SIDE = [[0, 0], [0, 90], [90, 0], [-90, 0], [0, -90], [0, 180]];
const FACE = {
  mouvement: v => `<span class="pp">${pips(v)}</span>`,
  route: v => `<b>${v}</b>`, cascade: v => `<b>${v}</b>`,
  // face vide : dé de tir des anciennes parties, encore visible dans leur journal
  tir: v => (v ? `<b class="s${v.length}">${sizes(v, ' ')}</b>` : '<svg class="none" viewBox="0 0 24 24" role="img" aria-label="ensemble vide : raté"><circle cx="12" cy="12" r="7"/><path d="M5 19 19 5"/></svg>'),
  collision: v => `<em>${v}</em>`,
  brasier: v => `<span class="bz">${v === 'eteint' ? '' : `<b class="${BLAZE_SIGN[v].length > 3 ? 's3' : 's2'}">${BLAZE_SIGN[v]}</b>`}<em>${BLAZE_NAME[v].toLowerCase()}</em></span>`,
  direction: v => `<b class="arrow" style="transform:rotate(${v * 60}deg)">➜</b>`,
};
const say = ([kind, v]) => (kind === 'direction' ? DIRS[v] : kind === 'brasier' ? BLAZE_NAME[v].toLowerCase() + (v === 'eteint' ? '' : ', ' + BLAZE_SIGN[v]) : kind === 'tir' ? (v ? sizes(v, ' ') : 'raté') : v);
const isJackpot = (kind, v) => (kind === 'tir' && v === 'LMP') || (kind === 'mouvement' && v === 6) || (kind === 'cascade' && v === 4) || (kind === 'route' && v === 3);
const isCrit = kind => kind === 'tir' || kind === 'collision' || kind === 'cascade';

/** Un dé à plat, dans une ligne de texte. */
function flat(d) { return `<span class="die d-${d[0]}" data-help="de:${d[0]}" role="img" aria-label="${say(d)}">${FACE[d[0]](d[1])}</span>`; }

/** Fait rouler ces dés dans la boîte et les laisse sur leur résultat. ms : durée du roulement. */
function throwDice(box, dice, owner, ms) {
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  box.className = 'c' + owner; box.hidden = false;
  box.innerHTML = dice.map(([kind, v]) => {
    const same = DICE[kind].map((f, i) => (f === v ? i : -1)).filter(i => i >= 0), up = same.length ? same[Math.floor(Math.random() * same.length)] : 0;
    const jp = isJackpot(kind, v), miss = kind === 'tir' && !v;
    const sparks = jp ? '<span class="die-sparks" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>' : '';
    return `<div class="fly${isCrit(kind) ? ' crit' : ''}${jp ? ' jackpot' : ''}${miss ? ' miss' : ''}"><div class="cube d-${kind}" data-up="${up}">${DICE[kind].map((f, i) => (same.length || i !== up ? f : v)).map((f, i) => `<div class="side" style="transform:rotateX(${SIDE[i][0]}deg) rotateY(${SIDE[i][1]}deg) translateZ(calc(var(--d)/2))">${FACE[kind](f)}</div>`).join('')}</div>${sparks}</div>`;
  }).join('');
  [...box.children].forEach((fly, i) => {
    const cube = fly.firstChild, [x, y] = SIDE[+cube.dataset.up], end = `rotateY(${-y}deg) rotateX(${-x}deg)`;
    cube.style.transform = end;
    if (calm || !fly.animate || ms < 100) {
      if (fly.classList.contains('jackpot')) fly.classList.add('landed');
      return;
    }
    const crit = fly.classList.contains('crit');
    const time = ms * (crit ? 0.96 : 0.8 + 0.2 * (i + 1) / dice.length);
    const turn = k => (k + Math.floor(Math.random() * 2)) * 360 * (Math.random() < 0.5 ? -1 : 1);
    // Décélération dramatique sur les dés critiques (#15)
    cube.animate([
      { transform: `rotateX(${turn(crit ? 3 : 2)}deg) rotateY(${turn(crit ? 2 : 1)}deg) rotateZ(${turn(1) / 2}deg) ${end}` },
      ...(crit ? [{ transform: `rotateX(14deg) rotateY(-12deg) rotateZ(4deg) ${end}`, offset: 0.84 }] : []),
      { transform: `rotateX(0deg) rotateY(0deg) rotateZ(0deg) ${end}` },
    ], { duration: time, easing: crit ? 'cubic-bezier(.12,.86,.18,1)' : 'cubic-bezier(.2,.6,.35,1)' });
    const far = -(140 + Math.random() * 120), side = Math.random() * 60 - 30;
    const anim = fly.animate([
      { transform: `translate(${far}%,${side - 130}%) scale(1.35)`, easing: 'ease-in' },
      { transform: `translate(${far * 0.5}%,${side * 0.5}%) scale(1)`, offset: 0.35, easing: 'ease-out' },
      { transform: `translate(${far * 0.22}%,-55%) scale(1.12)`, offset: 0.55, easing: 'ease-in' },
      { transform: `translate(${far * 0.07}%,0) scale(1)`, offset: 0.75, easing: 'ease-out' },
      { transform: 'translate(0,-12%) scale(1.03)', offset: 0.87, easing: 'ease-in' },
      { transform: 'none' }], { duration: time });
    if (fly.classList.contains('jackpot') || fly.classList.contains('miss')) {
      anim.onfinish = () => fly.classList.add('landed');
    }
  });
  if (Sound) {
    Sound.dice(dice.length, ms, dice.some(([k, v]) => isJackpot(k, v)));
    Sound.vibe('dice');
  }
}

/* ---------- Synthétiseur audio 100 % procédural (Web Audio API, zéro MP3) + retours haptiques ---------- */
const Sound = (() => {
  const AC = root.AudioContext || root.webkitAudioContext;
  let ctx = null, master = null, noiseBuf = null, muted = false;
  try { muted = localStorage.getItem('convois.sound') === 'off'; } catch { /* stockage indisponible */ }

  function ensure() {
    if (muted || !AC) return null;
    if (!ctx) {
      try {
        ctx = new AC();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14; comp.ratio.value = 6;
        master = ctx.createGain(); master.gain.value = 0.28;
        master.connect(comp); comp.connect(ctx.destination);
      } catch { return null; }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx.state === 'running' ? ctx : null;
  }
  function unlock() {
    if (!muted && AC) {
      if (!ctx) ensure();
      else if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    }
  }
  addEventListener('pointerdown', unlock, { passive: true });
  addEventListener('keydown', unlock, { passive: true });

  function getNoise(c) {
    if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
    const len = Math.floor(c.sampleRate * 1.4), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return (noiseBuf = buf);
  }
  function tone(type, f1, f2, dur, vol = 0.3, delay = 0, q = 0) {
    const c = ensure(); if (!c) return;
    const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(Math.max(20, f1), t);
    if (f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.015, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (q) {
      const flt = c.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = (f1 + f2) / 2; flt.Q.value = q;
      o.connect(flt); flt.connect(g);
    } else o.connect(g);
    g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, freq, type = 'bandpass', vol = 0.25, delay = 0, q = 1.2, freqEnd = null) {
    const c = ensure(); if (!c) return;
    const t = c.currentTime + delay, src = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain();
    src.buffer = getNoise(c); flt.type = type; flt.Q.value = q;
    flt.frequency.setValueAtTime(Math.max(40, freq), t);
    if (freqEnd) flt.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.15));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt); flt.connect(g); g.connect(master);
    src.start(t, Math.random() * 0.3, dur + 0.03);
  }

  const PATTERNS = { tap: 12, turn: [22, 35, 22], dice: [14, 28, 14], hit: [40, 30, 75], boom: [110, 45, 200], honk: [32, 24, 55] };
  function vibe(kind) {
    if (!navigator.vibrate) return;
    try { const p = PATTERNS[kind]; if (p) navigator.vibrate(p); } catch { /* haptique indisponible */ }
  }

  const api = {
    isOn: () => !muted,
    setOn(on) {
      muted = !on;
      try { localStorage.setItem('convois.sound', on ? 'on' : 'off'); } catch { /* noop */ }
      if (on) unlock();
      return !muted;
    },
    toggle() { return api.setOn(muted); },
    vibe,
    click() { tone('triangle', 540, 260, 0.045, 0.16); },
    turn() {
      tone('sine', 660, 660, 0.07, 0.18, 0);
      tone('sine', 990, 990, 0.11, 0.2, 0.08);
      noise(0.04, 2400, 'highpass', 0.06, 0);
    },
    dice(count = 1, ms = 700, jackpot = false) {
      const n = Math.min(4, Math.max(1, count)), s = Math.max(0.25, Math.min(1.4, (ms || 700) / 1000));
      for (let i = 0; i < n; i++) {
        const off = i * 0.04;
        for (const [k, v] of [[0.32, 0.22], [0.54, 0.16], [0.74, 0.12], [0.92, 0.08]]) {
          const f = 520 + ((i * 137 + k * 400) % 340);
          noise(0.032, f * 2.1, 'bandpass', v, s * k + off, 4);
          tone('triangle', f, f * 0.55, 0.035, v * 0.7, s * k + off);
        }
      }
      if (jackpot) {
        tone('triangle', 587, 587, 0.18, 0.22, s * 0.92);
        tone('triangle', 880, 880, 0.24, 0.24, s * 0.99);
        tone('sine', 1175, 1175, 0.3, 0.22, s * 1.07);
      }
    },
    engine(size = 'M') {
      if (size === 'B') {
        tone('sawtooth', 165, 310, 0.18, 0.18, 0, 2);
        tone('sawtooth', 310, 200, 0.14, 0.14, 0.16, 2);
      } else if ('TUC'.includes(size)) {
        tone('sawtooth', 46, 68, 0.28, 0.26, 0);
        tone('triangle', 92, 115, 0.24, 0.14, 0.04);
        noise(0.16, 1800, 'highpass', 0.1, 0.22, 1, 900);
      } else {
        const base = size === 'L' ? 98 : size === 'P' ? 56 : 76;
        tone('sawtooth', base, base * 1.55, 0.2, 0.2, 0, 1.5);
        tone('triangle', base * 0.5, base * 0.8, 0.24, 0.18, 0.02);
      }
    },
    shot(hit, rocket = false) {
      if (rocket) {
        noise(0.32, 1200, 'bandpass', 0.32, 0, 2.5, 420);
        tone('sawtooth', 380, 130, 0.3, 0.22, 0);
      } else {
        for (let i = 0; i < 3; i++) {
          noise(0.06, 1600 - i * 180, 'bandpass', 0.26, i * 0.065, 1.4, 340);
          tone('square', 220, 75, 0.05, 0.18, i * 0.065);
        }
      }
      if (hit) {
        tone('triangle', 540, 320, 0.22, 0.26, 0.22);
        tone('square', 1120, 840, 0.16, 0.16, 0.22, 4);
        noise(0.14, 900, 'bandpass', 0.22, 0.22, 2);
      } else {
        // Ricochet western « piouuu »
        tone('sine', 1650, 410, 0.34, 0.22, 0.22);
        tone('triangle', 1240, 310, 0.3, 0.1, 0.23);
      }
    },
    boom(big = false) {
      const k = big ? 1.35 : 0.95;
      tone('sine', 120, 26, 0.42 * k, 0.45);
      tone('triangle', 85, 22, 0.35 * k, 0.32, 0.02);
      noise(0.45 * k, 680, 'lowpass', 0.42, 0, 0.8, 90);
      noise(0.28 * k, 2200, 'bandpass', 0.18, 0.08, 2, 500);
    },
    crash() {
      noise(0.26, 1100, 'bandpass', 0.36, 0, 1.2, 220);
      tone('sawtooth', 170, 52, 0.26, 0.32);
      tone('square', 460, 180, 0.15, 0.18, 0.03);
    },
    card(type) {
      noise(0.06, 2200, 'highpass', 0.14, 0);
      if (type === 'route' || type === 'caisse') {
        tone('triangle', 523, 523, 0.12, 0.2, 0.08);
        tone('triangle', 659, 659, 0.14, 0.22, 0.17);
        tone('triangle', 784, 784, 0.22, 0.22, 0.26);
      } else if (type === 'mine' || type === 'fosse' || type === 'citerne' || type === 'explosion') {
        tone('square', 1100, 1100, 0.06, 0.18, 0.06);
        tone('square', 1320, 1320, 0.06, 0.2, 0.15);
      } else if (type === 'boue' || type === 'toxique') {
        noise(0.26, 950, 'bandpass', 0.28, 0.06, 5, 180);
        tone('sine', 240, 88, 0.22, 0.22, 0.07);
      } else if (type === 'huile' || type === 'sonne' || type === 'verre') {
        tone('sawtooth', 720, 210, 0.32, 0.16, 0.06, 3);
        noise(0.2, 2800, 'highpass', 0.12, 0.08, 1, 900);
      } else if (type === 'nappe' || type === 'incendie') {
        noise(0.38, 1400, 'bandpass', 0.28, 0.05, 1.5, 420);
        tone('sawtooth', 140, 80, 0.26, 0.18, 0.06);
      } else if (type === 'tremplin') {
        tone('triangle', 220, 740, 0.28, 0.24, 0.06);
      }
    },
    order(text = '') {
      if (/^(Turbo|Plein gaz|Aspiration|Bonus)/i.test(text)) {
        noise(0.32, 420, 'bandpass', 0.26, 0, 1.4, 2400);
        tone('sawtooth', 140, 420, 0.3, 0.22);
      } else if (/Dérapage|dérape/i.test(text)) {
        noise(0.34, 2400, 'bandpass', 0.24, 0, 6, 1500);
        tone('sawtooth', 980, 680, 0.28, 0.14, 0, 5);
      } else if (/^(Réparation|Atelier|Pièces)/i.test(text)) {
        for (let i = 0; i < 3; i++) tone('square', 780 + i * 140, 640, 0.045, 0.16, i * 0.07);
        noise(0.14, 3200, 'highpass', 0.16, 0.22);
      } else if (/^(Frappe|Escorte)/i.test(text)) {
        tone('sine', 880, 880, 0.06, 0.18, 0);
        tone('sine', 1180, 1180, 0.06, 0.2, 0.09);
        tone('sine', 1560, 1560, 0.14, 0.22, 0.18);
      } else if (/^Roquette/i.test(text)) {
        api.shot(true, true);
      } else if (/^Bouclier/i.test(text)) {
        tone('sine', 330, 660, 0.26, 0.22, 0);
        tone('triangle', 495, 990, 0.26, 0.16, 0.06);
      } else if (/^(Abordage|Charge|Largage)/i.test(text)) {
        tone('sawtooth', 165, 220, 0.22, 0.26);
        noise(0.2, 900, 'bandpass', 0.22, 0.04, 1.6, 300);
      } else if (/pulvérise/i.test(text)) {
        api.boom(false);
      } else if (/^Harpon/i.test(text)) {
        tone('sawtooth', 920, 260, 0.22, 0.22, 0, 3);
        noise(0.14, 1800, 'highpass', 0.14, 0.04);
      }
    },
    out() {
      tone('sawtooth', 220, 110, 0.45, 0.26, 0, 1.6);
      tone('triangle', 165, 82, 0.5, 0.24, 0.08);
    },
    win() {
      const notes = [261.6, 329.6, 392, 523.3];
      notes.forEach((f, i) => tone('sawtooth', f, f, i === 3 ? 0.65 : 0.16, 0.2, i * 0.11, 2.2));
      tone('triangle', 523.3, 523.3, 0.7, 0.24, 0.33);
    },
  };

  /* ---------- Bande-son dynamique procédurale « Tambours du Désert » (#3) ---------- */
  let musicOn = false, intensity = 0, playing = false, mTimer = 0, stepIdx = 0;
  try { musicOn = localStorage.getItem('convois.music') === 'on'; } catch { /* noop */ }
  const BASS_RIFF = [73.4, 0, 73.4, 77.8, 87.3, 0, 73.4, 0, 73.4, 0, 110, 98, 87.3, 0, 77.8, 65.4];
  const TOM_LOW = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0, 0];
  const TOM_HI  = [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1];
  function tickMusic() {
    if (!musicOn || muted || !playing || document.hidden) return;
    const c = ensure(); if (!c) return;
    const i = stepIdx++ % 16;
    const lvl = intensity;
    // Tambour de guerre grave (kick / surdo)
    if (TOM_LOW[i] || (lvl >= 2 && i % 4 === 2)) {
      tone('sine', 112 + (i % 4 ? 10 : 0), 42, 0.17, 0.2 + lvl * 0.03);
    }
    // Percussions métalliques & toms aigus
    if ((lvl >= 1 && TOM_HI[i]) || (lvl === 0 && (i === 4 || i === 12))) {
      tone('triangle', 195 + (i % 3) * 28, 108, 0.11, 0.11 + lvl * 0.025);
      noise(0.055, 1900, 'bandpass', 0.075 + lvl * 0.02, 0, 2.2);
    }
    // Shaker de sable sur les contretemps
    if (i % 2 === 1) noise(0.03, 4600, 'highpass', 0.035 + lvl * 0.012);
    // Basse saturée Phrygienne du désert
    const f = BASS_RIFF[i];
    if (f && (lvl >= 1 || i % 2 === 0)) {
      tone('sawtooth', f, f * 0.99, lvl >= 2 ? 0.16 : 0.19, 0.085 + lvl * 0.02, 0, 1.4);
      if (lvl >= 2 && (i === 0 || i === 8 || i === 10)) tone('sawtooth', f * 2, f * 1.98, 0.13, 0.06, 0, 2.2);
    }
  }
  function scheduleMusic() {
    clearInterval(mTimer); mTimer = 0;
    if (!musicOn || muted || !playing) return;
    const bpm = intensity >= 2 ? 138 : intensity === 1 ? 124 : 108;
    const stepMs = Math.round(60000 / bpm / 4);
    mTimer = setInterval(tickMusic, stepMs);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clearInterval(mTimer); mTimer = 0; } else scheduleMusic(); });

  api.mode = () => (muted ? 'off' : musicOn ? 'all' : 'sfx');
  api.cycleMode = () => {
    const cur = api.mode();
    if (cur === 'sfx') { muted = false; musicOn = true; }
    else if (cur === 'all') { muted = true; musicOn = false; }
    else { muted = false; musicOn = false; }
    try {
      localStorage.setItem('convois.sound', muted ? 'off' : 'on');
      localStorage.setItem('convois.music', musicOn ? 'on' : 'off');
    } catch { /* noop */ }
    if (!muted) unlock();
    scheduleMusic();
    return api.mode();
  };
  api.setPlaying = on => { playing = !!on; if (!playing) stepIdx = 0; scheduleMusic(); };
  api.setIntensity = lvl => {
    const next = Math.max(0, Math.min(2, lvl | 0));
    if (next !== intensity) { intensity = next; scheduleMusic(); }
  };
  return api;
})();

root.ConvoisDice = { throwDice, flat, pips, say };
root.ConvoisSound = Sound;
})(window);


