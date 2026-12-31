// Where a pet on land goes (follow.js decides, walker.js and hopper.js move the body): after you, by the way you yourself went. You leave a trail
// as you go, and it runs along it a step or two behind, so whatever you got past (a bridge, a door, round a rock) it gets past
// too; where you jumped up or down it leaps after you, once you have landed. Stand still, and it comes round to where you can see it, looks at you, looks about,
// and after a while lies down, if it is one that naps. A ride, a wing, a swim, a wire: it hops into your bag, and out again when your
// feet are on the ground. The same if it is ever lost or stuck. No three.js here (tools/pets-test.mjs asks it anything).
const CRUMB = 0.22, KEEP = 700, BAG = 0.95; // (BAG: m, how high the bag rides on your back; P.bag: how high it is now, if not that: you swim)
export const NEAR = 1.35, STEP = 0.34, DROP = 9, RISE = 5, FAR = 16; // m: how far behind it keeps; a step it can take; how deep and how high it leaps after you; and further off than this it is not run after any more
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (r, dt) => 1 - Math.exp(-r * dt);

/** floor(x, z, y): where one stands there, coming from about the height y; nudge(q): puts q out of whatever solid it is in, and returns the top of what it stands on;
 *  dry(x, z, y): may it walk there; nap: s till it lies down (0: never); wonder(x, z): something worth a look nearby, { x, z } or null */
