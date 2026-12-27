// After the first days (src/nextSteps.js): the land is yours once what you were at is done, the igloo opens on the snow at Lv.8,
// each told once and short; the button a notice speaks of shimmers; a goal at a mine is over when something is out of its wall;
// the quest mark; the two buttons at a telescope apart.
//   node tools/next-steps-test.mjs
import { readFileSync } from 'fs';
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8'), M = src('main.js'), CSS = src('style.css');
let n = 0, bad = 0; const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + info : ''}`); };
const KO = (await import('../src/i18n/ko.js')).default || (await import('../src/i18n/ko.js')).ko || Object.values(await import('../src/i18n/ko.js'))[0];
const { freeNow, iglooNow, iglooOpen, wasTold, told, CARDS, GLINTS, GLINT_MS, GLINT_LONG, WAIT_MS, createGlint } = await import('../src/nextSteps.js');

/* ---------- the land is yours ---------- */
const f = (o) => freeNow({ lvl: 6, told: false, busy: false, stepped: false, waited: 0, ...o });
ok('not before Lv.6, nor to whoever has long been about', !f({ lvl: 5 }) && f() && f({ lvl: 9 }) && !f({ lvl: 10 }) && !f({ told: true }));
ok('in the middle of something: once that is done', !f({ busy: true }) && f({ busy: true, stepped: true }));
ok('left lying: said all the same after a while', !f({ busy: true, waited: WAIT_MS - 1 }) && f({ busy: true, waited: WAIT_MS + 1 }));
/* ---------- the igloo ---------- */
ok('at Lv.8, and on snow', iglooNow({ lvl: 8, open: false, snow: true }) && !iglooNow({ lvl: 8, open: false, snow: false }) && !iglooNow({ lvl: 7, open: false, snow: true }) && !iglooNow({ lvl: 12, open: true, snow: true }));
{ let touched = 0; const p = { state: {}, touch() { touched++; } }; ok('shut till then; whoever has one keeps it', !iglooOpen(p, false) && iglooOpen(p, true));
  told(p, 'igloo'); told(p, 'free'); ok('told once, kept in the save, and what else is in there left alone', iglooOpen(p, false) && wasTold(p, 'free') && touched === 2 && (told((p.state.craft.folk = 1, p), 'free'), p.state.craft.folk === 1)); }
/* ---------- short, and in Korean ---------- */
const words = Object.values(CARDS).flatMap((c) => [c.k, c.t, c.ok, c.later, c.foot, ...c.rows.flatMap(([, a, b]) => [a, b])]).filter(Boolean);
ok('every word in Korean too', words.every((w) => KO[w]), words.filter((w) => !KO[w]).join(' | '));
ok('three rows a card, none longer than a line', Object.values(CARDS).every((c) => c.rows.length === 3) && words.every((w) => (KO[w] || '').length <= 26), Math.max(...words.map((w) => (KO[w] || '').length)));
/* ---------- the shimmer ---------- */
{ let t = 0, water = false; const cls = () => { const s = new Set(); return { add: (c) => s.add(c), contains: (c) => s.has(c) }; };
  const tile = { classList: cls(), disabled: false }, menu = { hidden: true, querySelector: () => tile };
  const G = createGlint({ now: () => t, there: () => water, $: () => menu });
  ok('nothing shimmers of itself', G.at() === ''); G.start(5); ok('the button the notice speaks of', G.at() === 'campBtn');
  t = GLINT_MS + 1; ok('for a while', G.at() === ''); water = true; t += 1100; ok('and again by the water, where a raft can be made', G.at() === 'campBtn');
  menu.hidden = false; ok('the menu open: its tile instead', G.at() === '' && tile.classList.contains('glint')); menu.hidden = true; t += 1100; ok('tried: no more of it', G.at() === '');
  G.start(5); tile.disabled = true; menu.hidden = false; G.at(); menu.hidden = true; t += 1100; ok('looked at where it cannot be made yet: again by the water', G.at() === 'campBtn'); t += GLINT_LONG; ok('not for ever', G.at() === '');
  G.start(9); ok('a level with nothing to press: nothing', G.at() === ''); }
ok('the tiles are the ones in the menus', Object.values(GLINTS).every((g) => M.includes(g.menu)) && /#tray \.mi\.glint/.test(CSS) && /:is\(#campBtn,#rideBtn\)/.test(CSS));
/* ---------- a mine ---------- */
{ const { nextGoal, goalLine, MINE_LINES, GOAL_LVL } = await import('../src/goals.js'); const g = { id: 'mine:a', kind: 'mine', x: 0, z: 0, n: 1 }, b = { lvl: 3, at: { x: 5, z: 0 }, friend: null, list: [], seen: {}, was: g };
  const out = nextGoal({ ...b, mine: { key: 'a', in: false } }), inn = nextGoal({ ...b, mine: { key: 'a', in: true } });
  ok('at a mine: what to do there, outside and inside', goalLine(out) === MINE_LINES[0] && goalLine(inn) === MINE_LINES[1] && MINE_LINES.every((l) => KO[l]));
  ok('something taken out of it: over', nextGoal({ ...b, mine: null }) === null);
  ok('and gone on with past Lv.5, though none is begun', !!nextGoal({ ...b, lvl: GOAL_LVL, mine: { key: 'a', in: false } }) && nextGoal({ ...b, lvl: GOAL_LVL, was: null }) === null);
  ok('done with a word and something for it', /onDug: \(key\)[\s\S]{0,420}Quest complete[\s\S]{0,120}gain\(30\)/.test(M)); }
{ const { nextGoal } = await import('../src/goals.js'), g = (k, x) => ({ kind: 'lookout', key: k, x, z: 0 }), was = { id: 'lookout:a', kind: 'lookout', x: 1000, z: 0, n: 0 }, b = { lvl: 3, friend: null, seen: {}, was };
  ok('a treehouse (or a mine) that has come to lie much nearer than the one you head for: that one', nextGoal({ ...b, at: { x: 0, z: 0 }, list: [g('a', 1000), g('b', 400)] }).id === 'lookout:b' && nextGoal({ ...b, at: { x: 0, z: 0 }, list: [g('a', 1000), g('b', 700)] }).id === 'lookout:a' && nextGoal({ ...b, at: { x: 850, z: 0 }, list: [g('a', 1000), g('b', 900)] }).id === 'lookout:a'); }
/* ---------- the screen ---------- */
ok('the quest mark: red on black, the same over their heads, in the line and on the maps (jehoon, Dec 27)', /\.fk-mark rect\{fill:rgba\(10,10,10/.test(CSS) && !/#goal i\{[^}]*background:#fff/.test(CSS) && /c\.fillStyle = '#0a0a0a'; c\.fill\(\); c\.lineWidth = r \* 0\.2; c\.strokeStyle = '#f2b53c'/.test(src('map.js')));
ok('at a telescope the two buttons stand apart', /body\.scoping #ctxBtn\{[^}]*bottom/.test(CSS) && /body\.scoping #scopeWatch\{[^}]*bottom/.test(CSS));
ok('nobody in sight: somebody comes by, and it is tried again', /bots\.gather\(P\); watchWait/.test(M) && /watchTick\(\);/.test(M));
/* ---------- who has something to ask, on the maps ---------- */
{ const P = src('map.js'); const { headFor } = await import('../src/goals.js'), at = { x: 0, z: 0 }, goal = { x: 900, z: 0, pulse: true, id: 'g' }, step = { x: 700, z: 0, id: 's' }, off = { x: 9000, z: 0, id: 'o' }, a = { x: 300, z: 0, id: 'a' }, b = { x: 200, z: 0, id: 'b' };
  const go = (pins, callers) => { const q = headFor(pins, callers, at); return q && q.id; };
  ok('one ❗ to go to, not a map full: what the line speaks of, before all else', go([step, goal], [a, b]) === 'g');
  ok('else the next step of a story, if it is not far off; else the nearest person', go([off, step], [a, b]) === 's' && go([off], [a, b]) === 'b' && go([off], []) === 'o' && go([], []) === null);
  ok('in the first days only what the line says; the people from Lv.6 on', /headFor\(pin \? \[pin\] : free \? folk\.pins\(\) : \[\], free \? folk\.callers\(\) : \[\], P\)/.test(M));
  ok('and it stays on the map for as long as the map is open', /!off \|\| \(ctx\.mapUp/.test(src('goals.js')) && /mapUp: \(\) => map\.open/.test(M));
  ok('on both maps, with how far it is, and quite still: nothing that blinks or hurries (jehoon, Dec 27)', !/twinkle|STILL|f\.pulse/.test(P) && (P.match(/extra\.getHead \?/g) || []).length === 2 && !/getCallers/.test(P) && !!KO['Go here · {d}']);
  ok('the map itself is not drawn over for it', /id = 'mapGlow'/.test(P) && /#mapGlow\{[^}]*pointer-events:none/.test(CSS)); }
ok('a notice with a sentence under it is drawn small', /toggle\('sm', !!q\[2\]\)/.test(src('progress.js')) && /#toast\.sm \.t\{font-size:clamp\(16px/.test(CSS));
console.log(`\n${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
