// Tree models: bark-textured trunks and branches, and crowns built from many
// alpha-cut leaf cards. Cards get "spherical" normals (pointing out from the crown
// centre) so the crown shades like a soft volume rather than flat planes.
// Vertex colours carry ambient occlusion: darker inside and underneath.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash2, sstep, vnoise } from './noise.js';
import { meshRaw, ellipsoid, roundBox, cone, smin, smax } from './character/sculpt.js';
import { SPIRE_SIZE } from './greatMeadows.js';

/* ---------- seeded helpers ---------- */
let s = 1;
const seed = (v) => { s = (v * 7919 + 13) % 2147483647 || 1; };
const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
function randUnit() {
  const z = rnd() * 2 - 1, a = rnd() * 6.283, r = Math.sqrt(1 - z * z);
  return V(Math.cos(a) * r, z, Math.sin(a) * r);
}

/* ---------- bark parts ---------- */

/**
 * A living trunk rather than a pipe: bending toward +x, the foot swelling into root ridges
 * (buttress lobes that twist a little as they climb), a knotted, uneven cross-section,
 * and a gentle meander that vanishes at the base and the top (so limbs and crowns still meet it).
 * uv repeats the bark texture.
 */
function trunk(h, r0, r1, { bend = 0, flare = 1.3, seg = 12, hs = 10, uvU = 2, roots = 5, gnarl = 0.09, wander = 0.05 } = {}) {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg, hs).translate(0, h / 2, 0);
  const p = g.attributes.position, uv = g.attributes.uv;
  const ph = rnd() * 6.283, sx = rnd() * 50, sz = rnd() * 50, tw = 0.4 + rnd() * 0.5;
  const meander = Math.min(0.18, wander * h);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = y / h;
    const ang = Math.atan2(z, x);
    const foot = Math.pow(Math.max(0, 1 - t), 3.2); // float32 tops can sit a hair above h
    const lobe = Math.pow(Math.max(0, Math.cos(roots * (ang + t * tw) + ph)), 1.6); // root ridges
    const knot = vnoise(ang * 1.7 + sx, y * 1.4 + sz) * 2 - 1;
    const k = 1 + (flare - 1) * foot * (0.3 + 1.6 * lobe) + gnarl * knot * (0.6 + 0.4 * foot);
    const s = Math.sin(Math.PI * t);
    const ox = bend * t * t * h + s * meander * (vnoise(sx, t * 2.2) * 2 - 1);
    const oz = s * meander * (vnoise(sz, t * 2.2 + 9) * 2 - 1);
    p.setXYZ(i, x * k + ox, y, z * k + oz);
    uv.setXY(i, uv.getX(i) * uvU, uv.getY(i) * h / 1.6);
  }
  g.computeVertexNormals();
  return g;
}
/** surface roots snaking out from the foot of a trunk and diving into the soil */
function surfaceRoots(r0, n, reach, rr, { ph = rnd() * 6.283 } = {}) {
  const parts = [];
  for (let k = 0; k < n; k++) {
    const a = ph + (k / n) * 6.283 + (rnd() - 0.5) * 0.5, curl = (rnd() - 0.5) * 0.6, L = reach * (0.7 + rnd() * 0.6);
    const at = (d, y, da = 0) => V(Math.cos(a + da) * d, y, Math.sin(a + da) * d);
    const p0 = at(r0 * 0.55, r0 * 0.55), p1 = at(r0 + L * 0.35, r0 * 0.22, curl * 0.4), p2 = at(r0 + L * 0.75, 0.04, curl), p3 = at(r0 + L, -0.25, curl * 1.4);
    parts.push(limb(p0, p1, rr), limb(p1, p2, rr * 0.62), limb(p2, p3, rr * 0.4));
  }
  return parts;
}
/** a branch from `from` to `to` */
function limb(from, to, r, bend = false) {
  const d = to.clone().sub(from), len = d.length();
  // a bough is never a ruler: one joint along it, where it bends up toward the light and a little to one side (the
  // bend from a hash of where it grows, so the trees' own random numbers, and so their crowns, stay as they were)
  if (!bend) { // (roots, a pine's hidden boughs and stubs stay one straight piece)
    const g = new THREE.CylinderGeometry(r * 0.55, r, len, r < 0.05 ? 4 : 6, 1, true).translate(0, len / 2, 0); // open ends: tips hide in leaves or soil. (A bough a few centimetres thick, a fir's inside its dense cone of sprays, is as round with four sides as with six at any distance it shows from)
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * len / 1.6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
    g.translate(from.x, from.y, from.z);
    return g;
  }
  const g = new THREE.CylinderGeometry(r * 0.55, r, len, r < 0.08 ? 4 : 5, 2, true).translate(0, len / 2, 0); // (a side fewer round it than a straight one: the joint costs about what that saves, a tenth more in all)
  const uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * len / 1.6);
  const h = hash2(Math.round(from.x * 97 + to.z * 31), Math.round(from.z * 89 + to.y * 53)), side = (h - 0.5) * 0.22 * len, lift = (0.11 + 0.08 * h) * len;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) / len, b = Math.sin(Math.PI * t); p.setX(i, p.getX(i) + side * b); p.setZ(i, p.getZ(i) + lift * b); }
  g.computeVertexNormals();
  // (lift is along the cylinder's own z: turned so it points up, away from the trunk, whichever way the bough goes)
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()), zUp = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  const want = UP.clone().sub(d.clone().normalize().multiplyScalar(d.clone().normalize().dot(UP)));
  const spin = want.lengthSq() > 1e-6 ? Math.atan2(zUp.clone().cross(want.normalize()).dot(d.clone().normalize()), zUp.dot(want)) : 0;
  g.rotateY(spin);
  g.applyQuaternion(q);
  g.translate(from.x, from.y, from.z);
  return g;
}
/** merge bark parts and bake a height AO gradient into vertex colours */
function barkGeometry(parts, shade = [0.55, 1.05]) {
  const g = mergeGeometries(parts.map((p) => (p.index ? p : p.setIndex([...Array(p.attributes.position.count).keys()])))); // all indexed
  const p = g.attributes.position, n = p.count, col = new Float32Array(n * 3);
  let y1 = 0;
  for (let i = 0; i < n; i++) y1 = Math.max(y1, p.getY(i));
  for (let i = 0; i < n; i++) {
    const c = shade[0] + (shade[1] - shade[0]) * Math.min(1, p.getY(i) / Math.max(1, y1 * 0.6));
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = c;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

/* ---------- leaf cards ---------- */

class Cards {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.col = []; }
  /** quad with corners a,b,c,d (counter-clockwise), uvs, per-corner normal and shade */
  quad(a, b, c, d, uvs, normals, shades, tag = 0) { // (tag: a trace taken off the blue, unseen, to tell one card (or, as four, one corner) from another in a shader)
    const vs = [a, b, c, a, c, d], idx = [0, 1, 2, 0, 2, 3];
    vs.forEach((v, k) => {
      const j = idx[k];
      this.pos.push(v.x, v.y, v.z);
      this.nrm.push(normals[j].x, normals[j].y, normals[j].z);
      this.uv.push(uvs[j][0], uvs[j][1]);
      this.col.push(shades[j], shades[j], shades[j] - (Array.isArray(tag) ? tag[j] : tag));
    });
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * Fill an ellipsoid crown with leaf cards, mostly near its surface and facing outward.
 * The texture's bottom (twig base) points back toward the crown centre.
 */
function crown(cards, center, radii, count, size, { outBias = 0.65, sizeVar = 0.4, ao = [0.5, 1.1] } = {}) {
  const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (let k = 0; k < count; k++) {
    const d = randUnit(), r = Math.pow(rnd(), 0.4);
    const p = V(center.x + d.x * radii.x * r, center.y + d.y * radii.y * r, center.z + d.z * radii.z * r);
    const sz = size * (1 - sizeVar / 2 + rnd() * sizeVar);
    const facing = d.clone().multiplyScalar(outBias).add(randUnit().multiplyScalar(1 - outBias)).normalize();
    let up = d.clone().add(V(0, 0.6, 0)).normalize();
    up.sub(facing.clone().multiplyScalar(up.dot(facing)));
    if (up.lengthSq() < 1e-4) up = V(0, 1, 0);
    up.normalize();
    const side = new THREE.Vector3().crossVectors(up, facing).normalize();
    const base = p.clone().addScaledVector(up, -sz * 0.35);
    const corners = [
      base.clone().addScaledVector(side, -sz / 2), base.clone().addScaledVector(side, sz / 2),
      base.clone().addScaledVector(side, sz / 2).addScaledVector(up, sz), base.clone().addScaledVector(side, -sz / 2).addScaledVector(up, sz),
    ];
    const normals = corners.map((c) => V((c.x - center.x) / radii.x, (c.y - center.y) / radii.y + 0.25, (c.z - center.z) / radii.z).normalize());
    const shades = corners.map((c) => {
      const q = Math.min(1, Math.hypot((c.x - center.x) / radii.x, (c.y - center.y) / radii.y, (c.z - center.z) / radii.z));
      const below = sstep(0.2, -0.8, (c.y - center.y) / radii.y);
      return (ao[0] + (ao[1] - ao[0]) * q) * (1 - 0.25 * below);
    });
    cards.quad(...corners, UV, normals, shades);
  }
}

/**
 * Fir (Abies): whorls of near-level branches from the ground to a spire, each branch carrying
 * flat sprays arranged like a fishbone, the whole forming a narrow cone. Returns the limbs
 * (bark, for the bigger lower branches) and fills `cards` with the sprays.
 */
function firCrown(cards, { y0 = 0.5, y1 = 8.7, whorls = 14, maxLen = 2.4 } = {}) {
  const limbs = [];
  const quadSpray = (b, dir, len, w, roll, shadeIn, shadeOut, droop) => {
    const up = V(0, 1, 0);
    let n0 = up.clone().addScaledVector(dir, -up.dot(dir)).normalize();
    n0.applyAxisAngle(dir, roll);
    const side = V().crossVectors(n0, dir).normalize();
    const e = b.clone().addScaledVector(dir, len).add(V(0, -droop, 0));
    const out = V(b.x, 0, b.z).normalize(), nn = n0.clone().addScaledVector(out, 0.7).normalize();
    cards.quad(b.clone().addScaledVector(side, -w * 0.25), e.clone().addScaledVector(side, -w * 0.5), e.clone().addScaledVector(side, w * 0.5), b.clone().addScaledVector(side, w * 0.25),
      [[0, 0.38], [1, 0], [1, 1], [0, 0.62]], [nn, nn, nn, nn], [shadeIn, shadeOut, shadeOut, shadeIn]);
  };
  for (let i = 0; i < whorls; i++) {
    const t = i / (whorls - 1), y = y0 + (y1 - y0) * Math.pow(t, 1.08);
    const L = (maxLen * Math.pow(1 - t, 1.05) + 0.3) * (0.9 + rnd() * 0.2);
    const nb = t > 0.7 ? 4 : 5;
    for (let k = 0; k < nb; k++) {
      const a = i * 2.4 + (k / nb) * 6.283 + (rnd() - 0.5) * 0.5;
      const pitch = -0.12 + 0.35 * t + (rnd() - 0.5) * 0.08; // low boughs level, young ones lift
      const dir = V(Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch));
      const base = V(0, y, 0), tip = base.clone().addScaledVector(dir, L).add(V(0, -L * 0.12, 0));
      if (L > 1.3) limbs.push(limb(base, tip, 0.018 + L * 0.008));
      const sh = (d) => (0.55 + 0.5 * Math.min(1, d / maxLen)) * (0.82 + 0.28 * t); // inner and lower sprays darker
      // fishbone: pairs of sprays angled forward off the branch, and one carrying on from its tip
      const step = 0.56, pairs = Math.max(0, Math.floor((L - 0.2) / step));
      for (let j = 0; j < pairs; j++) {
        const s = 0.25 + j * step, b = base.clone().lerp(tip, s / L);
        for (const lr of [-1, 1]) {
          const ang = lr * (0.55 + rnd() * 0.2);
          const d2 = dir.clone().applyAxisAngle(V(0, 1, 0), ang).normalize();
          const len = Math.min(1.15, 0.55 + (L - s) * 0.4);
          const roll = (0.45 + rnd() * 0.5) * (rnd() < 0.5 ? -1 : 1); // never edge-on: reads from the side too
          quadSpray(b, d2, len, len * 0.62, roll, sh(s), sh(s + len), len * 0.14);
        }
      }
      quadSpray(tip.clone().addScaledVector(dir, -0.15), dir, Math.min(1.1, 0.6 + L * 0.2), 0.6, (0.4 + rnd() * 0.4) * (rnd() < 0.5 ? -1 : 1), sh(L - 0.2), sh(L + 0.6), 0.1);
    }
  }
  // short sprays tucked against the trunk between whorls, so it doesn't show bare through the cone
  for (let i = 0; i < 14; i++) {
    const t = i / 13, y = y0 + 0.3 + (y1 - y0 - 0.5) * t, a = i * 2.17;
    const dir = V(Math.cos(a), 0.15 + t * 0.2, Math.sin(a)).normalize();
    const len = 0.5 + (1 - t) * 0.6;
    quadSpray(V(Math.cos(a) * 0.05, y, Math.sin(a) * 0.05), dir, len, len * 0.6, (0.5 + rnd() * 0.4) * (i % 2 ? 1 : -1), 0.5, 0.7, 0.06);
  }
  // the leader: a pointed spire of crossed upright sprays
  for (const a of [0, 1.57]) {
    const dir = V(0.02, 1, 0).normalize(), b = V(0, y1 - 0.2, 0);
    const side = V(Math.cos(a), 0, Math.sin(a)), e = b.clone().addScaledVector(dir, 1.1), n = V(Math.cos(a + 1.57), 0.3, Math.sin(a + 1.57)).normalize();
    cards.quad(b.clone().addScaledVector(side, -0.18), e.clone().addScaledVector(side, -0.02), e.clone().addScaledVector(side, 0.02), b.clone().addScaledVector(side, 0.18),
      [[0, 0.3], [1, 0.45], [1, 0.55], [0, 0.7]], [n, n, n, n], [0.85, 1.1, 1.1, 0.85]);
  }
  return limbs;
}

/**
 * The great meadows' firs (greatMeadows.js), that stand out in the open in close small groups: a spire, narrow, pointed and so thick
 * from the ground up that no light comes through it. Whorls of boughs as firCrown's, shorter, and over each whorl a skirt of sprays
 * hanging down along the cone. Giants, some 35 to 45 m, so a wood of them stands like a wall (jehoon, Jan 1: "나무군락은 나무가 크고높아야 웅장하지"): a
 * bare foot of trunk to walk in under, and twice the whorls, or their sprays would be as large as sails. SPIRE: size: how much larger than the other woods' trees they stand; and how wide it is (m) at a part t of its height, for the far ones cut to the same shape (leaFirs.js).
 */
export const SPIRE = { size: SPIRE_SIZE, foot: 0.85, top: 10.1, wide: (t) => 1.62 * Math.pow(1 - t, 0.9) * (0.66 + 0.34 * Math.min(1, t * 7)) + 0.03 };
function spireCrown(cards) {
  const limbs = [], N = 27, up = V(0, 1, 0);
  for (let i = 0; i < N; i++) {
    const t = (i + 0.25) / N, y = SPIRE.foot + 0.5 + (SPIRE.top - SPIRE.foot - 1.1) * Math.pow(t, 0.94), L = SPIRE.wide(t) * (0.92 + rnd() * 0.2) + 0.08, nb = t > 0.78 ? 4 : t > 0.5 ? 5 : t > 0.2 ? 6 : 7, a0 = i * 2.4;
    const sh = (d) => (0.36 + 0.64 * Math.min(1, d / L)) * (0.74 + 0.36 * t);
    for (let k = 0; k < nb; k++) {
      const a = a0 + (k / nb) * 6.283 + (rnd() - 0.5) * 0.4, out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x);
      const len = L * (0.86 + rnd() * 0.28), dip = 0.1 + 0.12 * (1 - t), tip = V(out.x * len, y - len * dip, out.z * len), base = V(0, y + 0.05, 0);
      if (len > 1.05 && i < 14) limbs.push(limb(base, tip, 0.012 + len * 0.006));
      const flat = (b, d, l, w, roll, s0, s1) => { const n0 = up.clone().addScaledVector(d, -up.dot(d)).normalize().applyAxisAngle(d, roll), sd = V().crossVectors(n0, d).normalize(), e = b.clone().addScaledVector(d, l), n = n0.clone().addScaledVector(out, 0.8).normalize();
        cards.quad(b.clone().addScaledVector(sd, -w * 0.25), e.clone().addScaledVector(sd, -w * 0.5), e.clone().addScaledVector(sd, w * 0.5), b.clone().addScaledVector(sd, w * 0.25), [[0, 0.38], [1, 0], [1, 1], [0, 0.62]], [n, n, n, n], [s0, s1, s1, s0]); };
      const way = tip.clone().sub(base).normalize(), l1 = Math.min(0.82, len * 0.62 + 0.14);
      flat(tip.clone().addScaledVector(way, -l1 * 0.8), way, l1, l1 * 0.62, (0.35 + rnd() * 0.4) * (rnd() < 0.5 ? -1 : 1), sh(len - l1), sh(len) * 1.05);
      if (len > 0.95) for (const lr of [-1, 1]) flat(base.clone().lerp(tip, 0.42), way.clone().applyAxisAngle(up, lr * (0.6 + rnd() * 0.2)), Math.min(0.78, len * 0.58), Math.min(0.5, len * 0.36), (0.4 + rnd() * 0.5) * lr, sh(len * 0.42), sh(len * 0.9));
      // the skirt: a wide spray lying down along the cone from just over this whorl to a little under it
      const w = Math.min(1.2, (6.283 * L * 0.8) / nb + 0.12), hi = V(out.x * L * 0.34, y + 0.3, out.z * L * 0.34), lo = V(out.x * L * 0.94, y - 0.36 - rnd() * 0.16, out.z * L * 0.94), n = out.clone().multiplyScalar(0.86).add(V(0, 0.5, 0)).normalize(), tw = side.clone().add(V(0, (rnd() - 0.5) * 0.3, 0)).normalize();
      const nl = n.clone().addScaledVector(side, -0.4).normalize(), nr = n.clone().addScaledVector(side, 0.4).normalize();
      cards.quad(hi.clone().addScaledVector(tw, -w * 0.36), lo.clone().addScaledVector(tw, -w * 0.5), lo.clone().addScaledVector(tw, w * 0.5), hi.clone().addScaledVector(tw, w * 0.36), [[0.05, 0.2], [1, 0], [1, 1], [0.05, 0.8]], [nl, nl, nr, nr], [sh(L * 0.25), sh(L * 0.86), sh(L * 0.86), sh(L * 0.25)]);
    }
  }
  for (const a of [0.4, 1.97]) { // the leader
    const b = V(0, SPIRE.top - 1.25, 0), side = V(Math.cos(a), 0, Math.sin(a)), e = V(0.02, SPIRE.top + 0.25, 0), n = V(Math.cos(a + 1.57), 0.3, Math.sin(a + 1.57)).normalize();
    cards.quad(b.clone().addScaledVector(side, -0.24), e.clone().addScaledVector(side, -0.03), e.clone().addScaledVector(side, 0.03), b.clone().addScaledVector(side, 0.24), [[0, 0.25], [1, 0.42], [1, 0.58], [0, 0.75]], [n, n, n, n], [0.85, 1.08, 1.08, 0.85]);
  }
  return limbs;
}

/** willow curtains: vertical strand cards hanging from the crown rim, facing outward */
function curtains(cards, cx, cy, count, tag = 0) {
  for (let k = 0; k < count; k++) {
    const a = (k / count) * 6.283 + rnd() * 0.3, out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x);
    const rad = 1.3 + rnd() * 1.4, top = cy + 0.4 - rad * 0.25, len = 2.6 + rnd() * 1.4, w = 0.9;
    const c0 = V(cx + out.x * rad, top, out.z * rad), c1 = c0.clone().addScaledVector(out, 0.35).add(V(0, -len, 0));
    const n = out.clone().add(V(0, 0.2, 0)).normalize();
    cards.quad(c1.clone().addScaledVector(side, -w / 2), c1.clone().addScaledVector(side, w / 2), c0.clone().addScaledVector(side, w / 2), c0.clone().addScaledVector(side, -w / 2),
      [[0, 0], [1, 0], [1, 1], [0, 1]], [n, n, n, n], [0.6, 0.6, 1.05, 1.05], [tag, tag, 0, 0]); // (its hanging tips told apart, on a willow: vegetation.js)
  }
}
export const CURTAIN_TAG = 0.0008; // (a willow strand's lower corners: each willow lets its curtain hang its own length, vegetation.js)

