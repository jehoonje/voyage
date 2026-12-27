// The timber bridges by the starting plazas, and the land made ready for them (광장 옆 계곡의 나무다리와 그 길). Rivers and
// dry gorges cut the ground right beside each plaza, and what lies over them (an old mine, a treehouse, somebody waiting)
// was a long swim or a climb away. Each valley has a broad bridge now, flush with the ground at both ends: wide enough to
// walk without looking down, and for the rides. A trodden path runs to it from the plaza's fire, and on to what is there.
//
// Here is only what the land needs of them: where they stand, the level ground at their ends, and the paths. Pure functions
// of (x, z), the same for every player (world.js; bankWays.js has the ways up out of the valleys). The bridges
// themselves: bridgeSites.js, timberBridge.js, bridges.js.
import { vnoise, clamp, mix, sstep } from './noise.js';

/** [x, z of the A end (the plaza's side), the ground's height there, the same of the B end, how far its middle rises (m)] */
export const TIMBER = [
  [-522, -275.5, 16.9, -545, -295, 22.6, 0.9],   // the dry gorge by the plaza at (-484, -271): over to the old mine
  [-627, -273.5, 27.9, -653, -258.5, 26.9, 0.5], // … and further along it, by the treehouse
  [157, 645.5, 20.6, 168, 678.5, 22.2, 0.7],     // the river south of the plaza at (197, 556)
  [261.2, 763.8, 21.4, 240.8, 772.2, 21.5, 0.5], // … and where it bends away south
  [-446, 360, 24.7, -493, 392.5, 24.6, 1], // the river west of the plaza at (-354, 428)
  [-165.7, 586, 18.5, -130.3, 632, 22.2, 1.1],   // … and the one south-east of it
  [534, -400, 1.5, 580, -412, 1.4, 2.6],         // the broad river east of the plaza at (478, -403), arched for the boats
  [274.5, -242, 12.6, 259.5, -216, 14.2, 0.6],   // … and the gorge south-west of it
];
export const DECK_UP = 0.07, DECK_HALF = 2.2; // m: the planks' ends over the level ground there; half the deck's width

const ENDS = [], SPANS = [];
for (const [ax, az, ay, bx, bz, by, up] of TIMBER) {
  const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
  SPANS.push({ ax, az, ay, by, L, dx, dz, up });
  ENDS.push({ x: ax, z: az, y: ay, dx: -dx, dz: -dz }, { x: bx, z: bz, y: by, dx, dz }); // (dx, dz: the way off it, onto the land)
}
const PAD = 5, PAD_OUT = 9, WIDE = 3.1, WIDE_OUT = 5; // m: the level ground runs this far from a bridge's end, then eases into the land over so much more; and to each side

/** the trodden paths, as points: from the fire to the bridge, and on over there */
export const TRAILS = [
  [[-489, -275], [-503, -277], [-514, -271], [-522, -275.5]], [[-545, -295], [-541, -300], [-536, -303.5]],
  [[191, 566], [186, 584], [172, 608], [163, 629], [157, 645.5]],
  [[-361, 424], [-378, 415], [-405, 390], [-430, 370], [-446, 360]],
  [[486, -404], [503, -397], [521, -396], [534, -400]],
];
const TRAIL = 1.3;
const SEGS = TRAILS.flatMap((t) => t.slice(1).map((q, i) => [t[i][0], t[i][1], q[0], q[1]]));

const R = 20;
const BOXES = [...SPANS.map((b) => [Math.min(b.ax, b.ax + b.dx * b.L) - R, Math.max(b.ax, b.ax + b.dx * b.L) + R, Math.min(b.az, b.az + b.dz * b.L) - R, Math.max(b.az, b.az + b.dz * b.L) + R]),
  ...TRAILS.map((t) => [Math.min(...t.map((q) => q[0])) - 4, Math.max(...t.map((q) => q[0])) + 4, Math.min(...t.map((q) => q[1])) - 4, Math.max(...t.map((q) => q[1])) + 4])];
