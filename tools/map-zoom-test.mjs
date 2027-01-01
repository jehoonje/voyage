// Headless checks for how far the map draws back (src/map.js), on a stand-in page and canvas:
// a small charted patch keeps the old limit, ground charted far apart can be zoomed out until all of it fits on
// one screen (and no further than that, unless the floor stops it first), and a far-out frame draws your charted
// ground in a few blocks and stays quick.
//
//   node tools/map-zoom-test.mjs

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

/* ---------- a stand-in page: elements that take listeners, a canvas that counts what it is asked to draw ---------- */
const W = 390, H = 844;
const draws = { rects: [], n: 0 };
const ctx2d = new Proxy({}, {
  get(t, k) {
    if (k === 'fillRect') return (x, y, w, h) => { draws.n++; draws.rects.push([x, y, w, h]); };
    if (k === 'measureText') return (s) => ({ width: String(s).length * 6 });
    if (k === 'createPattern') return () => ({});
    if (k in t) return t[k];
    return () => {};
  },
  set(t, k, v) { t[k] = v; return true; },
});
const els = new Map();
const el = (id) => {
  if (!els.has(id)) {
    const L = {};
    els.set(id, {
      id, hidden: true, setAttribute() {}, replaceChildren() {}, innerHTML: '', textContent: '', clientWidth: W, clientHeight: H, width: 0, height: 0, L,
      addEventListener: (type, f) => { (L[type] ||= []).push(f); },
      getContext: () => ctx2d, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }),
    });
  }
  return els.get(id);
};
let rafQ = [];
globalThis.document = {
  getElementById: el, body: { classList: { toggle() {} } },
  createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }),
};
globalThis.devicePixelRatio = 2;
globalThis.requestAnimationFrame = (f) => { rafQ.push(f); return rafQ.length; };
globalThis.addEventListener = () => {};
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { createMap } = await import('../src/map.js'); // (after the stand-in page: some modules reach for it as they load)
const { CELL } = await import('../src/progress.js');
const flush = () => { const q = rafQ; rafQ = []; q.forEach((f) => f(0)); };
const press = (id, times = 1) => { for (let k = 0; k < times; k++) el(id).L.click.forEach((f) => f()); };

/* ---------- a player with some ground behind them ---------- */
const st = { cells: new Set(), regions: new Set(), biomes: new Set(), mines: new Set(), ruins: new Set(), spotted: new Set(), visited: new Set() };
const progress = { state: st, areaKm2: () => (st.cells.size * CELL * CELL) / 1e6 };
const player = { x: 0, z: 0, face: 0 };
const patch = (ci, cj, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) st.cells.add(ci + i + ',' + (cj + j)); };
patch(0, 0, 20);
const map = createMap(progress, () => player, {});
// the map's zoom is closed over: read it off the cell squares it draws (a cell is zoom pixels wide, plus 0.6)
const zoomNow = () => { draws.rects.length = 0; map.request(); flush(); const c = draws.rects.filter((r) => r[2] === r[3] && r[2] < 60); return c.length ? c[c.length - 1][2] - 0.6 : NaN; };

map.toggle(); flush();
{
  press('zout', 40);
  const z = zoomNow();
  ok('a small patch keeps the old limit (1.5 px a cell)', Math.abs(z - 1.5) < 1e-6, `zoom ${z.toFixed(3)}`);
}

/* ---------- ground charted far apart: out until it all fits ---------- */
patch(2500, -1800, 6); // 40 km east, 29 km north
patch(-900, 1200, 4);
{
  press('zout', 40);
  draws.rects.length = 0; map.request(); flush();
  // every block the map drew lies on the screen, and between them they reach both far patches
  const sq = draws.rects.filter((r) => r[2] === r[3] && r[2] < 60);
  const z = sq.length ? sq[0][2] - 0.6 : NaN; // a block: step cells × zoom
  // (at the old limit of 1.5 px a cell the east patch would sit some 3700 px off the screen: seeing it means the map drew back)
  const onScreen = sq.every((r) => r[0] >= -2 && r[1] >= -2 && r[0] <= W + 2 && r[1] <= H + 2);
  ok('far out, the ground is drawn in blocks big enough to see', sq.length > 0 && z >= 1.9 && z < 4, `${sq.length} blocks, ${z.toFixed(2)} px each`);
  ok('every charted block it draws is on the screen', onScreen);
  // the map looks at where you stand (0, 0): the east patch lies right and up of it, the west one left and down
  const has = (f) => sq.some((r) => f(r[0] - W / 2, r[1] - H / 2));
  ok('the far patches are drawn too (it reaches both)', has((x, y) => x > 100 && y < -80) && has((x, y) => x < -30 && y > 40),
    `x ${Math.min(...sq.map((r) => r[0])) | 0}…${Math.max(...sq.map((r) => r[0])) | 0}, y ${Math.min(...sq.map((r) => r[1])) | 0}…${Math.max(...sq.map((r) => r[1])) | 0}`);
  ok('far out, a few blocks rather than every cell', sq.length < st.cells.size / 4, `${sq.length} blocks for ${st.cells.size} cells`);
  const t0 = performance.now();
  for (let k = 0; k < 20; k++) { map.request(); flush(); }
  const ms = (performance.now() - t0) / 20;
  ok('a far-out frame stays quick', ms < 40, `${ms.toFixed(1)} ms a frame`);
  press('zin', 20);
  const zi = zoomNow();
  ok('and it zooms back in to the old closest', Math.abs(zi - 24) < 1e-6, `zoom ${zi.toFixed(2)}`);
}

