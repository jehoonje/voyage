// Checks for Settings › Interface size / Notice size (src/uiSize.js), with no browser: where each piece is scaled
// about, that a smaller piece stays inside the room it had (so nothing new overlaps) and keeps its edge, that a
// larger one stays on screen, that fitting again is steady, and that the settings rows, their Korean and the
// kept value are all there.
//
//   node tools/ui-size-test.mjs

import { readFileSync } from 'node:fs';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

// a stand-in for the page: storage holds a kept size, the module reads it when loaded
const store = new Map([['echo-ui-size', '0.8'], ['echo-note-size', '7']]);
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
const M = await import('../src/uiSize.js');
const { pivotOf, scaleFor, fitOf, UI_STEPS, NOTE_STEPS } = M;

ok('a kept interface size is read back', M.uiSize() === 0.8);
ok('a kept size that is not one of the steps falls back to the first one', M.noteSize() === M.NOTE_FIRST && M.NOTE_FIRST === 0.9);
ok('a size that was picked holds for every piece', M.sizeOf('stats') === 0.8 && M.sizeOf('jumpBtn') === 0.8);
{ store.clear(); const N = await import('../src/uiSize.js?none'); ok('none picked: the notices and the top of the screen at 90%, the buttons and the stick as they were', N.noteSize() === 0.9 && ['leftStack', 'stats', 'place', 'mapBtn', 'bagBtn', 'radioBtn', 'viewBtn', 'compass'].every((id) => N.sizeOf(id) === 0.9) && ['jumpBtn', 'runBtn', 'bag', 'setMenu', 'joy', 'ctxBtn'].every((id) => N.sizeOf(id) === 1) && N.uiSize() === 1);
  store.set('echo-ui-size', '1'); store.set('echo-note-size', '1'); const P = await import('../src/uiSize.js?full'); ok('100% picked before stays 100%', P.sizeOf('stats') === 1 && P.noteSize() === 1); store.clear(); store.set('echo-ui-size', '0.8'); store.set('echo-note-size', '7'); }
ok('the steps include 100% and go both ways', UI_STEPS.includes(1) && Math.min(...UI_STEPS) < 1 && Math.max(...UI_STEPS) > 1 && NOTE_STEPS.includes(1));

/** what the browser draws: box r (at scale 1) scaled by s about the page point layout + origin */
function draw(u, layout, origin, s) {
  const px = layout.left + origin[0], py = layout.top + origin[1];
  return { left: px + (u.left - px) * s, right: px + (u.right - px) * s, top: py + (u.top - py) * s, bottom: py + (u.bottom - py) * s };
}
const box = (l, t, w, h) => ({ left: l, top: t, right: l + w, bottom: t + h });
const near = (a, b) => Math.abs(a - b) < 0.05;

// a small phone, 375 × 667, and the kinds of piece it has: [name, box as drawn at 100%, its layout box's top-left]
const W = 375, H = 667;
const pieces = [
  ['card, top left', box(12, 59, 176, 96), { left: 12, top: 59 }],
  ['map button, top right', box(319, 59, 44, 44), { left: 319, top: 59 }],
  ['place name, top middle (translateX(-50%))', box(140, 165, 95, 30), { left: 187.5, top: 165 }],
  ['jump button, bottom right', box(299, 571, 62, 62), { left: 299, top: 571 }],
  ['camp button, bottom right column', box(317, 500, 44, 44), { left: 317, top: 500 }],
  ['action button, bottom middle', box(110, 590, 155, 44), { left: 110, top: 590 }],
  ['dialog, centre (translate(-50%,-50%))', box(37, 233, 300, 200), { left: 187, top: 333 }],
  ['bag sheet, full width at the bottom', box(0, 300, 375, 367), { left: 0, top: 300 }],
];

