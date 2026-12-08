// The trail buggy as the driver sees it. From the seat the low-poly model that reads well from behind would fill the
// view with flat blocks, so in the driver's seat (driverView.js) it is swapped for this one: built for a close look,
// in the buggy's own frame and to its measurements (wheels, bars and seat where the model and the rider have them),
// lit like the world but with real materials — clear-coated paint, powder-coated racks, brushed alloy, rubber, vinyl —
// and a little reflection of the sky. The bars turn with the steering, the wheels roll, the dash reads your speed,
// and the hands are gloved fists round the grips (the rider's own hands, open and stiff, are put away meanwhile).
//
// Frame: +z forward, +y up, +x to the rider's left; y = 0 at the bottom of the tyres.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const WHEEL_R = 0.36, WHEEL_W = 0.22, TRACK = 0.46, FRONT_Z = 0.64, REAR_Z = -0.53;
const BAR = { y: 1.2, z: 0.4 };                       // the grips' centre line (the rider's wrists are just behind it)
const GRIP_IN = 0.15, GRIP_OUT = 0.285, GRIP_R = 0.0165;
const FIST_X = 0.205;                                  // the middle of each fist along its grip
const PIVOT = new THREE.Vector3(0, 0.72, 0.52);        // where the steering column comes out of the hood
const RAKE = 0.36;                                     // the column leans back this far (rad), toward the rider

/* ------------------------------ textures ------------------------------ */
function canvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
/** a fine random grain as a normal map: vinyl, rubber, textured plastic */
function grainNormal(size = 256, strength = 40, scale = 1) {
  const cv = canvas(size, size); if (!cv) return null;
  const c = cv.getContext('2d'), img = c.createImageData(size, size), h = new Float32Array(size * size);
  for (let i = 0; i < h.length; i++) h[i] = Math.random();
  for (let pass = 0; pass < scale; pass++) { // soften a little
    const t = h.slice();
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, l = y * size + ((x + size - 1) % size), r = y * size + ((x + 1) % size), u = ((y + size - 1) % size) * size + x, d = ((y + 1) % size) * size + x;
      h[i] = (t[i] * 2 + t[l] + t[r] + t[u] + t[d]) / 6;
    }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const dx = h[y * size + ((x + 1) % size)] - h[y * size + ((x + size - 1) % size)];
    const dy = h[((y + 1) % size) * size + x] - h[((y + size - 1) % size) * size + x];
    img.data[i * 4] = 128 - dx * strength * 4; img.data[i * 4 + 1] = 128 - dy * strength * 4; img.data[i * 4 + 2] = 255; img.data[i * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  return t;
}
/** stitched seat panels: a darker seam every so often across the cover */
function seatMap() {
  const cv = canvas(256, 512); if (!cv) return null;
  const c = cv.getContext('2d');
  c.fillStyle = '#1b1b1c'; c.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 512; y += 4) { c.fillStyle = `rgba(255,255,255,${0.012 + Math.random() * 0.012})`; c.fillRect(0, y, 256, 2); }
  c.strokeStyle = '#0c0c0c'; c.lineWidth = 6;
  for (const y of [120, 250, 380]) { c.beginPath(); c.moveTo(0, y); c.lineTo(256, y); c.stroke(); }
  c.setLineDash([6, 6]); c.strokeStyle = '#5a1f12'; c.lineWidth = 2;
  for (const y of [112, 128, 242, 258, 372, 388]) { c.beginPath(); c.moveTo(0, y); c.lineTo(256, y); c.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** the maker's mark on the hood and fenders */
function decal(text, w = 512, h = 128) {
  const cv = canvas(w, h); if (!cv) return null;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, w, h);
  c.font = `italic 900 ${h * 0.62}px Arial Black, Impact, sans-serif`; c.textBaseline = 'middle';
  c.fillStyle = 'rgba(245,240,230,.92)'; c.fillText(text, h * 0.1, h * 0.52);
  c.fillStyle = 'rgba(242,181,60,.95)'; c.fillRect(h * 0.1, h * 0.86, w * 0.5, h * 0.06);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/* ------------------------------ materials ------------------------------ */
function materials() {
  const grain = grainNormal(256, 30, 2), fine = grainNormal(128, 60, 0);
  const M = {
    paint: new THREE.MeshStandardMaterial({ color: 0x74300f, metalness: 0.12, roughness: 0.44 }),
    plastic: new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.62, metalness: 0, normalMap: grain, normalScale: new THREE.Vector2(0.35, 0.35) }),
    powder: new THREE.MeshStandardMaterial({ color: 0x151617, roughness: 0.38, metalness: 0.55 }),
    alloy: new THREE.MeshStandardMaterial({ color: 0xc4c8cc, roughness: 0.28, metalness: 1 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.06, metalness: 1 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.92, metalness: 0, normalMap: fine, normalScale: new THREE.Vector2(0.6, 0.6) }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.95, metalness: 0, normalMap: grain, normalScale: new THREE.Vector2(0.8, 0.8), side: THREE.DoubleSide }),
    seat: new THREE.MeshStandardMaterial({ color: 0xffffff, map: seatMap(), roughness: 0.5, metalness: 0, normalMap: fine, normalScale: new THREE.Vector2(0.25, 0.25) }),
    leather: new THREE.MeshStandardMaterial({ color: 0x6a4a33, roughness: 0.62, metalness: 0, normalMap: fine, normalScale: new THREE.Vector2(0.4, 0.4) }),
    leatherDark: new THREE.MeshStandardMaterial({ color: 0x2a1f19, roughness: 0.7, metalness: 0, normalMap: fine, normalScale: new THREE.Vector2(0.4, 0.4) }),
    guard: new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.3, metalness: 0.1 }),
    strap: new THREE.MeshStandardMaterial({ color: 0x8c3512, roughness: 0.55, metalness: 0 }),
    red: new THREE.MeshStandardMaterial({ color: 0xc0261b, roughness: 0.45 }),
    lens: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.55, emissive: 0xfff1d2, emissiveIntensity: 0 }),
    reflector: new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.15, metalness: 1, emissive: 0xffe9c0, emissiveIntensity: 0 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x0a0e10, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.35 }),
  };
  const dec = decal('ECHO 450');
  M.decal = new THREE.MeshStandardMaterial({ map: dec, transparent: true, roughness: 0.35, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4 });
  return M;
}

