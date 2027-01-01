// ECHO RACER's maps (src/racer/maps.js), without a screen: each course is one that can be flown, what stands on it can be seen in time and got
// round, and the more stars a map has the harder it is, measured by flying it. Prints the measures as a table.   node tools/racer-maps-test.mjs
import { readFileSync } from 'node:fs';
const { MAPS, HOME, mapOf, isMap } = await import('../src/racer/maps.js');
const { course, gridPlace } = await import('../src/racer/course.js');
const { createRace } = await import('../src/racer/race.js');
const { newPilot } = await import('../src/racer/pilot.js');
const { SHIPS } = await import('../src/racer/ships.js');
const { skills, PACE, SOFT } = await import('../src/racer/save.js');
const { LEAST } = await import('../src/racer/ranks.js');
let n = 0, bad = 0; const ok = (w, c, x = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${w}${x !== '' ? '  ' + x : ''}`); }, read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let seed = 41; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, mid = (a, q = 0.5) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * q)], avg = (a) => a.reduce((x, y) => x + y, 0) / a.length, Q = {};

/* ---------- the list of them ---------- */
ok('each map has an id, a number and a name of its own, in English', MAPS.every((m) => /^[a-z]{3,10}$/.test(m.id) && /^[A-Z][A-Z ]{2,22}$/.test(m.name) && m.no >= 1 && m.no <= 99 && m.stars >= 1 && m.stars <= 5) && ['id', 'no', 'name'].every((k) => new Set(MAPS.map((m) => m[k])).size === MAPS.length));
ok('the first there was keeps its number, and is what anybody gets who asks for none', mapOf(HOME).no === 1 && mapOf(undefined).id === HOME && mapOf('__proto__').id === HOME && !isMap('constructor') && course().id === HOME);
ok('easiest first', MAPS.every((m, i) => !i || m.stars >= MAPS[i - 1].stars));
ok('nothing that moves on a course knows its length but from the course itself', ['drive', 'pilot', 'race', 'raceView', 'track', 'hud'].every((f) => !/import[^;]*\b(LEN|ahead|SECTORS)\b/.test(read(`src/racer/${f}.js`)) && !/(?<![.\w])LEN\b/.test(read(`src/racer/${f}.js`))));

/* ---------- the first one, as it was ---------- */
{ const run = (id) => { let s = 99; const r = createRace({ field: [{ id: 'a', name: 'a', ship: id, skill: 0.9 }], laps: 2, solo: true, rnd: () => (s = (s * 16807) % 2147483647) / 2147483647 }); while (!r.over) r.step(1 / 60); return r.all[0].time; };
  const a = run('echo1'), C = course(HOME); ok('the other side flies as it did before there were others', Math.abs(a - 102.81) < 0.05 && C.n === 985 && C.pads.length === 17 && C.cells.length === 72 && C.posts.length === 36, `${a.toFixed(3)} s, ${C.n} samples, ${C.pads.length} + ${C.cells.length}, ${C.posts.length}`); }

/* ---------- each course ---------- */
for (const m of MAPS) {
  const C = course(m.id), t = (w) => `${m.name}: ${w}`;
  ok(t('a ring that closes, level with itself'), Math.hypot(C.x[0] - C.x[C.n - 1], C.z[0] - C.z[C.n - 1]) < C.step * 1.2 && Math.abs(C.groundAt(0, 0) - C.groundAt(C.len - 0.01, 0)) < 3 && C.ahead(10, C.len - 10) === 20 && C.ahead(C.len - 10, 10) === -20, `${(C.len / 1000).toFixed(2)} km`);
  ok(t('the quick line keeps inside it, and bends no tighter than can be flown'), C.line.w.every((w, i) => w < C.L[i] && w > -C.R[i]) && Math.min(...C.line.k.map((k) => 1 / Math.max(1e-4, Math.abs(k)))) > 30);
  ok(t('strips, cells and arches lie on it, in their order'), [...C.pads, ...C.cells].every((p) => { const i = C.at(Math.round(p.s / C.step)); C.place(p.s, p.w, Q); return p.s > 0 && p.s < C.len && p.w < C.L[i] && p.w > -C.R[i] && C.near[i].every((q) => Math.hypot(q.x - Q.x, q.z - Q.z) > q.r); }) && C.gates.every((g, i) => !i || g.s > C.gates[i - 1].s) && C.sectors.every((s, i) => (i ? s.at > C.sectors[i - 1].at : s.at === 0) && s.at < C.len));
  ok(t('the grid lies on it'), Array.from({ length: 8 }, (_, k) => gridPlace(k)).every((g) => { const i = C.at(Math.round(g.s / C.step)); return Math.abs(g.w) < Math.min(C.L[i], C.R[i]) - 3; }));
  if (m.id === HOME) continue;
  // what stands on it: seen two seconds off at the speed one goes there, over the ground between; and always a way by
  let blind = 0, shut = 0; for (const p of C.posts) { const s = p.i * C.step, d = 2 * 165, eye = C.groundAt(s - d, 0) + 4.6, top = C.groundAt(s, p.w) + p.r * 1.6; for (let u = 0.05; u < 0.97; u += 0.03) if (C.groundAt(s - d * (1 - u), p.w * u) > eye + (top - eye) * u) { blind++; break; } if (Math.max(C.L[p.i] - p.w - p.r, p.w - p.r + C.R[p.i]) < 11) shut++; }
  ok(t('what stands on it is seen two seconds before, and there is always a way by'), !blind && !shut, `${C.posts.length} things`);
}

/* ---------- flown ---------- */
const fly = (o, auto) => { const r = createRace({ rnd, ...o }), ev = { wreck: 0, wall: 0 }; if (auto !== undefined) r.you.auto = newPilot(auto, rnd); let g = 0; while (!r.over && g++ < 30000) { r.step(1 / 60); for (const e of r.events.splice(0)) if (e.what in ev) ev[e.what]++; } r.ev = ev; return r; }, rows = [];
for (const m of MAPS) {
  const solo = SHIPS.map((s) => fly({ map: m.id, field: [{ id: 'a', name: 'a', ship: s.id, skill: 0.9 }], laps: 2, solo: true }).all[0]), laps = solo.map((c) => c.time / 2), lo = Math.min(...laps), hi = Math.max(...laps), md = mid(laps);
  const poor = SHIPS.map((s) => { const r = fly({ map: m.id, field: [{ id: 'a', name: 'a', ship: s.id, you: true }], laps: 3, solo: true }, 0.12); return { home: !r.all[0].est && r.all[0].time < 240, wall: r.ev.wall / 3, wreck: r.ev.wreck / 3, t: r.all[0].time / 3 }; });
  let wrecks = 0, won = 0; const N = 8; for (let q = 0; q < N; q++) { const sk = skills(7, 8, rnd), r = fly({ map: m.id, field: [...sk.map((v, i) => ({ id: 'b' + i, name: 'b', ship: SHIPS[(q * 7 + i * 3) % 20].id, skill: v })), { id: 'me', name: 'me', ship: SHIPS[(q * 7 + 1) % 20].id, you: true }], laps: 2, pace: PACE[8], soft: SOFT[8] }, 0.8); wrecks += r.ev.wreck; if (r.you.place <= 4) won++; }
  const row = { m, lo, hi, md, best: SHIPS[laps.indexOf(lo)].name, home: poor.filter((p) => p.home).length, wall: avg(poor.map((p) => p.wall)), wreck: avg(poor.map((p) => p.wreck)), crew: wrecks / N, won: won / N }; rows.push(row);
  ok(`${m.name}: every craft gets round it, in forty-five seconds to a minute`, solo.every((c) => !c.est) && mid(laps, 0.05) > (m.id === HOME ? 44 : 45) && mid(laps, 0.9) < 62, `${lo.toFixed(1)} – ${hi.toFixed(1)} s, the middle one ${md.toFixed(1)}`);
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
