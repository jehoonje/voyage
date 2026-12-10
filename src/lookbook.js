// The wardrobe, shown as a lookbook: five outfits saved to change into at once, as cards you slide through.
//
//   continue  from the start screen ("change your look, then continue"): slide to an outfit and set off in it, or go
//             and style one in the creator
//   wear      from the creator: change into a saved outfit and keep styling
//   save      from the creator: keep what you are wearing in one of the five places (over what was there)
//
// The outfits travel with the saved look (character.js: loadWardrobe / saveWardrobe); the pictures on the cards are
// taken in the creator's light (creator.snapshot) and kept on this device only, made again when one is missing.
import { loadWardrobe, saveWardrobe, WARDROBE } from './character/character.js';

const THUMBS = 'voyage-lookbook';
const readThumbs = () => { try { return JSON.parse(localStorage.getItem(THUMBS) || '{}') || {}; } catch { return {}; } };
const writeThumbs = (t) => { try { localStorage.setItem(THUMBS, JSON.stringify(t)); } catch { /* full or unavailable: drawn again next time */ } };
const HANGER = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 14a4 4 0 1 1 4-4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M24 14v3L6 31a2.5 2.5 0 0 0 1.5 4.5h33A2.5 2.5 0 0 0 42 31L24 17" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/></svg>';

/**
 * hero: the explorer (apply(spec) → Promise<applied?>, spec, ready); creator: for snapshot()
 * onWear(spec, mode)   an outfit chosen ('continue': set off in it; 'wear': back to the creator in it)
 * onStyle(spec|null)   go and style one in the creator (from 'continue')
 * onClose(mode)        put away without choosing
 */
