// The swamps (늪지대): out beyond the eight hunting grounds nearest the plazas (~6.4 km), wide low-lying stretches of the lowland turn to swamp —
// flat dark ground cut up by shallow pools of still, murky water, hummocks between them; bald cypresses standing in
// the water on their knees, tupelos on the hummocks, cattails and reeds round the pools, lilies on them (the plants:
// wonderFloraPlan.js planSwampCell, drawn by wonderFlora.js; the water's own colour: swampView.js).
//
// Pure functions of (x, z) like the rest of the land (world.js sample asks here for every point), the same for
// everyone, nothing to work out at start. No three.js here, so the tests can ask it anything.
import { vnoise, sstep, mix } from './noise.js';
import { blossomField } from './blossom.js';

/** m from the middle of the plazas (the origin) where the swamps begin: just beyond the eight hunting grounds nearest
 *  the plazas (the furthest edge of those is ~6.3 km out; tools/flora-test.mjs keeps it so) */
export const SWAMP_FROM = 6400;
const START = SWAMP_FROM, RAMP = 600; // and over this they come in fully
/** on foot in a swamp you go at this share of your pace (main.js): the mud and reeds, and wading a pool */
export const SWAMP_MUD = 0.62, SWAMP_WADE = 0.45;
/** wheels in a swamp (vehicles.js): the scooter and the buggy bog down to this share of their speed (the boats and
 *  the hovercraft go as ever) */
export const SWAMP_WHEELS = 0.5;
/** true where a sample of the land (world.js sample) is swamp you go slowly through: its low ground and pools */
export const inSwamp = (s) => ((s.swamp > 0.5 && s.h > -1.2) || (s.marsh > 0.5 && s.h > -0.3)) && s.h < 3;
/** true where a sample of the land is swamp water or the swamp round it: no fishing and no bottles there (fishing.js,
 *  bottles.js) — the pools are murky and shallow, and no sea is reached from them */
export const boggy = (s) => s.swamp > 0.2 || s.marsh > 0.4;
/** the pools' surface: the world's water (world.js WATER_LEVEL) */
export const SWAMP_WATER = 0;

/** 0..1: how much the land here wants to be swamp, before the ground has its say (world.js: only low, wet country) */
export function swampField(x, z) {
  const r2 = x * x + z * z, r0 = START;
  if (r2 < r0 * r0) return 0;
  const gate = sstep(START, START + RAMP, Math.sqrt(r2));
  // wide patches, a kilometre or two across, with ragged edges
  const n = vnoise(x * 0.0009 + 71, z * 0.0009 - 33) + vnoise(x * 0.004 - 5, z * 0.004 + 9) * 0.25;
  return gate * sstep(-0.05, 0.18, n) * (1 - blossomField(x, z)); // (never in the blossom hills: blossom.js)
}

/** the swamp's own ground at (x, z): pools (below the water) among low hummocks */
export function swampGround(x, z) {
  const p = vnoise(x * 0.028 + 3, z * 0.028 - 7) + vnoise(x * 0.085 - 2, z * 0.085 + 4) * 0.35 + vnoise(x * 0.25, z * 0.25) * 0.06;
  // a pool, deepest (-0.8 m) in its middle; between them hummocks up to ~1.4 m
  const q = p + 0.12; // (a little more water than land)
  return q > 0 ? SWAMP_WATER - 0.12 - sstep(0, 0.32, q) * 0.7 : SWAMP_WATER + 0.18 + sstep(0, -0.4, q) * 1.2;
}

/** Shape the land: h the height so far, d the desert's weight here, rw the river. Returns [h, swamp 0..1] in out. */
export function shapeSwamp(x, z, h, d, rw, out) {
  out.h = h; out.swamp = 0; out.marsh = 0;
  const f = swampField(x, z);
  if (f <= 0) return out;
  // only the lowland (not the hills, not the dunes, not the sea), and the land's own rivers run on through it
  const w = f * sstep(-1.5, 1.5, h) * (1 - sstep(10, 22, h)) * (1 - sstep(0.2, 0.5, d)) * (1 - rw);
  if (w <= 0.001) return out;
  out.h = mix(h, swampGround(x, z), sstep(0.1, 0.6, w));
  out.swamp = sstep(0.05, 0.35, w); // (ahead of the reshaping: every pool it cuts lies in swamp, under its murky water)
  // its low ground, all the way out to its fringe: mud and moss, never pale sand (a lake shore inside swamp country
  // would otherwise show as a beach, glaring white under the moon)
  out.marsh = sstep(0.0, 0.12, f * sstep(-1.5, 1.5, h) * (1 - sstep(0.2, 0.5, d)));
  return out;
}
