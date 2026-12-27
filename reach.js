/* Où un véhicule peut aller : toutes les cases accessibles avec ses points, et le chemin pour y rouler d'un coup.
   Ne regarde que la vue publique : un jeton caché reste une surprise. */
(function (root) {
'use strict';
const { step, ARC, COST } = root.Convois;

/** Entre deux trajets vers la même case, le plus sûr gagne : le moins de dangers, puis le moins de boue.
    v : la vue, q : une demande « move » ou « bonus », terrain(v, r, x) : le sol d'une case.
    Une case pas encore découverte (extension Explorateurs) a pour sol « ° ».
    Renvoie [{ r, x, tone, end, path }] : tone vaut go (sûr), plus (sûr, avec le bonus de route), risk (danger ou choc en route) ou bad (le véhicule y est éliminé),
    end est faux si le véhicule doit encore avancer après cette case, path liste des étapes { r, x, pts } et 'bonus'. */
function reach(v, q, terrain) {
  const me = v.pieces.find(p => p.id === q.piece), mv = v.mv, limit = v.base + 30, bonus = q.type === 'bonus', road = mv.bonusRoad || v.road;
  const card = n => !!me.card && me.card.id === n && !me.card.used && me.dmg.length < 2, studs = card(4), tracks = card(3) || !!mv.cases, moto = me.size === 'B', truck = 'TUC'.includes(me.size), high = card(5);
  const best = new Map(), seen = new Map(), todo = [{ r: me.r, x: me.x, waiting: me.waiting, pts: bonus ? road : mv.pts, ghost: mv.ghost, back: q.type === 'move' && !!mv.back, road: mv.road && !me.dmg.some(t => t.type === 'pneu'), skid: mv.skid, rubble: mv.rubble || 0, used: bonus || !!mv.bonus, extra: bonus, risk: false, w: 0, path: bonus ? ['bonus'] : [] }];
  const rank = s => (s.dead ? 3 : s.risk ? 2 : s.extra ? 1 : 0);
  for (let s; (s = todo.shift());) {
    const cells = s.waiting ? [0, 1, 2, 3, 4, 5].map(r => [r, v.base]) : ARC.map(d => step(s.r, s.x, d)).filter(c => c[0] >= 0 && c[0] <= 5);
    if (s.back) for (const d of [2, 3, 4]) { const c = step(s.r, s.x, d); if (c[0] >= 0 && c[0] <= 5 && c[1] >= v.base) cells.push(c); }
    for (const [r, x] of cells) {
      if (x < limit && terrain(v, r, x) === '°') continue;   // Explorateurs : on ne vise qu'une case découverte
      const n = { ...s, r, x, waiting: false, back: false }, out = x >= limit, t = out ? null : terrain(v, r, x), token = v.tokens[r + ',' + x];
      if (truck) {   // le camion écrase tout et ne s'arrête jamais
        const wall = t === '#', bare = token && token !== '?';
        if (wall && !s.rubble) continue;
        n.pts = s.pts - 1; n.path = [...s.path, { r, x, pts: n.pts }]; n.rubble -= wall; n.end = out || !n.pts;
        const crash = v.pieces.some(p => !p.waiting && p.r === r && p.x === x && p.size !== 'E');
        if (wall || token === '?' || crash || (out && !v.last) || (!bare && (t === '*' || t === 'x'))) { n.risk = true; n.w += wall || token === '?' ? 10 : 5; }
        const old = best.get(r + ',' + x), worth = a => rank(a) * 1000 + a.w * 10 - a.pts;
        if (old && worth(old) <= worth(n)) continue;
        best.set(r + ',' + x, n);
        if (!n.end) todo.push(n);
        continue;
      }
      if (t === '#') continue;
      n.pts = mv.wheel ? 0 : Math.max(0, s.pts - (tracks ? 1 : COST[t] || 1));
      n.path = [...s.path, { r, x, pts: n.pts }];
      let stop = out;
      if (out && !v.last) n.risk = true;           // le plateau suivant n'est pas encore connu
      if (!out && t !== '=' && !(high && t === '.')) n.road = false;
      if (t === '~') n.w++;                        // à choix égal, on évite la boue et les dangers inutiles
      if (token === '?' || t === '*' || t === 'x') { n.risk = true; n.w += 10; }
      const flip = t === '>' && !s.waiting && r !== s.r;   // tremplin pris de travers : éliminé
      if (t === '>') { n.risk = true; stop = true; }   // de face, un saut : la suite dépend du dé
      if (token === 'huile' && !studs) { n.risk = true; stop = true; }
      const here = v.pieces.filter(p => p !== me && !p.waiting && p.r === r && p.x === x), hit = here.find(p => !moto || p.size !== 'B'), full = moto && !hit && here.length > 1;
      if (hit) {
        if (n.skid && n.pts > 0) n.skid = false; else if (here.some(p => p.id === n.ghost) && n.pts > 0) n.ghost = null; else { n.risk = true; n.w += 10; stop = true; }
      }
      const more = !n.pts && !stop && n.road && !n.used && !mv.wheel && road > 0;
      if (v.seen && !out && ARC.map(d => step(r, x, d)).every(([a, b]) => a < 0 || a > 5 || b < limit && terrain(v, a, b) === '#')) { n.risk = true; n.w += 50; stop = true; }   // cul-de-sac : on n'en ressort pas
      n.end = stop || !n.pts;
      n.dead = flip || n.end && !stop && !more && v.players.some(p => p.drone && p.drone.r === r && p.drone.x === x);
      const rest = full && !n.pts ? { ...n, risk: true, w: n.w + 10 } : n;   // déjà deux motos : elle s'arrêterait avant
      const old = best.get(r + ',' + x), score = a => [rank(a), a.w, a.road ? 0 : 1, -a.pts];
      if (!old || score(rest).join() !== score(old).join() && score(rest).reduce((c, k, i) => c || k - score(old)[i], 0) < 0) best.set(r + ',' + x, rest);
      if (stop || (!n.pts && !more)) continue;
      const next = more ? { ...n, pts: road, used: true, extra: true, path: [...n.path, 'bonus'] } : n;
      const key = [r, x, next.pts, next.road, next.skid, next.ghost, next.used, next.extra, next.risk].join();
      if (!(seen.get(key) <= next.w)) { seen.set(key, next.w); todo.push(next); }
    }
  }
  return [...best.values()].map(s => ({ r: s.r, x: s.x, end: s.end, path: s.path, tone: ['go', 'plus', 'risk', 'bad'][rank(s)] }));
}
root.ConvoisReach = { reach };
})(typeof window === 'undefined' ? globalThis : window);
