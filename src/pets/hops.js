// Going by hops (hopper.js, bouncer.js): it is only ever moved in the air. Down on the ground it stays where it is, and is off again to where
// the way it goes (follow.js) will have got to by the time it lands; so whatever the pace, nothing slides.
import { clamp, ss, mix, wrap, ease } from './rig.js';

export const HOP = { ground: 0.15, quick: 0.05, far: 0.42, start: 0.16 }; // s down between two hops (at a run); s in the air (a long one); m it lets itself be left behind before it goes

/** high: how high it goes for its pace (1: the frog); rest: how long it stays down (1) */
export function createHops({ high = 1, rest: stay = 1 } = {}) {
  const pos = { x: 0, y: 0, z: 0 }; let yaw = 0;
  const st = { set: false, mode: 'sit', t: 0, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, yaw0: 0, yaw1: 0, air: 0.3, apex: 0.1, joy: 0, vx: 0, vz: 0 };
  const h = { pos, st, get yaw() { return yaw; }, sp: 0, k: 0, lift: 0, stretch: 0, tuck: 0, tip: 0, /** it came down just now, this hard (0: it didn't) */ hit: 0,
    /** up on the spot, so high (m) */
    joy(apex, air = 0.3) { if (st.mode !== 'sit') return false; off(0, 0, apex, air); return true; }, reset() { st.set = false; }, step };
  function off(sp, far, apex = 0, air = 0) {
    st.mode = 'air'; st.t = 0; st.x0 = pos.x; st.y0 = pos.y; st.z0 = pos.z; st.yaw0 = yaw; st.joy = apex ? 1 : 0;
    st.air = apex ? air : clamp(0.2 + 0.05 * Math.max(sp, far * 2), 0.22, HOP.far); st.apex = apex || clamp(0.05 + 0.055 * sp + far * 0.05, 0.05, 0.55) * high;
  }
  function step(a, dt, ground) {
    h.hit = 0;
    if (!st.set || Math.hypot(a.x - pos.x, a.z - pos.z) > 3.5 + a.speed) { st.set = true; pos.x = a.x; pos.y = a.y; pos.z = a.z; yaw = a.yaw; st.px = a.x; st.pz = a.z; st.vx = st.vz = 0; st.mode = 'sit'; st.t = 1; }
    const r = ease(16, dt); st.vx += ((a.x - st.px) / dt - st.vx) * r; st.vz += ((a.z - st.pz) / dt - st.vz) * r; st.px = a.x; st.pz = a.z; st.t += dt; const sp = h.sp = Math.hypot(st.vx, st.vz);
    h.lift = h.stretch = h.tuck = h.tip = h.k = 0;
    if (a.flying > 0) { pos.x = a.x; pos.y = a.y + a.air; pos.z = a.z; yaw = a.yaw; st.mode = 'fly'; h.k = a.flying; h.stretch = ss(0.45, 0.05, a.flying); h.tuck = ss(0.4, 0.9, a.flying); h.lift = 1; h.tip = -Math.cos(a.flying * Math.PI) * 0.4; } else if (st.mode === 'fly') { st.mode = 'sit'; st.t = 0; pos.x = a.x; pos.y = a.y; pos.z = a.z; h.hit = 5; }
    if (st.mode === 'sit') {
      const far = Math.hypot(a.x - pos.x, a.z - pos.z), round = Math.abs(wrap(a.yaw - yaw)), rest = mix(HOP.ground, HOP.quick, ss(1, 8, sp)) * stay; pos.y = ground(pos.x, pos.z);
      if (st.t > rest && (sp > 0.5 ? far > HOP.start * 0.5 : far > HOP.start || round > 0.5)) off(sp, far);
    }
    if (st.mode === 'air') {
      const k = h.k = clamp(st.t / st.air, 0, 1), left = Math.max(0, st.air - st.t), hold = sp > 0.5 ? mix(HOP.ground, HOP.quick, ss(1, 8, sp)) * 0.5 * stay : 0;
      if (!st.joy) { const gx = a.x + st.vx * (left + hold), gz = a.z + st.vz * (left + hold), e = k < 0.08 ? 1 : ease(14, dt); if (k < 0.08) { st.x1 = gx; st.z1 = gz; } else { st.x1 += (gx - st.x1) * e; st.z1 += (gz - st.z1) * e; } } else if (k < 0.08) { st.x1 = st.x0; st.z1 = st.z0; }
      st.y1 = ground(st.x1, st.z1); st.yaw1 = st.yaw0 + wrap(a.yaw - st.yaw0);
      pos.x = mix(st.x0, st.x1, k); pos.z = mix(st.z0, st.z1, k); pos.y = Math.max(mix(st.y0, st.y1, k) + st.apex * 4 * k * (1 - k), ground(pos.x, pos.z)); yaw = mix(st.yaw0, st.yaw1, ss(0, 0.8, k));
      h.stretch = ss(0.0, 0.16, k) * ss(0.72, 0.4, k); h.tuck = ss(0.5, 0.85, k); h.lift = 1; const run = clamp(Math.hypot(st.x1 - st.x0, st.z1 - st.z0) * 1.4, 0, 1); h.tip = (-0.5 * (1 - k * 1.7)) * run;
      if (k >= 1) { st.mode = 'sit'; st.t = 0; pos.x = st.x1; pos.y = st.y1; pos.z = st.z1; yaw = st.yaw1; h.hit = 3 + st.apex * 9; h.lift = 0; h.stretch = h.tuck = 0; }
    }
    return h;
  }
  return h;
}
