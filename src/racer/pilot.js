// The crew that races you (상대 조종사): how one of them flies. They have a craft like yours, the same rules (drive.js) and the same stick and two
// buttons; what they know is the quick line, what lies ahead on it, and who is in the way. No three.js here.

import { ventIn, BEAT, BLOW } from './drive.js';
import { touches } from './traps.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), T = {};
/** skill 0 … 1; rnd: 0 … 1 numbers of its own */
export function newPilot(skill, rnd = Math.random) { return { skill, off: 0, want: 0, wobble: rnd() * 9, pace: 0.3 + rnd() * 0.5, keen: 0.35 + 0.5 * rnd(), side: rnd() < 0.5 ? 1 : -1, burn: false, rest: 1 + 3 * rnd(), err: 9 + 26 * rnd(), slip: 0, aim: null, drift: false, inp: { steer: 0, boost: false, brake: false, go: 1 }, rnd }; }

/** the stick and the buttons now. all: everyone on the course; t: the race's clock */
export function fly(C, c, p, all, dt, t = 0) {
  const { step, at } = C, v = Math.max(30, c.v), inp = p.inp, sk = p.skill, cut = C.alleys.length ? cutTo(C, c, p) : null, line = cut ? C.side : C.line; p.wobble += dt * p.pace;
  const look = 10 + v * (C.movers.length ? 0.27 + 0.09 * sk : 0.24), n = Math.max(1, Math.round(look / step)), j = at(c.i + n);
  /* where to be across it: the line, a little off it each in their own way, and not where someone else is */
  let want = Math.sin(p.wobble) * 3.4 * (1.2 - sk); let block = null, gap = 48;
  for (const o of all) { if (o === c || o.wreck > 0) continue; const d = C.ahead(o.s, c.s), q = Math.abs(o.w - c.w); if (d > -3 && d < gap && q < 5.5 && (d > 4 || q < 5)) { gap = Math.max(4, d); block = o; } }
  if (block && (c.v > block.v - 4 || gap < 8)) { const room = C.L[j] - block.w, other = block.w + C.R[j]; if (Math.abs(c.w - block.w) > 1.2) p.side = Math.sign(c.w - block.w); if (p.side > 0 ? room < 9 : other < 9) p.side = -p.side; want = clamp(block.w + p.side * 6.5 - line.w[j], -16, 16); }
  if (cut) want *= 0.25; p.off += (want - p.off) * (1 - Math.exp(-dt * (block ? 3.4 : 1.2)));
  let w = clamp(line.w[j] + p.off, -C.R[j] + 4, C.L[j] - 4);
  /* now and then one of them misjudges it, and has flown into a stem or a rock before they know: oftener where you can see it, and the less they can, the oftener */
  const you = c.seen; p.err -= dt * C.slip * (you > -15 && you < 150 ? 1 : 0.2); if (p.slip > 0 && ((p.slip -= dt) <= 0 || C.ahead(p.aim.i * step, c.s) < -4)) p.slip = 0;
  if (p.err <= 0 && p.slip <= 0 && !c.air && c.safe <= 0 && c.v > 90) for (const q of C.near[j]) { const d = C.ahead(q.i * step, c.s); if (d > 18 && d < 90 && q.w < C.L[j] - 1 && q.w > -C.R[j] + 1) { p.aim = q; p.slip = 1.6; p.err = (22 + 46 * p.rnd()) * (0.7 + 0.8 * sk); break; } }
  c.frail = p.slip > 0 ? 3.2 : 1.35; if (p.slip > 0) w = p.aim.w; else for (const q of C.near[j]) { const along = Math.abs((q.x - C.x[j]) * -C.nz[j] + (q.z - C.z[j]) * C.nx[j]), m = q.r + 4; if (along < m + 9 && Math.abs(w - q.w) < m) w = q.w + (Math.sign(line.w[j] - q.w) || 1) * m; }
  if (C.isleAt) { const q = C.isleAt[j] || C.isleAt[at(j + 4)] || C.isleAt[at(j + 8)]; if (q) w = line.w[at(j + 8)] > (q.lo + q.hi) / 2 ? Math.max(w, Math.min(q.hi + 5, C.L[j] - 4)) : Math.min(w, Math.max(q.lo - 5, -C.R[j] + 4)); } // (past an island by the side the line goes)
  if (C.movers.length && p.slip <= 0) for (const q of C.posts) { const d = C.ahead(q.i * step, c.s); if (d < 4 || d > v * (0.5 + 0.7 * sk)) continue; const m = q.r + 5.2; if (Math.abs(w - q.w) < m && (!cut || Math.abs(q.w - line.w[q.i]) < 12)) { const g = Math.sign(line.w[q.i] - q.w) || 1; w = clamp(q.w + g * m, -C.R[j] + 3, C.L[j] - 3); } } // (where much stands on the way itself, one looks further ahead)
  /* a vent ahead: who sees it in time counts the beat, and goes round if it will be blowing */
  for (const q of C.jets) { const d = C.ahead(q.s, c.s); p.sees ??= {}; if (d < -20) { delete p.sees[q.k]; continue; } if (d <= 0 || d > v * 2.2) continue; p.sees[q.k] ??= p.rnd() < 0.35 + 0.63 * sk; if (d < v * 1.5 && p.sees[q.k]) { const u = ventIn(q, t + d / v); if ((u < 0.15 || u > BEAT - BLOW - 0.15) && Math.abs(w - q.w) < q.r + 4) w = q.w + (q.w > 0 ? -1 : 1) * (q.r + 5); } }
  /* something that moves: where will it be when one gets there; and so by whichever side has room then, the nearer to the line the better */
  for (const m of C.movers) { const d = C.ahead(m.s, c.s); p.sees ??= {}; const key = 'm' + m.k; if (d < -20) { delete p.sees[key]; continue; } if (d <= 0 || d > v * 2.6) continue; p.sees[key] ??= p.rnd() < 0.3 + 0.66 * sk; if (d > v * (1.2 + 0.9 * sk) || !p.sees[key]) continue; const y = (p.by ??= {}); if (!y[key] || y[key].at < t - 0.15) { let best = -1e9, to = w; for (let e = -4; e <= 4; e++) { const q = e < 0 ? (e / 4) * (C.R[m.i] - 4) : (e / 4) * (C.L[m.i] - 4); let hit = 0; for (let a = -12; a <= 12; a += 3) if (touches(m, t + (d + a) / v, m.x + m.nx * (q - m.w) - m.nz * a, m.z + m.nz * (q - m.w) + m.nx * a, 3.4, 0)) hit++; const g = -hit * 9 - Math.abs(q - line.w[m.i]) * 0.3 - Math.abs(q - c.w) * 0.35; if (g > best) { best = g; to = q; } } y[key] = { at: t, to }; } w = y[key].to; }
  C.place(at(c.i + n) * step + c.f * step, w, T); const go = c.v > 20 ? Math.atan2(c.vx, c.vz) : c.yaw, e = wrap(Math.atan2(T.x - c.x, T.z - c.z) - wrap(c.yaw + wrap(go - c.yaw) * 0.45));
  /* how hard it bends ahead, and how fast one can take that */
  let most = 400, bend = 0; const far = Math.ceil((60 + v * 1.25) / step); for (let q = 1; q < far; q += 2) { const k = Math.abs(line.k[at(c.i + q)]), d = Math.max(0, q * step - 8); if (q * step < v * 0.9) bend = Math.max(bend, k); if (k < 0.0016) continue; const can = ((c.g.turn * 0.97 * c.g.slide * (0.84 + 0.16 * sk)) / k) * (cut ? 0.83 : 0.64), s = Math.sqrt(can * can + 2 * 74 * c.g.air * d); if (s < most) most = s; }
  const kAt = (t) => line.k[at(c.i + Math.round((v * t) / step))], soon = kAt(0.2) * 0.5 + kAt(0.34) * 0.5, here = Math.abs(soon), fast = Math.min(1.3, v / 150), cap = c.g.turn * (1.16 - 0.26 * fast) * (inp.boost ? 0.86 : 1), hot = v > most + 3;
  p.drift = p.drift ? here * v > cap * 0.5 : here * v > cap * 0.8;
  // (what the bend itself asks of the stick, and what being off the line asks on top)
  inp.steer = clamp((soon * v) / (cap * (p.drift ? c.g.slide : 1)) + e * (p.drift ? 1.9 : 2.5) * (C.movers.length ? 1.25 + 0.45 * sk : 1), -1, 1); inp.brake = hot || p.drift; inp.go = hot ? 0.2 : 1;
  /* and when to burn */
  p.rest -= dt; if (p.burn) { if (c.heat > 62 + 30 * sk * p.keen || bend * v > c.g.turn * 0.72 || hot) { p.burn = false; p.rest = 1.2 + 2.6 * p.rnd() * (1.4 - sk); } } else if (p.rest <= 0 && c.heat < 30 + 25 * p.keen && bend * v * 1.2 < c.g.turn * 0.5 && !c.air && c.hot <= 0) p.burn = true;
  if (cut) { const d = C.ahead(cut.pool.s, c.s); if (d > -cut.pool.len && d < v * 1.5 && c.hot <= 0 && c.heat < 88 && v < cut.pool.v * 1.18 && !hot) inp.boost = true; else inp.boost = p.burn; return inp; } // (fast enough for the mire)
  inp.boost = p.burn; return inp;
}
/** will they take the alley ahead: the better they are, the more often; made up once each time they come to one. → it, or null */
function cutTo(C, c, p) { for (const q of C.alleys) { const d = C.ahead(q.s0, c.s); if (c.isle && c.isle.k === q.k && c.isle.alley && c.lane !== q.side && C.isleAt[c.i]) return null; // (missed it)
    if (d > 260 || d < -q.len) { if (p.cuts) delete p.cuts[q.k]; continue; } p.cuts ??= {}; if ((p.cuts[q.k] ??= p.dare !== undefined ? p.dare : p.rnd() < 0.12 + 0.5 * p.skill)) return q; } return null; }
