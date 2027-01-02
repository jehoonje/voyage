// A piece of the real land, as a map's own (실제 땅의 한 조각): what is asked at (x, z) here is what lies at X + x, Z + z out there. low(h): the land's heights made
// gentler, where a map wants them so. No three.js here.
import { sample, groundColor } from '../world.js';

export function patch(X, Z, { low = null, extra = null } = {}) {
  const out = { h: 0, d: 0, salt: 0, tall: 0, daisy: 0, kind: 0, s: null };
  /** the land as it lies at (x, z), before there was a way through it: { h, s: all that sample says of it … } (the same object each time) */
  const lie = (x, z) => { const s = (out.s = sample(x + X, z + Z)); out.up = 0; lie.last = out; out.h = low ? low(s.h) : s.h; out.salt = out.tall = out.daisy = out.kind = 0; if (extra) extra(out, s, x, z); return out; };
  return { at: { x: X, z: Z }, lie, quick: (x, z) => { const s = sample(x + X, z + Z); return low ? low(s.h) : s.h; }, /** the colour of what lie() last told of: into c */ tint: (x, z, c, step = 4) => groundColor(out.s, x + X, z + Z, c, step) };
}
