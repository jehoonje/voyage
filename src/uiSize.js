// Settings › Interface size and Notice size: on a small phone the buttons, cards and panels (and, on their own,
// the notices that pop up) can be drawn smaller, or a little larger. Kept on this device.
//
// Each piece of the interface is scaled with the CSS `scale` property about the point of it nearest its own
// corner of the screen: a button at the bottom right shrinks into the bottom right, the place name at the top
// middle shrinks towards the top middle. So pieces only ever shrink inside the room they had (nothing new can
// overlap) and keep the edge they sit on, notch margins included; nothing moves away from where scripts placed
// it (they measure what is on screen, and set the edge the piece is pinned to). Growing is capped so a piece
// stays on screen. `scale` (not `transform`) leaves each piece's own transforms and animations alone.
//
// The notices (the big centre notice and the little "Wood +2") are scaled in CSS from --nt (style.css).

const KEY_UI = 'echo-ui-size', KEY_NT = 'echo-note-size';
export const UI_STEPS = [0.8, 0.9, 1, 1.1];
export const NOTE_STEPS = [0.8, 0.9, 1, 1.15];
/** not scaled here: the 3-D name tags and their kind, the notices (their own setting), the stick (input.js
 *  scales it about its own centre) and things that move by animation */
const SKIP = new Set(['names', 'stars', 'bottleTags', 'toast', 'pickup', 'joy', 'radioNow', 'terms']);

/** till a size is picked: the notices, and what stands along the top of the screen, a tenth smaller; the buttons under
 *  your thumbs and the stick as they are. A size that was picked holds for all of it */
export const NOTE_FIRST = 0.9, TOP_FIRST = 0.9;
const TOP = new Set(['leftStack', 'stats', 'place', 'mapBtn', 'bagBtn', 'radioBtn', 'viewBtn', 'compass']);
const snap = (v, steps, none = 1) => (steps.includes(v) ? v : none);
function read(key, steps, none) { try { return snap(parseFloat(localStorage.getItem(key)), steps, none); } catch { return none; } }

let ui = read(KEY_UI, UI_STEPS, 0), nt = read(KEY_NT, NOTE_STEPS, NOTE_FIRST), picked = !!ui; ui = ui || 1;
/** the size one piece (by its id) is drawn at */
export const sizeOf = (id) => (picked ? ui : TOP.has(id) ? TOP_FIRST : 1);
const plain = () => picked && ui === 1; // (nothing to scale)
export const uiSize = () => ui;
export const noteSize = () => nt;

/**
 * Where a piece is scaled about, from where it sits: [x, y] as fractions of its own on-screen box (0 = left/top,
 * 1 = right/bottom). Pure, so the tests can check it.
 */
export function pivotOf(r, W, H) {
  const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
  const fx = cx < W * 0.4 ? 0 : cx > W * 0.6 ? 1 : 0.5;
  const fy = Math.abs(cy - H / 2) < H * 0.1 ? 0.5 : cy < H / 2 ? 0 : 1;
  return [fx, fy];
}

/** the scale a piece gets: shrinking as asked; growing only as far as keeps it 8 px clear of the screen's edges */
export function scaleFor(s, w, h, W, H) {
  if (s <= 1 || !w || !h) return s;
  return Math.max(1, Math.min(s, (W - 16) / w, (H - 16) / h));
}

/**
 * The transform-origin (in the piece's own layout box) and scale for one piece. r is its box on screen as drawn
 * now, with scale `was` about origin `o` (the box's top-left in layout is at offsetLeft/Top); s the size wanted.
 */
export function fitOf(r, layout, was, o, s, W, H) {
  // the box as it would be drawn at scale 1 (scaling is about the page point layout + o)
  const px = layout.left + o[0], py = layout.top + o[1];
  const un = was === 1 ? r : {
    left: px + (r.left - px) / was, right: px + (r.right - px) / was,
    top: py + (r.top - py) / was, bottom: py + (r.bottom - py) / was,
  };
  const w = un.right - un.left, h = un.bottom - un.top;
  const [fx, fy] = pivotOf(un, W, H);
  const pageX = un.left + fx * w, pageY = un.top + fy * h;
  return { origin: [pageX - layout.left, pageY - layout.top], scale: scaleFor(s, w, h, W, H) };
}

const fitted = new Map(); // element → { s, o }
function pieces() {
  const out = [];
  for (const el of document.querySelectorAll('.hud')) {
    if (SKIP.has(el.id)) continue;
    if (el.parentElement && el.parentElement.closest('.hud')) continue; // inside another piece: scaled with it
    out.push(el);
  }
  return out;
}

function clear(el) { el.style.scale = ''; el.style.transformOrigin = ''; fitted.delete(el); }

