// Christmas at the plazas (the meeting camps, hubs.js) in December: each one keeps a party round its fire.
//
//   the tree   the game's snowy fir, four times the size it was (22 m), fuller, dressed in glass baubles and candy
//              canes (Saritasa's), wreaths, a winding garland of coloured lights, white lights that sparkle, and one
//              gold star on top. Presents heaped at its foot. Ten swings of the axe bring it down; once it lies on the
//              ground it fades away, and a little later it grows back, slowly, dressed again (on your own screen, as
//              every tree the game has: actions.js chops it, this keeps it)
//   the rest   street lights round the plaza, glowing warm, with strings of coloured lights between them, Santa's
//              sleigh full of presents, gingerbread men standing here and there, and red
//              benches round the fire you can sit on (tools/xmas.blend.py, tools/xmas-assets.mjs; credits in
//              public/assets/LICENSES.md)
//
// Built only round the plazas near you, shown while you are near. Everything stands on solid circles (colliders).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createModels } from './glb.js';
import { sample } from './world.js';

export const TREE_SC = 2.4;       // the fir is 9.4 m: a 22 m Christmas tree
export const XMAS_SWINGS = 10;    // axe swings to fell it
const FADE_DOWN = 2.4;            // s: lying on the ground, it fades away over this
const REGROW_AFTER = 4;           // s: then this long before it starts to grow back
const REGROW = 5.5;
export const GINGER_BACK = 60;    // s: an eaten gingerbread man is back this long after (growing up out of the snow for the last GINGER_GROW)
const GINGER_GROW = 3;               // s: growing back (gone to standing again: under 10 s)
const NEAR = 260;                 // m: the parties built and shown within this of you
const FILES = ['gifts', 'canes', 'balls', 'sleigh', 'bench', 'light', 'ginger'];
// the bench (Curved Red Bench, 2 m long, at its own size): where you sit on it, in its own frame (+z its front)
/* The bench as its model is shaped (bench.glb, 2.0 m long): its back's face 0.15 m behind the middle, the seat's top
   0.50 m up just in front of it. You sit back against it, as on the house's chairs (cabin.js): where you stand is the
   back's face less 0.25 m (the hips go 0.12 m back when seated), hips on the seat. (At 0.34 m out you sat on the
   front edge, leaning back on nothing.) */
export const BENCH = { size: 2.0, seat: 0.5, spots: [[-0.5, 0.1], [0.5, 0.1]], solid: [[-0.62, -0.22], [0, -0.22], [0.62, -0.22]] };
const BULB = [[1, 0.3, 0.25], [1, 0.82, 0.3], [0.35, 0.75, 1], [0.4, 1, 0.45], [1, 0.45, 0.85], [1, 1, 0.9]];

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/* The Christmas pieces are lit as if from within a little, and painted brighter: under the plaza's low winter sun and
   by night they sat dark (the gingerbread men, the sleigh, the presents, the lamp posts, the tree's dressing). Each
   material is lifted once (LIFT.color on its colour; its own picture, or its colour, given back as LIFT.glow of light
   that needs none); a lamp's glass, already glowing, is left as it is. */
export const LIFT = { color: 1.35, glow: 0.5 };
const lifted = new WeakMap();
export function liftMaterial(m) {
  if (!m || !m.isMaterial || !m.color || m.userData.lifted) return m;
  if (lifted.has(m)) return lifted.get(m);
  const c = m.clone();
  c.userData = { ...m.userData, lifted: true };
  c.color.multiplyScalar(LIFT.color);
  if (c.emissive && c.emissive.getHex() === 0 && !c.emissiveMap) {
    if (c.map) { c.emissiveMap = c.map; c.emissive.setScalar(LIFT.glow); }
    else if (!c.vertexColors) c.emissive.copy(m.color).multiplyScalar(LIFT.glow);
    else c.emissive.setScalar(LIFT.glow * 0.35); // (colours by vertex: a little light all over)
  }
  lifted.set(m, c);
  return c;
}

/** a soft round dot, for the lights' glow */
function glowTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,.85)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/**
 * group: where it is drawn;  parts(name): a { geo, mat } of the seasons' parts (fir_trunk, fir_leaves), or null until
 * the seasons' models are in;  hubs(): the plazas
 */
