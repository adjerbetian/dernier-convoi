/* Les cartes qu'on retourne : jetons danger, jetons dégât et cartes Séquelle, face cachée puis révélés à tous les écrans. */
(function (root) {
'use strict';
const { DIRS, DANGER_NAME, DAMAGE_NAME, SCARS, CARDS } = root.Convois;
const O = 'fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"';
const BURST = 'M50 10l8 22 20-12-8 22 22 8-22 8 8 22-20-12-8 22-8-22-20 12 8-22-22-8 22-8-8-22 20 12z';
const ART = {
  mine: `<g ${O}><path d="M50 14v14M50 72v14M14 50h14M72 50h14M25 25l10 10M65 65l10 10M75 25L65 35M35 65L25 75"/></g><circle cx="50" cy="50" r="23" fill="currentColor"/><circle cx="43" cy="43" r="6" fill="#fff"/>`,
  huile: '<path d="M50 12c14 22 25 34 25 50a25 25 0 0 1-50 0c0-16 11-28 25-50z" fill="currentColor"/><path d="M38 62a12 12 0 0 0 10 13" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
  epave: `<g ${O}><path d="M12 64l8-20 18-4 10-14h22l6 18 12 6v14z"/><path d="M52 30l-4 12 9 5-6 11"/></g><circle cx="30" cy="68" r="10" fill="currentColor"/><circle cx="72" cy="68" r="10" fill="currentColor"/>`,
  boue: '<path d="M16 62c-6-14 8-22 16-18 2-14 26-16 30-2 12-6 26 4 20 18 8 12-8 20-18 14-8 10-24 8-28 0-10 4-22 0-20-12z" fill="currentColor"/>',
  route: `<path d="M22 52l19 19 38-42" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`,
  bosse: `<g ${O}><path d="M16 66h68M22 66c0-22 12-32 22-32l6 12 8-12c12 0 20 12 20 32"/><path d="M40 16l4 8M60 16l-4 8M50 12v9"/></g>`,
  embardee: `<path d="M50 84V26M28 46l22-24 22 24" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`,
  eclats: `<path d="${BURST}" ${O}/><circle cx="50" cy="50" r="9" fill="currentColor"/>`,
  sonne: `<path d="M50 50c0-6 9-6 9 1s-10 13-18 8-9-20 0-27 27-5 33 7 1 30-13 36-34 2-42-13" ${O}/>`,
  explosion: `<path d="${BURST}" fill="currentColor"/><path d="M50 34l5 11 11 5-11 5-5 11-5-11-11-5 11-5z" fill="#fff"/>`,
};
Object.assign(ART, {
  nappe: '<path d="M50 8c4 20 30 28 30 54a30 30 0 0 1-60 0c0-15 10-20 12-33 8 4 11 10 11 16 7-10 10-22 7-37z" fill="currentColor"/><path d="M50 52c4 8 12 10 12 20a12 12 0 0 1-24 0c0-8 8-10 12-20z" fill="#ffd21f"/>',
  toxique: `<path d="M18 66c-6-14 8-24 18-20 4-12 24-12 28 0 12-4 26 6 18 20 4 12-10 18-20 12-8 10-22 8-26 0-10 4-22 0-18-12z" fill="currentColor"/><circle cx="36" cy="26" r="8" ${O}/><circle cx="62" cy="18" r="5" fill="currentColor"/>`,
  verre: `<path d="M50 10l34 20v40L50 90 16 70V30z" ${O}/><path d="M34 60l26-30M46 70l22-26" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>`,
  fosse: `<path d="M8 34h20l8 10 10-8 12 10 10-12h24" ${O}/><path d="M22 52c4 22 14 34 28 34s24-12 28-34l-12 6-10-6-12 8-10-8z" fill="currentColor"/>`,
  tremplin: `<path d="M10 78h70V46z" fill="currentColor"/><path d="M22 50c14-22 34-30 58-28M66 10l16 12-14 14" ${O}/>`,
  citerne: `<rect x="14" y="34" width="62" height="32" rx="16" fill="currentColor"/><path d="M34 34v32M56 34v32" stroke="#fff" stroke-width="5"/><circle cx="30" cy="76" r="8" fill="currentColor"/><circle cx="60" cy="76" r="8" fill="currentColor"/><path d="M78 26l6-12M86 34l12-6" ${O}/>`,
  caisse: `<path d="M16 40h68v40H16zM16 40l10-18h48l10 18M50 40v40" ${O}/><path d="M34 60h32" ${O}/>`,
  sequelle: `<path d="M14 40L30 22h40l16 18v26H14z" ${O}/><path d="M52 22l-8 16 14 8-12 20" ${O}/><path d="M24 80h52" stroke="currentColor" stroke-width="5" stroke-dasharray="6 7" stroke-linecap="round"/>`,
  coussin: `<path d="M22 60c-8-26 12-42 28-42s36 16 28 42z" fill="currentColor"/><path d="M50 60v22M30 82h40" ${O}/><path d="M42 34l16 16M58 34L42 50" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`,
  batterie: `<rect x="14" y="34" width="72" height="42" rx="5" ${O}/><path d="M26 34v-10h12v10M62 34v-10h12v10" fill="currentColor"/><path d="M24 54h16M58 48l16 14M74 48L58 62" ${O}/>`,
  folle: `<circle cx="50" cy="50" r="32" ${O}/><circle cx="50" cy="50" r="8" fill="currentColor"/><path d="M50 58v24M43 46L21 38M57 46l22-8" ${O}/><path d="M12 22q8-12 20-12M88 78q-8 12-20 12" ${O}/>`,
  chassis: `<path d="M12 40h30l8 12 8-12h30M12 58h28M60 58h28" ${O}/><circle cx="26" cy="74" r="10" fill="currentColor"/><circle cx="74" cy="74" r="10" fill="currentColor"/><path d="M50 14v18M42 24l8 10 8-10" ${O}/>`,
  force: `<circle cx="36" cy="44" r="18" ${O}/><path d="M50 56l30 28M68 72l8-8M76 80l8-8" ${O}/><path d="M70 14l-8 16h14l-8 16" ${O}/>`,
  turbo: `<path d="M54 52a10 10 0 1 1-10-10c16 0 24 10 24 22S58 84 42 84 14 72 14 54s14-32 34-32h38v18H60" ${O}/><path d="M66 58l10-4M68 72l12 4" ${O}/>`,
  vide: `<path d="M16 40h68v40H16zM16 40l-6-16M84 40l6-16" ${O}/><path d="M38 52l24 18M62 52L38 70" ${O}/>`,
  boite: `<path d="M26 22v56M50 22v56M74 22v28H26" ${O}/><circle cx="26" cy="18" r="6" fill="currentColor"/><circle cx="50" cy="18" r="6" fill="currentColor"/><circle cx="74" cy="18" r="6" fill="currentColor"/><path d="M64 64l20 20M84 64L64 84" ${O}/>`,
  vitre: `<path d="M12 74l12-46h52l12 46z" ${O}/><path d="M52 28l-8 18 14 6-10 22M58 52l20 4M44 46l-20 8" ${O}/>`,
  gomme: `<circle cx="50" cy="42" r="28" ${O}/><circle cx="50" cy="42" r="10" fill="currentColor"/><path d="M10 84c10-8 20 8 30 0s20 8 30 0 14 4 20 0" ${O}/>`,
  radar: `<circle cx="50" cy="50" r="34" ${O}/><path d="M50 50L72 26" ${O}/><circle cx="50" cy="50" r="16" ${O}/><circle cx="66" cy="62" r="6" fill="currentColor"/>`,
});
ART.incendie = ART.nappe;
const WHAT = {
  nappe: 'La case s’embrase et le véhicule prend feu.', toxique: 'La case devient de la boue toxique.', verre: 'Le véhicule glisse d’une case de plus.', fosse: 'Lance le dé de tir : s’il montre ta taille, c’est la chute.', tremplin: 'De face, on s’envole. De travers, on est éliminé.', citerne: 'Elle explose : un dégât pour le véhicule et tous ses voisins.', caisse: 'Retire un dégât ou le feu.',
  incendie: 'Le véhicule prend feu.', sequelle: 'Un ennui qui dure : pioche une carte Séquelle.',
  mine: 'Elle explose : un dégât.', huile: 'Le véhicule glisse au hasard, puis la case devient de la route.', epave: 'Une épave barre la case : collision !', boue: 'La case devient de la boue.', route: 'Fausse alerte, rien ne se passe.',
  bosse: 'De la tôle froissée, rien de plus.', eclats: 'Ils volent vers un autre véhicule.', sonne: 'Le véhicule part en zigzag.', explosion: 'Le véhicule est projeté au loin.',
};
const danger = kind => kind === 'danger';
const mood = type => type === 'route' ? 'fx-relief' : ['mine', 'explosion', 'citerne', 'nappe', 'incendie', 'fosse'].includes(type) ? 'fx-danger' : ['sonne', 'huile', 'verre'].includes(type) ? 'fx-dizzy' : '';
/** Dos des cartes qui ne sont pas un danger : une couleur et un nom par paquet. */
const TITLE = { danger: 'Danger', degat: 'Dégât', sequelle: 'Séquelle' };
/** La face cachée. kind : danger, degat ou sequelle. */
const back = kind => `<span class="cardback b-${kind}">${danger(kind) ? '<svg viewBox="0 0 100 90"><path d="M50 8L94 82H6z" fill="#fff" stroke="#e3151b" stroke-width="11" stroke-linejoin="round"/><path d="M50 34v24M50 69v1" stroke="#17121f" stroke-width="9" stroke-linecap="round"/></svg>' : '<svg viewBox="0 0 100 90"><path d="M58 6L26 50h20l-6 34 34-46H54z" fill="#ffd21f" stroke="#17121f" stroke-width="5" stroke-linejoin="round"/></svg>'}<b>${TITLE[kind]}</b></span>`;
/** La face visible. card : { kind, type, dir }. */
function front({ kind, type, dir }) {
  const [name, , about] = kind === 'sequelle' ? SCARS[type] : [(danger(kind) ? DANGER_NAME : DAMAGE_NAME)[type], 0, WHAT[type]], turn = type === 'embardee' ? ` class="arrow" style="transform:rotate(${dir * 60 + 90}deg)"` : '';
  return `<span class="cardface k-${kind} f-${type}"><b>${name}</b><svg viewBox="0 0 100 100"${turn}>${ART[type]}</svg><small>${type === 'embardee' ? 'Décalé d’une case vers l’' + DIRS[dir] + '.' : about}</small></span>`;
}
/** Retourne la carte dans la boîte. ms : durée du retournement. */
function flip(box, card, ms) {
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const cls = mood(card.type);
  const confetti = card.type === 'route' ? '<span class="card-confetti" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>' : '';
  box.className = 'cards3d'; box.hidden = false;
  box.innerHTML = `<div class="flip ${cls}"><div class="half">${back(card.kind)}</div><div class="half up">${front(card)}</div>${confetti}</div>`;
  const el = box.firstChild;
  if (!calm && el.animate && ms >= 100) {
    const anim = el.animate([
      { transform: 'translateY(60%) scale(.5) rotateY(180deg)' }, { transform: 'scale(1.08) rotateY(180deg)', offset: 0.4 }, { transform: 'scale(1.16) rotateY(90deg)', offset: 0.7 }, { transform: 'none' }], { duration: ms, easing: 'ease-in-out' });
    anim.onfinish = () => el.classList.add('revealed');
  } else {
    el.classList.add('revealed');
  }
  if (root.ConvoisSound) root.ConvoisSound.card(card.type);
}

/* ---------- Portraits BD vectoriels (SVG) des chefs + Punchlines (#2) ---------- */
const K = 'stroke="#17121f" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"';
const CHIEF_ART = {
  marteau: `<path d="M16 74c3-14 12-20 24-20s21 6 24 20" fill="var(--c,#e8412e)" ${K}/><path d="M58 14l9 6-14 22-9-6z" fill="#a59fb0" ${K}/><circle cx="63" cy="17" r="6" fill="#fff4dc" ${K}/><path d="M22 36c0-14 8-22 18-22s18 8 18 22c0 12-7 20-18 20s-18-8-18-20z" fill="#e5aa7d" ${K}/><path d="M20 30l6-14 14 4 12-8 8 16-4 5H22z" fill="#46333c" ${K}/><rect x="21" y="23" width="38" height="12" rx="5" fill="#7f7888" ${K}/><circle cx="32" cy="29" r="5" fill="#7ce8ff" ${K}/><circle cx="48" cy="29" r="5" fill="#7ce8ff" ${K}/><path d="M30 42h4M46 42h4M33 49q7 5 14 0" fill="none" ${K}/><path d="M48 46l5 2" stroke="#46333c" stroke-width="3" stroke-linecap="round"/>`,
  plomb: `<path d="M16 74c3-14 12-20 24-20s21 6 24 20" fill="#4f4656" ${K}/><path d="M24 56l26 18" stroke="#ffd21f" stroke-width="7" stroke-dasharray="5 4"/><path d="M22 36c0-13 8-21 18-21s18 8 18 21c0 12-7 20-18 20s-18-8-18-20z" fill="#d99a6c" ${K}/><path d="M21 28c4-11 34-11 38 0l4 5-8-2H25l-7 2z" fill="var(--c,#e8412e)" ${K}/><path d="M22 36h36" stroke="#17121f" stroke-width="3"/><circle cx="47" cy="38" r="8" fill="#37303f" ${K}/><circle cx="47" cy="38" r="4.5" fill="#ff2b1f"/><path d="M47 32v12M41 38h12" stroke="#ffe04a" stroke-width="1.6"/><path d="M29 38h6M33 49h14" fill="none" ${K}/>`,
  eclair: `<path d="M16 74c3-14 12-20 24-20s21 6 24 20" fill="#8a6a48" ${K}/><path d="M22 52q18 8 36 0l10 10q-12 6-22 2l-26-4z" fill="var(--c,#f7c21c)" ${K}/><path d="M22 35c0-13 8-21 18-21s18 8 18 21c0 12-7 19-18 19s-18-7-18-19z" fill="#c9885b" ${K}/><path d="M20 34c0-16 8-23 20-23s20 7 20 23c-4-7-36-7-40 0z" fill="#5e3a28" ${K}/><rect x="20" y="29" width="18" height="12" rx="5" fill="#ff9d1f" ${K}/><rect x="42" y="29" width="18" height="12" rx="5" fill="#ff9d1f" ${K}/><path d="M38 35h4M33 47q7 5 14-1" fill="none" ${K}/>`,
  rempart: `<path d="M14 74c4-15 12-21 26-21s22 6 26 21" fill="#37303f" ${K}/><path d="M22 24c-10-2-15-9-13-16 5 5 10 6 16 6" fill="#f6ead0" ${K}/><path d="M58 24c10-2 15-9 13-16-5 5-10 6-16 6" fill="#f6ead0" ${K}/><path d="M21 36c0-14 8-22 19-22s19 8 19 22v10c0 8-8 13-19 13s-19-5-19-13z" fill="#a59fb0" ${K}/><path d="M23 33h34v10H23z" fill="#d99a6c" ${K}/><path d="M27 37l8 2M53 37l-8 2" fill="none" ${K}/><path d="M24 44h32l-4 13H28z" fill="var(--c,#e8412e)" ${K}/><path d="M33 46v9M40 46v9M47 46v9" stroke="#17121f" stroke-width="2.6"/>`,
  cendre: `<path d="M12 74c4-22 10-46 28-58 18 12 24 36 28 58z" fill="#4c3d35" ${K}/><path d="M22 40c0-12 8-19 18-19s18 7 18 19c0 11-7 18-18 18s-18-7-18-18z" fill="#37303f" ${K}/><circle cx="32" cy="36" r="6" fill="#ffe04a" ${K}/><circle cx="48" cy="36" r="6" fill="#ffe04a" ${K}/><circle cx="29" cy="50" r="6.5" fill="var(--c,#8f55c0)" ${K}/><circle cx="51" cy="50" r="6.5" fill="var(--c,#8f55c0)" ${K}/><rect x="35" y="45" width="10" height="11" rx="3" fill="#a59fb0" ${K}/>`,
  voyante: `<path d="M16 74c3-14 12-20 24-20s21 6 24 20" fill="var(--c,#e56aa8)" ${K}/><path d="M23 38c0-12 7-19 17-19s17 7 17 19c0 11-7 18-17 18s-17-7-17-18z" fill="#e5aa7d" ${K}/><path d="M10 27q30-8 60 0l-8-4-6-13H24l-6 13z" fill="#7a4d33" ${K}/><rect x="46" y="10" width="10" height="13" rx="2" fill="#fff4dc" transform="rotate(14 51 16)" ${K}/><path d="M25 34h12l-2 7h-8zM43 34h12l-2 7h-8z" fill="#17121f"/><path d="M33 48q8 6 15-1" fill="none" ${K}/>`,
  carapace: `<path d="M12 74c3-16 12-22 28-22s25 6 28 22" fill="#7f7888" ${K}/><path d="M18 58h44v16H18z" fill="var(--c,#2f9e4f)" ${K}/><path d="M20 37c0-15 8-24 20-24s20 9 20 24v16c0 5-8 8-20 8s-20-3-20-8z" fill="#a59fb0" ${K}/><path d="M26 32h28v7H44v14h-8V39H26z" fill="#17121f"/><circle cx="26" cy="24" r="2" fill="#17121f"/><circle cx="54" cy="24" r="2" fill="#17121f"/><circle cx="26" cy="48" r="2" fill="#17121f"/><circle cx="54" cy="48" r="2" fill="#17121f"/>`,
  nina: `<path d="M16 74c3-14 12-20 24-20s21 6 24 20" fill="#6b7a3a" ${K}/><path d="M18 60c-4-26 4-46 22-46s26 20 22 46l-8-6H26z" fill="var(--c,#2f9e4f)" ${K}/><path d="M26 38c0-11 6-16 14-16s14 5 14 16-6 17-14 17-14-6-14-17z" fill="#c9885b" ${K}/><path d="M25 44h30v6c-4 6-9 8-15 8s-11-2-15-8z" fill="#37303f" ${K}/><path d="M30 36h7" fill="none" ${K}/><circle cx="48" cy="35" r="7" fill="#17121f"/><circle cx="48" cy="35" r="4" fill="#7ce8ff"/><path d="M8 66L70 50M62 46l3 12" stroke="#17121f" stroke-width="5" stroke-linecap="round"/>`,
  siphon: `<path d="M16 74c3-14 12-20 24-20s21 6 24 20" fill="#5a1f3a" ${K}/><path d="M20 58l-8-20 14 8zM60 58l8-20-14 8z" fill="var(--c,#8f55c0)" ${K}/><path d="M23 36c0-13 7-20 17-20s17 7 17 20c0 13-7 21-17 21s-17-8-17-21z" fill="#e9dccb" ${K}/><path d="M22 32c0-14 8-20 18-20s18 6 18 20l-9-8-9 7-9-7z" fill="#17121f" ${K}/><path d="M29 36l7 2M51 36l-7 2" fill="none" ${K}/><path d="M32 47h16l-3 5-2-3h-6l-2 3z" fill="#fff" ${K}/><path d="M58 20c10 2 12 14 6 22" fill="none" stroke="#e3151b" stroke-width="5" stroke-linecap="round"/>`,
  rafale: `<path d="M14 74c4-15 12-21 26-21s22 6 26 21" fill="#8a6a48" ${K}/><path d="M20 58l40 14M60 58L20 72" stroke="#ffd21f" stroke-width="6" stroke-dasharray="5 4"/><path d="M22 36c0-14 8-20 18-20s18 6 18 20c0 13-7 20-18 20s-18-7-18-20z" fill="#e5aa7d" ${K}/><path d="M8 26h64l-14-6-4-12H26l-4 12z" fill="var(--c,#e8412e)" ${K}/><path d="M29 34h7M45 34h7" fill="none" ${K}/><path d="M24 44c6-5 11-4 16 0 5-4 10-5 16 0-4 7-10 6-16 3-6 3-12 4-16-3z" fill="#5e3a28" ${K}/>`,
  ferraille: `<path d="M14 74c4-15 12-21 26-21s22 6 26 21" fill="#7f7888" ${K}/><path d="M22 36c0-13 8-19 18-19s18 6 18 19v8H22z" fill="#d99a6c" ${K}/><path d="M21 42c0 16 8 24 19 24s19-8 19-24c-6 5-12 2-19 2s-13 3-19-2z" fill="#a59fb0" ${K}/><path d="M18 30c2-14 10-20 22-20s20 6 22 20z" fill="var(--c,#f7c21c)" ${K}/><path d="M36 10h8v14h-8z" fill="#ffe04a" ${K}/><path d="M30 37h5M46 37h5M34 52h12" fill="none" ${K}/><circle cx="64" cy="58" r="8" fill="none" stroke="#17121f" stroke-width="5" stroke-dasharray="4 3"/>`,
};
const CHIEF_LINES = {
  nina: 'Je vise, tu tombes.',
  carapace: 'Blindage à bloc, essayez toujours !',
  marteau: 'Donne-moi dix minutes et un tournevis !',
  plomb: 'De près ou de loin, ça fera boum !',
  siphon: 'Ce qui est à toi est à moi !',
  cendre: 'Qui a demandé du feu ?',
  rempart: 'Poussez-vous, j’ai pas de freins !',
  rafale: 'Raté ? On recommence !',
  eclair: 'Mangez ma poussière !',
  voyante: 'Je l’avais vu venir…',
  ferraille: 'Un piège ? Non, des pièces gratuites !',
};
function chiefPortrait(id, owner = 0) {
  const art = CHIEF_ART[id];
  if (!art) return '';
  return `<svg class="chief-svg c${owner}" viewBox="0 0 80 80" aria-hidden="true"><rect x="3" y="3" width="74" height="74" rx="14" fill="#ffdf9c" stroke="#17121f" stroke-width="5"/><circle cx="40" cy="40" r="32" fill="var(--c,#e8412e)" fill-opacity=".22"/>${art}</svg>`;
}
const chiefPunchline = id => CHIEF_LINES[id] || '';

/* ---------- Cartes d'Améliorations façon « Tarot de ferraille » (#8) ---------- */
const UO = 'fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"';
const UPG_ART = {
  1: `<path d="M12 26h56M20 26l6 30M60 26l-6 30M14 56h52M22 40h36" ${UO}/>`, // Béquet
  2: `<rect x="14" y="26" width="52" height="28" rx="14" ${UO}/><circle cx="28" cy="40" r="6" fill="currentColor"/><circle cx="52" cy="40" r="6" fill="currentColor"/>`, // Semelles d’acier
  3: `<path d="M14 52h18l10-20h20l6 10-8 10H46" ${UO}/><path d="M24 22l12 10-12 10" ${UO}/>`, // Compresseur
  4: `<circle cx="38" cy="38" r="22" ${UO}/><path d="M30 28v20M46 28v20" ${UO}/>`, // Frein moteur
  5: `<path d="M12 60c14 0 14-16 28-16s14-20 28-20M12 46c8 0 10-8 18-10" ${UO}/><path d="M56 16l12 8-10 10" ${UO}/>`, // Glisse contrôlée
  6: `<circle cx="40" cy="40" r="18" ${UO}/><path d="M40 12v10M40 58v10M12 40h10M58 40h10M20 20l7 7M53 53l7 7M60 20l-7 7M27 53l-7 7" ${UO}/>`, // Pneus cloutés
  7: `<path d="M22 18h36M22 62h36M28 24l24 8-24 8 24 8-24 8" ${UO}/>`, // Suspension haute
  8: `<path d="M12 46h48l8-6-8-6H12zM22 46l-4 14M44 46l4 14" ${UO}/>`, // Canon long
  9: `<circle cx="40" cy="40" r="16" ${UO}/><path d="M40 12v12M40 56v12M12 40h12M56 40h12" ${UO}/><circle cx="40" cy="40" r="5" fill="currentColor"/>`, // Tourelle
  10: `<path d="M16 64L60 20M44 20h16v16M36 44l-8 2 2-8" ${UO}/>`, // Harpon
  11: `<circle cx="40" cy="40" r="24" ${UO}/><circle cx="40" cy="40" r="8" fill="currentColor"/><path d="M40 8v12M40 60v12M8 40h12M60 40h12" ${UO}/>`, // Viseur
  12: `<path d="M18 62h30M24 62l22-34 12 8-18 26" ${UO}/><path d="M56 22q6-10 14-8" ${UO} stroke-dasharray="5 7"/><circle cx="70" cy="22" r="5" fill="currentColor"/>`, // Mortier
  13: `<rect x="20" y="20" width="40" height="44" rx="7" ${UO}/><path d="M28 20v-6h14v6M30 34l20 20M50 34L30 54" ${UO}/>`, // Bidon percé
  14: `<path d="M40 14v24M26 26l14 14 14-14" ${UO}/><circle cx="40" cy="56" r="11" fill="currentColor"/>`, // Semeur de mines
  15: `<path d="M16 62V38a24 24 0 0 1 48 0v24M16 48h48" ${UO}/>`, // Arceau
  16: `<path d="M52 14c-16 6-22 40-10 52l24-4V18z" ${UO}/><path d="M36 40H12M20 32l-8 8 8 8" ${UO}/>`, // Lame de déblai
  17: `<path d="M18 22h44v36H18zM28 22v36M52 22v36M10 30l8 10-8 10M70 30l-8 10 8 10" ${UO}/>`, // Pare-chocs clouté
  18: `<path d="M24 28h32l8 34H16zM32 28a8 8 0 0 1 16 0" ${UO}/>`, // Lest
  19: `<path d="M14 40h52M40 18v44M22 26l-8 14 8 14M58 26l8 14-8 14" ${UO}/>`, // Stabilisateurs
  20: `<path d="M18 16h44v48H18z" ${UO}/><circle cx="26" cy="24" r="2.5" fill="currentColor"/><circle cx="54" cy="24" r="2.5" fill="currentColor"/><circle cx="26" cy="56" r="2.5" fill="currentColor"/><circle cx="54" cy="56" r="2.5" fill="currentColor"/><path d="M26 40h28" ${UO}/>`, // Plaques soudées
  21: `<path d="M10 58c6-26 14-34 30-34s24 8 30 34z" ${UO}/><path d="M26 44q6-8 12 0M46 36q6-6 10 2M34 54q6-6 12 0" ${UO}/>`, // Bâche couleur sable
  22: `<path d="M12 28h56M12 52h56M22 28l12 24M34 52l12-24M46 28l12 24" ${UO}/>`, // Longerons doublés
  23: `<path d="M18 56a10 10 0 0 1 4-19 14 14 0 0 1 27-5 12 12 0 0 1 13 20c-4 6-10 4-14 4z" ${UO}/><path d="M20 66h12M42 66h20" ${UO}/>`, // Fumigènes
  24: `<circle cx="40" cy="42" r="16" fill="currentColor"/><circle cx="40" cy="42" r="25" ${UO}/><path d="M40 8v6M66 18l-5 4M14 18l5 4" ${UO}/>`, // Autodestruction
  25: `<rect x="14" y="24" width="52" height="34" rx="5" ${UO}/><path d="M24 34h18M24 46h12" ${UO}/><circle cx="54" cy="46" r="6" fill="currentColor"/><path d="M58 24V12" ${UO}/>`, // Boîte noire
  26: `<path d="M40 62V36M22 28a24 24 0 0 1 36 0M28 36a16 16 0 0 1 24 0" ${UO}/><circle cx="40" cy="62" r="5" fill="currentColor"/>`, // Radar
  27: `<path d="M12 24h20l-5 8 8 7-8 8 5 9H12" ${UO}/><path d="M68 40H46M54 32l-8 8 8 8" ${UO}/>`, // Carrosserie molle
};
function upgradeIcon(id) {
  const art = UPG_ART[id] || UPG_ART[18];
  return `<svg class="upg-ico" viewBox="0 0 80 80" aria-hidden="true">${art}</svg>`;
}
/** Aspect d'une carte : emplois comptés (round) ou effet permanent (perm). */
const upgradeKind = id => (CARDS[id] && CARDS[id][2] ? 'round' : 'perm');
const upgradeLabel = id => (CARDS[id] && CARDS[id][2] ? CARDS[id][2] + '× partie' : 'Permanent');

root.ConvoisCards = { back, front, flip, chiefPortrait, chiefPunchline, upgradeIcon, upgradeKind, upgradeLabel };
})(window);

