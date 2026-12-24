// The fish: the schools' in the sea (seaLife.js), the small ones of rivers and shallows (fish.js), those on the rod and on
// the museum's wall (fishing.js, museum.js). Drawn and painted by tools/sea/fish.mjs and packed in one file, fetched the
// first time one is wanted, never before. Each in three measures of detail, one unit long, nose at -X, back up +Y.
import * as THREE from 'three';
import { gltfLoader } from './glb.js';
import { sculpted } from './seaModels.js';
import { swimMaterial } from './seaSwim.js';

export const FISH_FILE = 'assets/models/sea-fish.glb';
export const MADE_FISH = ['sardine', 'amberjack', 'butterflyfish', 'moorishIdol', 'rockbream', 'barracuda', 'tuna', 'sunfish', 'parrotfish', 'wrasse', 'angelfish', 'grouper',
  'minnow', 'tang', 'clown', 'snapper', 'sunny', 'piranha', 'char', 'carp', 'moonfin', 'eel'];
const made = new Map(), waiting = []; let state = 'idle';

/** takes them out of the file */
export function takeFish(scene) {
  for (const k of MADE_FISH) { const n = scene.getObjectByName(k), b = n && sculpted(n); if (b) made.set(k, { ...b, shine: b.info.shine || 0 }); }
  state = 'ready'; while (waiting.length) waiting.shift()();
}
export function wantFish() {
  if (state !== 'idle') return;
  state = 'loading';
  gltfLoader().load(FISH_FILE, (g) => takeFish(g.scene), undefined, (e) => { state = 'failed'; console.warn('[fish] models failed to load', e); });
}
/** the fish, or null while they are on their way: { parts: [{ geometry, material }], lods: [near, further, far], shine, box } */
export function fishMade(kind) { if (state === 'idle') wantFish(); return made.get(kind) || null; }
export function whenFish(fn) { if (state === 'ready') fn(); else { waiting.push(fn); wantFish(); } }

/** the look of a kind's skin in the water, for swimMaterial */
export const fishLook = (b, k = 5.4) => ({ rig: true, fins: true, k, rim: 0.6, min: 0.26, shine: b.shine > 20 ? b.shine : 0, gloss: 0x46545a });

const RIBBONS = ['aSwim'];
/** a crowd of one kind, near ones finer: put(x, y, z, roll, yaw, pitch, size, moment, bend, vigour, haste, level) between begin() and end() */
export function fishCrowd(b, caps, amp, k) {
  const m = swimMaterial(b.parts[0].material, 'lateral', { uSwimA: { value: amp } }, true, fishLook(b, k)), d = new THREE.Object3D(); d.rotation.order = 'YZX';
  const levels = b.lods.map((g0, i) => {
    const g = new THREE.BufferGeometry(); for (const n in g0.attributes) g.setAttribute(n, g0.attributes[n]); g.setIndex(g0.index); // (the shapes shared, each crowd's own moments beside them)
    const a = new THREE.InstancedBufferAttribute(new Float32Array(caps[i] * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(RIBBONS[0], a);
    const im = new THREE.InstancedMesh(g, m, caps[i]); im.count = 0; im.visible = false; im.frustumCulled = false; im.castShadow = im.receiveShadow = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return im;
  });
  return {
    levels, material: m,
    begin() { for (const im of levels) im.count = 0; },
    put(x, y, z, roll, yaw, pitch, size, moment, bend, vigour, haste, level) {
      let im = levels[level]; while (im && im.count >= im.instanceMatrix.count) im = levels[++level]; if (!im) return false; // (no room among the fine ones: a plainer one)
      d.position.set(x, y, z); d.rotation.set(roll, yaw + Math.PI / 2, -pitch); d.scale.setScalar(size); d.updateMatrix();
      const i = im.count++; im.setMatrixAt(i, d.matrix); im.geometry.attributes.aSwim.setXYZW(i, moment, bend, vigour, haste); return true;
    },
    end() { for (const im of levels) { im.visible = im.count > 0; if (!im.visible) continue; for (const a of [im.instanceMatrix, im.geometry.attributes.aSwim]) { a.clearUpdateRanges(); a.addUpdateRange(0, im.count * a.itemSize); a.needsUpdate = true; } } },
  };
}
/** what makes one fish of a crowd swim as it does: from its pace, how it turns and how it hurries; f keeps its moment, bend and vigour.
 *  A small fish does not beat all the while: a burst of strokes, then it slides on with its fins out */
export function stroke(f, dt, speed, turn, len, haste, W = {}) {
  if (f.mo === undefined) { f.mo = Math.random() * 9; f.bn = 0; f.vg = 0.6; f.hs = 0; f.sd = Math.random() * 9; }
  f.sd += dt; const up = speed - (f.sp0 ?? speed); f.sp0 = speed;
  const lazy = haste ? 1 : 0.45 + 0.55 * Math.min(1, Math.max(0, 0.6 + 1.5 * Math.sin(f.sd * (W.pulse || 1.9)))), push = Math.min(0.7, Math.max(0, up / Math.max(dt, 1e-3) * 0.25)), k = Math.min(1, dt * 7);
  f.mo += dt * Math.min(W.top || 7, Math.max(0.7, speed / (len * (W.stride || 0.7)))) * (0.4 + 0.6 * lazy + push);
  f.vg += (Math.min(1.7, (W.still ?? 0.35) + (1 - (W.still ?? 0.35)) * lazy * Math.min(1, speed / (len * 2.2)) + push + haste * 0.45) - f.vg) * k;
  f.bn += (Math.max(-1.1, Math.min(1.1, turn * len / Math.max(speed, len * 0.7))) - f.bn) * k; f.hs += (Math.min(1, haste + push * 0.8) - f.hs) * k;
  if (f.mo > 4096) f.mo -= 4096;
}

/** one fish to hold, hang or mount: a mesh at once, its body there as soon as it has come. Head toward +Z, as the rod and the wall have it. glow: its own light */
export function fishFigure(kind, glow = 0) {
  const box = new THREE.BufferGeometry(); box.boundingBox = new THREE.Box3(new THREE.Vector3(-0.08, -0.2, -0.5), new THREE.Vector3(0.08, 0.2, 0.5));
  const u = { uSwimT: { value: 0 }, uSwimA: { value: 0 }, uBody: { value: new THREE.Vector4() } }, mesh = new THREE.Mesh(box, new THREE.MeshLambertMaterial({ emissive: glow })), first = mesh.material; mesh.userData.swim = u;
  const fill = () => {
    const b = made.get(kind); if (!b) return; const g = b.lods[0].clone(); g.rotateY(Math.PI / 2); g.computeBoundingBox(); g.computeBoundingSphere(); mesh.geometry = g;
    const m = swimMaterial(b.parts[0].material, 'lateral', u, false, { ...fishLook(b), turned: true }); if (glow) m.emissive.setHex(glow); if (mesh.material === first) mesh.material = m;
  };
  if (state === 'ready') fill(); else waiting.push(fill);
  return mesh;
}