export function createLookbook({ hero, creator, tt, onWear = () => {}, onStyle = () => {}, onClose = () => {} }) {
  const root = document.createElement('div');
  root.id = 'lookbook'; root.hidden = true;
  root.innerHTML = `<div class="lb-card" role="dialog" aria-modal="true" aria-labelledby="lbTitle">
      <div class="lb-head"><div><b id="lbTitle">${tt('Wardrobe')}</b><small class="lb-sub"></small></div><button type="button" class="lb-x close-x" aria-label="${tt('Close')}">✕</button></div>
      <div class="lb-stage" tabindex="0" aria-roledescription="carousel"><div class="lb-track"></div>
        <button type="button" class="lb-nav prev" aria-label="${tt('Previous outfit')}">‹</button><button type="button" class="lb-nav next" aria-label="${tt('Next outfit')}">›</button></div>
      <div class="lb-dots" role="tablist"></div>
      <div class="lb-foot"><button type="button" class="lb-alt"></button><button type="button" class="lb-go"></button></div>
    </div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const track = $('.lb-track'), stage = $('.lb-stage'), dots = $('.lb-dots'), go = $('.lb-go'), alt = $('.lb-alt');

  let mode = 'continue', slots = [], index = 0, pos = 0, open_ = false, run = 0, busy = false, flash = -1, filling = null;
  const thumbs = () => readThumbs();
  const cards = Array.from({ length: WARDROBE }, (_, i) => {
    const c = document.createElement('button');
    c.type = 'button'; c.className = 'lb-look'; c.dataset.i = i;
    c.innerHTML = `<span class="lb-pic"></span><span class="lb-name">${tt('Look {n}', { n: i + 1 })}</span>`;
    track.appendChild(c);
    return c;
  });
  dots.innerHTML = cards.map((_, i) => `<button type="button" role="tab" data-i="${i}" aria-label="${tt('Look {n}', { n: i + 1 })}"></button>`).join('');

  /* ---------- the cards ---------- */
  function paint() {
    const t = thumbs();
    cards.forEach((c, i) => {
      const s = slots[i], pic = c.querySelector('.lb-pic'), th = s && t[i] && t[i].at === s.at ? t[i].img : '';
      c.classList.toggle('empty', !s);
      c.classList.toggle('saved', flash === i);
      pic.innerHTML = s ? (th ? `<img alt="" src="${th}">` : '<i class="lb-spin" aria-hidden="true"></i>') : `${HANGER}<em>${tt('Empty')}</em>`;
      c.setAttribute('aria-label', `${tt('Look {n}', { n: i + 1 })} · ${s ? tt('saved') : tt('Empty')}`);
    });
    words();
  }
  function words() {
    const s = slots[index];
    $('.lb-sub').textContent = mode === 'save' ? tt('Choose a place to keep what you are wearing') : tt('Five outfits to change into at once');
    if (mode === 'continue') {
      go.textContent = s ? tt('Set off in this') : tt('Nothing kept here');
      go.disabled = !s || busy;
      alt.textContent = tt('Style an outfit'); alt.hidden = false;
    } else if (mode === 'wear') {
      go.textContent = s ? tt('Wear this') : tt('Nothing kept here');
      go.disabled = !s || busy;
      alt.textContent = tt('Empty this place'); alt.hidden = !s;
    } else {
      go.textContent = s ? tt('Keep it here instead') : tt('Keep it here');
      go.disabled = busy;
      alt.hidden = true;
    }
    for (const d of dots.children) d.setAttribute('aria-selected', Number(d.dataset.i) === index);
  }
  /** lay the cards out round the one in front (pos may sit between two while you drag) */
  function layout(animate = true) {
    const w = stage.clientWidth || 360, gap = Math.min(220, w * 0.5);
    track.classList.toggle('still', !animate);
    cards.forEach((c, i) => {
      const o = i - pos, a = Math.abs(o);
      c.style.transform = `translate(-50%, -50%) translateX(${o * gap}px) translateZ(${-a * 120}px) rotateY(${Math.max(-1, Math.min(1, o)) * -24}deg) scale(${1 - Math.min(a, 2) * 0.14})`;
      c.style.opacity = String(Math.max(0, 1 - a * 0.38));
      c.style.zIndex = String(10 - Math.round(a * 2));
      c.classList.toggle('front', Math.round(pos) === i);
      c.tabIndex = Math.round(pos) === i ? 0 : -1;
    });
  }
  function goTo(i) {
    index = Math.max(0, Math.min(WARDROBE - 1, i)); pos = index;
    layout(true); words();
  }

  /* ---------- sliding: drag, a flick, the arrows, the keys, a tap on a card at the side ---------- */
  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.lb-nav')) return;
    drag = { id: e.pointerId, x: e.clientX, p0: pos, t: performance.now(), moved: false };
    try { stage.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const w = stage.clientWidth || 360, gap = Math.min(220, w * 0.5), dx = e.clientX - drag.x;
    if (Math.abs(dx) > 6) drag.moved = true;
    pos = Math.max(-0.4, Math.min(WARDROBE - 0.6, drag.p0 - dx / gap));
    layout(false);
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.moved) { // a tap: on a card at the side, bring it round; on the front one, nothing more
      const c = e.target.closest && e.target.closest('.lb-look');
      goTo(c ? Number(c.dataset.i) : index);
      return;
    }
    const v = (pos - d.p0) / Math.max(1, performance.now() - d.t) * 1000; // cards a second
    goTo(Math.round(pos + Math.max(-0.6, Math.min(0.6, v * 0.18))));
  };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
  $('.lb-nav.prev').addEventListener('click', () => goTo(index - 1));
  $('.lb-nav.next').addEventListener('click', () => goTo(index + 1));
  dots.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) goTo(Number(b.dataset.i)); });
  addEventListener('keydown', (e) => {
    if (!open_) return;
    if (e.key === 'ArrowLeft') { goTo(index - 1); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { goTo(index + 1); e.preventDefault(); }
    else if (e.key === 'Escape') close(true);
    else if (e.key === 'Enter' && !go.disabled && document.activeElement !== alt) { choose(); e.preventDefault(); }
  });
  addEventListener('resize', () => { if (open_) layout(false); });

  /* ---------- choosing ---------- */
  async function choose() {
    const s = slots[index];
    if (mode === 'save') {
      const spec = creator.spec, img = creator.snapshot();
      slots[index] = { spec: { ...spec }, at: Date.now() };
      saveWardrobe(slots);
      if (img) { const t = thumbs(); t[index] = { at: slots[index].at, img }; writeThumbs(t); }
      flash = index; paint();
      busy = true; words();
      setTimeout(() => { busy = false; flash = -1; close(false); onWear(null, 'saved'); }, 900);
      return;
    }
    if (!s) return;
    const card = cards[index];
    card.classList.add('chosen');
    busy = true; words();
    setTimeout(() => { card.classList.remove('chosen'); busy = false; close(false); onWear(s.spec, mode); }, 420);
  }
  go.addEventListener('click', choose);
  alt.addEventListener('click', () => {
    if (mode === 'continue') { const s = slots[index]; close(false); onStyle(s ? s.spec : null); return; }
    if (mode === 'wear' && slots[index]) {
      slots[index] = null; saveWardrobe(slots);
      const t = thumbs(); delete t[index]; writeThumbs(t);
      paint();
    }
  });
  $('.lb-x').addEventListener('click', () => close(true));

  /** pictures for outfits that have none on this device: dressed in each in turn, photographed, then back */
  async function fillThumbs() {
    const my = ++run, t = thumbs(), missing = slots.map((s, i) => (s && !(t[i] && t[i].at === s.at) ? i : -1)).filter((i) => i >= 0);
    if (!missing.length) return;
    const wearing = hero.spec;
    filling = wearing;
    for (const i of missing) {
      if (my !== run) return;
      const ok = await hero.apply(slots[i].spec);
      if (my !== run) return;
      if (!ok) continue;
      const img = creator.snapshot();
      if (img) { const tt2 = thumbs(); tt2[i] = { at: slots[i].at, img }; writeThumbs(tt2); }
      paint();
    }
    if (my === run) { filling = null; if (wearing) await hero.apply(wearing); }
  }

  function open(m = 'continue') {
    mode = m; slots = loadWardrobe(); flash = -1; busy = false;
    // in front: where there is something to wear (or, keeping one, the first empty place)
    const first = m === 'save' ? slots.findIndex((s) => !s) : slots.findIndex((s) => s);
    index = Math.max(0, first); pos = index;
    root.classList.toggle('saving', m === 'save');
    root.hidden = false; root.classList.remove('on'); void root.offsetWidth; root.classList.add('on');
    open_ = true;
    layout(false); paint();
    requestAnimationFrame(() => layout(false));
    // the cards come in from the side, one after another
    cards.forEach((c, i) => { c.style.transitionDelay = `${i * 40}ms`; });
    pos = index + 1.2; layout(false);
    requestAnimationFrame(() => requestAnimationFrame(() => { pos = index; layout(true); setTimeout(() => cards.forEach((c) => { c.style.transitionDelay = ''; }), 700); }));
    stage.focus({ preventScroll: true });
    fillThumbs();
  }
  function close(cancelled) {
    if (!open_) return;
    open_ = false; run++;
    if (filling) { hero.apply(filling); filling = null; } // (dressed in another outfit for its picture: back into your own)
    root.classList.remove('on');
    setTimeout(() => { if (!open_) root.hidden = true; }, 320);
    if (cancelled) onClose(mode);
  }
  return {
    open, close,
    get active() { return open_; },
    get index() { return index; },
    /** testing aid */
    goTo,
  };
}
