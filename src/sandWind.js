// Wind over the sand on an ordinary day (평소 사막의 모래바람): now and then, somewhere in a desert, it gets up for a
// minute or two and the sand gets up into the air with it, smoking along over the dunes, and lies down again.
//
// When, where, how hard and which way all come from the shared clock and the world's hash, so two who stand together
// feel the same wind. sandWindView.js draws the dust, weather.js the grains and the streaks in the air.
// Where in a desert it can blow at all: sandPlace.js (the dunes and the cliffs, not by palms and water).
// (The great column that carries one off is another thing: tornado.js.) No three.js here.
import { hash2, sstep } from './noise.js';

export const CELL = 2600, SPELL = 160; // m, s: in each square of land, each stretch of time has its chance
export const CHANCE = 0.5;
/** the wind of square (i, j) in stretch n: { from, long (s), hard (0..1), dx, dz } or null: a still one */
export function spellOf(i, j, n) {
  if (hash2(i * 41 + n * 13, j * 29 - n * 17) >= CHANCE) return null;
  const q = (a) => hash2(i * 17 - n * 7 + a * 3, j * 37 + n * 5 - a), way = (hash2(i * 5 + 9, j * 7 - 3) + (q(1) - 0.5) * 0.22) * Math.PI * 2; // (a land has the wind it mostly has)
  return { from: q(2) * 36, long: 62 + q(3) * 58, hard: 0.5 + 0.5 * q(4), dx: Math.sin(way), dz: Math.cos(way) };
}
/** the wind on the sand at (x, z) at time secs of the shared clock: { k (0..1), dx, dz } */
export function sandWindAt(x, z, secs, out = { k: 0, dx: 1, dz: 0 }) {
  const n = Math.floor(secs / SPELL), w = spellOf(Math.floor(x / CELL), Math.floor(z / CELL), n); out.k = 0; if (!w) return out;
  const t = secs - n * SPELL - w.from; if (t <= 0 || t >= w.long) return out;
  out.k = w.hard * sstep(0, 16, t) * (1 - sstep(w.long - 22, w.long, t)) * (0.78 + 0.16 * Math.sin(t * 0.61 + w.from) + 0.06 * Math.sin(t * 1.9)); // (in gusts)
  out.dx = w.dx; out.dz = w.dz; return out;
}
