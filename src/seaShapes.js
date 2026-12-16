// The sea floor's made shapes (seaFlora.js lays them out): rocks, branching corals, table corals, sea fans, soft
// corals, seagrass, kelp, anemones, starfish, sea urchins, cone shells and sea pens. Each is built once, about a unit
// in size (its base at y = 0), with a colour per vertex that darkens toward its foot and lightens toward its tips; the
// instance colour (a reef's palette) tints the whole. Seeded: the same shapes for everyone.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** a seeded generator */
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** smooth 3D value noise (-1..1) */
function n3(x, y, z) {
  const h = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
}

/** merge plain geometries (position, normal, color; indexed or not) into one */
export function merge(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.getAttribute('position').count; ni += g.index ? g.index.count : g.getAttribute('position').count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const g of list) {
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), c = g.getAttribute('color');
    pos.set(p.array, vo * 3); nor.set(n.array, vo * 3);
    if (c) col.set(c.array, vo * 3); else col.fill(1, vo * 3, (vo + p.count) * 3);
    if (g.index) { for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.array[i] + vo; io += g.index.count; }
    else { for (let i = 0; i < p.count; i++) idx[io + i] = vo + i; io += p.count; }
    vo += p.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}
/** colour each vertex by its height: dark at the foot (lo) to light at the top (hi) */
function shadeByHeight(g, lo = 0.55, hi = 1.15, top = null) {
  const p = g.getAttribute('position');
  let ymax = top; if (ymax === null) { ymax = 0; for (let i = 0; i < p.count; i++) ymax = Math.max(ymax, p.getY(i)); }
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = lo + (hi - lo) * Math.min(1, Math.max(0, p.getY(i) / (ymax || 1))); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const ensureColor = (g, k = 1) => { if (!g.getAttribute('color')) { const c = new Float32Array(g.getAttribute('position').count * 3).fill(k); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); } return g; };
const flatIndex = (g) => (g.index ? g : g); // (all three's built-in shapes come indexed)

/** a tube from a to b, radius ra at a and rb at b */
function tube(a, b, ra, rb, sides = 4) {
  const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
  const g = new THREE.CylinderGeometry(rb, ra, len, sides, 1, true);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate(a.x, a.y, a.z);
  return g;
}

/** a rock: a lumpy, flattened stone, its foot a little sunk (variant: its own lumps) */
export function rockGeometry(variant = 0) {
  const g0 = new THREE.IcosahedronGeometry(0.5, 3);
  g0.deleteAttribute('normal'); g0.deleteAttribute('uv');
  const g = mergeVertices(g0); // (one vertex where the faces meet: smooth, and a sixth the size)
  const p = g.getAttribute('position'), v = new THREE.Vector3();
  const o = variant * 17.3;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = v.clone().normalize();
    const k = 1 + n3(d.x * 1.6 + o, d.y * 1.6, d.z * 1.6) * 0.32 + n3(d.x * 4 + o, d.y * 4, d.z * 4) * 0.1 + n3(d.x * 9, d.y * 9 + o, d.z * 9) * 0.035;
    v.multiplyScalar(k);
    v.y = v.y > 0 ? v.y * 0.85 : v.y * 0.35; // flat underneath, sitting on the floor
    p.setXYZ(i, v.x, v.y + 0.08, v.z);
  }
  g.computeVertexNormals();
  // a little colour in it: paler on top (algae and sun), darker in the cracks
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), cr = n3(p.getX(i) * 6 + o, y * 6, p.getZ(i) * 6);
    const k = 0.5 + Math.max(0, y) * 0.28 + cr * 0.12;
    c[i * 3] = k * 0.95; c[i * 3 + 1] = k; c[i * 3 + 2] = k * 0.9;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/** a big, craggy boulder (more detail than a rock: it is seen close and large) */
export function boulderGeometry(variant = 0) {
  const g0 = new THREE.IcosahedronGeometry(0.5, 4);
  g0.deleteAttribute('normal'); g0.deleteAttribute('uv');
  const g = mergeVertices(g0);
  const p = g.getAttribute('position'), v = new THREE.Vector3(), o = variant * 23.1 + 5;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = v.clone().normalize();
    // broad lumps, sharp-edged facets (a ridged layer) and small cracks
    const ridge = 1 - Math.abs(n3(d.x * 2.6 + o, d.y * 2.6, d.z * 2.6));
    const k = 1 + n3(d.x * 1.3 + o, d.y * 1.3, d.z * 1.3) * 0.38 + ridge * ridge * 0.16 + n3(d.x * 6 + o, d.y * 6, d.z * 6) * 0.06 + n3(d.x * 14, d.y * 14 + o, d.z * 14) * 0.02;
    v.multiplyScalar(k);
    v.y = v.y > 0 ? v.y * 0.9 : v.y * 0.3;
    p.setXYZ(i, v.x, v.y + 0.1, v.z);
  }
  g.computeVertexNormals();
  return shadeRock(g, o);
}

