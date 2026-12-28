/* L'écran : une vue joueur (téléphone), une vue plateau (télé), et les commandes du tour. */
{
'use strict';
const { explain } = ConvoisAide, { BLAZE_SIGN, forPlayer, ROOM, RIG, RIG_ABOUT, faces, CREW, ROWS, DIRS, KIND, of, DAMAGE_NAME, SCARS, MODS, TEAMS, CHIEFS, CARDS, ordersOf, ARC, step } = Convois, { Room, MS } = ConvoisRoom, { Cloud, OLDEST, follow: announced } = ConvoisCloud, { back: cardBack, flip, chiefPortrait, chiefPunchline, upgradeIcon, upgradeKind, upgradeLabel } = ConvoisCards, { throwDice, flat, pips, say } = ConvoisDice, { reach } = ConvoisReach, { Board, Board3D, HomeDemo, GarageDemo, CAR, terrain, portrait } = ConvoisBoard;
const Sound = window.ConvoisSound || null;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ORDER = { frappe: 'Frappe', turbo: 'Turbo', derapage: 'Dérapage', reparation: 'Réparation' };
for (const c of Object.values(CHIEFS)) for (const [k, title] of c.specials) ORDER[k] = title;
/** Valeurs de dé d'un ordre : « 1 à 3 », « 4 ou 5 », « 6 ». */
const span = l => (l.length > 2 ? l[0] + ' à ' + l[l.length - 1] : l.join(' ou '));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('convois.' + k)); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem('convois.' + k) : localStorage.setItem('convois.' + k, JSON.stringify(v)); } catch { /* mémoire locale indisponible */ } },
};
let link = null;     // partie suivie : { answer(n, a), undo(n), close(), code }
let msg = null;      // dernier état affiché en entier
let shown = null;    // vue affichée (peut être en cours d'animation)
let queue = [], busy = false, sel = {}, note = null, viewMode = 'auto', centered = null, epoch = 0, urls = null, born = null, common = null;   // common : dernier lancer de dés spéciaux

/* ---------- accueil ---------- */
const COLORS = ['Rouge', 'Bleu', 'Jaune', 'Violet', 'Vert', 'Rose'], MIN = 2, CONVOYS = 4;
const seats = store.get('joueurs') || ['', ''];
// Au départ, toutes les extensions sont cochées, sans leurs variantes (of), et chaque joueur a un convoi. teams : l'équipe de chaque joueur, une clé de TEAMS
let mods = (store.get('extensions') || Object.keys(MODS).filter(m => !MODS[m].of)).filter(m => MODS[m]), teams = [];
const extra = () => Object.keys(TEAMS).filter(t => mods.includes(TEAMS[t].mod));   // équipes ouvertes par les extensions, une de chaque au plus
/** Remet la liste d'accord avec les règles : équipes permises, chacune une fois, et quatre convois au plus. last : joueur dont le choix passe avant les autres. */
function fit(last = -1) {
  const open = extra(); seats.splice(CONVOYS + open.length);
  teams = seats.map((_, i) => (open.includes(teams[i]) && !(last >= 0 && i !== last && teams[i] === teams[last]) && (i === last || teams.indexOf(teams[i]) === i || teams.indexOf(teams[i]) === last) ? teams[i] : 'convoi'));
  for (let i = seats.length - 1; i >= 0 && teams.filter(t => t === 'convoi').length > CONVOYS; i--) if (teams[i] === 'convoi' && i !== last) teams[i] = open.find(t => !teams.includes(t));
}
$('start').value = store.get('start') || ''; $('code').value = store.get('typed') || '';
let garageDemo = null, garageSeat = 0;
function syncGarage() {
  if (garageSeat >= seats.length) garageSeat = 0;
  const bar = $('garage-bar');
  if (bar) bar.innerHTML = seats.map((n, i) => `<button type="button" class="c${i} ${i === garageSeat ? 'on' : ''}" data-gseat="${i}">${esc(n.trim() || COLORS[i])}${extra().length ? ' · ' + TEAMS[teams[i] || 'convoi'].name : ''}</button>`).join('');
  if (garageDemo) garageDemo.setLineup(teams[garageSeat] || 'convoi', garageSeat);
}
if ($('garage-bar')) $('garage-bar').onclick = e => {
  const b = e.target.closest('[data-gseat]'); if (!b) return;
  garageSeat = +b.dataset.gseat; syncGarage();
  const tk = teams[garageSeat] || 'convoi';
  if (Sound) Sound.engine(tk === 'meute' ? 'B' : tk === 'camion' ? 'T' : 'M');
};
/** Liste des joueurs : deux au départ, un nom vide prend celui de la couleur. */
function setup() {
  fit();
  $('seats').innerHTML = seats.map((name, i) => `<div class="seat c${i}"><i></i><input id="name${i}" aria-label="Nom du joueur ${i + 1}" placeholder="${COLORS[i]}" maxlength="14" autocomplete="off" value="${esc(name)}">${extra().length ? `<select id="team${i}" aria-label="Équipe du joueur ${i + 1}">${['convoi', ...extra()].map(t => `<option value="${t}" ${teams[i] === t ? 'selected' : ''}>${TEAMS[t].name}</option>`).join('')}</select>` : ''}${seats.length > MIN ? `<button type="button" data-drop="${i}" aria-label="Retirer le joueur ${i + 1}">✕</button>` : ''}</div>`).join('');
  $('add-seat').hidden = seats.length >= CONVOYS + extra().length;
  $('mods').innerHTML = Object.entries(MODS).filter(([, m]) => !m.of || mods.includes(m.of)).map(([k, m]) => `<label class="mod ${m.of ? 'sub' : ''}"><input type="checkbox" value="${k}" ${mods.includes(k) ? 'checked' : ''}><span><b>${m.name}</b>${m.about}</span></label>${takers(k)}`).join('');
  syncGarage();
}
/** Le joueur i prend cette équipe. Celui qui l'avait reçoit la sienne en échange. */
function take(i, team) {
  const had = team === 'convoi' ? -1 : teams.indexOf(team);
  if (had >= 0) teams[had] = teams[i];
  teams[i] = team; garageSeat = i; fit(i); keep(); setup();
}
/** Sous une extension cochée qui apporte une équipe : un bouton par joueur, et « Personne » tant qu'il reste assez de convois pour tous. */
function takers(k) {
  const t = extra().find(t => TEAMS[t].mod === k); if (!t) return '';
  const who = teams.indexOf(t), free = who < 0 || teams.filter(t => t === 'convoi').length < CONVOYS;
  const button = (i, c, name) => `<button type="button" class="${c} ${who === i ? 'on' : ''}" aria-pressed="${who === i}" data-take="${t}:${i}">${esc(name)}</button>`;
  return `<div class="who" role="group" aria-label="Qui prend ${TEAMS[t].name} ?"><b>Qui prend ${TEAMS[t].name} ?</b>${free ? button(-1, 'none', 'Personne') : ''}${seats.map((n, i) => button(i, 'c' + i, n.trim() || COLORS[i])).join('')}</div>`;
}
function keep() { store.set('joueurs', seats); store.set('start', $('start').value); store.set('extensions', mods); }
$('seats').onchange = e => { const i = +e.target.id.slice(4); if (!e.target.id.startsWith('team')) return; take(i, e.target.value); $('team' + i).focus(); };
$('seats').oninput = e => { if (e.target.id.startsWith('name')) { const i = +e.target.id.slice(4); seats[i] = e.target.value; syncGarage(); $('mods').querySelectorAll(`[data-take$=":${i}"]`).forEach(b => { b.textContent = e.target.value.trim() || COLORS[i]; }); } keep(); };
$('seats').onclick = e => { const b = e.target.closest('[data-drop]'); if (b) { seats.splice(+b.dataset.drop, 1); teams.splice(+b.dataset.drop, 1); keep(); setup(); } };
$('add-seat').onclick = () => { seats.push(''); garageSeat = seats.length - 1; keep(); setup(); $('name' + (seats.length - 1)).focus(); };
$('mods').onclick = e => {
  const b = e.target.closest('[data-take]'); if (!b) return;
  const [t, i] = b.dataset.take.split(':'), who = teams.indexOf(t);
  if (+i >= 0) take(+i, t); else if (who >= 0) take(who, 'convoi');
  const again = $('mods').querySelector(`[data-take="${b.dataset.take}"]`); if (again) again.focus({ preventScroll: true });
};
$('mods').onchange = e => { const k = e.target.value; mods = mods.filter(m => m !== k && (e.target.checked || MODS[m].of !== k)); if (e.target.checked) mods.push(k); setup(); keep(); $('mods').querySelector(`[value="${k}"]`).focus(); };
$('start').onchange = keep; $('code').oninput = () => store.set('typed', $('code').value);
setup();
const random = () => crypto.getRandomValues(new Uint32Array(1))[0];
// Une page Claude interdit de joindre la base : là, on joue sur un seul appareil.
const direct = !window.claude && !!window.CONVOIS_DB;
$('setup').onsubmit = async e => {
  e.preventDefault();
  const t = { names: seats.map((n, i) => n.trim() || COLORS[i]), start: $('start').value, mods, ...(extra().length ? { kinds: teams } : {}) };
  if (!urls) return create({ cfg: { ...t, seed: random() }, bots: t.names.map(() => false) });
  try {
    const r = await post('/api/new', t);
    if (r.error) home(r.error); else location.hash = r.code;
  } catch { home('Le serveur ne répond pas.'); }
};
/** Toute partie a un code dès sa création : d'autres appareils peuvent la rejoindre à tout moment. */
function create(saved) {
  if (!direct) return local(saved);
  born = { saved };
  location.hash = Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ'[random() % 23]).join('');
}
/** Ce que cet appareil peut reprendre : une fonction, ou null. */
function last() {
  const kept = store.get('partie'), save = store.get('save'), code = store.get('last');
  if (urls) return code && (() => { location.hash = code; });
  if (direct) return kept && kept.v >= OLDEST && !kept.over && (() => { location.hash = kept.code; });
  return save && (() => local(save));
}
$('resume').onclick = () => { try { last()(); } catch { store.set('save', null); home('Cette partie ne peut plus être reprise.'); } };
$('new').onclick = () => { teams = []; setup(); location.hash = '/creer'; };
$('enter').onclick = () => { location.hash = '/rejoindre'; };
for (const b of document.querySelectorAll('#home .back')) b.onclick = () => { location.hash = ''; };
$('join').onsubmit = e => { e.preventDefault(); const c = $('code').value.trim().toUpperCase(); if (/^[A-Z]{4,6}$/.test(c)) location.hash = c; else home('Le code compte quatre à six lettres.'); };
const post = (u, b) => fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());

let homeDemo = null, photoFinish = '', comicFrames = {}, radio = { miss: 0, lead: -1, line: '' }, lastTurnKey = '', justAssigned = null, tensionSeen = new Set(), cinemaTimer = 0;
function setBroadcast(on) {
  const active = !!on && document.body.classList.contains('tv');
  document.body.classList.toggle('broadcast', active);
  if ($('cast-exit')) $('cast-exit').hidden = !active;
  if ($('cast-btn')) $('cast-btn').classList.toggle('on', active);
}
function resetMatchFx() {
  photoFinish = ''; comicFrames = {}; radio = { miss: 0, lead: -1, line: '' }; lastTurnKey = ''; justAssigned = null;
  tensionSeen = new Set(); clearTimeout(cinemaTimer); cinemaTimer = 0;
  document.body.classList.remove('storm', 'cinema', 'broadcast');
  if ($('telemetry')) $('telemetry').hidden = true;
  if ($('scan-tip')) $('scan-tip').hidden = true;
  if ($('cast-exit')) $('cast-exit').hidden = true;
}
function home(error = '') {
  if (link) link.close();
  link = null; epoch++; resetMatchFx();
  if (Sound && Sound.setPlaying) Sound.setPlaying(false);
  $('dice').hidden = $('alert').hidden = true; if ($('fx-layer')) $('fx-layer').innerHTML = ''; if (lock) { lock.release().catch(() => {}); lock = null; }
  $('home').hidden = false; $('game').hidden = true; $('home-error').textContent = error;
  if (!homeDemo && HomeDemo && $('home-bg')) { try { homeDemo = new HomeDemo($('home-bg')); } catch { /* sans WebGL */ } }
  if (homeDemo) homeDemo.setActive(true);
  const at = location.hash.slice(1);
  $('setup').hidden = at !== '/creer'; $('join').hidden = at !== '/rejoindre'; $('pick').hidden = !$('setup').hidden || !$('join').hidden;
  if (at === '/creer' && !garageDemo && GarageDemo && $('garage')) { try { garageDemo = new GarageDemo($('garage')); } catch { /* sans WebGL */ } }
  if (garageDemo) { garageDemo.setActive(at === '/creer'); if ($('garage-wrap')) $('garage-wrap').hidden = at !== '/creer'; if (at === '/creer') syncGarage(); }
  $('resume').hidden = !last(); $('by-code').hidden = !(urls || direct); $('no-link').hidden = !!(urls || direct);
}
/* Page rafraîchie : la partie se rejoue depuis la mémoire du téléphone, et ceci remet l'écran comme il était. */
let again = null;
function remember() {
  const box = document.querySelector('dialog[open]');
  store.set('page', link && msg ? { code: link.code || '', n: msg.n, sel, pan: board.pan || 0, y: scrollY, journal: $('journal').open, box: box && box.id } : null);
}
addEventListener('pagehide', remember);
document.addEventListener('visibilitychange', () => { if (document.hidden) remember(); });
function open(l) {
  if (link) link.close();
  if (homeDemo) homeDemo.setActive(false);
  if (garageDemo) garageDemo.setActive(false);
  link = l; epoch++; resetMatchFx();
  if (Sound && Sound.setPlaying) Sound.setPlaying(true);
  $('dice').hidden = $('alert').hidden = true; if ($('fx-layer')) $('fx-layer').innerHTML = ''; msg = shown = note = centered = common = trip = ran = back2 = null; queue = []; busy = false; sel = {};
  viewMode = store.get('view') || 'auto';
  again = store.get('page'); store.set('page', null); if (again && again.code !== (l.code || '')) again = null;
  $('home').hidden = true; $('game').hidden = false; $('peers').textContent = ''; awake(); $('invite').hidden = !l.code; $('log').innerHTML = '';
}

