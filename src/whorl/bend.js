// The whorled meadow's bend (감기): ../roll/bend.js, for this land's own size and ends.
import { bendGlsl, bends as bendsAs, setBend as set } from '../roll/bend.js';
import { R, MOUTH0, MOUTH1, Z0, Z1 } from './land.js';
/** it narrows toward the light ahead, and hardly at all toward the way in; a little off its line, so the ridges are seen to wind */
export const WHORL_GLSL = bendGlsl({ R, MOUTH0, MOUTH1, Z0, Z1, d0: 0.25, d1: 0.44, aside: 16 });
export const bends = (mat) => bendsAs(mat, WHORL_GLSL, ':whorl');
export const setBend = (x) => set(x, 1 / R, R);
