// Life in the swamps' dangerous corners (zones.js: hunting grounds of kind 'swamp', out beyond the eight hunting
// grounds nearest the plazas):
//
//   · crocodiles lie in the pools with only their eyes and nostrils above the water, or bask on a bank, now and then
//     opening their jaws and shutting them again. Come within reach on foot and one comes for you — swimming fast, its
//     tail sweeping, or crawling up the bank on its four legs — and bites (jaws wide, then shut); it gives up if you
//     get far enough away and slides back into a pool. A shot to the head kills it; it takes three to the body. It
//     floats belly up, to be dressed for a crocodile hide or crocodile meat. A red mark rides over it, as over a wolf;
//   · herons wade the shallows, a leg at a time, the head bobbing; come close (or fire a shot) and one opens its wings
//     and flies off, legs trailed, to another pool, and folds its wings as it comes down;
//   · cranes circle high over the swamp in a little flock; every so often they come down together, fold their wings
//     and walk about a while, then go up again. White marks over the birds; one shot brings a bird down, and
//     dressing it gives feathers.
//
// The animals are your own (other players have their own in the same places), made as you come near and let go as
// you leave. The models are Sketchfab's (CC BY 4.0, LICENSES.md), given their skeletons and motions in Blender
// (tools/croc-anims.blend.py, tools/swamp-birds.blend.py); if they can't be had, sculpted stand-ins
// (tools/swamp-animals.blend.py) take their place.
// It speaks the same language as animals.js (hitTest, hurt, alarm, nearestCarcass, butcher, threat), so the rifle
// and the health in hunting.js work on it unchanged (main.js joins the two).
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { gltfLoader } from './glb.js';
import { sample } from './world.js';
import { zoneAt, zonesNear } from './zones.js';
import { SWAMP_WATER } from './swamp.js';
import { ownStretch } from './animalCoat.js';

/** what each animal is like (as the rifle and the health see them: animals.js's SPECIES shape) */
export const SWAMP_SPECIES = {
  croc: { name: 'Nile crocodile', predator: true, hp: 3, sight: 16, give: 32, swim: 4.8, crawl: 3.6, bite: 24, reach: 2.3, cool: 2.2,
    xp: 120, length: 3.4, mark: 1.0 },
  heron: { name: 'Grey heron', prey: true, hp: 1, shy: 15, height: 1.15, cruise: 9, fly: 7.5, walk: 0.32, xp: 25, loot: { feather: 3 }, mark: 1.45, body: 0.75 },
  crane: { name: 'Crane', prey: true, hp: 1, shy: 18, span: 2.2, cruise: 30, fly: 8.5, walk: 0.45, xp: 30, loot: { feather: 4 }, mark: 1.3, body: 0.62 },
};
/** the models: the realistic one first; the game's own stands in if it can't be had */
const MODELS = {
  // (the crocodile's file stands on its tail at rest: its motions lay it down, so it is measured as they pose it)
  croc: [{ file: 'assets/models/swamp-croc.glb', size: ['length', 3.4] }, { file: 'assets/models/swamp-animals.glb', node: 'croc', size: ['length', 3.4] }],
  heron: [{ file: 'assets/models/swamp-heron.glb', size: ['height', 1.15] }, { file: 'assets/models/swamp-animals.glb', node: 'egret', size: ['height', 1.05] }],
  crane: [{ file: 'assets/models/swamp-crane.glb', size: ['height', 1.3] }, { file: 'assets/models/swamp-animals.glb', node: 'egret', size: ['height', 1.05] }],
};
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const CROCS = touch ? 2 : 3, HERONS = touch ? 3 : 4, CRANES = 3;
const LET_GO = 260, GONE_MS = 10 * 60 * 1000, MARK_M = 75;
const JAW_BONE = 'n28'; // the crocodile's lower jaw (its own skeleton's name for it)
/** the crocodile's back from the hips to the head, and its tail from the root to the tip: bent as it turns */
const CROC_BACK = ['n22', 'n23', 'n24', 'n25', 'n26'], CROC_TAIL = ['n80', 'n81', 'n82', 'n83', 'n84', 'n85', 'n86', 'n87'];
/** the models' lighter triangles (tools/swamp-lite.mjs): how far off, as an ordinary lens sees it, each level begins (m) */
const LEVELS = { croc: [11, 30], heron: [8, 24], crane: [9, 28] }, SHADOW_M = touch ? 45 : 70;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const ground = (x, z) => sample(x, z).h;
const standY = (x, z) => Math.max(ground(x, z), SWAMP_WATER - 0.45); // a bird stands in the shallows, not under them

