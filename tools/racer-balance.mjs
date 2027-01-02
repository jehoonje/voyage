// How the maps and the craft weigh against each other (밸런스 표): everything flown by the crew's own pilot, on and on.
//   node tools/racer-balance.mjs maps [runs]     each map: who comes home, laps, wrecks, the craft that is quickest on it
//   node tools/racer-balance.mjs cup [cups] [old]  tournaments: how often each craft gets through and wins (old: all three rounds on the first map)
globalThis.matchMedia ??= () => ({ matches: false });
const B = '../src/racer/', { createRace } = await import(B + 'race.js'), { newPilot } = await import(B + 'pilot.js'), { SHIPS } = await import(B + 'ships.js'), { skills, PACE, SOFT, LAPS } = await import(B + 'save.js'), { MAPS, HOME, cupMaps } = await import(B + 'maps.js');
let seed = 4711; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, avg = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), pad = (v, n) => String(v).padStart(n), [, , what = 'maps', many, old] = process.argv;
function fly(o, skill) { const r = createRace({ rnd, ...o }); r.ev = { wreck: 0, wall: 0, rock: 0, stem: 0, jet: 0 }; if (skill !== undefined) r.you.auto = newPilot(skill, rnd); let g = 0; while (!r.over && g++ < 40000) { r.step(1 / 60); for (const e of r.events.splice(0)) if (e.what in r.ev) r.ev[e.what]++; } return r; }
if (what === 'maps') {
  const N = Number(many) || 3; console.log('map             stars  home   lap: quickest  median  slowest   wrecks/race (8 craft)   quickest craft');
  for (const m of MAPS) {
    const laps = SHIPS.map((s) => avg(Array.from({ length: N }, () => fly({ map: m.id, field: [{ id: 'a', name: 'a', ship: s.id, skill: 0.9 }], laps: 2, solo: true }).all[0].time / 2))), md = laps.slice().sort((a, b) => a - b), lo = md[0];
    let wr = 0, home = 0, all = 0; for (let q = 0; q < N * 4; q++) { const sk = skills(7, 8, rnd), r = fly({ map: m.id, field: [...sk.map((v, i) => ({ id: 'b' + i, name: 'b', ship: SHIPS[(q * 7 + i * 3) % 20].id, skill: v })), { id: 'me', name: 'me', ship: SHIPS[(q * 7 + 1) % 20].id, you: true }], laps: 2, pace: PACE[8], soft: SOFT[8] }, 0.7); wr += r.ev.wreck; for (const c of r.all) { all++; if (c.done && c.time < 400) home++; } }
    console.log(m.name.padEnd(16), pad(m.stars, 4), pad(((home / all) * 100).toFixed(0) + '%', 6), pad(lo.toFixed(1), 14), pad(md[10].toFixed(1), 7), pad(md[19].toFixed(1), 8), pad((wr / (N * 4)).toFixed(1), 15), ' '.repeat(12), SHIPS[laps.indexOf(lo)].name, `(-${((1 - lo / md[10]) * 100).toFixed(1)}%)`);
  }
} else {
  const N = Number(many) || 4, by = SHIPS.map((s) => ({ s, t8: 0, t4: 0, won: 0 })); let last = null; const at = {};
  for (let q = 0; q < N; q++) for (const b of by) {
    const where = old ? { 8: HOME, 4: HOME, 2: HOME } : (last = cupMaps(last, rnd)), sk = skills(7, 8, rnd), rest = SHIPS.filter((s) => s !== b.s).sort(() => rnd() - 0.5); let size = 8, left = [{ id: 'me', name: 'me', ship: b.s.id, you: true }, ...sk.map((f, i) => ({ id: 'bot' + i, name: 'b', ship: rest[i].id, form: f }))];
    for (;;) { const s2 = skills(size - 1, size, rnd); let i = 0; const r = fly({ map: where[size], field: left.map((w) => ({ ...w, skill: w.you ? undefined : Math.max(0.2, Math.min(0.98, (w.form + s2[i++]) / 2 + 0.06)) })), laps: LAPS[size], pace: PACE[size], soft: SOFT[size] }, 0.85), p = r.you.place, k = (at[where[size] + ' ' + size] ??= [0, 0]), ok = p <= size / 2; k[1]++; if (ok) k[0]++; if (!ok) break; if (size === 8) b.t8++; else if (size === 4) b.t4++; else { b.won++; break; } left = r.order.slice(0, size / 2).map((c) => left.find((w) => w.id === c.id)); size /= 2; }
  }
  const pc = (v) => pad(((v / N) * 100).toFixed(0) + '%', 7); console.log('craft              to the semifinal  to the final   wins'); for (const b of by.sort((x, y) => y.won - x.won || y.t4 - x.t4)) console.log(b.s.name.padEnd(18), pc(b.t8), ' '.repeat(8), pc(b.t4), pc(b.won));
  const T = N * 20; console.log('all', ((by.reduce((a, b) => a + b.t8, 0) / T) * 100).toFixed(0) + '%', ((by.reduce((a, b) => a + b.t4, 0) / T) * 100).toFixed(0) + '%', ((by.reduce((a, b) => a + b.won, 0) / T) * 100).toFixed(0) + '%'); for (const k of Object.keys(at).sort((a, b) => b.split(' ')[1] - a.split(' ')[1])) console.log('  ', k.padEnd(10), ((at[k][0] / at[k][1]) * 100).toFixed(0) + '%', `of ${at[k][1]}`);
}
