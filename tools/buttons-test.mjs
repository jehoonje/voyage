// The buttons under the right thumb (style.css), laid out by the numbers on every kind of screen: the grapple sits over
// Jump as Run sits beside it (Run's place mirrored about the slant through Jump), the wheel between the two; its four fly
// out onto those places (wheel.js); the tray lies under the action button. Nothing covers anything else or leaves the
// screen: shut, open or with the tray up, with the grapple worn or not, at every interface size.
//   node tools/buttons-test.mjs
import { readFileSync } from 'fs';
import { fitOf, UI_STEPS } from '../src/uiSize.js';
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

/* ---------- a small reading of style.css: the rules that place these buttons, in order, with their @media ---------- */
const css = read('src/style.css').replace(/\/\*[\s\S]*?\*\//g, '');
const RULES = [];
(function walk(s, media) {
  let i = 0;
  while (i < s.length) {
    const o = s.indexOf('{', i); if (o < 0) break;
    let d = 1, e = o + 1; while (d && e < s.length) { if (s[e] === '{') d++; else if (s[e] === '}') d--; e++; }
    const head = s.slice(i, o).trim().replace(/^[^@]*;/, '').trim(), body = s.slice(o + 1, e - 1);
    if (head.startsWith('@media')) walk(body, [...media, head.slice(6).trim()]);
    else if (!head.startsWith('@')) RULES.push({ sel: split(head, ','), body, media });
    i = e;
  }
})(css, []);
function split(s, ch) { const out = []; let d = 0, q = '', c = ''; for (const x of s) { if (q) { if (x === q) q = ''; } else if (x === '"' || x === "'") q = x; else if (x === '(') d++; else if (x === ')') d--; if (x === ch && !d && !q) { out.push(c.trim()); c = ''; } else c += x; } out.push(c.trim()); return out; }
const HUD = ['hud', 'act-btn', 'whl'], SM = ['hud', 'act-btn', 'sm', 'whl'];
const ELS = { jumpBtn: HUD, runBtn: HUD, hookBtn: HUD, wheelBtn: HUD, travelBtn: SM, rideBtn: SM, campBtn: SM, emoteBtn: SM, ctxBtn: ['hud'], tray: ['hud'] };
const FOUR = ['travelBtn', 'rideBtn', 'campBtn', 'emoteBtn'], OLD = ['jumpBtn', 'runBtn', 'hookBtn'];
/** the weight of one simple selector on the thing (id, classes), or -1 */
function simple(sel, id, cls) {
  let w = 0, rest = sel;
  while (rest) {
    let m;
    if ((m = /^:(is|not)\(/.exec(rest))) {
      let d = 1, e = m[0].length; while (d) { if (rest[e] === '(') d++; else if (rest[e] === ')') d--; e++; }
      const best = Math.max(...split(rest.slice(m[0].length, e - 1), ',').map((x) => simple(x, id, cls)));
      if (m[1] === 'is' ? best < 0 : best >= 0) return -1;
      w += m[1] === 'is' ? best : 10; rest = rest.slice(e);
    } else if ((m = /^#([\w-]+)/.exec(rest))) { if (m[1] !== id) return -1; w += 100; rest = rest.slice(m[0].length); }
    else if ((m = /^\.([\w-]+)/.exec(rest))) { if (!cls.includes(m[1])) return -1; w += 10; rest = rest.slice(m[0].length); }
    else if ((m = /^[a-z]+/.exec(rest))) { if (m[0] !== (id === 'body' ? 'body' : 'button')) return -1; w += 1; rest = rest.slice(m[0].length); }
    else return -1; // (states and pseudo-elements: not a place)
  }
  return w;
}
function match(sel, id, cls, bodyCls) {
  const parts = split(sel, ' ').filter(Boolean);
  if (parts.length === 1) return id === 'body' ? simple(parts[0], 'body', bodyCls) : parts[0].startsWith('body') ? -1 : simple(parts[0], id, cls);
  if (parts.length !== 2 || id === 'body') return -1;
  const a = simple(parts[0], 'body', bodyCls), b = simple(parts[1], id, cls);
  return a < 0 || b < 0 ? -1 : a + b;
}
const mediaOk = (q, W, H) => split(q, ',').some((one) => one.split(' and ').every((c) => {
  const m = /^\((min|max)-(width|height):(\d+)px\)$/.exec(c.trim()); if (!m) return false;
  const v = m[2] === 'width' ? W : H; return m[1] === 'min' ? v >= +m[3] : v <= +m[3];
}));
function styleOf(id, S) {
  const got = {};
  RULES.forEach((r, k) => {
    if (!r.media.every((q) => mediaOk(q, S.W, S.H))) return;
    const w = Math.max(...r.sel.map((s) => match(s, id, ELS[id] || [], S.body))); if (w < 0) return;
    for (const d of split(r.body, ';')) { const c = d.indexOf(':'); if (c < 0) continue; const p = d.slice(0, c).trim(), imp = /!important/.test(d), v = d.slice(c + 1).replace('!important', '').trim(); if (!got[p] || (imp ? 1e6 : 0) + w >= got[p].w) got[p] = { v, w: (imp ? 1e6 : 0) + w, k }; }
  });
  return Object.fromEntries(Object.entries(got).map(([p, g]) => [p, g.v]));
}
/** a length in px: calc() of px, vh and the variables these buttons use */
function px(v, S) {
  const e = v.replace(/var\(--sb\)/g, S.sb).replace(/var\(--sr\)/g, S.sr).replace(/var\(--st\)/g, S.st).replace(/var\(--sl\)/g, S.sr).replace(/calc/g, '').replace(/100vh/g, S.H).replace(/100vw/g, S.W).replace(/\b(max|min)\(/g, 'Math.$1(').replace(/px/g, '');
  if (!/^[\d\s.,+\-*()]+$/.test(e.replace(/Math\.(max|min)/g, ''))) throw new Error('not a length: ' + v);
  return Function(`return ${e}`)();
}
function layout(S) {
  const out = {};
  for (const id of [...OLD, 'wheelBtn', ...FOUR]) {
    const s = styleOf(id, S);
    if (s.display === 'none' || s.visibility === 'hidden' || (id === 'hookBtn' && !S.hook)) continue;
    if (S.state !== 'shut' && OLD.includes(id)) continue; // (shrunk away: whl-go)
    const w = px(s.width, S), h = px(s.height, S), right = S.W - px(s.right, S), bottom = S.H - px(s.bottom, S);
    let q = { left: right - w, right, top: bottom - h, bottom };
    if (S.ui !== 1) { // as Settings › Interface size draws it (uiSize.js)
      const f = fitOf(q, { left: q.left, top: q.top }, 1, [0, 0], S.ui, S.W, S.H), ox = q.left + f.origin[0], oy = q.top + f.origin[1];
      q = { left: ox + (q.left - ox) * f.scale, right: ox + (q.right - ox) * f.scale, top: oy + (q.top - oy) * f.scale, bottom: oy + (q.bottom - oy) * f.scale };
    }
    out[id] = q;
  }
  return out;
}
const mid = (q) => [(q.left + q.right) / 2, (q.top + q.bottom) / 2];

/* ---------- the screens ---------- */
const SCREENS = [ // [name, width, height, safe top, right, bottom]
  ['iPhone 17, Safari', 402, 714, 0, 0, 0], ['iPhone 17, from the home screen', 402, 874, 62, 0, 34], ['iPhone 17 Pro Max', 440, 956, 62, 0, 34], ['iPhone SE, Safari', 375, 553, 0, 0, 0], ['iPhone SE, full', 375, 667, 20, 0, 0],
  ['a 390 phone, Safari', 390, 664, 0, 0, 0], ['a small Android', 360, 640, 0, 0, 0], ['a very small phone', 320, 568, 20, 0, 0], ['a tablet', 820, 1180, 24, 0, 20], ['a computer', 1440, 820, 0, 0, 0],
  ['iPhone 17 on its side, Safari', 750, 352, 0, 62, 21], ['iPhone 17 on its side, full', 874, 402, 0, 62, 21], ['iPhone SE on its side', 667, 375, 0, 0, 0], ['iPhone SE on its side, Safari', 667, 320, 0, 0, 0], ['a small Android on its side', 640, 360, 0, 0, 0],
];
const BODY = { shut: [], out: ['wheel-open'], tray: ['tray-open'] };
const few = (a) => a.slice(0, 6).join(' · ') + (a.length > 6 ? ` … ${a.length}` : '');
const uneven = [], over = [], off = [], round = [], land = [], fly = [], ctx = [], tray = [], shown = [];
for (const [name, W, H, st, sr, sb] of SCREENS) for (const ui of UI_STEPS) for (const hook of [true, false]) {
  const at = (state) => ({ W, H, st, sr, sb, ui, state, hook, body: [...BODY[state], ...(hook ? ['hook-on'] : [])] });
  const tag = `${name} ×${ui}${hook ? ' grapple' : ''}`, A = layout(at('shut')), B = layout(at('out')), T = layout(at('tray'));
  const narrow = W < 330 && ui !== 1; // (so narrow that Run stands in the middle of the screen, and is resized about its own middle: uiSize.js pivotOf)
  const J = mid(A.jumpBtn), R = mid(A.runBtn), D = mid(A.wheelBtn);
  if (A.hookBtn) {
    const K = mid(A.hookBtn), tol = narrow ? 7 : 0.6; // Run is (a) to the left and (b) below Jump's middle: the grapple is a above it and b to its right
    if (Math.abs((J[0] - R[0]) - (J[1] - K[1])) > tol || Math.abs((R[1] - J[1]) - (K[0] - J[0])) > tol) uneven.push(tag);
  }
  // the wheel: on the slant through Jump, about as far from it as Run is
  if (Math.abs((J[0] - D[0]) - (J[1] - D[1])) > 1 || Math.abs(Math.hypot(J[0] - D[0], J[1] - D[1]) - Math.hypot(J[0] - R[0], J[1] - R[1])) > (narrow ? 9 : H > 500 ? 1.5 : 9)) round.push(tag);
  if (Object.keys(A).some((k) => FOUR.includes(k)) || FOUR.some((k) => !B[k]) || Object.keys(T).join() !== 'wheelBtn') shown.push(tag);
  // each of the four lands on its place
  if (ui === 1 && hook) for (const [a, b] of [['travelBtn', 'hookBtn'], ['rideBtn', 'jumpBtn'], ['campBtn', 'runBtn']]) if (Math.hypot(mid(B[a])[0] - mid(A[b])[0], mid(B[a])[1] - mid(A[b])[1]) > 0.6) land.push(`${tag} ${a}`);
  if (ui === 1) for (const id of FOUR) { const s = styleOf(id, at('out')), m = mid(B[id]); if (Math.hypot(m[0] + parseFloat(s['--dx']) - D[0], m[1] + parseFloat(s['--dy']) - D[1]) > 0.6) fly.push(`${tag} ${id}`); }
  for (const [state, L] of [['shut', A], ['out', B], ['tray', T]]) for (const a in L) {
    const q = L[a]; if (q.left < 4 || q.right > W - 4 || q.top < st + 4 || q.bottom > H - 4) off.push(`${tag} ${state} ${a}`);
    for (const b in L) if (a < b) { const p = L[b], m = mid(q), o = mid(p); if (Math.hypot(m[0] - o[0], m[1] - o[1]) < (q.right - q.left + p.right - p.left) / 2 + (W < 330 && ui > 1 ? -4 : 3)) over.push(`${tag} ${state} ${a}/${b}`); }
  }
  // the action button: above the wheel on a phone held upright; on its side, beside it
  const c = styleOf('ctxBtn', at('shut'));
  if (H > 500) { if (H - px(c.bottom, at('shut')) > A.wheelBtn.top - 3) ctx.push(tag); }
  // the tray: under the action button, clear of the ✕
  const t = styleOf('tray', at('tray')), tw = px(t.width, at('tray')), foot = H - px(t.bottom, at('tray')), top = foot - (27 + (H > 500 ? 81 : 46)), right = W / 2 + tw / 2;
  const ctxFoot = H > 500 ? H - px(c.bottom, at('tray')) : H - 130 - sb + 38;
  if (tw > W || top < ctxFoot || (ui <= 1 && T.wheelBtn.bottom > top + 0.5 && T.wheelBtn.left < right)) tray.push(`${tag} ${Math.round(top)} / ctx ${Math.round(ctxFoot)} / ✕ ${Math.round(T.wheelBtn.bottom)}`);
}
ok('the grapple is Run mirrored about Jump: as far over it as Run is beside it', uneven.length === 0, few(uneven));
ok('the wheel stands up and to the left of Jump, about as far from it as Run', round.length === 0, few(round));
ok('its four show only while it is open; with the tray up only the ✕ is left', shown.length === 0, few(shown));
ok('Travel, Ride and Make land on the grapple\'s, Jump\'s and Run\'s places', land.length === 0, few(land));
ok('each flies out of the wheel itself (--dx, --dy)', fly.length === 0, few(fly));
ok('no button covers another: shut, open or with the tray up, at every size', over.length === 0, few(over));
ok('every button is whole on the screen', off.length === 0, few(off));
ok('the action button stays above the wheel, however long its words', ctx.length === 0, few(ctx));
ok('the tray lies under the action button and clear of the ✕', tray.length === 0, few(tray));
const main = read('src/main.js');
ok('the old strip and its handle are gone', !/actFold|acts-min|--lift/.test(css + main + read('index.html')));
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