/** clip names → what they are for (a model's own motions, whatever it calls them) */
const CLIP_ROLES = [['idle', /idle|rest|breath|stand|lurk/i], ['walk', /walk|crawl|run/i], ['swim', /swim/i], ['fly', /^fly|flap/i],
  ['glide', /glide/i], ['gape', /gape/i], ['die', /death|die|dead/i]];

/* the marks over them (as animals.js's): red over a crocodile, throbbing when it comes for you; white over a bird */
const markTex = (fill) => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  c.beginPath(); c.moveTo(10, 14); c.lineTo(54, 14); c.lineTo(32, 52); c.closePath();
  c.lineJoin = 'round'; c.lineWidth = 7; c.strokeStyle = 'rgba(10,10,10,.85)'; c.stroke();
  c.fillStyle = fill; c.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false });
};

/** the lighter sets of triangles, by kind and mesh: { index (all three, one after another), levels: [[start, count] of each] } */
export function readLite(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  for (const kind in head) for (const name in head[kind]) {
    const h = head[kind][name], total = h.sizes.reduce((x, y) => x + y, 0), at = 4 + n + h.at; let s = 0;
    head[kind][name] = { index: h.wide === 4 ? new Uint32Array(buf.slice(at, at + total * 4)) : new Uint16Array(buf.slice(at, at + total * 2)), levels: h.sizes.map((c) => { const q = [s, c]; s += c; return q; }) };
  }
  return head;
}

