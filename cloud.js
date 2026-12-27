/* Plusieurs appareils, reliés par une base Firebase (Realtime Database), sans autre serveur.
   Une partie y est un point de départ (`debut`) et une liste de coups numérotés (`coups`) à laquelle on ne fait qu'ajouter :
   le premier qui écrit le coup n l'emporte, les autres le reçoivent et se remettent d'accord. Une annulation est un coup de plus.
   Chaque appareil garde aussi toute la partie chez lui : sans Internet on continue, et les coups partent au retour du réseau.
   Les règles d'accès de la base sont dans firebase-regles.json. */
(function (root) {
'use strict';
const { Room } = root.ConvoisRoom, { FORMAT: VERSION, UNDO, upgrade } = root.ConvoisMigration;   // format des parties : voir migration.js
const OLDEST = 2;           // plus ancienne copie encore lisible sur un appareil
const SILENCE = 45000, FEW = 12, PATIENCE = 8000;
/** Une demande à la base, abandonnée au bout de PATIENCE : sur un téléphone, une réponse peut ne jamais arriver, et tout le reste l'attendrait. */
function request(url, o = {}) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), PATIENCE);
  return fetch(url, { ...o, signal: stop.signal }).then(async r => { const text = r.status === 204 ? '' : await r.text(); return { ok: r.ok, data: () => JSON.parse(text) }; }).finally(() => clearTimeout(timer));
}

class Cloud {
  /** start : { saved: { cfg, bots }, log } si cet appareil connaît déjà la partie. */
  constructor(base, code, hooks, start) {
    [this.base, this.query] = (base + '?').split('?'); this.base = this.base.replace(/\/$/, '');
    this.code = code; this.hooks = hooks; this.log = []; this.sure = 0; this.posted = false; this.online = false;
    if (start) {   // une copie d'un ancien format est convertie comme l'a été la base
      const g = upgrade({ v: start.v || VERSION, ...start.saved, log: start.log || [] });
      this.build({ cfg: g.cfg, bots: g.bots }, g.log);
    }
    this.timer = setInterval(() => this.tick(), 2000);
    this.onShow = () => { if (!document.hidden && Date.now() - this.heard > 5000) this.listen(); };
    document.addEventListener('visibilitychange', this.onShow); addEventListener('online', this.onShow);
    this.listen(); this.fetch();   // la demande simple arrive souvent avant le flux
  }
  url(path = '', more = '') { return this.base + '/parties/' + this.code + path + '.json?' + [this.query, more].filter(Boolean).join('&'); }
  status(online) { this.online = online; this.hooks.status({ online, ready: online && this.posted }); }

  /* ---------- la partie sur cet appareil ---------- */
  /** Reconstruit la partie à partir de la liste complète des coups. */
  build(saved, log) {
    const answers = [];
    for (const e of log) if (e === UNDO) answers.pop(); else answers.push(JSON.parse(e));
    const room = new Room({ ...saved, answers });   // lève une erreur si la partie est illisible
    if (this.room) this.room.close();
    this.room = room; this.log = [...log];
    room.onMove = m => {
      this.log.push(this.taking || (m.undo ? UNDO : JSON.stringify(m.a)));
      this.keep(); if (!this.taking) this.push();
    };
    room.listeners.add(m => this.hooks.receive(m));
    this.hooks.receive(room.hello()); this.keep();
  }
  keep() { this.hooks.keep({ v: VERSION, code: this.code, saved: { cfg: this.room.cfg, bots: this.room.bots }, log: this.log, over: !!this.room.game.over }); }
  answer(n, a) { return this.room.answer(n, a); }
  undo(n) { return this.room.undo(n); }
  /** Rejoue ici un coup venu d'un autre appareil. */
  take(e) {
    const n = this.room.game.answers.length;
    this.taking = e;
    try { return e === UNDO ? this.room.undo(n) : this.room.answer(n, JSON.parse(e), true); } catch { return 'illisible'; } finally { this.taking = null; }
  }

