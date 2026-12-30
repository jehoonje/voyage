// Where the little whale goes (shore.js decides, swimmer.js moves the body). It does not come along on land: it lives in the water, and when you come to
// the water's edge, or into it, it swims in from out of sight. It comes and goes as the rays that race the UFO do on the other side
// (other/wild.js createRace): from far ahead and well to one side, down in the deep at first with only the stirred water to be seen, closing in
// and leaping as it comes; it holds its place by you by your own movement; and when you leave the water it turns away
// and is gone the way it came. No three.js here (tools/pets-test.mjs asks it anything).
export const EDGE = 15, FAR = 62, LEAST = 20, WET = 0.75, QUICK = 21; // m: this near the water it comes; from so far off, and at the very least; how deep it needs it; m/s: quicker than this it lets you go
const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (r, dt) => 1 - Math.exp(-r * dt), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** depth(x, z): m of water there (0 or less: land); surf(x, z): the height of the waves; splash(x, z, n, up): water thrown up; blow(x, y, z): its breath */
export function createShore({ depth, surf = () => 0, splash = () => {}, blow = () => {}, rnd = Math.random }) {
  const w = { x: 0, y: -3, z: 0, vx: 0, vz: 0, yaw: 0, speed: 0, climb: 0, wave: 0, happy: 0, arch: 0, shown: false, k: 0 };
  let mode = 'away', t = 0, gone = 1.2, look = 0, at = null, was = null, out = 0, leap = null, leapT = 0, greet = 6, hi = null, blowT = 2, orbit = 0, side = 1, vx = 0, vz = 0, from = null, wash = 0, still = 0, none = true;
  const wet = (x, z, d = WET) => depth(x, z) > d;
  /** m of open water that way, up to `far` */
  const open = (x, z, a, far) => { let r = 2; while (r < far && wet(x + Math.sin(a) * r, z + Math.cos(a) * r, 1.05)) r += 2.5; return Math.min(r - 2.5, far); };
  /** the place by you that is its own, or null where there is no water for it. view: the way the camera looks */
  function place(P, view, afloat, boat) {
    const sp = Math.hypot(vx, vz);
    if (afloat) { const h = sp > 0.8 ? Math.atan2(vx, vz) : view, c = Math.cos(h), s = Math.sin(h), L = boat ? 3.6 : 2, F = (boat ? 4.2 : 3.4) + Math.min(3, sp * 0.3); for (const m of [side, -side]) for (const [l, f] of [[L, F], [L * 1.4, 0], [L * 0.8, -2.5], [L * 1.4, F + 2]]) { const x = P.x + c * l * m + s * f, z = P.z - s * l * m + c * f; if (wet(x, z)) { side = m; return { x, z }; } } return null; }
    let best = null, least = Infinity;
    for (let i = 0; i < 24; i++) { const a = view + (i / 24) * TAU; for (let r = 1.6; r <= EDGE; r += 1.2) { const x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r; if (!wet(x, z)) continue; const v = r - 11 * Math.cos(wrap(a - view)) + (at ? Math.min(3, Math.hypot(at.x - x, at.z - z) * 0.35) : 0); if (v < least) { least = v; best = { x, z, a, r }; } break; } }
    if (best) for (const e of [1.5, 0.8]) { const x = best.x + Math.sin(best.a) * e, z = best.z + Math.cos(best.a) * e; if (wet(x, z, 0.85)) return { x, z }; } return best;
  }
  /** where from: far off over open water, before you and a little to one side (a phone held upright sees only so far round) */
  function start(p, view) { let best = null, top = -Infinity; for (let i = 0; i < 32; i++) { const a = view + (i / 32) * TAU, l = open(p.x, p.z, a, FAR); if (l < LEAST) continue; const o = Math.abs(wrap(a - view)), v = l / FAR * 9 - (o - 0.16) ** 2 * 6; if (v > top) { top = v; best = { a, l }; } } return best; }
  /** on by its own speed: never onto the land. If the way is shut it looks for the nearest that is open */
  function go(dt, tx, tz, quick) {
    w.vx += (tx - w.vx) * ease(quick, dt); w.vz += (tz - w.vz) * ease(quick, dt); const v = Math.hypot(w.vx, w.vz); if (v < 1e-3) return;
    const h = Math.atan2(w.vx, w.vz), ahead = Math.max(0.5, v * 0.35); for (const o of [0, 0.35, -0.35, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9]) { const a = h + o, x = w.x + Math.sin(a) * v * dt, z = w.z + Math.cos(a) * v * dt; if (!wet(x, z, 0.65) || (o === 0 && !wet(w.x + Math.sin(a) * ahead, w.z + Math.cos(a) * ahead, 0.65) && wet(w.x, w.z, 0.65))) continue; w.x = x; w.z = z; if (o) { w.vx = Math.sin(a) * v; w.vz = Math.cos(a) * v; } return; } w.vx *= 0.5; w.vz *= 0.5;
  }
  function jump(big) { if (leap || depth(w.x, w.z) < 1.4) return; const T = big ? 0.95 : 0.75; leap = { t: 0, T, H: big ? 1.5 : 0.95 }; splash(w.x, w.z, big ? 20 : 12, big ? 3.6 : 2.6); }
  function step(dt, P, { can = true, view = 0, afloat = false, dive = false, boat = false } = {}) {
    dt = Math.max(1e-4, dt); t += dt; if (was && Math.hypot(P.x - was.x, P.z - was.z) > 8 + 60 * dt) { mode = 'away'; gone = 1; w.shown = false; at = null; none = true; look = 0; vx = vz = 0; } else if (was) { vx += ((P.x - was.x) / dt - vx) * ease(6, dt); vz += ((P.z - was.z) / dt - vz) * ease(6, dt); } was = { x: P.x, z: P.z };
    const sp = Math.hypot(vx, vz); if ((look -= dt) < 0) { look = mode === 'away' ? 0.5 : 0.2; const n = can && sp < QUICK ? place(P, view, afloat, boat) : null; none = !n; if (n) at = n; } still = sp < 0.4 ? still + dt : 0;
    if (mode === 'away') { w.shown = false; gone -= dt; if (none || !at) { gone = Math.max(gone, 0.6); return w; } if (gone > 0) return w; from = start(at, view); if (!from) { gone = 2; return w; } mode = 'come'; t = 0; w.x = at.x + Math.sin(from.a) * from.l; w.z = at.z + Math.cos(from.a) * from.l; w.yaw = wrap(from.a + Math.PI); w.vx = Math.sin(w.yaw) * 8; w.vz = Math.cos(w.yaw) * 8; w.y = Math.max(-3, -depth(w.x, w.z) + 0.5); w.k = 0; w.climb = 0; leap = hi = null; leapT = 1.9; out = 0; w.shown = true; }
    if (none) { out += dt; if (mode !== 'go' && out > 1.6) { mode = 'go'; t = 0; hi = null; const s = start(w, view); from = s || from; } } else { out = 0; if (mode === 'go' && t > 1.2 && at && Math.hypot(w.x - at.x, w.z - at.z) < 30) mode = 'come'; }
    let deep = 0; w.k = Math.min(1, w.k + dt / 0.7); w.wave = Math.max(0, w.wave - dt * 3); w.happy = Math.max(0, w.happy - dt * 4); w.arch += (0 - w.arch) * ease(5, dt);
    const d = at ? Math.hypot(at.x - w.x, at.z - w.z) : 0; if ((leapT -= dt) < -20) leapT = 0;
    if (mode === 'come' && at) {
      const v = clamp(d * 1.1, 2.2, 10.5) + sp * 0.8, nx = (at.x - w.x) / (d || 1), nz = (at.z - w.z) / (d || 1); go(dt, nx * v, nz * v, 2.6); deep = 2.6 * (1 - ss(0.9, 2.6, t)); if (leapT < 0 && d > 7 && deep < 0.2) { jump(true); leapT = 2.1; } if (d < 3) { mode = 'with'; t = 0; greet = 0.5; orbit = 0; }
    } else if (mode === 'with' && at) {
      let tx = at.x, tz = at.z; const calm = still > 0.6; if (calm && !hi) { orbit += dt * 0.42; const a = orbit, r = 1.5; const x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r; if (wet(x, z)) { tx = x; tz = z; } }
      const ex = tx - w.x, ez = tz - w.z, e = Math.hypot(ex, ez), pull = Math.min(calm ? 1.1 : 6 + sp * 0.4, e * 1.5) / (e || 1); go(dt, vx * (calm ? 0 : 1) + ex * pull, vz * (calm ? 0 : 1) + ez * pull, hi ? 6 : 3.2); if (hi) { w.vx *= 1 - ease(5, dt); w.vz *= 1 - ease(5, dt); }
      greet -= dt; if (calm && greet < 0 && !hi && !dive && e < 3.5) { hi = { t: 0 }; greet = 7 + rnd() * 6; } if (sp > 2 && leapT < 0 && !dive) { jump(sp > 5); leapT = 3.5 + rnd() * 4; }
      if (hi) { hi.t += dt; if (hi.t > 2.6 || !calm) hi = null; } if (e > 26) { mode = 'come'; t = 3; }
    } else { // off again, the way it came
      const a = from ? from.a : view, v = t < 0.8 ? 3 : 8; go(dt, Math.sin(a) * v, Math.cos(a) * v, 1.8); deep = 3 * ss(1.0, 2.4, t); if (t > 0.9 && t < 0.9 + dt * 1.5) { splash(w.x, w.z, 10, 2.2); } w.arch = t > 0.7 && t < 1.8 ? -0.5 : w.arch; if (t > 3.4) { mode = 'away'; gone = 2.5; w.shown = false; }
    }
    // up and down: the swell, the deep, a leap; or with a diver, by their side
    const s = surf(w.x, w.z), bed = -depth(w.x, w.z); let y = s - 0.03 - deep, rise = 0; if (dive && at) y = Math.min(s - 0.6, P.y + 0.7); if (hi && !dive) { const k = Math.sin(Math.min(1, hi.t / 2.6) * Math.PI); y += 0.24 * k; w.wave = ss(0.35, 0.8, k); w.happy = hi.t > 1 && hi.t < 1.7 ? 1 : w.happy; }
    y = Math.max(y, bed + 0.45); if (leap) { leap.t += dt; const k = leap.t / leap.T; if (k >= 1) { splash(w.x, w.z, 22, 3.8); leap = null; w.y = y; } else { rise = leap.H * 4 * k * (1 - k); w.y += (y + rise - w.y) * ease(40, dt); w.climb += (Math.cos(k * Math.PI) * 0.95 - w.climb) * ease(14, dt); } }
    const v = Math.hypot(w.vx, w.vz); if (!leap) { const y0 = w.y; w.y += (y - w.y) * ease(dive ? 2.5 : 5, dt); const c = hi && !dive ? 0.62 * Math.sin(Math.min(1, hi.t / 2.6) * Math.PI) : clamp(Math.atan2((w.y - y0) / dt, Math.max(2.5, v)), -0.8, 0.8); w.climb += (c - w.climb) * ease(5, dt); }
    const face = hi ? Math.atan2(P.x - w.x, P.z - w.z) : v > 0.25 ? Math.atan2(w.vx, w.vz) : w.yaw; w.yaw = wrap(w.yaw + clamp(wrap(face - w.yaw) * (hi ? 3 : 4.5), -3, 3) * dt); w.speed = v;
    // its breath, and the water it stirs
    if ((blowT -= dt) < 0 && !leap && !dive && w.y > s - 0.2 && w.shown && mode !== 'go') { blowT = 5 + rnd() * 6; blow(w.x + Math.sin(w.yaw) * 0.1, w.y + 0.42, w.z + Math.cos(w.yaw) * 0.1); } if ((wash -= dt) < 0 && v > 3 && !leap && !dive && w.shown) { wash = 0.09; splash(w.x - Math.sin(w.yaw) * 0.6, w.z - Math.cos(w.yaw) * 0.6, 2, 0.9); }
    w.shown = mode !== 'away'; return w;
  }
  return { w, step, get mode() { return mode; }, hide() { mode = 'away'; gone = 1; w.shown = false; was = null; at = null; none = true; }, shift(dx, dz) { w.x += dx; w.z += dz; if (was) { was.x += dx; was.z += dz; } if (at) { at.x += dx; at.z += dz; } } };
}