/* ---------- partie sur cet appareil, ou sur le serveur ---------- */
function local(saved) {
  const room = new Room(saved, r => store.set('save', r.game.over ? null : r.save()));
  open({ answer: (n, a) => room.answer(n, a), undo: n => room.undo(n), close: () => room.close(), room });
  store.set('save', room.save());
  room.join(receive);
}
function remote(code) {
  const es = new EventSource('/api/' + code + '/events');
  let first = true;
  const tell = (act, b) => post('/api/' + code + '/' + act, b).then(r => { if (r.error) hint(r.error); }).catch(() => hint('Connexion perdue, nouvel essai…'));
  store.set('last', code);
  open({ code, answer: (n, a) => tell('answer', { n, a }), undo: n => tell('undo', { n }), close: () => es.close() });
  es.onmessage = e => { first = false; receive(JSON.parse(e.data)); };
  es.onerror = () => { if (es.readyState === 2 && first) { store.set('last', null); history.replaceState(null, '', '#/rejoindre'); home('Partie ' + code + ' introuvable.'); } else hint('Connexion perdue, nouvel essai…'); };
}
/** Partie partagée par la base Firebase (cloud.js) : tous les appareils jouent à égalité. */
function together(code) {
  const kept = store.get('partie');
  if (!born && kept && kept.code === code && !(kept.v >= OLDEST)) { store.set('partie', null); history.replaceState(null, '', '#'); return home('Les règles du jeu ont été mises à jour : cette partie ne peut plus être reprise.'); }
  const start = born || (kept && kept.code === code ? kept : null);
  born = null;
  const tell = why => { if (why) hint(why); };
  open({ code, answer: (n, a) => tell(cloud.answer(n, a)), undo: n => tell(cloud.undo(n)), close: () => cloud.close() });
  if (!start) hint('Recherche de la partie ' + code + '…');
  const cloud = new Cloud(window.CONVOIS_DB, code, {
    receive, hint, keep: s => store.set('partie', s),
    status: s => { $('peers').textContent = s.online ? '' : 'Hors ligne';
      $('invite-state').textContent = s.ready ? 'Prêt à accueillir d’autres appareils.' : 'Connexion en cours. Il faut Internet pour accueillir d’autres appareils.'; },
    missing: why => hint({
      old: 'Cette partie utilise une autre version du jeu. Rechargez la page sur tous les appareils, puis créez une nouvelle partie.',
      offline: 'Pas de connexion à Internet. Nouvel essai…',
      missing: 'Partie ' + code + ' introuvable. Vérifie le code. Si la partie vient d’être créée sans Internet, elle apparaîtra ici dès qu’il revient.',
    }[why]),
  }, start);
  link.cloud = cloud;
}
function route() {
  const c = location.hash.slice(1).toUpperCase();
  if (/^[A-Z]{4,6}$/.test(c) && (urls || direct)) { if (!link || link.code !== c) (urls ? remote : together)(c); } else home();
}
addEventListener('hashchange', route);
/** Garde l'écran allumé pendant une partie, quand l'appareil le permet. */
let lock = null;
async function awake() { try { if (link && !document.hidden && (!lock || lock.released)) lock = await navigator.wakeLock.request('screen'); } catch { /* refusé ou absent : l'écran suivra ses réglages */ } }
document.addEventListener('visibilitychange', awake);
const special = dice => !/mouvement|route/.test(dice[0][0]);
const hint = t => { $('news').textContent = t; };

/* ---------- alertes en grand : collision et tir ---------- */
/** Le joueur de cet appareil : celui de la vue choisie, sinon le seul qui a joué ici. null pour le plateau ou un téléphone partagé. */
function self() {
  if (/^\d$/.test(viewMode)) return +viewMode;
  const d = store.get('doers');
  return viewMode === 'auto' && link && link.code && d && d.code === link.code && d.ids.length === 1 ? d.ids[0] : null;
}
function doer(id) {
  const d = store.get('doers'), ids = d && d.code === (link.code || '') ? d.ids : [];
  if (!ids.includes(id)) store.set('doers', { code: link.code || '', ids: [...ids, id] });
}
/** Titre et sous-titre d'une collision ou d'un tir, selon la personne qui regarde. hurt : c'est elle qui est visée. */
function alarm(e) {
  const me = self(), who = i => (i < 0 ? 'Une épave' : shown.players[i].name), crash = e.kind === 'crash';
  const hurt = me != null && e.to === me && e.by !== me, mine = me != null && e.by === me;
  const bike = e.size === 'B', her = 'BUC'.includes(e.size), size = KIND[e.size], target = e.to < 0 ? 'une épave' : e.to === e.by ? (her ? 'sa propre ' : 'son propre ') + size : bike ? 'une moto ' + of(who(e.to)) : (her ? 'la ' : 'le ') + size + ' ' + of(who(e.to));
  if (hurt) return { hurt, title: who(e.by) + (crash ? ' te rentre dedans !' : ' te tire dessus !'), sub: (her ? 'Ta ' : 'Ton ') + size + (crash ? ' est percuté' : ' est visé') + (her ? 'e' : '') };
  if (mine) return { title: crash ? 'Collision !' : 'Feu !', sub: (crash ? 'Tu percutes ' : 'Tu tires sur ') + target.replace('son propre', 'ton propre').replace('sa propre', 'ta propre') };
  return { title: crash ? 'Collision !' : 'Tir !', sub: who(e.by) + (crash ? ' percute ' : ' tire sur ') + target };
}
function alertBox(e, a, ms, cls = '') {
  const box = $('alert');
  box.className = `on-${e.kind} c${e.by} ${a.hurt ? 'hurt' : ''} ${cls}`; box.style.setProperty('--ms', ms + 'ms');
  box.innerHTML = `<div class="glow"></div><div class="band"><b>${esc(a.title.replace(/ !/g, '\u00a0!'))}</b>${a.sub ? `<span>${esc(a.sub)}</span>` : ''}</div>`;
  box.hidden = false;
  if (a.hurt && ms >= 300 && navigator.vibrate) navigator.vibrate(cls === 'miss' ? 60 : [120, 60, 240]);
}

/* ---------- lecture des événements ---------- */
function receive(m) { queue.push(m); if (!busy) run(); }
async function run() {
  busy = true;
  const mine = epoch;
  while (queue.length) {
    const m = queue.shift();
    if (!msg || m.n !== msg.n || m.events.length) sel = {};   // simple rappel du même état : on garde le choix en cours
    for (const e of m.events) {
      if (mine !== epoch) return;
      let ms = MS[e.kind] / (queue.length > 3 ? 4 : 1);
      const warn = e.by != null && shown && (e.kind === 'crash' || e.kind === 'shot') ? alarm(e) : null;
      $('alert').hidden = true;
      if (warn && e.kind === 'shot') {   // l'alerte d'abord, le dé de tir ensuite
        $('dice').hidden = true; alertBox(e, warn, ms * 0.42); paint(null, { text: warn.title + ' ' + warn.sub + '.' });
        await new Promise(r => setTimeout(r, ms * 0.42));
        if (mine !== epoch) return;
        ms *= 0.58; $('alert').hidden = true;
      }
      if (e.dice) {   // les dés roulent d'abord, le résultat et ses effets viennent ensuite
        if (shown) { note = { text: e.dice.length > 1 ? 'Les dés roulent…' : 'Le dé roule…' }; paint(null, note); }
        rolling(e, ms * 0.55);
        await new Promise(r => setTimeout(r, ms * 0.55));
        if (mine !== epoch) return;
        ms *= 0.45;
      } else if (e.card) {   // la carte se retourne, puis agit
        place(); flip($('dice'), e.card, ms * 0.4);
        await new Promise(r => setTimeout(r, ms * 0.4));
        if (mine !== epoch) return;
        ms *= 0.6;
      } else $('dice').hidden = true;
      if (e.text) { const l = { ...e, player: e.view.active, round: e.view.round }; full.push(l); $('log').insertAdjacentHTML('afterbegin', line(l)); note = e; }
      if (e.kind === 'round') common = null; else if (e.dice && special(e.dice)) common = e.dice;
      updateRadio(e);
      shown = e.view; paint(null, e); board.burst(e); playEventSfx(e); fxStamp(e); captureComic(e);
      if (warn && e.kind === 'crash') alertBox(e, warn, ms);
      if (warn && e.kind === 'shot') { $('dice').hidden = true; alertBox(e, { hurt: warn.hurt, title: e.hit ? 'Touché !' : 'Raté !', sub: '' }, ms, e.hit ? 'hit' : 'miss'); }
      await new Promise(r => setTimeout(r, ms));
    }
    if (mine !== epoch) return;
    if (m.log) {   // écran qui arrive, page rafraîchie ou coup annulé : on remet le journal et les derniers dés
      full = [...m.log]; $('log').innerHTML = full.map(line).reverse().join('');
      note = m.log[m.log.length - 1] || null;
      const now = m.log.slice(m.log.map(l => l.kind).lastIndexOf('round') + 1).filter(l => l.dice && special(l.dice));
      common = now.length ? now[now.length - 1].dice : null;
    }
    msg = m; shown = m.view;
  }
  busy = false; $('dice').hidden = $('alert').hidden = true;
  if (msg.request && msg.request.type === 'assign' && msg.request.pieces.length === 1) sel.piece = msg.request.pieces[0];
  const back = again; again = null;
  if (back && back.n === msg.n) sel = back.sel;
  if (rewind() || drive()) return;   // trajet ou annulation en cours : pas besoin de redemander
  paint(act());
  const qNow = act(), mySeat = seat();
  if (qNow && mySeat != null && qNow.player === mySeat && !msg.bots[mySeat]) {
    // choix simultanés : le coup d'un autre joueur ne rejoue pas le signal
    const tk = (qNow.left ? qNow.ask : msg.n) + ':' + qNow.player + ':' + qNow.type;
    if (tk !== lastTurnKey && (qNow.type === 'assign' || qNow.type === 'roll' || qNow.type === 'pick')) {
      lastTurnKey = tk;
      if (Sound) { Sound.turn(); Sound.vibe('turn'); }
    }
  }
  if (back) { if (board.gl) board.pan = back.pan; $('journal').open = back.journal; scrollTo(0, back.y); if (back.box === 'invite-box') $('invite').click(); else if (back.box) $(back.box).showModal(); }
}

/* ---------- rouler d'un seul appui ---------- */
let trip = null;    // trajet demandé : { player, piece, n, path }
let ran = null;     // dernier trajet : { from, to }, pour l'annuler d'un coup
let back2 = null;   // numéro de coup jusqu'où annuler
const ways = q => reach(shown, q, terrain);
/** Fait le pas suivant du trajet. S'arrête à la première surprise : jeton révélé, choc, points perdus. */
function drive() {
  const q = msg.request, go = trip && trip.path[0], p = go && byId(trip.piece);
  if (go && q && (q.type === 'reveal' || q.dodge) && q.piece === trip.piece && msg.n === trip.n) { trip.n++; return false; }   // la carte d'abord, le trajet reprend si elle est sans effet
  if (!go || !q || msg.n !== trip.n || q.player !== trip.player || q.piece !== trip.piece || (trip.at && (p.r !== trip.at.r || p.x !== trip.at.x || !shown.mv || shown.mv.pts !== trip.at.pts))) { trip = null; return false; }
  const option = q.type === 'move' && go !== 'bonus' ? q.options.findIndex(o => o.r === go.r && o.x === go.x) : -1;
  if (option < 0 && !(q.type === 'bonus' && go === 'bonus')) { trip = null; return false; }
  trip.path.shift(); trip.at = go === 'bonus' ? null : go; ran.to = ++trip.n;
  link.answer(msg.n, go === 'bonus' ? { yes: true } : { option });
  return true;
}
function rewind() {
  if (back2 == null) return false;
  if (msg.n > back2 && msg.undo) { link.undo(msg.n); return true; }
  back2 = null; return false;
}

