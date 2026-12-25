// The violet vale (보랏빛 협곡): the one great valley of the other side, over the dunes past the lens, running straight at the
// light. Rock stands up on both sides of it in steps, a hundred and more metres; a wide river winds along its floor out
// to where the light is; water falls into it from either wall, and out of every ledge hang bundles of shining roots. On a
// broad ledge half way up its left wall a cave opens in a hill of rock, a curtain of violet light hung in its mouth, and
// inside it is all crystal; and at the end of it a chest.
//
// No three.js here, and nothing of land.js (which asks this for the ground): the tests ask it anything. valeView.js draws
// what is not ground. (u: metres along it, from its near end toward the light; w: across, right of its middle as one goes in)
import { sstep, mix, clamp, vnoise, fbm, hash2 } from '../noise.js';

const AL = Math.hypot(0.3, 0.8), AX = -0.3 / AL, AZ = -0.8 / AL, RX = -AZ, RZ = AX; // (the way to the light: land.js LIGHT)
export const VALE = { x: -540, z: -1480, len: 2350, top: 165, wide: 450, ax: AX, az: AZ };
export const toVale = (x, z) => { const dx = x - VALE.x, dz = z - VALE.z; return { u: dx * AX + dz * AZ, w: dx * RX + dz * RZ }; };
export const valePoint = (u, w = 0) => ({ x: VALE.x + AX * u + RX * w, z: VALE.z + AZ * u + RZ * w });
/** is (x, z) in it, or within m metres of its outer foot? (nothing else is set down there) */
export function valeNear(x, z, m = 0) { const dx = x - VALE.x, dz = z - VALE.z, u = dx * AX + dz * AZ; if (u < -260 - m || u > VALE.len + 260 + m) return false; return Math.abs(dx * RX + dz * RZ) < VALE.wide + 400 + m; }

/** the middle of its floor; half the floor's width; the middle of the river and half its width */
export const valeMid = (u) => 62 * Math.sin(u / 330 + 0.4) + 22 * Math.sin(u / 121 + 2);
export const valeHalf = (u) => 57 + 15 * vnoise(u / 170, 7.7);
export const riverMid = (u) => valeMid(u) + 21 * Math.sin(u / 88 + 1);
export const riverHalf = (u) => 15.5 + 6 * vnoise(u / 60, 2.2);

/* ---------- the ledge with the cave ---------- */
export const TERRACE = { u: 560, half: 80, deep: 128, y: 34 };
/** the hill the cave is in: half as large again as the one under the sea (cave.js), which is its pattern. yaw: the way in */
export const GROTTO = (() => { const u = TERRACE.u - 25, w = valeMid(u) - valeHalf(u) - 30, p = valePoint(u, w), c = Math.cos(0.62), q = Math.sin(0.62); return { ...p, y: TERRACE.y, yaw: Math.atan2(-RX * c + AX * q, -RZ * c + AZ * q), k: 1.5, v: 1 }; })(); // (turned a little to meet who comes up the path)
export const GROTTO_MID = { x: GROTTO.x + Math.sin(GROTTO.yaw) * 45, z: GROTTO.z + Math.cos(GROTTO.yaw) * 45 };
/** the path: up from the floor to the ledge, and on past it along the wall to where one sees the whole of the vale */
export const PATH = { from: TERRACE.u - 330, to: TERRACE.u - 66, on: TERRACE.u + 66, end: TERRACE.u + 560 };
export function pathLevel(u) {
  if (u < PATH.from - 12 || u > PATH.end + 8) return -1;
  if (u <= TERRACE.u) return mix(2.7, TERRACE.y, clamp((u - PATH.from) / (PATH.to - PATH.from), 0, 1));
  return TERRACE.y + 13 * sstep(PATH.on, PATH.end, u);
}

/* ---------- the ground ---------- */
const V = { h: 0, rock: 0, k: 0, green: 0 };
/** the vale's ground at (x, z), over what the land there would be (h0, rock0): into out { h, rock, k (how much of it is the vale's
 *  own), green (0..1: where things grow) }; false: too far off it for that */