const CELL = 64, GRID = new Map();
for (const [x0, x1, z0, z1] of BOXES) for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) GRID.set(i * 100003 + j, null);
for (const k of GRID.keys()) {
  const j0 = ((k % 100003) + 100003) % 100003, j = j0 > 50000 ? j0 - 100003 : j0, i = (k - j) / 100003, x0 = i * CELL, z0 = j * CELL;
  const near = (x, z, r) => x > x0 - r && x < x0 + CELL + r && z > z0 - r && z < z0 + CELL + r;
  GRID.set(k, {
    ends: ENDS.filter((e) => near(e.x, e.z, R)), spans: SPANS.filter((b) => near(b.ax + b.dx * b.L / 2, b.az + b.dz * b.L / 2, b.L / 2 + R)),
    segs: SEGS.filter((s) => near((s[0] + s[2]) / 2, (s[1] + s[3]) / 2, Math.hypot(s[2] - s[0], s[3] - s[1]) / 2 + 4)),
  });
}
const cellAt = (x, z) => GRID.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL));

const aside = (s, x, z) => { const dx = s[2] - s[0], dz = s[3] - s[1], u = clamp(((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(x - s[0] - dx * u, z - s[1] - dz * u); };

/** the ground out.h at (x, z) made ready for the bridges → out.h; and out.way: 0..1 a trodden path (never less than it was) */
export function crossings(x, z, out) {
  const c = cellAt(x, z); if (!c) return;
  for (const e of c.ends) { // level ground at a bridge's end
    const ox = x - e.x, oz = z - e.z, s = ox * e.dx + oz * e.dz, t = Math.abs(ox * e.dz - oz * e.dx);
    if (s < -2.4 || s > PAD + PAD_OUT || t > WIDE + WIDE_OUT) continue;
    out.h = mix(out.h, e.y, sstep(-2.4, -0.6, s) * (1 - sstep(PAD, PAD + PAD_OUT, s)) * (1 - sstep(WIDE, WIDE + WIDE_OUT, t)));
    if (s > -0.6) out.way = Math.max(out.way, (1 - sstep(1.6, 2.7, t + vnoise(x * 0.5, z * 0.5) * 0.5)) * (1 - sstep(PAD - 1, PAD + 3, s)));
  }
  for (const b of c.spans) { // nothing of the banks up through the planks
    const ox = x - b.ax, oz = z - b.az, s = ox * b.dx + oz * b.dz, t = Math.abs(ox * b.dz - oz * b.dx);
    if (s < 0.6 || s > b.L - 0.6 || t > DECK_HALF + 5) continue;
    const u = s / b.L, top = mix(b.ay, b.by, u) + 4 * b.up * u * (1 - u) - 1.3 * sstep(0.6, 3, Math.min(s, b.L - s)) - 0.12;
    out.h = Math.min(out.h, top + Math.max(0, t - DECK_HALF - 0.9) * 1.1);
  }
  if (out.h > 0.3) for (const s of c.segs) { const d = aside(s, x, z); if (d < TRAIL + 1.6) out.way = Math.max(out.way, 0.9 * (1 - sstep(TRAIL - 0.6, TRAIL + 0.8, d + vnoise(x * 0.5, z * 0.5) * 0.5))); }
}

/** how far (m) (x, z) is from a path or the level ground at a bridge's end, or 99 (nothing big grows on them: chunks.js; and no rock
 *  is pushed out over them: cliffShape.js) */
export function crossingAside(x, z) {
  const c = cellAt(x, z); let d = 99; if (!c) return d;
  for (const e of c.ends) {
    const ox = x - e.x, oz = z - e.z, s = ox * e.dx + oz * e.dz, t = Math.abs(ox * e.dz - oz * e.dx);
    d = Math.min(d, Math.hypot(Math.max(0, -2 - s, s - PAD - 2), Math.max(0, t - DECK_HALF)));
  }
  for (const s of c.segs) d = Math.min(d, Math.max(0, aside(s, x, z) - 0.6));
  return d;
}
