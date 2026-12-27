/* Adversaire ordinateur. Il ne regarde que ce qu'un joueur peut voir : jamais le contenu des jetons cachés. */
(function (root) {
'use strict';
const { step, ARC, COST } = root.Convois;

/** Explorateurs : peut-on, depuis cette case, rejoindre une case encore inconnue ou la fin de la route ? Faux au fond d'un cul-de-sac découvert. */
function leads(g, r, x, memo) {
  if (x >= g.end() || !g.known(r, x)) return true;
  const k = r + ',' + x;
  if (!(k in memo)) memo[k] = ARC.map(d => step(r, x, d)).some(([a, b]) => a >= 0 && a <= 5 && (b >= g.end() || !g.known(a, b) || !'#>'.includes(g.terrain(a, b))) && leads(g, a, b, memo));
  return memo[k];
}
function danger(g, r, x, last) {
  const S = g.S;
  if (r < 0 || r > 5 || x < S.base) return -60;
  if (x >= g.end()) return S.last ? 500 : 4;
  if (S.seen && !g.known(r, x)) return 0;
  if (S.seen && !leads(g, r, x, {})) return -30;
  const t = g.terrain(r, x), k = S.tokens[r + ',' + x];
  if (t === '#') return -60;
  if (t === '*' || t === 'x') return -4;
  if (t === '>') return -2;
  let s = 0;
  if (g.at(r, x)) s -= 7;
  if (k && !k.up) s -= 2.5;
  if (k && k.up && k.type === 'huile') s -= 4;
  if (last && g.droneAt(r, x)) s -= 60;
  if (last && t !== '=') s -= 0.6;
  return s;
}
/** Meilleur chemin en quelques pas : renvoie [score, premier choix]. */
function path(g, r, x, pts, depth, wait) {
  const cells = wait ? [0, 1, 2, 3, 4, 5].map(q => [q, g.S.base]) : ARC.map(d => step(r, x, d)).filter(c => c[0] >= 0 && c[0] <= 5);
  let best = [-1e9, 0];
  cells.forEach(([a, b], i) => {
    const mud = g.known(a, b) && COST[g.terrain(a, b)] > 1, left = pts - (mud ? 2 : 1), end = left <= 0 || depth <= 1;
    if (g.known(a, b) && g.terrain(a, b) === '>' && !wait && a !== r) { if (best[0] < -60) best = [-60, i]; return; }   // de travers : éliminé
    let s = danger(g, a, b, left <= 0) + (b + (a % 2) / 2 - (wait ? g.S.base : x + (r % 2) / 2)) - (mud ? 0.5 : 0);
    if (s > -40 && s < 400 && b < g.end() && !end) s += path(g, a, b, left, depth - 1)[0];
    if (s > best[0]) best = [s, i];
  });
  return best;
}
function choose(g) {
  const q = g.request, S = g.S, me = q.player;
  if (q.type === 'roll') return { roll: true };
  if (q.type === 'reveal') return { reveal: true };
  if (q.type === 'pick') return { pick: 0 };
  if (q.type === 'assign') {
    let best = null;
    for (const die of q.dice) for (const piece of q.pieces) {
      const p = S.pieces[piece], v = q.wheel ? 1 : S.players[me].dice[die].v;
      let s = path(g, p.r, p.x, v, 5, p.waiting)[0];
      if (!p.waiting && p.x < S.base + 10) s += v * 0.7;     // ne pas rester sur le plateau arrière
      if (q.wheel) s -= S.players[me].dice[die].v * 0.1;
      if (!best || s > best.s) best = { s, die, piece };
    }
    return { die: best.die, piece: best.piece };
  }
  if (q.type === 'order') {
    const o = q.orders, v = S.pieces[q.piece];
    if (o.reparation) {
      const ps = o.reparation.pieces.map(i => S.pieces[i]).sort((a, b) => b.dmg.length - a.dmg.length);
      return { order: 'reparation', die: o.reparation.dice[0], piece: ps[0].id, token: ps[0].dmg.length ? 0 : ps[0].fire ? 'fire' : 'acid' };
    }
    if (o.frappe) {
      let best = null;
      for (const p of S.pieces) if (p.alive && !p.waiting && p.owner >= 0 && p.owner !== me && S.players[p.owner].alive)
        for (const d of [2, 3, 4]) {
          const [r, x] = step(p.r, p.x, d);
          if (!g.isFree(r, x)) continue;
          const s = ({ M: 2, P: 3 }[p.size] || 0) + p.dmg.length * 2 + (p.x - S.base) / 15;
          if (!best || s > best.s) best = { s, r, x };
        }
      if (best && best.s > 2.5) {
        const die = [...o.frappe.dice].sort((a, b) => S.players[me].dice[a].v - S.players[me].dice[b].v)[0];
        return { order: 'frappe', die, r: best.r, x: best.x };
      }
    }
    if (o.turbo) {
      const pts = v.die, one = path(g, v.r, v.x, pts, 5, v.waiting)[0];
      for (const die of o.turbo.dice) if (path(g, v.r, v.x, pts + S.players[me].dice[die].v, 6, v.waiting)[0] > one + 0.8) return { order: 'turbo', die };
    }
    return { order: null };
  }
  if (q.type === 'move') {
    const p = S.pieces[q.piece];
    if (p.size === 'T') { const at = o => o.x + (o.r % 2) / 2 - (o.terrain === '#' ? 9 : 0); return { option: q.options.reduce((b, o, i) => (at(o) > at(q.options[b]) ? i : b), 0) }; }
    return { option: path(g, p.r, p.x, S.mv.pts, 5, p.waiting)[1] };
  }
  if (q.type === 'bonus') { const p = S.pieces[q.piece]; return { yes: path(g, p.r, p.x, q.n, 3)[0] > 0 }; }
  if (q.type === 'shoot') {
    const foes = q.targets.map(i => S.pieces[i]).filter(p => p.owner >= 0 && p.owner !== me && S.players[p.owner].alive);
    foes.sort((a, b) => b.dmg.length - a.dmg.length || 'LMP'.indexOf(b.size) - 'LMP'.indexOf(a.size));
    return { target: foes.length ? foes[0].id : null };
  }
  const s = danger(g, q.to[0], q.to[1], true);
  return { yes: S.pieces[q.pushed].owner === me ? s < -3 : s > -3 };
}
root.ConvoisBot = { choose };
})(typeof window === 'undefined' ? globalThis : window);