for (const [name, u, layout] of pieces) {
  const f = fitOf(u, layout, 1, [0, 0], 0.8, W, H);
  const d = draw(u, layout, f.origin, f.scale);
  const inside = d.left >= u.left - 0.05 && d.right <= u.right + 0.05 && d.top >= u.top - 0.05 && d.bottom <= u.bottom + 0.05;
  ok(`80%: ${name} shrinks inside its own room`, inside && near(d.right - d.left, (u.right - u.left) * 0.8));
  // the edge it is pinned to stays put
  const [fx, fy] = pivotOf(u, W, H);
  const keepX = fx === 0 ? near(d.left, u.left) : fx === 1 ? near(d.right, u.right) : near(d.left + d.right, u.left + u.right);
  const keepY = fy === 0 ? near(d.top, u.top) : fy === 1 ? near(d.bottom, u.bottom) : near(d.top + d.bottom, u.top + u.bottom);
  ok(`80%: ${name} keeps its edge`, keepX && keepY);
  // fitting again from what is now on screen changes nothing
  const g = fitOf(d, layout, f.scale, f.origin, 0.8, W, H);
  ok(`80%: ${name} is steady when fitted again`, near(g.origin[0], f.origin[0]) && near(g.origin[1], f.origin[1]) && g.scale === f.scale);
  // 110%: still on screen, 8 px clear of its edges where it can be
  const b = fitOf(u, layout, 1, [0, 0], 1.1, W, H);
  const e = draw(u, layout, b.origin, b.scale);
  ok(`110%: ${name} stays on screen`, e.left >= -0.05 && e.right <= W + 0.05 && e.top >= -0.05 && e.bottom <= H + 0.05, `scale ${b.scale.toFixed(3)}`);
}

// pieces that sat apart sit apart at the smaller sizes too
const drawn = (s) => pieces.slice(0, 6).map(([, u, layout]) => { const f = fitOf(u, layout, 1, [0, 0], s, W, H); return draw(u, layout, f.origin, f.scale); });
const overlaps = (rs) => rs.some((a, i) => rs.some((b, j) => j > i && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
ok('100%: the stand-in pieces sit apart', !overlaps(drawn(1)));
for (const s of UI_STEPS.filter((v) => v < 1)) ok(`${Math.round(s * 100)}%: no two pieces overlap`, !overlaps(drawn(s)));

ok('growing never passes the screen (a full-width sheet stays at 100%)', scaleFor(1.1, 375, 300, W, H) === 1);
ok('shrinking is as asked', scaleFor(0.8, 375, 300, W, H) === 0.8);
ok('a piece in the middle of the screen is scaled about its middle', String(pivotOf(box(100, 300, 175, 60), W, H)) === '0.5,0.5');

// the settings rows, their Korean, the stick and the notices
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ko = readFileSync(new URL('../src/i18n/ko.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const input = readFileSync(new URL('../src/input.js', import.meta.url), 'utf8');
const seg = (attr) => [...html.matchAll(new RegExp(`data-${attr}="([\\d.]+)"`, 'g'))].map((m) => parseFloat(m[1]));
ok('Settings has a button for each interface size', String(seg('setui')) === String(UI_STEPS));
ok('Settings has a button for each notice size', String(seg('setnt')) === String(NOTE_STEPS));
for (const k of ['Interface size', 'Notice size', 'On a small screen, make the buttons and panels or the notices smaller.']) ok(`Korean for "${k}"`, ko.includes(`'${k}':`));
ok('the notices take their size from --nt', /body\.nt-sized #toast\{scale:var\(--nt\)/.test(css) && /body\.nt-sized #pickup\{scale:var\(--nt\)/.test(css));
ok('the stick is moved with translate, so its size scales about its centre', /joyEl\.style\.translate/.test(input) && !/joyEl\.style\.transform/.test(input) && /body\.ui-sized #joy\{scale:var\(--ui-scale\)\}/.test(css));

const mod = readFileSync(new URL('../src/uiSize.js', import.meta.url), 'utf8');
ok("the size never lands on --ui (that's the interface font)", !/setProperty\('--ui'/.test(mod) && /--ui:"/.test(css));

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