export function valeGround(x, z, h0, rock0, out = V) {
  if (!valeNear(x, z)) return false;
  const dx = x - VALE.x, dz = z - VALE.z, u = dx * AX + dz * AZ, w = dx * RX + dz * RZ, m = valeMid(u), half = valeHalf(u), side = w < m ? -1 : 1, off = Math.abs(w - m);
  const rag = vnoise(x / 118 + 7, z / 118 - 3) * 21 * sstep(40, 130, Math.abs(u - TERRACE.u)) + vnoise(x / 44 + 3, z / 44) * 11 + vnoise(x / 17, z / 17 + 8) * 3.6 + Math.abs(vnoise(x / 8.5 + 5, z / 8.5)) * 1.7;
  const wide = VALE.wide + 95 * vnoise(u / 330, side * 9.1) + 40 * vnoise(u / 120 + 5, side * 4.3), outer = wide - off + rag * 1.6;
  const R0 = 330, qu = Math.max(0, Math.abs(u - VALE.len / 2) - (VALE.len / 2 - R0)), qw = Math.max(0, off - (wide - R0)), edge = R0 - Math.hypot(qu, qw) + rag * 1.9 + vnoise(x / 210 + 2, z / 210) * 46; // (m in from its outer foot: a round-cornered table, its edge bitten)
  // the walls: up in four steps, ledges between, each as wide as it happens to be
  const d = off - half + rag, l = (q) => 5 + 21 * (vnoise(u / 95 + q * 7.3, side * 3 + q) * 0.5 + 0.5);
  let p = 0;
  if (d > 0) { let a = 0; for (const [q, rise, run] of [[1, 0.27, 5], [2, 0.3, 6], [3, 0.25, 5.5], [4, 0.18, 7]]) { p += rise * sstep(a, a + run, d); a += run + l(q); } }
  const up = p * sstep(-16, 124, edge), top = VALE.top * (0.92 + 0.5 * fbm(x / 420 + 9, z / 420, 3)) + (p > 0.93 ? (vnoise(x / 74, z / 74) * 15 + (1 - Math.abs(vnoise(x / 41, z / 41))) ** 3 * 6 + Math.abs(vnoise(x / 23, z / 23)) * 5) : 0);
  // the floor: bars of shingle and sand, the river's bed
  const k = sstep(-210, 30, Math.min(Math.min(u, VALE.len - u), outer)), river = Math.abs(w - riverMid(u)) - riverHalf(u) + vnoise(x / 13, z / 13) * 2.4;
  let floor = 2.5 + vnoise(x / 37, z / 37) * 1.1 + 2.2 * sstep(-16, 4, d) + vnoise(x / 9, z / 9) * 0.22;
  floor = mix(-1.9 + 0.9 * vnoise(x / 16, z / 16 + 4), floor, sstep(-5, 5.5, river)); floor = mix(floor, 2.5, sstep(40, -60, Math.min(u, VALE.len - u))); // (it rises out of the sand at one end and is lost in it at the other)
  let h = mix(h0, floor, k) + up * top, rock = mix(rock0, 0, k); rock = Math.max(rock, up > 0.004 ? 1 : 0.6 * sstep(-9, -1, d) * k);
  let green = k * (p > 0.02 ? 1 : 0.75 * sstep(3, 12, river)), flat = 0;
  if (side < 0) {
    const a = -(w - m) - half; // (m into the left wall, as the crow flies)
    const lv = pathLevel(u); if (lv > 0) { const e = 1 - sstep(3.1, 6.2, Math.abs(a - 2.5 + vnoise(u / 26, 4) * 1.6)); if (e > 0) { h = mix(h, lv + vnoise(x / 6, z / 6) * 0.12, e); flat = Math.max(flat, e); } }
    const eu = (u - TERRACE.u) / TERRACE.half, ea = Math.max(0, a - 40) / (TERRACE.deep - 40), round = Math.sqrt(eu * eu + ea * ea) + vnoise(x / 27, z / 27) * 0.1 + vnoise(x / 9, z / 9) * 0.035; // (a bay in the wall, rounded at the back)
    const t = (1 - sstep(0.9, 1.06, round)) * sstep(-13, -5, a + vnoise(x / 24, z / 24) * 7 + vnoise(x / 8, z / 8) * 1.7);
    if (t > 0) { const by = sstep(9, -5, a) * 0.5; h = mix(h, TERRACE.y - by + vnoise(x / 13, z / 13) * 0.35 * (1 - inGrotto(x, z)), t); flat = Math.max(flat, t); }
  }
  if (flat > 0) { rock = mix(rock, 0.12, flat); green = mix(green, 0.9, flat); }
  out.h = h; out.rock = rock; out.k = k; out.green = green; out.d = d; out.edge = edge;
  return true;
}
/** 0..1 how near the cave's floor (it lies level) */
function inGrotto(x, z) { const d = Math.hypot(x - GROTTO_MID.x, z - GROTTO_MID.z); return 1 - sstep(50, 66, d); }

