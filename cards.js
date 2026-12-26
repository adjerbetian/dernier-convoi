/* Les cartes qu'on retourne : jetons danger et jetons dégât, face cachée puis révélés à tous les écrans. */
(function (root) {
'use strict';
const { DIRS, DANGER_NAME, DAMAGE_NAME } = root.Convois;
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
  tremplin: `<path d="M10 78h70V46z" fill="currentColor"/><path d="M22 50c14-22 34-30 58-28M66 10l16 12-14 14" ${O}/>`,
  citerne: `<rect x="14" y="34" width="62" height="32" rx="16" fill="currentColor"/><path d="M34 34v32M56 34v32" stroke="#fff" stroke-width="5"/><circle cx="30" cy="76" r="8" fill="currentColor"/><circle cx="60" cy="76" r="8" fill="currentColor"/><path d="M78 26l6-12M86 34l12-6" ${O}/>`,
  caisse: `<path d="M16 40h68v40H16zM16 40l10-18h48l10 18M50 40v40" ${O}/><path d="M34 60h32" ${O}/>`,
  fuite: `<path d="M50 12c14 22 25 34 25 50a25 25 0 0 1-50 0c0-16 11-28 25-50z" ${O}/><path d="M34 60q8-8 16 0t16 0v4a16 16 0 0 1-32 0z" fill="currentColor"/>`,
  pneu: `<circle cx="50" cy="48" r="32" ${O}/><circle cx="50" cy="48" r="12" fill="currentColor"/><path d="M22 84h56M66 20l12-10M74 30l14-4" ${O}/>`,
});
ART.incendie = ART.nappe;
const WHAT = {
  nappe: 'La case s’embrase et le véhicule prend feu.', toxique: 'La case devient toxique, le véhicule est corrodé.', tremplin: 'De face, on s’envole. De travers, on est éliminé.', citerne: 'Elle explose : un dégât pour le véhicule et tous ses voisins.', caisse: 'Retire un dégât, le feu ou la corrosion.',
  incendie: 'Le véhicule prend feu.', fuite: 'Le véhicule est corrodé, sa case devient toxique.', pneu: 'Plus de bonus de route tant qu’il reste crevé.',
  mine: 'Elle explose : un dégât.', huile: 'Le véhicule glisse au hasard.', epave: 'Une épave barre la case : collision !', boue: 'La case devient de la boue.', route: 'Fausse alerte, rien ne se passe.',
  bosse: 'De la tôle froissée, rien de plus.', eclats: 'Ils volent vers un autre véhicule.', sonne: 'Le véhicule part en zigzag.', explosion: 'Le véhicule est projeté au loin.',
};
const danger = kind => kind === 'danger';
const mood = type => type === 'route' ? 'fx-relief' : ['mine', 'explosion', 'citerne', 'nappe', 'incendie'].includes(type) ? 'fx-danger' : (type === 'sonne' || type === 'huile') ? 'fx-dizzy' : '';
/** La face cachée. kind : danger ou degat. */
const back = kind => `<span class="cardback b-${kind}">${danger(kind) ? '<svg viewBox="0 0 100 90"><path d="M50 8L94 82H6z" fill="#fff" stroke="#e3151b" stroke-width="11" stroke-linejoin="round"/><path d="M50 34v24M50 69v1" stroke="#17121f" stroke-width="9" stroke-linecap="round"/></svg>' : '<svg viewBox="0 0 100 90"><path d="M58 6L26 50h20l-6 34 34-46H54z" fill="#ffd21f" stroke="#17121f" stroke-width="5" stroke-linejoin="round"/></svg>'}<b>${danger(kind) ? 'Danger' : 'Dégât'}</b></span>`;
/** La face visible. card : { kind, type, dir }. */
function front({ kind, type, dir }) {
  const name = (danger(kind) ? DANGER_NAME : DAMAGE_NAME)[type], turn = type === 'embardee' ? ` class="arrow" style="transform:rotate(${dir * 60 + 90}deg)"` : '';
  return `<span class="cardface f-${type}"><b>${name}</b><svg viewBox="0 0 100 100"${turn}>${ART[type]}</svg><small>${type === 'embardee' ? 'Décalé d’une case vers l’' + DIRS[dir] + '.' : WHAT[type]}</small></span>`;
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
}
root.ConvoisCards = { back, front, flip };
})(window);
