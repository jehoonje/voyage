// The first opening (첫 화면): the game's own ECHO, its letters drawn round as far as the game has got ready, then for a moment alight, and the dark
// sheet falls away in slanted slices with the land behind it. Whenever the sheet comes back (wait.js) it comes the same way the other way about.
// The mark stands in index.html itself (tools/opening-html.mjs writes it there from markup() below), for the very first paint: no font, no
// script. It is Anton's own outlines, spaced as the title is, and lies just where the iPhone app's launch picture has it, so the one goes over
// into the other. Every move is a transform or an opacity over a time laid out beforehand: the browser carries them on while the page is busy
// making the world. No three.js here (the tests ask it).

/* units: Anton's, 2048 to the em; y down, the baseline at 0 */
export const GLYPHS = [
  { k: 'E', x: 0, cx: 441.5, d: 'M78 0V-1760H782V-1420H436V-1077H768V-746H436V-343H805V0Z' },
  { k: 'C', x: 863.5, cx: 1361.5, d: 'M488 16Q297 16 180 -103Q64 -222 64 -436V-1248Q64 -1504 166 -1640Q267 -1776 496 -1776Q621 -1776 718 -1730Q816 -1684 872 -1592Q928 -1501 928 -1362V-1058H578V-1318Q578 -1397 558 -1424Q538 -1452 496 -1452Q447 -1452 430 -1416Q413 -1381 413 -1322V-441Q413 -368 434 -338Q456 -308 496 -308Q541 -308 560 -345Q578 -382 578 -441V-758H932V-425Q932 -193 815 -88Q698 16 488 16Z' },
  { k: 'H', x: 1855, cx: 2366, d: 'M78 0V-1760H428V-1131H594V-1760H944V0H594V-798H428V0Z' },
  { k: 'O', x: 2897.4, cx: 3395.4, d: 'M498 16Q287 16 176 -112Q64 -239 64 -480V-1316Q64 -1542 174 -1659Q285 -1776 498 -1776Q711 -1776 822 -1659Q932 -1542 932 -1316V-480Q932 -239 820 -112Q709 16 498 16ZM501 -308Q581 -308 581 -463V-1322Q581 -1452 503 -1452Q415 -1452 415 -1319V-461Q415 -379 435 -344Q455 -308 501 -308Z' },
];
const BOX = { x: -4, y: -1776, w: 3833, h: 2214 }, BAR = { w: 1427, y: 288, h: 150 }; // (the amber bar under it, as the title and the launch picture have it)
const EM = 5.387; // vmax to a thousand units: the launch picture is as wide as the longer side of the screen
const CY = -880, HW = 0.48, HH = 0.91, R = 1.03, HALVES = GLYPHS.length * 2, SLICES = 6, LEAN = 14; // (half a letter's cell, thousands of units; how far a turned half reaches; degrees)
export const SPAN = 1 / HALVES;

/** how much of it is drawn t seconds after the first paint, while no script is there to say: slower and slower, never more than a third */
export const CREEP = [[0, 0], [1, 0.07], [2.5, 0.14], [5, 0.21], [10, 0.28], [25, 0.34]];
export function creepAt(t) { for (let i = 1; i < CREEP.length; i++) { const [a, p] = CREEP[i - 1], [b, q] = CREEP[i]; if (t < b) return p + (q - p) * Math.max(0, (t - a) / (b - a)); } return CREEP.at(-1)[1]; }
/** how far half i (two to a letter, clockwise from its top) has turned when p of the whole is drawn: degrees, −180 (nothing) … 0 */
export const turnAt = (p, i) => Math.max(0, Math.min(1, (p - i * SPAN) / SPAN)) * 180 - 180;

/** the whole outline of letter j, faint till it has been drawn round, then as bright (so no hairline is left where its halves meet) */
const LIT = 0.02;
export const litAt = (p, j) => 0.2 + 0.8 * Math.max(0, Math.min(1, (p - (j * 2 + 2) * SPAN) / LIT + 1));

