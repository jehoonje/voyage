// Can what stands on a map's course be seen in time (장애물이 미리 보이나)? Flown once round; two seconds before one gets to a thing, is there anything of the land
// between it and the eye? Used by racer-maps-test.mjs; and by hand, to find a better place for one that is hidden:   node tools/racer-sight.mjs red
globalThis.matchMedia ??= () => ({ matches: false }); globalThis.document ??= { addEventListener() {}, hidden: false }; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { course } = await import('../src/racer/course.js'), { createRace } = await import('../src/racer/race.js'), { createLay } = await import('../src/racer/placeLand.js');
export const AHEAD = 2; // s
/** id → { C, hid(s, w, r): does something hide a thing so big there, AHEAD s before }; shut: m outside the edge from where on nothing can be seen through (a jungle) */
export async function sightOn(id, shut = 1e9) {
  const C = course(id), land = await import(`../src/racer/${id}Land.js`), L = createLay(C, land, { sun: { x: 0.8, y: 0.3, z: 0.4 }, beside: C.beside }), way = [], r = createRace({ map: id, field: [{ id: 'a', name: 'a', ship: 'echo1', skill: 0.95 }], laps: 2, solo: true, rnd: () => 0.5 }), c = r.all[0];
  while (!r.over) { r.step(1 / 60); way.push([r.t, c.x, c.y, c.z, c.far]); } const Q = {};
  const hid = (s, w, big) => {
    const to = C.len + s, j = way.findIndex((q) => q[4] >= to); if (j < 0) return false; const k = Math.max(0, j - Math.round(AHEAD * 60)), [, x, y, z] = way[k]; C.place(s, w, Q); const top = C.stillAt(s, w) + big * 1.3, ex = x, ey = y + 2.6, ez = z, d = Math.hypot(Q.x - ex, Q.z - ez), m = Math.ceil(d / 6);
    for (let e = 2; e < m - 1; e++) { const u = e / m, o = L.lay(ex + (Q.x - ex) * u, ez + (Q.z - ez) * u); if (o.h > ey + (top - ey) * u || o.d < 900 && o.d > shut) return true; } return false;
  };
  return { C, hid };
}
if (process.argv[1].endsWith('racer-sight.mjs')) {
  const id = process.argv[2], { C, hid } = await sightOn(id, +(process.argv[3] || 1e9)), line = await import(`../src/racer/${id}Line.js`), B = {};
  for (const [q, p] of C.posts.entries()) { const s = p.i * C.step; if (!hid(s, p.w, p.r)) continue; let best = null; for (let e = 1; e < 60 && !best; e++) for (const g of [-e, e]) { const i = C.at(p.i + g * 2), t = i * C.step; if (C.posts.some((o, k) => k !== q && Math.abs(C.ahead(o.i * C.step, t)) < 90) || C.isleAt?.[i] || C.jets.some((j) => Math.abs(C.ahead(j.s, t)) < 60)) continue; for (const sd of [Math.sign(p.w), -Math.sign(p.w)]) { const w = sd * ((sd > 0 ? C.L[i] : C.R[i]) * (line.EDGE ?? 1)); if (Math.abs(C.line.w[i] - w) < 7 || hid(t, w, p.r)) continue; C.place(t, 0, B); best = [Math.round(B.x), Math.round(B.z), sd]; break; } if (best) break; }
    console.log(q, JSON.stringify(line.ROCKS[q]), '->', JSON.stringify(best)); }
}
