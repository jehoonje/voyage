// On the great meadows' waves (leaHeave.js), on one's own feet: the slope takes them from under one, a crest throws one up, and whoever jumps
// just as the land comes up is flung far (초원의 파도 타기; jehoon, Jan 1: "날라가거나 점프하거나 미끄러지거나 타이밍맞춰 점프하면 멀리가거나").
//
// One's place is told over the land as the map has it (P.y), and the land itself goes up and down. So in the air, where nothing carries one along any
// more, what the land does beneath is felt the other way round: the ground's own rising and falling is taken off one's speed (feel).
import { heave, HEAVE, TALL } from './leaHeave.js';

export const SLIDE = 10, THROWS = 3.3, FLOAT = 6; // m/s on a slope of 1; m/s: how fast the land has to come up to throw one; m/s²: the air bears one up a little over the waves
const MOST = 17, FAST = 15, AGAIN = 2.2; // m/s: no faster up, over the still map, nor along, however many waves one catches in a row; s: no second throw so soon
export const PRIME = 0.5; // (a jump counts as well timed from this share of the fastest the land comes up)
const FASTEST = TALL * 1.45;

/** onThrown(how hard, m/s), onLeap(0..1 how well timed) */
export function createLeaRide(P, { onThrown = () => {}, onLeap = () => {} } = {}) {
  let was = 0, air = false, peak = 0, rest = 0, clear = false; const s = { h: 0, up: 0, gx: 0, gz: 0 };
  /** how fast the land one is over comes up, as one goes */
  const rise = () => { heave(P.x, P.z, s); return s.up + s.gx * P.vx + s.gz * P.vz; };
  const off = () => { P.grounded = false; P.jumping = true; P.flung = true; peak = 0; rest = AGAIN; { const g = Math.hypot(P.vx, P.vz); if (g > FAST) { P.vx *= FAST / g; P.vz *= FAST / g; } } was = rise(); air = true; };
  let over = null;
  return {
    /** and once one has moved. On the wing: P.y is told over the land as the map has it, so what the land does beneath is taken off it whole, and one flies
     *  straight on, however it goes up and down */
    after(aloft) { if (!aloft || !(HEAVE.amp > 0)) { over = null; return; } const h = heave(P.x, P.z, s).h; if (over !== null) P.y -= h - over; over = h; },
    /** each frame before physics.step. free: on one's own feet; aloft: on the wing */
    before(dt, free, aloft = false) {
      if (!(HEAVE.amp > 0) || (!free && !aloft)) { if (clear) { P.swell = null; clear = false; } air = false; peak = 0; return; }
      clear = true; rest = Math.max(0, rest - dt); const v = rise();
      if (aloft) { P.swell = null; air = false; return; } // (after)
      if (P.swim || P.hooked) { P.swell = null; air = false; peak = 0; return; }
      if (!P.grounded) { P.swell = null; if (air) P.vy -= v - was - FLOAT * (HEAVE.amp / TALL) * dt; was = v; air = true; return; }
      air = false; was = v; const w = P.swell || (P.swell = { x: 0, z: 0 }); w.x = -s.gx * SLIDE; w.z = -s.gz * SLIDE;
      peak = v <= 0 ? 0 : Math.max(peak, v);
      if (peak > THROWS && v < peak * 0.88 && rest <= 0) { // the land slows under one, and one goes on
        const go = Math.hypot(P.vx, P.vz), hard = Math.min(12, 6 + (peak - THROWS) * 1.3 + go * 0.15); P.vx += HEAVE.wx * 2.2 + P.vx * 0.25; P.vz += HEAVE.wz * 2.2 + P.vz * 0.25; off(); P.vy = Math.max(3, Math.min(hard, MOST - was)); onThrown(hard);
      }
    },
    /** just after one has jumped from the ground (physics.jump) */
    jumped() {
      if (!(HEAVE.amp > 0) || P.swim) return 0;
      const v = rise(), k = Math.min(1, Math.max(0, v / FASTEST)); if (k < 0.12) { was = v; air = true; return 0; } // (off a wave that is going down: an ordinary jump, and the land falls away)
      const go = Math.hypot(P.vx, P.vz), ux = go > 0.5 ? P.vx / go : Math.sin(P.face), uz = go > 0.5 ? P.vz / go : Math.cos(P.face), far = k * (6 + go);
      const up = P.vy; if (go > 0.5) { const add = Math.max(0, Math.min(far, FAST - go)); P.vx += ux * add; P.vz += uz * add; }
      off(); P.vy = Math.max(Math.min(up, 7), Math.min(up + 3.5 * k, Math.max(MOST, up + 4) - was)); if (k >= PRIME) onLeap(k); return k;
    },
  };
}
