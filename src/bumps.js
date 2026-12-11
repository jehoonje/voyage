// Bumper cars. Rides and boats that run into each other — your buggy into someone's hovercraft, two boats on the
// water — knock apart: each is thrown back off the other with a little spin, a thump and a boing, and a puff of
// dust or spray where they met. Each player works out their own side of it (the other does the same on theirs),
// so it needs nothing sent over the network.
import { VEHICLES } from './vehicles.js';
import { BOATS } from './raft.js';
import { WATER_LEVEL } from './world.js';

const COOL = 0.45; // s before the same two can knock again
const radiusOf = (md) => {
  const [k, kind] = String(md || '').split(':');
  if (k === 'r' && VEHICLES[kind]) return VEHICLES[kind].radius + 0.15;
  if (k === 'b' && BOATS[kind]) return Math.max(0.9, BOATS[kind].halfW * 1.35);
  return 0;
};

export function createBumps({ vehicles, raft, net, fx, sfx }) {
  const cool = new Map(); // other id → seconds left
  /** what you are on now: { o (its state), md, x, z, r, vx, vz } or null */
  function mine() {
    if (vehicles.riding && vehicles.vehicle) {
      const v = vehicles.vehicle;
      return { o: v, md: 'r:' + v.kind, x: v.x, z: v.z, r: VEHICLES[v.kind].radius + 0.15, vx: Math.sin(v.hdg) * v.spd, vz: Math.cos(v.hdg) * v.spd, water: !!VEHICLES[v.kind].amphibious };
    }
    if (raft.aboard && raft.raft) {
      const r = raft.raft;
      if (r.remote) return null; // riding along on someone's boat: it's theirs that knocks (and not into itself)
      return { o: r, md: 'b:' + r.kind, x: r.x, z: r.z, r: Math.max(0.9, BOATS[r.kind].halfW * 1.35), vx: Math.sin(r.hdg) * r.speed, vz: Math.cos(r.hdg) * r.speed, water: true, boat: true };
    }
    return null;
  }
  return {
    /** every frame, before the rides move */
    update(dt) {
      for (const [id, t] of cool) { if (t - dt <= 0) cool.delete(id); else cool.set(id, t - dt); }
      const me = mine();
      if (!me) return;
      const others = net && net.rides ? net.rides() : [];
      for (const o of others) {
        const r2 = radiusOf(o.md); if (!r2) continue;
        const dx = me.x - o.x, dz = me.z - o.z, d = Math.hypot(dx, dz), touch = me.r + r2;
        if (d >= touch || d < 1e-3 || cool.has(o.id)) continue;
        const nx = dx / d, nz = dz / d;
        const ovx = Math.sin(o.f) * o.v, ovz = Math.cos(o.f) * o.v;
        const closing = -((me.vx - ovx) * nx + (me.vz - ovz) * nz); // how fast the two were coming together
        if (closing < 0.4 && touch - d < 0.25) continue; // only brushing past
        cool.set(o.id, COOL);
        const k = Math.min(1, Math.max(0.25, closing / 9));
        const J = 2.6 + Math.max(0, closing) * 1.15; // thrown back harder the harder you hit
        me.o.kx = (me.o.kx || 0) + nx * J; me.o.kz = (me.o.kz || 0) + nz * J;
        me.o.kspin = ((me.o.kspin || 0) + (Math.random() < 0.5 ? -1 : 1) * (1.2 + 2.2 * k));
        if (me.boat) me.o.speed *= -0.3; else me.o.spd *= -0.3; // the shove takes the way off
        // and out of each other at once, half each (they do their half)
        me.o.x += nx * (touch - d) * 0.5; me.o.z += nz * (touch - d) * 0.5;
        const cx = o.x + nx * r2, cz = o.z + nz * r2;
        if (me.water) fx.splash(cx, WATER_LEVEL + 0.15, cz, Math.round(5 + 8 * k)); else fx.smoke(cx, (me.o.y || 0) + 0.4, cz, Math.round(2 + 4 * k), 0xd6ccb8);
        if (sfx && sfx.bump) sfx.bump(k);
        if (navigator.vibrate) try { navigator.vibrate(Math.round(25 + 50 * k)); } catch { /* none */ }
      }
    },
  };
}