/* ------------------------------ geometry helpers ------------------------------ */
/** a shape seen from above (x, z), made a rounded slab `thick` deep, then bent: y = lift(x, z) */
function shell(outline, thick, lift, { bevel = 0.03, curve = 24 } = {}) {
  const sh = new THREE.Shape();
  outline.forEach(([x, z], i) => (i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: curve, steps: 1 });
  g.rotateX(-Math.PI / 2); // the shape's plane → the ground plane (its y → −z, so it was drawn at −z), the depth → up
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + lift(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  return g;
}
/** a rounded outline: the corners of a polygon rounded off by r (n points each) */
function rounded(pts, r, n = 5) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
    const da = Math.hypot(a[0] - p[0], a[1] - p[1]), db = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ra = Math.min(r, da / 2), rb = Math.min(r, db / 2);
    const s = [p[0] + (a[0] - p[0]) / da * ra, p[1] + (a[1] - p[1]) / da * ra], e = [p[0] + (b[0] - p[0]) / db * rb, p[1] + (b[1] - p[1]) / db * rb];
    for (let k = 0; k <= n; k++) { // a quadratic curve through the corner
      const t = k / n, u = 1 - t;
      out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]);
    }
  }
  return out;
}
const tube = (pts, r, seg = 40, rad = 10, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'catmullrom', 0.3), seg, r, rad, closed);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** pieces of one material gathered, then merged into one mesh (fewer things to draw) */
function batch() {
  const by = new Map();
  return {
    add(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) {
      const m = new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), V(...scl));
      let g = geo.index ? geo.toNonIndexed() : geo.clone();
      g.applyMatrix4(m);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!by.has(mat)) by.set(mat, []);
      by.get(mat).push(g);
    },
    build(parent, cast = false) {
      for (const [mat, list] of by) {
        const mesh = new THREE.Mesh(mergeGeometries(list, false), mat);
        mesh.castShadow = cast; mesh.receiveShadow = true;
        parent.add(mesh);
      }
      by.clear();
    },
  };
}

/* ------------------------------ the parts ------------------------------ */
/** a knobby ATV tyre on a five-spoke alloy rim, rolling round local x */
function wheel(M, side) {
  const g = new THREE.Group(), b = batch();
  // the tyre: a fat rounded section turned round the axle, then rows of square knobs round its tread
  const prof = [], w = WHEEL_W / 2, R = WHEEL_R, r0 = 0.2;
  for (let k = 0; k <= 16; k++) { const a = -Math.PI / 2 + (k / 16) * Math.PI; prof.push(new THREE.Vector2(R - 0.07 + Math.cos(a) * 0.07, Math.sin(a) * w)); }
  prof.unshift(new THREE.Vector2(r0, -w * 0.85)); prof.push(new THREE.Vector2(r0, w * 0.85));
  const tyre = new THREE.LatheGeometry(prof, 36); tyre.rotateZ(Math.PI / 2); // the lathe's axis (y) → x
  b.add(tyre, M.tyre);
  const knob = new RoundedBoxGeometry(0.06, 0.03, 0.055, 2, 0.008);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    for (const [x, off] of [[-0.055, 0], [0.055, Math.PI / 26]]) {
      const aa = a + off, rr = R + 0.005;
      b.add(knob, M.tyre, [x, Math.sin(aa) * rr, Math.cos(aa) * rr], [Math.PI / 2 - aa, 0, 0]); // its thin side outward
    }
  }
  // the rim: a dish, five spokes, a hub with its nuts, a cap
  const dish = new THREE.CylinderGeometry(r0 - 0.005, r0 - 0.005, WHEEL_W * 0.8, 28, 1, true); dish.rotateZ(Math.PI / 2);
  b.add(dish, M.alloy);
  const face = new THREE.RingGeometry(0.06, r0 - 0.005, 28); face.rotateY(side * Math.PI / 2);
  b.add(face, M.powder, [side * WHEEL_W * 0.32, 0, 0]);
  const spoke = new RoundedBoxGeometry(0.03, r0 - 0.06, 0.045, 2, 0.01);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.add(spoke, M.alloy, [side * WHEEL_W * 0.36, Math.cos(a) * (r0 / 2 + 0.02), Math.sin(a) * (r0 / 2 + 0.02)], [a, 0, 0]); }
  const hub = new THREE.CylinderGeometry(0.06, 0.07, 0.06, 18); hub.rotateZ(Math.PI / 2);
  b.add(hub, M.alloy, [side * WHEEL_W * 0.4, 0, 0]);
  const nut = new THREE.CylinderGeometry(0.011, 0.011, 0.02, 6); nut.rotateZ(Math.PI / 2);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; b.add(nut, M.chrome, [side * WHEEL_W * 0.44, Math.cos(a) * 0.04, Math.sin(a) * 0.04]); }
  b.build(g);
  return g;
}