/** palm fronds: arched strips mapped with the frond texture (u along, v across). A real coconut palm carries a crown of
 *  twenty-odd fronds, the young ones standing up in the middle, the old ones hanging low round the outside: here 13 in
 *  three ages (4 cards each: the same 104 triangles the 9 smoother ones took), so the crown reads full, not a star */
export const FROND_TAG = 0.0005; // (an old coconut frond's number, k + 1, times this, off its blue: vegetation.js finds its dead ones)
function fronds(cards, tx, ty, count = 13) {
  for (let k = 0; k < count; k++) {
    const age = k % 3, a = (k / count) * 6.283 + hash2(k, 7) * 0.4, dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx; // age 0 young, 2 old
    const len = 3.1 * (0.85 + hash2(k, 3) * 0.3) * [0.82, 1, 1.06][age], lift = [1.35, 0.55, 0.05][age] + hash2(k, 5) * 0.3, bow = [1.45, 1.9, 2.35][age], W = 0.6; // (narrower cards: the crown no more leaf area to draw than the 9 had)
    const at = (t) => V(tx + dx * len * t, ty + lift * t - bow * t * t, dz * len * t);
    for (let sgi = 0; sgi < 4; sgi++) {
      const t0 = sgi / 4, t1 = (sgi + 1) / 4, p0 = at(t0), p1 = at(t1);
      const n = V(0, 1, 0);
      const sh0 = (0.6 + 0.45 * t0) * (age === 2 ? 0.9 : 1), sh1 = (0.6 + 0.45 * t1) * (age === 2 ? 0.9 : 1); // (the old ones in the crown's own shade)
      cards.quad(p0.clone().add(V(-sx * W, -0.05, -sz * W)), p1.clone().add(V(-sx * W, -0.05, -sz * W)), p1.clone().add(V(sx * W, -0.05, sz * W)), p0.clone().add(V(sx * W, -0.05, sz * W)),
        [[t0, 0], [t1, 0], [t1, 1], [t0, 1]], [n, n, n, n], [sh0, sh1, sh1, sh0], age === 2 ? (k + 1) * FROND_TAG : 0); // (the old ones told apart: some die, vegetation.js)
    }
  }
}

/** a date palm's fronds: stiff, rising at about 30° and bowing over only toward their tips, the lower ones flatter
 *  (13 × 4 cards, as a coconut palm's crown) */
function dateFronds(cards, ty, count = 13) {
  for (let k = 0; k < count; k++) {
    const a = (k / count) * 6.283 + hash2(k, 27) * 0.45, dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx;
    const low = k % 3 === 0, len = 3.0 * (0.88 + hash2(k, 23) * 0.24), lift = low ? 0.55 : 1.25 + hash2(k, 25) * 0.4, W = 0.5;
    const at = (t) => V(dx * len * t * 0.86, ty + lift * t - (low ? 1.5 : 1.25) * t * t * t, dz * len * t * 0.86);
    for (let sgi = 0; sgi < 4; sgi++) {
      const t0 = sgi / 4, t1 = (sgi + 1) / 4, p0 = at(t0), p1 = at(t1);
      const n = V(dx * 0.25, 1, dz * 0.25).normalize();
      const sh0 = 0.6 + 0.45 * t0, sh1 = 0.6 + 0.45 * t1;
      cards.quad(p0.clone().add(V(-sx * W, -0.04, -sz * W)), p1.clone().add(V(-sx * W, -0.04, -sz * W)), p1.clone().add(V(sx * W, -0.04, sz * W)), p0.clone().add(V(sx * W, -0.04, sz * W)),
        [[t0, 0], [t1, 0], [t1, 1], [t0, 1]], [n, n, n, n], [sh0, sh1, sh1, sh0]);
    }
  }
}

