// The place CANOPY SPLIT is run in: a jungle with its lakes; its hills made low, for there the trees are what stands high. No three.js here.
import { patch } from './patch.js';
const P = patch(-8000, 21000, { low: (h) => (h > 12 ? 12 + (h - 12) * 0.28 : h) });
export const { at, lie, quick } = P;
/** how far the wood's roof is over the ground d m from the way (0: one sees the trees themselves): from afar it is the crowns alone that one sees */
export const ROOF = 22;
const lump = (x, z) => Math.sin(x * 0.19 + Math.sin(z * 0.11) * 2) * Math.sin(z * 0.17 + Math.sin(x * 0.13) * 2);
export const roof = (x, z, h, d) => { const a = Math.max(0, Math.min(1, (d - ROOF) / 8)) * Math.max(0, Math.min(1, (h - 0.9) / 1.6)); return a * (21 + 3.8 * lump(x, z) + 2.6 * lump(x * 2.7 + 9, z * 2.3)); };
/** the floor is moss and fallen leaves, and the roof the crowns' own greens */
export const tint = (x, z, c, step) => {
  P.tint(x, z, c, step); const o = P.lie.last || {}, n = lump(x * 0.6 + 4, z * 0.7), m = lump(x * 3.1, z * 3.7 + 2);
  if (o.up > 3) { const k = 0.8 + 0.3 * m; c[0] = (0.075 + 0.035 * n) * k; c[1] = (0.16 + 0.03 * n) * k; c[2] = 0.03 * k; } else { const a = 0.8; c[0] += ((0.1 + 0.035 * n) - c[0]) * a; c[1] += ((0.185 + 0.035 * m) - c[1]) * a; c[2] += (0.04 - c[2]) * a; } return c;
};