/* ---------- journal ---------- */
let full = [];      // tout ce qui s'est passé depuis le début
const thrown = l => (l.dice ? ' [' + l.dice.map(say).join(', ') + ']' : '');
const line = l => `<li class="c${l.player}${l.kind === 'round' ? ' new' : ''}">${esc(l.text + thrown(l))}</li>`;
$('copy-log').onclick = async () => {
  const text = 'Dernier Convoi' + (link && link.code ? ', partie ' + link.code : '') + '\n' + full.map(l => (l.kind === 'round' ? '\n' : '') + l.text + thrown(l)).join('\n');
  try { await navigator.clipboard.writeText(text); $('copy-log').textContent = 'Journal copié'; } catch { $('copy-log').textContent = 'Copie impossible ici'; }
  setTimeout(() => { $('copy-log').textContent = 'Copier le journal'; }, 2000);
};

/** Place les dés au-dessus de la partie visible de la route. */
function rolling(e, ms) {
  place();
  throwDice($('dice'), e.dice, e.roller == null ? shown ? shown.active : 0 : e.roller, ms);
}
function place() {
  const b = $('board').getBoundingClientRect(), top = Math.max(0, b.top), bottom = Math.min(innerHeight, b.bottom), seen = bottom - top > 130;
  $('dice').style.top = (seen ? top : 0) + 'px'; $('dice').style.height = (seen ? bottom - top : Math.min(260, innerHeight)) + 'px';
}

/* ---------- vues ---------- */
const act = () => (busy ? null : msg && asked(msg.request));
/** Choix faits en même temps (also) : la question de la personne qui regarde, sinon celle du premier qui n'a pas fini. left : ceux qui choisissent encore. */
function asked(q) {
  if (!q || !q.also) return q;
  const me = viewMode === 'auto' ? (self() != null ? self() : unveiled) : +viewMode;
  return { ...forPlayer(q, me) || q, left: [q.player, ...q.also.map(o => o.player)] };
}
function seat() {   // joueur affiché, ou null pour la vue plateau
  if (viewMode === 'plateau') return null;
  if (viewMode !== 'auto' && shown.players[+viewMode]) return +viewMode;
  const q = msg && asked(msg.request), bots = msg ? msg.bots : [];
  if (!busy && q && q.left && self() != null) return self();   // choix en même temps : chacun reste sur ses affaires
  if (!busy && q && !bots[q.player]) { seat.last = q.player; return q.player; }
  if (seat.last != null && shown.players[seat.last] && !bots[seat.last]) return seat.last;
  const human = bots.indexOf(false);
  return human >= 0 ? human : shown.active;
}
$('viewpick').onchange = e => { viewMode = e.target.value; store.set('view', viewMode); centered = null; if ($('scan-tip')) $('scan-tip').hidden = true; e.target.blur(); if (shown) paint(act(), busy ? note : null); };

let board;
try { if (!Board3D) throw 0; board = new Board3D($('board'), pick); $('game').classList.add('three-on'); } catch { board = new Board($('board'), pick); }   // sans WebGL : vue du dessus
/** Doigt maintenu (ou souris posée) sur une case : montre le trajet que le véhicule suivrait. Renvoie faux s'il n'y en a pas. */
board.onHold = (what, cell, hover) => {
  const q = act(), [k, i] = what.split(':'), about = hover || !cell ? [] : cellTip(...cell), w = k === 'way' && q && (q.type === 'move' || q.type === 'bonus') && ways(q)[+i];
  if (!w && about.length) { board.trail(); tip(about); return true; }
  if (!w) { board.trail(); if (q) { lastNews = ''; news(q, null, seat()); } return false; }
  const me = byId(q.piece), cells = w.path.filter(c => c !== 'bonus'), count = f => cells.filter(f).length, some = (n, one, many) => n && n + ' ' + (n > 1 ? many : one);
  board.trail([...(me.waiting ? [] : [[me.r, me.x]]), ...cells.map(c => [c.r, c.x])]);
  const on = t => count(c => c.x < shown.base + 30 && shown.tokens[c.r + ',' + c.x] !== '?' && terrain(shown, c.r, c.x) === t);
  const met = [some(count(c => shown.tokens[c.r + ',' + c.x] === '?'), 'danger caché', 'dangers cachés'), some(on('~'), 'case de boue', 'cases de boue'), some(on('x'), 'boue toxique', 'boues toxiques'), some(on('v'), 'sol vitrifié', 'sols vitrifiés'), some(on('s'), 'plaine de sel', 'plaines de sel'), some(on('*'), 'brasier', 'brasiers'), some(on('>'), 'tremplin', 'tremplins'),
    some(count(c => shown.pieces.some(p => p !== me && !p.waiting && p.r === c.r && p.x === c.x)), 'véhicule sur le chemin', 'véhicules sur le chemin')].filter(Boolean);
  const sum = 'Trajet de ' + cells.length + (cells.length > 1 ? ' cases' : ' case') + (w.path.includes('bonus') ? ', bonus compris' : '') + ' : ' + (met.join(', ') || 'rien sur le chemin') + '. Touche la case pour y aller.';
  if (hover) { hint(sum); lastNews = ''; } else tip(about, sum);
  return true;
};
board.onCell = cell => { const about = cellTip(...cell); if (about.length) tip(about); };
/** Scanner tactique discret au survol souris (desktop) : véhicules, drones, dangers cachés et terrains spéciaux. */
board.onHoverCell = cell => {
  const box = $('scan-tip'); if (!box || !shown) return;
  if (!cell || !$('tip').hidden) { box.hidden = true; return; }
  const [r, x] = cell, v = shown;
  if (x >= v.base + 30) { box.hidden = true; return; }
  const pcs = v.pieces.filter(p => !p.waiting && p.r === r && p.x === x);
  const drn = v.players.find(p => p.drone && p.drone.r === r && p.drone.x === x);
  const k = v.tokens[r + ',' + x], t = terrain(v, r, x);
  if (pcs.length) {
    const p = pcs[0], pl = p.owner >= 0 ? v.players[p.owner] : null, ch = pl && pl.chief && CHIEFS[pl.chief];
    const [left, max] = life(p);
    const pills = [];
    if (p.size !== 'E') pills.push(`<span class="sc-pill ${left ? 'ok' : 'bad'}">Intégrité ${left}/${max}</span>`);
    if (p.die) pills.push(`<span class="sc-pill">Dé ${p.die}</span>`);
    if (p.fire) pills.push('<span class="sc-pill bad">🔥 En feu</span>');
    if (p.acid) pills.push('<span class="sc-pill bad">🧪 Corrodé</span>');
    for (const c of upgrades(p)) pills.push(`<span class="sc-pill">${upgradeIcon(c.id)} ${esc(CARDS[c.id][0])}</span>`);
    if (pcs.length > 1) pills.push(`<span class="sc-pill">+${pcs.length - 1} moto</span>`);
    box.innerHTML = `<div class="sc-head ${pl ? 'c' + pl.id : ''}">${ch ? chiefPortrait(pl.chief, pl.id) : ''}<span>${esc(cap(nameOf(p)))}</span></div>`
      + `<div class="sc-row">${pills.join('')}</div>`
      + (p.dmg.length ? `<div class="sc-desc">Dégâts : ${esc(wounds(p).join(', '))}</div>` : ch ? `<div class="sc-desc">Chef : ${esc(ch.name)} — ${esc(ch.perk)}</div>` : '');
    box.hidden = false; return;
  }
  if (drn) {
    box.innerHTML = `<div class="sc-head c${drn.id}"><span>🎯 Drone ${esc(of(drn.name))}</span></div><div class="sc-desc">${esc(explain('piece:drone')[1])}</div>`;
    box.hidden = false; return;
  }
  if (k === '?') {
    const [title, desc] = explain('danger:?');
    box.innerHTML = `<div class="sc-head" style="background:#e3151b;color:#fff"><span>⚠️ ${esc(title)}</span></div><div class="sc-desc">${esc(desc)}</div>`;
    box.hidden = false; return;
  }
  const seen = k === 'huile' || k === 'mine' || k === 'fosse';
  if (seen || '*x>vs~#°'.includes(t)) {
    const [title, desc] = seen ? explain('danger:' + k) : explain('sol:' + t);
    box.innerHTML = `<div class="sc-head"><span>${esc(spot(r, x))} · ${esc(title)}</span></div><div class="sc-desc">${esc(desc)}</div>`;
    box.hidden = false; return;
  }
  box.hidden = true;
};