  /* ---------- écoute de la base ---------- */
  listen() {
    if (this.closed) return;
    if (this.source) this.source.close();
    const es = this.source = new EventSource(this.url()); this.heard = Date.now(); this.told = false;
    const on = (type, fn) => es.addEventListener(type, e => { if (es !== this.source) return; this.heard = Date.now(); this.told = true; fn(e.data); });
    on('put', d => this.hear(JSON.parse(d)));
    on('patch', d => { const { path, data } = JSON.parse(d); for (const k of Object.keys(data).sort((a, b) => a - b)) this.hear({ path: (path === '/' ? '' : path) + '/' + k, data: data[k] }); });
    on('keep-alive', () => {});
    on('cancel', () => this.status(false));
    es.onerror = () => { if (es === this.source) { this.status(false); if (!this.room) this.hooks.missing('offline'); } };
  }
  tick() {
    const quiet = Date.now() - this.heard;
    if (this.source.readyState === 2 || quiet > SILENCE) this.listen();
    else if (!this.told && quiet > 5000) this.fetch();   // réseau qui retient le flux : on demande à la place
    else if (!document.hidden && Date.now() - (this.asked || 0) > 20000) this.fetch();   // vérification régulière
    if (this.online) this.push();
  }
  async fetch() {
    if (this.asking) { this.askAgain = true; return; }   // la réponse en route peut déjà être dépassée
    this.asking = true; this.asked = Date.now();
    try { const r = await request(this.url()); if (r.ok) this.settle(r.data()); } catch { this.status(false); }
    this.asking = false;
    if (this.askAgain && !this.closed) { this.askAgain = false; this.fetch(); }
  }
  hear({ path, data }) {
    const [, part, n] = path.split('/');
    if (!part) return this.settle(data);
    if (part !== 'coups' || n === undefined || !this.room || typeof data !== 'string') return this.fetch();
    if (+n < this.log.length && this.log[n] === data) this.sure = Math.max(this.sure, +n + 1);
    else if (+n === this.log.length && !this.take(data)) this.sure = this.log.length;
    else this.fetch();
  }
  /** Choix faits ici en même temps que d'autres, et arrivés après les leurs : ils valent toujours, on les rejoue à la suite. */
  mine(theirs) {
    const from = this.log.findIndex((e, i) => e !== theirs[i]), who = e => (e === UNDO ? undefined : JSON.parse(e).by), others = theirs.slice(from).map(who);
    const own = this.log.slice(from);
    return own.every(e => who(e) !== undefined && !others.includes(who(e))) ? own.map(e => JSON.parse(e)) : [];
  }
  /** Compare la partie de la base avec celle d'ici, et les met d'accord. La base a raison en cas de désaccord. */
  settle(data) {
    if (this.closed) return;
    if (!data || !data.debut) {
      this.posted = false; this.sure = 0; this.status(true);
      return this.room ? this.push() : this.hooks.missing('missing');
    }
    let start; try { start = JSON.parse(data.debut); } catch { start = {}; }
    if (start.v < VERSION) { this.status(false); return this.hooks.hint('Mise à jour de la partie en cours…'); }   // la mise en ligne la convertit, on relira
    if (start.v !== VERSION) { this.status(true); return this.hooks.missing('old'); }
    const theirs = []; for (let i = 0; data.coups && typeof data.coups[i] === 'string'; i++) theirs.push(data.coups[i]);
    const same = this.room && this.room.cfg.seed === start.cfg.seed, k = Math.min(theirs.length, this.log.length);
    const agree = same && theirs.slice(0, k).every((e, i) => e === this.log[i]);
    try {
      if (!agree || theirs.length - this.log.length > FEW) {
        const lost = same && !agree ? this.mine(theirs) : [], had = this.log.length;
        this.build({ cfg: start.cfg, bots: start.bots }, theirs);
        this.posted = true; this.sure = theirs.length;
        const kept = lost.filter(a => !this.room.answer(this.room.game.answers.length, a)).length;
        if (same && !agree && had && !kept) this.hooks.hint('Un autre appareil a joué avant toi.');
      } else for (const e of theirs.slice(this.log.length)) if (this.take(e)) { this.build({ cfg: start.cfg, bots: start.bots }, theirs); break; }
    } catch { return this.hooks.missing('old'); }
    this.posted = true; this.sure = theirs.length; this.status(true); this.push();
  }

  /* ---------- envoi ---------- */
  write(method, path, body) { return request(this.url(path, 'print=silent'), { method, body: JSON.stringify(body) }); }
  /** Envoie ce que la base n'a pas encore, dans l'ordre et une seule requête à la fois. */
  async push() {
    if (this.sending || this.closed || !this.room) return;
    this.sending = true;
    try {
      while (!this.closed && (!this.posted || this.sure < this.log.length)) {
        let r;
        if (!this.posted) {
          r = await this.write('PUT', '/debut', JSON.stringify({ v: VERSION, cfg: this.room.cfg, bots: this.room.bots }));
          if (r.ok) { this.posted = true; this.status(true); }
        } else {
          const from = this.sure, to = Math.min(this.log.length, from + 100), lot = {};
          for (let i = from; i < to; i++) lot[i] = this.log[i];
          r = await this.write('PATCH', '/coups', lot);
          if (r.ok) this.sure = Math.max(this.sure, to);
        }
        if (!r.ok) { this.fetch(); break; }   // quelqu'un a écrit avant : on relit la partie
      }
    } catch { this.status(false); setTimeout(() => { if (!this.closed) this.fetch(); }, 1500); }   // on relit la partie, puis settle renvoie ce qui manque
    this.sending = false;
  }
  close() {
    this.closed = true; clearInterval(this.timer); this.source.close(); if (this.room) this.room.close();
    document.removeEventListener('visibilitychange', this.onShow); removeEventListener('online', this.onShow);
  }
}
/** Suit le numéro de la version en ligne, écrit dans la base à chaque publication. */
function follow(base, fn) {
  const [at, query] = (base + '?').split('?');
  let es;
  const start = () => {
    es = new EventSource(at.replace(/\/$/, '') + '/version.json?' + query);
    es.addEventListener('put', e => { const { path, data } = JSON.parse(e.data); if (path === '/') fn(data); });
    es.onerror = e => { const it = e.target; if (it.readyState === 2) setTimeout(() => { if (it === es) start(); }, 20000); };   // refusé ou coupé pour de bon
  };
  start();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { es.close(); start(); } });   // un téléphone en veille a pu rater l'annonce
}
root.ConvoisCloud = { follow, Cloud, VERSION, OLDEST };
})(window);