/** a cabbage tree's leaf tuft at a branch tip: three crossed cards of the strap-leaf picture (its leaves fanning up from
 *  a point 41% up the card, the dead skirt hanging below), each turned and tipped a little its own way */
function tuft(cards, tip, size) {
  const UV = [[0, 0], [1, 0], [1, 1], [0, 1]], O = 0.414;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI + (rnd() - 0.5) * 0.35, tilt = (rnd() - 0.5) * 0.3;
    const sx = Math.cos(a), sz = Math.sin(a), w = size / 2;
    const upV = V(-sz * tilt, 1, sx * tilt).normalize();
    const lo = tip.clone().addScaledVector(upV, -size * O), hi = tip.clone().addScaledVector(upV, size * (1 - O));
    const side = V(sx * w, 0, sz * w);
    const n = V(tip.x, 0, tip.z).normalize().add(V(0, 0.9, 0)).normalize(); // (lit as the outside of the crown is)
    cards.quad(lo.clone().sub(side), lo.clone().add(side), hi.clone().add(side), hi.clone().sub(side), UV, [n, n, n, n], [0.62, 0.62, 1.05, 1.05]);
  }
}

/** aNut on every vertex of g: (centre, number) for one of a palm's coconuts, (0,0,0,0) for anything else (vegetation.js
 *  reads it: a nut shown or not, and how big, on each palm) */
function withNut(g, c = null, k = 0) {
  const n = g.attributes.position.count, a = new Float32Array(n * 4);
  if (c) for (let i = 0; i < n; i++) { a[i * 4] = c.x; a[i * 4 + 1] = c.y; a[i * 4 + 2] = c.z; a[i * 4 + 3] = k; }
  g.setAttribute('aNut', new THREE.BufferAttribute(a, 4));
  return g;
}

/** a trunk whose parts bring their own colours (barkGeometry shades every part alike by height) */
function paintedBark(parts) {
  const g = mergeGeometries(parts.map((p) => (p.index ? p : p.setIndex([...Array(p.attributes.position.count).keys()]))));
  g.computeBoundingSphere();
  return g;
}

/* ---------- flat low-poly helpers kept for cactus and rock ---------- */
const hash3 = (a, b, c) => hash2(a * 73856 + c * 19349, b * 83492 - c * 7);
function prep(g) {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv');
  if (!n.attributes.normal) n.computeVertexNormals();
  return n;
}
// (a broken stone: a round lump never looks like rock. A real boulder has split along a few planes, leaving broad flat
// faces that meet in sharp edges, and the weather has rounded off the rest; it sits on a flattened foot. So: a few
// cuts, pressed nearly flat, a squat, lopsided body, and the shading kept smooth over the weathered faces and crisp
// only at the edges. Every point moves by its own position alone, so the corners the faces share stay shared, and
// the stone has just as many triangles as before)
function breakStone(g, sd) {
  const p = g.attributes.position, R = (k) => hash2(sd * 131 + k * 17, sd * 7 - k * 29);
  const cuts = [];
  for (let k = 0; k < 5; k++) {
    const a = R(k) * Math.PI * 2, up = k === 0 ? 0.75 + R(k + 40) * 0.2 : -0.15 + R(k + 40) * 0.75; // (the first one the top's broad face)
    const c = Math.sqrt(1 - up * up);
    cuts.push([Math.cos(a) * c, up, Math.sin(a) * c, k === 0 ? 0.84 + R(k + 80) * 0.08 : 0.6 + R(k + 80) * 0.15]); // (the top cut shallow: the stone stays as tall as before, so one stands on it where one stood before (chunks.js: its top))
  }
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const lump = 1 + (vnoise(x * 1.7 + sd, z * 1.7 + y * 1.3) - 0.5) * 0.16; // (lopsided)
    x *= lump * 1.08; y *= lump; z *= lump * 0.96; // (squat already: chunks.js lays each one down at 0.65 of its height)
    for (const [nx, ny, nz, d] of cuts) { const o = x * nx + y * ny + z * nz - d; if (o > 0) { x -= nx * o * 0.94; y -= ny * o * 0.94; z -= nz * o * 0.94; } }
    if (y < -0.5) y = -0.5 + (y + 0.5) * 0.25; // (its foot, flattened where it sits)
    p.setXYZ(i, x, y, z);
  }
}

// (normals smooth across faces that meet gently and broken where they meet at more than \`angle\`; each face weighs by its
// area, so the thin slivers a cut leaves can't turn a corner's shading dark)
function creased(g, angle) {
  const p = g.attributes.position, n = p.count, cosA = Math.cos(angle), at = new Map(), F = new Float32Array(n), U = new Float32Array(n);
  const key = (i) => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
  const fn = [], fa = [];
  for (let f = 0; f < n / 3; f++) {
    const i = f * 3, ax = p.getX(i), ay = p.getY(i), az = p.getZ(i);
    const ux = p.getX(i + 1) - ax, uy = p.getY(i + 1) - ay, uz = p.getZ(i + 1) - az, vx = p.getX(i + 2) - ax, vy = p.getY(i + 2) - ay, vz = p.getZ(i + 2) - az;
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, a = Math.hypot(cx, cy, cz);
    fn.push([cx, cy, cz]); fa.push(a);
    for (let k = 0; k < 3; k++) { const kk = key(i + k); (at.get(kk) || at.set(kk, []).get(kk)).push(f); }
  }
  const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const nrm = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const f = Math.floor(i / 3), fs = at.get(key(i)), all = [0, 0, 0];
    for (const h of fs) for (let c = 0; c < 3; c++) all[c] += fn[h][c];
    const ref = fa[f] > 1e-4 ? unit(fn[f]) : unit(all), sum = [0, 0, 0];
    for (const h of fs) { const u = unit(fn[h]); if (u[0] * ref[0] + u[1] * ref[1] + u[2] * ref[2] > cosA) for (let c = 0; c < 3; c++) sum[c] += fn[h][c]; }
    const r = Math.hypot(...sum) > 1e-9 ? unit(sum) : ref;
    nrm[i * 3] = r[0]; nrm[i * 3 + 1] = r[1]; nrm[i * 3 + 2] = r[2];
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
}

function faceted(parts, { jitter = 0, shade = [0.6, 1.12], moss = 0, seed: sd = 1, broken = false, crease = broken ? 0.85 : 0 } = {}) {
  let g = mergeGeometries(parts.map(prep));
  const p = g.attributes.position, n = p.count;
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) { const y = p.getY(i); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (jitter) {
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = crease ? 2000 : 40, kx = Math.round(x * q), ky = Math.round(y * q), kz = Math.round(z * q); // (a broken stone keys its corners finely: two copies of one corner never land on either side of a step and split apart into a crack)
      p.setXYZ(i, x + (hash3(kx, ky, kz + sd) - 0.5) * 2 * jitter, y + (hash3(ky, kz, kx + sd) - 0.5) * 1.4 * jitter, z + (hash3(kz, kx, ky + sd) - 0.5) * 2 * jitter);
    }
  }
  if (broken) breakStone(g, sd);
  if (crease) creased(g, crease); // (smooth over the faces that meet gently, a sharp edge where two meet at more than crease (0.85: 50°))
  else g.computeVertexNormals();
  const nrm = g.attributes.normal, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = (p.getY(i) - y0) / Math.max(1e-3, y1 - y0), ny = nrm.getY(i);
    let c = shade[0] + (shade[1] - shade[0]) * Math.pow(t, 0.8) + ny * 0.08, r = c, gg = c, b = c;
    if (moss) { const m = moss * sstep(0.45, 0.85, ny); r *= 1 - 0.38 * m; gg *= 1 + 0.06 * m; b *= 1 - 0.45 * m; }
    col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

/** a field stone's weathering over the colours it has (colour only): the grain of the stone, crusts of pale green-grey
 *  lichen on its open faces and the orange kind in fewer places, dark rain runs down its sides and a damp foot where
 *  it sits in the earth (as the woods' and meadows' boulders are) */
function weathered(g, sd) {
  const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < p.count; i++) { y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ny = n.getY(i), t = (y - y0) / Math.max(1e-3, y1 - y0);
    let R = c.getX(i), G = c.getY(i), B = c.getZ(i);
    const speck = (hash3(Math.round(x * 14), Math.round(y * 14) + sd, Math.round(z * 14)) - 0.5) * 0.07; // (the grain)
    R += speck; G += speck; B += speck;
    const open = sstep(-0.4, 0.4, ny) * sstep(0.2, 0.45, t), patch = sstep(0.55, 0.68, vnoise(x * 2.2 + sd, y * 2.2 + z * 2.2));
    const orange = open * patch * sstep(0.4, 0.48, vnoise(x * 1.7 + 20 + sd, y * 1.7 - z * 1.7));
    const pale = open * patch * (1 - orange);
    R += (0.64 - R) * pale * 0.5; G += (0.67 - G) * pale * 0.5; B += (0.55 - B) * pale * 0.5; // pale green-grey lichen
    R += (0.74 - R) * orange * 0.6; G += (0.5 - G) * orange * 0.6; B += (0.22 - B) * orange * 0.6; // orange lichen
    const run = (1 - sstep(0.3, 0.75, Math.abs(ny))) * sstep(0.58, 0.7, vnoise(x * 4 + z * 4 + sd, y * 0.4)), foot = 1 - sstep(0.05, 0.22, t);
    const dk = (1 - 0.24 * run) * (1 - 0.22 * foot) * 1.08; // (rain runs; the damp foot; the stone as bright as it was on the whole)
    c.setXYZ(i, R * dk, G * dk, B * dk);
  }
  return g;
}

/** repaint vertex colours: fn(t = 0..1 height, ny = normal.y, x, y, z) → [r, g, b] */
function paint(g, fn) {
  const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < p.count; i++) { y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); }
  for (let i = 0; i < p.count; i++) {
    const [r, gg, b] = fn((p.getY(i) - y0) / Math.max(1e-3, y1 - y0), n.getY(i), p.getX(i), p.getY(i), p.getZ(i));
    c.setXYZ(i, r, gg, b);
  }
  return g;
}
/** layered red sandstone, as in desert cliffs */
const SANDSTONE = [[0.62, 0.31, 0.21], [0.8, 0.49, 0.3], [0.9, 0.74, 0.55], [0.56, 0.27, 0.19], [0.74, 0.42, 0.27]];
function sandstone(x, y, z, ny) {
  const b = SANDSTONE[Math.floor(((y * 1.1 + vnoise(x * 0.7, z * 0.7) * 0.35) % 5 + 5) % 5)];
  const v = 0.82 + 0.18 * Math.max(0, ny) + vnoise(x * 3 + y, z * 3) * 0.06;
  return [b[0] * v, b[1] * v, b[2] * v];
}
/** wet dark foot, grey-brown rock, a green cap of moss and grass on top and ledges */
function mossyStone(t, ny, x, y, z) {
  const m = sstep(0.55, 0.85, t) * 0.7 + sstep(0.35, 0.75, ny) * 0.7 + (vnoise(x * 1.3, z * 1.3 + y) * 0.5 + 0.5) * 0.25 * sstep(0.4, 0.8, t);
  const k = Math.min(1, m), v = 0.75 + 0.25 * t + vnoise(x * 2 + y * 3, z * 2) * 0.08;
  const rock = [0.52 * v, 0.48 * v, 0.42 * v], moss = [0.32 * v, 0.5 * v, 0.2 * v];
  const wet = 1 - 0.35 * (1 - sstep(0.05, 0.25, t));
  return [(rock[0] + (moss[0] - rock[0]) * k) * wet, (rock[1] + (moss[1] - rock[1]) * k) * wet, (rock[2] + (moss[2] - rock[2]) * k) * wet];
}
function sculpted(sdf, min, max, cell) {
  const r = meshRaw(sdf, min, max, cell), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(r.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(r.normal, 3));
  g.setIndex(new THREE.BufferAttribute(r.index, 1));
  return g;
}
/** an arching frond strip from the ground: u along, v across (centre line at v = 0.5) */
function frondStrip(cards, a, len, lift, droop, W, segs = 5, base = 0.05) {
  const dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx;
  const at = (t) => V(dx * len * t, base + lift * t - droop * t * t, dz * len * t);
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs, p0 = at(t0), p1 = at(t1), n = V(dx * 0.3, 1, dz * 0.3).normalize();
    const w0 = W * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, t0 + 0.15))), w1 = W * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, t1 + 0.15)));
    cards.quad(p0.clone().add(V(-sx * w0, 0, -sz * w0)), p1.clone().add(V(-sx * w1, 0, -sz * w1)), p1.clone().add(V(sx * w1, 0, sz * w1)), p0.clone().add(V(sx * w0, 0, sz * w0)),
      [[t0, 0], [t1, 0], [t1, 1], [t0, 1]], [n, n, n, n], [0.5 + 0.55 * t0, 0.5 + 0.55 * t1, 0.5 + 0.55 * t1, 0.5 + 0.55 * t0]);
  }
}