/* ---------- what hangs and falls ---------- */
const h1 = (k, s) => hash2(k * 17 + s * 5, s * 41 - k * 3);
/** down the wall at u on side s (−1 left, 1 right), from a metres in from the floor's edge outward to the floor: points no
 *  more than `step` metres apart along the rock. ground(x, z): its height. drift(i): how far to one side, m */
export function downWall(ground, u, s, from, to = -7, step = 2.4, drift = () => 0) {
  const pts = []; let last = null, i = 0;
  for (let a = from; a >= to; a -= 0.3) {
    const v = u + drift(i * step), w = valeMid(v) + s * (valeHalf(v) + a), p = valePoint(v, w), y = ground(p.x, p.z); if (last && Math.hypot(p.x - last.x, p.z - last.z, y - last.y) < step && a - 0.3 >= to) continue;
    if (last) { const l = Math.hypot(p.x - last.x, p.z - last.z, y - last.y), n = Math.max(1, Math.floor(l / step)); for (let q = 1; q < n; q++) { const t = q / n; pts.push({ x: last.x + (p.x - last.x) * t, y: last.y + (y - last.y) * t, z: last.z + (p.z - last.z) * t }); } i += n; } // (a sheer fall: points down the face of it)
    last = { x: p.x, y, z: p.z }; pts.push(last);
  }
  return pts;
}
/** the waterfalls: { u, s (which wall), from (m into the wall it comes out at), wide } */
export const FALLS = [[250, 1, 34, 6], [430, 1, 62, 9], [700, 1, 60, 12], [905, 1, 30, 7], [820, -1, 66, 8], [1090, 1, 64, 13], [1180, -1, 58, 10], [1330, 1, 40, 8], [1480, -1, 64, 12], [1610, 1, 62, 11], [1800, -1, 50, 9], [1930, 1, 64, 12], [2090, -1, 60, 10]].map(([u, s, from, wide], i) => ({ u, s, from, wide, i }));
/** the bundles of shining roots: { u, s, from, to, n (strands), wide } */
export const ROOTS = (() => {
  const l = [], N = 190; for (let k = 0; k < N; k++) { // (every third of them about the cave, where one comes in)
    const u = k % 3 === 0 ? TERRACE.u - 230 + ((k / 3 + 0.8 * h1(k, 1)) / (N / 3)) * 640 : 60 + ((k + 0.7 * h1(k, 1)) / N) * (VALE.len - 120), s = h1(k, 2) < 0.6 ? -1 : 1, near = Math.abs(u - TERRACE.u) < TERRACE.half + 16 && s < 0; // (over the cave they come down the wall behind it: from higher up)
    const from = near ? 150 + 34 * h1(k, 3) : [15, 34, 60, 80][Math.floor(h1(k, 3) * 4)] + 8 * h1(k, 4), long = near ? 34 : 15 + 34 * h1(k, 5);
    if (FALLS.some((f) => f.s === s && Math.abs(f.u - u) < f.wide + 5)) continue; l.push({ u, s, from, to: Math.max(near ? 126 : -3, from - long), n: 5 + Math.floor(5 * h1(k, 6)) + (near ? 2 : 0), wide: (near ? 5 : 3) + 7 * h1(k, 7), k });
  } return l;
})();
/** the isles that hang in it, between its walls (drift.js makes isles of them): { x, z, r, y } */
export const HUNG = [[1010, 26, 25, 172], [1420, -44, 38, 205], [1960, 30, 30, 168]].map(([u, w, r, y], i) => ({ ...valePoint(u, valeMid(u) + w), r, y, i }));
/** the beds of flowers: { x, z, r, tint } */
export const BLOOMS = [[TERRACE.u - 34, -16, 17, 0.62], [TERRACE.u + 38, -19, 18, 0.9], [TERRACE.u + 58, -70, 15, 0.75], [TERRACE.u - 60, -74, 16, 0.2], [170, 40, 20, 0.8], [330, -40, 18, 0.3], [760, 44, 22, 0.7], [1040, -44, 20, 0.15], [1300, 40, 22, 0.85]].map(([u, w, r, tint], i) => {
  const wall = u > TERRACE.u - 90 && u < TERRACE.u + 90, p = valePoint(u, wall ? valeMid(u) - valeHalf(u) + w + 8 : valeMid(u) + w); return { ...p, r, tint, seed: 700 + i, vale: true };
});

