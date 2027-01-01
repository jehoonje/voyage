// Felling and regrowing trees. Trees are instances inside chunk InstancedMeshes;
// a tree record knows its meshes and instance index, so it can be posed alone.
import * as THREE from 'three';
import { FW } from './farWoodAt.js';

/** trees of one kind still differ in height: a per-tree vertical stretch */
// (the palms more than the rest: a coconut palm may be a short stout one or a tall slender one, half as tall again)
const STRETCH = { palm: [0.74, 0.74], cabbage: [0.82, 0.42], datepalm: [0.8, 0.5] }; // [least, span]
export const treeStretch = (rr, t) => { const u = (rr * 7.31) % 1, s = STRETCH[t]; return s ? s[0] + s[1] * u : 0.84 + 0.34 * u; };
/** and in girth: each tree a little stouter or slimmer than the next, trunk and crown together (an old wide oak beside a
 *  narrow young one; a stout palm beside a slim one), from another of its own numbers so tall trees are not all thin */
const GIRTH = { palm: [0.8, 0.45], cabbage: [0.84, 0.4], datepalm: [0.86, 0.34] }; // [least, span]
export const treeGirth = (rr, t) => { const u = (rr * 9.83) % 1, s = GIRTH[t]; return s ? s[0] + s[1] * u : 0.87 + 0.28 * u; };
export const CHOPPABLE = new Set(['pine', 'spire', 'snowpine', 'broad', 'jungle', 'palm', 'cabbage', 'datepalm', 'pohutukawa', 'birch', 'willow']);
export const RESPAWN_MS = 45000;
const GROW_MS = 2500;

/** tree key → time (performance.now ms) at which it grows back */
export const felled = new Map();

const d = new THREE.Object3D(), qFall = new THREE.Quaternion(), qYaw = new THREE.Quaternion(), qLean = new THREE.Quaternion();
const leanAxis = new THREE.Vector3();

/** q: a tree's turn about its own trunk (rr), then leaning lean radians toward the heading dir (a palm leans toward the
 *  sea: chunks.js); the same for a tree as it is set out and as it falls or grows back here */
export function treeTurn(q, rr, lean = 0, dir = 0) {
  q.setFromAxisAngle(UP, rr * 6.283);
  if (!lean) return q;
  leanAxis.set(Math.sin(dir), 0, -Math.cos(dir));
  return q.premultiply(qLean.setFromAxisAngle(leanAxis, lean));
}
const axis = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** fall: radians toward (dx,dz); grow: 0..1 scale factor */
export function poseTree(t, fall = 0, dx = 0, dz = 1, grow = 1) {
  axis.set(dz, 0, -dx).normalize();
  qFall.setFromAxisAngle(axis, fall);
  treeTurn(qYaw, t.rr, t.lean || 0, t.leanDir || 0);
  d.position.set(t.x, t.y, t.z);
  d.quaternion.copy(qFall).multiply(qYaw);
  const g = t.sc * Math.max(grow, 0.0001);
  const w = g * treeGirth(t.rr, t.type);
  d.scale.set(w, g * treeStretch(t.rr, t.type), w);
  d.updateMatrix();
  for (const m of t.meshes) {
    m.setMatrixAt(t.idx, d.matrix);
    m.instanceMatrix.needsUpdate = true;
  }
}

/** set a tree's see-through amount (1 = solid) on all its parts */
export function fadeTree(t, f) {
  for (const m of t.meshes) {
    const a = m.geometry.attributes.aFade;
    if (!a) continue;
    a.setX(t.idx, f);
    a.needsUpdate = true;
  }
}

/** screen-door dissolve driven by the per-instance aFade attribute */
export function addFade(mat) {
  const prev = mat.onBeforeCompile, own = mat.userData.pictured = { value: 0 }; // (1: its trees have pictures far off, farWood.js: there it gives way to them)
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFade; varying float vFade; uniform vec4 uFarAt; uniform vec2 uFarOut; uniform float uFarOwn;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vFade = aFade;
#ifdef USE_INSTANCING
if (uFarOwn * uFarAt.w > .5) { vec2 fw = instanceMatrix[3].xz; if (distance(fw, uFarAt.xy) < uFarAt.z) vFade *= 1. - smoothstep(uFarOut.x, uFarOut.y, distance(instanceMatrix[3].xyz, cameraPosition)); } // (how far off it is, height and all: from up in the air the woods right under are their pictures too)
#endif`);
    sh.uniforms.uFarAt = FW.at; sh.uniforms.uFarOut = FW.how; sh.uniforms.uFarOwn = own;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  if (vFade < .999) {
    float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    if (n > vFade) discard;
  }`);
  };
}

const easeOutBack = (x) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);

const SEE_THROUGH = 0.28;

export function createForestry(chunks) {
  const growing = [];
  const faded = new Map(); // tree → current fade
  const hits = new Set();
  return {
    /** dissolve trees between head (a) and camera (b) */
    occlude(dt, ax, ay, az, bx, by, bz) {
      chunks.treesOnSegment(ax, ay, az, bx, by, bz, hits);
      for (const t of hits) if (!faded.has(t)) faded.set(t, 1);
      const k = Math.min(1, dt * 6);
      for (const [t, f] of faded) {
        const target = hits.has(t) ? SEE_THROUGH : 1;
        const nf = f + (target - f) * k;
        if (target === 1 && nf > 0.99) { fadeTree(t, 1); faded.delete(t); continue; }
        faded.set(t, nf);
        fadeTree(t, nf);
      }
    },
    update(now) {
      for (const [key, at] of felled) {
        if (now < at) continue;
        felled.delete(key);
        const t = chunks.treeAt(key);
        if (t) growing.push({ t, start: now });
      }
      for (let i = growing.length - 1; i >= 0; i--) {
        const g = growing[i], k = Math.min(1, (now - g.start) / GROW_MS);
        poseTree(g.t, 0, 0, 1, easeOutBack(k));
        if (k >= 1) { g.t.hidden = false; growing.splice(i, 1); }
      }
    },
  };
}
