// How the wingsuit flies (윙슈트): what the paraglider does (glider.js), five times as fast, and it turns like the UFO.
// No three.js here (the tests fly it off everything, at home and on the other side).
//
//   · it goes where the stick points, and comes round to it in a fraction of a second, keeping its speed;
//   · left alone it glides: 45 m/s, a metre down for every thirteen on; with the bar (Run held) nose down, at 62;
//   · look down and it dives, gathering speed; look up and it climbs on the speed it has, until that is spent and the nose
//     comes down by itself. Height and speed are the same coin: nothing here makes more of it, but the throw it opens with
//     (once each time off the ground), a slope one flies up, and warm air;
//   · what stands in its way it is turned along; the ground coming up flatter than that, it lands on, running.
const G = 9.8; // m/s²
import { clamp } from './noise.js';

export const TIMES = 5;                    // (the paraglider's own: 9 m/s, 12.5 with the bar)
export const CRUISE = 9 * TIMES, FAST = 12.5 * TIMES, TOP = 92; // m/s
const RATIO = 13;                          // m on for each m down, at CRUISE
const DRAG = G / RATIO / (CRUISE * CRUISE);
const LEAST = 21;                          // m/s: slower than this it does not carry one: the nose goes down
export const TURN = 7.5, SPIN = 4.4;       // 1/s, as the UFO's (other/ufoFlight.js); rad/s, no faster round than that
const PULL = 4.2;                          // 1/s: how quickly the nose comes to where it is wanted
const STEP = 0.9, RAMP = 1.15;             // m between two looks as it goes; a rise steeper than this is a wall
export const PUSH = 26, PUSH_T = 2.1;      // m/s²: the throw it opens with; s: for so long at the most
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** a wingsuit opened: going (hdg) at speed v (m/s along its way), falling at vy. thrown: false if the throw was had already */
export const opened = (x, y, z, hdg, v, vy, thrown = true) => ({ x, y, z, hdg, v: Math.max(6, Math.hypot(v, vy)), pitch: clamp(Math.atan2(vy, Math.max(4, v)), -1.2, 0.35), spin: 0, bank: 0, push: thrown ? PUSH_T : 0, t: 0, lift: 0, hit: 0 });

/** the angle the nose is wanted at. look: −1 (straight down) … 1 (up); v: how fast it goes; bar: Run held */
export function wantedPitch(look, v, bar) {
  const level = bar ? -0.153 - clamp((FAST - v) / FAST, 0, 0.3) * 1.1 : -1 / RATIO, a = look < 0 ? level + look * 1.12 : level + look * 0.95;
  const slow = clamp((LEAST + 13 - v) / 13, 0, 1); // (short of speed: down it goes, whatever one would like)
  return a + (Math.min(a, -0.62) - a) * slow * slow * (3 - 2 * slow);
}

/** o: opened()'s, changed in place. want: { x, z (−1..1: the way over the ground), look (−1..1), bar }.
 *  world: { ground(x, z, y): what is under one there, ceiling(x, z, y)?, sea(x, z), lift(o)?: m/s the air goes up,
 *           clear(o)?: put out of what stands about, → [nx, nz] its face, or null }
 *  → null, or how it ended: { water, vy, v } */
