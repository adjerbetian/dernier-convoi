/* Plusieurs appareils sans serveur de jeu.
   Chaque appareil garde toute la partie (configuration + liste des coups). Un seul est le maître : il valide les coups
   et les envoie aux autres, qui les rejouent chez eux. S'il disparaît, le premier de la liste prend le relais.

   Le service public de PeerJS ne sert qu'à se trouver ; ensuite les appareils se parlent directement (WebRTC).
   Un nom n'y appartient qu'à un appareil à la fois, ce qui départage deux candidats :
     <code>-<mandat>  le maître du mandat n, le suivant prend n + 1
     <code>           l'entrée du QR code, tenue par le maître du moment */
(function (root) {
'use strict';
const { Room } = root.ConvoisRoom;
const VERSION = 2;          // à augmenter quand les règles ou les messages changent
const PREFIX = 'dernier-convoi-', BEAT = 2000, LOST = 7000, STEP = 3000, DIAL = [3500, 8000, 12000];   // une liaison entre deux réseaux peut prendre plusieurs secondes
const sleep = ms => new Promise(r => setTimeout(r, ms));

class Mesh {
  /** start : { saved, term, rev } si cet appareil connaît déjà la partie. solo : aucun autre appareil ne l'a (vrai, faux ou promesse). */
  constructor(code, hooks, start, solo) {
    this.code = code; this.hooks = hooks; this.id = Math.random().toString(36).slice(2, 12);
    this.term = 0; this.rev = 0; this.role = 'search'; this.run = 0; this.roster = []; this.conns = new Map(); this.tv = false; this.beatAt = Date.now();
    this.met = !!start && start.met !== false && !!start.term;   // un autre appareil a-t-il déjà eu cette partie ?
    if (start) { this.term = start.term || 0; this.adopt(start.saved, start.rev || 0); }
    this.timer = setInterval(() => this.beat(), BEAT);
    this.onHide = () => (document.hidden ? this.hide() : this.show());
    this.onLeave = () => this.leave();
    document.addEventListener('visibilitychange', this.onHide); addEventListener('pagehide', this.onLeave); addEventListener('pageshow', this.onHide);
    // Seul à connaître la partie : on joue tout de suite, même sans Internet, et les autres pourront venir ensuite.
    Promise.resolve(solo).then(yes => { if (this.closed) return; if (yes && this.room) this.lead(this.term + 1, null); else this.search(4000); });
  }
  name(term) { return PREFIX + this.code + (term ? '-' + term : ''); }
  options() { return { debug: 0, ...(root.CONVOIS_PEER || {}) }; }
  status() { this.hooks.status({ role: this.role, count: this.role === 'search' ? 1 : this.roster.length, ready: this.role === 'follower' || (this.role === 'master' && !!this.door) }); }

  /* ---------- la partie ---------- */
  adopt(saved, rev) {
    const room = new Room({ ...saved, follower: true });   // lève une erreur si la partie est illisible
    if (this.room) this.room.close();
    this.room = room; this.rev = rev;
    room.onMove = m => { this.rev++; if (this.role === 'master') this.cast({ t: 'move', rev: this.rev, ...m }); this.keep(); };
    room.listeners.add(m => this.hooks.receive(m));
    this.hooks.receive(room.hello()); this.keep();
  }
  keep() { this.hooks.keep({ v: VERSION, code: this.code, term: this.term, rev: this.rev, met: this.met, over: !!this.room.game.over, saved: this.room.save() }); }
  answer(n, a) { return this.act({ t: 'do', n, a }); }
  undo(n) { return this.act({ t: 'do', n, undo: true }); }
  act(m) {
    if (this.role === 'master') return m.undo ? this.room.undo(m.n) : this.room.answer(m.n, m.a);
    if (this.role !== 'follower' || !this.up.open) return 'Un instant, les appareils se retrouvent…';
    this.send(this.up, m); return '';
  }
  send(c, m) { try { if (c.open) c.send(JSON.stringify(m)); } catch { /* liaison coupée, le battement s'en rend compte */ } }
  cast(m) { for (const c of this.conns.keys()) this.send(c, m); }
  read(data) { try { const m = JSON.parse(data); return m && typeof m === 'object' ? m : {}; } catch { return {}; } }

  /* ---------- liaisons ---------- */
  /** Occupe un nom : { peer }, { taken } s'il est pris, {} si le service ne répond pas. */
  claim(name) {
    return new Promise(ok => {
      const peer = name ? new root.Peer(name, this.options()) : new root.Peer(this.options());
      const end = r => { clearTimeout(t); ok(r); if (!r.peer) peer.destroy(); };
      const t = setTimeout(() => end({}), 7000);
      peer.on('open', () => end({ peer }));
      peer.on('error', e => { if (e.type === 'unavailable-id') end({ taken: true }); else if (!peer.open && e.type !== 'peer-unavailable') end({}); });
    });
  }
  async self() {
    if (this.me && !this.me.destroyed && this.me.disconnected) try { this.me.reconnect(); await sleep(600); } catch { /* recréé ci-dessous */ }
    if (this.me && !this.me.destroyed && !this.me.disconnected) return this.me;
    if (this.me) this.me.destroy();
    this.me = (await this.claim()).peer || null;
    if (this.closed && this.me) this.me.destroy();
    return this.me;
  }
  /** Cherche un maître sous ces noms et garde celui du mandat le plus récent. */
  async probe(names, wait = DIAL[0]) {
    const me = await this.self();
    this.why = me ? 'missing' : 'offline';
    if (!me || this.closed) return null;
    const found = [], gone = new Set();
    await new Promise(done => {
      let left = names.length, soon;
      const all = setTimeout(done, wait), finish = () => { clearTimeout(all); clearTimeout(soon); done(); };
      const missing = e => { const n = e.type === 'peer-unavailable' && names.find(n => String(e.message).endsWith(' ' + n)); if (n && !gone.has(n)) { gone.add(n); if (!--left) finish(); } };
      me.on('error', missing); setTimeout(() => me.off('error', missing), wait);
      for (const n of names) {
        const c = me.connect(n, { reliable: true });
        if (!c) { left--; continue; }
        c.on('open', () => this.send(c, { t: 'hello', v: VERSION, id: this.id, rev: this.rev, seed: this.room && this.room.cfg.seed, tv: this.tv, away: document.hidden }));
        c.once('data', d => { const m = this.read(d); if (m.t === 'old') this.old = true; if (m.t !== 'welcome') { c.close(); if (this.old || !--left) finish(); return; } found.push({ c, m }); if (!--left) finish(); else soon = soon || setTimeout(finish, 500); });
        found.dialed = (found.dialed || []).concat(c);
      }
      if (!left) finish();
    });
    // Le nom existe mais personne n'a répondu : les deux réseaux ne se laissent pas joindre.
    if (!found[0] && !gone.has(names[0])) this.why = 'blocked';
    if (this.old) this.why = 'old';
    found.sort((a, b) => b.m.term - a.m.term);
    for (const c of found.dialed || []) if (!found[0] || c !== found[0].c) c.close();
    return found[0] || null;
  }

  /* ---------- trouver ou devenir le maître ---------- */
  async search(delay) {
    const run = ++this.run, t0 = Date.now(), here = () => run === this.run && !this.closed;
    this.quit(); this.role = 'search'; this.status();
    let ahead = 1, fails = 0, tries = this.room ? 0 : 2;
    while (here()) {
      if (this.room && Date.now() - t0 >= delay && !(document.hidden && this.others())) {
        const term = this.term + ahead, r = await this.claim(this.name(term));
        if (!here()) { if (r.peer) r.peer.destroy(); return; }
        if (r.peer) return this.lead(term, r.peer);
        if (!r.taken && Date.now() - t0 > delay + 6000) return this.lead(term, null);   // sans Internet : on continue seul
        if (r.taken && ++fails % 3 === 0) ahead++;   // un maître éteint peut garder son nom un moment
      }
      const names = [this.name(0)]; for (let i = this.term ? 0 : 1; i <= ahead + 2; i++) names.push(this.name(this.term + i));
      const got = await this.probe(names, DIAL[Math.min(tries++, 2)]);
      if (!here()) { if (got) got.c.close(); return; }
      if (got && this.follow(got.c, got.m)) return;
      if (!this.room) this.hooks.missing(this.why);
      else if (this.old) this.hooks.missing('old');
      await sleep(500);
    }
  }
  others() { return this.roster.some(p => p.id !== this.id && !p.away); }
  quit() {
    for (const c of this.conns.keys()) c.close(); this.conns.clear();
    if (this.up) { const c = this.up; this.up = null; c.close(); }
    for (const k of ['seat', 'door']) if (this[k]) { this[k].destroy(); this[k] = null; }
    if (this.room) { this.room.follower = true; clearTimeout(this.room.timer); }
  }
  follow(c, m) {
    try { if (!this.room || m.rev >= this.rev || m.saved.cfg.seed !== this.room.cfg.seed) { this.term = m.term; this.adopt(m.saved, m.rev); } } catch { c.close(); return false; }
    this.term = m.term; this.role = 'follower'; this.met = true; this.up = c; this.seen = Date.now(); this.roster = m.roster; this.keep();
    c.on('data', d => { if (c === this.up) this.hear(this.read(d)); });
    c.on('close', () => { if (c === this.up) this.lost(800); });
    this.send(c, { t: 'state', tv: this.tv, away: document.hidden });
    this.status(); return true;
  }
  hear(m) {   // un appareil écoute le maître
    this.seen = Date.now();
    if (m.t === 'move') {
      const why = m.rev !== this.rev + 1 ? 'décalé' : m.undo ? this.room.undo(m.n) : this.room.answer(m.n, m.a, true);
      if (why) this.send(this.up, { t: 'again' });
    } else if (m.t === 'sync') { try { this.adopt(m.saved, m.rev); } catch { this.lost(0); } }
    else if (m.t === 'roster') { this.roster = m.roster; this.status(); }
    else if (m.t === 'want') this.send(this.up, { t: 'have', rev: this.rev, saved: this.room.save() });
    else if (m.t === 'no') this.hooks.hint(m.why);
    else if (m.t === 'bye') this.lost(0);
  }
  /** Le maître a disparu : chacun attend son rang avant de se proposer. */
  lost(base) {
    if (this.role !== 'follower') return;
    const list = this.roster.filter(p => !p.master && !p.away), i = list.findIndex(p => p.id === this.id);
    this.roster = this.roster.filter(p => !p.master);
    this.search(base + (i < 0 ? list.length + 1 : i) * STEP);
  }
  lead(term, seat) {
    this.term = term; this.role = 'master'; this.probed = seat ? Date.now() : 0; this.away = false;
    if (seat) this.sit(seat);
    this.room.follower = false; this.list(); this.keep(); this.hooks.receive(this.room.hello()); this.room.schedule(0);
    this.open();
  }
  sit(seat) { this.seat = seat; seat.on('connection', c => this.welcome(c)); seat.on('error', () => {}); }
  async open() {   // l'entrée du QR code peut rester un moment au nom de l'ancien maître
    const run = this.run;
    while (run === this.run && this.role === 'master' && !this.closed) {
      if (!this.door) { const r = await this.claim(this.name(0)); if (r.peer) { if (run !== this.run || this.role !== 'master' || this.closed) return r.peer.destroy(); this.door = r.peer; this.status(); r.peer.on('connection', c => this.welcome(c)); r.peer.on('error', () => {}); return; } }
      await sleep(3000);
    }
  }
  welcome(c) {   // le maître écoute un appareil
    const info = { seen: Date.now() }, sync = () => ({ rev: this.rev, saved: this.room.save() });
    c.on('data', d => {
      const m = this.read(d); info.seen = Date.now();
      if (m.t === 'hello') {
        if (m.v !== VERSION) return this.send(c, { t: 'old' });
        if (this.role !== 'master') return c.close();
        if (this.conns.size >= 12) return c.close();
        Object.assign(info, { id: String(m.id).slice(0, 20), tv: !!m.tv, away: !!m.away });
        this.conns.set(c, info); if (!this.met) { this.met = true; this.keep(); } this.send(c, { t: 'welcome', term: this.term, roster: this.names(), ...sync() }); this.list();
        if (m.rev > this.rev && m.seed === this.room.cfg.seed) this.send(c, { t: 'want' });   // il a vu des coups que je n'ai pas
      } else if (!this.conns.has(c)) return;
      else if (m.t === 'do') { const why = m.undo ? this.room.undo(m.n) : this.room.answer(m.n, m.a); if (why) this.send(c, { t: 'no', why }); }
      else if (m.t === 'state') { info.tv = !!m.tv; info.away = !!m.away; this.list(); }
      else if (m.t === 'again') this.send(c, { t: 'sync', ...sync() });
      else if (m.t === 'have' && m.rev > this.rev && m.saved && m.saved.cfg && m.saved.cfg.seed === this.room.cfg.seed) {
        try { this.adopt(m.saved, m.rev); this.room.follower = false; this.room.schedule(0); this.cast({ t: 'sync', ...sync() }); } catch { /* partie illisible, ignorée */ }
      }
    });
    c.on('close', () => { if (this.conns.delete(c)) this.list(); });
  }
  names() {   // les écrans de télé d'abord : ils ne se mettent pas en veille
    const seen = new Map(); for (const i of this.conns.values()) seen.set(i.id, { id: i.id, tv: i.tv, away: i.away });
    return [{ id: this.id, master: true }, ...[...seen.values()].sort((a, b) => b.tv - a.tv)];
  }
  list() { this.roster = this.names(); this.cast({ t: 'roster', roster: this.roster }); this.status(); }

  /* ---------- veille, battements ---------- */
  beat() {
    const now = Date.now(), gap = now - this.beatAt; this.beatAt = now;
    if (this.role === 'master') {
      if (gap > LOST + 2000 && this.conns.size) return this.search(4000);   // cette page a dormi : un autre mène peut-être
      this.cast({ t: 'ping' });
      for (const [c, i] of this.conns) if (now - i.seen > LOST) { this.conns.delete(c); c.close(); this.list(); }
      for (const p of [this.seat, this.door]) if (p && p.disconnected && !p.destroyed) try { p.reconnect(); } catch { /* prochain battement */ }
      if (this.door && this.door.destroyed) { this.door = null; this.open(); }
      if (now - this.probed > 15000) { this.probed = now; this.doubt(); }
    } else if (this.role === 'follower') {
      this.send(this.up, { t: 'ping' });
      if (now - this.seen > LOST) this.lost(gap > LOST ? 4000 : 2500);
    }
  }
  /** Un maître vérifie qu'aucun mandat plus récent n'existe, et retrouve son nom après une coupure d'Internet. */
  async doubt() {
    const run = this.run, got = await this.probe([1, 2, 3].map(i => this.name(this.term + i))), still = run === this.run && this.role === 'master' && !this.closed;
    if (got && !still) return got.c.close();
    if (got) { this.cast({ t: 'bye' }); this.run++; this.quit(); if (!this.follow(got.c, got.m)) this.search(4000); return; }
    if (still && (!this.seat || this.seat.destroyed)) { const r = await this.claim(this.name(this.term)); if (run !== this.run || this.closed) { if (r.peer) r.peer.destroy(); } else if (r.peer) this.sit(r.peer); else if (r.taken) this.search(4000); }
  }
  setTV(tv) { if (tv === this.tv) return; this.tv = tv; if (this.role === 'follower') this.send(this.up, { t: 'state', tv, away: document.hidden }); }
  hide() {   // le maître passe la main avant que le téléphone ne s'endorme
    if (this.role === 'follower') this.send(this.up, { t: 'state', tv: this.tv, away: true });
    if (this.role === 'master' && this.others()) { this.cast({ t: 'bye' }); this.run++; this.role = 'parked'; const run = this.run; setTimeout(() => { if (run === this.run && this.role === 'parked') this.quit(); }, 250); }
  }
  show() {
    if (this.role === 'parked') return this.search(4000);
    if (this.role === 'follower') { if (Date.now() - this.seen > LOST) this.lost(2500); else this.send(this.up, { t: 'state', tv: this.tv, away: false }); }
  }
  leave() { if (this.role === 'master' && this.conns.size) { this.cast({ t: 'bye' }); this.run++; this.role = 'parked'; } }
  close() {
    this.leave(); this.closed = true; this.run++; clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.onHide); removeEventListener('pagehide', this.onLeave); removeEventListener('pageshow', this.onHide);
    if (this.room) this.room.close();
    setTimeout(() => { this.quit(); if (this.me) this.me.destroy(); }, 250);   // le temps que l'au revoir parte
  }
}
root.ConvoisMesh = { Mesh, VERSION };
})(window);