const n = (v) => String(+v.toFixed(3));
const whole = (use) => `<svg viewBox="${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}">${GLYPHS.map((g) => `<use href="#eo-${g.k}" x="${g.x}"${use}/>`).join('')}</svg>`;
/** what index.html holds: { css, html } (kept the same by tools/ready-first-test.mjs) */
export function markup() {
  const T = CREEP.at(-1)[0], keys = [], stops = (es) => {
    const ts = CREEP.map((c) => c[0]); for (const e of es) for (let k = 1; k < CREEP.length; k++) { const [a, p] = CREEP[k - 1], [b, q] = CREEP[k]; if (e > p && e < q) ts.push(a + ((e - p) / (q - p)) * (b - a)); }
    return ts.sort((a, b) => a - b);
  };
  for (let i = 0; i < HALVES && i * SPAN < CREEP.at(-1)[1]; i++) {
    const ts = stops([i * SPAN, (i + 1) * SPAN]), f = (s) => ts.map((t) => `${n((t / T) * 100)}%{transform:rotate(${n(s * turnAt(creepAt(t), i))}deg)}`).join('');
    keys.push(`@keyframes eo-a${i}{${f(1)}}@keyframes eo-b${i}{${f(-1)}}.eo-h${i} .eo-r{animation:eo-a${i} ${T}s linear both}.eo-h${i} .eo-i{animation:eo-b${i} ${T}s linear both}`);
  }
  for (let j = 0; j < GLYPHS.length; j++) { const e = (j * 2 + 2) * SPAN; if (e < CREEP.at(-1)[1]) keys.push(`@keyframes eo-l${j}{${stops([e - LIT, e]).map((t) => `${n((t / T) * 100)}%{opacity:${n(litAt(creepAt(t), j))}}`).join('')}}.eo-g${j}{animation:eo-l${j} ${T}s linear both}`); }
  keys.push(`@keyframes eo-bar{${CREEP.map(([t, p]) => `${n((t / T) * 100)}%{transform:scaleX(${n(p)})}`).join('')}}`);
  const css = `.eo{position:absolute;left:50%;top:50%;font-size:${EM}vmax;width:${n(BOX.w / 1000)}em;height:${n(BOX.h / 1000)}em;margin:-5.893vmax 0 0 -10.578vmax}
.eo svg{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;fill:#fff}
.eo-g,.eo-i svg{fill:none!important;stroke:#fff;stroke-width:72}
.eo-g{opacity:.2}
.eo-f,.eo-l{opacity:0}
.eo-l{filter:drop-shadow(0 0 .12em #fff) drop-shadow(0 0 .4em #f2b53c)}
.eo-u{position:absolute;left:0;top:${n((BAR.y - BOX.y) / 1000)}em;width:${n(BAR.w / 1000)}em;height:${n(BAR.h / 1000)}em;background:rgba(242,181,60,.2)}
.eo-u i{position:absolute;inset:0;background:#f2b53c;transform-origin:0 0;transform:scaleX(0);animation:eo-bar ${T}s linear both}
.eo-h{position:absolute;top:${n((CY - BOX.y) / 1000 - HH)}em;width:${HW}em;height:${n(HH * 2)}em;overflow:hidden}
.eo-r{position:absolute;top:${n(HH - R)}em;left:0;width:${R}em;height:${n(R * 2)}em;overflow:hidden;transform-origin:0 50%;transform:rotate(-180deg);will-change:transform}
.eo-i{position:absolute;left:0;top:50%;width:0;height:0;transform:rotate(180deg);will-change:transform}
.eo-i svg{left:-${HW}em;top:-${HH}em;width:${n(HW * 2)}em;height:${n(HH * 2)}em}
.eo-w .eo-r{left:auto;right:0;transform-origin:${R}em 50%}
.eo-w .eo-i{left:${R}em}
${keys.join('\n')}
@media (prefers-reduced-motion:reduce){.eo-h,.eo-g{display:none}.eo-f{opacity:1}}`;
  const halves = GLYPHS.map((g, j) => [0, 1].map((w) => `<div class="eo-h eo-h${j * 2 + w}${w ? ' eo-w' : ''}" style="left:${n((g.cx - BOX.x) / 1000 - (w ? HW : 0))}em"><div class="eo-r"><div class="eo-i"><svg viewBox="${n(g.cx - HW * 1000)} ${n(CY - HH * 1000)} ${HW * 2000} ${HH * 2000}"><use href="#eo-${g.k}" x="${g.x}" clip-path="url(#eo-c${g.k})"/></svg></div></div></div>`).join('')).join('');
  const html = `<svg width="0" height="0" style="position:absolute"><defs>${GLYPHS.map((g) => `<path id="eo-${g.k}" d="${g.d}"/><clipPath id="eo-c${g.k}"><path d="${g.d}"/></clipPath>`).join('')}</defs></svg>`
    + `<div class="eo"><div class="eo-u"><i></i></div>${GLYPHS.map((g, j) => `<svg class="eo-g eo-g${j}" viewBox="${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}"><use href="#eo-${g.k}" x="${g.x}" clip-path="url(#eo-c${g.k})"/></svg>`).join('')}${halves}${whole('').replace('<svg', '<svg class="eo-l"')}${whole('').replace('<svg', '<svg class="eo-f"')}</div>`;
  return { css, html };
}

