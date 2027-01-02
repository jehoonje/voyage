// The place MIRROR MEADOW is run in (초원과 소금사막의 땅). It is nowhere one can walk to, but every metre of it is the real land's: the
// folds of a great meadow as they lie at MEADOW (greatMeadows.js), and let into them the salt flat as it lies at SALT (wonders.js), which out there is
// thirty-five kilometres away, a little larger here. What is asked is always the land itself (world.js), so the place looks as it
// does when one goes there. No three.js here.
import { sample, groundColor } from '../world.js';
import { greatMeadowAt, leaDaisy, makeLea } from '../greatMeadows.js';
import { ease } from './way.js';

export const MEADOW = { x: 16700, z: 38600 }, SALT = { x: 9160, z: -3800, r: 360, h: 16 };
/** the flat here: its middle, how far it reaches, how high it lies */
export const FLAT = { x: 857, z: -251, r: 679, y: 12 };
const K = SALT.r / FLAT.r, IN = 30, OUT = 240; // (how much of it a metre here is; m past its rim: where the salt's land begins to go over into the meadow's, and where it is all meadow)
/** how much of a place is the meadow's: 0 on the flat … 1 */
export const meadowAt = (x, z) => ease(FLAT.r + IN, FLAT.r + OUT, Math.hypot(x - FLAT.x, z - FLAT.z));
const out = { h: 0, salt: 0, k: 0, tall: 0, daisy: 0, s: null, t: null }, LM = makeLea();
/** the land as it lies at (x, z), before there was a way through it: { h, salt: 0..1 how white, k: how much of it is meadow, tall: 0..1 how long the grass, daisy: 0..1 how thick the daisies, s: what sample says of the meadow there, t: of the flat } (the same object each time) */
export function lie(x, z) {
  const k = (out.k = meadowAt(x, z)); out.s = k > 0 ? sample(x + MEADOW.x, z + MEADOW.z) : null; out.t = k < 1 ? sample((x - FLAT.x) * K + SALT.x, (z - FLAT.z) * K + SALT.z) : null;
  const a = out.t ? out.t.h - SALT.h + FLAT.y : 0, b = out.s ? out.s.h : 0; out.h = a + (b - a) * k; out.salt = out.t ? out.t.salt * (1 - k) : 0; const g = out.s ? out.s.lea * k : 0; out.tall = g ? out.s.wind * (1 - out.s.lawn) * g : 0; out.daisy = g ? Math.min(1, leaDaisy(x + MEADOW.x, z + MEADOW.z, out.s)) * g : 0; return out;
}
/** only how high it lies, the quick way where it is all meadow */
export const quick = (x, z) => { if (meadowAt(x, z) >= 1) { const M = greatMeadowAt(x + MEADOW.x, z + MEADOW.z, 0, LM); if (M.k >= 1) return M.h; } return lie(x, z).h; };
const A = [0, 0, 0], B = [0, 0, 0];
/** the colour of what lies there (linear), of what lie() last said: into c */
export function tint(x, z, c, step = 4) {
  const { s, t, k } = out; if (t) groundColor(t, (x - FLAT.x) * K + SALT.x, (z - FLAT.z) * K + SALT.z, A, step); if (s) groundColor(s, x + MEADOW.x, z + MEADOW.z, B, step);
  for (let i = 0; i < 3; i++) c[i] = !t ? B[i] : !s ? A[i] : A[i] + (B[i] - A[i]) * k; return c;
}
/** where the way has to lie level, and how surely: [how high, 0..1] (on the flat: it is a mirror) */
export const flatAt = (x, z) => { const s = lie(x, z).salt; return [FLAT.y, ease(0.5, 0.96, s)]; };