/* ---------- no further out than the floor ---------- */
patch(400000, 0, 1); // 6400 km away: more than any screen should take in
{
  press('zout', 80);
  draws.rects.length = 0; map.request(); flush();
  const t0 = performance.now();
  for (let k = 0; k < 10; k++) { map.request(); flush(); }
  const ms = (performance.now() - t0) / 10;
  ok('a far-flung cell stops at the floor and the frame stays quick', ms < 60, `${ms.toFixed(1)} ms a frame`);
}

/* ---------- the one ❗ to go to: fast to its place, however the map is moved (jehoon, Dec 31) ---------- */
{
  const said = []; let head = null, sheet = null;
  const pen = new Proxy({}, { get: (t, k) => (k === 'fillText' ? (s, x, y) => said.push([s, x, y]) : k === 'clearRect' ? () => { said.length = 0; } : k === 'measureText' ? (s) => ({ width: String(s).length * 6 }) : k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  document.createElement = () => ({ width: 0, height: 0, setAttribute() {}, getContext() { return this.id === 'mapGlow' ? pen : ctx2d; } });
  els.clear(); el('mapCv').after = (c) => { sheet = c; };
  const m = createMap(progress, () => player, { getHead: () => head }), cv = el('mapCv');
  const ev = (type, x, y, id = 1) => cv.L[type].forEach((f) => f({ type, pointerId: id, clientX: x, clientY: y }));
  const drag = (dx, dy) => { ev('pointerdown', 200, 400); ev('pointermove', 200 + dx, 400 + dy); ev('pointerup', 200 + dx, 400 + dy); flush(); }; // (one frame, and no more)
  const at = () => [said[0][1], said[0][2] - 28.5]; // (the label's middle, under the mark's)
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;
  head = { x: 10 * CELL, z: -20 * CELL, d: 360 };
  m.toggle(); flush();
  ok('the ❗ stands at its place', sheet && sheet.id === 'mapGlow' && near(at(), [W / 2 + 60, H / 2 - 120]), at().join());
  for (const [dx, dy] of [[0, 900], [0, -1800], [0, 900], [700, 0], [-1400, 0], [700, 0], [333, -777], [-333, 777]]) {
    const a = at(); drag(dx, dy); ok(`dragged ${dx}, ${dy}: it goes with the map in that same frame, off the screen too`, near(at(), [a[0] + dx, a[1] + dy]), at().map(Math.round).join());
  }
  const off = () => { const a = at(); return [a[0] - W / 2, a[1] - H / 2]; }, o = off();
  press('zin'); flush(); ok('the + button: with its place', near(off(), [o[0] * 1.5, o[1] * 1.5]));
  press('zout'); flush(); ok('the − button: with its place', near(off(), o));
  ev('pointerdown', 100, 400, 1); ev('pointerdown', 200, 400, 2); ev('pointermove', 300, 400, 2); flush(); ev('pointerup', 100, 400, 1); ev('pointerup', 300, 400, 2);
  ok('two fingers apart: with its place', near(off(), [o[0] * 2, o[1] * 2]));
  head = { x: 3000, z: 4000, d: 5000 }; m.toggle(); m.toggle(); flush();
  ok('a far one is where it is, not at the edge', near(off(), [3000 / CELL * 12, 4000 / CELL * 12]), at().map(Math.round).join());
  head = null; m.request(); flush(); ok('nothing to go to: no mark', said.length === 0);
}

console.log(failed ? `\n${failed} FAILED` : '\nall map zoom checks passed');
process.exit(failed ? 1 : 0);
