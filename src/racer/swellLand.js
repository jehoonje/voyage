// The place GREEN SWELL is run in: a great meadow, and in its middle the hill with the lone tree (greatMeadows.js). No three.js here.
import { leaDaisy, basinTree } from '../greatMeadows.js';
import { patch } from './patch.js';

export const TREE = basinTree(1), P = patch(TREE.x, TREE.z, { extra(o, s, x, z) { const g = s.lea || 0; o.tall = g ? s.wind * (1 - s.lawn) * g : 0; o.daisy = g ? Math.min(1, leaDaisy(x + TREE.x, z + TREE.z, s)) * g : 0; } });
export const { at, lie, quick, tint } = P;
