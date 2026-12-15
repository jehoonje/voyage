// Life in the swamps' dangerous corners (zones.js: hunting grounds of kind 'swamp', 20 km out and beyond):
//
//   · crocodiles lie in the pools with only their eyes and nostrils above the water, or bask on a bank. Come within
//     reach on foot and one comes for you — fast through the water, a short rush up the bank — and bites; it gives up
//     if you get far enough away, and slides back into a pool. A shot to the head kills it; it takes three to the
//     body. It floats belly up, to be dressed like any game (hunting.js);
//   · herons wade the shallows, stalking fish with the head held low, and fly off when you come close or a shot rings
//     out, to land at another pool;
//   · cranes circle high over the swamp, a few together.
//
// The animals are your own (other players have their own in the same places), made as you come near and let go as
// you leave. The models are realistic ones from Sketchfab (CC-BY, LICENSES.md) when they are there, each with its
// own animations; until then the ones sculpted for the game (tools/swamp-animals.blend.py) stand in.
// It speaks the same language as animals.js (hitTest, hurt, alarm, nearestCarcass, butcher, threat), so the rifle
// and the health in hunting.js work on it unchanged (main.js joins the two).
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { gltfLoader } from './glb.js';
import { sample } from './world.js';
import { zoneAt, zonesNear } from './zones.js';
import { SWAMP_WATER } from './swamp.js';

/** what each animal is like (the croc as the rifle and the health see it: animals.js's SPECIES shape) */
export const SWAMP_SPECIES = {
  croc: { name: 'Nile crocodile', predator: true, hp: 3, sight: 16, give: 32, swim: 4.8, crawl: 3.6, bite: 24, reach: 2.3, cool: 2.2,
    loot: { meat: 2, hide: 2 }, xp: 120, length: 3.4 },
  heron: { name: 'Grey heron', prey: true, shy: 15, height: 1.15 },
  crane: { name: 'Crane', prey: true, span: 2.2 },
};
/** the models: the realistic one first; the game's own stands in until it is there */
const MODELS = {
  // (the crocodile's file stands on its tail at rest: its animations lay it down, so it is measured as they pose it)
  croc: [{ file: 'assets/models/swamp-croc.glb', size: ['length', 3.4] }, { file: 'assets/models/swamp-animals.glb', node: 'croc', size: ['length', 3.4] }],
  heron: [{ file: 'assets/models/swamp-heron.glb', size: ['height', 1.15] }, { file: 'assets/models/swamp-animals.glb', node: 'egret', size: ['height', 1.05] }],
  crane: [{ file: 'assets/models/swamp-crane.glb', size: ['span', 2.2] }, { file: 'assets/models/swamp-animals.glb', node: 'egret', size: ['height', 1.05] }],
};
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const CROCS = touch ? 2 : 3, HERONS = touch ? 3 : 4, CRANES = 3;
const LET_GO = 260, GONE_MS = 10 * 60 * 1000;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const ground = (x, z) => sample(x, z).h;

/** clip names → what they are for (a model's own animations, whatever it calls them) */
const CLIP_ROLES = [['idle', /idle|rest|breath|stand|lurk/i], ['walk', /walk|crawl|run/i], ['swim', /swim/i], ['attack', /attack|bite|snap|lunge/i], ['die', /death|die|dead/i], ['fly', /fly|flap|glide/i]];