/* ---------- explications : toucher un élément, ou garder le doigt dessus s'il sert à jouer ---------- */
/** Tout ce qu'on peut dire d'une pièce : ce qu'elle est, son intégrité, son chef, ses dégâts, son état, sa carte. */
function pieceTip(p) {
  const [left, max] = life(p);
  const pl = p.owner >= 0 && shown ? shown.players[p.owner] : null, ch = pl && pl.chief && CHIEFS[pl.chief];
  const all = [[cap(nameOf(p)) + (p.size !== 'E' ? ` (${left}/${max})` : ''), explain('piece:' + p.size)[1]]], add = k => all.push(explain(k));
  if (ch) all.push(['Chef : ' + ch.name, ch.perk]);
  p.dmg.forEach(t => { const [name, text] = t.order ? [RIG[p.size][t.order] + ' en panne', explain('degat:panne')[1]] : explain(harm(t)); all.push([name + (t.type === 'embardee' ? ' vers l’' + DIRS[t.dir] : ''), text]); });
  if (p.size !== 'T' && p.size !== 'E' && down(p)) add('etat:horsservice');
  if (p.fire) add('etat:feu');
  if (heat(p)) add('brasier:' + p.blaze[0]);
  if (p.acid) add('etat:corrosion');
  for (const c of upgrades(p)) add('carte:' + c.id);
  if (spent(p)) add('etat:joue');
  return all;
}
/** Ce qui se trouve sur une case, puis son terrain. Une case danger cachée ne révèle jamais ce qu'il y a en dessous. */
function cellTip(r, x) {
  const v = shown, k = v.tokens[r + ',' + x];
  if (x >= v.base + 30) return [explain(v.last ? 'sol:fin' : 'sol:suite')];
  return [...v.pieces.filter(p => !p.waiting && p.r === r && p.x === x).flatMap(pieceTip),
    ...v.players.filter(p => p.drone && p.drone.r === r && p.drone.x === x).map(p => ['Drone ' + of(p.name), explain('piece:drone')[1]]),
    k === '?' ? explain('danger:?') : ['huile', 'mine', 'fosse'].includes(k) ? explain('danger:' + k) : null,
    k === '?' || k === 'fosse' ? null : explain('sol:' + terrain(v, r, x))].filter(Boolean);
}
let press = 0, pressed = false, finger = 0;
/** Affiche des explications, loin du doigt. lead : une phrase à mettre en tête. */
function tip(all, lead = '') {
  if ($('scan-tip')) $('scan-tip').hidden = true;
  $('tip').innerHTML = `${lead ? `<div class="lead">${esc(lead)}</div>` : ''}${all.map(([t, s]) => `<div><b>${esc(t)}</b>${esc(s)}</div>`).join('')}<button type="button" aria-label="Fermer l’explication">✕</button>`;
  $('tip').classList.toggle('high', finger > innerHeight * 0.55); $('tip').hidden = false; $('tip').scrollTop = 0;
}
function untip() { if ($('tip').hidden) return; $('tip').hidden = true; board.trail(); }
/** L'élément expliqué sous le doigt, même si c'est un bouton désactivé. */
const helped = e => e.target.closest && (e.target.closest('[data-help]') || [...e.target.querySelectorAll(':disabled[data-help]')].find(b => { const r = b.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }));
function explained(el) {
  const [kind, id] = el.dataset.help.split(':'), p = kind === 'vu' && byId(+id), one = p ? null : explain(el.dataset.help);
  if (p) tip(pieceTip(p)); else if (one) tip([one]);
}
document.addEventListener('pointerdown', e => {
  finger = e.clientY; pressed = false; clearTimeout(press);
  if (e.target.closest('#tip')) return;
  untip();
  const el = helped(e); if (el) press = setTimeout(() => { pressed = true; explained(el); }, 420);
}, true);
document.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' && Math.abs(e.clientY - finger) > 10) clearTimeout(press); }, true);
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => clearTimeout(press), true);
document.addEventListener('contextmenu', e => { if (helped(e)) e.preventDefault(); });
document.addEventListener('click', e => {
  if (e.target.closest('#tip')) return untip();
  if (pressed) { pressed = false; e.preventDefault(); e.stopPropagation(); return; }   // l'appui long a déjà répondu
  const el = helped(e), play = e.target.closest('button:not(:disabled)');
  if (el && (!play || (play !== el && play.contains(el)))) { e.stopPropagation(); explained(el); }
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') { untip(); if (document.body.classList.contains('broadcast')) setBroadcast(false); } });
/* ---------- caméra 3 modes (#5) ---------- */
const CAMS = [['classic', '🎥', 'Caméra classique'], ['chase', '🏎️', 'Caméra poursuite rasante'], ['heli', '🚁', 'Caméra vue hélico']];
if ($('cam-btn')) {
  if (!board.setCam) $('cam-btn').hidden = true;
  else {
    let ci = Math.max(0, CAMS.findIndex(c => c[0] === store.get('cam')));
    const applyCam = () => { board.setCam(CAMS[ci][0]); $('cam-btn').textContent = CAMS[ci][1]; $('cam-btn').title = CAMS[ci][2]; $('cam-btn').setAttribute('aria-label', CAMS[ci][2]); store.set('cam', CAMS[ci][0]); };
    applyCam();
    $('cam-btn').onclick = () => { ci = (ci + 1) % CAMS.length; applyCam(); };
  }
}
/* ---------- bouton Son & Tambours du Désert (3 états : 🔊 → 🥁 → 🔇) ---------- */
if ($('snd-btn')) {
  if (!Sound) $('snd-btn').hidden = true;
  else {
    const applySnd = () => {
      const mode = Sound.mode ? Sound.mode() : (Sound.isOn() ? 'sfx' : 'off');
      $('snd-btn').textContent = mode === 'all' ? '🥁' : mode === 'sfx' ? '🔊' : '🔇';
      $('snd-btn').classList.toggle('muted', mode === 'off');
      $('snd-btn').classList.toggle('drums', mode === 'all');
      $('snd-btn').title = mode === 'all' ? 'Sons + Tambours du Désert (cliquer pour couper)' : mode === 'sfx' ? 'Sons actifs (cliquer pour lancer les Tambours)' : 'Son coupé (cliquer pour activer)';
      $('snd-btn').setAttribute('aria-label', $('snd-btn').title);
    };
    applySnd();
    $('snd-btn').onclick = () => { const mode = Sound.cycleMode ? Sound.cycleMode() : (Sound.toggle() ? 'sfx' : 'off'); applySnd(); if (mode !== 'off') Sound.click(); };
  }
}
/* ---------- Mode Diffusion Télé (#8) ---------- */
if ($('cast-btn')) $('cast-btn').onclick = () => setBroadcast(!document.body.classList.contains('broadcast'));
if ($('cast-exit')) $('cast-exit').onclick = () => setBroadcast(false);
/* ---------- effets visuels BD, audio procédural, Radio Pirate, Planche BD 4 cases & Klaxon ---------- */
const calmFx = matchMedia('(prefers-reduced-motion: reduce)');
let lastMoveSfx = 0;
function playEventSfx(e) {
  if (!Sound) return;
  const txt = e.text || '';
  if (e.kind === 'move') {
    const now = performance.now();
    if (now - lastMoveSfx > 280) {
      lastMoveSfx = now;
      const p = e.piece != null && e.view && e.view.pieces.find(x => x.id === e.piece);
      Sound.engine(p ? p.size : 'M');
    }
  } else if (e.kind === 'order') {
    Sound.order(txt);
  } else if (e.kind === 'bonus') {
    Sound.order('Bonus');
  } else if (e.kind === 'shot') {
    Sound.shot(!!e.hit);
    if (e.hit) Sound.vibe('hit');
  } else if (e.kind === 'crash') {
    Sound.crash(); Sound.vibe('hit');
  } else if (e.kind === 'damage') {
    const big = e.card && e.card.type === 'explosion';
    Sound.boom(big); Sound.vibe(big ? 'boom' : 'hit');
  } else if (e.kind === 'kill') {
    Sound.boom(true); Sound.vibe('boom');
  } else if (e.kind === 'fire') {
    Sound.card('incendie');
  } else if (e.kind === 'acid') {
    Sound.card('toxique');
  } else if (e.kind === 'out') {
    Sound.out(); Sound.vibe('boom');
  } else if (e.kind === 'win') {
    Sound.win(); Sound.vibe('turn');
  }
}
function updateRadio(e) {
  const txt = e.text || '', v = e.view;
  if (!v) return;
  const pl = v.players[v.active];
  if (e.kind === 'shot') {
    if (e.hit) radio.miss = 0;
    else {
      radio.miss++;
      if (radio.miss >= 3) radio.line = 'Trois tirs dans le sable ! On règle les viseurs, les gars !';
    }
  } else if (e.kind === 'kill') {
    if (/propre drone/i.test(txt)) radio.line = 'Auto-sabotage ! Quelqu’un a oublié où il avait garé son drone !';
    else radio.line = 'Un tas de ferraille fumant de plus sur l’asphalte !';
  } else if (e.kind === 'order') {
    if (txt.includes('pulvérise')) radio.line = 'Le Mastodonte fait du gravier ! Plus rien ne l’arrête !';
    else if (pl && pl.chief && CHIEFS[pl.chief] && CHIEFS[pl.chief].specials.some(([, t]) => txt.startsWith(t))) {
      radio.line = pl.name + ' sort la botte secrète de ' + CHIEFS[pl.chief].name + ' !';
    }
  } else if (e.kind === 'dice' && txt.includes('s’envole')) {
    radio.line = 'Décollage immédiat ! Pas besoin de piste dans le désert !';
  } else if (e.kind === 'scroll') {
    radio.line = v.last ? 'Dernier plateau ! La tempête se déchaîne, sprint final !' : 'La tempête avale l’arrière-garde ! Accélérez ou périssez !';
  } else if (e.kind === 'out') {
    radio.line = 'Un convoi mord la poussière ! Qui sera le prochain ?';
  } else if (e.kind === 'win' && v.over) {
    radio.line = 'Et c’est plié ! ' + v.players[v.over.winner].name + ' règne sur le désert !';
  } else if (e.kind === 'move' && v.round >= 2) {
    let best = -1, lead = -1;
    for (const p of v.pieces) if (!p.waiting && p.owner >= 0 && p.x > best) { best = p.x; lead = p.owner; }
    if (lead >= 0 && radio.lead >= 0 && lead !== radio.lead) radio.line = 'Changement en tête ! ' + v.players[lead].name + ' prend les commandes !';
    if (lead >= 0) radio.lead = lead;
  }
}
function captureComic(e) {
  if (!board.snapshot) return;
  const grab = (slot, capText, prio = 1) => {
    if (comicFrames[slot] && comicFrames[slot].prio >= prio) return;
    const src = board.snapshot();
    if (src) comicFrames[slot] = { src, cap: capText, prio };
  };
  if (e.kind === 'move' && !comicFrames.start && e.view && e.view.pieces.some(p => !p.waiting && p.owner >= 0)) {
    grab('start', '1. DÉPART', 1);
  } else if (e.kind === 'kill') {
    grab('crash', '2. GROS K.O. !', 3);
  } else if (e.kind === 'damage' && e.card && e.card.type === 'explosion') {
    grab('crash', '2. KABOOM !', 2);
  } else if (e.kind === 'crash') {
    grab('crash', '2. GROS CHOC !', 1);
  } else if (e.kind === 'shot') {
    grab('shot', e.hit ? '3. TIR AU BUT !' : '3. DUEL AU FEU !', e.hit ? 2 : 1);
  } else if (e.kind === 'win') {
    const src = photoFinish || board.snapshot();
    if (src) { photoFinish = src; comicFrames.finish = { src, cap: '4. ARRIVÉE !', prio: 3 }; }
  }
}
function fxOverlay(cls, html, ms) {
  const host = $('fx-layer'); if (!host || calmFx.matches) return;
  const el = document.createElement('div'); el.className = cls + ' go'; if (html) el.innerHTML = html;
  host.append(el); setTimeout(() => el.remove(), ms);
}
$('board').addEventListener('convois:fx', ev => {
  const { kind, tone, tag, dur } = ev.detail || {};
  if (kind === 'speed') fxOverlay('fx-speed ' + (tone || ''), '', 760);
  if (kind === 'flash') fxOverlay('fx-flash ' + (tone || ''), '', 200);
  if (kind === 'cinema' && !calmFx.matches && document.body.classList.contains('tv')) {
    const tagEl = $('cinema') && $('cinema').querySelector('.cin-tag');
    if (tagEl) tagEl.textContent = tag ? '🎬 ' + tag : '';
    document.body.classList.add('cinema');
    clearTimeout(cinemaTimer);
    cinemaTimer = setTimeout(() => document.body.classList.remove('cinema'), Math.max(900, dur || 1300));
  }
});
if ($('fx-layer')) $('fx-layer').onclick = e => { const b = e.target.closest('[data-act="save-pf"]'); if (b && shown) savePhotoFinish(shown); };
function fxStamp(e) {
  if (e.kind === 'round') fxOverlay('fx-stamp c' + e.view.active, 'Manche ' + e.view.round + '<small>' + esc(e.view.players[e.view.active].name) + ' ouvre la route</small>', 1100);
  else if (e.kind === 'scroll' && e.view.last && /dernier/i.test(e.text || '')) fxOverlay('fx-stamp c0', 'Dernier plateau !<small>Ligne d’arrivée en vue</small>', 1150);
  else if (e.kind === 'out') fxOverlay('fx-stamp c0', 'Convoi éliminé !<small>' + esc(e.text) + '</small>', 1150);
  else if (e.kind === 'win') {
    if (!photoFinish && board.snapshot) photoFinish = board.snapshot();
    fxOverlay('fx-stamp c' + (e.view.over ? e.view.over.winner : 0), 'Victoire !<small>' + esc(e.text) + '</small>', 1500);
  } else if ((e.kind === 'order' || e.kind === 'dice') && e.text && e.view) {
    const pl = e.view.players[e.view.active], c = pl && pl.chief && CHIEFS[pl.chief], own = c && c.specials.find(([, t]) => e.text.startsWith(t));
    if (own) {
      fxOverlay('fx-punch c' + pl.id, `${chiefPortrait(pl.chief, pl.id)}<div><b>${esc(c.name)} · ${esc(own[1])}</b><span>« ${esc(chiefPunchline(pl.chief))} »</span></div>`, 1900);
    }
  }
}
function comicList() {
  const order = ['start', 'crash', 'shot', 'finish'];
  return order.map(k => comicFrames[k]).filter(Boolean);
}
function savePhotoFinish(v) {
  const frames = comicList();
  if (frames.length < 2) {
    if (!photoFinish) return;
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 760;
      const g = cv.getContext('2d'), w = v.over ? v.players[v.over.winner] : null;
      g.fillStyle = '#fff4dc'; g.fillRect(0, 0, cv.width, cv.height);
      g.strokeStyle = '#17121f'; g.lineWidth = 18; g.strokeRect(18, 18, cv.width - 36, cv.height - 36);
      g.drawImage(img, 42, 118, cv.width - 84, cv.height - 196);
      g.lineWidth = 8; g.strokeRect(42, 118, cv.width - 84, cv.height - 196);
      g.fillStyle = ['#e8412e', '#2b8fd0', '#f7c21c', '#8f55c0', '#2f9e4f', '#e56aa8'][v.over ? v.over.winner : 0] || '#ffd21f';
      g.fillRect(42, 42, cv.width - 84, 64); g.strokeRect(42, 42, cv.width - 84, 64);
      g.fillStyle = v.over && (v.over.winner === 2 || v.over.winner === 5) ? '#17121f' : '#ffffff';
      g.font = '400 34px "Bowlby One",Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('FIN DU CONVOI — VICTOIRE DE ' + (w ? w.name.toUpperCase() : ''), cv.width / 2, 76);
      g.fillStyle = '#17121f'; g.font = '700 24px "Barlow Semi Condensed",sans-serif';
      g.fillText(v.over ? v.over.text : 'Dernier Convoi', cv.width / 2, cv.height - 46);
      const a = document.createElement('a'); a.download = 'dernier-convoi-victoire.png'; a.href = cv.toDataURL('image/png'); a.click();
    };
    img.src = photoFinish;
    return;
  }
  Promise.all(frames.map(f => new Promise(res => { const im = new Image(); im.onload = () => res({ im, cap: f.cap }); im.onerror = () => res(null); im.src = f.src; }))).then(loaded => {
    const ok = loaded.filter(Boolean); if (!ok.length) return;
    const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 920;
    const g = cv.getContext('2d'), w = v.over ? v.players[v.over.winner] : null;
    g.fillStyle = '#fff4dc'; g.fillRect(0, 0, cv.width, cv.height);
    g.strokeStyle = '#17121f'; g.lineWidth = 16; g.strokeRect(16, 16, cv.width - 32, cv.height - 32);
    g.fillStyle = ['#e8412e', '#2b8fd0', '#f7c21c', '#8f55c0', '#2f9e4f', '#e56aa8'][v.over ? v.over.winner : 0] || '#ffd21f';
    g.fillRect(36, 36, cv.width - 72, 68); g.lineWidth = 7; g.strokeRect(36, 36, cv.width - 72, 68);
    g.fillStyle = v.over && (v.over.winner === 2 || v.over.winner === 5) ? '#17121f' : '#ffffff';
    g.font = '400 34px "Bowlby One",Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('DERNIER CONVOI — PLANCHE DE ' + (w ? w.name.toUpperCase() : 'LA COURSE'), cv.width / 2, 72);
    const cols = 2, rows = Math.ceil(ok.length / 2), pad = 20, cw = (cv.width - 72 - pad) / cols, ch = (cv.height - 196 - (rows > 1 ? pad : 0)) / rows;
    ok.forEach((p, idx) => {
      const col = idx % 2, row = Math.floor(idx / 2), x = 36 + col * (cw + pad), y = 122 + row * (ch + pad);
      g.drawImage(p.im, x, y, cw, ch);
      g.lineWidth = 7; g.strokeStyle = '#17121f'; g.strokeRect(x, y, cw, ch);
      g.fillStyle = '#ffd21f'; g.fillRect(x + 12, y + 12, 230, 36); g.lineWidth = 4; g.strokeRect(x + 12, y + 12, 230, 36);
      g.fillStyle = '#17121f'; g.font = '400 18px "Bowlby One",Impact,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(p.cap, x + 22, y + 31);
    });
    g.fillStyle = '#17121f'; g.font = '700 24px "Barlow Semi Condensed",sans-serif'; g.textAlign = 'center';
    g.fillText(v.over ? v.over.text : 'Dernier Convoi', cv.width / 2, cv.height - 40);
    const a = document.createElement('a'); a.download = 'dernier-convoi-planche-bd.png'; a.href = cv.toDataURL('image/png'); a.click();
  });
}
function podiumHtml(v) {
  const n = v.players.length, cnt = () => Array(n).fill(0);
  const shots = cnt(), mines = cnt(), crash = cnt(), boom = cnt(), slip = cnt(), nitro = cnt();
  for (const l of full) {
    const p = l.player; if (p == null || p < 0 || p >= n) continue;
    const t = l.text || '';
    if (l.kind === 'shot' && t.startsWith('Touché')) shots[p]++;
    if (l.kind === 'token' && t.startsWith('Mine')) mines[p]++;
    if (l.kind === 'crash') crash[p]++;
    if ((l.kind === 'damage' && t.includes('Explosion')) || t.includes('projeté')) boom[p]++;
    if ((l.kind === 'token' && (t.startsWith('Huile') || t.startsWith('Boue'))) || t.includes('glisse')) slip[p]++;
    if ((l.kind === 'order' && (t.startsWith('Turbo') || t.startsWith('Dérapage'))) || l.kind === 'bonus') nitro[p]++;
  }
  const best = (arr, title, unit) => {
    const max = Math.max(...arr); if (!max) return null;
    const i = arr.indexOf(max);
    return { i, title, desc: v.players[i].name + ' — ' + max + ' ' + unit };
  };
  const list = [
    best(shots, 'Gâchette d’or', 'tir(s) au but'),
    best(crash, 'Bélier fou', 'collision(s)'),
    best(mines, 'Aimant à mines', 'mine(s)'),
    best(boom, 'Cascadeur fou', 'vol(s) plané(s)'),
    best(slip, 'Roi de la glisse', 'dérapage(s) boue/huile'),
    best(nitro, 'Accro au nitro', 'boost(s)'),
  ].filter(Boolean).slice(0, 4);
  if (!photoFinish && board.snapshot) { photoFinish = board.snapshot(); if (!comicFrames.finish && photoFinish) comicFrames.finish = { src: photoFinish, cap: '4. ARRIVÉE !', prio: 3 }; }
  const win = v.over && v.players[v.over.winner], frames = comicList();
  const body = frames.length >= 2
    ? `<div class="comic-strip">${frames.map(f => `<div class="comic-cell"><img alt="${esc(f.cap)}" src="${f.src}"><span>${esc(f.cap)}</span></div>`).join('')}</div>`
    : `<img class="pf-img" alt="Vignette de fin de partie" src="${photoFinish}">`;
  const btnText = frames.length >= 2 ? 'Enregistrer la planche BD' : 'Enregistrer la vignette';
  const pf = (photoFinish || frames.length) && win ? `<div class="photo-finish c${win.id}"><div class="pf-cap">Fin du convoi — Victoire ${esc(of(win.name))} !</div>${body}<div class="pf-bar"><span>${esc(v.over.text)}</span><button type="button" data-act="save-pf">${btnText}</button></div></div>` : '';
  const pod = list.length ? `<div class="podium"><div class="podium-title">Palmarès du désert</div><div class="awards">${list.map(a => `<div class="award c${a.i}"><b>${a.title}</b><span>${esc(a.desc)}</span></div>`).join('')}</div></div>` : '';
  return pf + pod;
}
/* ---------- Barre de course « Télémétrie Live » sur la vue Télé (#4) ---------- */
function renderTelemetry(v, tv) {
  const el = $('telemetry'); if (!el) return;
  if (!tv || !v || !v.round) { el.hidden = true; return; }
  el.hidden = false;
  const total = Math.max(50, v.base + 30);
  const stormPct = Math.min(82, (v.base / total) * 100);
  const pos = v.players.map(pl => {
    const cars = v.pieces.filter(p => p.owner === pl.id && !p.waiting);
    const maxX = cars.length ? Math.max(...cars.map(p => p.x)) : v.base;
    const minX = cars.length ? Math.min(...cars.map(p => p.x)) : v.base;
    return { pl, maxX, minX, alive: pl.alive, onRoad: cars.length > 0 };
  });
  const alivePos = pos.filter(p => p.alive);
  const topX = alivePos.length ? Math.max(...alivePos.map(p => p.maxX)) : v.base;
  const leader = alivePos.find(p => p.maxX === topX && p.onRoad);
  const doomZone = !v.last && topX >= v.base + 22;
  const doomed = doomZone ? alivePos.filter(p => p.onRoad && p.minX < v.base + 10) : [];
  const pipsHtml = alivePos.map(({ pl, maxX, minX, onRoad }) => {
    const pct = Math.max(3, Math.min(97, ((maxX + 0.5) / total) * 100));
    const isLead = leader && leader.pl.id === pl.id, isDoom = doomZone && onRoad && minX < v.base + 10;
    return `<span class="tele-pip c${pl.id} ${isLead ? 'lead' : ''} ${isDoom ? 'doom' : ''}" style="left:${pct.toFixed(1)}%" title="${esc(pl.name)}">${esc(pl.name[0].toUpperCase())}</span>`;
  }).join('');
  const leftTag = leader ? `<span class="tele-badge lead">🏁 En tête : ${esc(leader.pl.name)}</span>` : '<span>Départ de la course</span>';
  const rightTag = doomed.length ? `<span class="tele-badge doom">⚠️ Danger tempête : ${esc(doomed.map(d => d.pl.name).join(', '))}</span>` : `<span>${v.last ? '🔥 Dernier plateau !' : v.players.length > 2 ? 'Arrivée après la première élimination' : 'Arrivée · 50 cases'}</span>`;
  el.innerHTML = `<div class="tele-meta">${leftTag}${rightTag}</div><div class="tele-track"><div class="tele-storm" style="width:${stormPct.toFixed(1)}%"></div><div class="tele-fin"></div>${pipsHtml}</div>`;
}
/* ---------- Bannières de tension dramatique (#8) & intensité musicale (#3) ---------- */
function checkTension(v) {
  if (!v || !v.round || v.over) {
    if (Sound && Sound.setIntensity) Sound.setIntensity(0);
    return;
  }
  const alive = v.players.filter(p => p.alive).length;
  const maxCarX = v.pieces.reduce((m, p) => (!p.waiting && p.owner >= 0 && p.x > m ? p.x : m), v.base);
  if (Sound && Sound.setIntensity) {
    Sound.setIntensity(v.last || (v.players.length > 2 && alive <= 2) ? 2 : v.round >= 3 ? 1 : 0);
  }
  const fire = (key, title, sub) => {
    if (tensionSeen.has(key)) return;
    tensionSeen.add(key);
    fxOverlay('fx-tension', title + '<small>' + esc(sub) + '</small>', 2100);
  };
  if (v.players.length > 2 && alive === 2) fire('duel', '⚡ DUEL FINAL !', 'Plus que deux convois en course !');
  if (v.last && maxCarX >= v.base + 22) fire('sprint', '🔥 SPRINT ARRIVÉE !', 'La ligne d’arrivée est en ligne de mire !');
  if (!v.last && maxCarX >= v.base + 25 && v.pieces.some(p => !p.waiting && p.owner >= 0 && p.x < v.base + 10)) {
    fire('storm:' + v.base, '🌪️ TEMPÊTE IMMINENTE !', 'Le plateau arrière va être englouti !');
  }
}
const picture = (size, owner) => board.gl ? `<img alt="" src="${portrait(board.gl, size, owner)}">` : `<svg viewBox="-32 -20 64 40" class="c${owner}" aria-hidden="true">${CAR[size]}</svg>`;
const cap = s => s[0].toUpperCase() + s.slice(1);
const nameOf = p => p.size === 'E' ? 'l’épave' : (p.size === 'B' ? 'la moto ' + p.num : ('UC'.includes(p.size) ? 'la ' : 'le ') + KIND[p.size]) + ' ' + of(shown.players[p.owner].name);
/** Les véhicules d'un joueur, éliminés compris : [taille, nom court, pièce ou rien]. */
const roster = pl => { const mine = shown.pieces.filter(p => p.owner === pl.id); return pl.kind === 'meute' ? [1, 2, 3, 4, 5].map(n => ['B', String(n), mine.find(p => p.num === n)]) : [...CREW[pl.kind] || CREW.convoi].map(k => [k, cap(KIND[k]), mine.find(p => p.size === k)]); };
const spot = (r, x) => ROWS[r] + (x % 10 + 1);
const byId = id => shown.pieces.find(p => p.id === id);
let unveiled = null;   // joueur qui a dit tenir l'appareil, pour ses choix secrets
function paint(q, e) {
  const v = shown, me = seat(), tv = me === null;
  document.body.classList.toggle('tv', tv);
  if (!tv && document.body.classList.contains('broadcast')) setBroadcast(false);
  document.body.classList.toggle('behind', !!board.behind && board.behind());   // l'avant de la route est en haut de l'écran
  const opts = [['auto', 'Tour en cours'], ...v.players.map(p => [String(p.id), 'Vue ' + of(p.name)]), ['plateau', 'Plateau (télé)']];
  const html = opts.map(([a, b]) => `<option value="${a}">${esc(b)}</option>`).join('');
  if ($('viewpick').dataset.h !== html) { $('viewpick').innerHTML = html; $('viewpick').dataset.h = html; }
  $('viewpick').value = opts.some(o => o[0] === viewMode) ? viewMode : 'auto';
  $('round').textContent = v.round ? 'Manche ' + v.round + ', tour ' + Math.min(v.turn, 3) + ' sur 3' + (v.road ? ', dé de route ' + v.road : '') : 'Mise en place';
  const mine = q && q.left && (viewMode === 'auto' ? self() : me), done = mine != null && mine !== undefined && !!q && !!q.left && !q.left.includes(mine);   // a déjà choisi, les autres pas encore
  const veil = q && q.secret && viewMode === 'auto' && self() !== q.player && unveiled !== q.player;   // choix secret : on demande qui tient l'appareil
  if (!q || !q.secret) unveiled = null;
  const can = q && q.player === me && !msg.bots[me] && !veil;
  const marks = can ? choices(q) : { cells: [], live: [] };
  // Vue d'un joueur pendant le tour d'un autre : on suit celui qui joue, sans pouvoir jouer pour lui.
  const star = tv || can || viewMode === 'auto' || v.over || (q && q.left) || !v.players[v.active] ? me : v.active;
  if (!can && q && !q.secret && !msg.bots[q.player]) marks.cells = choices(q).cells.map(({ pick, ...c }) => c);
  const focus = v.mv ? v.mv.id : q && q.piece != null ? q.piece : sel.piece;
  board.draw(v, { ...marks, focus });
  news(q, e, me);
  renderTelemetry(v, tv);
  checkTension(v);
  $('panel').hidden = tv; $('panel').className = tv ? '' : 'c' + star;
  if (!tv) panel(can ? q : null, star, q, veil, done);
  const host = $('fx-layer'), tvPod = host && host.querySelector('.tv-podium');
  if (tv && v.over && !busy) {
    const ph = podiumHtml(v);
    if (host && ph && !tvPod) { const d = document.createElement('div'); d.className = 'tv-podium'; d.innerHTML = ph; host.append(d); }
  } else if (tvPod) tvPod.remove();
  const oppList = v.players.filter(p => p.id !== star).sort((a, b) => (b.id === me) - (a.id === me));
  const oppHead = !tv && oppList.length ? `<div class="opp-head"><b>Adversaires</b><span class="opp-dice">${v.road ? `<span class="opp-tag" data-help="de:route">Route ${flat(['route', v.road])}</span>` : ''}${common ? `<span class="opp-tag">${common.map(flat).join('')}</span>` : ''}</span></div>` : '';
  $('crews').innerHTML = tv ? v.players.map(p => crew(p, q)).join('') + middle() : oppHead + oppList.map(p => crew(p, q, true)).join('');
  document.body.classList.toggle('many', v.players.length > 2);  document.body.classList.toggle('full', v.players.length > 4);
  if (tv) centered = null; else follow(q, e, star);
}
/** Ce que ce joueur est en train de décider. */
const names = ids => ids.map(i => shown.players[i].name).join(', ').replace(/, ([^,]*)$/, ' et $1');
const waiting = q => q.left ? names(q.left) + (q.left.length > 1 ? ' choisissent' : ' choisit encore') + '.' : shown.players[q.player].name + ' ' + { assign: 'choisit un dé et un véhicule', order: 'peut donner un ordre', move: 'se déplace', bonus: 'peut prendre le bonus de route', shoot: 'peut tirer', reroll: 'peut exiger une relance', pick: 'fait un choix', reveal: 'retourne la carte ' + { danger: 'danger', degat: 'dégât', sequelle: 'séquelle' }[q.what], roll: q.dice && q.dice.length > 1 ? 'lance les dés' : 'lance un dé' }[q.type] + '.';
let lastNews = '';
function news(q, e, me) {
  const n = $('news'), who = e ? shown.active : q ? q.player : shown.over ? shown.over.winner : shown.active;
  let html;
  if (e || !q) { const s = e && !e.text ? note : e || note; html = (s && s.dice ? s.dice.map(flat).join('') : '') + '<span>' + esc(shown.over && !e ? shown.over.text : s ? s.text : '') + '</span>'; }
  else {
    html = '<span>' + esc(waiting(q)) + '</span>';
  }
  if (me === null && radio.line) html += `<span class="pirate" data-help="jeu:radio"><b>📻 Radio Pirate</b> ${esc(radio.line)}</span>`;
  const changed = html !== lastNews; lastNews = html;
  n.className = 'c' + who;
  n.innerHTML = html;
  if (changed && !calmFx.matches) { void n.offsetWidth; n.classList.add('pop'); }
}
/** Vue plateau : ce qui est commun à tous, entre les joueurs. */
function middle() {
  const v = shown, box = (name, dice) => `<div><h4>${name}</h4><div class="shared">${dice}</div></div>`, none = '<span class="die none" role="img" aria-label="pas encore lancé"></span>';
  return `<div class="middle">${box('Dé de route', v.road ? flat(['route', v.road]) : none)}${box('Dernier dé spécial', common ? common.map(flat).join('') : none)}</div>`;
}
/** Le véhicule a fini son tour pour cette manche. */
const spent = x => !!x && x.played && shown.car !== x.id && shown.mate !== x.id && !down(x);
/** Améliorations d'un véhicule : une, parfois deux. */
const upgrades = p => [p.card, p.card2].filter(Boolean);
/** Section du camion : ses dégâts sont des ordres en panne. */
const semi = p => 'TUC'.includes(p.size);
/** Nom d'un dégât, et son explication : pour une séquelle, ceux de sa carte. */
const hurt = t => (t.card ? SCARS[t.card][0] : DAMAGE_NAME[t.type]), harm = t => (t.card ? 'sequelle:' + t.card : 'degat:' + t.type);
/** Ce qu'il lui reste à encaisser, et son maximum. */
const life = p => { const max = semi(p) ? 2 : ROOM(p); return [Math.max(0, max - p.dmg.length), max]; };
const wounds = p => p.dmg.map(t => (t.order ? RIG[p.size][t.order] + ' en panne' : hurt(t)));
/** Hors service : plus d'emplacement de dégât libre. */
const down = x => x.dmg.length >= ROOM(x);
/** Le dé affecté à ce véhicule. */
const given = x => (x && x.die ? `<span class="face given" role="img" aria-label="Dé affecté : ${x.die}">${pips(x.die)}</span>` : '') + (x && heat(x) ? `<span class="heat" data-help="brasier:${x.blaze[0]}">${heat(x)}</span>` : '');
/** Effet du dé de brasier lancé pour ce véhicule cette manche ; rien en roue libre, où les points de plus ne comptent pas. */
const heat = x => (x.blaze && (x.blaze[1] || !/panique|fournaise/.test(x.blaze[0])) ? BLAZE_SIGN[x.blaze[0]] : '');
/** Pièce hors du plateau : pas encore partie, ou section du camion qui attend de revenir. */
const late = x => (semi(x) && shown.pieces.some(p => p.owner === x.owner && !p.waiting) ? 'suit' : 'au départ');
const ills = x => (x.fire ? ', en feu' : '') + (x.acid ? ', corrodé' : '');
/** Chef et améliorations d'un joueur, avec leurs effets. */
let kitOpen = store.get('fiche') !== false;
function kit(pl) {
  const c = CHIEFS[pl.chief], cars = shown.pieces.filter(p => p.owner === pl.id && p.card);
  if (!c && !cars.length) return '';
  const use = card => (card.used ? ' Plus rien à poser.' : card.left ? ' Encore ' + card.left + ' fois.' : '');
  return `<details class="kit" ${kitOpen ? 'open' : ''}><summary>${c ? chiefPortrait(pl.chief, pl.id) + '<span>' + esc(c.name) + ', ' + esc(c.role) + '</span>' : 'Améliorations'}</summary>${c ? `<p><b>Pouvoir.</b> ${esc(c.perk)}</p>${c.specials.map(([k, title, about]) => `<p><b>${esc(title)} (${faces(c.dice[k])}).</b> ${esc(about)}</p>`).join('')}` : ''}${cars.flatMap(p => upgrades(p).map(card => `<p><span data-help="carte:${card.id}" class="upg u-${upgradeKind(card.id)} ${card.used ? 'tilt' : ''}">${upgradeIcon(card.id)}${KIND[p.size]} · ${esc(CARDS[card.id][0])}</span> ${esc(CARDS[card.id][1] + use(card))}</p>`)).join('')}</details>`;
}
$('panel').addEventListener('toggle', e => { if (e.target.isConnected && e.target.open !== kitOpen) { kitOpen = e.target.open; store.set('fiche', kitOpen); } }, true);
/** Jetons Ordre encore à dépenser. */
const coins = p => (p.gems ? `<span class="coins" data-help="jeu:jeton" role="img" aria-label="Jetons Ordre : ${p.gems}">${'<i>★</i>'.repeat(p.gems)}</span>` : '');
function crew(p, q, opp = false) {
  const all = roster(p);
  const state = x => !x ? (p.kind === 'meute' ? '✕' : 'éliminé') : x.waiting ? late(x) : down(x) ? 'hors service' : spot(x.r, x.x) + (x.dmg.length ? ', ' + x.dmg.length + (x.dmg.length > 1 ? ' dégâts' : ' dégât') : '') + ills(x);
  const ordTag = opp && p.alive && shown.round && Object.keys(ordersOf(p)).length ? (p.order ? `<span class="crew-ord used" data-help="ordre:${p.order}">✓ ${esc(ORDER[p.order] || p.order)}</span>` : '<span class="crew-ord">Ordre dispo</span>') : '';
  return `<div class="crew c${p.id} ${q && (q.left ? q.left.includes(p.id) : q.player === p.id) ? 'now' : ''} ${p.alive ? '' : 'out'}"><h3><span>${esc(p.name)}${p.alive ? '' : ', éliminé'}</span>${ordTag}</h3>${p.chief ? `<div class="boss" data-help="chef:${p.chief}">${chiefPortrait(p.chief, p.id)}<span>${esc(CHIEFS[p.chief].name)}</span></div>` : ''}
  <div class="trio n${all.length}">${all.map(([k, name, x]) => `<span data-help="${x ? 'vu:' + x.id : 'piece:' + k}" class="${x ? spent(x) ? 'spent-car' : '' : 'no'}"><span class="pic">${picture(k, p.id)}${given(x)}</span><span class="st"><b>${name}</b>${state(x)}${x ? upgrades(x).map(c => `<i data-help="carte:${c.id}" class="upg u-${upgradeKind(c.id)} ${c.used ? 'tilt' : ''}">${upgradeIcon(c.id)}${CARDS[c.id][0]}</i>`).join('') : ''}</span></span>`).join('')}</div>
  <div class="list">${all.map(([k, name, x]) => `<span data-help="${x ? 'vu:' + x.id : 'piece:' + k}">` + (k === 'B' ? 'Moto ' : '') + name + ' : ' + state(x) + (x && x.die ? ', dé ' + x.die : '') + (x ? upgrades(x).map(c => ', ' + CARDS[c.id][0]).join('') : '') + (spent(x) ? ', a joué' : '') + '</span>').join('<br>')}</div>
  <div class="mini" data-help="de:mouvement">${p.dice.map(d => `<span class="face ${d.used ? 'u' : ''}" role="img" aria-label="${d.v}">${pips(d.v)}</span>`).join('')}${coins(p)}</div></div>`;
}
function follow(q, e, me) {
  const mine = shown.pieces.filter(p => p.owner === me && !p.waiting), ids = mine.map(p => p.id);
  let x = null;
  if (e) { if (ids.includes(e.piece)) x = byId(e.piece).x; else if (e.cell) x = e.cell[1]; }
  else if (q) {
    if (q.type === 'reroll') x = q.to[1];
    else if (q.piece != null && byId(q.piece)) x = byId(q.piece).waiting ? shown.base + 1 : byId(q.piece).x;
    else if (q.from) x = q.from[1];
    else if (sel.piece != null && byId(sel.piece)) x = byId(sel.piece).waiting ? shown.base + 1 : byId(sel.piece).x;
  }
  if (x == null && centered == null) x = mine.length ? Math.max(...mine.map(p => p.x)) : shown.base + 1;
  const key = x == null ? centered : x + '/' + shown.base;
  if (x != null && key !== centered) { board.center(x + 0.7, centered != null && centered.split('/')[1] == shown.base); centered = key; }
}

/* ---------- choix du joueur ---------- */
/** L'ordre choisi est-il payé, par un dé ou par un jeton Ordre ? */
const paid = () => sel.die != null || !!sel.gem;
function choices(q) {
  const cells = [], live = [], paths = {};
  let shooter = null;
  if (q.type === 'assign') live.push(...q.pieces);
  if (q.type === 'move') q.options.forEach((o, i) => { if (o.terrain === '#' && byId(q.piece).size !== 'T') cells.push({ r: o.r, x: o.x, pick: 'opt:' + i, tone: 'bad', label: '✕', aria: moveName(q, o) }); });
  if (q.type === 'move' || q.type === 'bonus') {
    const p0 = byId(q.piece);
    ways(q).forEach((c, i) => {
      cells.push({ r: c.r, x: c.x, pick: 'way:' + i, tone: c.tone, dim: !c.end, label: c.tone === 'bad' ? '✕' : '', aria: 'Rouler jusqu’en ' + spot(c.r, c.x) + { go: '', plus: ', avec le bonus de route', risk: ', trajet risqué', bad: ', élimination' }[c.tone] });
      const pts = [];
      if (p0 && !p0.waiting) pts.push([p0.r, p0.x]);
      for (const s of c.path) if (s !== 'bonus') pts.push([s.r, s.x]);
      paths['way:' + i] = { pts, tone: c.tone };
    });
  }
  if (q.type === 'pick') q.options.forEach((o, i) => { if (o.cell) cells.push({ r: o.cell[0], x: o.cell[1], pick: 'pick:' + i, tone: 'aim', aria: o.text }); });
  if (q.type === 'reveal') cells.push({ r: q.cell[0], x: q.cell[1], pick: 'reveal', tone: 'aim', aria: 'Retourner la carte' });
  if (q.type === 'shoot') { shooter = q.from; q.targets.forEach((id, i) => { const p = byId(id); cells.push({ r: p.r, x: p.x, pick: 'target:' + id, tone: 'aim', label: q.odds[i] + '/6', aria: 'Tirer sur ' + nameOf(p) }); live.push(id); }); }
  if (q.type === 'reroll') { const bad = q.to[0] < 0 || q.to[0] > 5 || q.to[1] < shown.base || terrain(shown, ...q.to) === '#'; if (q.to[0] >= 0 && q.to[0] <= 5) cells.push({ r: q.to[0], x: q.to[1], tone: bad ? 'bad' : 'aim' }); }
  if (q.type === 'order' && sel.order === 'frappe' && paid())
    for (let x = shown.base; x < shown.base + 30; x++) for (let r = 0; r < 6; r++) {
      const t = terrain(shown, r, x);
      if (t !== '#' && t !== '°' && !shown.tokens[r + ',' + x] && !shown.pieces.some(p => !p.waiting && p.r === r && p.x === x) && !shown.players.some(p => p.drone && p.drone.r === r && p.drone.x === x)) {
        const near = ARC.some(d => { const [a, b] = step(r, x, d); return shown.pieces.some(p => !p.waiting && p.owner !== q.player && p.owner >= 0 && p.r === a && p.x === b); });
        cells.push({ r, x, pick: 'drone:' + r + ',' + x, tone: near ? 'aim' : 'free', aria: 'Poser le drone en ' + spot(r, x) });
      }
    }
  return { cells, live, paths, shooter };
}
function moveName(q, o) {
  const p = byId(q.piece), what = { '=': 'route', '.': 'bas-côté', '~': 'boue', '#': 'rocher, élimination', '*': 'brasier', x: 'boue toxique', v: 'sol vitrifié', s: 'plaine de sel', '>': 'tremplin' }[o.terrain] || (shown.last ? 'arrivée !' : 'plateau suivant');
  return (p.waiting ? 'Ligne ' + ROWS[o.r] : o.r === p.r ? 'Avant' : o.r < p.r ? 'Avant-gauche' : 'Avant-droite') + ' : ' + what;
}
const ILL = { fire: 'feu', acid: 'corrosion' };
/** Effet de chaque ordre en une phrase courte, pour le tableau de commande. Le détail est dans aide.js ; l'ordre spécial d'un chef a son texte dans CHIEFS. */
const EFFECT = {
  frappe: 'Pose ton drone sur une case libre, puis tire.', turbo: 'Ajoute la valeur de ce dé au déplacement.', derapage: 'Traverse le premier véhicule rencontré.', reparation: 'Retire un dégât ou le feu.',
};
const ORDER_ICO = {
  bricolage: '🧰', transfert: '🔁', petard: '✨', flammes: '🔥', belier: '🐏', emballement: '⏩', mille: '🎯',
  frappe: '🎯', turbo: '⚡', derapage: '💨', reparation: '🔧',
};
const ORDER_SHORT = { reparation: 'Répar.', derapage: 'Dérap.' };
/** Ordres sans effet à la première manche. */
const NO_WAR = /^(frappe|flammes|mille)$/;
/** Valeurs de dé d'un ordre, pour un losange. Étoile : seulement avec un jeton. */
const range = l => (!l.length ? '★' : l.length > 1 ? l[0] + '-' + l[l.length - 1] : String(l[0]));
/** État anticipé de chaque ordre du joueur selon ses dés libres (et après le dé présélectionné en phase assign). */
function orderStates(pl, ranges, kind) {
  const boss = pl.chief && CHIEFS[pl.chief], marks = pl.marks || [];
  const used = pl.order || (pl.dice.find(d => d.used && ORDER[d.used]) || {}).used || null;
  const freeAll = pl.dice.filter(d => !d.used).map(d => d.v);
  const previewDrop = kind === 'assign' && sel.die != null;
  const freeAfter = previewDrop ? pl.dice.filter((d, i) => !d.used && i !== sel.die).map(d => d.v) : freeAll;
  const items = Object.keys(ranges).map(k => {
    const l = ranges[k], own = boss && boss.specials.find(x => x[0] === k), gem = pl.gems > 0;
    const r1 = shown.round === 1 && NO_WAR.test(k), done = used === k || marks.includes(k);
    const hasNow = !r1 && (gem || (!used && freeAll.some(n => l.includes(n))));
    const hasAfter = !r1 && (gem || (!used && freeAfter.some(n => l.includes(n))));
    const state = done ? 'done' : r1 ? 'r1' : hasAfter ? 'ok' : used ? 'spent' : hasNow ? 'lose' : 'no';
    const why = done ? 'Déjà donné cette manche' : r1 ? 'Pas à la manche 1' : state === 'spent' ? 'Un seul ordre par manche avec un dé' : state === 'lose' ? 'Perdu si tu joues ce dé' : l.length ? 'Pas de dé compatible' : 'Il faut un jeton Ordre';
    const title = ORDER[k];
    return { k, l, own: !!own, title, desc: own ? own[2] : EFFECT[k], rng: range(l), ico: ORDER_ICO[k] || '⭐', short: ORDER_SHORT[k] || (title.length > 10 ? title.slice(0, 9) + '…' : title), state, why };
  });
  return { used, previewDrop, items };
}
/** Option 1 (mobile) : barre d'ordres compacte toujours visible sous les dés hors phase d'ordre. */
function orderStrip(pl, ranges, kind) {
  const { used, previewDrop, items } = orderStates(pl, ranges, kind);
  const head = used ? `<span class="ob-tag done">✓ ${esc(ORDER[used] || used)}</span>` : previewDrop ? '<span class="ob-tag warn">Après ce dé</span>' : '<span class="ob-tag">Ordres</span>';
  return `<div class="order-bar" aria-label="Ordres disponibles">${head}${items.map(o => `<span class="ob-pill st-${o.state} ${o.own ? 'boss' : ''}" data-help="ordre:${o.k}" title="${esc(o.title + ' (' + o.rng + ') — ' + (o.state === 'ok' ? o.desc : o.why))}"><i>${o.ico}</i><b>${esc(o.short)}</b><u>${o.rng}</u></span>`).join('')}</div>`;
}
/** Option 2 (grand écran) : tableau de commande permanent en tôle boulonnée (aperçu en temps réel hors phase d'ordre). */
function orderRefBoard(pl, ranges, kind) {
  const { used, previewDrop, items } = orderStates(pl, ranges, kind);
  const badge = used ? `<span class="ord-badge done">✓ Utilisé : ${esc(ORDER[used] || used)}</span>` : previewDrop ? '<span class="ord-badge warn">Aperçu après ce dé</span>' : '<span class="ord-badge">1 par manche</span>';
  return `<div class="ord-head"><b>Ordres du convoi</b>${badge}</div><div class="orders preview ${used ? 'used' : ''}">${items.map(o => `<div class="ord-tile st-${o.state} ${o.own ? 'boss' : ''}" data-help="ordre:${o.k}" tabindex="0" role="button"><i class="gem" role="img" aria-label="Dé : ${faces(o.l)}"><u>${o.rng}</u></i><b>${o.ico} ${esc(o.title)}</b><span>${esc(o.state === 'ok' ? o.desc : o.state === 'lose' ? '⚠ ' + o.why : o.why)}</span></div>`).join('')}</div>`;
}
/** Tableau de commande : un ordre par quart, ses valeurs de dé dans le losange du coin, et l'ordre spécial d'un chef en bandeau. Une fois l'ordre choisi, il reste seul. */
function orderBoard(q, pl, ranges) {
  const free = pl.dice.filter(d => !d.used).map(d => d.v), given = k => pl.order === k || (pl.marks || []).includes(k);
  const why = k => given(k) ? 'Déjà donné cette manche' : shown.round === 1 && NO_WAR.test(k) ? 'Pas à la manche 1' : !pl.gems && !ranges[k].length ? 'Il faut un jeton Ordre' : !pl.gems && pl.order ? 'Un seul ordre avec un dé' : !pl.gems && !free.some(n => ranges[k].includes(n)) ? 'Pas de dé pour ça' : 'Inutile pour l’instant';
  return `<div class="orders ${sel.order ? 'slim' : ''}">${orderStates(pl, ranges, 'order').items.map(({ k, l, own, title, desc, rng }) => {
    const o = q.orders[k];
    return `<button data-act="order:${k}" data-help="ordre:${k}" class="${own ? 'boss' : ''} ${sel.order === k ? 'on' : ''}" ${o ? '' : 'disabled'}><i class="gem" role="img" aria-label="Dé : ${faces(l)}"><u>${rng}</u></i><b>${esc(title)}${o && !o.dice.length ? ' ★' : ''}</b><span>${o ? esc(desc) : why(k)}</span></button>`;
  }).join('')}</div>`;
}
function panel(q, me, any, veil, done) {
  const pl = shown.players[me], v = shown, kind = q && q.type, ranges = ordersOf(pl);
  let ask = '', act = '', dice = [], key = [], orderHtml = '';
  if (kind === 'reveal') { ask = q.ask; act = `<button class="cardpick" data-act="reveal" aria-label="Retourner la carte">${cardBack(q.what)}</button>`; }
  if (kind === 'pick') {
    ask = q.ask;
    act = q.options.map((o, i) => {
      if (o.about && typeof o.token === 'string' && CHIEFS[o.token]) {
        return `<button class="choice choice-chief" data-help="chef:${o.token}" data-act="pick:${i}">${chiefPortrait(o.token, me)}<b>${esc(o.text)}</b>${o.about.map(t => `<span>${esc(t)}</span>`).join('')}</button>`;
      }
      if (o.about && typeof o.token === 'number' && CARDS[o.token]) {
        return `<button class="choice choice-tarot u-${upgradeKind(o.token)}" data-help="carte:${o.token}" data-act="pick:${i}"><span class="tarot-badge">${upgradeIcon(o.token)}</span><b>${esc(o.text)}<i class="tarot-tag">${upgradeLabel(o.token)}</i></b>${o.about.map(t => `<span>${esc(t)}</span>`).join('')}</button>`;
      }
      return o.about ? `<button class="choice" data-act="pick:${i}"><b>${esc(o.text)}</b>${o.about.map(t => `<span>${esc(t)}</span>`).join('')}</button>` : o.cell && q.options.length > 8 ? '' : `<button class="${o.token == null || o.token === false ? '' : 'go'}" data-act="pick:${i}">${esc(o.text)}</button>`;
    }).join('');
  }
  if (kind === 'roll') { ask = q.ask; act = `<button class="go throw" data-act="roll">${q.dice.length > 1 ? 'Lancer les dés' : 'Lancer le dé'}</button>`; }
  if (kind === 'assign') { dice = q.dice; ask = pl.kind === 'camion' ? (q.steer ? 'Direction : choisis le dé qui fixe combien de fois ton camion pourra se décaler cette manche, puis touche le tracteur.' : 'Choisis un dé, puis la section qui le reçoit : il fait rouler le camion et active un de ses ordres.') : pl.kind === 'meute' ? (q.wheel ? (q.second ? 'Deuxième dé, en roue libre' : 'Roue libre') + ' : choisis un dé à dépenser et une moto qui avance d’une case.' : q.second ? 'Deuxième dé : choisis-le, puis la moto qui le reçoit.' : 'Premier dé : choisis-le, puis la moto qui le reçoit.') : q.wheel ? 'Roue libre : choisis un dé à dépenser et un véhicule qui avance d’une case.' : q.forced ? 'Démarrage forcé : ' + nameOf(byId(q.pieces[0])) + ' doit jouer en premier. Choisis son dé.' : 'Choisis un dé et le véhicule qui le reçoit.'; }
  if (kind === 'order') {
    const o = sel.order && q.orders[sel.order];
    ask = !o ? (pl.order || (pl.marks || []).length && !pl.dice.some(d => !d.used) ? 'Veux-tu donner un autre ordre ?' : pl.kind === 'meute' ? 'Ton deuxième dé : une autre moto, ou un ordre ?' : 'Veux-tu donner un ordre avant de rouler ?') : !paid() ? ORDER[sel.order] + ' : choisis le dé à dépenser' + (o.gem ? ', ou un jeton Ordre' + (['turbo', 'emballement'].includes(sel.order) && ranges[sel.order].length ? ', qui vaut ' + ranges[sel.order][0] : '') : '') + '.' : sel.order === 'frappe' ? 'Touche la case où poser ton drone. En jaune, il aura un adversaire en ligne de mire.' : 'Touche ce que tu veux retirer.';
    if (o && !paid()) dice = o.dice;
    orderHtml = `<div class="ord-head live"><b>Ordres du convoi</b><span class="ord-badge live">À toi de choisir</span></div>` + orderBoard(q, pl, ranges);
    act = (o ? (o.gem && !paid() ? '<button class="go" data-act="gem">★ Jeton Ordre</button>' : '') + `<button data-act="order:${sel.order}">Autre ordre</button>` : '<button class="go" data-act="none">' + (pl.order || (pl.marks || []).length ? 'Rouler' : pl.kind === 'meute' ? 'Jouer une autre moto' : 'Rouler sans ordre') + '</button>');
  }
  if (kind === 'move') {
    const mv = v.mv;
    ask = mv.wheel ? 'Avance d’une case.' : 'Touche la case où aller : ' + mv.pts + (mv.pts > 1 ? ' points' : ' point') + (mv.steer == null ? '.' : ', ' + (mv.steer ? 'encore ' + mv.steer + (mv.steer > 1 ? ' écarts' : ' écart') : 'plus d’écart') + ' à gauche ou à droite.');
    key = ways(q);
    if (q.stop) act = `<button class="go" data-act="stop">${esc(q.stop)}</button>`;
  }
  if (kind === 'bonus') { key = ways(q); ask = 'Bonus de route : avance encore de ' + q.n + (q.n > 1 ? ' cases' : ' case') + ', ou arrête-toi là.'; act = '<button class="go" data-act="yes">Prendre le bonus</button><button data-act="no">S’arrêter là</button>'; }
  if (kind === 'shoot') { ask = q.pack ? (pl.kind === 'camion' ? 'Ton camion peut tirer, devant ou derrière.' : 'Ta moto ' + byId(q.piece).num + ' peut tirer.') : q.piece == null ? 'Ton drone peut tirer.' : 'Tu peux tirer.'; act = q.targets.map((id, i) => { const p = byId(id); return `<button class="${p.owner === me ? '' : 'go'}" data-act="target:${id}">Tirer sur ${esc(nameOf(p))} (${q.odds[i]} sur 6)</button>`; }).join('') + '<button data-act="none">Ne pas tirer</button>'; }
  if (kind === 'reroll') { const p = byId(q.pushed); ask = cap(nameOf(p)) + ' va être poussé' + ('EBUC'.includes(p.size) ? 'e' : '') + ' vers l’' + DIRS[q.dir] + '. ' + (q.why ? q.why + ' peut' : 'Tu as le plus gros véhicule : tu peux') + ' exiger une relance.'; act = '<button class="go" data-act="yes">Relancer</button><button data-act="no">Garder ce résultat</button>'; }
  if (!q) {
    if (v.over) { ask = v.over.text; act = '<button class="go" data-act="again">Nouvelle partie</button>'; }
    else if (veil || done) {
      const left = any.left || [any.player];
      ask = done ? 'C’est choisi ! On attend ' + names(left) + '.' : left.length > 1 ? names(left) + ' choisissent en même temps, en secret. Qui tient cet appareil ?' : names(left) + ' fait un choix secret. Les autres ne regardent pas !';
      if (done && msg.undo && msg.last === me) act = '<button data-act="undo">Changer mon choix</button>';
      if (veil) act += left.map(i => `<button class="${done ? '' : 'go'}" data-act="me:${i}">Je suis ${esc(v.players[i].name)}</button>`).join('');
    }
    else if (any && !msg.bots[any.player]) { ask = waiting(any); act = `<button data-act="see:${any.player}">Passer à la vue ${esc(of(v.players[any.player].name))}</button>`; }
    else ask = 'Au tour ' + of(pl.name);
  }
  if (q && msg.undo && (!q.left || msg.last === me)) act += '<button data-act="undo">Annuler</button>';
  const has = t => key.some(c => c.tone === t), legend = [has('go') && ['go', 'Sûr'], has('plus') && ['plus', 'Avec le dé de route'], has('risk') && ['risk', 'Risqué : danger, choc ou inconnu'], key.some(c => !c.end) && ['way', 'Pâle : il faudra continuer']].filter(Boolean).map(([t, s]) => `<span data-help="jeu:${t}"><i class="k-${t}"></i>${s}</span>`).join('');
  const cards = roster(pl).map(([s, name, p]) => {
    const can = kind === 'assign' && p && q.pieces.includes(p.id);
    const fix = kind === 'order' && sel.order === 'reparation' && paid() && p;
    const tag = can ? 'button' : 'div';
    return `<${tag} data-help="${p ? 'vu:' + p.id : 'piece:' + s}" class="card c${me} ${p ? '' : 'gone'} ${p && sel.piece === p.id ? 'on' : ''} ${p && justAssigned === p.id ? 'just-assigned' : ''} ${spent(p) ? 'spent-car' : ''}" ${can ? `data-act="piece:${p.id}"` : ''}><span class="pic">${picture(s, me)}${given(p)}</span><b>${name}</b>
    <span>${!p ? 'BUC'.includes(s) ? 'Perdue' : 'Éliminé' : down(p) ? 'Hors service' : (p.waiting ? cap(late(p)) : 'En ' + spot(p.r, p.x))}</span>${spent(p) ? '<span class="over" data-help="etat:joue">A joué</span>' : ''}
    ${p ? upgrades(p).map(c => `<span data-help="carte:${c.id}" class="upg u-${upgradeKind(c.id)} ${c.used ? 'tilt' : ''}">${upgradeIcon(c.id)}${CARDS[c.id][0]}</span>`).join('') : ''}
    ${p ? ['fire', 'acid'].filter(k => p[k]).map(k => fix ? `<button class="dmg" data-act="fix:${p.id},${k}" data-help="etat:${ILL[k]}">${{ fire: 'Éteindre le feu', acid: 'Nettoyer la corrosion' }[k]}</button>` : `<span class="dmg ill-${k}" data-help="etat:${ILL[k]}">${{ fire: 'En feu', acid: 'Corrodé' }[k]}</span>`).join('') : ''}
    ${p && semi(p) ? Object.entries(RIG[p.size]).map(([k, title]) => { const ko = p.dmg.some(t => t.order === k); return `<span class="rigo ${ko ? 'ko' : ''}" data-help="camion:${k}">${k === 'soin' ? '3 · ' : ''}${title}${ko ? ' ✕' : ''}</span>`; }).join('') : p ? p.dmg.map((t, j) => fix ? `<button class="dmg" data-act="fix:${p.id},${j}" data-help="${harm(t)}">Retirer ${hurt(t)}</button>` : `<span class="dmg" data-help="${harm(t)}">${hurt(t)}</span>`).join('') : ''}</${tag}>`;
  }).join('');
  justAssigned = null;
  const old = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.act : null;
  const endPod = !q && v.over ? podiumHtml(v) : '';
  const hot = v.mv && byId(v.mv.id), fired = hot && hot.owner === me && hot.blaze ? `<div class="fired">${flat(['brasier', hot.blaze[0]])}<span>${hot.blaze[1] ? hot.blaze[1] + (hot.blaze[1] > 1 ? ' points de plus, déjà comptés.' : ' point de plus, déjà compté.') : { eteint: 'Le feu est éteint.' }[hot.blaze[0]] || 'Sans effet en roue libre.'}</span></div>` : '';
  const showRef = v.round >= 1 && !v.over && pl.alive && Object.keys(ranges).length > 0;
  const stripHtml = showRef && kind !== 'order' ? orderStrip(pl, ranges, kind) : '';
  const deckOrdersHtml = kind === 'order' ? `<div class="deck-orders is-active">${orderHtml}</div>` : showRef ? `<div class="deck-orders">${orderRefBoard(pl, ranges, kind)}</div>` : '';
  $('panel').innerHTML = `<div class="panel-top"><div class="ask">${esc(ask)}</div>${fired}${legend ? `<div class="legend">${legend}</div>` : ''}${act ? `<div class="line">${act}</div>` : ''}${endPod}
  <div class="line dice-line" aria-label="Dés">${pl.dice.map((d, i) => d.used ? `<span class="spent" data-help="${ORDER[d.used] ? 'ordre:' + d.used : 'de:mouvement'}"><span class="face" role="img" aria-label="Dé ${d.v}">${pips(d.v)}</span>${ORDER[d.used] || KIND[d.used] || d.used}</span>` : `<button class="face ${sel.die === i ? 'on' : ''}" data-act="die:${i}" data-help="de:mouvement" aria-label="Dé ${d.v}" ${dice.includes(i) ? '' : 'disabled'}>${pips(d.v)}</button>`).join('')}${coins(pl)}</div>${stripHtml}</div>
  ${deckOrdersHtml}<div class="deck-cars"><div class="cards ${({ meute: 'five', camion: 'rig' })[pl.kind] || ''}">${cards}</div>${kit(pl)}</div>`;
  if (old) { const b = $('panel').querySelector(`[data-act="${CSS.escape(old)}"]`); if (b) b.focus({ preventScroll: true }); }
}
$('panel').onclick = e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) pick(b.dataset.act); };