/** a gloved fist round a grip: the grip runs along local x (outward = +x for side 1), knuckles forward and up */
function fist(M, side) {
  const g = new THREE.Group(), b = batch();
  const at = (th, r, x) => [x, Math.cos(th) * r, Math.sin(th) * r]; // th from straight up (0) toward the front (π/2)
  // the fingers: four, wrapped over the top and the front and on under the grip
  const fingers = [[-0.03, 1.0], [-0.0105, 1.06], [0.0095, 1.03], [0.028, 0.88]]; // along x (− = toward the middle for side 1), length
  for (const [fx, len] of fingers) {
    const x = fx * side, rr = GRIP_R + 0.0105, pts = [];
    const th0 = -0.35, th1 = th0 + 3.55 * len;
    for (let k = 0; k <= 8; k++) { const th = th0 + (th1 - th0) * (k / 8); pts.push(at(th, rr + (k < 2 ? 0.006 * (2 - k) : 0), x)); }
    b.add(tube(pts, 0.0102, 24, 8), M.leather);
    const tip = new THREE.SphereGeometry(0.0102, 10, 8); b.add(tip, M.leather, pts[pts.length - 1]);
    // the knuckle: a little bump where the finger turns over the top
    b.add(new THREE.SphereGeometry(0.0118, 10, 8), M.leather, at(0.62, rr + 0.004, x));
  }
  // the back of the hand, a rounded dome over the top and back of the grip, sloping down to the wrist
  const back = new THREE.SphereGeometry(0.5, 20, 14); back.scale(0.084, 0.044, 0.1);
  b.add(back, M.leather, [0, 0.022, -0.03], [-0.5, 0, 0]);
  // a padded knuckle pad over each finger's first joint, and a hard plate on the back of the hand
  for (const [fx] of fingers) {
    const pad = new RoundedBoxGeometry(0.019, 0.01, 0.017, 2, 0.004);
    b.add(pad, M.guard, at(0.55, GRIP_R + 0.0225, fx * side), [0.55, 0, 0]);
  }
  const plate = new THREE.SphereGeometry(0.5, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); plate.scale(0.058, 0.012, 0.05);
  b.add(plate, M.guard, [0, 0.04, -0.03], [-0.5, 0, 0]);
  // the seam where the cuff begins

  // the thumb, from the inner side of the palm, under the grip
  const tx = -0.04 * side, tp = [[tx, -0.005, -0.03], [tx * 0.95, -0.022, -0.012], [tx * 0.7, -0.03, 0.006], [tx * 0.35, -0.028, 0.016]];
  b.add(tube(tp, 0.0108, 16, 8), M.leather);
  b.add(new THREE.SphereGeometry(0.0108, 10, 8), M.leather, tp[tp.length - 1]);
  // the palm under the back of the hand, filling the space behind the grip
  b.add(new RoundedBoxGeometry(0.074, 0.036, 0.034, 3, 0.014), M.leather, [0, -0.004, -0.036], [0.2, 0, 0]);
  b.build(g);
  // the gauntlet, from the wrist back along the forearm (turned to the elbow every frame)
  const cuff = new THREE.Group(); cuff.position.set(0, 0.02, -0.06);
  const cb = batch();
  // (short and slim: it ends inside the sleeve, never out through it)
  const cg = new THREE.CylinderGeometry(0.027, 0.024, 0.055, 16, 1, true); cg.rotateX(Math.PI / 2); cg.translate(0, 0, 0.0275);
  cb.add(cg, M.leatherDark);
  const cap = new THREE.TorusGeometry(0.027, 0.005, 6, 18); cb.add(cap, M.leather, [0, 0, 0.003]);
  cb.build(cuff);
  g.add(cuff);
  g.userData.cuff = cuff;
  return g;
}

