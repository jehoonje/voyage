// The great volcanoes from far off (먼 화산): the mountain itself, under its fire and smoke.
//
// The smoke stands kilometres high and is seen from over four kilometres away (volcanoView.js), but the far land is laid
// only to where the haze closes, a little past one (farland.js, airlight.js AIR_END): so out in the desert the fire hung in
// the sky with no mountain under it, and the lava ran down through the air. Each great volcano has its own mountain here,
// one mesh of a few thousand triangles, corners on rays from its middle, asked of the land itself: the same shape, in
// the same place, at the same height as the one you will climb. It wears the far land's own material (farland.js
// coneMaterial), so where the two meet they look alike, and it steps back from where the far land is laid fine. Its foot
// melts into the haze, as the feet of mountains do.
//
// No three.js here (the tests ask it anything); a generator, so that it is worked out a little at a time.
import { land as sample, trueColor, LAVA_LOOK } from './world.js';
import { rimOf } from './volcano.js';

/** m from its middle: the mountain comes up out of the haze from the first of these to the second … */
export const CONE_SHOW = [4590, 4300];
/** … and its fire and smoke only then, so there is never the one without the other */
export const FIRE_SHOW = [4300, 3950];
/** 0..1: how much of a thing shows, d metres off */
export const showAt = ([none, all], d) => { const t = Math.min(1, Math.max(0, (none - d) / (none - all))); return t * t * (3 - 2 * t); };

const SINK = 5; // m under the ground (straight lines between its corners cut across hollows: the finer land, where there is any, comes out on top)
const CRATER = [0.12, 0.7, 0.8, 0.92, 1, 1.12, 1.4, 1.9]; // rings by the crater, by how far out its ragged rim is that way
export const CONE_WIDE = 1.12; // how far out it goes, by the mountain's own breadth

/** one mountain, `around` corners to a ring and `down` rings down its flanks:
 *  { pos (from its middle, y as the land's), land (as farland.js aLand), hot (as its aHot: -40, no lava; from there down to
 *  -80 at its outermost ring it fades away, whatever hill stands just there), ix, top } */
export function* farCone(v, around = 96, down = 16) {
  const rows = CRATER.length + down, pos = new Float32Array(around * rows * 3), land = new Float32Array(around * rows * 4), hot = new Float32Array(around * rows), ix = new Uint16Array(around * (rows - 1) * 6), c = [0, 0, 0];
  let top = 0, o = 0;
  for (let i = 0; i < around; i++) {
    const a = (i / around) * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a), rim = rimOf(v, sx, cz), from = rim * CRATER[CRATER.length - 1], to = v.R * CONE_WIDE;
    for (let j = 0; j < rows; j++) {
      const u = (j - CRATER.length + 1) / down, r = j < CRATER.length ? rim * CRATER[j] : from + (to - from) * (0.55 * u + 0.45 * u * u), x = v.x + sx * r, z = v.z + cz * r, s = sample(x, z), k = i * rows + j;
      const y = s.h - SINK; if (y > top) top = y;
      pos[k * 3] = sx * r; pos[k * 3 + 1] = y; pos[k * 3 + 2] = cz * r;
      const wide = LAVA_LOOK.wide, rivers = LAVA_LOOK.rivers; LAVA_LOOK.wide = 0; LAVA_LOOK.rivers = true; trueColor(s, x, z, c, 64); LAVA_LOOK.wide = wide; LAVA_LOOK.rivers = rivers; // (its lava is volcanoView.js's)
      land[k * 4] = c[0] * 0.92; land[k * 4 + 1] = c[1] * 0.92; land[k * 4 + 2] = c[2] * 0.92; land[k * 4 + 3] = 0.2; // (.2: the burning ring's)
      hot[k] = -40 - 40 * Math.min(1, Math.max(0, (r / v.R - 0.96) / (CONE_WIDE - 0.96)));
      if (j) { const p = k - 1, q = ((i + 1) % around) * rows + j - 1; ix[o++] = p; ix[o++] = p + 1; ix[o++] = q; ix[o++] = q; ix[o++] = p + 1; ix[o++] = q + 1; }
    }
    yield;
  }
  return { pos, land, hot, ix, top };
}
