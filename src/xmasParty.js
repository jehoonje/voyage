// Christmas at the plazas (the meeting camps, hubs.js) in December: each one keeps a party round its fire.
//
//   the tree   the game's snowy fir, four times the size it was (22 m), dressed: the winter set's lights and baubles
//              (winter.glb 'xmas'), a gold star on top that shines, a hundred and more baubles, a garland of little
//              lights winding up it that twinkle, and a heap of presents at its foot. Ten swings of the axe bring it
//              down; once it lies on the ground it fades away, and a little later it grows back, slowly, dressed again
//              (on your own screen, as every tree the game has: actions.js chops it, this keeps it)
//   the rest   a sleigh piled with presents and its four reindeer, Rudolph's red nose leading them; lamp posts round
//              the plaza with strings of coloured lights between them; candy canes, two nutcrackers at the way in,
//              gingerbread folk by the tree, benches round the fire — Kenney's Holiday Kit (CC0, tools/xmas-assets.mjs)
//
// Built only round the plazas near you, shown while you are near. Everything stands on solid circles (colliders).
import * as THREE from 'three';
import { createModels } from './glb.js';
import { sample } from './world.js';

export const TREE_SC = 2.4;       // the fir is 9.4 m: a 22 m Christmas tree
export const XMAS_SWINGS = 10;    // axe swings to fell it
const FADE_DOWN = 2.4;            // s: lying on the ground, it fades away over this
const REGROW_AFTER = 80;          // s: then this long before it starts to grow back
const REGROW = 14;                // s: growing back, slowly
const NEAR = 260;                 // m: the parties built and shown within this of you
const FILES = ['reindeer', 'sled-long', 'present-a-cube', 'present-a-rectangle', 'present-a-round', 'present-b-cube', 'present-b-round',
  'candy-cane-red', 'candy-cane-green', 'lantern', 'nutcracker', 'gingerbread-man', 'gingerbread-woman', 'bench'];
const BAUBLE = [0xd23a32, 0xe8b43a, 0xd9dde4, 0x2f6ed6, 0x9a3fc4, 0x2fa05a];
const BULB = [[1, 0.3, 0.25], [1, 0.82, 0.3], [0.35, 0.75, 1], [0.4, 1, 0.45], [1, 0.45, 0.85], [1, 1, 0.9]];

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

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
 * group: where it is drawn;  parts(name): a { geo, mat } of the seasons' parts (fir_trunk, fir_leaves, the winter set's
 * xmas_* and gifts_*), or null until winter.glb is in;  partsOf(kind): their names;  hubs(): the plazas
 */