/** the bars, the levers and switches, the dash, the fists: everything that turns with the steering */
function steering(M, lcdMat) {
  const g = new THREE.Group(), b = batch();
  // pivot at the column's foot, leaning back; the bars sit where the rider's hands are
  const top = V(0, BAR.y - 0.055, BAR.z - 0.04);
  const col = top.clone().sub(PIVOT);
  const colG = new THREE.CylinderGeometry(0.022, 0.026, col.length(), 14); colG.translate(0, col.length() / 2, 0);
  b.add(colG, M.powder, [0, 0, 0], [Math.atan2(col.z, col.y), 0, 0]);
  // the bar: a bend up from the clamp, out and back to the grips
  const barPts = [[-GRIP_OUT - 0.01, BAR.y, BAR.z], [-0.16, BAR.y - 0.004, BAR.z + 0.004], [-0.09, BAR.y - 0.03, BAR.z + 0.02], [-0.04, BAR.y - 0.05, BAR.z - 0.02],
    [0, BAR.y - 0.052, BAR.z - 0.03], [0.04, BAR.y - 0.05, BAR.z - 0.02], [0.09, BAR.y - 0.03, BAR.z + 0.02], [0.16, BAR.y - 0.004, BAR.z + 0.004], [GRIP_OUT + 0.01, BAR.y, BAR.z]];
  b.add(tube(barPts.map(([x, y, z]) => [x, y - PIVOT.y, z - PIVOT.z]), 0.0115, 80, 12), M.powder);
  // the crossbar with its pad
  b.add(tube([[-0.11, BAR.y - 0.012 - PIVOT.y, BAR.z + 0.03 - PIVOT.z], [0, BAR.y - 0.008 - PIVOT.y, BAR.z + 0.035 - PIVOT.z], [0.11, BAR.y - 0.012 - PIVOT.y, BAR.z + 0.03 - PIVOT.z]], 0.009, 20, 8), M.powder);
  b.add(new RoundedBoxGeometry(0.16, 0.04, 0.04, 3, 0.016), M.red, [0, BAR.y - 0.006 - PIVOT.y, BAR.z + 0.032 - PIVOT.z]);
  // clamp and top plate
  b.add(new RoundedBoxGeometry(0.11, 0.035, 0.06, 3, 0.01), M.alloy, [0, BAR.y - 0.07 - PIVOT.y, BAR.z - 0.035 - PIVOT.z]);
  for (const s of [-1, 1]) {
    const bolt = new THREE.CylinderGeometry(0.006, 0.006, 0.012, 6); b.add(bolt, M.chrome, [s * 0.04, BAR.y - 0.05 - PIVOT.y, BAR.z - 0.02 - PIVOT.z]);
  }
  for (const s of [-1, 1]) { // grips, bar ends, lever perches and levers, brake lines
    const gx = s * (GRIP_IN + GRIP_OUT) / 2, gl = GRIP_OUT - GRIP_IN;
    const grip = new THREE.CylinderGeometry(GRIP_R, GRIP_R, gl, 18); grip.rotateZ(Math.PI / 2);
    b.add(grip, M.rubber, [gx, BAR.y - PIVOT.y, BAR.z - PIVOT.z]);
    const rib = new THREE.TorusGeometry(GRIP_R + 0.001, 0.0022, 6, 18); rib.rotateY(Math.PI / 2);
    for (let k = 0; k < 9; k++) b.add(rib, M.rubber, [s * (GRIP_IN + 0.01 + k * (gl - 0.02) / 8), BAR.y - PIVOT.y, BAR.z - PIVOT.z]);
    const flange = new THREE.CylinderGeometry(GRIP_R + 0.006, GRIP_R + 0.006, 0.008, 18); flange.rotateZ(Math.PI / 2);
    b.add(flange, M.rubber, [s * GRIP_IN, BAR.y - PIVOT.y, BAR.z - PIVOT.z]);
    const end = new THREE.CylinderGeometry(GRIP_R + 0.003, GRIP_R + 0.001, 0.022, 18); end.rotateZ(Math.PI / 2);
    b.add(end, M.alloy, [s * (GRIP_OUT + 0.012), BAR.y - PIVOT.y, BAR.z - PIVOT.z]);
    // the perch, just inside the grip, and the lever reaching out in front of the fingers
    b.add(new RoundedBoxGeometry(0.03, 0.03, 0.035, 2, 0.008), M.alloy, [s * (GRIP_IN - 0.022), BAR.y + 0.004 - PIVOT.y, BAR.z + 0.008 - PIVOT.z]);
    const lever = [[s * (GRIP_IN - 0.022), BAR.y + 0.012, BAR.z + 0.03], [s * (GRIP_IN + 0.02), BAR.y + 0.01, BAR.z + 0.062], [s * (GRIP_IN + 0.08), BAR.y + 0.004, BAR.z + 0.07],
      [s * (GRIP_OUT - 0.005), BAR.y - 0.004, BAR.z + 0.064]];
    b.add(tube(lever.map(([x, y, z]) => [x, y - PIVOT.y, z - PIVOT.z]), 0.0055, 24, 8), M.alloy);
    b.add(new THREE.SphereGeometry(0.007, 8, 6), M.alloy, [s * (GRIP_OUT - 0.005), BAR.y - 0.004 - PIVOT.y, BAR.z + 0.064 - PIVOT.z]);
    // the brake line, from the perch in a loop down to the column
    b.add(tube([[s * (GRIP_IN - 0.03), BAR.y + 0.02, BAR.z + 0.01], [s * 0.1, BAR.y + 0.05, BAR.z + 0.06], [s * 0.05, BAR.y - 0.02, BAR.z + 0.09], [s * 0.02, BAR.y - 0.12, BAR.z + 0.02], [s * 0.01, 0.92, 0.32]].map(([x, y, z]) => [x, y - PIVOT.y, z - PIVOT.z]), 0.004, 40, 6), M.rubber);
  }
  // left: the switch block (lights, the red kill switch); right: the thumb throttle and the brake fluid cup
  b.add(new RoundedBoxGeometry(0.035, 0.032, 0.04, 2, 0.008), M.plastic, [0.13, BAR.y + 0.004 - PIVOT.y, BAR.z - 0.012 - PIVOT.z]);
  b.add(new RoundedBoxGeometry(0.012, 0.008, 0.014, 1, 0.003), M.red, [0.13, BAR.y + 0.022 - PIVOT.y, BAR.z - 0.004 - PIVOT.z]);
  b.add(new RoundedBoxGeometry(0.012, 0.006, 0.012, 1, 0.002), M.alloy, [0.12, BAR.y + 0.012 - PIVOT.y, BAR.z - 0.03 - PIVOT.z]);
  b.add(new RoundedBoxGeometry(0.034, 0.03, 0.036, 2, 0.008), M.plastic, [-0.128, BAR.y + 0.002 - PIVOT.y, BAR.z - 0.01 - PIVOT.z]);
  b.add(new RoundedBoxGeometry(0.03, 0.006, 0.034, 1, 0.003), M.plastic, [-0.155, BAR.y - 0.004 - PIVOT.y, BAR.z - 0.04 - PIVOT.z], [0.4, 0, 0.2]); // the thumb paddle
  b.add(new RoundedBoxGeometry(0.03, 0.026, 0.024, 2, 0.006), M.alloy, [-0.11, BAR.y + 0.03 - PIVOT.y, BAR.z + 0.005 - PIVOT.z]);
  b.add(new RoundedBoxGeometry(0.026, 0.004, 0.02, 1, 0.002), M.chrome, [-0.11, BAR.y + 0.044 - PIVOT.y, BAR.z + 0.005 - PIVOT.z]);
  // the dash: a pod over the clamp, its screen tipped toward the rider
  const TIP = 0.73, podAt = V(0, BAR.y - 0.035 - PIVOT.y, BAR.z - 0.06 - PIVOT.z), face = V(0, Math.sin(TIP), -Math.cos(TIP)); // the screen faces the rider's eyes
  b.add(new RoundedBoxGeometry(0.13, 0.065, 0.07, 3, 0.02), M.plastic, podAt.toArray(), [TIP, 0, 0]);
  b.add(new RoundedBoxGeometry(0.14, 0.012, 0.05, 2, 0.005), M.plastic, podAt.clone().addScaledVector(face, 0.02).add(V(0, 0.03, 0.012)).toArray(), [TIP - 0.5, 0, 0]); // its hood
  b.build(g);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.042), lcdMat);
  screen.position.copy(podAt).addScaledVector(face, 0.0365); screen.rotation.set(TIP, Math.PI, 0);
  g.add(screen);
  const visor = new THREE.Mesh(new THREE.PlaneGeometry(0.104, 0.046), M.glass);
  visor.position.copy(screen.position).add(V(0, 0.0015, -0.002)); visor.rotation.copy(screen.rotation);
  g.add(visor);
  // the gloved fists on the grips
  const fists = [];
  for (const s of [-1, 1]) {
    const f = fist(M, s); // outward is +x on the left grip, −x on the right
    f.position.set(s * FIST_X, BAR.y - PIVOT.y, BAR.z - PIVOT.z);
    g.add(f); fists.push(f);
  }
  g.userData.fists = fists;
  return g;
}

