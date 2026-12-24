// The hollow hill (해저 동굴): down on the floor of the nearest bay, a hill of dark rock with a mouth in the side that
// looks to the shore, a winding way in, and at the end of it a room; and in the room a chest of metal.
// No three.js here (the tests swim into it).
//
// It is two sheets of heights over the sea's floor: the hill's back, and under it the roof of the hollow. Where the roof
// comes down into the floor there is wall; where the roof would stand higher than the back there is no rock at all, and
// that is the mouth. The same two sheets are what is drawn (caveView.js) and what stops a diver (stand.js).
import { sstep, vnoise } from '../noise.js';
import { CAVE } from './land.js';
import { GROTTO, grottoCrystals } from './vale.js';

export const STEP = 0.7, U0 = -10, U1 = 74, V0 = -40; // m: the sheets' grid; u: in from the mouth, v: across
export const NU = Math.round((U1 - U0) / STEP) + 1, NV = Math.round((-2 * V0) / STEP) + 1;
export const ROOM = { u: 41, r: 12.5, h: 9.5 };
/** where the way in runs: how far across, u metres in */
/** (n: which of the two caves: 0 the one under the sea, 1 the violet vale's, vale.js GROTTO, the same but for the lie of its rock) */
export const way = (u, n = 0) => (n ? -0.82 : 1) * 5.2 * Math.sin(Math.max(0, u) / 8.5) * sstep(0, 6, u) * (1 - sstep(24, 34, u) * 0.55);
ROOM.v = way(ROOM.u);
export const ROOM2 = { ...ROOM, v: way(ROOM.u, 1) };
const sheer = (t, p) => 1 - Math.abs(t) ** p;
/** the roof over the floor at (u, v): < 0 where there is only rock */
export function roof(u, v, n = 0) {
  const room = n ? ROOM2 : ROOM, z = n * 31; const broad = n ? 1 - sstep(-1, 8, u) : 0, wide = 3.5 + 0.5 * vnoise(u / 5 + z, 3) + Math.max(0, -u) * 0.5 + 2.1 * broad, high = 5.4 + 0.5 * vnoise(u / 6 + z, 9) + Math.max(0, -u) * 1.1 + 2 * broad; // (the vale's stands open wide)
  let c = u < ROOM.u ? high * sheer((v - way(u, n)) / wide, 3.4) : -9;
  const q = Math.hypot(u - room.u, v - room.v) / (room.r + vnoise(u / 7 + 4 + z, v / 7) * 1.4), dome = ROOM.h * sheer(q, 3);
  c = Math.max(c, dome);
  if (c > 0) c += vnoise(u / 2.3 + z, v / 2.3) * 0.45 - Math.max(0, vnoise(u / 1.5 + 8 + z, v / 1.5) - 0.42) * 7 * sstep(4.5, 7.5, c); // (rough; and in the room, teeth of rock hanging from it)
  return Math.max(c, -9);
}
/** the hill's back over the floor */
export function back(u, v, n = 0) {
  const z = n * 17, R = Math.hypot((u - 31) / 39, v / 33) + vnoise(u / 13 + z, v / 13 + 5) * (n ? 0.13 : 0.07);
  const h = 19 * (1 - R ** 3.2) + (1 - Math.abs(vnoise(u / 11 + 2 + z, v / 11)) * 2) * 2.4 * (1 - sstep(0.75, 1, R)) + vnoise(u / 3.4 + z, v / 3.4) * 0.8;
  const c = roof(u, v, n); return u > 1.5 && c > 0 ? Math.max(h, c + 1.6 * sstep(1.5, 5, u)) : Math.max(h, -9);
}
/** both sheets as grids: { top, under } (NU × NV, u running first), which corners have rock over them, and how much (thick) */
export function caveSheets(n = 0) {
  const top = new Float32Array(NU * NV), under = new Float32Array(NU * NV), rock = new Uint8Array(NU * NV), thick = new Float32Array(NU * NV);
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const k = j * NU + i, u = U0 + i * STEP, v = V0 + j * STEP, c = roof(u, v, n), t = back(u, v, n); under[k] = c; top[k] = Math.max(t, c); thick[k] = t - c; rock[k] = t > c && t > -0.4 ? 1 : 0; }
  return { top, under, rock, thick };
}
/** a cave as it stands somewhere: C { x, y, z, yaw, k (how many times the pattern's size), v (which) } → (u, v) of the pattern to
 *  the world and back, and how far inside its hollow a point is, 0 (out in the open) … 1 (well in, no daylight) */
export function standing(C) {
  const S = Math.sin(C.yaw), Q = Math.cos(C.yaw), K = C.k || 1, n = C.v || 0;
  const toWorld = (u, v) => ({ x: C.x + (S * u + Q * v) * K, z: C.z + (Q * u - S * v) * K }), toCave = (x, z) => { const dx = x - C.x, dz = z - C.z; return { u: (S * dx + Q * dz) / K, v: (Q * dx - S * dz) / K }; };
  const within = (x, y, z) => { const { u, v } = toCave(x, z); if (u < -2 || u > ROOM.u + 16 || Math.abs(v) > 24) return 0; const c = roof(u, v, n); return c <= 0 || y > C.y + (c + 1) * K ? 0 : sstep(0, 16, u); };
  return { toWorld, toCave, within };
}
export const { toWorld, toCave, within } = standing(CAVE);
/** the chest: against the far side of the room, looking back at who comes in */
export const CHEST = { ...toWorld(ROOM.u + 5.5, ROOM.v + 0.6), y: CAVE.y, yaw: CAVE.yaw + Math.PI, reach: 3.8 };
/** and the violet vale's (vale.js): what lies in its chest is the wingsuit (wingsuit.js) */
export const grotto = standing(GROTTO);
export const CHEST2 = { ...grotto.toWorld(ROOM2.u + 6, ROOM2.v + 0.4), y: GROTTO.y, yaw: GROTTO.yaw + Math.PI, reach: 4.2 };
/** its crystals, in the world: { kind, x, y, z, s, yaw, v, tint, ph, lean, way, hang } */
let gems = null;
export const grottoGems = () => gems || (gems = grottoCrystals((u, v) => roof(u, v, 1), (u) => way(u, 1), ROOM2).map((q) => { const p = grotto.toWorld(q.u / GROTTO.k, q.v / GROTTO.k); return { kind: 'crystal', x: p.x, z: p.z, y: GROTTO.y + q.y - (q.hang ? 0 : 0.05 * q.s), s: q.s, yaw: q.spin, v: q.k, tint: q.tint, ph: q.ph, lean: q.lean, way: GROTTO.yaw + q.way, hang: q.hang }; }).filter((q) => Math.hypot(q.x - CHEST2.x, q.z - CHEST2.z) > 3.4 + (q.hang ? 0 : q.s * 0.35)));