/* ---------- the cave ---------- */
/** its crystals: { u, v, y (m over the floor), s (m tall), lean, way (which way it leans), hang (from the roof), tint, k (which shape) }, in the
 *  cave's own measure, already as large as it is. roof(u, v): the roof over the floor there, way(u): the middle of the way in, room: { u, v, r } */
export function grottoCrystals(roof, way, room, K = GROTTO.k) {
  const out = [], r = (k, s) => hash2(k * 23 + s * 3, s * 57 - k), add = (u, v, y, s, lean, dir, hang, k) => out.push({ u: u * K, v: v * K, y: y * K, s, lean, way: dir, hang, tint: clamp(0.16 + 0.9 * r(k, 7) ** 2.2, 0, 1), k: Math.floor(r(k, 8) * 4), ph: r(k, 9) * 10, spin: r(k, 10) * 6.28 });
  const wall = (u, v, dv) => { let t = v; for (let i = 0; i < 60 && roof(u, t) > 0.9; i++) t += dv * 0.25; return t; }; // (where the roof comes down: the foot of the wall)
  for (let i = 0; i < 40; i++) { const u = 3 + i * 0.68, s = i & 1 ? 1 : -1, v = wall(u, way(u), s) - s * 0.35; add(u, v, 0, 0.8 + 2.4 * r(i, 1) ** 1.8, 0.35 + 0.35 * r(i, 2), s > 0 ? -Math.PI / 2 : Math.PI / 2, false, i); }
  const round = (n, k0, far, big, more) => { for (let i = 0; i < n; i++) { const a = ((i + 0.7 * r(i + k0, 3)) / n) * 6.283, cu = room.u + Math.cos(a) * room.r * 1.25, cv = room.v + Math.sin(a) * room.r * 1.25; if (cu < room.u - room.r * 0.72 && Math.abs(cv - way(cu)) < 4.4) continue; // (not across the way in)
    let t = 1; while (t > 0.3 && roof(room.u + (cu - room.u) * t, room.v + (cv - room.v) * t) < 1) t -= 0.03; t -= far + 0.05 * r(i + k0, 6); add(room.u + (cu - room.u) * t, room.v + (cv - room.v) * t, 0, big + more * r(i + k0, 4) ** 1.9, 0.18 + 0.32 * r(i + k0, 5), a + Math.PI, false, i + k0); } };
  round(34, 40, 0.01, 3, 6.5); round(42, 300, 0.1, 1.1, 1.9); round(20, 400, 0.2, 0.6, 1.1); // (great ones against its wall, and smaller about their feet)
  for (let i = 0; i < 58; i++) { const a = r(i, 11) * 6.283, d = room.r * 0.9 * Math.sqrt(r(i, 12)), u = room.u + Math.cos(a) * d, v = room.v + Math.sin(a) * d, c = roof(u, v); if (c < 3) continue; add(u, v, c + 0.15, 1.5 + 4.6 * r(i, 13) ** 1.7, 0.25 * r(i, 14), r(i, 15) * 6.283, true, i + 90); }
  for (let i = 0; i < 26; i++) { const u = 4 + i * 1.05, v = way(u) + (r(i, 16) - 0.5) * 4, c = roof(u, v); if (c > 3) add(u, v, c + 0.1, 0.8 + 1.7 * r(i, 17), 0.3 * r(i, 18), r(i, 19) * 6.283, true, i + 200); }
  return out;
}