/** a spire of rock, the core of an undersea rock mountain: a unit tall, a unit across at the foot, narrowing upward,
 *  ledged (strata), lumpy all round */
export function spireGeometry(variant = 0) {
  const g0 = new THREE.CylinderGeometry(0.5, 0.5, 1, 22, 26, false);
  g0.deleteAttribute('uv');
  const g = mergeVertices(g0);
  const p = g.getAttribute('position'), o = variant * 31.7 + 11;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i) + 0.5, z = p.getZ(i);
    const a = Math.atan2(z, x), r0 = Math.hypot(x, z);
    const taper = 1 - 0.62 * Math.pow(y, 1.3);
    const ledge = 1 + 0.07 * Math.sin(y * 34 + n3(Math.cos(a) * 2 + o, y * 3, Math.sin(a) * 2) * 3); // strata
    const lump = 1 + n3(Math.cos(a) * 1.6 + o, y * 2.2, Math.sin(a) * 1.6) * 0.32 + n3(Math.cos(a) * 5, y * 7 + o, Math.sin(a) * 5) * 0.08;
    const r = r0 * taper * ledge * lump;
    if (y > 0.999) y = 1 + n3(x * 4 + o, 0, z * 4) * 0.05; // a broken, uneven top
    p.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r);
  }
  g.computeVertexNormals();
  return shadeRock(g, o);
}
/** a rock's own colour: darker in its cracks and low down, paler on top */
function shadeRock(g, o) {
  const p = g.getAttribute('position'), c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), cr = n3(p.getX(i) * 7 + o, y * 7, p.getZ(i) * 7);
    const k = 0.6 + Math.min(1, Math.max(0, y)) * 0.25 + cr * 0.14;
    c[i * 3] = k; c[i * 3 + 1] = k; c[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeBoundingSphere();
  return g;
}

/** a branching coral (staghorn, finger or bush), about a unit tall */
export function branchCoral(seed, { levels = 3, spread = 0.55, bushy = false, thick = 0.05 } = {}) {
  const R = rng(seed), parts = [];
  const up = new THREE.Vector3(0, 1, 0);
  function branch(a, dir, len, r, lvl) {
    const b = a.clone().addScaledVector(dir, len);
    parts.push(tube(a, b, r, r * 0.78));
    if (lvl >= levels) return;
    const n = bushy ? 3 : 2 + (R() < 0.45 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const axis = new THREE.Vector3(R() - 0.5, 0, R() - 0.5).normalize();
      const nd = dir.clone().applyAxisAngle(axis, spread * (0.5 + R())).lerp(up, 0.25).normalize();
      branch(b, nd, len * (0.68 + R() * 0.12), r * 0.74, lvl + 1);
    }
  }
  const trunks = bushy ? 5 : 3;
  for (let k = 0; k < trunks; k++) {
    const a = (k / trunks) * Math.PI * 2 + R();
    const d = new THREE.Vector3(Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45).normalize();
    branch(new THREE.Vector3(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05), d, bushy ? 0.26 : 0.32, thick, 1);
  }
  const g = merge(parts.map((q) => ensureColor(q)));
  return normalizeHeight(shadeByHeight(g, 0.45, 1.05));
}

/** a table coral: a wide, ragged plate on a short stalk, a smaller one under it */
export function tableCoral(seed) {
  const R = rng(seed), parts = [];
  const plate = (y, r0, segs = 28) => {
    const pos = [0, y + 0.03, 0], idx = [];
    for (let i = 0; i <= segs; i++) {
      const a = i / segs * Math.PI * 2, r = r0 * (1 + n3(Math.cos(a) * 2 + seed, Math.sin(a) * 2, 0) * 0.18 + (R() - 0.5) * 0.04);
      pos.push(Math.cos(a) * r, y + 0.02 + (r / r0) * 0.03, Math.sin(a) * r);
      if (i > 0) idx.push(0, i + 1, i);
    }
    const top = new THREE.BufferGeometry();
    top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); top.setIndex(idx); top.computeVertexNormals();
    const under = top.clone(); under.translate(0, -0.035, 0); under.setIndex(idx.slice().reverse()); under.computeVertexNormals();
    return [top, under];
  };
  parts.push(...plate(0.42, 0.62), ...plate(0.24, 0.38));
  parts.push(tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.43, 0), 0.09, 0.06, 7));
  const g = merge(parts.map((q) => ensureColor(q)));
  return shadeByHeight(g, 0.5, 0.95);
}

