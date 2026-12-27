/* Serveur de Dernier Convoi. Aucune dépendance : node server.js
   Le serveur lance les dés et arbitre ; les écrans ne reçoivent que ce qui est public. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
require('./engine.js'); require('./bot.js'); require('./room.js');
const { Room } = globalThis.ConvoisRoom;

const PORT = +process.env.PORT || 3000;
const STORE = process.env.STORE || path.join(__dirname, 'parties.json');
const FILES = { '/': 'index.html', '/index.html': 'index.html' };
for (const f of ['style.css', 'engine.js', 'dice.js', 'cards.js', 'reach.js', 'bot.js', 'room.js', 'board.js', 'aide.js', 'three.min.js', 'board3d.js', 'config.js', 'migration.js', 'cloud.js', 'app.js', 'qrcode.js', 'manifest.webmanifest', 'icones/icone-192.png', 'icones/icone-512.png', 'icones/icone-android-512.png', 'icones/icone-apple-180.png']) FILES['/' + f] = f;
const TYPE = { html: 'text/html', css: 'text/css', js: 'text/javascript', webmanifest: 'application/manifest+json', png: 'image/png' };
const MAX_ROOMS = 300, KEEP = 14 * 864e5;

const rooms = new Map();   // code -> { room, seen }
let dirty = false;
function add(code, saved, seen = Date.now()) {
  const entry = { seen };
  entry.room = new Room(saved, () => { entry.seen = Date.now(); dirty = true; });
  entry.room.idle = () => !entry.room.listeners.size;   // l'ordinateur attend qu'un écran regarde
  rooms.set(code, entry);
  return entry;
}
function save() {
  if (!dirty) return;
  dirty = false;
  const all = [...rooms].map(([code, e]) => ({ code, seen: e.seen, ...e.room.save() }));
  fs.writeFileSync(STORE + '.tmp', JSON.stringify(all));
  fs.renameSync(STORE + '.tmp', STORE);
}
if (fs.existsSync(STORE)) for (const s of JSON.parse(fs.readFileSync(STORE, 'utf8'))) {
  try { if (Date.now() - s.seen < KEEP) add(s.code, s, s.seen); } catch (e) { console.error('Partie ' + s.code + ' illisible :', e.message); }
}
setInterval(save, 2000).unref();
setInterval(() => { for (const [c, e] of rooms) if (Date.now() - e.seen > KEEP) { e.room.close(); rooms.delete(c); dirty = true; } }, 36e5).unref();
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { save(); process.exit(0); });

const addresses = () => Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => `http://${i.address}:${PORT}`);
function newCode() {
  for (;;) { const c = Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ'[crypto.randomInt(23)]).join(''); if (!rooms.has(c)) return c; }
}
function config(b) {
  const names = Array.isArray(b.names) ? b.names.slice(0, 6).map((n, i) => String(n).replace(/\s+/g, ' ').trim().slice(0, 14) || 'Joueur ' + (i + 1)) : [];
  if (names.length < 2) return null;
  const bots = names.map((_, i) => !!(b.bots && b.bots[i])), mods = Array.isArray(b.mods) ? b.mods.filter(m => Object.hasOwn(globalThis.Convois.MODS, m)) : [];
  return { bots, cfg: { names, cards: true, mods, ...(Array.isArray(b.kinds) ? { kinds: names.map((_, i) => (Object.hasOwn(globalThis.Convois.TEAMS, b.kinds[i]) ? b.kinds[i] : 'convoi')) } : {}), seed: crypto.randomInt(2 ** 32), start: b.start === 'A' || b.start === 'B' ? b.start : null } };
}
const body = req => new Promise((ok, no) => {
  let s = ''; req.setEncoding('utf8');
  req.on('data', d => { s += d; if (s.length > 5000) { no(new Error('trop long')); req.destroy(); } });
  req.on('end', () => { try { ok(JSON.parse(s || '{}') || {}); } catch (e) { no(e); } });
});

const server = http.createServer(async (req, res) => {
  const json = (code, o) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
  try {
    const url = req.url.split('?')[0];
    if (req.method === 'GET' && Object.hasOwn(FILES, url)) {
      const f = FILES[url];
      res.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] + (f.endsWith('.png') ? '' : '; charset=utf-8'), 'cache-control': 'no-cache' });
      return res.end(fs.readFileSync(path.join(__dirname, f)));
    }
    if (url === '/api/info' && !process.env.SANS_ARBITRE) return json(200, { app: 'convois', urls: addresses() });
    if (url === '/api/new' && req.method === 'POST') {
      const c = config(await body(req));
      if (!c) return json(400, { error: 'Il faut 2 à 4 joueurs' });
      if (rooms.size >= MAX_ROOMS) return json(503, { error: 'Trop de parties en cours' });
      const code = newCode(); add(code, c); dirty = true;
      return json(200, { code });
    }
    const m = /^\/api\/([A-Z]{4,6})\/(events|answer|undo)$/.exec(url), e = m && rooms.get(m[1]);
    if (!e) return json(404, { error: 'Partie introuvable' });
    if (m[2] === 'events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
      const leave = e.room.join(msg => res.write('data: ' + JSON.stringify(msg) + '\n\n'));
      const beat = setInterval(() => res.write(': ok\n\n'), 20000);
      return req.on('close', () => { clearInterval(beat); leave(); });
    }
    if (req.method !== 'POST') return json(405, { error: 'POST attendu' });
    const b = await body(req);
    const why = m[2] === 'undo' ? e.room.undo(b.n) : e.room.answer(b.n, b.a);
    return json(why ? 409 : 200, why ? { error: why } : {});
  } catch (err) {
    if (!res.headersSent) json(400, { error: 'Demande illisible' });
  }
});
server.listen(PORT, () => {
  console.log('Dernier Convoi est prêt.\nSur cet ordinateur : http://localhost:' + PORT);
  for (const a of addresses()) console.log('Sur les téléphones et la télé du même Wi-Fi : ' + a);
});
