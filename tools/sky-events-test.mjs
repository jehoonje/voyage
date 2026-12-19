// Sky events (skyEvents.js): twice a day (13:00, 21:00 Korean time) a meteor shower or an aurora over a meeting
// camp, from the first nightfall after the hour, for two nights; forecast six hours ahead, ten minutes before, and
// as it starts (a bell); seen near the camp; XP once for being there. All from the server clock: the same for all.
//   node tools/sky-events-test.mjs
import { readFileSync, statSync } from 'fs';
const noop = () => {};
globalThis.document = { createElement: () => ({ getContext: () => null, style: {} }), getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
const THREE = await import('three');
const E = await import('../src/skyEvents.js');
const { dayFractionAt } = await import('../src/clock.js');
const { DAY_LENGTH } = await import('../src/sky.js');
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const KST = 9 * 3600e3, DAY = 86400e3, H = 3600e3;
const kstDay = Math.floor((Date.UTC(2026, 11, 19) + KST) / DAY); // 19 Dec 2026, Korean time
const at = (h, m = 0) => kstDay * DAY + h * H + m * 60e3 - KST; // that time on that day, Korean time, as server ms
const dark = (ms) => { const t = dayFractionAt(ms); return t >= E.NIGHT_FROM - 1e-6 || t <= E.NIGHT_TO + 1e-6; };

const ev = E.eventFor(kstDay, 21);
ok('set for 21:00 Korean time', ev.set === at(21));
ok('starts with the first nightfall after it (within one game day)', ev.start >= ev.set && ev.start - ev.set < DAY_LENGTH * 1000 && Math.abs(dayFractionAt(ev.start) - E.NIGHT_FROM) < 1e-6, `${((ev.start - ev.set) / 60e3).toFixed(1)} min after`);
ok('two nights, both dark all through', ev.nights.length === 2 && ev.nights.every(([a, b]) => [a, (a + b) / 2, b - 1].every(dark)));
ok('...and over by the end of the second', ev.end === ev.nights[1][1] && (ev.end - ev.start) / 60e3 < 25, `${((ev.end - ev.start) / 60e3).toFixed(1)} min`);
ok('the same for everyone (worked out again, the same)', JSON.stringify(E.eventFor(kstDay, 21)) === JSON.stringify(ev));
ok('its id is its date and hour', ev.id === '20261219-21');

ok('16:00: the 21:00 event is forecast', E.eventNow(at(16))?.id === '20261219-21' && E.phaseOf(E.eventNow(at(16)), at(16)) === 'soon');
ok('14:00: nothing (the 13:00 one is over, the 21:00 one not yet out)', E.eventNow(at(14)) === null);
ok('12:00: the 13:00 one is forecast', E.eventNow(at(12))?.id === '20261219-13');
const mid1 = (ev.nights[0][0] + ev.nights[0][1]) / 2, gap = (ev.nights[0][1] + ev.nights[1][0]) / 2;
ok('on in its nights, a lull between', E.phaseOf(ev, mid1) === 'on' && E.phaseOf(ev, gap) === 'lull' && E.phaseOf(ev, ev.end + 1) === 'over');

ok('strong at the camp mid-night', E.strengthAt(ev, mid1, 10) > 0.99);
ok('none far off, none by day', E.strengthAt(ev, mid1, 5000) === 0 && E.strengthAt(ev, gap, 10) === 0);
ok('the aurora is seen from further than the meteors', E.SEE_R.aurora > E.SEE_R.meteors);

const kinds = new Set(), camps = new Set();
for (let d = 0; d < 30; d++) for (const h of E.SLOTS_KST) { const e = E.eventFor(kstDay + d, h); kinds.add(e.kind); camps.add(e.camp); }
ok('meteors and aurora both come, at every camp, over a month', kinds.size === 2 && camps.size === 4);
ok('a camp\'s direction as a compass word the game knows', E.campDir({ x: 0, z: -100 }) === 'north' && E.campDir({ x: 100, z: 0 }) === 'east' && E.campDir({ x: -70, z: 70 }) === 'south-west');

// as you play
{
  const toasts = [], sounds = []; let xp = 0, aur = 0, clock = at(16), saved = null;
  const camp = { x: 500, z: -300 };
  const sky = E.createSkyEvents({
    scene: new THREE.Scene(), env: { setEventAurora: (k) => { aur = k; } }, sfx: { play: (s) => sounds.push(s) },
    progress: { toast: (k, a, b) => toasts.push([k, a, b]), gain: (v) => { xp += v; } }, tt: (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => (o && o[k] !== undefined ? o[k] : k)),
    camps: () => [camp, camp, camp, camp], now: () => clock, store: { load: () => [], save: (a) => { saved = a; } },
  });
  const cam = new THREE.PerspectiveCamera(); const P = { x: camp.x + 20, z: camp.z };
  sky.update(0.016, P, cam); sky.update(0.016, P, cam);
  ok('the forecast told once as you come in', toasts.filter((t) => t[0] === 'Sky forecast').length === 1);
  ok('...and on the map: the camp, what and when', sky.mapMark && sky.mapMark.x === camp.x && sky.mapMark.phase === 'soon' && /·/.test(sky.mapMark.label));
  clock = ev.start - 5 * 60e3; sky.update(0.016, P, cam); sky.update(0.016, P, cam);
  ok('ten minutes before: told again (once)', toasts.filter((t) => t[0] === 'Sky forecast').length === 2 && /in 5 minutes|5/.test(toasts[1][1]));
  clock = mid1; sky.update(0.016, P, cam); sky.update(0.016, P, cam);
  ok('as it starts: a bell, and a notice (once)', sounds.filter((s) => s === 'bell').length === 1 && toasts.filter((t) => t[0] === 'Sky event').length === 1);
  for (let i = 0; i < 45 * 10; i++) sky.update(0.1, P, cam);
  ok('being there 40 s: XP, once', xp === E.REWARD_XP && saved && saved.includes(ev.id));
  for (let i = 0; i < 45 * 10; i++) sky.update(0.1, P, cam);
  ok('...not twice', xp === E.REWARD_XP);
  ok(ev.kind === 'aurora' ? 'the aurora hangs over it' : 'no aurora for a meteor shower', ev.kind === 'aurora' ? aur > 0.9 : aur === 0);
  P.x = camp.x + 4000; sky.update(0.016, P, cam);
  ok('far off: nothing in the sky', aur === 0);
}

const sfx = src('sfx.js'), main = src('main.js'), map = src('map.js'), ko = src('i18n/ko.js'), sk = src('sky.js');
ok('the bell is there (made for the game)', /bell: \{ file: '23_plaza_bell\.mp3'/.test(sfx) && statSync(new URL('../public/assets/sfx/23_plaza_bell.mp3', import.meta.url)).size > 20e3 && statSync(new URL('./bell.py', import.meta.url)).size > 500);
ok('the game runs it each frame, after the sky', /env\.update\(dt, now, P\.x, P\.z, P\.y, camera, bio, sky\);\n\s+skyEvents\.update\(dt, P, camera\);/.test(main));
ok('the map shows it', /getSkyEvent: \(\) => skyEvents\.mapMark/.test(main) && /extra\.getSkyEvent/.test(map));
ok('the sky shows a forecast aurora by night, whatever the land', /setEventAurora\(k\) \{ eventAurora = k; \}/.test(sk) && /\(1 - day\) \* eventAurora/.test(sk));
for (const k of ['Sky forecast', 'Sky event', 'Meteor shower', 'Aurora', '{what} at {time}', '{where} · on the map', '{what} in {m} minutes', '{what} has begun', '{what} now!', '{what} · again next night', '{dir} meeting camp', 'You watched the meteor shower', 'You watched the aurora', 'north-east'])
  if (!ko.includes(`'${k}':`)) ok(`Korean for "${k}"`, false);
ok('every notice in Korean', true);
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