/** the rider's arms, in their own sleeves, from the shoulder to the glove: one smooth sleeve each, bent at the elbow
 *  (worked out every frame from where the shoulder and the grip are), so the arm never parts from the glove. The
 *  rider's own arms are folded away while these show (driverView.js) */
function arms() {
  const grain = grainNormal(128, 26, 2);
  const cloth = new THREE.MeshStandardMaterial({ color: 0xb4b4ba, roughness: 0.86, metalness: 0, normalMap: grain, normalScale: new THREE.Vector2(0.5, 0.5) });
  const band = new THREE.MeshStandardMaterial({ color: 0xc8f040, roughness: 0.75, metalness: 0 });
  const ink = new THREE.MeshBasicMaterial({ color: 0x0a0a0a, side: THREE.BackSide }); // the game's outline, as the rider has
  // a sleeve piece: an open tube along +y from 0 to 1 (stretched to length), wide end at the bottom
  const piece = (r0, r1) => { const g = new THREE.CylinderGeometry(r1, r0, 1, 20, 6, true); g.translate(0, 0.5, 0); return g; };
  const ball = (r) => new THREE.SphereGeometry(r, 18, 12);
  const UP = new THREE.Vector3(0, 1, 0);
  const sides = [-1, 1].map(() => {
    const g = new THREE.Group();
    const mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = false; m.receiveShadow = true; g.add(m); return m; };
    const upper = [mk(piece(0.05, 0.045), cloth), mk(piece(0.0535, 0.0485), ink)];
    const fore = [mk(piece(0.045, 0.037), cloth), mk(piece(0.0485, 0.0405), ink)];
    const shoulder = [mk(ball(0.05), cloth), mk(ball(0.0535), ink)];
    const elbow = [mk(ball(0.046), cloth), mk(ball(0.0495), ink)];
    const hem = mk(new THREE.TorusGeometry(0.037, 0.0065, 8, 20), cloth);
    const bandM = mk(new THREE.CylinderGeometry(0.0505, 0.0505, 0.05, 20, 1, true), band);
    return { g, upper, fore, shoulder, elbow, hem, bandM };
  });
  const q = new THREE.Quaternion(), d = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
  const lay = (list, from, to) => { // a tube from one point to another
    d.subVectors(to, from); const len = Math.max(1e-3, d.length());
    q.setFromUnitVectors(UP, d.multiplyScalar(1 / len));
    for (const m of list) { m.position.copy(from); m.quaternion.copy(q); m.scale.set(1, len, 1); }
  };
  return {
    groups: sides.map((s) => s.g),
    /** the colours of the rider's jacket (and its armband, if it has one) */
    dress(sleeve, bandColor) {
      if (sleeve != null) cloth.color.setHex(sleeve);
      band.color.setHex(bandColor ?? 0);
      for (const s of sides) s.bandM.visible = bandColor != null;
    },
    /** i: which arm; S shoulder, W wrist (the glove's cuff), lengths a (upper) and b (fore), pole: the way the
     *  elbow points (out and down) — all in the cockpit's own frame */
    set(i, S, W, a, b, pole) {
      const s = sides[i];
      d.subVectors(W, S); let dist = d.length();
      const reach = (a + b) * 0.999;
      if (dist > reach) dist = reach; // out of reach: the arm straight toward the grip
      d.normalize();
      const x = (a * a - b * b + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, a * a - x * x));
      n.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
      e.copy(S).addScaledVector(d, x).addScaledVector(n, h);
      lay(s.upper, S, e); lay(s.fore, e, W);
      for (const m of s.shoulder) m.position.copy(S);
      for (const m of s.elbow) m.position.copy(e);
      // the hem round the wrist, square to the forearm; the armband a little below the shoulder
      d.subVectors(W, e).normalize();
      s.hem.position.copy(W); s.hem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
      d.subVectors(e, S); s.bandM.position.copy(S).addScaledVector(d, 0.42); s.bandM.quaternion.setFromUnitVectors(UP, d.normalize());
      return e;
    },
  };
}