export function createFollow({ floor, nudge = () => -Infinity, dry = () => true, nap = 0, wonder = () => null, rnd = Math.random }) {
  const T = []; let total = 0; // the trail: { x, y, z, air, s (m along it) }
  const q = { x: 0, y: 0, z: 0, yaw: 0, v: 0, vx: 0, vz: 0 };
  const a = { x: 0, y: 0, z: 0, yaw: 0, air: 0, flying: 0, look: [0, 0], lie: 0, glad: 0, alert: 0, crouch: 0, tilt: 0, speed: 0, size: 1, shown: false, you: 0, idle: 0 }; // (you: it is by you and looks at you; idle: s it has stood there)
  let mode = 'bag', t = 0, u = 0, k0 = 0, still = 0, stuck = 0, side = 1, sideT = 0, spot = null, leap = null, vP = 0, px = null, py = 0, pz = 0, moving = 0, idle = 0, look = { kind: 'you', t: 0, a: 0 }, seen = null, askT = 0, ready = 0, went = false, eye = null;
  const ground = (x, z, y) => floor(x, z, y);
  function crumb(P) {
    const l = T[T.length - 1], d = l ? Math.hypot(P.x - l.x, P.z - l.z) : 0, air = !P.grounded; if (l && d < CRUMB && air === l.air && Math.abs(P.y - l.y) < 0.6) return;
    if (l) total += Math.max(d, Math.abs(P.y - l.y) * 0.15); T.push({ x: P.x, y: P.y, z: P.z, air, s: total }); if (T.length > KEEP) { T.splice(0, 100); k0 = Math.max(0, k0 - 100); }
  }
  /** the trail s metres along it */
  function at(s, out = {}) { let i = Math.min(k0, T.length - 1); while (i < T.length - 1 && T[i + 1].s <= s) i++; while (i > 0 && T[i].s > s) i--; const p = T[i], n = T[i + 1] || p, f = n === p ? 0 : clamp((s - p.s) / Math.max(1e-6, n.s - p.s), 0, 1); out.x = mix(p.x, n.x, f); out.y = mix(p.y, n.y, f); out.z = mix(p.z, n.z, f); out.air = p.air || n.air; out.i = i; return out; }
  /** its place on the trail: the nearest bit of it, not looked for too far back */
  function join(back = 10) { let best = Infinity; for (let i = T.length - 1; i >= 0 && T[i].s > total - back; i--) { const d = Math.hypot(T[i].x - q.x, T[i].z - q.z) + Math.abs(T[i].y - q.y); if (d < best) { best = d; k0 = i; u = T[i].s; } } return best; }
  function hide() { mode = 'bag'; t = 0; ready = 0; a.shown = false; a.size = 1; leap = spot = null; a.lie = 0; }
  /** may it stand there, coming from q? */
  function good(x, z, y, from = q) { const g = ground(x, z, y + 0.2); if (Math.abs(g - y) > 0.45 || !dry(x, z, g)) return null; const m = ground((x + from.x) / 2, (z + from.z) / 2, y + 0.2); if (Math.abs(m - y) > 0.5) return null; const p = { x, y: g, z, vx: 0, vz: 0 }, top = nudge(p); if (Math.hypot(p.x - x, p.z - z) > 0.03 || top > g + 0.1) return null; return p; }
  /** can it walk straight there from where it is? */
  function level(e) { const d = Math.hypot(e.x - q.x, e.z - q.z), n = Math.ceil(d / 0.3) || 1; let y = q.y; for (let i = 1; i <= n; i++) { const g = ground(mix(q.x, e.x, i / n), mix(q.z, e.z, i / n), y + 0.1); if (Math.abs(g - y) > STEP + 1.7 * d / n) return false; y = g; } return Math.abs(y - e.y) < 0.4; }
  /** somewhere round you to stand: to one side before you, where you see it, on the side it is on */
  function around(P, r, angles) { const at = eye ?? P.face, s = Math.sign(wrap(Math.atan2(q.x - P.x, q.z - P.z) - at)) || 1; for (const m of [s, -s]) for (const w of angles) { const b = at + m * w, p = good(P.x + Math.sin(b) * r, P.z + Math.cos(b) * r, P.y, P); if (p) return p; } return null; }
  function begin(to, y1) { const d = Math.hypot(to.x - q.x, to.z - q.z), dy = y1 - q.y; mode = 'leap'; t = 0; leap = { x0: q.x, y0: q.y, z0: q.z, x1: to.x, y1, z1: to.z, T: clamp(0.27 + 0.05 * d + 0.05 * Math.abs(dy), 0.3, 0.95), H: 0.2 + 0.05 * d + Math.abs(dy) * 0.32, s: to.s }; if (d > 0.1) leap.yaw = Math.atan2(to.x - q.x, to.z - q.z); else leap.yaw = q.yaw; }
  /** one step on, heading for (tx, tz) at speed v: false if the ground won't have it */
  function walk(dt, tx, tz, v, rate) {
    const want = Math.atan2(tx - q.x, tz - q.z), off = wrap(want - q.yaw); q.yaw = wrap(q.yaw + clamp(off, -rate * dt, rate * dt)); const f = clamp(Math.cos(clamp(off, -1.5, 1.5)), 0.12, 1); v *= f;
    let left = v * dt; for (let n = 0; left > 1e-5 && n < 8; n++) { // (in short steps, so that nothing thin is stepped through)
      const d = Math.min(left, 0.2); left -= d; const p = { x: q.x + Math.sin(q.yaw) * d, y: q.y, z: q.z + Math.cos(q.yaw) * d, vx: 0, vz: 0 }; const top = nudge(p); let g = ground(p.x, p.z, q.y + 0.1); if (top > g && top < q.y + STEP) g = top;
      if (Math.abs(g - q.y) > STEP + 1.7 * Math.hypot(p.x - q.x, p.z - q.z) || !dry(p.x, p.z, g)) return false; q.x = p.x; q.z = p.z; q.y = g;
    }
    return true;
  }
  /** can: it may be out (you are on your feet). view: which way the camera looks (rad), so that it stands where one sees it */
  function step(dt, P, can, view = null) {
    dt = Math.max(1e-4, dt); t += dt; went = false; eye = view; const first = px === null, dx = first ? 0 : P.x - px, dz = first ? 0 : P.z - pz, jump = Math.hypot(dx, dz) > 6 + 60 * dt || (!first && Math.abs(P.y - py) > 8); px = P.x; py = P.y; pz = P.z;
    if (first || jump) { T.length = 0; total = 0; k0 = 0; u = 0; vP = 0; if (jump && mode !== 'bag') { hide(); went = true; } ready = jump ? -0.4 : ready; } else vP += (Math.hypot(dx, dz) / dt - vP) * ease(12, dt);
    if (can) crumb(P); moving = vP > 0.6 ? moving + dt : 0; still = vP < 0.3 ? still + dt : 0;
    if (!can && mode !== 'bag' && mode !== 'in') { if (Math.hypot(P.x - q.x, P.z - q.z) > 9) { hide(); went = true; } else { mode = 'in'; t = 0; leap = { x0: q.x, y0: q.y, z0: q.z }; } }
    a.flying = 0; a.crouch = 0; a.alert = 0; a.glad = 0; a.tilt = 0; a.you = 0; let lie = 0, speed = 0; look.t -= dt;
    if (mode === 'bag') {
      a.shown = false; ready = can && P.grounded ? ready + dt : Math.min(ready, 0); if (ready < 0.5) return a;
      q.x = P.x; q.z = P.z; q.y = P.y; q.yaw = P.face; const p = around(P, 1.15, [1.9, 1.5, 2.3, 1.1, 2.8, 0.7]) || (vP > 0.5 && T.length > 8 ? { ...at(total - 1.2) } : null); if (!p || p.air) { ready = 0.2; return a; }
      const b = P.face + Math.PI; mode = 'out'; t = 0; q.x = P.x + Math.sin(b) * 0.25; q.z = P.z + Math.cos(b) * 0.25; q.y = P.y + (P.bag ?? BAG); begin(p, p.y); mode = 'out'; leap.T = 0.5; leap.H = 0.35; a.shown = true; look = { kind: 'you', t: 1.5 };
    }
    if (mode === 'in') { // up into the bag on your back
      const k = clamp(t / 0.32, 0, 1), b = P.face + Math.PI, x = P.x + Math.sin(b) * 0.25, z = P.z + Math.cos(b) * 0.25; q.x = mix(leap.x0, x, k); q.z = mix(leap.z0, z, k); q.y = mix(leap.y0, P.y + (P.bag ?? BAG), k) + 0.5 * 4 * k * (1 - k); if (k < 0.8) q.yaw = Math.atan2(x - leap.x0, z - leap.z0); a.flying = clamp(k, 0.03, 0.97); a.size = mix(1, 0.2, k * k); if (k >= 1) { hide(); return a; }
    } else if (mode === 'leap' || mode === 'out') {
      const L = leap, k = clamp(t / L.T, 0, 1); q.x = mix(L.x0, L.x1, k); q.z = mix(L.z0, L.z1, k); q.y = mix(L.y0, L.y1, k) + L.H * 4 * k * (1 - k); q.yaw = wrap(q.yaw + clamp(wrap(L.yaw - q.yaw), -14 * dt, 14 * dt)); a.flying = clamp(k, 0.03, 0.97); if (mode === 'out') a.size = mix(0.25, 1, Math.min(1, k * 1.4)); q.v = Math.hypot(L.x1 - L.x0, L.z1 - L.z0) / L.T;
      if (k >= 1) { q.x = L.x1; q.y = L.y1; q.z = L.z1; a.size = 1; const was = mode; mode = 'go'; t = 0; stuck = 0; if (was === 'leap' && L.s !== undefined) { u = L.s; } else join(); leap = null; q.v = Math.min(q.v, vP + 1); }
    } else if (mode === 'go') {
      let c = {}; // (its place on the trail goes on as it does)
      while (k0 < T.length - 1) { const n = T[k0 + 1], p = T[k0]; if (Math.hypot(n.x - q.x, n.z - q.z) <= Math.hypot(p.x - q.x, p.z - q.z) + 1e-6 || Math.hypot(n.x - q.x, n.z - q.z) < 0.6) k0++; else break; } u = Math.max(T[k0] ? T[k0].s : 0, 0);
      const gap = NEAR + 0.07 * Math.min(vP, 14), behind = total - gap - u, away = Math.hypot(P.x - q.x, P.z - q.z); let v = behind <= 0 ? Math.max(0, vP * 0.9 + behind * 3) : Math.min(vP + behind * 2.4, vP * 1.5 + 6); if (away < gap * 0.8 && behind < 0.5) v = Math.min(v, vP * 0.7); if (v < 0.15) v = 0; q.v += (v - q.v) * ease(v > q.v ? 6 : 9, dt);
      if ((sideT -= dt) < 0) { sideT = 3 + rnd() * 5; side = (rnd() < 0.5 ? -1 : 1) * (0.35 + rnd() * 0.5); }
      at(Math.min(total, u + 0.45 + 0.17 * q.v), c); const n = at(Math.min(total, u + 0.9 + 0.17 * q.v)), w = Math.hypot(n.x - c.x, n.z - c.z); let tx = c.x, tz = c.z; if (w > 0.05 && !c.air) { const ox = -(n.z - c.z) / w * side, oz = (n.x - c.x) / w * side; if (good(c.x + ox, c.z + oz, c.y, c)) { tx += ox; tz += oz; } }
      let ok = true; if (q.v > 0.05) { ok = walk(dt, tx, tz, q.v, 7 + q.v * 0.5); if (!ok) { ok = walk(dt, c.x, c.z, Math.min(q.v, 4), 30); } speed = q.v; }
      if (!ok || (c.air ? Math.abs(c.y - q.y) > 0.6 && !flat(c) : Math.abs(c.y - q.y) > 0.55 + 1.7 * Math.hypot(c.x - q.x, c.z - q.z))) { // the ground won't have it: after you, in a leap, to where you came down
        let j = k0; while (j < T.length && (T[j].air || T[j].s < u + 0.3 || Math.abs(ground(T[j].x, T[j].z, T[j].y + 0.1) - T[j].y) > 0.5 || !dry(T[j].x, T[j].z, T[j].y) || (Math.abs(T[j].y - q.y) < STEP && Math.hypot(T[j].x - q.x, T[j].z - q.z) < 0.6))) j++;
        if (j < T.length) { const e = T[j], d = Math.hypot(e.x - q.x, e.z - q.z), dy = e.y - q.y; if (dy > RISE || dy < -DROP || d > 14) { hide(); went = true; return a; } k0 = j; begin(e, e.y); } else { q.v = 0; speed = 0; stuck += dt * 0.5; a.alert = 1; }
      }
      if (behind > 1 && speed < 0.4 && mode === 'go') stuck += dt; else stuck = Math.max(0, stuck - dt * 2); if (stuck > 1.6 || away > FAR + vP * 0.8 || Math.abs(P.y - q.y) > 14) { hide(); went = true; return a; }
      if (away < 0.6 && vP > 0.4 && speed < 0.6) { const b = P.face + (Math.sign(wrap(Math.atan2(q.x - P.x, q.z - P.z) - P.face)) || 1) * 1.6; if (walk(dt, q.x + Math.sin(b), q.z + Math.cos(b), 1.6, 12)) speed = 1.6; } // (out of your way)
      if (still > 0.35 && P.grounded && mode === 'go') { mode = 'near'; t = 0; idle = 0; spot = around(P, 1.3, [1.25, 1.5, 0.95, 1.8, 0.65]); const e = spot || (Math.abs(P.y - q.y) > 0.5 ? { x: P.x, y: P.y, z: P.z } : null); if (e && !level(e)) { if (P.y - q.y > RISE || q.y - P.y > DROP) { hide(); went = true; return a; } begin(e, e.y); } // (you are up on something: up beside you)
        look = { kind: 'you', t: 2.4 }; askT = 0.8; }
    } else if (mode === 'near') {
      idle += dt; const d = spot ? Math.hypot(spot.x - q.x, spot.z - q.z) : 0; const away = Math.hypot(P.x - q.x, P.z - q.z);
      if ((moving > 0.12 && away > 1.1) || moving > 0.5 || away > 2.9 || (P.grounded && still > 0.3 && Math.abs(P.y - q.y) > 0.5 && !level(P))) { if (a.lie > 0.15) { a.lie = Math.max(0, a.lie - dt / 0.3); lie = a.lie; q.v = 0; } else { mode = 'go'; t = 0; stuck = 0; a.lie = 0; join(); } } else {
        if (d > 0.12) { const v = clamp(d * 2.2, 0.35, 2.1); q.v += (v - q.v) * ease(6, dt); if (!walk(dt, spot.x, spot.z, q.v, 9)) spot = null; speed = q.v; idle = Math.min(idle, 1); } else {
          q.v = 0; if ((askT -= dt) < 0) { askT = 4; seen = wonder(q.x, q.z); }
          if (seen && look.t < 0 && look.kind !== 'wonder' && (look.told !== true)) look = { kind: 'wonder', t: 2.6, told: true }; else if (look.t < 0) { const r = rnd(); look = r < 0.55 ? { kind: 'you', t: 1.2 + rnd() * 2, told: look.told } : { kind: 'about', t: 0.7 + rnd() * 1.4, a: (rnd() - 0.5) * 2, b: (rnd() - 0.4) * 0.5, told: look.told }; if (look.told && idle > 14 && rnd() < 0.3) look.told = false; }
          const to = look.kind === 'wonder' && seen ? Math.atan2(seen.x - q.x, seen.z - q.z) : Math.atan2(P.x - q.x, P.z - q.z), face = look.kind === 'wonder' ? to : wrap(to + 0.75 * (Math.sign(wrap(q.yaw - to)) || 1)); if (Math.abs(wrap(face - q.yaw)) > (look.kind === 'wonder' ? 0.5 : 1.0)) q.turn = true; if (q.turn) { const o = wrap(face - q.yaw); q.yaw = wrap(q.yaw + clamp(o * 5, -3.2, 3.2) * dt); if (Math.abs(o) < 0.08) q.turn = false; }
          if (nap && idle > nap && look.kind !== 'wonder') lie = 1; if (look.kind === 'wonder') a.alert = 1; if (look.kind === 'you' && lie === 0) a.glad = idle < 4 ? 1 : 0.35;
        }
      }
    }
    a.lie = lie > a.lie ? Math.min(lie, a.lie + dt / 1.1) : mode === 'near' && lie < a.lie ? Math.max(lie, a.lie - dt / 0.5) : lie;
    // where it looks
    { const to = mode === 'near' && look.kind === 'about' ? q.yaw + look.a : mode === 'near' && look.kind === 'wonder' && seen ? Math.atan2(seen.x - q.x, seen.z - q.z) : Math.atan2(P.x - q.x, P.z - q.z), near = mode === 'near' || (mode === 'go' && speed < 0.4); const y = near ? clamp(wrap(to - q.yaw), -1.25, 1.25) : 0, up = near ? (look.kind === 'about' ? look.b || 0 : look.kind === 'wonder' ? -0.12 : -Math.atan2(1.25, Math.max(0.6, Math.hypot(P.x - q.x, P.z - q.z))) * 0.75) : 0; a.look[0] = y; a.look[1] = up; a.idle = mode === 'near' ? idle : 0; if (mode === 'near' && look.kind === 'you' && speed === 0) { a.you = 1; if (idle > 1.2 && idle < 3) a.tilt = 0.22; } }
    a.x = q.x; a.y = q.y; a.z = q.z; a.yaw = q.yaw; a.speed = speed; a.shown = true; return a;
  }
  /** is the ground under a bit of the trail that went through the air to be walked all the same (a jump on level ground)? */
  function flat(c) { const g = ground(c.x, c.z, q.y + 0.3); return Math.abs(g - q.y) < STEP + 1.7 * Math.hypot(c.x - q.x, c.z - q.z); }
  return {
    a, step, hide, get mode() { return mode; }, /** it was lost sight of just now, and is in the bag */ get went() { return went; }, get trail() { return T; },
    /** everything moved by so much at once (once round the curled hills: curl/loop.js) */
    shift(dx, dz) { if (px !== null) { px += dx; pz += dz; } q.x += dx; q.z += dz; a.x += dx; a.z += dz; for (const p of T) { p.x += dx; p.z += dz; } if (leap) { for (const k of ['x0', 'x1']) if (leap[k] !== undefined) leap[k] += dx; for (const k of ['z0', 'z1']) if (leap[k] !== undefined) leap[k] += dz; } if (spot) { spot.x += dx; spot.z += dz; } },
  };
}
