/* Une salle : une partie, ses adversaires ordinateur et les écrans qui la suivent.
   Le même code tourne dans la page (un seul appareil) et sur le serveur (plusieurs appareils). */
(function (root) {
'use strict';
const { Game } = root.Convois, Bot = root.ConvoisBot;
const MS = { round: 1400, assign: 700, order: 1100, bonus: 700, move: 330, token: 1000, dice: 1900, crash: 700, shot: 2300, damage: 1300, kill: 1100, scroll: 1200, out: 1500, win: 500 };

class Room {
  constructor({ cfg, bots, answers, follower }, onChange) {
    this.follower = !!follower;   // suit un maître : rejoue ses coups et ne fait pas jouer l'ordinateur
    this.cfg = cfg; this.bots = bots; this.onChange = onChange || (() => {});
    this.listeners = new Set();
    this.game = new Game(cfg, answers || []);
    this.take();
    this.schedule(0);
  }
  take() { const e = this.game.events; this.game.events = []; return e; }
  length(events) { return events.reduce((t, e) => t + MS[e.kind], 0); }
  message(events) {
    const g = this.game, q = g.request;
    return { n: g.answers.length, events, view: g.view(), request: q, undo: g.canUndo() && !this.bots[q.player], bots: this.bots };
  }
  /** Pour un écran qui arrive ou après une annulation : l'état et tout le journal. */
  hello() { return { ...this.message([]), log: this.game.log }; }
  join(fn) { this.listeners.add(fn); fn(this.hello()); this.wake(); return () => this.listeners.delete(fn); }
  /** Un écran arrive : l'ordinateur reprend s'il attendait. */
  wake() { if (this.asleep) { this.asleep = false; this.schedule(0); } }
  send(events) { const m = this.message(events); for (const fn of this.listeners) fn(m); this.onChange(this); }
  /** n = nombre de réponses déjà données : un double appui ou un écran en retard est ignoré. */
  answer(n, a, fromBot) {
    const g = this.game;
    if (n !== g.answers.length || !g.request) return 'Trop tard, la partie a avancé';
    if (!fromBot && this.bots[g.request.player]) return 'C’est à l’ordinateur de jouer';
    const why = g.refuse(g.request, a);
    if (why) return why;
    g.answer(a);
    const events = this.take();
    if (this.onMove) this.onMove({ n, a });
    this.send(events);
    this.schedule(this.length(events));
    return '';
  }
  undo(n) {
    const g = this.game;
    if (n !== g.answers.length || !this.message([]).undo) return 'Plus rien à annuler';
    this.game = g.undone(); this.take();
    if (this.onMove) this.onMove({ n, undo: true });
    for (const fn of this.listeners) fn(this.hello());
    this.onChange(this);
    return '';
  }
  schedule(wait) {
    clearTimeout(this.timer);
    const q = this.game.request;
    if (this.closed || this.follower || !q || !this.bots[q.player]) return;
    this.timer = setTimeout(() => {
      if (this.idle && this.idle()) { this.asleep = true; return; }
      this.answer(this.game.answers.length, Bot.choose(this.game), true);
    }, wait + 250);
  }
  close() { this.closed = true; clearTimeout(this.timer); this.listeners.clear(); }
  save() { return { cfg: this.cfg, bots: this.bots, answers: this.game.answers }; }
}
root.ConvoisRoom = { Room, MS };
})(typeof window === 'undefined' ? globalThis : window);