/** the dash's screen: speed, a rev bar, the lights' tell-tale */
function dash() {
  const cv = canvas(256, 108);
  const tex = cv ? new THREE.CanvasTexture(cv) : null;
  if (tex) { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; }
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  let shown = '';
  function draw(kmh, rpm, lamps, night) {
    if (!cv) return;
    const key = `${kmh}|${Math.round(rpm * 12)}|${lamps}|${night > 0.5}`;
    if (key === shown) return;
    shown = key;
    const c = cv.getContext('2d');
    const bg = c.createLinearGradient(0, 0, 0, 108); bg.addColorStop(0, '#0f1a16'); bg.addColorStop(1, '#07100d');
    c.fillStyle = bg; c.fillRect(0, 0, 256, 108);
    // the rev bar, its segments filling with the speed
    for (let i = 0; i < 16; i++) {
      const on = i / 16 < rpm;
      c.fillStyle = on ? (i > 12 ? '#ff5a3c' : i > 9 ? '#f2b53c' : '#7fe6c4') : 'rgba(127,230,196,.12)';
      c.fillRect(14 + i * 14.4, 12 + (15 - i) * 0.6, 11, 14 - (15 - i) * 0.6);
    }
    c.fillStyle = '#c9ffe9'; c.font = '700 54px "DejaVu Sans Mono", Menlo, Consolas, monospace'; c.textAlign = 'right'; c.textBaseline = 'alphabetic';
    c.fillText(String(kmh), 170, 92);
    c.font = '700 16px Arial, sans-serif'; c.textAlign = 'left'; c.fillStyle = 'rgba(201,255,233,.75)'; c.fillText('km/h', 176, 90);
    // tell-tales: N (in gear), the headlamp, fuel
    c.font = '700 15px Arial, sans-serif'; c.fillStyle = kmh > 0 ? 'rgba(127,230,196,.25)' : '#7fe6c4'; c.fillText('N', 16, 92);
    c.fillStyle = lamps ? '#5ab4ff' : 'rgba(90,180,255,.15)'; c.beginPath(); c.arc(50, 82, 7, Math.PI / 2, Math.PI * 1.5); c.fill();
    for (let k = 0; k < 3; k++) c.fillRect(54, 77 + k * 4, 9, 2);
    c.fillStyle = 'rgba(201,255,233,.55)'; for (let k = 0; k < 5; k++) c.fillRect(220 + k * 6, 94 - k * 3, 4, 6 + k * 3);
    tex.needsUpdate = true;
  }
  return { mat, draw };
}