/** a sea fan (gorgonian): a flat lattice of fine branches, one unit tall, in the xy plane (seen from both sides) */
export function seaFan(seed) {
  const R = rng(seed), pos = [], idx = [];
  const seg = (a, b, w) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * w, ny = dx / l * w;
    const k = pos.length / 3, z = (p) => Math.sin(p[0] * 2.4) * 0.06;
    pos.push(a[0] + nx, a[1] + ny, z(a), a[0] - nx, a[1] - ny, z(a), b[0] + nx * 0.8, b[1] + ny * 0.8, z(b), b[0] - nx * 0.8, b[1] - ny * 0.8, z(b));
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  };
  function grow(a, ang, len, w, lvl) {
    const b = [a[0] + Math.sin(ang) * len, a[1] + Math.cos(ang) * len];
    seg(a, b, w);
    if (lvl > 5) return;
    const n = lvl < 2 ? 2 : R() < 0.75 ? 2 : 1;
    for (let k = 0; k < n; k++) grow(b, ang + (n === 1 ? (R() - 0.5) * 0.3 : (k ? 1 : -1) * (0.25 + R() * 0.35)), len * (0.78 + R() * 0.12), w * 0.8, lvl + 1);
  }
  grow([0, 0], 0, 0.22, 0.03, 0);
  grow([0, 0.12], -0.7, 0.2, 0.025, 1); grow([0, 0.12], 0.7, 0.2, 0.025, 1);
  // a fine net between the branches: a few cross-ties
  const n0 = pos.length / 12;
  for (let k = 0; k < n0 * 0.6; k++) {
    const i = Math.floor(R() * n0) * 12, j = Math.floor(R() * n0) * 12;
    const a = [pos[i + 6], pos[i + 7]], b = [pos[j + 6], pos[j + 7]];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.12) seg(a, b, 0.008);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return normalizeHeight(shadeByHeight(g, 0.6, 1.0));
}

/** a soft coral (leather and tree corals): fat lobes on short stalks, crowded together, a unit tall */
export function softCoral(seed) {
  const R = rng(seed), parts = [];
  const n = 7 + Math.floor(R() * 5);
  for (let k = 0; k < n; k++) {
    const a = R() * Math.PI * 2, lean = 0.2 + R() * 0.5, h = 0.35 + R() * 0.55;
    const top = new THREE.Vector3(Math.sin(a) * lean * h, h, Math.cos(a) * lean * h);
    parts.push(tube(new THREE.Vector3(0, 0, 0), top, 0.08, 0.06, 6));
    const lobe = new THREE.SphereGeometry(0.13 + R() * 0.07, 7, 5);
    lobe.scale(1, 1.25 + R() * 0.4, 1); lobe.translate(top.x, top.y + 0.06, top.z);
    // little polyp bumps
    const p = lobe.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const f = 1 + Math.max(0, n3(p.getX(i) * 30 + seed, p.getY(i) * 30, p.getZ(i) * 30)) * 0.18; p.setXYZ(i, top.x + (p.getX(i) - top.x) * f, top.y + 0.06 + (p.getY(i) - top.y - 0.06) * f, top.z + (p.getZ(i) - top.z) * f); }
    lobe.computeVertexNormals();
    parts.push(lobe);
  }
  return normalizeHeight(shadeByHeight(merge(parts.map((q) => ensureColor(q))), 0.55, 1.0));
}

