// Echoes (메아리). A world called Echo should give your sounds back: and it does, as any real place does, wherever
// there is something big and hard enough to send them back — a cliff face, a mountain wall, a mesa's side, the steep
// side of a valley, or the underside of a sky lens' drop hanging over its bed. Clap at the foot of a cliff 170 m off
// and the clap comes back a second later (there and back at 343 m/s), quieter and duller (the air and the rock take
// the high notes); stand in a narrow valley and you hear it from both sides. Out on open ground there is nothing to
// hear. No three.js here: main.js asks echoesAt now and then, and sfx.js plays each of your own sounds again so.
import { LENSES, LENS_R, lensOf, bedAt } from './lens.js';

const DIRS = 12, STEP = 16, REACH = 336, SPEED = 343;
/** the echoes heard at (x, z) standing at height y: up to two, [{ delay (s), gain (0..1), az (rad, where from) }].
 *  height(x, z): the ground's height there */
export function echoesAt(x, z, y, height) {
  const found = [];
  for (let k = 0; k < DIRS; k++) {
    const a = (k / DIRS) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    let prev = height(x, z);
    for (let d = STEP; d <= REACH; d += STEP) {
      const h = height(x + dx * d, z + dz * d);
      const rise = h - prev; prev = h;
      if (h > y + 10 && rise > STEP * 0.55) { // a wall: it stands well above you, and steeply
        const size = Math.min(1, (h - y - 10) / 28);
        found.push({ delay: (2 * d) / SPEED, gain: size / (1 + d / 110), az: a, d });
        break;
      }
    }
  }
  // the drop of a sky lens overhead: a great curved mirror for sound
  const L = lensOf(x, z);
  if (bedAt(x, z) > 0.5) {
    const up = Math.max(1, Math.hypot(x - L.x, z - L.z) < LENS_R ? L.cy - LENS_R - y : Math.hypot(x - L.x, L.cy - y, z - L.z) - LENS_R);
    found.push({ delay: (2 * up) / SPEED, gain: 0.55, az: Math.atan2(L.z - z, L.x - x), d: up });
  }
  found.sort((p, q) => q.gain - p.gain);
  const out = [];
  const apart = (p, q) => { const d = Math.abs(p.az - q.az) % (Math.PI * 2); return Math.min(d, Math.PI * 2 - d) > 1.3; }; // (one wall seen along neighbouring ways is one echo)
  for (const e of found) { if (out.length < 2 && out.every((o) => apart(o, e) && Math.abs(o.delay - e.delay) > 0.05)) out.push(e); }
  return out;
}
export { LENSES };
