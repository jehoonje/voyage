// The place CANOPY SPLIT is run in: a jungle with its lakes; its hills made low, for there the trees are what stands high. No three.js here.
import { patch } from './patch.js';
export const { at, lie, quick, tint } = patch(-8000, 21000, { low: (h) => (h > 12 ? 12 + (h - 12) * 0.28 : h) });
