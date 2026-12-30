// The animal masks (rewards.js: beast): put one on and you go about as the animal, on its own four feet. The body, the
// coat and the way it moves are the wild ones' own (animals.js, animalRig.js), only it goes where you go. Whoever is
// near you sees it too (net.js sends which one).
import * as THREE from 'three';
import { stretchFor } from '../animalCoat.js';
import { sample } from '../world.js';

/** size: beside the wild one (a hare the size of a hare would be lost in the grass); eye: how much lower the camera looks (m);
 *  pace, jump (m), hurt: what being it does; tag: how high a name stands over it (m) */
export const BEASTS = {
  rabbit: { size: 2.5, eye: 0.55, pace: 1.15, jump: 1.2, hurt: 1, tag: 1.15 },
  deer: { size: 1.05, eye: 0, pace: 1.4, jump: 0.5, hurt: 1, tag: 2.2 },
  boar: { size: 1.2, eye: 0.35, pace: 1.2, jump: 0, hurt: 0.7, tag: 1.55 },
  wolf: { size: 1.3, eye: 0.25, pace: 1.3, jump: 0.3, hurt: 0.85, tag: 1.65 },
  bear: { size: 1.1, eye: 0, pace: 1.1, jump: 0, hurt: 0.5, tag: 1.95 },
};
export const BEAST_KINDS = Object.keys(BEASTS); // (their order is what goes over the net: add at the end)
const POP = 0.28, REST = 7, FLAT = 0.4; // s: growing to its size; standing before it grazes or looks round; m: further than this off the land, it stands on something

/** may it graze, does it rear: how an animal passes the time while you stand */
const idle = (kind, t) => { const u = t % 26; if (t < 2.5) return 'alert'; if (kind === 'wolf') return u < 14 ? 'rest' : 'roam'; if (kind === 'bear') return 'rest'; return u > REST && u < 20 ? 'graze' : 'alert'; };

/** one body that goes where someone goes. animals: the wild ones (they lend it); scene: () => the one it is in now (asked as it is put on);
 *  ground(x, z): the land there (home's, or the other side's: other/) */
export function createBeast(where, animals, ground = (x, z) => sample(x, z).h) {
  let scene = null, b = null, kind = '', pop = 0, still = 0, flat = null, tip = 0, wait = 0, off_ = 0, vy = 0, lastY = null;
  const a = { x: 0, y: 0, z: 0, hdg: 0, want: 0, speed: 0, state: 'roam', t: 0, seed: 0, scale: 1, side: 1, biteT: 0, flinch: 0, antler: 1, dead: false };
  const here = typeof where === 'function' ? where : () => where;
  function off() { if (b) { scene.remove(b.holder); b.holder.scale.setScalar(1); animals.giveBack(b); } b = null; kind = ''; }
  return {
    get kind() { return kind; }, get body() { return b; }, get state() { return a; },
    /** put on in another land than the one it is asked about in now */
    get strayed() { return !!b && scene !== here(); },
    /** kind: which animal, or '' for none. True once it is so (its body may still be on its way) */
    be(k) {
      if (k === kind) return true;
      if (k && !animals.ready) return false;
      off(); if (!k) return true;
      b = animals.lend(k); if (!b) return false;
      kind = k; pop = 0; still = 0; flat = null; tip = 0; wait = 0; off_ = 0; vy = 0; lastY = null; a.air = false; a.scale = BEASTS[k].size; a.seed = 1 + Math.random() * 50; a.placed = false;
      b.rig.reset(); b.holder.visible = true; scene = here(); scene.add(b.holder); return true;
    },
    /** p: { x, y, z, face, grounded, vy }, v: how fast (m/s); cam: the camera */
    update(dt, now, p, v, cam) {
      if (!b) return;
      const h = ground(p.x, p.z), up = p.y - h;
      // on the land its feet find the land; on a bridge, a floor or a roof they stand level; in the air it goes on as it was
      let other = false; if (p.grounded) { const was = flat; flat = Math.abs(up) > FLAT ? p.y : null; other = (was === null) !== (flat === null); }
      const under = flat === null ? ground : () => flat; if (other) b.rig.reground(under);
      // off the ground (not for the blink a bump takes): it leaps, its feet leaving the land alone till it is down again
      if (dt > 0) { const w = lastY === null ? 0 : Math.max(-30, Math.min(30, (p.y - lastY) / dt)); vy += (w - vy) * Math.min(1, dt * 25); } lastY = p.y;
      off_ = p.grounded ? 0 : off_ + dt; a.air = off_ > 0.05; a.py = p.y; if (a.air) a.vy = vy;
      still = v < 0.25 ? still + dt : 0; pop = Math.min(1, pop + dt / POP);
      a.x = p.x; a.z = p.z; a.hdg = a.want = p.face; a.speed = v; a.state = v < 0.25 ? idle(kind, still) : v > 6 && kind !== 'wolf' && kind !== 'bear' ? 'flee' : 'roam';
      a.t = kind === 'bear' && still % 26 > 12 && still % 26 < 16 ? 1.2 : 0; a.seed = kind === 'bear' ? 0 : a.seed; // (a bear stands up for a look round, now and then)
      const s = BEASTS[kind].size * (1 - (1 - pop) ** 3 * 0.75), d = cam ? cam.position.distanceTo(b.holder.position) : 5;
      wait += dt; b.tick = (b.tick || 0) + 1; if (d < 40 || b.tick % 2 === 0) { b.rig.update(a, wait, now / 1000, under); wait = 0; }
      tip += ((a.air ? Math.max(-0.34, Math.min(0.3, -vy * 0.04)) : 0) - tip) * Math.min(1, dt * 7);
      b.holder.position.set(p.x, a.y, p.z); b.holder.rotation.set(tip, p.face, 0); b.holder.scale.setScalar(s);
      b.mesh.userData.level = stretchFor(b.mesh.geometry, d); b.mesh.castShadow = d < 45;
    },
    off,
  };
}

/** you: which one you are now, and what that does. ctx: scene, animals, worn() → kind or '', free() → may you be one now,
 *  puff(x, y, z), P, camera, hero */
export function createMask(ctx) {
  const me = createBeast(ctx.scene, ctx.animals, ctx.ground), NONE = { pace: 1, jump: 0, hurt: 1, eye: 0 };
  let calm = 0, eye = 0, hid = false;
  const show = (on) => { if (hid === on) return; hid = on; ctx.hero.root.visible = !on; };
  return {
    get kind() { return me.kind; }, get power() { return BEASTS[me.kind] || NONE; }, get id() { return me.kind ? BEAST_KINDS.indexOf(me.kind) + 1 : 0; }, get eye() { return eye; }, me,
    /** each frame, after the walker's own body is posed. posed: that body is about something only it can do */
    update(dt, now, posed) {
      const w = ctx.worn(), can = w && !posed && ctx.free(), want = can ? w : ''; calm = can ? calm + dt : 0;
      if (want !== me.kind && (!want || calm > 0.25)) { if (me.be(want)) { ctx.puff(ctx.P.x, ctx.P.y + 0.6, ctx.P.z); if (!want) show(false); } }
      if (me.kind) { me.update(dt, now, ctx.P, Math.hypot(ctx.P.vx, ctx.P.vz), ctx.camera); show(true); if (ctx.hero.root.visible) ctx.hero.root.visible = false; }
      eye += ((BEASTS[me.kind] || NONE).eye - eye) * Math.min(1, dt * 4);
    },
  };
}