/** lay every piece out again at the chosen size (read everything first, then write) */
export function refit() {
  const W = innerWidth, H = innerHeight, jobs = [];
  for (const el of pieces()) {
    const s = sizeOf(el.id); if (s === 1) { if (fitted.has(el)) jobs.push([el, null]); continue; }
    if (el.hidden || !el.offsetWidth || !el.offsetHeight || el.offsetParent !== null) continue; // not shown, or not pinned to the screen
    if (el.classList.contains('whl')) { // the wheel's buttons and those they replace fly and shrink (style.css): where they stand, not mid-flight
      const L = el.offsetLeft, T = el.offsetTop;
      jobs.push([el, fitOf({ left: L, top: T, right: L + el.offsetWidth, bottom: T + el.offsetHeight }, { left: L, top: T }, 1, [0, 0], s, W, H)]);
      continue;
    }
    const r = el.getBoundingClientRect();
    if (r.width >= W * 0.95 && r.height >= H * 0.9) { if (fitted.has(el)) jobs.push([el, null]); continue; } // a layer over the whole screen
    const f = fitted.get(el) || { s: 1, o: [0, 0] };
    jobs.push([el, fitOf(r, { left: el.offsetLeft, top: el.offsetTop }, f.s, f.o, s, W, H)]);
  }
  let moved = false;
  for (const [el, fit] of jobs) {
    if (!fit) { clear(el); moved = true; continue; }
    const o = fit.origin.map((v) => Math.round(v * 10) / 10), k = Math.round(fit.scale * 1000) / 1000;
    const f = fitted.get(el);
    if (f && f.s === k && f.o[0] === o[0] && f.o[1] === o[1]) continue;
    el.style.transformOrigin = `${o[0]}px ${o[1]}px`;
    el.style.scale = String(k);
    fitted.set(el, { s: k, o });
    moved = true;
  }
  if (moved) for (const f of afterFit) f();
}
const afterFit = new Set();
/** told after pieces change size on screen (what lays pieces out from their measured boxes goes again) */
export function onFit(f) { afterFit.add(f); }

let queued = false, lastFit = 0;
/** fit again soon: at most every ~120 ms, so a busy screen doesn't measure every piece every frame */
export function requestFit() {
  if (queued || (plain() && !fitted.size)) return;
  queued = true;
  const wait = Math.max(0, 120 - (performance.now() - lastFit));
  setTimeout(() => requestAnimationFrame(() => { queued = false; lastFit = performance.now(); refit(); }), wait);
}

function paint() {
  const root = document.documentElement;
  root.style.setProperty('--ui-scale', String(ui)); // (--ui is the interface font)
  root.style.setProperty('--nt', String(nt));
  document.body.classList.toggle('ui-sized', ui !== 1);
  document.body.classList.toggle('nt-sized', nt !== 1);
  requestFit();
}

export function setUiSize(v) {
  ui = snap(v, UI_STEPS); picked = true;
  try { localStorage.setItem(KEY_UI, String(ui)); } catch { /* this time only */ }
  paint();
  for (const f of listeners) f(ui);
}
export function setNoteSize(v) {
  nt = snap(v, NOTE_STEPS);
  try { localStorage.setItem(KEY_NT, String(nt)); } catch { /* this time only */ }
  paint();
}
const listeners = new Set();
/** told when the interface size changes (the stick reads it) */
export function onUiSize(f) { listeners.add(f); }

/** start: paint the kept sizes and keep the pieces fitted as they appear, change size or the screen turns */
export function initUiSize() {
  paint();
  addEventListener('resize', requestFit);
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(requestFit) : null;
  const watch = (el) => { if (ro && el.classList && el.classList.contains('hud')) ro.observe(el); };
  for (const el of document.querySelectorAll('.hud')) watch(el);
  if (typeof MutationObserver !== 'undefined') {
    // shown or hidden, a class that moves it, a piece made later
    new MutationObserver((list) => {
      let hit = false, shown = false;
      for (const m of list) {
        if (m.type === 'childList') { for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains('hud')) { watch(n); hit = true; } }
        else if (m.target === document.body || (m.target.classList && m.target.classList.contains('hud'))) { hit = true; if (m.attributeName === 'hidden' && !m.target.hidden) shown = true; }
      }
      // a piece just shown is fitted before it is drawn (no flash at full size); the rest in a moment
      if (shown && !plain()) refit(); else if (hit) requestFit();
    }).observe(document.body, { childList: true, attributes: true, subtree: true, attributeFilter: ['hidden', 'class'] });
  }
  // and now and then, for anything that moved across the middle of the screen without any of the above
  setInterval(() => { if (!plain()) requestFit(); }, 1500);
}