export function createXmasParty({ group, parts, hubs }) {
  const models = typeof document === 'undefined' ? null : createModels(Object.fromEntries(FILES.map((k) => [k, `assets/models/xmas/${k}.glb`])));
  let started = false, glow = null;
  const parties = new Map(), out = []; // hub id → { hub, g, tree, solids, lights: [Points], built }
  const ground = (x, z) => sample(x, z).h;
  const dry = (x, z) => { const s = sample(x, z); return s.h > 1.0 && !s.riv; };

  /* ---------- where things go round one plaza ---------- */
  function layout(h) {
    const at = (a, r) => ({ x: h.x + Math.sin(a) * r, z: h.z + Math.cos(a) * r, a });
    // the tree: a little way out, on dry, level ground (its branches reach 7 m round it)
    let tree = null;
    for (let k = 0; k < 10 && !tree; k++) {
      const p = at(h.face + 1.15 + k * 0.45, 16);
      if (dry(p.x, p.z) && Math.abs(ground(p.x + 2, p.z) - ground(p.x - 2, p.z)) < 0.8) tree = p;
    }
    tree = tree || at(h.face + 1.15, 16);
    // the sleigh on the other side of the fire from the tree, along the ring, its team ahead of it
    const sleigh = at(tree.a + Math.PI * 0.95, 12.5);
    return { tree, sleigh };
  }

  /* ---------- the trees ---------- */
  /** a dressed fir at p, sc times the forest's (star: one gold star on its top) */
  function buildTree(p, sc = TREE_SC, star = true) {
    const T = new THREE.Group();
    T.position.set(p.x, ground(p.x, p.z) - 0.2, p.z);
    T.rotation.order = 'YXZ';
    const fade = []; // [mesh, kind]: 'aFade' (the forest's dissolve) or 'opacity'
    const addPart = (name, s2 = sc) => {
      const q = parts(name);
      if (!q) return null;
      const geo = q.geo.clone();
      // the fir wears the forest's own bark and needles, which dissolve by a per-vertex aFade (forestry.js)
      geo.setAttribute('aFade', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(1), 1));
      const m = new THREE.Mesh(geo, q.mat);
      m.scale.setScalar(s2); m.castShadow = true; m.receiveShadow = true;
      if (q.mat.userData && q.mat.userData.depth) m.customDepthMaterial = q.mat.userData.depth;
      T.add(m);
      fade.push([m, 'aFade']);
      return m;
    };
    addPart('fir_trunk'); const leaves = addPart('fir_leaves');
    // fuller than a fir of the woods: two more layers of branches, turned between the first one's
    for (const [turn, k] of [[0.55, 0.93], [1.1, 0.85]]) { const m = addPart('fir_leaves', sc * k); if (m) { m.rotation.y = turn; m.position.y = 0.7 * (1 - k) * 10 * (sc / TREE_SC); m.castShadow = false; } }
    // the canopy's reach at each height (to dress it from the outside in)
    const prof = new Float32Array(48);
    let H = 9.4 * sc;
    if (leaves) {
      const a = leaves.geometry.attributes.position;
      leaves.geometry.computeBoundingBox();
      H = leaves.geometry.boundingBox.max.y * sc;
      for (let i = 0; i < a.count; i++) { const y = a.getY(i) * sc, r = Math.hypot(a.getX(i), a.getZ(i)) * sc, b = Math.max(0, Math.min(47, Math.floor((y / H) * 48))); if (r > prof[b]) prof[b] = r; }
      for (let b = 46; b >= 0; b--) prof[b] = Math.max(prof[b], prof[b + 1] * 0.98); // (a cone: never narrower lower down)
    }
    const reach = (y) => prof[Math.max(0, Math.min(47, Math.floor((y / H) * 48)))];
    const k = sc / TREE_SC; // (a smaller one: fewer lights, smaller)
    // a garland of little coloured lights winding up it, and white ones all over that sparkle
    const lights = points(Math.round(420 * k + 60), (i, n) => { const t = i / n, y = 1.6 * k + t * (H * 0.9 - 1.6 * k), a = t * Math.PI * 2 * (star ? 7.5 : 4.5), r = reach(y) * 0.97 + 0.12; return [Math.sin(a) * r, y, Math.cos(a) * r, BULB[i % BULB.length]]; }, 0.55 * Math.max(0.6, k));
    const sparkle = points(Math.round(320 * k + 50), (i, n) => { const y = 1.2 * k + (H * 0.93 - 1.2 * k) * Math.sqrt((i + 0.5) / n), a = i * 2.39996 + 0.7, r = reach(y) * (0.8 + ((i * 13) % 7) * 0.035); return [Math.sin(a) * r, y, Math.cos(a) * r, [1, 1, 1]]; }, 0.42 * Math.max(0.6, k));
    sparkle.userData.sparkle = true;
    T.add(lights, sparkle); fade.push([lights, 'opacity'], [sparkle, 'opacity']);
    const rec = { key: 'xmas-' + p.x.toFixed(0) + ',' + p.z.toFixed(0), xmas: true, swings: XMAS_SWINGS, x: p.x, y: T.position.y, z: p.z, sc, rr: 0, g: T, fade, lights, sparkle, star: null, halo: null, H, reach, dressed: false,
      state: 'up', t: 0, hidden: false, busy: false, pose: (tr, ...a) => poseTree(tr, ...a), down: (tr) => down(tr) };
    if (star) { // one gold star on top, shining
      const shape = new THREE.Shape();
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.48 : 1.15; shape[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
      const starGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 1 });
      starGeo.translate(0, 0, -0.14);
      rec.star = new THREE.Mesh(starGeo, new THREE.MeshBasicMaterial({ color: 0xffd34a }));
      rec.star.position.y = H + 0.9;
      rec.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffd36a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 }));
      rec.halo.scale.setScalar(5.5); rec.halo.position.y = H + 0.9;
      T.add(rec.star, rec.halo); fade.push([rec.star, 'opacity'], [rec.halo, 'opacity']);
    }
    group.add(T);
    return rec;
  }
  /** a set of glowing dots: at(i, n) → [x, y, z, [r, g, b]] */
  function points(n, at, size) {
    const pos = new Float32Array(n * 3), cols = new Float32Array(n * 3), base = [];
    for (let i = 0; i < n; i++) { const [x, y, z, c] = at(i, n); pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; cols.set(c, i * 3); base.push(c); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3).setUsage(THREE.DynamicDrawUsage));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pts.userData.base = base; pts.frustumCulled = false;
    return pts;
  }
  /** hang copies of each kind of a model's parts (its meshes, at their own size) over the canopy, an InstancedMesh a kind:
   *  n in all, from y0 (share of the height) up; size: how many times their own size; yaw(a): turned to face out */
  function hang(tr, kinds, n, y0, size, salt) {
    const k = tr.sc / TREE_SC, per = Math.ceil(n / kinds.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    kinds.forEach(({ geo, mat }, j) => {
      const im = new THREE.InstancedMesh(geo, mat, per);
      let c = 0;
      for (let m = 0; m < per; m++) {
        const i = j + m * kinds.length; if (i >= n) break;
        const f = (i + 0.5) / n, y = tr.H * (y0 + (0.86 - y0) * Math.sqrt(f)), a = i * 2.39996 + salt, r = tr.reach(y) * 0.9;
        if (r < 0.4) continue;
        q.setFromAxisAngle(up, a); // (facing out from the trunk)
        im.setMatrixAt(c++, m4.compose(v.set(Math.sin(a) * r, y - 0.3 * k, Math.cos(a) * r), q, sv.setScalar(size(i) * Math.max(0.55, k))));
      }
      im.count = c; im.castShadow = true; im.receiveShadow = true;
      tr.g.add(im); tr.fade.push([im, 'opacity']);
    });
  }
  /** a model's meshes as { geo, mat } (each its own material, to fade with the tree) */
  const kindsOf = (key) => { const src = models.make(key, { raw: true }), out = []; if (src) src.traverse((o) => { if (o.isMesh) { const mat = liftMaterial(o.material).clone(); mat.transparent = false; out.push({ geo: o.geometry, mat }); } }); return out; };
  /** a wreath: a ring of fir, red berries, a red bow at its foot (facing +z) */
  let wreathGeo = null;
  function wreath() {
    if (wreathGeo) return wreathGeo;
    const tint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const w = 0.85 + ((i * 7) % 5) * 0.06; a[i * 3] = c.r * w; a[i * 3 + 1] = c.g * w; a[i * 3 + 2] = c.b * w; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
    const parts = [tint(new THREE.TorusGeometry(0.42, 0.15, 7, 16), 0x2e7d3a)];
    for (let i = 0; i < 7; i++) { const a = 0.5 + i * 0.75; parts.push(tint(new THREE.SphereGeometry(0.065, 6, 5).translate(Math.sin(a) * 0.42, Math.cos(a) * 0.42, 0.12), 0xd8262b)); }
    for (const sgn of [-1, 1]) parts.push(tint(new THREE.ConeGeometry(0.13, 0.3, 6).rotateZ(sgn * Math.PI / 2).translate(sgn * 0.15, -0.42, 0.14), 0xd42a2a));
    parts.push(tint(new THREE.SphereGeometry(0.08, 6, 5).translate(0, -0.42, 0.15), 0xb81e22));
    for (const sgn of [-1, 1]) parts.push(tint(new THREE.BoxGeometry(0.07, 0.32, 0.03).rotateZ(sgn * 0.3).translate(sgn * 0.08, -0.62, 0.13), 0xd42a2a));
    wreathGeo = mergeGeometries(parts.map((g) => g.toNonIndexed()));
    wreathGeo.computeVertexNormals();
    return wreathGeo;
  }
  /** the dressing that comes with the downloaded models (once balls.glb and canes.glb are in): glass baubles, candy
   *  canes hung on the branches, and wreaths */
  function dress(tr) {
    if (tr.dressed || !models || !models.has('balls') || !models.has('canes')) return;
    const balls = kindsOf('balls'), canes = kindsOf('canes');
    if (!balls.length || !canes.length) return;
    tr.dressed = true;
    hang(tr, balls, 132, 0.1, (i) => 4.2 + ((i * 7) % 5) * 0.5, 0);
    hang(tr, canes, 36, 0.12, (i) => 4.4 + ((i * 3) % 4) * 0.4, 1.1);
    hang(tr, [{ geo: wreath(), mat: liftMaterial(new THREE.MeshLambertMaterial({ vertexColors: true })) }], 14, 0.16, (i) => 1 + ((i * 5) % 3) * 0.15, 2.3);
  }
  /** felled (actions.js, once it lies still): it fades from there */
  function down(tr) { if (tr && tr.xmas) { tr.state = 'down'; tr.t = 0; tr.busy = false; } }
  /** fall: radians over toward (dx, dz); grow: 0..1 */
  function poseTree(tr, fall = 0, dx = 0, dz = 1, grow = 1) {
    const ax = new THREE.Vector3(dz, 0, -dx).normalize();
    tr.g.quaternion.setFromAxisAngle(ax, fall);
    tr.g.scale.setScalar(Math.max(0.0001, grow));
  }
  function setFade(tr, f) {
    for (const [m, kind] of tr.fade) {
      if (kind === 'aFade') { const a = m.geometry.attributes.aFade; a.array.fill(f); a.needsUpdate = true; }
      else {
        const mat = m.material;
        if (mat.userData.op === undefined) { mat.userData.op = mat.opacity; mat.transparent = true; }
        mat.opacity = mat.userData.op * f;
      }
    }
    tr.g.visible = f > 0.01;
  }

  /* ---------- the party round the fire ---------- */
  function put(g, key, x, z, opts, yaw = 0, y = null) {
    const m = models && models.make(key, opts);
    if (!m) return null;
    m.position.set(x, y === null ? ground(x, z) : y, z);
    m.rotation.y += yaw;
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.add(m);
    return m;
  }
  /** (lx, lz) in the frame of a thing at (x, z) turned yaw (its +z its front) → the world */
  const toWorld = (x, z, yaw, lx, lz) => ({ x: x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z: z - lx * Math.sin(yaw) + lz * Math.cos(yaw) });
  function buildParty(P) {
    const { hub: h, lay } = P, g = P.g, S = P.solids;
    const ring = (a, r) => ({ x: h.x + Math.sin(a) * r, z: h.z + Math.cos(a) * r });
    const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
    const sl = lay.sleigh;
    const clear = (x, z, r) => Math.hypot(x - lay.tree.x, z - lay.tree.z) > 7.5 + r && Math.hypot(x - sl.x, z - sl.z) > 4.5 + r && dry(x, z);
    // presents heaped round the tree's foot: four heaps, and single ones scattered further out
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + 0.5, x = lay.tree.x + Math.sin(a) * 2.7, z = lay.tree.z + Math.cos(a) * 2.7;
      const gm = put(g, 'gifts', x, z, { pick: 'gift_extra', fit: 'x', size: 2.3 }, a + 2.4);
      if (gm) P.gifts.push(gm);
      S.push({ x, z, r: 1.0, top: Infinity }); // (solid: you walk round the presents, not through them)
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.3999 + 0.2, r = 4.4 + (i % 3) * 0.6, x = lay.tree.x + Math.sin(a) * r, z = lay.tree.z + Math.cos(a) * r;
      const sz = 0.75 + ((i * 5) % 3) * 0.2;
      const gm = put(g, 'gifts', x, z, { pick: 'gift_0' + (1 + (i % 4)), fit: 'y', size: sz }, a * 1.7);
      if (gm) P.gifts.push(gm);
      S.push({ x, z, r: sz * 0.72, top: Infinity });
    }
    // Santa's sleigh, full of presents, along the ring
    const dir = sl.a + Math.PI / 2, fx = Math.sin(dir), fz = Math.cos(dir);
    put(g, 'sleigh', sl.x, sl.z, { fit: 'x', size: 4.6 }, dir - Math.PI / 2);
    for (const u of [-1.5, -0.5, 0.5, 1.5]) S.push({ x: sl.x + fx * u, z: sl.z + fz * u, r: 0.8, top: Infinity });
    // street lights round the plaza with strings of lights between them (clear of the tree and the sleigh)
    const posts = [];
    for (let i = 0; i < 9; i++) {
      const a = h.face + 0.35 + (i / 9) * Math.PI * 2, p = ring(a, 11);
      if (!clear(p.x, p.z, 1)) { posts.push(null); continue; }
      const yaw = face(p.x, p.z, h.x, h.z), lamp = put(g, 'light', p.x, p.z, { fit: 'y', size: 3.6, tint: 2.2 }, yaw); // (a lighter iron than the model's)
      S.push({ x: p.x, z: p.z, r: 0.25, top: Infinity });
      posts.push({ ...p, y: ground(p.x, p.z) + 3.25 });
      // its lamp glows warm (a soft halo where the lamp's glass is)
      if (lamp) {
        lamp.updateMatrixWorld(true);
        const box = new THREE.Box3();
        lamp.traverse((o) => { if (o.isMesh && o.material && o.material.emissiveMap) { box.expandByObject(o); o.material.emissive.set(0xffe2b0); o.material.emissiveIntensity = 2.2; } });
        if (!box.isEmpty()) {
          const c = box.getCenter(new THREE.Vector3());
          const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffdca8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }));
          halo.position.copy(c); halo.position.y -= 0.05; halo.scale.setScalar(2.6);
          g.add(halo); P.glows.push(halo);
          // and a warm pool of light on the snow under it
          const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glow, color: 0xffc98a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }));
          pool.position.set(c.x, ground(c.x, c.z) + 0.06, c.z); pool.scale.set(7, 1, 7); pool.renderOrder = 2;
          g.add(pool); P.pools.push(pool);
        }
      }
    }
    const spans = [];
    for (let i = 0; i < posts.length; i++) { const a = posts[i], b = posts[(i + 1) % posts.length]; if (a && b) spans.push([a, b]); }
    if (spans.length) {
      const PER = 24, sag = (t) => Math.sin(t * Math.PI) * 0.6;
      P.strings = points(spans.length * PER, (i) => {
        const [a, b] = spans[Math.floor(i / PER)], t = ((i % PER) + 0.5) / PER;
        return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - sag(t), a.z + (b.z - a.z) * t, BULB[i % BULB.length]];
      }, 0.42);
      g.add(P.strings);
      const wire = [];
      spans.forEach(([a, b]) => { for (let k = 0; k < 12; k++) for (const t of [k / 12, (k + 1) / 12]) wire.push(new THREE.Vector3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - sag(t) + 0.05, a.z + (b.z - a.z) * t)); });
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wire), new THREE.LineBasicMaterial({ color: 0x1e2a22 })));
    }
    // gingerbread men standing about the plaza, here and there (the same spots every time)
    for (let i = 0, n = 0; i < 40 && n < 6; i++) {
      const a = hash(h.id, i) * Math.PI * 2, r = 5.8 + hash(h.id, i + 99) * 7.5, p = ring(a, r);
      if (!clear(p.x, p.z, 0.6) || Math.abs(Math.atan2(Math.sin(a - h.face), Math.cos(a - h.face))) < 0.3 || Math.abs(Math.atan2(Math.sin(a - h.face - Math.PI), Math.cos(a - h.face - Math.PI))) < 1.6 && r < 6.5) continue;
      const gm = put(g, 'ginger', p.x, p.z, { fit: 'y', size: 1.0 + hash(h.id, i + 7) * 0.3 }, face(p.x, p.z, h.x, h.z) + (hash(h.id, i + 3) - 0.5) * 1.2);
      const solid = { x: p.x, z: p.z, r: 0.28, top: Infinity };
      S.push(solid);
      if (gm) P.gingers.push({ m: gm, solid, x: p.x, z: p.z, gone: 0, sc: gm.scale.x });
      n++;
    }
    // red benches round the fire, facing it, on the far side from the way in — to sit on
    for (const da of [-1.05, 0, 1.05]) {
      const a = h.face + Math.PI + da, p = ring(a, 4.9), yaw = face(p.x, p.z, h.x, h.z);
      put(g, 'bench', p.x, p.z, { fit: 'x', size: BENCH.size }, yaw);
      const b = { id: P.benches.length, solids: BENCH.solid.map(([lx, lz]) => ({ ...toWorld(p.x, p.z, yaw, lx, lz), r: 0.36, top: Infinity })) };
      P.benches.push(b);
      for (const [lx, lz] of BENCH.spots) P.seats.push({ ...toWorld(p.x, p.z, yaw, lx, lz), face: yaw, y: BENCH.seat, bench: b });
    }
    for (const s of S) if (s.top !== Infinity) s.top += ground(s.x, s.z); // (heights above the ground → in the world)
    // brighter, all of them (the lamps' glass keeps its own glow: done above, so it is passed over)
    g.traverse((o) => { if (o.isMesh && !o.isPoints && o.material && o.material.isMeshLambertMaterial) o.material = liftMaterial(o.material); });
    P.built = true;
  }
  const hash = (id, i) => { let x = Math.sin((id.length * 131 + id.charCodeAt(id.length - 1) * 17 + i * 12.9898) * 43758.5453); return x - Math.floor(x); };

  /* ---------- sitting on a bench (the button by it; the stick stands you up) ---------- */
  const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };
  /** hips on the seat (the poses' 0.93 m hip height), thighs level, shins down (as on the house's chairs, cabin.js) */
  /* Seated on a bench: the hips 0.06 m over its seat (a real height, in metres) and 0.12 m back from where you stand.
     A pose's drop and back are in the units the poses were made in (a 0.93 m hip height); the body here is smaller
     (its hips some 0.57 m up), so the seat is reached in its own units (hero.hipHeight, hero.poseUnit), or the hips
     sank 0.2 m into the seat, the legs through it. */
  const SEATED = (seat, fit = { hip: 0.93, unit: 1 }) => ({ ...STAND, drop: (seat + 0.06 - fit.hip) / fit.unit, back: -0.12 / fit.unit, lean: -0.08, legL: -1.5, legR: -1.42, kneeL: 1.48, kneeR: 1.38,
    armLX: -0.5, armRX: -0.45, armLZ: 0.16, armRZ: -0.16, elbowL: -0.7, elbowR: -0.65, headX: 0.06 });
  const mix = (a, b, k) => { const o = {}; for (const c in b) o[c] = (a[c] || 0) + (b[c] - (a[c] || 0)) * k; return o; };
  let seated = null; // { seat, from, t }
  function ensure(h) {
    let P = parties.get(h.id);
    if (!P) {
      const g = new THREE.Group();
      group.add(g);
      const lay = layout(h);
      P = { hub: h, lay, g, solids: [], benches: [], seats: [], gingers: [], gifts: [], glows: [], pools: [], tree: null, built: false, strings: null, trunk: { x: lay.tree.x, z: lay.tree.z, r: 1.0, top: Infinity } };
      parties.set(h.id, P);
    }
    if (!P.tree && parts('fir_leaves')) P.tree = buildTree(P.lay.tree);
    if (P.tree) dress(P.tree);
    if (!P.built && models && FILES.every((f) => models.has(f))) buildParty(P);
    return P;
  }

  /** the lights twinkle (each bulb its own beat) */
  function twinkle(pts, t, k = 1) {
    if (!pts) return;
    const c = pts.geometry.attributes.color, base = pts.userData.base;
    for (let i = 0; i < base.length; i++) {
      const w = 0.45 + 0.55 * Math.max(0, Math.sin(t * (1.3 + (i % 5) * 0.37) + i * 1.7)) * k;
      c.setXYZ(i, base[i][0] * w, base[i][1] * w, base[i][2] * w);
    }
    c.needsUpdate = true;
  }

  /** the white lights sparkle: each one dim, then a quick bright flash now and then */
  function sparkle(pts, t) {
    if (!pts) return;
    const c = pts.geometry.attributes.color;
    for (let i = 0; i < c.count; i++) {
      const f = Math.sin(t * (2.3 + (i % 7) * 0.41) + i * 2.17), w = 0.18 + 0.95 * Math.pow(Math.max(0, f), 10);
      c.setXYZ(i, w, w, w * 0.96);
    }
    c.needsUpdate = true;
  }

  return {
    /** the plazas' trees within r of (x, z) that can be chopped (actions.js: tree.swings, tree.pose, tree.down) */
    nearestTree(x, z, r) {
      let best = null, bd = r * r;
      for (const P of parties.values()) {
        const tr = P.tree;
        if (!tr || tr.state !== 'up' || tr.hidden) continue;
        const d = (tr.x - x) ** 2 + (tr.z - z) ** 2;
        if (d < bd) { bd = d; best = tr; }
      }
      return best;
    },
    /** solid circles for the walker (the tree's trunk while it stands, the heap of presents, the party's pieces) */
    colliders(x, z) {
      out.length = 0;
      for (const P of parties.values()) {
        if (Math.abs(P.hub.x - x) > 60 || Math.abs(P.hub.z - z) > 60) continue;
        if (P.tree && P.tree.state === 'up') out.push(P.trunk);
        for (const s of P.solids) if (!s.eaten) out.push(s);
        for (const b of P.benches) if (!seated || seated.seat.bench !== b) for (const s of b.solids) out.push(s);
      }
      return out;
    },
    /** where the land's own trees make room: [x, z, r] */
    clearings() {
      const out = [];
      for (const h of hubs()) { const L = layout(h); out.push([h.x, h.z, 14], [L.tree.x, L.tree.z, 10], [L.sleigh.x, L.sleigh.z, 8]); }
      return out;
    },
    /** a chopped tree is down: it fades away, then grows back */
    pose: poseTree,
    update(dt, px, pz, now) {
      if (!glow && typeof document !== 'undefined') glow = glowTex();
      const t = now / 1000;
      for (const h of hubs()) {
        const d = Math.hypot(h.x - px, h.z - pz);
        const P = d < NEAR ? ensure(h) : parties.get(h.id);
        if (!P) continue;
        P.g.visible = d < NEAR + 60;
        if (P.tree) {
          const tr = P.tree;
          tr.g.visible = P.g.visible && tr.state !== 'gone';
          if (tr.state === 'down') { // lying there: fading away
            tr.t += dt;
            setFade(tr, 1 - ease(tr.t / FADE_DOWN));
            if (tr.t >= FADE_DOWN) { tr.state = 'gone'; tr.t = 0; tr.hidden = true; }
          } else if (tr.state === 'gone') {
            tr.t += dt;
            if (tr.t >= REGROW_AFTER) { tr.state = 'grow'; tr.t = 0; tr.g.quaternion.identity(); tr.g.visible = true; }
          } else if (tr.state === 'grow') { // up out of the snow again, slowly, dressed
            tr.t += dt;
            const k = ease(tr.t / REGROW);
            poseTree(tr, 0, 0, 1, 0.05 + 0.95 * k); setFade(tr, Math.min(1, k * 1.6));
            if (tr.t >= REGROW) { tr.state = 'up'; tr.hidden = false; poseTree(tr, 0); setFade(tr, 1); }
          }
          if (d < 120 && tr.g.visible) {
            twinkle(tr.lights, t, tr.state === 'up' ? 1 : 0.5); sparkle(tr.sparkle, t);
            const s = 1 + Math.sin(t * 2.1) * 0.08; tr.halo.scale.setScalar(5.5 * s); tr.star.rotation.y = Math.sin(t * 0.6) * 0.35;
          }
        }
        // eaten gingerbread men: gone a while, then back, growing up out of the snow
        for (const gi of P.gingers) {
          if (!gi.gone) continue;
          gi.gone -= dt;
          if (gi.gone > GINGER_GROW) { gi.m.visible = false; continue; }
          if (gi.gone <= 0) { gi.gone = 0; gi.m.visible = true; gi.m.scale.setScalar(gi.sc); gi.solid.eaten = false; continue; }
          gi.m.visible = true; gi.m.scale.setScalar(gi.sc * Math.max(0.02, ease(1 - gi.gone / GINGER_GROW)));
        }
        if (d < 120) {
          twinkle(P.strings, t * 0.8);
          for (let i = 0; i < P.glows.length; i++) P.glows[i].material.opacity = 0.82 + 0.1 * Math.sin(t * 1.7 + i);
          for (let i = 0; i < P.pools.length; i++) P.pools[i].material.opacity = 0.5 * (0.94 + 0.06 * Math.sin(t * 1.7 + i));
        }
      }
      if (!started && models && hubs().some((h) => Math.hypot(h.x - px, h.z - pz) < NEAR + 100)) { started = true; models.start(); }
    },
    down,
    /** the nearest gingerbread man (not eaten) within r of (x, z), or null */
    nearestGinger(x, z, r) {
      let best = null, bd = r * r;
      for (const P of parties.values()) for (const gi of P.gingers) {
        if (gi.gone) continue;
        const d = (gi.x - x) ** 2 + (gi.z - z) ** 2;
        if (d < bd) { bd = d; best = gi; }
      }
      return best;
    },
    /** eat it: it goes (and is no longer in the way), and comes back GINGER_BACK s later */
    eatGinger(gi) { if (!gi || gi.gone) return false; gi.gone = GINGER_BACK; gi.m.visible = false; gi.solid.eaten = true; return true; },
    /** a small copy of a gingerbread man, to hold in the hand while eating it (null until the models are in) */
    gingerSnack() { const m = models && models.has('ginger') && models.make('ginger', { fit: 'y', size: 0.24 }); if (m) m.traverse((o) => { if (o.isMesh) o.material = liftMaterial(o.material); }); return m || null; },
    /** the presents' meshes near (x, z), to pick with a double tap */
    giftsNear(x, z, r = 60) { const out = []; for (const P of parties.values()) if (P.g.visible && Math.hypot(P.hub.x - x, P.hub.z - z) < r) out.push(...P.gifts); return out; },
    /** the nearest free bench seat within r of (x, z), or null */
    nearestSeat(x, z, r) {
      let best = null, bd = r * r;
      for (const P of parties.values()) for (const s of P.seats) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = s; } }
      return best;
    },
    /** sit down on a bench seat (from where you stand: a step to it, turned to its front) */
    sit(seat, P) { seated = { seat, from: { x: P.x, z: P.z, face: P.face }, t: 0 }; P.vx = P.vz = 0; },
    stand() { seated = null; },
    get seated() { return !!seated; },
    /** each frame while sitting: where you are, and the pose on the bench */
    seatPose(dt, P, fit) {
      if (!seated) return null;
      const a = seated, s = a.seat;
      a.t += dt;
      const k = ease(a.t / 0.6);
      P.x = a.from.x + (s.x - a.from.x) * k; P.z = a.from.z + (s.z - a.from.z) * k;
      let df = s.face - a.from.face; df = Math.atan2(Math.sin(df), Math.cos(df));
      P.face = a.from.face + df * k; P.vx = P.vz = 0;
      const o = mix(STAND, SEATED(s.y, fit), k); o.lean += Math.sin(a.t * 1.3) * 0.02 * k;
      return o;
    },
    get debug() { return [...parties.values()].map((P) => ({ id: P.hub.id, sleigh: [+P.lay.sleigh.x.toFixed(1), +P.lay.sleigh.z.toFixed(1)], seats: P.seats.length, tree: P.tree && { state: P.tree.state, x: +P.tree.x.toFixed(1), z: +P.tree.z.toFixed(1), H: +P.tree.H.toFixed(1) }, built: P.built, solids: P.solids.length })); },
  };
}
