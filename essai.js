/* node essai.js [captures] : joue dans un vrai navigateur, sur un téléphone et une télé, et vérifie que rien ne plante ni ne dépasse.
   Demande playwright-core (npm install --no-save playwright-core) et Google Chrome (CHROME pour un autre chemin). La base en ligne n'est pas utilisée. */
'use strict';
const { chromium } = require('playwright-core'), { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const PORT = 3400 + process.pid % 500, URL = 'http://localhost:' + PORT + '/', out = process.argv[2], nap = t => new Promise(r => setTimeout(r, t));
const errors = [], bad = t => { errors.push(t); console.log('✗ ' + t); };
(async () => {
  const srv = spawn('node', [path.join(__dirname, 'server.js')], { env: { ...process.env, PORT, STORE: path.join(os.tmpdir(), 'essai-' + PORT + '.json') }, stdio: 'ignore' });
  process.on('exit', () => srv.kill());
  for (let i = 0; i < 50 && !await fetch(URL).catch(() => 0); i++) await nap(100);
  const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (name, width, height, at = '') => {
    const c = await browser.newContext({ viewport: { width, height } });
    // accès aux cases de la route, dessinées dans un canvas
    await c.route('**/app.js*', async r => { const x = await r.fetch(), s = await x.text(), mark = 'function receive(m) {'; if (!s.includes(mark)) bad('repère introuvable dans app.js : ' + mark); await r.fulfill({ response: x, body: s.replace(mark, 'window.essai = () => ({ keys: board.picks.map(p => p.pick), pick, n: msg && msg.n, busy, moving: !!trip, over: msg && !msg.request });\n' + mark) }); });
    await c.addInitScript(() => { window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 300); });
    const p = await c.newPage(); p.setDefaultTimeout(45000);
    p.on('pageerror', e => bad(name + ' : ' + e.message));
    // 409 : appui arrivé trop tard, refusé normalement
    p.on('response', r => { if (r.status() >= 400 && r.status() !== 409 && r.url().startsWith(URL)) bad(name + ' : ' + r.url().slice(URL.length) + ' → ' + r.status()); });
    await p.goto(URL + at);
    p.nm = name; p.look = async step => {
      const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (w > 1) bad(`${name}, ${step} : la page dépasse de ${w} px en largeur`);
      if (out) { fs.mkdirSync(out, { recursive: true }); await p.screenshot({ path: path.join(out, (name + '-' + step).replace(/ /g, '-') + '.png') }); }
    };
    return p;
  };
  for (const players of [2, 4]) {
    const a = await open('telephone ' + players, 390, 844);
    await a.look('accueil'); await a.click('#new');
    for (let i = 2; i < players; i++) await a.click('#add-seat');
    if (await a.locator('#mods input:not(:checked)').count() !== 1) bad('toutes les extensions devraient être cochées, sauf la variante brutale');
    if (players > 2) { await a.selectOption('#team2', 'meute'); await a.selectOption('#team3', 'camion'); }
    await a.look('creation'); await a.click('#setup .go'); await a.waitForSelector('#game:not([hidden])');
    const code = await a.evaluate(() => location.hash), all = [a, await open('couche ' + players, 844, 390, code), await open('tele ' + players, 1920, 1080, code)];
    await nap(500); await all[2].selectOption('#viewpick', 'plateau');
    for (const p of all) { await p.evaluate(() => { for (const k in ConvoisRoom.MS) ConvoisRoom.MS[k] = 5; }); await p.look('depart'); }
    let last = -1;
    for (const end = Date.now() + 45000; Date.now() < end && last < 90;) {   // 90 coups, quelle que soit la vitesse de la machine
      const s = await a.evaluate(() => {
        const e = essai(), any = l => l[Math.floor(Math.random() * l.length)];
        if (e.busy || e.over) return e;
        const road = e.keys.filter(k => /^(way|drone)/.test(k)), panel = [...document.querySelectorAll('#panel [data-act]:not(:disabled)')].map(b => b.dataset.act).filter(k => !/^(undo|see|again)/.test(k)), l = road.length && Math.random() < .8 ? road : panel.length ? panel : e.keys;
        if (l.length) e.pick(any(l));
        return e;
      });
      if (s.over) break;
      last = s.n; await nap(15);
    }
    if (last < 40) bad(players + ' joueurs : la partie n’avance pas (' + last + ' coups)');
    let n;
    for (let i = 0; i < 60; i++) { await nap(250); const s = await Promise.all(all.map(p => p.evaluate(() => essai()))); n = s.map(e => e.n); if (new Set(n).size === 1 && !s.some(e => e.busy || e.moving)) break; }   // les écrans lents rattrapent, et un trajet en cours se termine
    if (new Set(n).size > 1) bad('les écrans ne sont pas d’accord : ' + n);
    for (const p of all) await p.look('en jeu');
    for (const p of all.slice(1)) await p.context().close();   // machine lente : un seul écran pour la suite
    const before = n[0]; await a.reload({ waitUntil: 'domcontentloaded' }); await a.waitForFunction(() => window.essai && essai().n != null);
    const after = await a.evaluate(() => essai().n);
    if (after !== before) bad('la page rafraîchie a perdu la partie : ' + before + ' coups avant, ' + after + ' après');
    console.log(players + ' joueurs : ' + n[0] + ' coups sur trois écrans');
    await a.context().close();
  }
  await browser.close();
  console.log(errors.length ? errors.length + ' problème(s)' : 'essai réussi'); process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error(e.message); process.exit(1); });