export function flySuit(o, dt, want, world) {
  o.t += dt; o.hit = 0;
  // round to where the stick points: quick off the mark, no overshoot
  const go = Math.min(1, Math.hypot(want.x, want.z)); let to = 0;
  if (go > 0.1) to = clamp(wrap(Math.atan2(want.x, want.z) - o.hdg) * TURN, -SPIN, SPIN) * Math.min(1, go * 1.25);
  o.spin += (to - o.spin) * (1 - Math.exp(-dt * 13)); o.hdg = wrap(o.hdg + o.spin * dt);
  o.bank += (clamp(o.spin / SPIN, -1, 1) * 1.25 - o.bank) * (1 - Math.exp(-dt * 8));
  // the nose
  const thrown = o.push > 0, aim = thrown ? Math.max(-0.02, wantedPitch(want.look, CRUISE, false)) * 0.6 + 0.05 : wantedPitch(want.look, o.v, want.bar);
  o.pitch += (aim - o.pitch) * (1 - Math.exp(-dt * PULL));
  // the speed: down the hill of its own way, against the air (more of it in a hard turn)
  if (thrown) { const p = Math.min(dt, o.push); o.v += Math.max(0, Math.min(PUSH * p, CRUISE * 1.06 - o.v)); o.push = o.v >= CRUISE ? 0 : o.push - dt; }
  o.v += (-G * Math.sin(o.pitch) * (thrown && o.pitch > 0 ? 0 : 1) - DRAG * o.v * o.v * (1 + 0.55 * Math.abs(o.bank))) * dt;
  if (o.v > TOP) o.v += (TOP - o.v) * Math.min(1, dt * 3);
  o.v = Math.max(6, o.v);
  const air = world.lift ? world.lift(o) : 0; o.lift += (air - o.lift) * Math.min(1, dt * 1.8);
  // on, a little at a time: at this speed a tree is gone through between two frames
  const n = Math.min(48, Math.max(1, Math.ceil((o.v * dt) / STEP))), h = dt / n;
  for (let i = 0; i < n; i++) {
    const c = Math.cos(o.pitch) * o.v * h, dx = Math.sin(o.hdg) * c, dz = Math.cos(o.hdg) * c, dy = (Math.sin(o.pitch) * o.v + o.lift) * h, nx = o.x + dx, nz = o.z + dz;
    const g = world.ground(nx, nz, o.y + 0.5);
    if (g > o.y + dy && g - world.ground(o.x, o.z, o.y + 0.5) > Math.hypot(dx, dz) * RAMP && g > o.y + 0.35) { // a wall: along it
      let ax = 0, az = 0; for (let a = 0; a < 8; a++) { const q = Math.cos(a * 0.7854), s = Math.sin(a * 0.7854), up = clamp(world.ground(nx + q * 2.4, nz + s * 2.4, o.y + 0.5) - o.y, 0, 8); ax -= q * up; az -= s * up; }
      const l = Math.hypot(ax, az); if (l > 1e-5) { ax /= l; az /= l; } else { ax = -Math.sin(o.hdg); az = -Math.cos(o.hdg); }
      along(o, ax, az); o.x += ax * 0.35; o.z += az * 0.35; const f = world.ground(o.x, o.z, o.y + 0.5); if (f > o.y) return { water: false, vy: 0, v: Math.min(o.v, 6) }; // (wedged: on one's feet where one is)
      continue;
    }
    o.x = nx; o.z = nz; const y0 = o.y; o.y += dy;
    if (world.ceiling && dy > 0) { const u = world.ceiling(o.x, o.z, y0) - 1.5; if (o.y > u) { o.y = Math.max(y0, u); o.pitch = Math.min(o.pitch, -0.08); } }
    if (world.clear) { const f = world.clear(o); if (f) along(o, f[0], f[1]); }
    const sea = world.sea(o.x, o.z), at = world.ground(o.x, o.z, Math.max(o.y, y0) + 0.5);
    if (at < sea ? o.y <= sea : o.y <= at + 0.05) { // down
      const vy = Math.sin(o.pitch) * o.v; o.y = Math.max(at, sea); if (o.push > 0 && o.t < 0.5 && at >= sea) { o.y = at + 0.05; o.pitch = Math.max(o.pitch, 0.12); continue; } // (still running off the edge)
      return { water: at < sea, vy, v: o.v };
    }
  }
  return null;
}
/** flown into something whose side faces (nx, nz): turned along it, the straighter the more speed it costs */
function along(o, nx, nz) {
  let hx = Math.sin(o.hdg), hz = Math.cos(o.hdg); const into = hx * nx + hz * nz; if (into >= 0) return;
  hx -= nx * into; hz -= nz * into; if (Math.hypot(hx, hz) < 0.18) { const s = o.bank ? Math.sign(o.bank) : 1; hx = nz * s; hz = -nx * s; }
  o.hdg = Math.atan2(hx, hz); o.hit = Math.max(o.hit, -into * o.v); o.v = Math.max(14, o.v * (1 + 0.5 * into)); o.spin = 0;
}