/** a desert rock arch (arches.js gives its measure and where each stands): a fin of layered sandstone, narrowing as
 * it rises, its top and ends worn uneven, a window worn through under an arched span, soft beds recessed between
 * harder ledges, and a skirt of fallen blocks at each foot. Sculpted once when a desert is near, not at the start.
 * win: where the window sits off the middle (each arch takes the nearest of a few) */
export function buildArch(A, halfT, win = 0, halfL = (A, y) => A.L / 2) {
  const { L, H, S, Ho, R } = A;
  const arch = (x, y, z) => {
    let d = roundBox(x, y, z, [0, H / 2, 0], [halfL(A, y), H / 2, halfT(y)], R); // (its ends lean in as it rises)
    d -= vnoise(x * 0.17 + 3, z * 0.2 + y * 0.12) * 0.9 + vnoise(x * 0.5 - 7, y * 0.45 + z * 0.4) * 0.35 + vnoise(y * 0.3 + 5, z * 0.3) * 0.8 * sstep(L / 2 - 5, L / 2, Math.abs(x)); // (weathered faces, ragged ends)
    d = smax(d, -ellipsoid(x, y, z, [win, -0.4, 0], [S / 2, Ho + 0.4, 30]), 1.3); // the window
    const f = (((y + vnoise(x * 0.09, z * 0.09) * 0.5) / 1.7) % 1 + 1) % 1;
    d += 0.24 * sstep(0.68, 0.9, f) * (1 - sstep(0.93, 1, f)); // soft beds between the ledges
    for (const sx of [-1, 1]) {
      d = smin(d, ellipsoid(x, y, z, [sx * (L / 2 - 3), -0.8, 0.4], [4.4, 2.2, halfT(0) + 0.9]), 1.2); // the foot's skirt
      d = Math.min(d, roundBox(x, y, z, [sx * (L / 2 + 1.2), 0.3, -1.8 * sx], [1.3, 1.1, 1.1], 0.35) - vnoise(x * 0.9, z * 0.9 + y) * 0.15); // fallen blocks
      d = Math.min(d, roundBox(x, y, z, [sx * (L / 2 - 6), 0.1, (halfT(0) + 2.2) * sx], [1, 0.75, 0.9], 0.3) - vnoise(x * 0.9 + 4, z * 0.9) * 0.12);
    }
    return smax(d, -1.4 - y, 0.3);
  };
  const g = sculpted(arch, [-L / 2 - 4, -1.6, -A.T / 2 - 4], [L / 2 + 4, H + 1.6, A.T / 2 + 4], A.cell || 0.42);
  return paint(faceted([g], { jitter: 0.12, crease: 0.92, seed: 5 + Math.round(win) }), (t, ny, x, y, z) => {
    // the beds as broad as a big rock's are (two to three metres), their colours closer together than a boulder's, so a
    // whole cliff of them reads as layered stone and not as stripes; a little darker low down, where the sand is blown
    const [r, g, b] = sandstone(x * 0.5, y * 0.38, z * 0.5, ny), k = 0.62, low = 0.9 + 0.1 * sstep(0, 3, y);
    const R = (r * k + 0.72 * (1 - k)) * low, G = (g * k + 0.42 * (1 - k)) * low, B = (b * k + 0.28 * (1 - k)) * low;
    // its top and the broad ledges: wind-blown sand and tufts of dry scrub where they lie flat (in patches, never all over)
    const flat = sstep(0.72, 0.92, ny), patch = sstep(0.05, 0.35, vnoise(x * 0.35 + 11, z * 0.35 - 4) + vnoise(x * 1.4, z * 1.4) * 0.3);
    const scrub = flat * patch * sstep(H * 0.45, H * 0.8, y), sand = flat * (1 - patch) * 0.45;
    // desert varnish, as on the walls of real sandstone arches and buttes: long dark streaks of iron and manganese where
    // rain runs down the steep faces from the rim, dark brown to near black, ragged and in bands (never on the flat)
    const steep = 1 - sstep(0.35, 0.7, Math.abs(ny)), run = sstep(0.46, 0.6, vnoise(x * 1.1 + z * 1.1 + 31, y * 0.09 - 7) + (vnoise(x * 4, y * 0.6 + z * 4) - 0.5) * 0.12);
    const varnish = steep * run * sstep(H * 0.15, H * 0.55, y) * 0.62;
    const r0 = R + (0.86 - R) * sand + (0.42 - R) * scrub, g0 = G + (0.7 - G) * sand + (0.44 - G) * scrub, b0 = B + (0.5 - B) * sand + (0.22 - B) * scrub;
    return [r0 + (0.24 - r0) * varnish, g0 + (0.15 - g0) * varnish, b0 + (0.11 - b0) * varnish];
  });
}

/* ---------- models ---------- */

