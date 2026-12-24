// The hollow hill (해저 동굴): down on the floor of the nearest bay, a hill of dark rock with a mouth in the side that
// looks to the shore, a winding way in, and at the end of it a room; and in the room a chest of metal.
// No three.js here (the tests swim into it).
//
// It is two sheets of heights over the sea's floor: the hill's back, and under it the roof of the hollow. Where the roof
// comes down into the floor there is wall; where the roof would stand higher than the back there is no rock at all, and
// that is the mouth. The same two sheets are what is drawn (caveView.js) and what stops a diver (stand.js).
import { sstep, vnoise } from '../noise.js';
import { CAVE } from './land.js';

export const STEP = 0.7, U0 = -10, U1 = 74, V0 = -40; // m: the sheets' grid; u: in from the mouth, v: across
export const NU = Math.round((U1 - U0) / STEP) + 1, NV = Math.round((-2 * V0) / STEP) + 1;
export const ROOM = { u: 41, r: 12.5, h: 9.5 };
/** where the way in runs: how far across, u metres in */
export const way = (u) => 5.2 * Math.sin(Math.max(0, u) / 8.5) * sstep(0, 6, u) * (1 - sstep(24, 34, u) * 0.55);
ROOM.v = way(ROOM.u);
const sheer = (t, p) => 1 - Math.abs(t) ** p;
/** the roof over the floor at (u, v): < 0 where there is only rock */
export function roof(u, v) {
  const wide = 3.5 + 0.5 * vnoise(u / 5, 3) + Math.max(0, -u) * 0.5, high = 5.4 + 0.5 * vnoise(u / 6, 9) + Math.max(0, -u) * 1.1;
  let c = u < ROOM.u ? high * sheer((v - way(u)) / wide, 3.4) : -9;
  const q = Math.hypot(u - ROOM.u, v - ROOM.v) / (ROOM.r + vnoise(u / 7 + 4, v / 7) * 1.4), dome = ROOM.h * sheer(q, 3);
  c = Math.max(c, dome);
  if (c > 0) c += vnoise(u / 2.3, v / 2.3) * 0.45 - Math.max(0, vnoise(u / 1.5 + 8, v / 1.5) - 0.42) * 7 * sstep(4.5, 7.5, c); // (rough; and in the room, teeth of rock hanging from it)
  return Math.max(c, -9);
}
/** the hill's back over the floor */
export function back(u, v) {
  const R = Math.hypot((u - 31) / 39, v / 33) + vnoise(u / 13, v / 13 + 5) * 0.07;
  const h = 19 * (1 - R ** 3.2) + (1 - Math.abs(vnoise(u / 11 + 2, v / 11)) * 2) * 2.4 * (1 - sstep(0.75, 1, R)) + vnoise(u / 3.4, v / 3.4) * 0.8;
  const c = roof(u, v); return u > 1.5 && c > 0 ? Math.max(h, c + 1.6 * sstep(1.5, 5, u)) : Math.max(h, -9);
}
/** both sheets as grids: { top, under } (NU × NV, u running first), which corners have rock over them, and how much (thick) */
export function caveSheets() {
  const top = new Float32Array(NU * NV), under = new Float32Array(NU * NV), rock = new Uint8Array(NU * NV), thick = new Float32Array(NU * NV);
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const k = j * NU + i, u = U0 + i * STEP, v = V0 + j * STEP, c = roof(u, v), t = back(u, v); under[k] = c; top[k] = Math.max(t, c); thick[k] = t - c; rock[k] = t > c && t > -0.4 ? 1 : 0; }
  return { top, under, rock, thick };
}
const S = Math.sin(CAVE.yaw), C = Math.cos(CAVE.yaw);
/** (u, v) → the world's x, z; and back */
export const toWorld = (u, v) => ({ x: CAVE.x + S * u + C * v, z: CAVE.z + C * u - S * v });
export const toCave = (x, z) => { const dx = x - CAVE.x, dz = z - CAVE.z; return { u: S * dx + C * dz, v: C * dx - S * dz }; };
/** how far inside the hollow a point is, 0 (open sea) … 1 (well in, no daylight) */
export function within(x, y, z) {
  const { u, v } = toCave(x, z); if (u < -2 || u > ROOM.u + 16 || Math.abs(v) > 24) return 0;
  const c = roof(u, v); return c <= 0 || y > CAVE.y + c + 1 ? 0 : sstep(0, 16, u);
}
/** the chest: against the far side of the room, looking back at who comes in */
export const CHEST = { ...toWorld(ROOM.u + 5.5, ROOM.v + 0.6), y: CAVE.y, yaw: CAVE.yaw + Math.PI, reach: 3.8 };
