/* Après chaque publication (.github/workflows/en-ligne.yml) : règles d'accès de la base, parties trop anciennes supprimées, les autres amenées au format actuel, puis numéro de version.
   L'écriture du numéro de version fait recharger toutes les pages ouvertes.
   BASE : adresse de la base ; CLE : clé de compte de service Firebase, en JSON ; VERSION : numéro inscrit dans index.html. JETON remplace CLE pour l'émulateur.
   Le journal est public : n'y écrire ni code de partie, ni nom, ni adresse contenant un jeton. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
require('./engine.js'); require('./migration.js');
const { FORMAT, playable, upgrade, replay } = globalThis.ConvoisMigration;
const [BASE, QUERY] = (process.env.BASE + '?').split('?'), { CLE, VERSION } = process.env;

async function token() {
  if (process.env.JETON) return process.env.JETON;
  const key = JSON.parse(CLE), now = Math.floor(Date.now() / 1000), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const claim = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({
    iss: key.client_email, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
    scope: 'https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/firebase.database',
  });
  const assertion = claim + '.' + crypto.createSign('RSA-SHA256').update(claim).sign(key.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
  if (!r.ok) throw Error('Google refuse la clé (' + r.status + ')');
  return (await r.json()).access_token;
}
let auth;
const ask = (where, more = '', o = {}) => fetch(BASE.replace(/\/$/, '') + where + '.json?' + [QUERY, more].filter(Boolean).join('&'), { ...o, headers: { Authorization: 'Bearer ' + auth, ...o.headers } });
async function put(where, body) { const r = await ask(where, '', { method: 'PUT', body }); if (!r.ok) throw Error(where + ' refusé (' + r.status + ')'); }

/** Renvoie ce qui est arrivé à la partie. Une partie aux règles trop anciennes (voir playable) est supprimée. Un coup joué pendant la conversion la fait recommencer (ETag). */
async function convert(code) {
  for (let i = 0; i < 8; i++) {
    const r = await ask('/parties/' + code, '', { headers: { 'X-Firebase-ETag': 'true' } });
    if (!r.ok) return 'refusée';
    const data = await r.json();
    if (!data) return 'déjà supprimée';
    let start = {}, body = null;
    try { start = JSON.parse(data.debut) || {}; } catch { /* sans départ lisible, la partie est perdue */ }
    if (playable(start.v, start)) {
      if (start.v >= FORMAT) return 'à jour';
      try {
        const old = { ...start, log: Object.values(data.coups || {}) }, g = upgrade(old);
        if (replay(old) !== replay(g)) return 'illisible';   // jamais d'écriture si le plateau change
        const { log, ...debut } = g;
        body = JSON.stringify({ debut: JSON.stringify(debut), coups: log });
      } catch { return 'illisible'; }
    }
    const w = await ask('/parties/' + code, '', { method: body ? 'PUT' : 'DELETE', ...(body && { body }), headers: { 'if-match': r.headers.get('etag') } });
    if (w.ok) return body ? 'converties' : 'supprimées';
    if (w.status !== 412) return 'refusée';
  }
  return 'refusée';
}
(async () => {
  auth = await token();
  await put('/.settings/rules', fs.readFileSync(path.join(__dirname, 'firebase-regles.json'), 'utf8'));
  const list = await ask('/parties', 'shallow=true');
  if (!list.ok) throw Error('liste des parties refusée (' + list.status + ')');
  const codes = Object.keys(await list.json() || {}), count = {};
  await Promise.all(Array.from({ length: 10 }, async () => { while (codes.length) { const k = await convert(codes.pop()); count[k] = (count[k] || 0) + 1; } }));
  console.log('Parties :', count);
  if (count['refusée']) throw Error('des parties n’ont pas pu être converties');
  await put('/version', JSON.stringify({ page: VERSION, format: FORMAT }));
  console.log('Version', VERSION, 'annoncée');
})().catch(e => { console.error(e.message); process.exit(1); });