function pick(what) {
  const [k, arg] = what.split(':');
  if (k === 'save-pf') return shown && savePhotoFinish(shown);
  if (k === 'again') { location.hash = ''; store.set('save', null); return home(); }
  if (k === 'see') { if (viewMode !== 'auto') { viewMode = arg; store.set('view', arg); centered = null; } return paint(act()); }
  if (k === 'me') { unveiled = +arg; if (link.code) doer(unveiled); return paint(act()); }
  const q = act();
  if (k === 'undo' && q && q.left && !q.left.includes(seat())) { if (msg.undo && msg.last === seat()) link.undo(msg.n); return; }
  if (!q || msg.bots[q.player] || q.player !== seat()) return;
  if (Sound) { Sound.click(); Sound.vibe('tap'); }
  const n = msg.n, send = a => { doer(q.player); link.answer(n, a); };
  if (k === 'undo') { trip = null; back2 = ran && ran.to === n ? ran.from : n - 1; ran = null; return link.undo(n); }
  if (k === 'way') { const w = ways(q)[+arg]; if (!w) return; trip = { player: q.player, piece: q.piece, n, path: [...w.path], at: null }; ran = { from: n, to: n }; doer(q.player); drive(); return; }
  if (k === 'roll') return q.type === 'roll' && send({ roll: true });
  if (k === 'reveal') return q.type === 'reveal' && send({ reveal: true });
  if (k === 'pick') return q.type === 'pick' && send({ pick: +arg, ...(q.left ? { by: q.player } : {}) });
  if (k === 'die') sel.die = +arg;
  if (q.type === 'assign') {
    if (k === 'piece') sel.piece = +arg;
    if (sel.die != null && sel.piece != null) { justAssigned = sel.piece; return send({ die: sel.die, piece: sel.piece }); }
  } else if (q.type === 'order') {
    if (k === 'none') return send({ order: null });
    if (k === 'order') { const o = q.orders[arg], ways = o.dice.length + (o.gem ? 1 : 0); sel = sel.order === arg ? {} : { order: arg, die: ways === 1 && o.dice.length ? o.dice[0] : null, gem: ways === 1 && !o.dice.length }; }
    if (k === 'gem') sel.gem = true;
    const pay = sel.gem ? { gem: true } : { die: sel.die };
    if (paid() && sel.order && sel.order !== 'frappe' && sel.order !== 'reparation') return send({ order: sel.order, ...pay });
    if (k === 'drone') { const [r, x] = arg.split(',').map(Number); return send({ order: 'frappe', ...pay, r, x }); }
    if (k === 'fix') { const [piece, t] = arg.split(','); return send({ order: 'reparation', ...pay, piece: +piece, token: t === 'fire' || t === 'acid' ? t : +t }); }
  } else if (q.type === 'move') { if (k === 'stop') return send({ stop: true }); if (k === 'opt') return send({ option: +arg }); }
  else if (q.type === 'shoot') { if (k === 'none') return send({ target: null }); if (k === 'target' || k === 'piece') return send({ target: +arg }); }
  else if (k === 'yes' || k === 'no') return send({ yes: k === 'yes' });
  paint(q);
}