/** protos: testing aid — { kind: Object3D, or { obj, clips, lite } } in place of the model files */
export function createSwampLife(scene, { protos = null } = {}) {
  const group = new THREE.Group(); group.name = 'swampLife';
  scene.add(group);
  const proto = {}; // kind → { obj, clips, size, scale, center, minY }
  const files = new Map(); // file → Promise<gltf | null>
  const getFile = (file) => {
    if (!files.has(file)) files.set(file, new Promise((res) => gltfLoader().load(file, res, undefined, () => res(null))));
    return files.get(file);
  };
  const markMat = typeof document === 'undefined' ? null : { predator: markTex('#ff4a2e'), prey: markTex('#ffffff') };
  let loading = false;
  if (protos) {
    loading = true;
    for (const kind in protos) { const p = protos[kind]; proto[kind] = { obj: p.obj || p, clips: p.clips || [], lite: p.lite, size: MODELS[kind][0].size }; fit(proto[kind]); }
  }
  /** (none to be had: the models as they come) */
  async function lighter() { try { return readLite(await (await fetch('assets/models/swamp-lite.bin')).arrayBuffer()); } catch { return {}; } }
  async function load() {
    loading = true;
    const lite = await lighter();
    for (const kind in MODELS) {
      for (const m of MODELS[kind]) {
        const gltf = await getFile(m.file);
        if (!gltf) continue;
        const src = m.node ? gltf.scene.getObjectByName(m.node) : gltf.scene;
        if (!src) continue;
        const pr = { obj: src, clips: m.node ? [] : gltf.animations, size: m.size, real: !m.node, lite: m.node ? null : lite[kind] };
        fit(pr); proto[kind] = pr; // (fitted before anyone can make one)
        break;
      }
    }
  }
  /** scale a model to its size in life, standing on y = 0, its middle over the origin, measured as it stands still */
  function fit(p) {
    const o = p.obj;
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1);
    const g = new THREE.Group(), parent = o.parent;
    g.add(o);
    if (p.clips && p.clips.length) {
      const still = p.clips.find((c) => /^idle/i.test(c.name)) || p.clips[0];
      const mx = new THREE.AnimationMixer(o); mx.clipAction(still).play(); mx.update(0.5);
    }
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g), sz = box.getSize(new THREE.Vector3());
    g.remove(o); if (parent) parent.add(o);
    const [what, want] = p.size;
    const have = what === 'height' ? sz.y : what === 'span' ? Math.max(sz.x, sz.z) : Math.max(sz.x, sz.z);
    p.scale = want / (have || 1);
    p.center = box.getCenter(new THREE.Vector3());
    p.minY = box.min.y;
    p.turn = sz.x > sz.z * 1.3 && what === 'length' ? -Math.PI / 2 : 0; // (a long animal lies along z, facing +z)
    // left out when out of view: one wide ball round it, wide enough for any of its poses
    const ball = new THREE.Sphere(p.center.clone(), sz.length() * 0.75);
    o.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true;
      if (!m.isSkinnedMesh) { m.frustumCulled = false; return; }
      const inv = new THREE.Matrix4().copy(m.matrixWorld).invert();
      m.boundingSphere = ball.clone().applyMatrix4(inv); // (its copies get it too)
      const l = p.lite && p.lite[m.name];
      if (l) { m.geometry.setIndex(new THREE.BufferAttribute(l.index, 1)); m.geometry.userData.levels = l.levels; }
    });
  }

  function body(kind) {
    const p = proto[kind];
    const root = cloneSkinned(p.obj);
    const orient = new THREE.Group(); orient.add(root);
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
    const jaw = kind === 'croc' ? root.getObjectByName(JAW_BONE) : null, meshes = [];
    root.traverse((m) => {
      if (!m.isSkinnedMesh) return;
      m.frustumCulled = true;
      if (!m.geometry.userData.levels) return;
      m.geometry = ownStretch(m.geometry); meshes.push(m);
      const R = m.geometry.drawRange, L = m.geometry.userData.levels; let from = 0, count = 0; // (its shadow from a plainer set)
      m.onBeforeShadow = () => { from = R.start; count = R.count; const l = L[Math.max(1, m.userData.level || 0)]; R.start = l[0]; R.count = l[1]; };
      m.onAfterShadow = () => { R.start = from; R.count = count; };
    });
    const bend = kind === 'croc' ? { back: CROC_BACK.map((n) => root.getObjectByName(n)).filter(Boolean), tail: CROC_TAIL.map((n) => root.getObjectByName(n)).filter(Boolean) } : null;
    group.add(holder);
    const own = [jaw, ...(bend ? [...bend.back, ...bend.tail] : [])].filter(Boolean).map((j) => [j, j.quaternion.clone()]);
    return { own, holder, root, mixer, acts, now: null, nowRole: '', jaw, real: p.real, meshes, bend };
  }
  function play(a, role, fade = 0.3) {
    const b = a.body;
    if (!b.mixer) return;
    const act = b.acts[role] || (role === 'glide' && b.acts.fly) || (role === 'swim' && b.acts.walk) || b.acts.idle;
    if (!act || b.now === act) return;
    act.reset().setLoop(role === 'die' ? THREE.LoopOnce : THREE.LoopRepeat).fadeIn(fade).play();
    if (role === 'die') act.clampWhenFinished = true;
    if (b.now) b.now.fadeOut(fade);
    b.now = act; b.nowRole = role;
  }
  /** the stride keeps pace with the ground covered (m/s that one loop of the clip carries it at speed 1) */
  function pace(a, role, perSec) {
    const b = a.body, act = b.acts[role];
    if (act && b.now === act) act.timeScale = clamp(a.speed / perSec, 0.35, 4.5);
  }

  const list = [];
  const flocks = new Map(); // zone key → the cranes' flock: { mode: 'circle' | 'down' | 'ground', t, cx, cz, rad, alt, ang }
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
      if (list.some((o) => !o.dead && Math.hypot(o.x - x, o.z - z) < 10)) continue;
      return { x, z };
    }
    return null;
  }
  const shallow = (h) => h > SWAMP_WATER - 0.45 && h < 0.2;
  const landable = (h) => h > SWAMP_WATER - 0.45 && h < 0.6; // (the shallows, or a low bank)
  function make(kind, x, z, zone) {
    const sp = SWAMP_SPECIES[kind];
    const a = { kind, sp, zone, x, z, y: 0, hdg: Math.random() * Math.PI * 2, want: 0, speed: 0, state: 'lurk', t: 2 + Math.random() * 6,
      hp: sp.hp || 1, dead: false, butchered: false, cool: 0, seed: Math.random() * 100, body: body(kind), roll: 0, pitch: 0,
      jaw: 0, jawWant: 0, jawT: 2 + Math.random() * 6, mark: null, curl: 0, aim: 0, wait: 0, tick: 0 };
    a.want = a.hdg;
    if (kind === 'croc') { if (ground(x, z) > SWAMP_WATER - 0.1) a.state = 'bask'; a.y = ground(x, z); }
    else { a.state = 'ground'; a.y = standY(x, z); }
    if (kind === 'crane') {
      let f = flocks.get(zone.key);
      if (!f) flocks.set(zone.key, (f = { mode: 'circle', t: 25 + Math.random() * 40, cx: zone.x, cz: zone.z, rad: 45 + Math.random() * 40, alt: 26 + Math.random() * 10, ang: Math.random() * 6.283, n: 0 }));
      a.flock = f; a.slot = f.n++;
      a.state = 'air'; a.circle = true;
      a.ang = f.ang - a.slot * 0.08; a.rad = f.rad + (a.slot % 2 ? 4 : -3) * Math.min(a.slot, 1); a.alt = f.alt + a.slot * 1.2;
      a.x = f.cx + Math.sin(a.ang) * a.rad; a.z = f.cz + Math.cos(a.ang) * a.rad; a.y = Math.max(ground(a.x, a.z), 0) + a.alt;
      a.speed = sp.fly;
    }
    if (markMat) {
      a.mark = new THREE.Sprite(markMat[sp.predator ? 'predator' : 'prey'].clone()); a.mark.renderOrder = 20; a.mark.visible = false;
      group.add(a.mark);
    }
    list.push(a);
    return a;
  }
  function drop(a) {
    const i = list.indexOf(a); if (i >= 0) list.splice(i, 1);
    group.remove(a.body.holder);
    if (a.mark) group.remove(a.mark);
    if (a.body.mixer) a.body.mixer.stopAllAction();
  }
  function scan(px, pz) {
    for (const a of [...list]) {
      const far = Math.hypot(a.x - px, a.z - pz) > LET_GO;
      if (far && !(a.kind === 'crane' && Math.hypot(a.flock.cx - px, a.flock.cz - pz) < LET_GO)) drop(a);
    }
    for (const [k, f] of flocks) if (!list.some((a) => a.flock === f)) flocks.delete(k);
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
        const at = spot(zone, px, pz, 22, 95, shallow);
        if (at) make('heron', at.x, at.z, zone);
      }
      if (proto.crane && mine('crane') < CRANES && Math.hypot(zone.x - px, zone.z - pz) < zone.r + 120 && !(flocks.get(zone.key) || {}).mode?.startsWith('g')) {
        make('crane', zone.x, zone.z, zone);
      }
    }
  }

  /* ---------- what they do ---------- */
  const inZone = (a, x, z, m = 4) => (x - a.zone.x) ** 2 + (z - a.zone.z) ** 2 < (a.zone.r - m) ** 2;
  function move(a, dt, rate, keepIn = true) {
    const d = wrap(a.want - a.hdg);
    a.hdg = wrap(a.hdg + clamp(d, -rate * dt, rate * dt));
    const nx = a.x + Math.sin(a.hdg) * a.speed * dt, nz = a.z + Math.cos(a.hdg) * a.speed * dt;
    if (!keepIn || inZone(a, nx, nz)) { a.x = nx; a.z = nz; } else a.want = Math.atan2(a.zone.x - a.x, a.zone.z - a.z);
  }
  /** the jaw: shut most of the time, opened now and then (and wide to bite); eased, a bone of its own */
  function jaws(a, dt) {
    a.jawT -= dt;
    if (a.jawT <= 0) {
      if (a.jawWant > 0) { a.jawWant = 0; a.jawT = (a.state === 'charge' ? 0.6 : 4) + Math.random() * (a.state === 'charge' ? 1 : 8); }
      else { a.jawWant = a.state === 'charge' ? 0.3 + Math.random() * 0.2 : 0.35 + Math.random() * 0.35; a.jawT = a.state === 'charge' ? 0.4 + Math.random() * 0.5 : 1.5 + Math.random() * 3; }
    }
    if (a.snap > 0) { a.snap -= dt; a.jawWant = a.snap > 0.22 ? 0.8 : 0; } // the bite: wide, then shut hard
    const rate = a.snap > 0 && a.snap < 0.22 ? 18 : a.jawWant > a.jaw ? 3 : 4;
    a.jaw += (a.jawWant - a.jaw) * Math.min(1, dt * rate);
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
        // a slow paddle through the pool, or still
        a.speed += ((a.state === 'cruise' ? 0.7 : 0) - a.speed) * Math.min(1, dt * 2);
        if (a.state === 'cruise') {
          const ahead = ground(a.x + Math.sin(a.hdg) * 3, a.z + Math.cos(a.hdg) * 3);
          if (ahead > 0.4) a.want = a.hdg + 1.3; // (not up into the reeds)
        }
        move(a, dt, 0.8);
        if (a.speed > 0.15) { play(a, wet ? 'swim' : 'walk', 0.6); pace(a, wet ? 'swim' : 'walk', wet ? 0.9 : 0.6); }
        else play(a, 'idle', 0.6);
        break;
      }
      case 'charge': {
        a.t -= dt;
        a.want = Math.atan2(dx, dz);
        const top = wet ? a.sp.swim : a.sp.crawl;
        a.speed += (top - a.speed) * Math.min(1, dt * 3);
        move(a, dt, 2.6);
        play(a, wet ? 'swim' : 'walk', 0.25); pace(a, wet ? 'swim' : 'walk', wet ? 1.4 : 0.9);
        if (d < a.sp.reach && a.cool <= 0 && free) {
          a.cool = a.sp.cool; a.lunge = 0.45; a.snap = 0.45;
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
        play(a, wet ? 'swim' : 'walk', 0.4); pace(a, wet ? 'swim' : 'walk', wet ? 0.9 : 0.6);
        if (a.t <= 0 || (wet && h < SWAMP_WATER - 0.35)) { a.state = 'lurk'; a.t = 6; a.water = null; }
        break;
      }
    }
    if (a.lunge) a.lunge = Math.max(0, a.lunge - dt);
    jaws(a, dt);
    // in the water it lies low (eyes and nostrils out), on land it lies on its belly — along the slope of the ground
    // under it, head to tail and side to side (so on a bank or a hillside its head never sinks into the ground)
    const lie = wet ? SWAMP_WATER - 0.27 + (a.state === 'charge' ? 0.1 : 0) : h - 0.02;
    const L = a.sp.length * 0.42, fx = Math.sin(a.hdg), fz = Math.cos(a.hdg), sx = Math.cos(a.hdg), sz = -Math.sin(a.hdg);
    const under = (x, z) => Math.max(ground(x, z) - 0.02, wet ? SWAMP_WATER - 0.27 : -Infinity);
    const hHead = under(a.x + fx * L, a.z + fz * L), hTail = under(a.x - fx * L, a.z - fz * L);
    const hLeft = under(a.x + sx * 0.5, a.z + sz * 0.5), hRight = under(a.x - sx * 0.5, a.z - sz * 0.5);
    const yWant = Math.max(lie, (hHead + hTail) / 2);
    a.y += (yWant - a.y) * Math.min(1, dt * 4);
    a.pitch += (clamp(-Math.atan2(hHead - hTail, 2 * L), -0.6, 0.6) - a.pitch) * Math.min(1, dt * 5);
    a.roll += (clamp(Math.atan2(hLeft - hRight, 1.0), -0.5, 0.5) - a.roll) * Math.min(1, dt * 5);
  }
  function nearWater(a) {
    let best = null, bd = Infinity;
    for (let k = 0; k < 16; k++) {
      const ang = k * 0.3927, r = 6 + (k % 4) * 6, x = a.x + Math.sin(ang) * r, z = a.z + Math.cos(ang) * r;
      if (ground(x, z) < SWAMP_WATER - 0.4 && r < bd) { bd = r; best = { x, z }; }
    }
    return best;
  }

  /* the birds: on the ground (walking a leg at a time, or still), or in the air (beating up, gliding, coming down) */
  function takeOff(a, to, away = null) {
    a.state = 'air'; a.circle = false; a.to = to; a.t = 0;
    if (away != null) a.hdg = a.want = away;
    play(a, 'fly', 0.25); // (the wings open quickly)
  }
  function bird(a, dt, px, pz) {
    const sp = a.sp, d = Math.hypot(px - a.x, pz - a.z);
    const alarmed = alarmAt && Math.hypot(alarmAt.x - a.x, alarmAt.z - a.z) < alarmAt.r;
    if (a.state === 'ground') {
      if (d < sp.shy || alarmed) { // startled: up and away, to another pool (a crane's flock goes up together)
        if (a.flock) { a.flock.mode = 'circle'; a.flock.t = 40 + Math.random() * 40; for (const b of list) if (b.flock === a.flock && b.state === 'ground') rejoin(b); }
        else takeOff(a, spot(a.zone, a.x, a.z, 40, 90, shallow) || spot(a.zone, a.x, a.z, 20, 120, landable), Math.atan2(a.x - px, a.z - pz));
        return;
      }
      a.t -= dt;
      if (a.t <= 0) { a.t = 2 + Math.random() * 5; a.stalk = Math.random() < 0.6; a.want = a.hdg + (Math.random() - 0.5) * 2; }
      a.speed += ((a.stalk ? sp.walk : 0) - a.speed) * Math.min(1, dt * 2);
      const ahead = ground(a.x + Math.sin(a.hdg) * 2, a.z + Math.cos(a.hdg) * 2);
      if (ahead < SWAMP_WATER - 0.5 || ahead > 0.6) a.want = a.hdg + 1.5; // (the shallows and the bank only)
      move(a, dt, 1);
      a.y += (standY(a.x, a.z) - a.y) * Math.min(1, dt * 6);
      a.pitch += (0 - a.pitch) * Math.min(1, dt * 3); a.roll += (0 - a.roll) * Math.min(1, dt * 3);
      if (a.speed > 0.08) { play(a, 'walk', 0.7); pace(a, 'walk', sp.walk); } else play(a, 'idle', 0.7);
      return;
    }
    // in the air
    a.t += dt;
    let tx, tz, alt;
    if (a.circle) { // round and round over the swamp
      a.ang += (sp.fly / a.rad) * dt;
      tx = a.flock.cx + Math.sin(a.ang + 0.25) * a.rad; tz = a.flock.cz + Math.cos(a.ang + 0.25) * a.rad;
      alt = a.alt;
    } else {
      const to = a.to || { x: a.x + Math.sin(a.hdg) * 50, z: a.z + Math.cos(a.hdg) * 50 };
      tx = to.x; tz = to.z;
      const left = Math.hypot(tx - a.x, tz - a.z);
      alt = (a.flock ? a.flock.alt : sp.cruise) * sstep(1.5, a.flock ? 60 : 30, left); // down the last stretch
      if (left < 1.2 && a.y - standY(a.x, a.z) < 0.3) { // down: wings folded, on its feet
        a.state = 'ground'; a.speed = 0; a.t = 2; a.circle = false;
        if (!a.to) a.dead = true; // (nowhere to land: it is gone)
        return;
      }
    }
    a.want = Math.atan2(tx - a.x, tz - a.z);
    const gy = standY(a.x, a.z), above = a.y - gy, left = Math.hypot(tx - a.x, tz - a.z);
    const landing = !a.circle && left < 14;
    a.speed += ((landing ? Math.max(1.2, left * 0.5) : sp.fly) - a.speed) * Math.min(1, dt * 1.5);
    move(a, dt, a.circle ? 2.5 : 1.6, false);
    const wantY = gy + alt, climb = clamp(wantY - a.y, -3.5, 4) ;
    a.y += climb * Math.min(1, dt * 1.6);
    // flapping to climb (and on take-off), gliding when level; wings folding as it settles onto its feet
    // wingbeats all the way, with a short glide now and then on the level (a crane's circle) and on the way down
    if (landing && above < 2.4) play(a, 'idle', 0.8);
    else if (climb > 0.6 || a.t < 1.2) play(a, 'fly', 0.3);
    else if (landing || (a.circle && ((a.t + a.seed) % 7) > 5.2)) play(a, 'glide', 0.5);
    else play(a, 'fly', 0.5);
    const flying = !(landing && above < 2.4);
    a.pitch += ((flying ? (a.kind === 'heron' ? 0.7 : 0.25) : 0) - a.pitch) * Math.min(1, dt * 2.5); // (body level in flight)
    a.roll += ((a.circle ? -0.28 : clamp(-wrap(a.want - a.hdg) * 0.8, -0.4, 0.4)) - a.roll) * Math.min(1, dt * 2);
  }
  /** a crane back up into its flock's circle */
  function rejoin(a) {
    takeOff(a, null);
    a.circle = true; a.ang = Math.atan2(a.x - a.flock.cx, a.z - a.flock.cz);
    a.rad = a.flock.rad + (a.slot % 2 ? 4 : -3) * Math.min(a.slot, 1); a.alt = a.flock.alt + a.slot * 1.2;
  }
  /** the cranes' flock: circling a while, then down together onto the shallows, walking about, then up again */
  function flockUpdate(f, dt, px, pz) {
    f.t -= dt;
    if (f.t > 0) return;
    const birds = list.filter((b) => b.flock === f && !b.dead);
    if (!birds.length) return;
    if (f.mode === 'circle') {
      const zone = birds[0].zone, at = spot(zone, f.cx, f.cz, 10, zone.r * 0.75, landable);
      if (!at || Math.hypot(at.x - px, at.z - pz) < 30) { f.t = 10; return; }
      f.mode = 'down'; f.t = 60;
      birds.forEach((b, i) => { b.circle = false; b.to = { x: at.x + Math.sin(i * 2.3) * 3 * i, z: at.z + Math.cos(i * 2.3) * 3 * i }; });
    } else { // (down, or on the ground: up again)
      f.mode = 'circle'; f.t = 40 + Math.random() * 40;
      for (const b of birds) rejoin(b);
    }
  }

  function place(a, dt) {
    const h = a.body.holder;
    h.position.set(a.x, a.y, a.z);
    h.rotation.set(a.pitch || 0, a.hdg, a.roll || 0);
    if (a.dead) {
      if (a.kind === 'croc') { // belly up, afloat
        a.flip = Math.min(Math.PI, (a.flip || 0) + dt * 2.2);
        h.rotation.z = a.flip;
        h.position.y = Math.max(ground(a.x, a.z), SWAMP_WATER - 0.05) + 0.22;
      } else { // a bird shot down: it falls, and lies on its side
        a.vy = (a.vy || 0) - 9.8 * dt;
        a.y = Math.max(standY(a.x, a.z) + 0.05, a.y + a.vy * dt);
        a.flip = Math.min(1.45, (a.flip || 0) + dt * 3);
        h.position.y = a.y; h.rotation.set(0, a.hdg, a.flip);
      }
    }
    if (!a.body.mixer) { // the stand-ins: a little life of their own
      if (a.kind === 'croc' && a.lunge) h.position.y += Math.sin(a.lunge * 7) * 0.12;
      if (a.kind !== 'croc' && a.state === 'air') h.position.y += Math.sin(performance.now() / 180 + a.seed) * 0.08;
    }
  }
  /** after the motions have posed it: the crocodile's jaw opened by its own angle, about the head's side to side */
  const _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _ax = new THREE.Vector3();
  function jawPose(a) {
    const j = a.body.jaw;
    if (!j || !j.parent || a.jaw < 0.005) return;
    a.body.holder.updateMatrixWorld(true);
    j.parent.getWorldQuaternion(_p);
    _ax.set(1, 0, 0).applyQuaternion(a.body.holder.quaternion);
    _q.setFromAxisAngle(_ax, a.jaw);
    // local' = parent⁻¹ · R · parent · local
    j.quaternion.premultiply(_p).premultiply(_q).premultiply(_p.invert());
  }
  /** a crocodile's back and tail curve into a turn, and as it comes for you its head leads */
  function bendPose(a) {
    const b = a.body.bend; if (!b || !b.back.length || Math.abs(a.curl) + Math.abs(a.aim) < 0.01) return;
    a.body.holder.updateMatrixWorld(true);
    _ax.set(0, 1, 0).applyQuaternion(a.body.holder.quaternion);
    // (all about one axis, so each joint can be turned from where it stood before any of them were)
    const turn = (j, ang) => { j.parent.getWorldQuaternion(_p); _q.setFromAxisAngle(_ax, ang); return new THREE.Quaternion().copy(_p).invert().multiply(_q).multiply(_p); };
    const back = b.back.map((j, i) => turn(j, a.curl * 0.13 + (i > 2 ? a.aim * 0.5 : 0))), tail = b.tail.map((j) => turn(j, -a.curl * 0.1));
    b.back.forEach((j, i) => j.quaternion.premultiply(back[i])); b.tail.forEach((j, i) => j.quaternion.premultiply(tail[i]));
  }
  const frustum = new THREE.Frustum(), m4 = new THREE.Matrix4(), ball = new THREE.Sphere();
  /** which set of triangles to draw, by how near it looks; returns how many frames to a new pose */
  function levelOf(a, d, cam) {
    let look = d, seen = true;
    if (cam) { ball.center.set(a.x, a.y + 0.6, a.z); look = cam.position.distanceTo(ball.center) * Math.tan((cam.fov || 60) * Math.PI / 360) / 0.577; ball.radius = 3; seen = frustum.intersectsSphere(ball); }
    const L = LEVELS[a.kind], l = look < L[0] ? 0 : look < L[1] ? 1 : 2;
    for (const m of a.body.meshes) { const s = m.geometry.userData.levels[l]; m.userData.level = l; m.visible = s[1] > 0; m.geometry.setDrawRange(s[0], s[1]); m.castShadow = d < SHADOW_M; }
    return !seen ? (d < 40 ? 3 : 8) : look > 90 ? 3 : look > 45 ? 2 : 1;
  }
  function markUpdate(a, d, now) {
    if (!a.mark) return;
    const show = !a.dead && d < MARK_M;
    a.mark.visible = show;
    if (!show) return;
    const coming = a.kind === 'croc' && a.state === 'charge';
    const up = a.kind === 'croc' ? a.sp.mark : a.state === 'air' ? 0.9 : a.sp.mark;
    a.mark.position.set(a.x, a.y + up + Math.sin(now / 260 + a.seed) * 0.06, a.z);
    const k = coming ? 1.15 + Math.sin(now / 110) * 0.2 : a.sp.predator ? 0.9 : 0.78;
    a.mark.scale.set(0.06 * k, 0.06 * k, 1);
    a.mark.material.opacity = coming ? 1 : a.sp.predator ? 0.8 : 0.7;
  }

  /* ---------- the rifle's side (hunting.js) ---------- */
  const ray = new THREE.Ray(), hitP = new THREE.Vector3();
  /** a croc's body as spheres along it: tail, body, shoulders, head (the head is the clean shot); a bird's, one */
  function spheres(a) {
    if (a.kind !== 'croc') {
      const lift = a.state === 'air' ? 0.35 : a.sp.body;
      return [{ c: new THREE.Vector3(a.x, a.y + lift, a.z), r: a.kind === 'crane' ? 0.38 : 0.32, head: false }];
    }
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
        if (a.dead) continue;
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
      if (a.hp > 0) { if (a.kind === 'croc') { a.state = 'charge'; a.t = 6; a.from = { x: a.x, z: a.z }; } return false; }
      a.dead = true; a.speed = 0; a.vy = 0; play(a, 'die', 0.1);
      return true;
    },
    alarm(x, z, r = 140) { alarmAt = { x, z, r, until: performance.now() + 2500 }; },
    nearestCarcass(x, z, r = 2.6) {
      let best = null, bd = Infinity;
      for (const a of list) {
        if (!a.dead || a.butchered) continue;
        const d = Math.hypot(a.x - x, a.z - z), reach = r + (a.kind === 'croc' ? 1.2 : 0); // (a croc is long: reach it along its side)
        if (d < reach && d < bd) { bd = d; best = a; }
      }
      return best;
    },
    /** dress one: a crocodile gives its hide or its meat (one or the other), a bird its feathers */
    butcher(a) {
      if (!a || !a.dead || a.butchered) return null;
      a.butchered = true;
      if (a.kind === 'croc') gone.set(a.zone.key, Date.now() + GONE_MS);
      setTimeout(() => drop(a), 1500);
      const loot = a.kind === 'croc' ? (Math.random() < 0.5 ? { crocHide: 1 } : { crocMeat: 2 }) : { ...a.sp.loot };
      return { ...loot, xp: a.sp.xp, kind: a.kind };
    },
    threat(px, pz) {
      let best = null, bd = Infinity;
      for (const a of list) {
        if (a.dead || a.kind !== 'croc' || a.state !== 'charge') continue;
        const d = Math.hypot(a.x - px, a.z - pz); if (d < bd) { bd = d; best = a; }
      }
      return best ? { a: best, d: bd } : null;
    },
    /** ctx: the same as animals.js's (riding, down, onBite, onNotice, camera) */
    update(dt, now, px, pz, ctx = {}) {
      dt = Math.min(dt, 0.1);
      if ((scanT -= dt) <= 0) { scanT = 0.6; scan(px, pz); }
      if (alarmAt && performance.now() > alarmAt.until) alarmAt = null;
      const cam = ctx.camera; if (cam && list.length) frustum.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, m4.copy(cam.matrixWorld).invert()));
      for (const f of flocks.values()) flockUpdate(f, dt, px, pz);
      for (const a of [...list]) {
        if (!a.dead) {
          if (a.kind === 'croc') croc(a, dt, px, pz, ctx);
          else bird(a, dt, px, pz);
        }
        if (a.dead && a.kind !== 'croc' && !a.mixerStopped) { a.mixerStopped = true; if (a.body.mixer) a.body.mixer.timeScale = 0; }
        if (a.dead && !list.includes(a)) continue;
        const d = Math.hypot(a.x - px, a.z - pz), every = levelOf(a, d, cam);
        if (a.kind === 'croc') { // (how hard it is turning, and which way you are from its nose)
          const yr = clamp(wrap(a.hdg - (a.hdg0 ?? a.hdg)) / Math.max(dt, 1e-3), -2.5, 2.5); a.hdg0 = a.hdg; a.curl += ((a.dead ? 0 : yr) - a.curl) * Math.min(1, dt * 4);
          a.aim += ((a.state === 'charge' && !a.dead ? clamp(wrap(Math.atan2(px - a.x, pz - a.z) - a.hdg), -0.7, 0.7) : 0) - a.aim) * Math.min(1, dt * 5);
        }
        a.wait += dt; const pose = ++a.tick % every === 0 && d < 160;
        // (a motion writes only what it changes: the joints turned by hand are first put back as it left them)
        const own = pose && a.body.own; if (own) for (const [j, q] of own) j.quaternion.copy(q);
        if (a.body.mixer && pose) { a.body.mixer.update(a.wait); a.wait = 0; }
        place(a, dt);
        if (own) { for (const [j, q] of own) q.copy(j.quaternion); jawPose(a); bendPose(a); }
        markUpdate(a, d, now);
      }
    },
    /** testing aid: one of a kind right here (in the swamp ground round it) */
    spawnHere(kind, x, z) {
      const zone = zoneAt(x, z);
      if (!zone || !proto[kind]) return null;
      return make(kind, x, z, zone);
    },
    /** testing aid: send a bird off (to land at (x, z), or up into its flock) */
    flyOff(a, x, z) { if (a.flock) rejoin(a); else takeOff(a, { x, z }); },
    load,
  };
}

/** the rifle and the health (hunting.js) see the land's game and the swamps' as one */
export function joinWild(a, b) {
  const pick = (x) => (x && b.list.includes(x) ? b : a);
  return {
    get list() { return a.list.concat(b.list); },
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
