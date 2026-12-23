// The buttons under the right thumb (style.css), laid out by the numbers on every kind of screen: the grapple sits over
// Jump as Run sits beside it (Run's place mirrored about the slant through Jump), the strip's handle over the grapple,
// and nothing covers anything else or leaves the screen: folded or open, with a tent or without, with the grapple worn,
// away for now, or not yet made, at every interface size.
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
const ELS = { jumpBtn: ['hud', 'act-btn'], runBtn: ['hud', 'act-btn'], hookBtn: ['hud', 'act-btn'], campBtn: ['hud', 'act-btn', 'sm'], emoteBtn: ['hud', 'act-btn', 'sm'], rideBtn: ['hud', 'act-btn', 'sm'], travelBtn: ['hud', 'act-btn', 'sm'], actFold: ['hud'],
  emoteMenu: ['hud', 'menu'], rideMenu: ['hud', 'menu'], travelMenu: ['hud', 'menu'] };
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
function px(v, S, lift) {
  const e = v.replace(/var\(--lift\)/g, lift).replace(/var\(--sb\)/g, S.sb).replace(/var\(--sr\)/g, S.sr).replace(/var\(--st\)/g, S.st).replace(/calc/g, '').replace(/100vh/g, S.H).replace(/px/g, '');
  if (!/^[\d\s.+\-*()]+$/.test(e)) throw new Error('not a length: ' + v);
  return Function(`return ${e}`)();
}
function layout(S) {
  const body = styleOf('body', S), lift = px(body['--lift'], S, 0), out = {};
  for (const id of ['jumpBtn', 'runBtn', 'hookBtn', 'campBtn', 'emoteBtn', 'rideBtn', 'travelBtn', 'actFold']) {
    const s = styleOf(id, S);
    if (s.display === 'none' || s.visibility === 'hidden' || (id === 'hookBtn' && !S.hook)) continue;
    const w = px(s.width, S, lift), h = px(s.height, S, lift), right = S.W - px(s.right, S, lift), bottom = S.H - px(s.bottom, S, lift);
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
const states = [];
for (const hook of ['worn', 'away', 'none']) for (const fold of [true, false]) for (const tent of [true, false]) states.push({ hook, fold, tent });
const cls = (s) => [s.hook !== 'none' && 'hook-on', s.fold && 'acts-min', s.tent && 'can-travel'].filter(Boolean);

const uneven = [], over = [], off = [], order = [], room = [];
for (const [name, W, H, st, sr, sb] of SCREENS) for (const ui of UI_STEPS) for (const s of states) {
  const S = { W, H, st, sr, sb, ui, body: cls(s), hook: s.hook === 'worn' }, L = layout(S), tag = `${name} ×${ui} ${s.hook}${s.fold ? ' folded' : ''}${s.tent ? ' tent' : ''}`;
  if (L.hookBtn) {
    const J = mid(L.jumpBtn), R = mid(L.runBtn), K = mid(L.hookBtn);
    // Run is (a) to the left and (b) below Jump's middle: the grapple is a above it and b to its right
    const tol = W < 330 && ui !== 1 ? 7 : 0.6; // (so narrow that Run stands in the middle of the screen, and is resized about its own middle: uiSize.js pivotOf)
    if (Math.abs((J[0] - R[0]) - (J[1] - K[1])) > tol || Math.abs((R[1] - J[1]) - (K[0] - J[0])) > tol || Math.abs((L.hookBtn.right - L.hookBtn.left) - (L.runBtn.right - L.runBtn.left)) > 0.01) uneven.push(tag);
    if (s.fold && L.actFold && H >= 390 && !(L.actFold.bottom <= L.hookBtn.top - 3 && Math.abs(mid(L.actFold)[0] - K[0]) < 14)) order.push(tag);
  }
  const ids = Object.keys(L);
  for (const a of ids) {
    const q = L[a]; if (q.left < 4 || q.right > W - 4 || q.top < st + 4 || q.bottom > H - 4) off.push(`${tag} ${a}`);
    for (const b of ids) if (a < b) {
      const p = L[b], round = ['jumpBtn', 'runBtn', 'hookBtn'], dx = Math.min(q.right, p.right) - Math.max(q.left, p.left), dy = Math.min(q.bottom, p.bottom) - Math.max(q.top, p.top);
      if (round.includes(a) && round.includes(b)) { const m = mid(q), o = mid(p); if (Math.hypot(m[0] - o[0], m[1] - o[1]) < (q.right - q.left + p.right - p.left) / 2 + (W < 330 && ui > 1 ? -4 : 4)) over.push(`${tag} ${a}/${b}`); }
      else { const tiles = !round.includes(a) && !round.includes(b), slack = tiles && ui > 1 ? 9 : 0.5; if (dx > slack && dy > slack) over.push(`${tag} ${a}/${b}`); } // (the tiles touch by design; drawn larger, each grows a little over its neighbour, as it always has)
    }
  }
  // the column of buttons at the top right (bag, radio, and at the usual size a buggy's view button under them): the strip stops below it
  const low = H > 500 ? st + (ui > 1 ? 194 * ui : 246) : 0;
  if (low && s.hook !== 'none') { const top = Math.min(...['actFold', 'travelBtn', 'rideBtn', 'emoteBtn', 'campBtn'].filter((k) => L[k]).map((k) => L[k].top)); if (top < low) room.push(`${tag} ${Math.round(top)} < ${Math.round(low)}`); }
}
const few = (a) => a.slice(0, 6).join(' · ') + (a.length > 6 ? ` … ${a.length}` : '');
ok('the grapple is Run mirrored about Jump: the same size, as far over it as Run is beside it', uneven.length === 0, few(uneven));
ok('the strip\'s handle, folded, sits over the grapple (on a phone on its side, where the screen is tall enough)', order.length === 0, few(order));
ok('no button covers another: folded or open, with a tent or not, grapple worn, away or none, every size', over.length === 0, few(over));
ok('every button is whole on the screen', off.length === 0, few(off));
ok('the open strip stops below the bag, the radio and the view button', room.length === 0, few(room));

/* until a grapple is worn all is where it always was */
const plain = layout({ W: 402, H: 714, st: 0, sr: 0, sb: 0, ui: 1, body: ['acts-min'], hook: false }), was = { left: 326, right: 386, top: 542, bottom: 574 };
ok('without a grapple the handle stays just over Jump', JSON.stringify(plain.actFold) === JSON.stringify(was), JSON.stringify(plain.actFold));

/* the menus open whole beside the strip */
const cut = [];
for (const [name, W, H, st, sr, sb] of SCREENS) for (const id of ['emoteMenu', 'rideMenu', 'travelMenu']) {
  const S = { W, H, st, sr, sb, ui: 1, body: ['hook-on', 'can-travel'] }, s = styleOf(id, S), lift = px(styleOf('body', S)['--lift'], S, 0), top = H - px(s.bottom, S, lift) - px(s['max-height'], S, lift);
  if (top < st || px(s['max-height'], S, lift) < 150) cut.push(`${name} ${id} top ${top}`);
}
ok('with the strip raised, the Ride, Emote and Travel menus still fit on the screen', cut.length === 0, few(cut));

/* main.js: worn → hook-on, kept while the button is away; not in a home, where there is nothing to throw it at */
const main = read('src/main.js');
ok('the strip stands up for the grapple as long as one is worn, not only while its button shows', /const lift = dropMode \|\| \(grapple\.unlocked && !homes\.cabin\.placed\);/.test(main) && /classList\.toggle\('hook-on', lift\)/.test(main) && !/placeHookBtn/.test(main));
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