/** protos: testing aid — { kind: Object3D } in place of the model files */
export function createSwampLife(scene, { protos = null } = {}) {
  const group = new THREE.Group(); group.name = 'swampLife';
  scene.add(group);
  const proto = {}; // kind → { obj, clips, scale, lift }
  const files = new Map(); // file → Promise<gltf | null>
  const loader = gltfLoader();
  const getFile = (file) => {
    if (!files.has(file)) files.set(file, new Promise((res) => loader.load(file, res, undefined, () => res(null))));
    return files.get(file);
  };
  let loading = false;
  if (protos) {
    loading = true;
    for (const kind in protos) { proto[kind] = { obj: protos[kind], clips: [], size: MODELS[kind][0].size, real: false }; fit(proto[kind]); }
  }
  async function load() {
    loading = true;
    for (const kind in MODELS) {
      for (const m of MODELS[kind]) {
        const gltf = await getFile(m.file);
        if (!gltf) continue;
        const src = m.node ? gltf.scene.getObjectByName(m.node) : gltf.scene;
        if (!src) continue;
        const pr = { obj: src, clips: m.node ? [] : gltf.animations, size: m.size, rot: m.rot, real: !m.node };
        fit(pr); proto[kind] = pr; // (fitted before anyone can make one)
        break;
      }
    }
  }
  /** scale a model to its size in life, standing on y = 0, its middle over the origin (turned first, where its file
   *  has it lying some other way: the turn is on a group of its own, as a model's animations may move its root) */
  function fit(p) {
    const o = p.obj;
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1);
    const g = new THREE.Group(), parent = o.parent;
    if (p.rot) g.rotation.set(p.rot[0], p.rot[1], p.rot[2], 'YXZ');
    g.add(o);
    if (p.clips && p.clips.length) { const mx = new THREE.AnimationMixer(o); mx.clipAction(p.clips[0]).play(); mx.update(0.5); }
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g), sz = box.getSize(new THREE.Vector3());
    g.remove(o); if (parent) parent.add(o);
    const [what, want] = p.size;
    const have = what === 'height' ? sz.y : what === 'span' ? Math.max(sz.x, sz.z) : Math.max(sz.x, sz.z);
    p.scale = want / (have || 1);
    p.center = box.getCenter(new THREE.Vector3());
    p.minY = box.min.y;
    // (a long animal lies along z, facing +z, in the game's files; one along x is turned a quarter round)
    p.turn = sz.x > sz.z * 1.3 && what === 'length' ? -Math.PI / 2 : 0;
    o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; } });
  }

  function body(kind) {
    const p = proto[kind];
    const root = cloneSkinned(p.obj);
    const orient = new THREE.Group(); orient.add(root);
    if (p.rot) orient.rotation.set(p.rot[0], p.rot[1], p.rot[2], 'YXZ');
    orient.position.set(-p.center.x, -p.minY, -p.center.z);
    const inner = new THREE.Group(); inner.add(orient);
    inner.rotation.y = p.turn;
    inner.scale.setScalar(p.scale);
    const holder = new THREE.Group(); holder.add(inner);
    holder.rotation.order = 'YXZ';
    let mixer = null; const acts = {};
    if (p.clips && p.clips.length) {
      mixer = new THREE.AnimationMixer(root);
      for (const clip of p.clips) for (const [role, re] of CLIP_ROLES) if (!acts[role] && re.test(clip.name)) acts[role] = mixer.clipAction(clip);
      if (!acts.idle && p.clips[0]) acts.idle = mixer.clipAction(p.clips[0]);
    }
    group.add(holder);
    return { holder, root, mixer, acts, now: null, real: p.real };
  }
  function play(a, role, fade = 0.3) {
    const b = a.body;
    if (!b.mixer) return;
    const act = b.acts[role] || (role === 'swim' && b.acts.walk) || (role === 'fly' && b.acts.idle) || b.acts.idle;
    if (!act || b.now === act) return;
    act.reset().setLoop(role === 'die' ? THREE.LoopOnce : THREE.LoopRepeat).fadeIn(fade).play();
    if (role === 'die') act.clampWhenFinished = true;
    if (b.now) b.now.fadeOut(fade);
    b.now = act;
  }

  const list = [];
  const gone = new Map(); // zone key → time crocodiles may come back (one was dressed)
  let scanT = 0, alarmAt = null;

  /* ---------- where they come in ---------- */
  function spot(zone, px, pz, d0, d1, ok) {
    for (let k = 0; k < 18; k++) {
      const ang = Math.random() * Math.PI * 2, d = d0 + Math.random() * (d1 - d0);
      const x = px + Math.sin(ang) * d, z = pz + Math.cos(ang) * d;
      if ((x - zone.x) ** 2 + (z - zone.z) ** 2 > (zone.r - 8) ** 2) continue;
      const h = ground(x, z);
      if (!ok(h, x, z)) continue;
      if (list.some((o) => Math.hypot(o.x - x, o.z - z) < 14)) continue;
      return { x, z };
    }
    return null;
  }
  function make(kind, x, z, zone) {
    const sp = SWAMP_SPECIES[kind];
    const a = { kind, sp, zone, x, z, y: 0, hdg: Math.random() * Math.PI * 2, want: 0, speed: 0, state: 'lurk', t: 2 + Math.random() * 6,
      hp: sp.hp || 1, dead: false, butchered: false, cool: 0, seed: Math.random() * 100, body: body(kind), roll: 0, pitch: 0 };
    a.want = a.hdg;
    if (kind === 'heron') a.state = 'wade';
    if (kind === 'crane') { a.state = 'circle'; a.cx = zone.x; a.cz = zone.z; a.rad = 45 + Math.random() * 50; a.ang = Math.random() * 6.283; a.alt = 24 + Math.random() * 14; }
    if (kind === 'croc' && ground(x, z) > SWAMP_WATER - 0.1) a.state = 'bask';
    list.push(a);
    return a;
  }
  function drop(a) {
    const i = list.indexOf(a); if (i >= 0) list.splice(i, 1);
    group.remove(a.body.holder);
    if (a.body.mixer) a.body.mixer.stopAllAction();
  }
  function scan(px, pz) {
    for (const a of [...list]) if (Math.hypot(a.x - px, a.z - pz) > LET_GO && !(a.kind === 'crane' && Math.hypot(a.cx - px, a.cz - pz) < LET_GO)) drop(a);
    const zones = zonesNear(px, pz, 120).filter((z) => z.kind === 'swamp');
    if (!zones.length) return;
    if (!loading) load();
    if (!proto.croc) return;
    for (const zone of zones) {
      const mine = (k) => list.filter((a) => a.kind === k && a.zone === zone && !a.dead).length;
      if (mine('croc') < CROCS && !(gone.get(zone.key) > Date.now())) {
        const at = spot(zone, px, pz, 30, 110, (h) => h < SWAMP_WATER - 0.35) || spot(zone, px, pz, 40, 110, (h) => h > -0.1 && h < 0.5);
        if (at) make('croc', at.x, at.z, zone);
      }
      if (proto.heron && mine('heron') < HERONS) {
        const at = spot(zone, px, pz, 22, 95, (h) => h > SWAMP_WATER - 0.45 && h < 0.15);
        if (at) make('heron', at.x, at.z, zone);
      }
      if (proto.crane && mine('crane') < CRANES && Math.hypot(zone.x - px, zone.z - pz) < zone.r + 120) {
        const c = make('crane', zone.x, zone.z, zone);
        const lead = list.find((o) => o.kind === 'crane' && o.zone === zone && o !== c);
        if (lead) { c.rad = lead.rad + (Math.random() - 0.5) * 6; c.ang = lead.ang - 0.06 - Math.random() * 0.08; c.alt = lead.alt + (Math.random() - 0.5) * 3; }
      }
    }
  }

  /* ---------- what they do ---------- */
  const inZone = (a, x, z, m = 4) => (x - a.zone.x) ** 2 + (z - a.zone.z) ** 2 < (a.zone.r - m) ** 2;
  function move(a, dt, rate) {
    const d = wrap(a.want - a.hdg);
    a.hdg = wrap(a.hdg + clamp(d, -rate * dt, rate * dt));
    const nx = a.x + Math.sin(a.hdg) * a.speed * dt, nz = a.z + Math.cos(a.hdg) * a.speed * dt;
    if (inZone(a, nx, nz)) { a.x = nx; a.z = nz; } else a.want = Math.atan2(a.zone.x - a.x, a.zone.z - a.z);
  }
  function croc(a, dt, px, pz, ctx) {
    const dx = px - a.x, dz = pz - a.z, d = Math.hypot(dx, dz), h = ground(a.x, a.z), wet = h < SWAMP_WATER - 0.15;
    const free = !ctx.riding && !ctx.down; // (in a boat or on a ride it lets you be)
    a.cool = Math.max(0, a.cool - dt);
    const alarmed = alarmAt && Math.hypot(alarmAt.x - a.x, alarmAt.z - a.z) < alarmAt.r;
    if ((a.state === 'lurk' || a.state === 'bask' || a.state === 'cruise') && free && (d < a.sp.sight || (alarmed && d < 45))) {
      a.state = 'charge'; a.t = 7; a.from = { x: a.x, z: a.z };
      if (ctx.onNotice) ctx.onNotice(a);
    }
    switch (a.state) {
      case 'lurk': case 'cruise': case 'bask': {
        a.t -= dt;
        if (a.t <= 0) {
          a.t = 5 + Math.random() * 9;
          if (a.state === 'bask') a.state = Math.random() < 0.5 ? 'cruise' : 'bask';
          else a.state = Math.random() < 0.35 ? 'cruise' : 'lurk';
          a.want = a.hdg + (Math.random() - 0.5) * 2.4;
        }
        // a slow drift through the pool, or up onto a bank to bask; still otherwise
        a.speed += ((a.state === 'cruise' ? 0.7 : 0) - a.speed) * Math.min(1, dt * 2);
        if (a.state === 'cruise') {
          const ahead = ground(a.x + Math.sin(a.hdg) * 3, a.z + Math.cos(a.hdg) * 3);
          if (ahead > 0.4) a.want = a.hdg + 1.3; // (not up into the reeds)
        }
        move(a, dt, 0.8);
        play(a, a.state === 'cruise' ? 'swim' : 'idle', 0.6);
        break;
      }
      case 'charge': {
        a.t -= dt;
        a.want = Math.atan2(dx, dz);
        const top = wet ? a.sp.swim : a.sp.crawl;
        a.speed += (top - a.speed) * Math.min(1, dt * 3);
        move(a, dt, 2.6);
        play(a, wet ? 'swim' : 'walk', 0.2);
        if (d < a.sp.reach && a.cool <= 0 && free) {
          a.cool = a.sp.cool; a.lunge = 0.45;
          play(a, 'attack', 0.08);
          if (ctx.onBite) ctx.onBite(a.sp.bite, a);
        }
        // it gives up when you get away (or it has gone too far from its water), and slides back in
        if (!free || a.t <= 0 || d > a.sp.give || Math.hypot(a.x - a.from.x, a.z - a.from.z) > 40) { a.state = 'back'; a.t = 8; }
        break;
      }
      case 'back': {
        a.t -= dt;
        if (!a.water || a.t > 7.9) a.water = nearWater(a);
        if (a.water) a.want = Math.atan2(a.water.x - a.x, a.water.z - a.z);
        a.speed += (1.6 - a.speed) * Math.min(1, dt * 2);
        move(a, dt, 1.6);
        play(a, wet ? 'swim' : 'walk', 0.4);
        if (a.t <= 0 || (wet && h < SWAMP_WATER - 0.35)) { a.state = 'lurk'; a.t = 6; a.water = null; }
        break;
      }
    }
    if (a.lunge) a.lunge = Math.max(0, a.lunge - dt);
    // in the water it lies low (eyes and nostrils out), on land it stands on its feet
    const lie = wet ? SWAMP_WATER - 0.27 + (a.state === 'charge' ? 0.1 : 0) : h - 0.02;
    a.y += (lie - a.y) * Math.min(1, dt * 4);
  }
  function nearWater(a) {
    let best = null, bd = Infinity;
    for (let k = 0; k < 16; k++) {
      const ang = k * 0.3927, r = 6 + (k % 4) * 6, x = a.x + Math.sin(ang) * r, z = a.z + Math.cos(ang) * r;
      if (ground(x, z) < SWAMP_WATER - 0.4 && r < bd) { bd = r; best = { x, z }; }
    }
    return best;
  }
  function heron(a, dt, px, pz) {
    const d = Math.hypot(px - a.x, pz - a.z);
    const alarmed = alarmAt && Math.hypot(alarmAt.x - a.x, alarmAt.z - a.z) < alarmAt.r;
    if (a.state === 'wade' && (d < a.sp.shy || alarmed)) {
      a.state = 'fly'; a.t = 0; a.want = Math.atan2(a.x - px, a.z - pz) + (Math.random() - 0.5) * 0.8;
      const at = spot(a.zone, a.x, a.z, 40, 90, (h) => h > SWAMP_WATER - 0.45 && h < 0.15);
      a.to = at;
    }
    if (a.state === 'wade') {
      a.t -= dt;
      if (a.t <= 0) { a.t = 2 + Math.random() * 5; a.stalk = Math.random() < 0.6; a.want = a.hdg + (Math.random() - 0.5) * 2; }
      a.speed += ((a.stalk ? 0.25 : 0) - a.speed) * Math.min(1, dt * 2);
      const ahead = ground(a.x + Math.sin(a.hdg) * 2, a.z + Math.cos(a.hdg) * 2);
      if (ahead < SWAMP_WATER - 0.5 || ahead > 0.3) a.want = a.hdg + 1.5; // (the shallows only)
      move(a, dt, 1);
      a.y = Math.max(ground(a.x, a.z), SWAMP_WATER - 0.4);
      a.pitch = a.stalk ? 0 : Math.sin(a.seed + performance.now() / 700) * 0.06; // (the head held low, still)
      play(a, a.speed > 0.1 ? 'walk' : 'idle', 0.5);
    } else { // up and away, to another pool
      a.t += dt;
      if (a.to) a.want = Math.atan2(a.to.x - a.x, a.to.z - a.z);
      a.speed += (7 - a.speed) * Math.min(1, dt * 1.5);
      move(a, dt, 1.4);
      const left = a.to ? Math.hypot(a.to.x - a.x, a.to.z - a.z) : 99;
      const base = Math.max(ground(a.x, a.z), SWAMP_WATER - 0.4);
      a.y += ((left > 12 ? base + Math.min(9, a.t * 4) : base) - a.y) * Math.min(1, dt * 1.6);
      a.pitch = left > 12 ? -0.15 : 0;
      play(a, 'fly', 0.3);
      if (left < 1.5 || a.t > 16) { a.state = 'wade'; a.t = 3; a.speed = 0; if (!a.to) a.dead = true; }
    }
  }
  function crane(a, dt) {
    a.ang += (8.5 / a.rad) * dt;
    const x = a.cx + Math.sin(a.ang) * a.rad, z = a.cz + Math.cos(a.ang) * a.rad;
    a.hdg = Math.atan2(x - a.x, z - a.z) || a.hdg;
    a.x = x; a.z = z;
    a.y = Math.max(ground(x, z), 0) + a.alt + Math.sin(a.seed + a.ang * 3) * 1.2;
    a.roll = -0.28; // banked into the turn
    play(a, 'fly', 0.5);
  }

  function place(a, dt) {
    const h = a.body.holder;
    h.position.set(a.x, a.y, a.z);
    h.rotation.set(a.pitch || 0, a.hdg, a.roll || 0);
    if (a.dead && a.kind === 'croc') { // belly up, afloat
      a.flip = Math.min(Math.PI, (a.flip || 0) + dt * 2.2);
      h.rotation.z = a.flip;
      h.position.y = Math.max(ground(a.x, a.z), SWAMP_WATER - 0.05) + 0.22;
    }
    if (!a.body.mixer) { // the stand-ins: a little life of their own
      if (a.kind === 'croc' && a.lunge) h.position.y += Math.sin(a.lunge * 7) * 0.12;
      if (a.kind === 'crane' || (a.kind === 'heron' && a.state === 'fly')) h.position.y += Math.sin(performance.now() / 180 + a.seed) * 0.08;
    }
  }

  /* ---------- the rifle's side (hunting.js) ---------- */
  const ray = new THREE.Ray(), hitP = new THREE.Vector3();
  /** a croc's body as spheres along it: tail, body, shoulders, head (the head is the clean shot) */
  function spheres(a) {
    const s = a.sp.length / 3.4, fx = Math.sin(a.hdg), fz = Math.cos(a.hdg), y = a.y + 0.22 * s;
    return [[-1.2, 0.2], [-0.5, 0.33], [0.1, 0.36], [0.65, 0.3], [1.25, 0.22, true]].map(([f, r, head]) => ({ c: new THREE.Vector3(a.x + fx * f * s, y, a.z + fz * f * s), r: r * s, head: !!head }));
  }
  return {
    SPECIES: SWAMP_SPECIES,
    get list() { return list; },
    get ready() { return !!proto.croc; },
    hitTest(origin, dir, max = 400) {
      ray.set(origin, dir);
      let best = null;
      for (const a of list) {
        if (a.dead || a.kind !== 'croc') continue; // (the birds are left alone)
        if (Math.hypot(a.x - origin.x, a.z - origin.z) > max + 4) continue;
        for (const s of spheres(a)) {
          const p = ray.intersectSphere(new THREE.Sphere(s.c, s.r), hitP);
          if (!p) continue;
          const dist = p.distanceTo(origin);
          if (dist > max) continue;
          if (!best || dist < best.dist - 0.05 || (Math.abs(dist - best.dist) < 0.3 && s.head && !best.head)) best = { a, head: s.head, dist, point: p.clone() };
        }
      }
      return best;
    },
    hurt(a, dmg) {
      if (a.dead) return false;
      a.hp -= dmg;
      if (a.hp > 0) { a.state = 'charge'; a.t = 6; a.from = { x: a.x, z: a.z }; return false; }
      a.dead = true; a.speed = 0; play(a, 'die', 0.1);
      return true;
    },
    alarm(x, z, r = 140) { alarmAt = { x, z, r, until: performance.now() + 2500 }; },
    nearestCarcass(x, z, r = 2.6) {
      let best = null, bd = r + 1.2; // (a croc is long: reach it from anywhere along its side)
      for (const a of list) { if (!a.dead || a.butchered || a.kind !== 'croc') continue; const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; best = a; } }
      return best;
    },
    butcher(a) {
      if (!a || !a.dead || a.butchered) return null;
      a.butchered = true;
      gone.set(a.zone.key, Date.now() + GONE_MS);
      setTimeout(() => drop(a), 1500);
      return { ...a.sp.loot, xp: a.sp.xp, kind: a.kind };
    },
    threat(px, pz) {
      let best = null, bd = Infinity;
      for (const a of list) {
        if (a.dead || a.kind !== 'croc' || a.state !== 'charge') continue;
        const d = Math.hypot(a.x - px, a.z - pz); if (d < bd) { bd = d; best = a; }
      }
      return best ? { a: best, d: bd } : null;
    },
    /** ctx: the same as animals.js's (riding, down, onBite, onNotice) */
    update(dt, now, px, pz, ctx = {}) {
      dt = Math.min(dt, 0.1);
      if ((scanT -= dt) <= 0) { scanT = 0.6; scan(px, pz); }
      if (alarmAt && performance.now() > alarmAt.until) alarmAt = null;
      for (const a of [...list]) {
        if (!a.dead) {
          if (a.kind === 'croc') croc(a, dt, px, pz, ctx);
          else if (a.kind === 'heron') heron(a, dt, px, pz);
          else crane(a, dt);
        }
        if (a.dead && a.kind !== 'croc') { drop(a); continue; }
        if (a.body.mixer && Math.hypot(a.x - px, a.z - pz) < 160) a.body.mixer.update(dt * (a.state === 'charge' ? 1.5 : 1));
        place(a, dt);
      }
    },
    /** testing aid: one of a kind right here (in the swamp ground round it) */
    spawnHere(kind, x, z) {
      const zone = zoneAt(x, z);
      if (!zone || !proto[kind]) return null;
      return make(kind, x, z, zone);
    },
    load,
  };
}

/** the rifle and the health (hunting.js) see the land's game and the swamps' as one */
export function joinWild(a, b) {
  const pick = (x) => (x && b.list.includes(x) ? b : a);
  return {
    get list() { return a.list.concat(b.list.filter((o) => o.kind === 'croc')); },
    hitTest(o, d, m) {
      const p = a.hitTest(o, d, m), q = b.hitTest(o, d, m);
      return !p ? q : !q ? p : q.dist < p.dist ? q : p;
    },
    hurt: (x, dmg) => pick(x).hurt(x, dmg),
    alarm(x, z, r) { a.alarm(x, z, r); b.alarm(x, z, r); },
    nearestCarcass: (x, z, r) => a.nearestCarcass(x, z, r) || b.nearestCarcass(x, z, r),
    butcher: (x) => pick(x).butcher(x),
    threat(px, pz) {
      const p = a.threat(px, pz), q = b.threat(px, pz);
      return !p ? q : !q ? p : q.d < p.d ? q : p;
    },
  };
}
