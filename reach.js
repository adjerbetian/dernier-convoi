/* Où un véhicule peut aller : toutes les cases accessibles avec ses points, et le chemin pour y rouler d'un coup.
   Ne regarde que la vue publique : un jeton caché reste une surprise. */
(function (root) {
'use strict';
const { step, ARC, COST, ROOM } = root.Convois;

/** Entre deux trajets vers la même case, le plus sûr gagne : le moins de dangers, puis le moins de boue.
    v : la vue, q : une demande « move » ou « bonus », terrain(v, r, x) : le sol d'une case.
    Une case pas encore découverte (extension Explorateurs) a pour sol « ° ».
    Renvoie [{ r, x, tone, end, path }] : tone vaut go (sûr), plus (sûr, avec le bonus de route), risk (danger ou choc en route) ou bad (le véhicule y est éliminé),
    end est faux si le véhicule doit encore avancer après cette case, path liste des étapes { r, x, pts } et 'bonus'. */
function reach(v, q, terrain) {
  const me = v.pieces.find(p => p.id === q.piece), mv = v.mv, limit = v.base + 30, bonus = q.type === 'bonus', road = mv.bonusRoad || v.road;
  const card = n => [me.card, me.card2].some(c => c && c.id === n && !c.used) && me.dmg.length < ROOM(me), sore = k => me.dmg.some(t => t.card === k) && !card(25);
  const slip = me.size === 'B', tracks = card(6), trap = sore('coussin'), wild = sore('turbo'), truck = 'TUC'.includes(me.size);
  const best = new Map(), seen = new Map(), todo = [{ r: me.r, x: me.x, waiting: me.waiting, pts: bonus ? road : mv.pts, road: mv.road, skid: mv.skid, keep: !!mv.keep, rubble: mv.rubble || 0, steer: mv.steer == null ? Infinity : mv.steer, used: bonus || !!mv.bonus, extra: bonus, risk: false, w: 0, path: bonus ? ['bonus'] : [] }];
  const cost = t => (t === 'x' && v.old ? 2 : COST[t] || 1);
  /** Une glissade sur du sol vitrifié finit-elle à coup sûr contre un rocher, hors de la route ou en travers d'un tremplin ? */
  const lost = (v, r, x, d) => {
    for (;;) {
      [r, x] = step(r, x, d);
      if (r < 0 || r > 5) return true;
      if (x >= limit || x < v.base || v.tokens[r + ',' + x] === '?') return false;
      const t = terrain(v, r, x);
      if (t !== 'v') return t === '#' || (t === '>' && d !== 0);
      if (v.pieces.some(p => p !== me && !p.waiting && p.r === r && p.x === x)) return false;
    }
  };
  const rank = s => (s.dead ? 3 : s.risk ? 2 : s.extra ? 1 : 0);
  for (let s; (s = todo.shift());) {
    const cells = s.waiting ? [0, 1, 2, 3, 4, 5].map(r => [r, v.base]) : ARC.map(d => step(s.r, s.x, d)).filter(c => c[0] >= 0 && c[0] <= 5);
    for (const [r, x] of cells) {
      if (x < limit && terrain(v, r, x) === '°') continue;   // Explorateurs : on ne vise qu'une case découverte
      const n = { ...s, r, x, waiting: false }, out = x >= limit, t = out ? null : terrain(v, r, x), token = v.tokens[r + ',' + x];
      if (truck) {   // le camion écrase tout ; seul un véhicule percuté l'arrête
        const wall = t === '#' || (!v.old && (t === '*' || t === 'x')), bare = token && token !== '?';
        if (wall && !s.rubble) continue;
        if (!s.waiting && r !== s.r && --n.steer < 0) continue;   // plus de changement de file cette manche
        const slow = cost(t);
        n.pts = Math.max(0, s.pts - slow); n.w += slow > 1; n.path = [...s.path, { r, x, pts: n.pts }]; n.rubble -= wall;
        const crash = v.pieces.some(p => !p.waiting && p.r === r && p.x === x && p.size !== 'E');
        n.end = out || !n.pts || crash || t === 'v';
        if (wall || token === '?' || crash || (out && !v.last) || t === '>' || t === 'v' || token === 'mine' || (!bare && (t === '*' || t === 'x'))) { n.risk = true; n.w += wall || token === '?' ? 10 : 5; }
        const old = best.get(r + ',' + x), worth = a => rank(a) * 1000 + a.w * 10 - a.pts, key = [r, x, n.pts, n.steer, n.rubble].join();
        if (!old || worth(old) > worth(n)) best.set(r + ',' + x, n);
        if (!n.end && !(seen.get(key) <= worth(n))) { seen.set(key, worth(n)); todo.push(n); }
        continue;
      }
      if (t === '#') continue;
      n.pts = mv.wheel ? 0 : Math.max(0, s.pts - (tracks && t === '~' ? 1 : cost(t)));
      n.path = [...s.path, { r, x, pts: n.pts }];
      const mire = t === 'x' && !v.old;            // la boue toxique arrête net : les points restants sont perdus
      if (mire) n.path.at(-1).pts = n.pts = 0;
      let stop = out;
      if (out && !v.last) n.risk = true;           // le plateau suivant n'est pas encore connu
      if (!out && t !== '=' && !(tracks && t === '~') && !n.keep) n.road = false;
      if (t === 's' && mv.bonusRoad > 0 && !mv.wheel) n.road = n.keep = true;
      if (t === '~' && !tracks) n.w++;                        // à choix égal, on évite la boue et les dangers inutiles
      if ((token === '?' && !(mv.treads && n.pts)) || t === '*' || (t === 'x' && v.old)) { n.risk = true; n.w += 10; }
      if (mire) n.w += 5;
      let flip = t === '>' && !s.waiting && r !== s.r;   // tremplin pris de travers : éliminé
      if (t === '>') { n.risk = true; stop = true; }   // de face, un saut : la suite dépend du dé
      if (t === 'v') { n.risk = true; stop = true; if (token !== '?') flip = lost(v, r, x, s.waiting ? 0 : ARC.find(d => step(s.r, s.x, d).join() === r + ',' + x)); }   // on glisse : le reste du trajet se choisit après
      if (token === 'huile' || token === 'mine') { n.risk = true; n.w += 10; stop = true; }
      const here = v.pieces.filter(p => p !== me && !p.waiting && p.r === r && p.x === x), hit = slip ? !n.pts && t !== 'v' && here[0] : here[0];
      if (hit) {
        if (n.skid && n.pts > 0) n.skid = false; else { n.risk = true; n.w += 10; stop = true; }
      }
      const more = !n.pts && !stop && !mire && n.road && !n.used && !mv.wheel && road > 0;
      n.end = stop || !n.pts;
      if (t === 'v' && hit) flip = false;
      n.dead = flip || (trap && token === '?') || (wild && stop && !!hit) || n.end && !stop && !more && v.players.some(p => p.drone && p.drone.r === r && p.drone.x === x);
      const old = best.get(r + ',' + x), score = a => [rank(a), a.w, a.road ? 0 : 1, -a.pts];
      if (!old || score(n).join() !== score(old).join() && score(n).reduce((c, k, i) => c || k - score(old)[i], 0) < 0) best.set(r + ',' + x, n);
      if (stop || n.dead && !n.end || (!n.pts && !more)) continue;
      const next = more ? { ...n, pts: road, used: true, extra: true, path: [...n.path, 'bonus'] } : n;
      const key = [r, x, next.pts, next.road, next.keep, next.skid, next.used, next.extra, next.risk].join();
      if (!(seen.get(key) <= next.w)) { seen.set(key, next.w); todo.push(next); }
    }
  }
  return [...best.values()].map(s => ({ r: s.r, x: s.x, end: s.end || card(4), path: s.path, tone: ['go', 'plus', 'risk', 'bad'][rank(s)] }));
}
root.ConvoisReach = { reach };
})(typeof window === 'undefined' ? globalThis : window);