export function createXmasParty({ group, parts, partsOf, hubs }) {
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

  /* ---------- the tree ---------- */
  function buildTree(p) {
    const T = new THREE.Group();
    T.position.set(p.x, ground(p.x, p.z) - 0.2, p.z);
    T.rotation.order = 'YXZ';
    const fade = []; // [mesh, kind]: 'aFade' (the forest's dissolve) or 'opacity'
    const addPart = (name, sc = TREE_SC) => {
      const q = parts(name);
      if (!q) return null;
      const geo = q.geo.clone();
      // the fir wears the forest's own bark and needles, which dissolve by a per-vertex aFade (forestry.js); the
      // winter set's lights and baubles get a material of their own here, to fade by its opacity
      const fir = name.startsWith('fir_');
      geo.setAttribute('aFade', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(1), 1));
      const mat = fir ? q.mat : q.mat.isMeshBasicMaterial
        ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true })
        : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x303030, transparent: true });
      const m = new THREE.Mesh(geo, mat);
      m.scale.setScalar(sc); m.castShadow = fir; m.receiveShadow = true;
      if (fir && q.mat.userData && q.mat.userData.depth) m.customDepthMaterial = q.mat.userData.depth;
      T.add(m);
      fade.push([m, fir ? 'aFade' : 'opacity']);
      return m;
    };
    addPart('fir_trunk'); const leaves = addPart('fir_leaves');
    // fuller than a fir of the woods: two more layers of branches, turned between the first one's
    for (const [turn, k] of [[0.55, 0.93], [1.1, 0.85]]) { const m = addPart('fir_leaves', TREE_SC * k); if (m) { m.rotation.y = turn; m.position.y = 0.7 * (1 - k) * 10; m.castShadow = false; } }
    for (const n of partsOf('xmas')) addPart(n);
    // the canopy's reach at each height (to dress it from the outside in)
    const prof = new Float32Array(48);
    let H = 22;
    if (leaves) {
      const a = leaves.geometry.attributes.position;
      leaves.geometry.computeBoundingBox();
      H = leaves.geometry.boundingBox.max.y * TREE_SC;
      for (let i = 0; i < a.count; i++) { const y = a.getY(i) * TREE_SC, r = Math.hypot(a.getX(i), a.getZ(i)) * TREE_SC, b = Math.max(0, Math.min(47, Math.floor((y / H) * 48))); if (r > prof[b]) prof[b] = r; }
      for (let b = 46; b >= 0; b--) prof[b] = Math.max(prof[b], prof[b + 1] * 0.98); // (a cone: never narrower lower down)
    }
    const reach = (y) => prof[Math.max(0, Math.min(47, Math.floor((y / H) * 48)))];
    // baubles over the outside of the branches
    const ball = new THREE.SphereGeometry(0.24, 10, 8);
    const ballMat = new THREE.MeshLambertMaterial({ vertexColors: false, emissive: 0x222222 });
    const NB = 140, balls = new THREE.InstancedMesh(ball, ballMat, NB);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    let bi = 0;
    for (let i = 0; i < NB; i++) {
      const y = 2.4 + (H * 0.88 - 2.4) * Math.sqrt((i + 0.5) / NB), a = i * 2.39996, r = reach(y) * 0.9;
      if (r < 0.5) continue;
      const s = 0.8 + ((i * 7) % 5) * 0.12;
      m4.makeScale(s, s, s).setPosition(Math.sin(a) * r, y - 0.2, Math.cos(a) * r);
      balls.setMatrixAt(bi, m4); balls.setColorAt(bi, col.setHex(BAUBLE[i % BAUBLE.length])); bi++;
    }
    balls.count = bi; balls.castShadow = true;
    T.add(balls); fade.push([balls, 'opacity']);
    // a garland of little lights winding up it
    const NL = 420, pos = new Float32Array(NL * 3), cols = new Float32Array(NL * 3), base = [];
    for (let i = 0; i < NL; i++) {
      const t = i / NL, y = 1.6 + t * (H * 0.9 - 1.6), a = t * Math.PI * 2 * 7.5, r = reach(y) * 0.97 + 0.12;
      pos[i * 3] = Math.sin(a) * r; pos[i * 3 + 1] = y; pos[i * 3 + 2] = Math.cos(a) * r;
      const c = BULB[i % BULB.length]; base.push(c);
      cols.set(c, i * 3);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    lg.setAttribute('color', new THREE.BufferAttribute(cols, 3).setUsage(THREE.DynamicDrawUsage));
    const lights = new THREE.Points(lg, new THREE.PointsMaterial({ size: 0.55, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    lights.userData.base = base; lights.frustumCulled = false;
    T.add(lights); fade.push([lights, 'opacity']);
    // the star on top: gold, shining
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.48 : 1.15; shape[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
    const starGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 1 });
    starGeo.translate(0, 0, -0.14);
    const star = new THREE.Mesh(starGeo, new THREE.MeshBasicMaterial({ color: 0xffd34a }));
    star.position.y = H + 0.9;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffd36a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 }));
    halo.scale.setScalar(5.5); halo.position.y = H + 0.9;
    T.add(star, halo); fade.push([star, 'opacity'], [halo, 'opacity']);
    group.add(T);
    return { key: 'xmas-' + p.x.toFixed(0) + ',' + p.z.toFixed(0), xmas: true, swings: XMAS_SWINGS, x: p.x, y: T.position.y, z: p.z, sc: TREE_SC, rr: 0, g: T, fade, lights, star, halo, H,
      state: 'up', t: 0, hidden: false, busy: false, pose: (tr, ...a) => poseTree(tr, ...a), down: (tr) => down(tr) };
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

  /* ---------- the party round the fire (Kenney's pieces) ---------- */
  function put(g, key, x, z, opts, yaw = 0, y = null) {
    const m = models && models.make(key, opts);
    if (!m) return null;
    m.position.set(x, y === null ? ground(x, z) : y, z);
    m.rotation.y += yaw;
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.add(m);
    return m;
  }
  function buildParty(P) {
    const { hub: h, lay } = P, g = P.g, S = P.solids;
    const ring = (a, r) => ({ x: h.x + Math.sin(a) * r, z: h.z + Math.cos(a) * r });
    const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
    // presents heaped round the tree's foot
    const pk = ['present-a-cube', 'present-a-rectangle', 'present-a-round', 'present-b-cube', 'present-b-round'];
    for (let i = 0; i < 16; i++) {
      const a = i * 2.3999 + 0.4, r = 2.2 + (i % 3) * 0.55, x = lay.tree.x + Math.sin(a) * r, z = lay.tree.z + Math.cos(a) * r;
      put(g, pk[i % pk.length], x, z, { fit: 'y', size: 0.55 + ((i * 5) % 4) * 0.12 }, a * 1.7);
    }
    // gingerbread folk by the tree, looking out at the fire
    for (const [k, key] of [[-1, 'gingerbread-man'], [1, 'gingerbread-woman']]) {
      const a = face(lay.tree.x, lay.tree.z, h.x, h.z) + k * 0.5, x = lay.tree.x + Math.sin(a) * 4.0, z = lay.tree.z + Math.cos(a) * 4.0;
      put(g, key, x, z, { fit: 'y', size: 1.5 }, face(x, z, h.x, h.z));
      S.push({ x, z, r: 0.35, top: Infinity });
    }
    // the sleigh, piled with presents, and its team: two pairs, Rudolph leading
    const sl = lay.sleigh, dir = sl.a + Math.PI / 2; // along the ring
    const fx = Math.sin(dir), fz = Math.cos(dir), sx = Math.cos(dir), sz = -Math.sin(dir);
    const sled = put(g, 'sled-long', sl.x, sl.z, { fit: 'z', size: 3.2 }, dir);
    if (sled) for (let i = 0; i < 6; i++) {
      const u = -0.9 + (i % 3) * 0.75, v = (Math.floor(i / 3) - 0.5) * 0.55;
      put(g, pk[i % pk.length], sl.x + fx * u + sx * v, sl.z + fz * u + sz * v, { fit: 'y', size: 0.5 + (i % 2) * 0.2 }, dir + i, ground(sl.x, sl.z) + 0.95 + (i % 2) * 0.05);
    }
    for (const u of [-1.1, 0, 1.1]) S.push({ x: sl.x + fx * u, z: sl.z + fz * u, r: 0.75, top: Infinity });
    const team = [[2.7, -0.6], [2.7, 0.6], [4.6, -0.6], [4.6, 0.6], [6.5, 0]];
    P.nose = [];
    for (const [u, v] of team) {
      const x = sl.x + fx * u + sx * v, z = sl.z + fz * u + sz * v;
      const deer = put(g, 'reindeer', x, z, { fit: 'y', size: u > 6 ? 1.95 : 1.8 }, dir);
      S.push({ x, z, r: 0.5, top: Infinity }, { x: x - fx * 0.5, z: z - fz * 0.5, r: 0.45, top: Infinity });
      if (deer && u > 6) { // Rudolph's nose shines
        const nose = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff3a2a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        nose.position.set(x + fx * 0.86, ground(x, z) + 1.28, z + fz * 0.86); nose.scale.setScalar(0.9);
        g.add(nose); P.nose.push(nose);
      }
      // the reins back to the sleigh
      const rein = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x - fx * 0.3, ground(x, z) + 1.0, z - fz * 0.3), new THREE.Vector3(sl.x + fx * 1.55 + sx * v * 0.4, ground(sl.x, sl.z) + 0.75, sl.z + fz * 1.55 + sz * v * 0.4)]);
      g.add(new THREE.Line(rein, new THREE.LineBasicMaterial({ color: 0x8a2420 })));
    }
    // lamp posts round the plaza with strings of lights between them (clear of the tree and the sleigh)
    const posts = [];
    for (let i = 0; i < 10; i++) {
      const a = h.face + 0.32 + (i / 10) * Math.PI * 2, p = ring(a, 10.5);
      if (Math.hypot(p.x - lay.tree.x, p.z - lay.tree.z) < 8.5 || Math.hypot(p.x - sl.x, p.z - sl.z) < 8 || !dry(p.x, p.z)) { posts.push(null); continue; }
      put(g, 'lantern', p.x, p.z, { fit: 'y', size: 3.1 }, face(p.x, p.z, h.x, h.z));
      S.push({ x: p.x, z: p.z, r: 0.22, top: Infinity });
      posts.push({ ...p, y: ground(p.x, p.z) + 2.75 });
    }
    const spans = [];
    for (let i = 0; i < posts.length; i++) {
      const a = posts[i], b = posts[(i + 1) % posts.length];
      if (a && b) spans.push([a, b]);
    }
    if (spans.length) {
      const PER = 22, n = spans.length * PER, pos = new Float32Array(n * 3), cols = new Float32Array(n * 3), base = [];
      spans.forEach(([a, b], s) => {
        for (let k = 0; k < PER; k++) {
          const t = (k + 0.5) / PER, i = s * PER + k;
          pos[i * 3] = a.x + (b.x - a.x) * t; pos[i * 3 + 2] = a.z + (b.z - a.z) * t;
          pos[i * 3 + 1] = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 0.55; // the string sags between the posts
          const c = BULB[i % BULB.length]; base.push(c); cols.set(c, i * 3);
        }
      });
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      lg.setAttribute('color', new THREE.BufferAttribute(cols, 3).setUsage(THREE.DynamicDrawUsage));
      const pts = new THREE.Points(lg, new THREE.PointsMaterial({ size: 0.42, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      pts.userData.base = base; pts.frustumCulled = false;
      g.add(pts); P.strings = pts;
      // and the wire they hang from
      const wire = [];
      spans.forEach(([a, b]) => { for (let k = 0; k < 12; k++) { const t0 = k / 12, t1 = (k + 1) / 12; for (const t of [t0, t1]) wire.push(new THREE.Vector3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 0.55 + 0.05, a.z + (b.z - a.z) * t)); } });
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wire), new THREE.LineBasicMaterial({ color: 0x1e2a22 })));
    }
    // candy canes along the ring, between the posts
    for (let i = 0; i < 10; i++) {
      const a = h.face + 0.32 + ((i + 0.5) / 10) * Math.PI * 2, p = ring(a, 8.2);
      if (Math.hypot(p.x - lay.tree.x, p.z - lay.tree.z) < 7.5 || Math.hypot(p.x - sl.x, p.z - sl.z) < 7 || !dry(p.x, p.z) || Math.abs(Math.atan2(Math.sin(a - h.face), Math.cos(a - h.face))) < 0.4) continue;
      put(g, i % 2 ? 'candy-cane-green' : 'candy-cane-red', p.x, p.z, { fit: 'y', size: 1.4 }, a + Math.PI / 2);
      S.push({ x: p.x, z: p.z, r: 0.18, top: Infinity });
    }
    // two nutcrackers keeping the way in (by the signpost), looking out
    for (const k of [-1, 1]) {
      const p = ring(h.face + k * 0.42, 6.0);
      put(g, 'nutcracker', p.x, p.z, { fit: 'y', size: 2.2 }, h.face);
      S.push({ x: p.x, z: p.z, r: 0.38, top: Infinity });
    }
    // benches round the fire, facing it, on the far side from the way in
    for (const da of [-1.05, 0, 1.05]) {
      const a = h.face + Math.PI + da, p = ring(a, 4.6);
      put(g, 'bench', p.x, p.z, { fit: 'x', size: 2.1 }, face(p.x, p.z, h.x, h.z));
      const tx = Math.cos(face(p.x, p.z, h.x, h.z)), tz = -Math.sin(face(p.x, p.z, h.x, h.z));
      for (const k of [-0.6, 0.6]) S.push({ x: p.x + tx * k, z: p.z + tz * k, r: 0.38, top: 0.5 });
    }
    for (const s of S) if (s.top !== Infinity) s.top += ground(s.x, s.z); // (heights above the ground → in the world)
    P.built = true;
  }

  function ensure(h) {
    let P = parties.get(h.id);
    if (!P) {
      const g = new THREE.Group();
      group.add(g);
      const lay = layout(h);
      P = { hub: h, lay, g, solids: [], tree: null, built: false, nose: [], strings: null, trunk: { x: lay.tree.x, z: lay.tree.z, r: 1.0, top: Infinity } };
      parties.set(h.id, P);
    }
    if (!P.tree && parts('fir_leaves')) P.tree = buildTree(P.lay.tree);
    if (!P.built && models && models.has(FILES[0]) && models.has('lantern') && models.has('bench') && models.has('nutcracker')) buildParty(P);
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
        for (const s of P.solids) out.push(s);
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
            twinkle(tr.lights, t, tr.state === 'up' ? 1 : 0.5);
            const s = 1 + Math.sin(t * 2.1) * 0.08; tr.halo.scale.setScalar(5.5 * s); tr.star.rotation.y = Math.sin(t * 0.6) * 0.35;
          }
        }
        if (d < 120) {
          twinkle(P.strings, t * 0.8);
          for (const n of P.nose) n.material.opacity = 0.65 + 0.35 * Math.sin(t * 3.2);
        }
      }
      if (!started && models && hubs().some((h) => Math.hypot(h.x - px, h.z - pz) < NEAR + 100)) { started = true; models.start(); }
    },
    down,
    get debug() { return [...parties.values()].map((P) => ({ id: P.hub.id, tree: P.tree && { state: P.tree.state, x: +P.tree.x.toFixed(1), z: +P.tree.z.toFixed(1), H: +P.tree.H.toFixed(1) }, built: P.built, solids: P.solids.length })); },
  };
}
