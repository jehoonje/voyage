// Finding a fishable bank near a spot (used by the first-visit walk's river scene).
// (The in-game first-minute guide that used to live here is gone: the first-visit walk teaches the basics.)
import { sample } from './world.js';

/** a spot on the bank you can fish from, near (x, z) */
export function findBank(x, z, maxR = 160) {
  for (let r = 6; r < maxR; r += 4) {
    for (let a = 0; a < Math.PI * 2; a += 4 / r) {
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, s = sample(px, pz);
      if (s.h < 0.2 || s.h > 1.6) continue;
      for (let b = 0; b < Math.PI * 2; b += Math.PI / 6) {
        if (sample(px + Math.sin(b) * 4.5, pz + Math.cos(b) * 4.5).h < -0.9) return { x: px, z: pz, face: b };
      }
    }
  }
  return null;
}
