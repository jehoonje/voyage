// What one hears under the sea (물속 소리): the ears are the camera's, as everything else one sees is (third person). While it is over the water
// all sounds as ever, and a diver's strokes come up through the face of it, dull; the moment it goes under, the land's sounds and the radio go
// dull and far, more so the deeper; the water's own low bed comes up round one, and each pull of the arms is heard as the arms make it.
// The pure part first (no DOM, no audio: tools/deep-sound-test.mjs), then what runs it each frame. The wiring of the sounds: sfx.js sea().
import { SWIM_Y } from './physics.js';

const e = (d, m) => Math.exp(-Math.max(0, d) / m);
/** what is left of a sound from the air at d m under: { hz: the highs gone from here up, gain }. The face of the water throws most of it back,
 *  the metres take the rest, the highs first */
export const airAt = (d) => (d > 0 ? { hz: 170 + 560 * e(d, 7), gain: 0.06 + 0.42 * e(d, 10) } : { hz: 20000, gain: 1 });
/** the radio, in the bag on one's back: it goes down with one, so more of it stays
 *  than of the land's sounds, but as if from behind a thick wall from the first: the tune's low part and its beat, hardly a word */
export const radioAt = (d) => (d > 0 ? { hz: 180 + 260 * e(d, 8), gain: 0.2 + 0.36 * e(d, 12) } : { hz: 20000, gain: 1 });
/** sounds in the water itself (one's own strokes): clear enough close under the surface, duller deep down; heard from over it, hardly */
export const waterAt = (d) => (d > 0 ? { hz: 700 + 2600 * e(d, 11), gain: 1 } : { hz: 480, gain: 0.35 });
/** the water's own bed: its level 0..1, how low it is pitched, and its highs: the weight of the water grows on one's ears */
export const bedAt = (d) => (d > 0 ? { level: 1 - 0.35 * e(d, 8), rate: 0.86 + 0.16 * e(d, 14), hz: 380 + 1700 * e(d, 9) } : { level: 0, rate: 1, hz: 1500 });

/** how deep it sounds: whether at all is the camera's to say, but it hangs up behind one's back, near the surface while one is far down; so how
 *  deep is mostly the diver's own depth (body: m under, or less than 0) */
export const heardAt = (eye, body) => (eye > 0 ? Math.max(eye, eye * 0.3 + Math.max(0, body) * 0.7) : 0);

/** the arms push the water hardest here in the swim's round (0..1; two strokes to a round: character/mocap.js swim, measured), and the sound's
 *  own swell comes this long after its start (s): it is begun so much earlier that the two fall together */
export const PULLS = [0.25, 0.74], SWELL = 0.9;
/** did a stroke's sound fall due as the round went from u0 to u1 (at `per` rounds a second)? */
export function strokeDue(u0, u1, per, rate = 1) {
  const lead = (per * SWELL) / rate; let d = u1 - u0; if (d <= 0 || d > 0.5) return false;
  return PULLS.some((p) => { const x = p - lead, to = x - u0; return to - Math.floor(to) <= d && to - Math.floor(to) > 0; });
}

/** ctx: { P, hero, sfx, radio } */
export function createDeepSound({ P, hero, sfx, radio }) {
  let was = null, wet = 0, dry = 9, dived = 9, kickT = 0, side = 1;
  const stroke = (vol, rate) => { side = -side; sfx.play('stroke', { vol, rate, jitter: 0.07, pan: side * 0.18 }); };
  return {
    /** one has just gone down head first (dive.js): heard from where the eye still is, over the water, and going under with it */
    plunge() { dived = 0; sfx.play('plunge', { jitter: 0.05 }); },
    /** each frame, before sfx.update(). eye: how far under the camera is (m, 0: dry); surf: the waves' height at the body; hs: its speed */
    update(dt, { eye = 0, surf = 0, hs = 0 } = {}) {
      dived += dt; const under = eye > 0, body = !!P.dive && P.swim && P.y < SWIM_Y + surf - 0.3;
      if (P.swim) sfx.fetch('amb:underwater'); // (it may be wanted any moment)
      // through the face of the water: once each way, and not at every wave that washes over the eye
      if (under) { if (dry > 0.8 && dived > 2.5) sfx.play('plunge', { vol: 0.6 }); wet += dt; dry = 0; } else { if (dry === 0 && wet > 0.8) { sfx.play('surfacing', { jitter: 0.05 }); wet = 0; } if (dry > 0.4) wet = 0; dry += dt; }
      const deep = heardAt(eye, P.dive ? surf - P.y - 0.6 : 0); sfx.sea(deep); radio.sea(deep);
      if (under) { const b = bedAt(deep); sfx.loop('amb:underwater', b.level * (0.92 + 0.08 * Math.min(1, hs / 3)), b.rate); }
      // the strokes: with the arms, the harder the quicker one swims; hanging there or going straight up and down, a soft one of the legs now and then
      const b = hero.swimBeat;
      if (body) {
        if (b.w > 0.4) { const k = Math.min(1, hs / 3.5), rate = 0.88 + 0.24 * k; if (was !== null && strokeDue(was, b.u, b.per, rate)) stroke(0.7 + 0.3 * k, rate); kickT = 0.9; }
        else if ((kickT -= dt) <= 0) { const v = Math.abs(P.diveVy || 0); kickT = v > 0.5 ? 1.25 : 2.6 + Math.random(); stroke(v > 0.5 ? 0.45 : 0.22, 0.8); }
      }
      was = b.u;
      return body;
    },
  };
}