export function buildModels() {
  const M = {};
  const top = (h, bend) => bend * h; // x offset of a bent trunk's top

  // broadleaf (oak-like): sturdy trunk, five limbs into a rounded crown
  seed(1);
  {
    const h = 3.4, bend = 0.05, cx = top(h, bend) * 0.8, c = V(cx, 5.0, 0);
    const limbs = [], tips = [];
    for (let k = 0; k < 5; k++) {
      const a = k * 1.26 + rnd() * 0.3, from = V(bend * h * 0.6, 2.6 + rnd() * 0.6, 0);
      const tip = V(cx + Math.cos(a) * 1.6, 4.4 + rnd() * 1.2, Math.sin(a) * 1.6);
      limbs.push(limb(from, tip, 0.13, true)); tips.push(tip);
    }
    M.broadTrunk = barkGeometry([trunk(h + 0.6, 0.38, 0.2, { bend, flare: 1.45, roots: 5, gnarl: 0.035, wander: 0.01 }), ...limbs]);
    // the crown: not one ball but the billows a real broadleaf grows, a clump of leaves at the end of each limb and a
    // larger mass over the middle, each lit round its own heart, with shade and a glimpse of sky between them. The
    // same 95 cards as the ball it was (the same load), over much the same space.
    const cards = new Cards();
    crown(cards, V(c.x, c.y + 0.55, c.z), V(1.75, 1.3, 1.75), 30, 1.6, { ao: [0.47, 1.05] });
    for (const t of tips) {
      const q = t.clone().lerp(V(c.x, t.y, c.z), 0.22);
      crown(cards, V(q.x, q.y + 0.25, q.z), V(1.2, 1.0, 1.2), 13, 1.5, { ao: [0.47, 1.05] });
    }
    M.broadCrown = cards.geometry();
  }

  // birch: slender white trunk, thin rising limbs, light airy crown
  seed(2);
  {
    const h = 7.4, bend = 0.04, limbs = [], tips = [];
    for (let k = 0; k < 7; k++) {
      const y = 3.4 + k * 0.5, a = k * 2.3, from = V(bend * h * (y / h) ** 2, y, 0);
      const tip = from.clone().add(V(Math.cos(a) * 1.1, 1.0 + rnd() * 0.6, Math.sin(a) * 1.1));
      limbs.push(limb(from, tip, 0.05, true)); tips.push(tip);
    }
    M.birchTrunk = barkGeometry([trunk(h, 0.19, 0.06, { bend, flare: 1.25, uvU: 1, roots: 4, gnarl: 0.02, wander: 0.006, seg: 10 }), ...limbs], [0.75, 1.05]);
    // the crown: a birch's is airy, its leaves hung in loose sprays along the rising limbs with sky between them, not a
    // solid egg. A light spray at each limb's end, a thin core along the stem and a tuft at the top: the same 80 cards
    // as the egg it was (the same load), over the same height
    const cards = new Cards(), cx = top(h, bend) * 0.7;
    crown(cards, V(cx, 5.5, 0), V(0.95, 1.9, 0.95), 14, 1.2, { outBias: 0.5, ao: [0.47, 1.05] });
    crown(cards, V(cx, 6.75, 0), V(0.8, 0.6, 0.8), 10, 1.15, { outBias: 0.55, ao: [0.47, 1.05] });
    for (const t of tips) crown(cards, V(t.x * 0.95, t.y - 0.5, t.z * 0.95), V(0.8, 0.8, 0.8), 8, 1.2, { outBias: 0.55, ao: [0.47, 1.05] });
    M.birchCrown = cards.geometry();
  }

  // pine: straight tall trunk, drooping tiered branches
  seed(3);
  {
    // fir: a slender straight trunk, mostly hidden inside a dense narrow cone of level boughs
    const cards = new Cards();
    const boughs = firCrown(cards, {});
    M.pineTrunk = barkGeometry([trunk(9.4, 0.2, 0.03, { flare: 1.35, roots: 6, gnarl: 0.025, wander: 0.002, seg: 10, hs: 8 }), ...boughs], [0.45, 0.95]);
    M.pineLeaves = cards.geometry();
  }

  seed(33);
  {
    const cards = new Cards(), boughs = spireCrown(cards);
    M.spireTrunk = barkGeometry([trunk(9.4, 0.19, 0.03, { flare: 1.3, roots: 5, gnarl: 0.025, wander: 0.002, seg: 8, hs: 6 }), ...boughs], [0.45, 0.95]);
    M.spireLeaves = cards.geometry();
  }

  // the lone tree of the great meadows' basins (leaTree.js): a short thick trunk that soon parts, and one broad, low, close
  // dome of leaves, wider than it is tall, made as large as it stands
  seed(77);
  {
    const cards = new Cards(), limbs = [], c = V(0.15, 7.1, 0), R = V(6.3, 3.5, 6.0);
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4 + rnd() * 0.4, out = k < 3 ? 0.25 : 0.62 + rnd() * 0.16, from = V(0.1 * Math.cos(a), 1.7 + rnd() * 0.7, 0.1 * Math.sin(a));
      const knee = V(Math.cos(a) * R.x * out * 0.5, 3.6 + rnd() * 0.7, Math.sin(a) * R.z * out * 0.5), tip = V(Math.cos(a) * R.x * out, 5.7 + rnd() * 1.5 + (k < 3 ? 1.6 : 0), Math.sin(a) * R.z * out);
      limbs.push(limb(from, knee, 0.26, true), limb(knee, tip, 0.15, true), limb(knee, tip.clone().add(V(rnd() * 2 - 1, 0.8, rnd() * 2 - 1)), 0.1, true));
    }
    M.loneTrunk = barkGeometry([trunk(3.4, 0.62, 0.3, { bend: 0.03, flare: 1.7, roots: 7, gnarl: 0.08, wander: 0.02, seg: 14 }), ...surfaceRoots(0.62, 6, 1.9, 0.15), ...limbs]);
    crown(cards, c, V(R.x * 0.9, R.y * 0.86, R.z * 0.9), 240, 2.3, { ao: [0.3, 0.8] });
    for (let k = 0; k < 24; k++) { // billows all over the dome, close together, and round its lower rim
      const y = k < 8 ? -0.35 + rnd() * 0.12 : 1 - ((k - 8) / 16) * 1.15, r = Math.sqrt(Math.max(0, 1 - y * y)), a = k * 2.4;
      crown(cards, V(c.x + Math.cos(a) * R.x * r * 0.84, c.y + y * R.y * 0.82, c.z + Math.sin(a) * R.z * r * 0.84), V(1.9, 1.3, 1.9), 17, 1.75, { ao: [0.5, 1.05] });
    }
    M.loneCrown = cards.geometry();
  }

  // jungle: very tall trunk with buttresses, broad flat canopy and hanging vines
  seed(4);
  {
    const h = 9.2, bend = 0.03, cx = top(h, bend);
    // buttress fins: thin wedges running down the trunk and out across the ground, curving as they go
    const buttress = [];
    for (let k = 0; k < 5; k++) {
      const a = k * 1.257 + rnd() * 0.4, fin = new THREE.BufferGeometry();
      const out = 1.3 + rnd() * 0.7, up = 1.8 + rnd() * 1.2, th = 0.07, curl = (rnd() - 0.5) * 0.5;
      const pts = [], N = 6;
      for (let i = 0; i <= N; i++) { // profile: from high on the trunk to the far root tip, a concave curve
        const u = i / N, d = 0.4 + out * u, y = up * Math.pow(1 - u, 2.2) - 0.15 * u;
        pts.push([d, Math.max(-0.2, y), curl * u * u]);
      }
      const pos = [];
      for (let i = 0; i < N; i++) {
        const [d0, y0, c0] = pts[i], [d1, y1, c1] = pts[i + 1];
        for (const s of [-1, 1]) {
          const q = [[d0, y0, c0 + s * th], [d1, y1, c1 + s * th * 0.6], [d1, -0.2, c1 + s * th * 0.8], [d0, -0.2, c0 + s * th]];
          const tri = s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
          for (const j of tri) pos.push(...q[j]);
        }
        // the fin's sharp top edge
        pos.push(d0, y0, c0 - th, d1, y1, c1 - th * 0.6, d1, y1, c1 + th * 0.6, d0, y0, c0 - th, d1, y1, c1 + th * 0.6, d0, y0, c0 + th);
      }
      fin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      fin.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0).map((_, i) => (i % 2 ? (pos[(i >> 1) * 3 + 1] / 1.6) : pos[(i >> 1) * 3] * 0.8)), 2));
      fin.computeVertexNormals();
      buttress.push(fin.rotateY(-a));
    }
    const limbs = [], tips = [];
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05 + rnd() * 0.3, tip = V(cx + Math.cos(a) * 2.6, 8.8 + rnd() * 0.6, Math.sin(a) * 2.6);
      limbs.push(limb(V(cx * 0.8, 7.6, 0), tip, 0.16, true)); tips.push(tip);
    }
    M.jungTrunk = barkGeometry([trunk(h, 0.6, 0.3, { bend, flare: 2.2, roots: 5, gnarl: 0.1 }), ...buttress, ...surfaceRoots(0.6, 4, 2.0, 0.18), ...limbs], [0.45, 1.0]);
    // the canopy: a rainforest giant's spreads in heavy clusters at the ends of its great limbs, round a mass over the
    // middle, with light falling through between them, not as one flat cushion (seen from the forest floor, the
    // underside is what one looks at). The same 70 cards (the same load), as wide as before
    const cards = new Cards();
    crown(cards, V(cx, 9.6, 0), V(2.0, 1.1, 2.0), 22, 2.1, { outBias: 0.45, ao: [0.47, 1.05] });
    for (const t of tips) { const q = t.clone().lerp(V(cx, t.y, 0), 0.1); crown(cards, V(q.x, q.y + 0.35, q.z), V(1.5, 0.85, 1.5), 8, 2.0, { outBias: 0.45, ao: [0.47, 1.05] }); }
    M.jungCrown = cards.geometry();
    const vines = new Cards();
    curtains(vines, cx, 8.6, 10);
    M.jungVines = vines.geometry();
  }

  // willow: thick leaning trunk, low dome and long hanging curtains
  seed(5);
  {
    const h = 3.0, bend = 0.18, cx = top(h, bend), limbs = [];
    for (let k = 0; k < 5; k++) {
      const a = k * 1.26 + 0.3;
      limbs.push(limb(V(cx * 0.8, 2.4, 0), V(cx + Math.cos(a) * 1.8, 4.2 + rnd() * 0.5, Math.sin(a) * 1.8), 0.15, true));
    }
    M.willowTrunk = barkGeometry([trunk(h, 0.52, 0.3, { bend, flare: 1.6, roots: 4, gnarl: 0.07, wander: 0.03 }), ...surfaceRoots(0.52, 3, 0.9, 0.14), ...limbs], [0.5, 1.0]);
    const dome = new Cards();
    crown(dome, V(cx, 4.4, 0), V(2.5, 1.1, 2.5), 40, 1.4);
    M.willowDome = dome.geometry();
    const cur = new Cards();
    curtains(cur, cx, 4.5, 46, CURTAIN_TAG); // (each willow's own length: vegetation.js)
    M.willowCurtain = cur.geometry();
  }

  // palm: curved ringed trunk, coconuts, arched fronds. The coconuts are six, each told apart (aNut: its middle and its
  // number), so each palm can show its own few of them, at its own size (vegetation.js: none on some, up to six on
  // others); the nuts a lighter sphere each (they were half the trunk's triangles: now fewer in all)
  seed(6);
  {
    const h = 5.4, bend = 0.12, tx = top(h, bend);
    const nuts = [0.2, 1.25, 2.3, 3.4, 4.4, 5.5].map((a, k) => {
      const c = V(tx + Math.cos(a) * (0.2 + (k % 2) * 0.06), h - 0.28 - (k % 3) * 0.09, Math.sin(a) * (0.2 + (k % 2) * 0.06));
      return withNut(new THREE.SphereGeometry(0.15, 6, 4).translate(c.x, c.y, c.z), c, k + 2);
    });
    M.palmTrunk = barkGeometry([
      withNut(trunk(h, 0.27, 0.16, { bend, flare: 1.55, hs: 10, uvU: 1, roots: 9, gnarl: 0.03, wander: 0.02 })), // palms: a tight root boss, no spreading roots
      ...nuts,
    ], [0.6, 1.05]);
    const cards = new Cards();
    fronds(cards, tx, h);
    M.palmFronds = cards.geometry();
    M.palmCrown = { x: tx, y: h }; // (where the fronds spring from: each palm spreads and droops its own way round it, vegetation.js)
  }

  // pōhutukawa (Metrosideros excelsa), New Zealand's Christmas tree, on the coasts: a short thick trunk that splits low
  // into a few great limbs spreading out wide and low, under a broad, flattish dome of dark dense leaves (crimson with
  // flowers in December: textures.js). Wider than it is tall. Trunk 352 triangles and crown 92 cards (an oak's 364 and 95)
  seed(34);
  {
    const h = 1.5, limbs = [], tips = [];
    for (let k = 0; k < 4; k++) {
      const a = k * 1.571 + rnd() * 0.5, from = V(0, h - 0.1, 0), mid = V(Math.cos(a) * 1.3, h + 0.9 + rnd() * 0.4, Math.sin(a) * 1.3);
      const tip = V(Math.cos(a + 0.2) * 2.6, h + 1.6 + rnd() * 0.5, Math.sin(a + 0.2) * 2.6);
      limbs.push(limb(from, mid, 0.21, true), limb(mid, tip, 0.12, true)); tips.push(tip);
    }
    M.pohuTrunk = barkGeometry([trunk(h + 0.3, 0.46, 0.32, { flare: 1.5, seg: 12, hs: 7, roots: 6, gnarl: 0.09, wander: 0.02 }), ...limbs], [0.58, 1.0]);
    const cards = new Cards();
    crown(cards, V(0, 3.75, 0), V(2.9, 1.15, 2.9), 40, 1.6, { ao: [0.45, 1.05] });
    for (const t of tips) crown(cards, V(t.x * 0.9, t.y + 0.45, t.z * 0.9), V(1.4, 0.85, 1.4), 13, 1.46, { ao: [0.47, 1.05] });
    M.pohuCrown = cards.geometry();
  }

  // date palm (Phoenix dactylifera), the oases' own: a straight thick trunk (no lean to speak of), its crown of stiff
  // fronds held up and out, arching only at their ends, and clusters of orange dates hanging under them (the same
  // aNut marks as the coconuts: each palm bears its own few clusters, or none). Trunk 456 triangles, fronds 108
  seed(33);
  {
    const h = 5.8;
    const clusters = [0.5, 2.1, 3.7, 5.2].map((a, k) => {
      const c = V(Math.cos(a) * 0.32, h - 0.55 - (k % 2) * 0.12, Math.sin(a) * 0.32);
      return withNut(new THREE.SphereGeometry(0.17, 6, 4).scale(1, 1.9, 1).translate(c.x, c.y, c.z), c, k + 2);
    });
    const tone = (g, rgb, shade = null) => {
      const p = g.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const k = shade ? shade[0] + (shade[1] - shade[0]) * Math.min(1, p.getY(i) / (h * 0.6)) : 1; c[i * 3] = rgb[0] * k; c[i * 3 + 1] = rgb[1] * k; c[i * 3 + 2] = rgb[2] * k; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
    };
    const stem = withNut(trunk(h, 0.32, 0.27, { bend: 0.01, flare: 1.3, hs: 10, uvU: 1.4, roots: 8, gnarl: 0.05, wander: 0.01 }));
    M.dateTrunk = paintedBark([tone(stem, [1, 0.96, 0.9], [0.62, 1.05]), ...clusters.map((g) => tone(g, [2.1, 1.15, 0.32]))]);
    const cards = new Cards();
    dateFronds(cards, h);
    M.dateFronds = cards.geometry();
  }

  // cabbage tree, tī kōuka (Cordyline australis): a short corky trunk that has forked after flowering into a few stout
  // branches, and those again, each ending in a dense tuft of long narrow sword-shaped leaves held up and out, the old
  // dead ones hanging below as a brown skirt (the strap-leaf picture, vegetation.js). Its bark is the oaks' own
  // (corky grey-brown, a shade of its own each: chunks.js). Trunk some 340 triangles, tufts 42 (seven tufts of three cards: half as much leaf again to draw as a coconut palm's crown;
  // they grow along about a quarter of the shores)
  seed(32);
  {
    const stem = trunk(3.0, 0.25, 0.18, { flare: 1.45, seg: 10, hs: 6, uvU: 1.5, roots: 5, gnarl: 0.07, wander: 0.03 });
    const parts = [stem], tips = [];
    const fork = V(0, 2.92, 0);
    [[0.35, 0.62], [2.45, 0.5], [4.4, 0.7]].forEach(([a, lean], k) => {
      const len = 1.25 + rnd() * 0.35, d = V(Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean));
      const end = fork.clone().addScaledVector(d, len);
      parts.push(limb(fork, end, 0.13, true));
      for (const s of k === 1 ? [-1, 0, 1] : [-1, 1]) { // (each branch forked again: two ways, the middle one three)
        const a2 = a + s * (0.45 + rnd() * 0.25), l2 = lean * 0.7 + 0.12, e2 = end.clone().add(V(Math.cos(a2) * Math.sin(l2), Math.cos(l2), Math.sin(a2) * Math.sin(l2)).multiplyScalar(0.7 + rnd() * 0.3));
        parts.push(limb(end, e2, 0.085, true));
        tips.push(e2);
      }
    });
    M.cabbageTrunk = barkGeometry(parts, [0.62, 1.0]);
    { // its bark a paler, greyer cork than the oaks' brown (the same picture, a cooler, lighter colour on it)
      const c = M.cabbageTrunk.attributes.color;
      for (let i = 0; i < c.count; i++) { const k = c.getX(i); c.setXYZ(i, k * 1.18, k * 1.28, k * 1.46); }
    }
    const cards = new Cards();
    for (const t of tips) tuft(cards, t, 1.58 + rnd() * 0.27); // (the picture's leaves fill some two thirds of it: tufts a metre or so across; a little smaller since the coconut palms took the nikau's shores, so the shores' leaves to draw stay as they were)
    M.cabbageTufts = cards.geometry();
  }

  // harakeke, New Zealand flax: the coasts' clump of strap leaves, a metre or so, fanning up and
  // out from one root mass, a fan in the middle and a ring round it (the cabbage tree's own strap picture and material:
  // no new program). In a coastal chunk it stands where a bush would (chunks.js), in fewer cards than the bush (12 to 26)
  seed(33);
  {
    const cards = new Cards();
    tuft(cards, V(0, 0.2, 0), 1.7); // (the fans set low, their dead skirts in the ground: flax keeps no skirt, as the cabbage tree does)
    for (let k = 0; k < 3; k++) { // (a ring of three: the clump's leaf cards no more ground to cover on screen than a bush)
      const a = (k / 3) * 6.283 + (rnd() - 0.5) * 0.6, r = 0.26 + rnd() * 0.14, size = 1.25 + rnd() * 0.12;
      tuft(cards, V(Math.cos(a) * r, size * 0.12, Math.sin(a) * r), size);
    }
    M.flax = cards.geometry();
  }

  // bush: not one ball but a shrub's few clumps, as a real one grows from several stems: a broad low mass, two side
  // clumps leaning out, a tuft standing higher; each clump lit round its own middle, so the bush reads lumpy, with
  // shade between its clumps. The same 26 cards as the ball it was (the same load), over much the same ground.
  seed(7);
  {
    const cards = new Cards();
    crown(cards, V(0.05, 0.5, 0), V(0.85, 0.5, 0.8), 10, 0.95, { outBias: 0.5, ao: [0.47, 1.05] });
    crown(cards, V(0.5, 0.42, 0.3), V(0.55, 0.4, 0.55), 6, 0.9, { outBias: 0.55, ao: [0.47, 1.05] });
    crown(cards, V(-0.45, 0.38, -0.3), V(0.5, 0.38, 0.5), 5, 0.9, { outBias: 0.55, ao: [0.47, 1.05] });
    crown(cards, V(-0.05, 0.92, -0.1), V(0.42, 0.34, 0.42), 5, 0.85, { outBias: 0.55, ao: [0.52, 1.1] });
    M.bush = cards.geometry();
  }

  // saguaro and rocks stay solid
  // saguaro: one turned trunk (no seam between body and crown) and arms that grow out of it as single bent
  // tubes with a rounded tip, so there are no flat cylinder ends or cracks to catch the light
  const saguaro = new THREE.LatheGeometry([[0, 0], [0.42, 0], [0.41, 0.8], [0.38, 2.2], [0.36, 2.85], [0.33, 3.08], [0.27, 3.27], [0.17, 3.4], [0, 3.45]]
    .map(([r, y]) => new THREE.Vector2(r, y)), 10);
  const arm = (side, y, sc) => {
    const r = 0.19 * sc, x0 = side * 0.2, x1 = side * 0.78 * sc, top = y + 1.15 * sc;
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x0, y - 0.05, 0), new THREE.Vector3(side * 0.55 * sc, y - 0.04, 0),
      new THREE.Vector3(x1, y + 0.1 * sc, 0), new THREE.Vector3(x1 + side * 0.04 * sc, y + 0.45 * sc, 0), new THREE.Vector3(x1 + side * 0.04 * sc, top, 0),
    ]);
    const tip = new THREE.SphereGeometry(r * 1.02, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(x1 + side * 0.04 * sc, top, 0);
    return [new THREE.TubeGeometry(path, 14, r, 8, false), tip];
  };
  M.cactus = faceted([saguaro, ...arm(1, 1.45, 1), ...arm(-1, 1.95, 0.8)], { shade: [0.72, 1.08], crease: 0.9 }); // (smooth round stems: the pleats are drawn by its material)
  { // an old saguaro's foot goes grey-brown and corky where the stem has thickened to wood (the first half-metre or so,
    // ragged at its top edge), and the tips of the stem and the arms are a fresher green where it grows. (Colour only)
    const c = M.cactus.attributes.color, p = M.cactus.attributes.position; let top = 0;
    for (let i = 0; i < p.count; i++) top = Math.max(top, p.getY(i));
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), edge = 0.45 + (vnoise(Math.atan2(z, x) * 2.5 + 3, y * 2) - 0.5) * 0.3;
      const cork = 1 - sstep(edge - 0.12, edge + 0.08, y), fresh = sstep(top - 0.9, top - 0.15, y) * 0.35;
      const L = (c.getX(i) + c.getY(i) + c.getZ(i)) / 3; // (its light and shade; the material is the green, so the tints are against it)
      let r = L, g = L, b = L;
      r += (L * 0.92 - r) * fresh; g += (L * 1.16 - g) * fresh; b += (L * 0.9 - b) * fresh; // (fresher, yellower green)
      r += (L * 1.32 - r) * cork * 0.9; g += (L * 0.7 - g) * cork * 0.9; b += (L * 1.0 - b) * cork * 0.9; // (on its green, a grey-brown)
      c.setXYZ(i, r, g, b);
    }
    // which arm a vertex is of (1 the lower, on +x; 2 the higher, on -x; 0 the stem): a young saguaro has none yet, and
    // grows them only as it gets tall (vegetation.js folds them away by its size)
    const arm = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), out = Math.hypot(x, p.getZ(i)) > 0.425; arm[i] = out && x > 0 && y > 1.2 ? 1 : out && x < 0 && y > 1.7 ? 2 : 0; } // (the stem is 0.41 m round at most up there)
    M.cactus.setAttribute('aArm', new THREE.BufferAttribute(arm, 1));
  }

  // deadwood on the woods' floor: a fallen trunk, bark split and greened with moss along its top, a couple of broken
  // limb stubs, the pale wood showing at its broken ends; and a stump, sawn or snapped, its rings pale on top
  seed(41);
  {
    const mossy = (g, cut) => {
      const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
      for (let i = 0; i < p.count; i++) {
        const ny = n.getY(i), x = p.getX(i), y = p.getY(i), z = p.getZ(i), m = sstep(0.35, 0.8, ny) * (0.55 + 0.45 * (vnoise(x * 1.7, z * 1.7 + y) * 0.5 + 0.5));
        let r = c.getX(i), gg = c.getY(i), b = c.getZ(i);
        r += (0.33 - r) * m; gg += (0.45 - gg) * m; b += (0.2 - b) * m; // (moss)
        if (cut(x, y, z, n.getX(i), ny, n.getZ(i))) { const w = 0.8 + vnoise(x * 6, z * 6) * 0.08; r = 0.78 * w; gg = 0.62 * w; b = 0.42 * w; } // (bare wood)
        c.setXYZ(i, r, gg, b);
      }
      return g;
    };
    const tr = trunk(5.2, 0.36, 0.27, { roots: 0, flare: 1.04, gnarl: 0.05, seg: 9, hs: 5, wander: 0.02 });
    const stubs = [limb(V(0, 2.1, 0), V(0.55, 2.9, 0.2), 0.11), limb(V(0, 3.6, 0), V(-0.5, 4.1, -0.15), 0.08)];
    const log = barkGeometry([tr, ...stubs]).rotateZ(-Math.PI / 2).translate(-2.6, 0.3, 0);
    log.computeVertexNormals();
    M.log = mossy(log, (x, y, z, nx, ny, nz) => Math.abs(nx) > 0.9 && Math.abs(x) > 2.4);
    const st = barkGeometry([trunk(0.75, 0.44, 0.4, { roots: 5, flare: 1.55, gnarl: 0.06, seg: 10, hs: 3 })]);
    st.computeVertexNormals();
    M.stump = mossy(st, (x, y, z, nx, ny) => ny > 0.92 && y > 0.68);
    // the fallen trunk with the stump it broke from beside its foot: one shape, so a wood's floor costs one draw for both
    const base = M.stump.clone().translate(-3.25, -0.12, 0.35);
    M.windfall = mergeGeometries([M.log.clone().toNonIndexed(), base.toNonIndexed()]);
  }
  // driftwood on the beaches: a trunk the sea has carried and stripped, bleached silver-grey, its wood grain drawn out
  // along its length in fine streaks, a wad of worn roots at one end
  seed(47);
  {
    const dw = barkGeometry([trunk(4.4, 0.27, 0.15, { roots: 5, flare: 1.7, gnarl: 0.07, seg: 8, hs: 5, wander: 0.04 }), limb(V(0, 2.6, 0), V(0.45, 3.4, 0.25), 0.07)])
      .rotateZ(-Math.PI / 2).rotateY(0.05).translate(-2.0, 0.22, 0);
    dw.computeVertexNormals();
    const p = dw.attributes.position, c = dw.attributes.color;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, y - 0.22);
      const grain = 0.86 + 0.1 * Math.sin(a * 9 + vnoise(x * 0.8, a) * 3) + vnoise(x * 3, a * 2) * 0.05, low = 0.82 + 0.18 * sstep(0, 0.4, y);
      c.setXYZ(i, 0.8 * grain * low, 0.77 * grain * low, 0.72 * grain * low);
    }
    M.driftwood = dw;
  }
  // a snag: a tree that died standing, its bark long gone, the wood weathered grey and split, the top snapped off
  // and a few broken limbs left (woods and mountainsides keep a few, as real ones do)
  seed(53);
  {
    const parts = [trunk(7.2, 0.3, 0.1, { roots: 4, flare: 1.4, gnarl: 0.08, seg: 8, hs: 7, wander: 0.04 })];
    for (const [y, a, l, r] of [[2.8, 0.4, 1.1, 0.07], [3.9, 2.6, 0.9, 0.06], [4.8, 4.4, 1.2, 0.055], [5.7, 1.5, 0.6, 0.045], [6.3, 3.6, 0.5, 0.035]])
      parts.push(limb(V(0, y, 0), V(Math.cos(a) * l, y + l * 0.35, Math.sin(a) * l), r, true));
    const g = barkGeometry(parts);
    const p = g.attributes.position, c = g.attributes.color;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
      const grain = 0.84 + 0.1 * Math.sin(a * 7 + y * 0.6 + vnoise(y * 0.5, a) * 2) + vnoise(y * 2, a * 3) * 0.05, foot = 0.72 + 0.28 * sstep(0, 1.2, y);
      c.setXYZ(i, 0.62 * grain * foot, 0.58 * grain * foot, 0.53 * grain * foot);
    }
    M.snag = g;
  }
  // mushrooms on the woods' floor: a little clump, each a stem with a cap and gills under it. The broadleaf woods' are
  // brown ceps and pale caps; the fir woods' are fly agarics, red with white flecks
  seed(59);
  const clump = (agaric) => {
    const parts = [];
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4 + rnd() * 0.6, d = i ? 0.12 + rnd() * 0.22 : 0, h = (agaric ? 0.16 : 0.1) + rnd() * 0.1 - i * 0.012, r = (agaric ? 0.09 : 0.075) + rnd() * 0.04 - i * 0.006;
      const x = Math.cos(a) * d, z = Math.sin(a) * d, lean = (rnd() - 0.5) * 0.25;
      parts.push(new THREE.CylinderGeometry(r * 0.32, r * 0.42, h, 6, 1).translate(0, h / 2, 0).rotateZ(lean).translate(x, 0, z));
      const cap = new THREE.SphereGeometry(r, 8, 4, 0, Math.PI * 2, 0, Math.PI * (agaric ? 0.42 : 0.5)).scale(1, agaric ? 0.55 : 0.75, 1).translate(0, h, 0).rotateZ(lean).translate(x, 0, z);
      parts.push(cap, new THREE.CircleGeometry(r * 0.95, 8).rotateX(Math.PI / 2).translate(0, h, 0).rotateZ(lean).translate(x, 0, z)); // (the gills underneath)
    }
    const g = faceted(parts, { shade: [0.9, 1.05] });
    return paint(g, (t, ny, x, y, z) => {
      if (ny < -0.5) return [0.86, 0.8, 0.68]; // gills
      const capY = y > 0.06 && ny > 0.1;
      if (!capY) return [0.9, 0.87, 0.8]; // stems
      if (agaric) { const fleck = hash2(Math.round(x * 90), Math.round(z * 90) + Math.round(y * 90)) > 0.82; return fleck ? [0.95, 0.93, 0.88] : [0.82, 0.13, 0.08]; }
      const v = 0.8 + vnoise(x * 30, z * 30) * 0.1; return x > 0 ? [0.55 * v, 0.36 * v, 0.2 * v] : [0.78 * v, 0.68 * v, 0.52 * v];
    });
  };
  M.mushrooms = clump(false);
  M.agarics = clump(true);
  // water lilies on still lakes and slow rivers: a raft of round pads, each with its notch cut to the middle, overlapping
  // a little, and a white flower or two open among them (lying on the water: chunks.js sets them at its surface)
  seed(61);
  {
    const parts = [], pads = [];
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39 + rnd() * 0.5, d = i ? 0.35 + Math.sqrt(i) * 0.38 : 0, r = 0.22 + rnd() * 0.14, x = Math.cos(a) * d, z = Math.sin(a) * d;
      const notch = 0.5, rot = rnd() * 6.283;
      parts.push(new THREE.CircleGeometry(r, 12, notch / 2, Math.PI * 2 - notch).rotateX(-Math.PI / 2).rotateY(rot).translate(x, 0.004 * i, z));
      pads.push([x, z, r]);
    }
    for (const [x, z] of [[0.3, 0.2], [-0.6, -0.5]]) {
      for (let k = 0; k < 8; k++) parts.push(new THREE.ConeGeometry(0.06, 0.2, 3, 1, true).translate(0, 0.1, 0).rotateZ(0.9 + (k % 2) * 0.35).rotateY(k * 0.785).translate(x, 0.02, z)); // petals
      parts.push(new THREE.SphereGeometry(0.05, 6, 3).translate(x, 0.07, z)); // the yellow heart
    }
    const g = faceted(parts, { shade: [1, 1] });
    M.lilies = paint(g, (t, ny, x, y, z) => {
      const heart = Math.min(Math.hypot(x - 0.3, z - 0.2), Math.hypot(x + 0.6, z + 0.5)) < 0.055 && y > 0.04;
      if (heart) return [0.95, 0.8, 0.25];
      if (y > 0.04) { const blush = 1 - sstep(0.05, 0.12, y); return [0.97, 0.95 - 0.12 * blush, 0.93 - 0.08 * blush]; } // (white petals, blushed pink at their base)
      // each pad its own: most a fresh or deep green, an older one yellowing, a young one still red-bronze; paler and
      // glossy at the middle where the stem holds it, the rim darker and tinged wine-red as real ones curl a little
      const i = Math.max(0, Math.min(pads.length - 1, Math.round(y / 0.004))), [px, pz, pr] = pads[i], d = Math.min(1, Math.hypot(x - px, z - pz) / pr);
      const KIND = [[0.22, 0.42, 0.16], [0.16, 0.34, 0.13], [0.24, 0.44, 0.17], [0.38, 0.42, 0.17], [0.2, 0.38, 0.15], [0.36, 0.22, 0.14], [0.21, 0.4, 0.15], [0.18, 0.36, 0.14], [0.26, 0.43, 0.16]];
      const [kr, kg, kb] = KIND[i % KIND.length], v = (0.85 + vnoise(x * 6, z * 6) * 0.15) * (1.12 - 0.22 * d), rim = sstep(0.75, 1, d) * 0.35;
      return [(kr + (0.42 - kr) * rim) * v, (kg + (0.16 - kg) * rim) * v, (kb + (0.14 - kb) * rim) * v];
    });
    { // which corners are a flower's petals (and its heart): they close by night and open by day (vegetation.js)
      const p = M.lilies.attributes.position, a = new Float32Array(p.count);
      for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); if (y > 0.034 && Math.min(Math.hypot(x - 0.3, z - 0.2), Math.hypot(x + 0.6, z + 0.5)) < 0.3) a[k] = 1; } // (above the topmost pad, at 0.032)
      M.lilies.setAttribute('aPetal', new THREE.BufferAttribute(a, 1));
    }
  }
  M.rock = weathered(faceted([new THREE.DodecahedronGeometry(1, 2)], { jitter: 0.07, shade: [0.55, 1.08], moss: 0.85, seed: 6, broken: true }), 6);
  M.boulder = weathered(faceted([new THREE.DodecahedronGeometry(1, 2)], { jitter: 0.07, shade: [0.6, 1.08], seed: 9, broken: true }), 9); // bare (desert, snow)

  // fern: a low rosette of arching fronds
  seed(8);
  {
    const cards = new Cards();
    for (let k = 0; k < 11; k++) frondStrip(cards, (k / 11) * 6.283 + rnd() * 0.4, 1.1 * (0.8 + rnd() * 0.4), 0.9 + rnd() * 0.3, 1.15, 0.24);
    M.fern = cards.geometry();
  }
  // big tropical leaves (banana / elephant ear) rising on long stems and bending out
  seed(9);
  {
    const cards = new Cards(), UVL = 6;
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * 6.283 + rnd() * 0.5, dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx;
      const L = 1.7 + rnd() * 0.8, W = 0.45 + rnd() * 0.15;
      const at = (t) => V(dx * (0.1 + L * 0.75 * Math.pow(t, 1.4)), L * (1.05 * t - 0.45 * t * t), dz * (0.1 + L * 0.75 * Math.pow(t, 1.4)));
      for (let i = 0; i < UVL; i++) {
        const t0 = i / UVL, t1 = (i + 1) / UVL, p0 = at(t0), p1 = at(t1), n = V(dx * 0.2, 1, dz * 0.2).normalize();
        cards.quad(p0.clone().add(V(-sx * W, 0, -sz * W)), p0.clone().add(V(sx * W, 0, sz * W)), p1.clone().add(V(sx * W, 0, sz * W)), p1.clone().add(V(-sx * W, 0, -sz * W)),
          [[0, t0], [1, t0], [1, t1], [0, t1]], [n, n, n, n], [0.45 + 0.6 * t0, 0.45 + 0.6 * t0, 0.45 + 0.6 * t1, 0.45 + 0.6 * t1]);
      }
    }
    M.bigleaf = cards.geometry();
  }

  // sea stack / crag: a weathered pillar of stacked drums with a mossy, grassy crown
  seed(10);
  {
    const parts = [];
    let y = 0, r = 1.6;
    for (let i = 0; i < 4; i++) {
      const hh = 2.3 + rnd() * 1.3, r1 = r * (0.72 + rnd() * 0.3);
      parts.push(new THREE.CylinderGeometry(r1, r, hh, 9, 2).translate((rnd() - 0.5) * 0.5, y + hh / 2, (rnd() - 0.5) * 0.5));
      y += hh * 0.9; r = r1;
    }
    parts.push(new THREE.SphereGeometry(r * 1.3, 10, 5).scale(1, 0.5, 1).translate(0, y, 0));
    parts.push(new THREE.SphereGeometry(1.25, 8, 4).scale(1, 0.6, 1).translate(1.2, 4.6, 0.3)); // a mossy ledge
  }
  {
    // a granite tor, as on the shoulders of hills: rounded slabs of grey stone piled on a bedrock knoll, split by
    // upright joints and worn smooth at the corners, moss and grass on the ledges and the top
    const slabs = [[0, 0.6, 0, 2.6, 1.0, 2.1, 0.7], [-0.3, 2.15, 0.15, 1.9, 0.72, 1.6, 0.55], [0.35, 3.3, -0.1, 1.45, 0.62, 1.25, 0.5], [-0.1, 4.35, 0.1, 1.2, 0.52, 1.0, 0.45], [1.9, 1.75, -0.6, 0.95, 0.62, 0.9, 0.45]];
    const tor = (x, y, z) => {
      let d = Infinity;
      for (const [bx, by, bz, hx, hy, hz, r] of slabs) d = smin(d, roundBox(x, y, z, [bx, by, bz], [hx, hy, hz], r), 0.08);
      d = smax(d, -roundBox(x, y, z, [0.55, 2.5, 0], [0.06, 3, 3], 0.03), 0.1); // (an upright joint)
      d = smax(d, -roundBox(x, y, z, [-0.9, 1.2, 0], [3, 3, 0.05], 0.03), 0.1);
      d -= vnoise(x * 1.2 + 9, y * 1.1 + z * 1.2) * 0.09 + vnoise(x * 3.5, y * 3 - z * 3.5) * 0.04; // (rough grain)
      d = Math.min(d, ellipsoid(x, y, z, [2.4, 0.2, 1.5], [0.7, 0.45, 0.6]) - vnoise(x * 2, z * 2) * 0.06, ellipsoid(x, y, z, [-2.2, 0.1, -1.4], [0.55, 0.35, 0.5])); // boulders at its foot
      return smax(d, -0.5 - y, 0.1);
    };
    // granite as it weathers on an open hill: pale grey with its speckle (the dark mica, the pale feldspar), crusts of
    // pale green and orange lichen on the faces that get the sun and rain, dark streaks where water runs down from the
    // top. (Colour only: the same triangles.)
    const torPaint = (t, ny, x, y, z) => {
      const [r, g, b] = mossyStone(t * 0.75, ny * 0.8, x, y, z), k = 1.1 + vnoise(x * 0.8, z * 0.8 + y) * 0.06; // (granite: a paler grey than the woods' stones, moss only in the hollows of its top)
      let R = r * k, G = g * k, B = b * k * 1.03;
      const speck = (hash3(Math.round(x * 9), Math.round(y * 9), Math.round(z * 9)) - 0.5) * 0.08; // (the grain of the stone)
      R += speck; G += speck; B += speck;
      const open = sstep(-0.3, 0.5, ny) * sstep(0.15, 0.4, t), patch = sstep(0.56, 0.68, vnoise(x * 1.1 + 7, y * 1.1 + z * 1.1));
      const orange = open * patch * sstep(0.38, 0.46, vnoise(x * 0.9 + 20, y * 0.9 - z * 0.9)); // (the orange kind in fewer places)
      const pale = open * patch * (1 - orange);
      R += (0.62 - R) * pale * 0.55; G += (0.66 - G) * pale * 0.55; B += (0.52 - B) * pale * 0.55; // pale green-grey lichen
      R += (0.76 - R) * orange * 0.7; G += (0.5 - G) * orange * 0.7; B += (0.2 - B) * orange * 0.7; // orange lichen
      const run = (1 - sstep(0.3, 0.75, Math.abs(ny))) * sstep(0.58, 0.7, vnoise(x * 2.4 + z * 2.4, y * 0.2)), dk = 1 - 0.28 * run; // (where rain runs down the steep faces)
      return [R * dk, G * dk, B * dk];
    };
    M.crag = paint(faceted([sculpted(tor, [-3.2, -0.7, -2.6], [3.2, 5.3, 2.6], 0.3)], { jitter: 0.04, crease: 0.9, seed: 10 }), torPaint);
    // (and a coarser one for far chunks: vegetation.js liteParts)
    M.cragLite = paint(faceted([sculpted(tor, [-3.2, -0.7, -2.6], [3.2, 5.3, 2.6], 0.48)], { jitter: 0.04, crease: 0.9, seed: 10 }), torPaint);
  }

  // desert: banded red boulder, bones, and a buried stone head
  M.redrock = paint(faceted([new THREE.DodecahedronGeometry(1, 2)], { jitter: 0.08, seed: 11, broken: true }), (t, ny, x, y, z) => {
    const [r, g, b] = sandstone(x, y * 1.3, z, ny), k = 0.6, R = r * k + 0.7 * (1 - k), G = g * k + 0.4 * (1 - k), B = b * k + 0.27 * (1 - k);
    // as desert boulders weather: the faces turned up to sun and dew wear a dark brown patina (rock varnish), in patches;
    // low down, where the blown sand scours it, the stone is paler and fresh (beds softer than they were: one stone, not stripes)
    const pat = sstep(0.0, 0.6, ny) * (0.25 + 0.5 * vnoise(x * 2.3 + 9, z * 2.3 + y * 2)), scour = (1 - sstep(0.12, 0.35, t)) * 0.18;
    return [R + (0.3 - R) * pat + (0.86 - R) * scour, G + (0.18 - G) * pat + (0.66 - G) * scour, B + (0.12 - B) * pat + (0.5 - B) * scour];
  });
  seed(12); // (the rock towers stood here: gone, jehoon Dec 25 "바위탑 없애줘"; the seed kept so the models after stay as they were)
  {
    // the bones of something enormous, long dead, half buried in a dune: its great ribs arching out of the sand in a row
  // (each one a curve that thickens toward the spine), the spine's knuckles showing along the top, a tusk or a jaw
  // fallen beside them (a landmark: chunks.js places one now and then)
  {
    // Real bone that has lain out for years: each rib a flattened blade (thin across, broad along the body), smooth but
    // for the grain that runs along it and a few splits; bleached ivory where the sun takes it, yellowed and stained
    // ochre lower down, darkest in a damp band where it goes into the sand; the knuckles and the tusk pitted.
    const bone = [];
    const blade = (tube, segs, rad, wide, thin, seed) => { // squash each ring about its own centre, and ripple it a little
      const tp = tube.attributes.position, ring = rad + 1, c = new THREE.Vector3();
      for (let a = 0; a <= segs; a++) {
        c.set(0, 0, 0); for (let b = 0; b < ring; b++) c.add(new THREE.Vector3().fromBufferAttribute(tp, a * ring + b)); c.divideScalar(ring);
        const u = a / segs, taper = 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.15)); // (thin at the free ends)
        for (let b = 0; b < ring; b++) {
          const k = a * ring + b, dx = tp.getX(k) - c.x, dy = tp.getY(k) - c.y, dz = tp.getZ(k) - c.z;
          const bump = 1 + (vnoise(u * 9 + seed, b * 0.9) - 0.5) * 0.12 + (b % 2 ? 0.03 : -0.03) * Math.sin(u * 40 + seed); // (the grain along it)
          tp.setXYZ(k, c.x + dx * thin * taper * bump, c.y + dy * thin * taper * bump, c.z + dz * wide * taper * bump);
        }
      }
      return tube;
    };
    for (let i = 0; i < 7; i++) {
      const r = 6.2 - Math.abs(i - 2.5) * 0.55, a0 = 0.15, a1 = Math.PI * 0.92;
      const pts = []; for (let k = 0; k <= 8; k++) { const a = a0 + (a1 - a0) * (k / 8); pts.push(new THREE.Vector3(Math.cos(a) * r * 0.9, Math.sin(a) * r - 1.6 + Math.sin(k * 1.3 + i) * 0.08, 0)); }
      const tube = blade(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.3, 7), 22, 7, 1.35, 0.72, i * 3.1);
      bone.push(tube.rotateY(0.18 + i * 0.03).translate(0, 0, i * 2.3 - 7));
    }
    for (let i = 0; i < 9; i++) bone.push(new THREE.DodecahedronGeometry(0.62, 1).scale(1, 0.8, 1.2).translate(0.15 * Math.sin(i), 4.4 - Math.abs(i - 4) * 0.28, i * 1.85 - 8.2)); // the spine's knuckles
    bone.push(blade(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(7, -0.3, -9), new THREE.Vector3(9.5, 1.2, -10.5), new THREE.Vector3(12, 3.2, -10.2)]), 14, 0.36, 8), 14, 8, 1, 1, 7)); // a tusk
    const boneColour = (t, ny, x, y, z) => {
      const grain = vnoise(x * 0.9 + z * 0.3, y * 3.2 + z * 0.9) - 0.5; // (streaks along the bone)
      const split = 1 - sstep(0.012, 0.05, Math.abs(vnoise(x * 0.45 + 3, y * 1.6 + z * 0.45) - 0.5)); // (a few long cracks)
      const pit = sstep(0.72, 0.86, vnoise(x * 5.3, y * 5.3 + z * 5.3)); // (pores, worn into the knuckles and ends)
      const sun = sstep(-0.2, 0.8, ny), stain = 1 - sstep(0.3, 2.2, y + (vnoise(x * 0.7, z * 0.7) - 0.5) * 0.9), damp = 1 - sstep(-0.1, 0.45, y);
      let r = 0.86 + 0.06 * sun + grain * 0.13, g = 0.82 + 0.05 * sun + grain * 0.12, b = 0.7 + 0.04 * sun + grain * 0.09; // bleached ivory
      r += (0.66 - r) * stain * 0.8; g += (0.53 - g) * stain * 0.8; b += (0.36 - b) * stain * 0.8; // yellowed, sand-stained low down
      r += (0.48 - r) * damp * 0.7; g += (0.39 - g) * damp * 0.7; b += (0.28 - b) * damp * 0.7; // darker where it meets the sand
      const dk = 1 - 0.5 * split - 0.28 * pit;
      return [r * dk, g * dk, b * dk];
    };
    M.giantbones = paint(faceted(bone, { jitter: 0.015, crease: 0.55, seed: 5 }), boneColour);
  }
  // the bones of a long-dead beast half sunk in the sand: a horned skull resting on its jaw a little apart, the
    // spine a line of knuckled vertebrae, the ribs arching out of the sand and down into it again, a leg bone thrown
    // aside (bleached, with the eye sockets and the nose dark)
    const bone = [], X = new THREE.Vector3();
    const cran = new THREE.SphereGeometry(0.2, 8, 5).scale(1.15, 0.9, 1).translate(1.15, 0.16, 0.25);
    const snout = new THREE.CylinderGeometry(0.07, 0.13, 0.42, 7, 1).rotateZ(Math.PI / 2).translate(1.47, 0.1, 0.25);
    bone.push(cran, snout);
    for (const sd of [-1, 1]) { // the horns: a sweep out and up, thinning to a point
      const pts = [0, 0.33, 0.66, 1].map((t) => X.set(1.12, 0.26 + 0.18 * t * t, 0.25 + sd * (0.18 + 0.45 * t)).clone().add(new THREE.Vector3(-0.12 * t, 0, 0)));
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 5, 0.04, 4), tp = tube.attributes.position;
      for (let k = 0; k < tp.count; k++) { const t = Math.min(1, Math.abs(tp.getZ(k) - 0.25) / 0.63), c = pts[0].clone().lerp(pts[3], t); /* (thinning to a point) */ tp.setXYZ(k, c.x + (tp.getX(k) - c.x) * (1 - 0.8 * t), tp.getY(k) + (c.y - tp.getY(k)) * 0.8 * t * 0 + 0, tp.getZ(k)); }
      bone.push(tube);
    }
    for (let i = 0; i < 9; i++) bone.push(new THREE.BoxGeometry(0.1, 0.07, 0.09).rotateY(i * 0.07).translate(0.62 - i * 0.17, 0.04 + 0.02 * Math.sin(i), 0.02 * i)); // vertebrae
    for (let i = 0; i < 7; i++) { // ribs arching out of the sand and back into it
      const r = 0.36 - Math.abs(i - 2.5) * 0.025;
      bone.push(new THREE.TorusGeometry(r, 0.02, 3, 7, Math.PI * 0.85).rotateY(Math.PI / 2).rotateZ(0.12).translate(0.45 - i * 0.15, -0.08, 0.02 * i));
    }
    bone.push(new THREE.CylinderGeometry(0.035, 0.045, 0.75, 6).rotateZ(1.45).rotateY(0.6).translate(-0.9, 0.03, 0.5)); // a leg bone
    bone.push(new THREE.SphereGeometry(0.06, 5, 4).translate(-0.6, 0.03, 0.62), new THREE.SphereGeometry(0.06, 5, 4).translate(-1.2, 0.03, 0.38)); // (its knuckles)
    M.bones = paint(faceted(bone, { jitter: 0.004 }), (t, ny, x, y, z) => {
      const socket = Math.abs(x - 1.3) < 0.07 && Math.abs(y - 0.2) < 0.07 && Math.abs(Math.abs(z - 0.25) - 0.12) < 0.06; // (the eye sockets)
      if (socket) return [0.35, 0.3, 0.24];
      const v = 0.9 + vnoise(x * 9, z * 9 + y) * 0.06 + t * 0.05;
      return [0.9 * v, 0.86 * v, 0.76 * v];
    });
  }
  {
    // a colossal head half sunk in the sand, gazing at the horizon
    const head = (x, y, z) => {
      let d = ellipsoid(x, y, z, [0, 3.3, 0], [2.05, 2.9, 2.15]);
      d = smin(d, ellipsoid(x, y, z, [0, 1.6, 0.45], [1.55, 1.5, 1.6]), 0.7); // jaw
      d = smin(d, ellipsoid(x, y, z, [0, 3.95, 1.55], [1.75, 0.38, 0.62]), 0.45); // brow
      d = smin(d, cone(x, y, z, [0, 3.65, 2.0], [0, 2.55, 2.45], 0.22, 0.42), 0.3); // nose
      for (const s of [-1, 1]) {
        d = smax(d, -ellipsoid(x, y, z, [s * 0.78, 3.42, 2.05], [0.52, 0.3, 0.42]), 0.18); // eye sockets
        d = smin(d, ellipsoid(x, y, z, [s * 0.75, 3.38, 1.82], [0.34, 0.2, 0.25]), 0.1); // lids
      }
      d = smin(d, ellipsoid(x, y, z, [0, 1.86, 1.86], [0.78, 0.26, 0.3]), 0.18); // lips
      d = smax(d, -roundBox(x, y, z, [0, 1.84, 2.18], [0.62, 0.035, 0.3], 0.03), 0.05); // mouth line
      return smax(d, -0.2 - y, 0.1);
    };
    const g = sculpted(head, [-2.8, -0.4, -2.6], [2.8, 6.6, 3.1], 0.15);
    M.stonehead = paint(faceted([g.rotateZ(0.12).rotateX(-0.08)], { jitter: 0.03 }), (t, ny, x, y, z) => {
      // a carved head left to the desert for ages (colour only): dark desert varnish run down its cheeks from the brow,
      // its foot scoured pale by the blowing sand, and sand lying drifted in what faces the sky (brow, eye sockets, top)
      const [r, g, b] = sandstone(x, y * 1.4, z, ny).map((v) => v * 0.95);
      const run = (1 - sstep(0.35, 0.8, Math.abs(ny))) * sstep(0.56, 0.7, vnoise(Math.atan2(z, x) * 7 + 3, y * 0.25)) * sstep(0.25, 0.55, t), dk = 1 - 0.32 * run;
      const scour = (1 - sstep(0.08, 0.3, t)) * 0.35, drift = sstep(0.55, 0.85, ny) * sstep(0.45, 0.6, vnoise(x * 1.5 + 4, z * 1.5 - 2) * 0.5 + 0.5 + 0.1) * 0.7;
      let R = r * dk, G = g * dk, B = b * dk;
      R += (0.86 - R) * scour; G += (0.68 - G) * scour; B += (0.5 - B) * scour;
      R += (0.9 - R) * drift; G += (0.7 - G) * drift; B += (0.45 - B) * drift; // (the dunes' own sand)
      return [R, G, B];
    });
  }

  return M;
}