/** a clump of seagrass: a dozen long blades leaning out, a unit tall */
export function seagrass(seed) {
  const R = rng(seed), pos = [], col = [], idx = [];
  for (let b = 0; b < 12; b++) {
    const a = R() * Math.PI * 2, r = R() * 0.22, h = 0.55 + R() * 0.45, lean = 0.1 + R() * 0.25, w = 0.025 + R() * 0.012, tw = R() * Math.PI;
    const bx = Math.cos(a) * r, bz = Math.sin(a) * r, ox = Math.cos(tw) * w, oz = Math.sin(tw) * w;
    const k0 = pos.length / 3;
    for (let s = 0; s <= 4; s++) {
      const t = s / 4, y = h * t, out = lean * t * t;
      const x = bx + Math.cos(a) * out, z = bz + Math.sin(a) * out, ww = 1 - t * 0.6;
      pos.push(x - ox * ww, y, z - oz * ww, x + ox * ww, y, z + oz * ww);
      const c = 0.55 + t * 0.6; col.push(c, c, c, c, c, c);
      if (s) { const k = k0 + (s - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** kelp: a tall stalk with long blades off alternate sides, a unit tall (scaled to the water's depth) */
export function kelpGeometry() {
  const pos = [], col = [], idx = [];
  const base = new THREE.Color(0x3d3a18), tip = new THREE.Color(0x9a9a34), c = new THREE.Color();
  const quad = (a, b, cc, d) => idx.push(a, b, cc, b, d, cc);
  // the stipe: two thin ribbons crossed (it reads from any side), wavering a little as it rises
  for (const [ax, az] of [[1, 0], [0, 1]]) {
    const k0 = pos.length / 3;
    for (let s = 0; s <= 18; s++) {
      const y = s / 18, w = 0.03 * (1 - y * 0.4), wx = Math.sin(y * 9) * 0.012;
      c.copy(base).lerp(tip, y);
      pos.push(wx - w * ax, y, -w * az, wx + w * ax, y, w * az); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (s > 0) { const k = k0 + (s - 1) * 2; quad(k, k + 1, k + 2, k + 3); }
    }
  }
  // the blades: long, narrow, tapering leaves on short stalks, all the way up, turning round the stipe, each drooping
  // out and down and ruffled along its length (three bends)
  for (let b = 0; b < 22; b++) {
    const y0 = 0.08 + b * 0.04, turn = b * 2.39996, dx = Math.cos(turn), dz = Math.sin(turn);
    const len = 0.11 + (b % 3) * 0.02 + Math.sin(b * 1.7) * 0.015, wid = 0.03 + (b % 2) * 0.008, lift = 0.5 + (b % 4) * 0.12;
    const k0 = pos.length / 3, SEG = 4;
    const px = -dz, pz = dx; // across the blade
    for (let sg = 0; sg <= SEG; sg++) {
      const t = sg / SEG, out = t * len, up = Math.sin(t * Math.PI * 0.5) * len * lift - t * t * len * 0.35; // out, up a little, then drooping
      const w = wid * Math.sin(Math.min(1, t * 1.6 + 0.15) * Math.PI) * (1 - t * 0.35) + 0.002;
      const ruffle = Math.sin(t * 7 + b) * 0.006;
      const cx = dx * out, cy = y0 + up, cz = dz * out;
      c.copy(base).lerp(tip, Math.min(1, y0 + 0.25 + t * 0.3)).multiplyScalar(1.05 + t * 0.15);
      pos.push(cx - px * w, cy + ruffle, cz - pz * w, cx + px * w, cy - ruffle, cz + pz * w);
      col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (sg > 0) { const k = k0 + (sg - 1) * 2; quad(k, k + 1, k + 2, k + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** an anemone, a unit across: a short column and two rings of tentacles curling up and out */
export function anemoneGeometry() {
  const parts = [];
  const colm = new THREE.CylinderGeometry(0.3, 0.36, 0.35, 12, 1); colm.translate(0, 0.175, 0); parts.push(colm);
  for (let ring = 0; ring < 2; ring++) {
    const n = ring ? 14 : 22, r = ring ? 0.14 : 0.27;
    for (let k = 0; k < n; k++) {
      const len = 0.42 - ring * 0.08, t = new THREE.ConeGeometry(0.035, len, 4, 2, true);
      t.translate(0, len / 2, 0);
      const a = (k + ring * 0.5) / n * Math.PI * 2;
      t.applyMatrix4(new THREE.Matrix4().makeTranslation(Math.cos(a) * r, 0.33, Math.sin(a) * r)
        .multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), 0.35 + ring * 0.25)));
      parts.push(t);
    }
  }
  const g = merge(parts.map((q) => ensureColor(q)));
  const p = g.getAttribute('position'), c = g.getAttribute('color');
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y < 0.34 ? 0.55 : 0.75 + Math.min(1, (y - 0.33) / 0.42) * 0.55; c.setXYZ(i, k, k, k); }
  return g;
}

/** a carpet anemone, a unit across: a low disc under a thick mop of long tentacles, curling up and out and over
 *  (as in an anemone bed on a reef: cream and gold, crowded together). Each tentacle a thin three-sided tube in
 *  three bends, tapering to its tip; the tips paler. */
export function anemoneMop() {
  const pos = [], col = [], idx = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const disc = new THREE.CylinderGeometry(0.42, 0.46, 0.12, 10, 1); disc.translate(0, 0.06, 0);
  const dp = disc.getAttribute('position'), di = disc.getIndex();
  for (let i = 0; i < dp.count; i++) { pos.push(dp.getX(i), dp.getY(i), dp.getZ(i)); col.push(0.5, 0.5, 0.5); }
  for (let i = 0; i < di.count; i++) idx.push(di.getX(i));
  const N = 40, SEG = 3, SIDES = 3;
  for (let k = 0; k < N; k++) {
    const ring = Math.sqrt((k + 0.5) / N), a = k * 2.39996 + rnd() * 0.3; // spread over the disc (golden angle)
    const r0 = ring * 0.38, len = 0.42 + rnd() * 0.22 - ring * 0.06, lean = 0.15 + ring * 0.75 + rnd() * 0.2, curl = 0.5 + rnd() * 1.1;
    const ox = Math.cos(a), oz = Math.sin(a), wob = (rnd() - 0.5) * 0.8;
    const base = pos.length / 3;
    // walked out along the tentacle: each bend turns it further out and over (and a little sideways)
    let px = ox * r0, py = 0.1, pz = oz * r0, th = lean;
    for (let sg = 0; sg <= SEG; sg++) {
      const t = sg / SEG;
      if (sg > 0) {
        const st = len / SEG, side = wob * t;
        px += (Math.sin(th) * ox - side * oz * 0.3) * st; pz += (Math.sin(th) * oz + side * ox * 0.3) * st; py += Math.cos(th) * st;
        th += curl / SEG;
      }
      const w = 0.055 * (1 - t * 0.55), shade = 0.6 + t * 0.6;
      for (let sd = 0; sd < SIDES; sd++) {
        const b = sd / SIDES * Math.PI * 2 + a;
        pos.push(px + Math.cos(b) * w, py + Math.sin(b) * w * 0.6, pz + Math.sin(b) * w); col.push(shade, shade, shade);
      }
    }
    for (let sg = 0; sg < SEG; sg++) for (let sd = 0; sd < SIDES; sd++) {
      const i0 = base + sg * SIDES + sd, i1 = base + sg * SIDES + (sd + 1) % SIDES, j0 = i0 + SIDES, j1 = i1 + SIDES;
      idx.push(i0, j0, i1, i1, j0, j1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** a starfish, a unit across, lying flat: five arms, a raised middle */
export function starfish() {
  const pos = [0, 0.12, 0], idx = [];
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2, r = i % 2 ? 0.17 : 0.5;
    pos.push(Math.cos(a) * r, i % 2 ? 0.05 : 0.02, Math.sin(a) * r);
    if (i) idx.push(0, i + 1, i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return shadeByHeight(g, 0.8, 1.1, 0.12);
}

/** a sea urchin, a unit across: a ball bristling with spines */
export function urchin() {
  const g = new THREE.IcosahedronGeometry(0.3, 1).toNonIndexed();
  const p = g.getAttribute('position'), v = new THREE.Vector3();
  // every vertex of the ball pushed out to a spine's tip, alternately: a spiky star of it
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const key = v.toArray().map((x) => x.toFixed(3)).join(',');
    if (!seen.has(key)) seen.set(key, seen.size % 3 === 0 ? 1.9 : 0.85);
    v.multiplyScalar(seen.get(key)); v.y = v.y * 0.8 + 0.2;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return ensureColor(g);
}

/** a cone shell lying on the sand, a unit long */
export function coneShell() {
  const g = new THREE.ConeGeometry(0.22, 1, 9, 4);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 + Math.sin(y * 18) * 0.06)); }
  g.rotateZ(Math.PI / 2); g.translate(0, 0.18, 0);
  g.computeVertexNormals();
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = 0.7 + 0.35 * Math.sin(p.getX(i) * 22); c[i * 3] = k; c[i * 3 + 1] = k * 0.92; c[i * 3 + 2] = k * 0.8; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/** a sea pen (the deep's): a slender stalk with a feathery plume, a unit tall */
export function seaPen() {
  const parts = [tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), 0.025, 0.012, 5)];
  for (let k = 0; k < 16; k++) {
    const y = 0.35 + k * 0.04, side = k % 2 ? 1 : -1, len = 0.16 * (1 - Math.abs(k - 8) / 12);
    parts.push(tube(new THREE.Vector3(0, y, 0), new THREE.Vector3(side * len, y + 0.05, 0), 0.012, 0.006, 4));
  }
  return shadeByHeight(merge(parts.map((q) => ensureColor(q))), 0.6, 1.3);
}

function normalizeHeight(g) {
  g.computeBoundingBox();
  const b = g.boundingBox, s = 1 / Math.max(1e-6, b.max.y);
  g.scale(s, s, s);
  g.computeBoundingSphere();
  return g;
}
export { flatIndex };