/* ---------- barre du haut ---------- */
$('quit').onclick = () => { if (location.hash) location.hash = ''; else home(); };
/* Plein écran : absent sur iPhone, où le navigateur ne le permet pas aux pages, et dans l'appli installée, qui s'ouvre déjà ainsi. */
const wide = () => document.fullscreenElement || document.webkitFullscreenElement, root = document.documentElement;
$('full').hidden = matchMedia('(display-mode: fullscreen)').matches || !(root.requestFullscreen || root.webkitRequestFullscreen);
$('full').onclick = async () => {
  try { if (wide()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document); else await (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' }); } catch { $('full').hidden = true; }
};
for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, () => { const on = !!wide(), name = on ? 'Quitter le plein écran' : 'Plein écran'; $('full').classList.toggle('on', on); $('full').title = name; $('full').setAttribute('aria-label', name); $('full').blur(); });
$('help-btn').onclick = () => $('help-box').showModal();
$('invite').onclick = () => {
  const code = location.hash.slice(1).toUpperCase(), base = /^(localhost|127\.)/.test(location.hostname) && urls && urls[0] ? urls[0] + '/' : location.origin + location.pathname, url = base + '#' + code;
  $('big-code').textContent = code; $('join-url').textContent = url;
  const qr = qrcode(0, 'M'); qr.addData(url); qr.make(); $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
  if (!$('invite-box').open) $('invite-box').showModal();
};
addEventListener('resize', () => { centered = null; if (shown) paint(act(), busy ? note : null); });

/* ---------- nouvelle version en ligne ---------- */
const BUILD = (document.querySelector('script[src^="app.js"]').src.split('?v=')[1] || '');
let latest = BUILD, renewing = false;
/** Recharge la page dès que la version annoncée est vraiment servie, entre deux animations et sans couper une saisie. La partie reprend où elle en était. */
async function renew() {
  if (renewing) return;
  renewing = true;
  const nap = t => new Promise(r => setTimeout(r, t));
  for (let wait = 3000; latest !== BUILD; wait = Math.min(wait * 1.5, 120000)) {
    try {
      const page = await (await fetch(location.pathname, { cache: 'reload' })).text();
      if (page.includes('app.js?v=' + latest + '"')) {
        for (let i = 0; i < 40 && (busy || trip); i++) await nap(150);
        while (/INPUT|SELECT/.test(document.activeElement.tagName)) await nap(500);
        return location.reload();
      }
    } catch { /* hors ligne : on réessaie */ }
    await nap(wait);
  }
  renewing = false;
}

/* ---------- démarrage ---------- */
(async () => {
  try { const i = await (await fetch('/api/info')).json(); if (i.app !== 'convois') throw 0; urls = i.urls; }
  catch { /* pas de serveur local : partie entre appareils, ou sur celui-ci */ }
  if (!urls && direct) announced(window.CONVOIS_DB, v => { if (v && v.page) { latest = String(v.page); renew(); } });
  const boot = d => { if (d && d.save) { try { return local(d.save); } catch { /* sauvegarde d'une autre version */ } } if (!urls && !direct && store.get('page') && store.get('save')) try { return local(store.get('save')); } catch { store.set('save', null); } route(); };
  const hot = window.claude && window.claude.hot;
  if (hot) { if (hot.snapshot) hot.snapshot(() => (link && link.room ? { save: link.room.save() } : {})); hot.ready ? hot.ready(boot) : boot(hot.data); } else boot();
})();
}
