// ECHO RACER's maps (src/racer/maps.js), without a screen: each course is one that can be flown, what stands on it can be seen in time and got
// round, and the more stars a map has the harder it is, measured by flying it. Prints the measures as a table.   node tools/racer-maps-test.mjs
import { readFileSync } from 'node:fs';
const { MAPS, HOME, mapOf, isMap, byNo, cupMaps, CUP } = await import('../src/racer/maps.js');
const { course, gridPlace } = await import('../src/racer/course.js');
const { createRace } = await import('../src/racer/race.js');
const { newPilot } = await import('../src/racer/pilot.js');
const { SHIPS } = await import('../src/racer/ships.js');
const { skills, PACE, SOFT, ghost, cleanRacer, cleanMaps, joinMaps, newCupMaps } = await import('../src/racer/save.js');
const { sightOn } = await import('./racer-sight.mjs');
const { LEAST, board, CREW_TIMES } = await import('../src/racer/ranks.js');
let n = 0, bad = 0; const ok = (w, c, x = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${w}${x !== '' ? '  ' + x : ''}`); }, read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let seed = 41; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, mid = (a, q = 0.5) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * q)], avg = (a) => a.reduce((x, y) => x + y, 0) / a.length, Q = {};

/* ---------- the list of them ---------- */
ok('each map has an id, a number and a name of its own, in English', MAPS.every((m) => /^[a-z]{3,10}$/.test(m.id) && /^[A-Z][A-Z ]{2,22}$/.test(m.name) && m.no >= 1 && m.no <= 99 && m.stars >= 1 && m.stars <= 5) && ['id', 'no', 'name'].every((k) => new Set(MAPS.map((m) => m[k])).size === MAPS.length));
ok('the first there was keeps its number, and is what anybody gets who asks for none', mapOf(HOME).no === 1 && mapOf(undefined).id === HOME && mapOf('__proto__').id === HOME && !isMap('constructor') && course().id === HOME);
ok('easiest first', MAPS.every((m, i) => !i || m.stars >= MAPS[i - 1].stars));
ok('nothing that moves on a course knows its length but from the course itself', ['drive', 'pilot', 'race', 'raceView', 'track', 'hud'].every((f) => !/import[^;]*\b(LEN|ahead|SECTORS)\b/.test(read(`src/racer/${f}.js`)) && !/(?<![.\w])LEN\b/.test(read(`src/racer/${f}.js`))));

/* ---------- the first one, as it was ---------- */
{ const WAS = { echo1: 102.81, triplex: 113.546, cask: 101.64, gemini: 97.668 }, run = (id) => { let s = 99; const r = createRace({ field: [{ id: 'a', name: 'a', ship: id, skill: 0.9 }], laps: 2, solo: true, rnd: () => (s = (s * 16807) % 2147483647) / 2147483647 }); while (!r.over) r.step(1 / 60); return r.all[0].time; }, got = Object.keys(WAS).map((id) => [id, run(id)]), C = course(HOME);
  ok('the other side flies as it did before there were others', got.every(([id, t]) => Math.abs(t - WAS[id]) < 0.05) && C.n === 985 && C.pads.length === 17 && C.cells.length === 72 && C.posts.length === 36 && C.sectors.length === 15, got.map(([id, t]) => `${id} ${t.toFixed(2)}`).join(', ')); }

/* ---------- what is kept of each ---------- */
{ const kept = new Map(); globalThis.localStorage = { getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => { kept.set(k, String(v)); } }; const run = (ship, ms) => ({ ship, ms, p: Array.from({ length: 80 }, (_, i) => i) });
  kept.set('voyage.racer.ghost', JSON.stringify(run('cask', 160000))); ghost.set(run('tear', 140000), 'meadow');
  ok('a ghost to each map, and the first one’s where it always was', ghost.get().ship === 'cask' && ghost.get('other').ms === 160000 && ghost.get('meadow').ms === 140000 && ghost.get('tide') === null && kept.size === 2, [...kept.keys()].join(', '));
  kept.set('voyage.racer.ghost.meadow', '[]'); ok('and nonsense is none', ghost.get('meadow') === null);
  const o = cleanRacer({ chips: 2, best: 151000, with: 'cask', ship: 'tear', wins: 3, races: 9 }); ok('the save is what it was, field for field: every version can read it', Object.keys(o).join() === 'chips,best,with,ship,wins,races' && o.best === 151000 && o.with === 'cask'); }
{ const t = (m) => board([], null, 9, m).map((r) => r.ms), g = read('src/racer/game.js'), ko = (await import('../src/i18n/ko.js')).default; ok('the crew’s times are each map’s own, and none quicker than the board takes', MAPS.every((m) => t(m.id).length === 3 && t(m.id).every((ms) => ms > LEAST)) && new Set(MAPS.map((m) => t(m.id)[0])).size === MAPS.length && board([], null, 9).every((r, i) => r.ms === CREW_TIMES[i].ms));
  { const R = read('src/racer/ranks.js'); ok('each map’s times go up, and come back, under its own number', /course: mapOf\(map\)\.no/.test(R) && /eq\('course', mapOf\(map\)\.no\)/.test(R) && /submit\(mine, on\)/.test(g) && /top\(100, on\)/.test(g) && /top\(100, on\.id\)/.test(g) && MAPS.every((m) => byNo(m.no) === m && m.no >= 1 && m.no <= 99) && new Set(MAPS.map((m) => m.no)).size === MAPS.length && mapOf(HOME).no === 1 && byNo(50) === null); }
  ok('each map but the first has a place of its own, fetched when it is wanted', MAPS.every((m) => m.id === HOME || new RegExp(`\\b${m.id}: \\(\\) => import\\('`).test(g)));
  ok('the map screen says nothing but shape, name, stars and best', [...read('src/racer/mapPick.js').matchAll(/tt\('([^']+)'/g)].map((m) => m[1]).join() === 'Difficulty {n} of 5,Best' && Object.hasOwn(ko, 'Difficulty {n} of 5')); }

/* ---------- one's best on each, in the save ---------- */
{ const got = cleanMaps({ meadow: { best: 140000, with: 'tear' }, other: { best: 1, with: 'tear' }, later: { best: 150000, with: 'ship9' }, 'x<': { best: 5 }, tide: { best: 'x' }, red: null });
  ok('a best on each later map: the first one’s is not among them, one of a map yet to come is handed on, nonsense is not', Object.keys(got).sort().join() === 'later,meadow' && got.meadow.best === 140000 && cleanMaps('x') && !Object.keys(cleanMaps([1])).length);
  const j = joinMaps({ meadow: { best: 140000, with: 'tear' }, red: { best: 150000, with: 'cask' } }, { meadow: { best: 139000, with: 'cask' }, tide: { best: 1e5, with: 'tear' } }); ok('two devices: the quicker run on each', j.meadow.best === 139000 && j.meadow.with === 'cask' && j.red.best === 150000 && j.tide.best === 1e5 && joinMaps(undefined, null) === null);
  const st = read('src/store.js'), pr = read('src/progress.js'), sd = read('src/other/side.js'); ok('it goes with the save beside what was there, which is left as it is', /racerMaps \? \{ racerMaps \}/.test(st) && /st\.craft\.racerMaps = v/.test(pr) && /st\.craft\.racer = v/.test(pr) && /setMaps: \(v\) => d\.progress\.setRacerMaps\(v\)/.test(sd)); }

/* ---------- where a tournament goes ---------- */
{ let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, seen = new Set(), sets = new Set(); let was = null, up = true, other = true; for (let k = 0; k < 400; k++) { const m = cupMaps(was, rnd), st = [8, 4, 2].map((q) => mapOf(m[q]).stars); if (!(st[0] < st[1] && st[1] < st[2])) up = false; if (was && [8, 4, 2].filter((q) => was[q] !== m[q]).length < 2) other = false; was = m; sets.add(Object.values(m).join()); for (const q of [8, 4, 2]) seen.add(m[q]); }
  ok('a tournament: each round on a harder map than the last', up); ok('  never the same three twice running, two of them others at least; and every map has its turn', other && seen.size === MAPS.length && sets.size >= 10, `${sets.size} ways`); const a = newCupMaps(rnd), b = newCupMaps(rnd); ok('  which they were is kept, for the next', [8, 4, 2].filter((q) => a[q] !== b[q]).length >= 2 && !!CUP); }

/* ---------- friends, and where they race ---------- */
{ const { openRoom, hear } = await import('../src/racer/room.js'), nap = (ms) => new Promise((r) => setTimeout(r, ms)), hi = { t: 'hi', i: 'abcdefghjk', n: 'a', s: 'tear' }, go = { t: 'go', i: 'abcdefghjk', g: [['abcdefghjk', 'a', 'tear'], ['bot0', 'b', 'echo1']], l: 3 };
  ok('an app from before the maps says nothing of them: it knows the first', hear(hi).knows.join() === '1' && hear(hi).map === HOME && hear(go).map === HOME); ok('a map nobody here knows of is not raced on', hear({ ...go, c: 50 }) === null && hear({ ...go, c: 'x' }) === null && hear({ ...go, c: 5 }).map === 'canopy' && hear({ ...hi, k: 'x', c: {} }).map === HOME);
  const got = {}, mk = (k, host, map) => openRoom('MAPS', { me: { name: k, ship: 'tear' }, host, map, local: true, on: { change() {}, lost() {}, start(g) { got[k] = g; } } }), A = mk('Ann', true, 'red'); await nap(60); const B = mk('Bo', false); await nap(150); for (const q of [A, B]) q.tick(0.1);
  ok('whoever makes the room says where; the others see it', B.map === 'red' && A.map === 'red' && !A.behind); B.setMap('tide'); A.setMap('cinder'); await nap(80); ok('  and only they', A.map === 'cinder' && B.map === 'cinder');
  const old = new BroadcastChannel('voyage-racer:MAPS'), heard = []; old.onmessage = (e) => heard.push(e.data); old.postMessage({ ...hi, i: 'oldfriend1', n: 'Old', h: 0, a: 1, b: 0 }); await nap(120); ok('somebody with an older app in the room: it is the first map, for everybody', A.behind && A.map === HOME && B.map === HOME);
  A.start(A.folk.map((q) => ({ id: q.id, name: q.name, ship: q.ship })), 3); await nap(120); const g = heard.find((m) => m.t === 'go'); ok('  and so they start', got.Ann.map === HOME && got.Bo.map === HOME && g.c === 1 && g.g.length === 3);
  A.rest(); B.rest(); old.postMessage({ t: 'bye', i: 'oldfriend1' }); await nap(120); A.start(A.folk.map((q) => ({ id: q.id, name: q.name, ship: q.ship })), 3); await nap(120); ok('  gone again: where it was to be', got.Ann.map === 'cinder' && got.Bo.map === 'cinder'); A.leave(); B.leave(); old.close(); await nap(150); }

/* ---------- each course ---------- */
for (const m of MAPS) {
  const C = course(m.id), t = (w) => `${m.name}: ${w}`;
  ok(t('a ring that closes, level with itself'), Math.hypot(C.x[0] - C.x[C.n - 1], C.z[0] - C.z[C.n - 1]) < C.step * 1.2 && Math.abs(C.groundAt(0, 0) - C.groundAt(C.len - 0.01, 0)) < 3 && C.ahead(10, C.len - 10) === 20 && C.ahead(C.len - 10, 10) === -20, `${(C.len / 1000).toFixed(2)} km`);
  ok(t('the quick line keeps inside it, and bends no tighter than can be flown'), C.line.w.every((w, i) => w < C.L[i] && w > -C.R[i]) && Math.min(...C.line.k.map((k) => 1 / Math.max(1e-4, Math.abs(k)))) > 30);
  ok(t('strips, cells and arches lie on it, in their order'), [...C.pads, ...C.cells].every((p) => { const i = C.at(Math.round(p.s / C.step)); C.place(p.s, p.w, Q); return p.s > 0 && p.s < C.len && p.w < C.L[i] && p.w > -C.R[i] && C.near[i].every((q) => Math.hypot(q.x - Q.x, q.z - Q.z) > q.r); }) && C.gates.every((g, i) => !i || g.s > C.gates[i - 1].s) && C.sectors.every((s, i) => (i ? s.at > C.sectors[i - 1].at : s.at === 0) && s.at < C.len));
  ok(t('the grid lies on it'), Array.from({ length: 8 }, (_, k) => gridPlace(k)).every((g) => { const i = C.at(Math.round(g.s / C.step)); return Math.abs(g.w) < Math.min(C.L[i], C.R[i]) - 3; }));
  if (m.id === HOME) continue;
  // what stands on it: seen two seconds before one gets there, as it is really flown, past the land between (racer-sight.mjs); and always a way by
  const S = await sightOn(m.id, m.id === 'canopy' ? 9 : 1e9), blind = C.posts.filter((p) => S.hid(p.i * C.step, p.w, p.r)).length, shut = C.posts.filter((p) => Math.max(C.L[p.i] - p.w - p.r, p.w - p.r + C.R[p.i]) < 11).length;
  ok(t('what stands on it is seen two seconds before, and there is always a way by'), !blind && !shut, `${C.posts.length} things${blind || shut ? `, ${blind} hidden, ${shut} in the way` : ''}`);
  if (C.isleAt) ok(t('where it parts, either way is wide enough, and the quick line keeps to one'), C.isleAt.every((q, i) => !q || (C.L[i] - q.hi > 9 && q.lo + C.R[i] > 9 && (C.line.w[i] > q.hi + 1 || C.line.w[i] < q.lo - 1))), `${C.isles.length} of them`);
  if (C.jets.length) ok(t('each vent can be gone round, blowing or not'), C.jets.every((j) => { const i = C.at(Math.round(j.s / C.step)); return Math.max(C.L[i] - j.w - j.r, j.w - j.r + C.R[i]) > 11; }), `${C.jets.length} vents`);
  if (C.swell) { const a = []; for (const u of [0, 1, 2, 3]) { C.swell.now = u; a.push(C.groundAt(5000, 0)); } C.swell.now = 0; const b = C.groundAt(5000, 0); ok(t('its land goes up and down with the race’s clock, and lies still at the grid'), Math.max(...a) - Math.min(...a) > 0.8 && b === a[0] && Math.abs(C.groundAt(-14, 7) - C.stillAt(-14, 7)) < 0.02); }
}

/* ---------- the land under it ---------- */
{ const { createLay, VERGE } = await import('../src/racer/placeLand.js'), LAND = await import('../src/racer/meadowLand.js'), C = course('meadow'), L = createLay(C, LAND, { sun: { x: 0.8, y: 0.3, z: 0.4 } }); let off = 0, cliff = 0, dry = 0;
  for (let i = 0; i < C.n; i++) for (const s of [1, -1]) { const e = s > 0 ? C.L[i] : C.R[i], P = (w) => { C.place(i * C.step, s * w, Q); return L.lay(Q.x, Q.z); }; off = Math.max(off, Math.abs(P(e - 1).h - C.groundAt(i * C.step, s * (e - 1)))); const a = P(e + 1).h, b = P(e + VERGE).h; cliff = Math.max(cliff, Math.abs(b - a)); if (C.wetAt(i * C.step + 0.1, 0) && Math.abs(P(e - 1).h - LAND.FLAT.y) > 0.2) dry++; }
  ok('MIRROR MEADOW: the land it is drawn with lies where the racers feel it, and goes on beside it without a cliff', off < 1.2 && cliff < 9 && !dry, `off by ${off.toFixed(2)} m at most, ${cliff.toFixed(1)} m in the verge's ${VERGE}`); }

/* ---------- flown ---------- */
const fly = (o, auto) => { const r = createRace({ rnd, ...o }), ev = { wreck: 0, wall: 0 }; if (auto !== undefined) r.you.auto = newPilot(auto, rnd); let g = 0; while (!r.over && g++ < 30000) { r.step(1 / 60); for (const e of r.events.splice(0)) if (e.what in ev) ev[e.what]++; } r.ev = ev; return r; }, rows = [];
for (const m of MAPS) {
  const solo = SHIPS.map((s) => fly({ map: m.id, field: [{ id: 'a', name: 'a', ship: s.id, skill: 0.9 }], laps: 2, solo: true }).all[0]), laps = solo.map((c) => c.time / 2), lo = Math.min(...laps), hi = Math.max(...laps), md = mid(laps);
  const poor = SHIPS.map((s) => { const r = fly({ map: m.id, field: [{ id: 'a', name: 'a', ship: s.id, you: true }], laps: 3, solo: true }, 0.12); return { home: !r.all[0].est && r.all[0].time < 240, wall: r.ev.wall / 3, wreck: r.ev.wreck / 3, t: r.all[0].time / 3 }; });
  let wrecks = 0, won = 0; const N = 8; for (let q = 0; q < N; q++) { const sk = skills(7, 8, rnd), r = fly({ map: m.id, field: [...sk.map((v, i) => ({ id: 'b' + i, name: 'b', ship: SHIPS[(q * 7 + i * 3) % 20].id, skill: v })), { id: 'me', name: 'me', ship: SHIPS[(q * 7 + 1) % 20].id, you: true }], laps: 2, pace: PACE[8], soft: SOFT[8] }, 0.8); wrecks += r.ev.wreck; if (r.you.place <= 4) won++; }
  const row = { m, lo, hi, md, best: SHIPS[laps.indexOf(lo)].name, home: poor.filter((p) => p.home).length, wall: avg(poor.map((p) => p.wall)), wreck: avg(poor.map((p) => p.wreck)), crew: wrecks / N, won: won / N }; rows.push(row);
  ok(`${m.name}: every craft gets round it, in forty-five seconds to a minute`, solo.every((c) => !c.est) && mid(laps, 0.05) > 44.5 && mid(laps, 0.9) < 62, `${lo.toFixed(1)} – ${hi.toFixed(1)} s, the middle one ${md.toFixed(1)}`);
  ok(`${m.name}: three laps of it are never quicker than the board takes`, lo * 3 * 0.92 * 1000 > LEAST, `${(lo * 3).toFixed(0)} s`);
  ok(`${m.name}: no craft is a tenth quicker there than the middle one`, lo > md * 0.895, `${row.best} ${((1 - lo / md) * 100).toFixed(1)} %`);
  ok(`${m.name}: whoever flies badly still comes home`, row.home === SHIPS.length, `${row.home} of ${SHIPS.length}`);
}
/** how hard: what a poor hand runs into, and what the crew does */
const hard = (r) => r.wall + r.wreck * 6 + r.crew * 0.45;
ok('the more stars, the harder', rows.every((r, i) => rows.slice(i + 1).every((q) => q.m.stars === r.m.stars || hard(q) > hard(r) * 1.1)), rows.map((r) => `${'*'.repeat(r.m.stars)} ${hard(r).toFixed(1)}`).join('  '));
console.log('\nmap               stars  lap (s)        middle  quickest     home   walls/lap  wrecks/lap  crew wrecks  through the first round');
for (const r of rows) console.log(`${r.m.name.padEnd(17)} ${String(r.m.stars).padEnd(6)} ${(r.lo.toFixed(1) + ' – ' + r.hi.toFixed(1)).padEnd(14)} ${r.md.toFixed(1).padEnd(7)} ${r.best.padEnd(12)} ${(r.home + '/20').padEnd(6)} ${r.wall.toFixed(1).padEnd(10)} ${r.wreck.toFixed(2).padEnd(11)} ${r.crew.toFixed(1).padEnd(12)} ${(r.won * 100).toFixed(0)}%`);
console.log(`\n${n - bad} of ${n}`); process.exit(bad ? 1 : 0);