/* ------------------------------ the whole buggy ------------------------------ */
export function createBuggyCockpit({ renderer = null } = {}) {
  const M = materials(), lcd = dash();
  const root = new THREE.Group(); root.name = 'buggyCockpit';
  const b = batch();

  // front bodywork: a hood over the fuel tank and lights, and a fender over each front wheel
  const hood = rounded([[-0.2, 0.2], [0.2, 0.2], [0.29, 0.62], [0.27, 1.0], [-0.27, 1.0], [-0.29, 0.62]], 0.08);
  b.add(shell(hood, 0.05, (x, z) => 0.7 + 0.075 * (1 - Math.min(1, (x / 0.3) ** 2)) - 0.16 * Math.max(0, (z - 0.45) / 0.55) ** 1.6 + 0.04 * Math.max(0, (0.25 - z) / 0.2)), M.paint);
  for (const s of [-1, 1]) {
    const fx = s * TRACK;
    const out = rounded([[fx - 0.17, 0.18], [fx + 0.17, 0.18], [fx + 0.18, 1.1], [fx - 0.18, 1.1]].map(([x, z]) => [x, z]), 0.09);
    const arc = (x, z) => {
      const d = Math.min(0.53, Math.abs(z - FRONT_Z));
      const over = Math.sqrt(0.53 * 0.53 - d * d); // round the wheel, a hand's width clear of the tyre
      return WHEEL_R + over * 0.95 - 0.02 - 0.05 * Math.max(0, s * (x - fx) / 0.18) ** 2; // the outer edge rolls down a little
    };
    b.add(shell(out, 0.03, arc, { bevel: 0.02 }), M.paint);
    // the black inner skirt where the fender meets the hood, and a mud flap in front
    b.add(shell(rounded([[fx - s * 0.2, 0.25], [fx - s * 0.14, 0.25], [fx - s * 0.14, 0.98], [fx - s * 0.2, 0.98]], 0.02), 0.02, (x, z) => arc(x, z) - 0.05, { bevel: 0.01 }), M.plastic);
  }
  // hood decal across the top
  b.add(new THREE.PlaneGeometry(0.19, 0.048), M.decal, [0.15, 0.79, 0.4], [-Math.PI / 2 + 0.16, Math.PI, 0]); // beside the column, read from the seat
  // headlight housings, lenses and reflectors (the beam itself is the ride's own, vehicles.js)
  const lamps = [];
  for (const s of [-1, 1]) {
    const hx = s * 0.19;
    b.add(new RoundedBoxGeometry(0.15, 0.08, 0.08, 3, 0.03), M.plastic, [hx, 0.6, 0.98], [0.18, 0, 0]);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2.4), M.lens);
    lens.rotation.x = Math.PI / 2 - 0.18; lens.scale.set(1.25, 1, 0.55); lens.position.set(hx, 0.6, 1.02);
    root.add(lens);
    const refl = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), M.reflector);
    refl.position.set(hx, 0.6, 1.015); refl.scale.set(1.25, 0.95, 1);
    root.add(refl);
    lamps.push(lens);
  }
  // the front rack: powder-coated tube over the hood and fenders
  const RY = 0.87, R0 = 0.6, R1 = 1.03, RW = 0.47;
  b.add(tube([[-RW, RY, R0], [-RW, RY, R1], [RW, RY, R1], [RW, RY, R0]], 0.013, 60, 10), M.powder);
  b.add(tube([[-RW, RY, R0], [RW, RY, R0]], 0.013, 20, 10), M.powder);
  for (const z of [0.72, 0.86]) b.add(tube([[-RW, RY, z], [RW, RY, z]], 0.008, 20, 8), M.powder);
  for (const x of [-0.24, 0.24]) b.add(tube([[x, RY, R0], [x, RY, R1]], 0.008, 20, 8), M.powder);
  for (const [x, z] of [[-0.3, R0 + 0.03], [0.3, R0 + 0.03], [-0.3, R1 - 0.04], [0.3, R1 - 0.04]]) b.add(tube([[x, RY, z], [x * 0.95, 0.74, z * 0.98]], 0.011, 8, 8), M.powder);
  // the bumper
  b.add(tube([[-0.26, 0.42, 1.02], [-0.24, 0.5, 1.14], [0, 0.52, 1.17], [0.24, 0.5, 1.14], [0.26, 0.42, 1.02]], 0.02, 40, 10), M.powder);
  b.add(tube([[-0.16, 0.38, 1.05], [-0.14, 0.46, 1.15]], 0.014, 8, 8), M.powder);
  b.add(tube([[0.16, 0.38, 1.05], [0.14, 0.46, 1.15]], 0.014, 8, 8), M.powder);
  // the tank between the knees, its cap, and the seat behind it
  b.add(shell(rounded([[-0.15, -0.06], [0.15, -0.06], [0.2, 0.26], [-0.2, 0.26]], 0.07), 0.06, (x, z) => 0.74 + 0.05 * (1 - (x / 0.2) ** 2) + 0.03 * (z / 0.26)), M.paint);
  const capG = new THREE.CylinderGeometry(0.035, 0.04, 0.02, 24);
  b.add(capG, M.chrome, [0, 0.885, 0.1]);
  b.add(new RoundedBoxGeometry(0.05, 0.008, 0.012, 1, 0.003), M.alloy, [0, 0.898, 0.1]);
  b.add(shell(rounded([[-0.17, -0.82], [0.17, -0.82], [0.18, -0.06], [0.13, 0.02], [-0.13, 0.02], [-0.18, -0.06]], 0.08), 0.08, (x, z) => 0.66 + 0.035 * (1 - (x / 0.18) ** 2) + 0.02 * Math.sin(Math.min(1, (-z) / 0.8) * Math.PI)), M.seat);
  // footwells with their treads, and the frame under it all
  for (const s of [-1, 1]) {
    b.add(new RoundedBoxGeometry(0.2, 0.02, 0.62, 2, 0.006), M.plastic, [s * 0.32, 0.3, -0.02]);
    for (let k = 0; k < 9; k++) b.add(new RoundedBoxGeometry(0.17, 0.012, 0.012, 1, 0.003), M.alloy, [s * 0.32, 0.316, -0.28 + k * 0.065]);
    b.add(tube([[s * 0.2, 0.32, -0.6], [s * 0.2, 0.32, 0.4], [s * 0.15, 0.6, 0.62], [s * 0.1, 0.72, 0.9]], 0.018, 30, 8), M.powder);
    // rear fenders and the rear rack
    const rx = s * TRACK;
    b.add(shell(rounded([[rx - 0.17, -1.02], [rx + 0.17, -1.02], [rx + 0.17, -0.12], [rx - 0.17, -0.12]], 0.09), 0.03, (x, z) => {
      const d = Math.min(0.53, Math.abs(z - REAR_Z)); return WHEEL_R + Math.sqrt(0.53 * 0.53 - d * d) * 0.95 - 0.02 - 0.05 * Math.max(0, s * (x - rx) / 0.18) ** 2;
    }, { bevel: 0.02 }), M.paint);
  }
  b.add(shell(rounded([[-0.3, -1.0], [0.3, -1.0], [0.3, -0.8], [-0.3, -0.8]], 0.06), 0.04, () => 0.74), M.paint);
  b.add(tube([[-0.5, RY - 0.02, -0.4], [-0.5, RY - 0.02, -1.02], [0.5, RY - 0.02, -1.02], [0.5, RY - 0.02, -0.4]], 0.014, 60, 10), M.powder);
  for (const z of [-0.55, -0.7, -0.86]) b.add(tube([[-0.5, RY - 0.02, z], [0.5, RY - 0.02, z]], 0.008, 20, 8), M.powder);
  // the exhaust, out to the right at the back
  b.add(tube([[-0.22, 0.5, -0.2], [-0.24, 0.55, -0.6], [-0.24, 0.6, -0.95]], 0.035, 30, 14), M.chrome);
  b.build(root, true); // the bodywork casts the ride's shadow

  // the wheels (they roll; the front pair steers)
  const wheels = [];
  for (const [z, front] of [[FRONT_Z, true], [REAR_Z, false]]) for (const s of [-1, 1]) {
    const knuckle = new THREE.Group(); knuckle.position.set(s * TRACK, WHEEL_R, z);
    const w = wheel(M, s); knuckle.add(w); root.add(knuckle);
    wheels.push({ knuckle, w, front });
  }
  // the steering: bars, levers, dash, fists
  const steer = steering(M, lcd.mat);
  const steerPivot = new THREE.Group(); steerPivot.position.copy(PIVOT); steerPivot.rotation.order = 'XYZ';
  const tilt = new THREE.Group(); tilt.rotation.x = -RAKE; // turning round the raked column
  const turn = new THREE.Group(); tilt.add(turn);
  const untilt = new THREE.Group(); untilt.rotation.x = RAKE; turn.add(untilt); untilt.add(steer);
  steerPivot.add(tilt); root.add(steerPivot);
  const fists = steer.userData.fists;
  const arm = arms();
  for (const g of arm.groups) root.add(g);

  // a little reflection of the sky for the paint and metal: a soft studio room, dimmed with the daylight
  let envTex = null;
  if (renderer) {
    try {
      const pm = new THREE.PMREMGenerator(renderer);
      envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      pm.dispose();
    } catch { envTex = null; }
  }
  const envMats = Object.values(M).filter((m) => m && m.isMeshStandardMaterial);
  for (const m of envMats) { m.envMap = envTex; m.needsUpdate = true; }

  let steerA = 0, roll = 0;
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), tmp3 = new THREE.Vector3(), pole = new THREE.Vector3();
  return {
    group: root,
    /** every frame while it shows. v: the ride; elbows: [left, right] world positions to point the cuffs at */
    /** the jacket's colours for the sleeves */
    dressArms(sleeve, band) { arm.dress(sleeve, band); },
    /** shoulders: [left, right] world positions of the rider's shoulders; lengths: [upper arm, forearm] (m) */
    update(v, dt, { day = 1, lamps = false, shoulders = null, lengths = [0.3, 0.28] } = {}) {
      const want = THREE.MathUtils.clamp((v.yawV || 0) * 0.2, -0.38, 0.38);
      steerA += (want - steerA) * Math.min(1, dt * 10);
      turn.rotation.y = steerA;
      roll += (v.spd || 0) * dt / WHEEL_R;
      for (const wh of wheels) { wh.w.rotation.x = roll; wh.knuckle.rotation.y = wh.front ? steerA * 1.15 : 0; }
      const k = 0.12 + 0.88 * day;
      for (const m of envMats) m.envMapIntensity = (m === M.chrome || m === M.alloy ? 1.1 : 0.7) * k;
      M.lens.emissiveIntensity = lamps ? 1.6 : 0; M.reflector.emissiveIntensity = lamps ? 0.9 : 0;
      const kmh = Math.round(Math.abs(v.spd || 0) * 3.6);
      lcd.draw(kmh, Math.min(1, 0.08 + Math.abs(v.spd || 0) / 11), lamps, 1 - day);
      if (shoulders) {
        root.updateMatrixWorld(true);
        fists.forEach((f, i) => { // the arm from the shoulder to the glove's cuff, the cuff turned to the elbow
          const c = f.userData.cuff;
          c.getWorldPosition(tmp); root.worldToLocal(tmp);
          tmp2.copy(shoulders[i]); root.worldToLocal(tmp2);
          pole.set(i ? 0.85 : -0.85, -0.55, -0.25); // (fists[0] is the −x grip)
          const elbowAt = arm.set(i, tmp2, tmp, lengths[0], lengths[1], pole);
          c.lookAt(root.localToWorld(tmp3.copy(elbowAt)));
        });
      }
    },
    dispose() {
      root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const m of Object.values(M)) if (m && m.dispose) m.dispose();
      lcd.mat.dispose(); if (envTex) envTex.dispose();
    },
  };
}