/** from p (going at v a second) on toward goal: how much is drawn every STEP s from now, never less than before. It eases in, and past the
 *  goal creeps on a little, so that a page too busy to say more does not leave it standing */
export const STEP = 0.08, LAY = 60;
/** how the mark is drawn when the sheet comes back: all of its way laid out at once, quick at first and ever slower, and never there by itself. It is
 *  the browser's from then on: the page may be as busy as it likes, the line does not stand still */
export const COAST = { step: 0.2, n: 200, most: 0.94, tau: 4.2 };
export const coast = () => Array.from({ length: COAST.n + 1 }, (_, i) => COAST.most * (1 - Math.exp((-i * COAST.step) / COAST.tau)));
export function curve(p, v, goal, { most = 0.8, pull = 5, creep = 0.012, top = 0.97 } = {}) {
  const out = [p], dt = STEP / 8; let g = goal;
  for (let k = 1; k <= LAY; k++) { for (let s = 0; s < 8; s++) { g = Math.max(goal, Math.min(top, g + creep * dt)); v = Math.max(0, Math.min(most, v + (pull * pull * (g - p) - 2 * pull * v) * dt)); p = Math.max(p, Math.min(Math.max(g, p), p + v * dt)); } out.push(p); }
  return out;
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
/** takes the mark over from the stylesheet. to(k): 0 … 1 of what the script knows of is ready; close(): drawn to its end, alight, and the
 *  sheet away in slices; cover(): the sheet in again in slices, and the mark on it with nothing drawn yet (both always done in the end) */
export function createOpening(doc = typeof document === 'undefined' ? null : document) {
  const boot = doc && doc.getElementById && doc.getElementById('boot'); let mark = boot && boot.querySelector && boot.querySelector('.eo');
  if (!mark || !mark.animate) return null;
  const still = !!(globalThis.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
  let bar, halves, rounds;
  const take = () => { bar = mark.querySelector('.eo-u i'); halves = Array.from({ length: HALVES }, (_, i) => { const h = mark.querySelector('.eo-h' + i); return [h.querySelector('.eo-r'), h.querySelector('.eo-i')]; }); rounds = GLYPHS.map((_, j) => mark.querySelector('.eo-g' + j)); };
  take();
  let line = null, led = null, anims = [], goal = 0, ended = false, step = STEP, coasting = false, parting = false;
  const at = () => { // [drawn, how fast]
    if (!line) { const a = bar.getAnimations && bar.getAnimations()[0], t = (a && typeof a.currentTime === 'number' ? a.currentTime : performance.now()) / 1000; return [creepAt(t), (creepAt(t + 0.1) - creepAt(t)) * 10]; }
    const u = Math.max(0, (Number(led.currentTime) || 0) / 1000 / step), i = Math.min(line.length - 2, Math.floor(u)), f = Math.min(1, u - i); return [line[i] + (line[i + 1] - line[i]) * f, f < 1 ? (line[i + 1] - line[i]) / step : 0];
  };
  function lay(next, every = STEP) {
    step = every; const old = anims, o = { duration: (next.length - 1) * every * 1000, easing: 'linear', fill: 'forwards' }; anims = [];
    const run = (el, f, of = 'transform') => { const k = next.map(f); el.style.animation = 'none'; if (k.every((q) => q === k[0])) { el.style[of] = k[0]; return; } anims.push(el.animate(k.map((q) => ({ [of]: q })), o)); };
    line = next; halves.forEach(([r, i], j) => { run(r, (p) => `rotate(${turnAt(p, j).toFixed(2)}deg)`); run(i, (p) => `rotate(${(-turnAt(p, j)).toFixed(2)}deg)`); }); rounds.forEach((el, j) => run(el, (p) => litAt(p, j).toFixed(3), 'opacity'));
    bar.style.animation = 'none'; led = bar.animate(next.map((p) => ({ transform: `scaleX(${p.toFixed(4)})` })), o); anims.push(led);
    for (const a of old) a.cancel();
  }
  const fade = (el, k, ms, more = {}) => el.animate(k, { duration: ms, fill: 'forwards', easing: 'ease-out', ...more });
  function slices(plain = false) {
    const W = doc.createElement('div'), tall = Math.tan((LEAN * Math.PI) / 180) / 2, H = boot.clientHeight, over = Math.ceil(H * tall) + 2, full = boot.clientWidth + over * 2, w = full / SLICES, svg = mark && mark.querySelector('.eo-f');
    W.className = 'eo-s'; W.style.cssText = `position:absolute;inset:0;visibility:hidden;transform:skewX(-${LEAN}deg)`;
    for (let i = 0; i < SLICES; i++) { // (each its own strip of the sheet, with what of the mark lies on it)
      const s = doc.createElement('div'), m = doc.createElement('div'), e = doc.createElement('div'), b = doc.createElement('div'), c = svg && svg.cloneNode(true), x = i * w - over;
      s.style.cssText = `position:absolute;top:0;height:100%;left:${x}px;width:${w + 1}px;overflow:hidden;background:#0a0a0a;will-change:transform`; W.append(s); if (plain) continue; m.style.cssText = `position:absolute;top:0;left:${-x}px;width:${boot.clientWidth}px;height:100%;transform:skewX(${LEAN}deg)`;
      e.className = 'eo'; b.className = 'eo-u'; b.style.background = '#f2b53c'; c.style.opacity = 1; e.append(b, c); m.append(e); s.append(m);
    }
    if (mark) boot.insertBefore(W, mark); else boot.append(W); return W;
  }
  const bare = () => { for (const e of [...boot.children]) e.remove(); mark = null; };
  /** the mark as the page first had it, made anew, with the stylesheet drawing it on from nothing. Never the old one shown again: iPhones do not
   *  paint the letters (SVG) of one that had been out of sight, and there was only its bar */
  function anew() { bare(); for (const a of anims) a.cancel(); anims = []; goal = 0; ended = coasting = parting = false; line = led = null; boot.insertAdjacentHTML('beforeend', markup().html); mark = boot.querySelector('.eo'); take(); }
  const fall = (i) => `translateY(${i % 2 ? 102 : -102}%)`, AWAY = { duration: 560, easing: 'cubic-bezier(.7,0,.25,1)' }, EACH = 70;
  return {
    /** the sheet begins to let through what is behind it */
    get parting() { return parting; },
    soft: still, get drawn() { return at()[0]; },
    to(k) { if (ended || coasting || !mark) return; const g = 0.36 + 0.58 * Math.max(0, Math.min(1, k)); if (line && g < goal + 0.012 && led.playState !== 'finished') return; goal = Math.max(goal, g); const [p, v] = at(); lay(curve(p, v, Math.max(goal, p))); },
    async close() {
      if (ended) return; ended = true; parting = still;
      try {
        const [p, v] = at(), next = curve(p, v, 1, { most: 1.15, pull: 11, top: 1 }).map((q) => (q > 0.995 ? 1 : q)), end = next.indexOf(1); lay(end < 0 ? next : next.slice(0, Math.max(2, end + 1)));
        const W = still ? null : slices(); await pause(led.effect.getTiming().duration + 20);
        if (still) return;
        const ink = mark.querySelector('.eo-f'), glow = mark.querySelector('.eo-l');
        fade(ink, [{ opacity: 0 }, { opacity: 1 }], 200); fade(glow, [{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], 560, { easing: 'ease-in-out' }); await pause(520);
        parting = true; W.style.visibility = 'visible'; mark.style.visibility = 'hidden'; boot.style.background = 'none'; boot.style.pointerEvents = 'none';
        [...W.children].forEach((s, i) => { if (!coasting) s.style.borderLeft = '2px solid #f2b53c'; /* (the page's own first opening alone: what came in without an edge goes without) */ s.animate([{ transform: 'none' }, { transform: fall(i) }], { ...AWAY, delay: i * EACH, fill: 'forwards' }); });
        await pause(AWAY.duration + EACH * (SLICES - 1) + 40); W.style.display = 'none';
      } catch (e) { console.warn('opening', e); } // (then it only goes)
    },
    /** the slices come in from where they went, the last of them first, and then the mark; done once it is dark all over */
    async cover() {
      try {
        if (still) { anew(); return; }
        bare(); boot.style.background = 'none'; boot.style.pointerEvents = ''; const W = slices(true); W.style.visibility = 'visible';
        [...W.children].forEach((s, i) => { s.animate([{ transform: fall(i) }, { transform: 'none' }], { ...AWAY, delay: (SLICES - 1 - i) * EACH, fill: 'both' }); });
        await pause(AWAY.duration + EACH * (SLICES - 1) + 40);
      } catch (e) { console.warn('opening', e); }
      if (still) return;
      boot.style.background = ''; anew(); lay(coast(), COAST.step); coasting = true; mark.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' }); await pause(200); // (what comes now may keep the page busy: the mark is to be on its way by then)
    },
    /** the sheet is down: nothing is left on it */
    clear() { bare(); boot.style.background = boot.style.pointerEvents = ''; },
  };
}
