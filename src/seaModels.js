// The sea's animals and corals, fetched the first time the sea is near, never before: most animals are sculpted here
// (tools/sea, each in three measures of detail); a few and the corals are scans (tools/sea-models.mjs packed them from
// forbiddenlink/ocean-simulator's models; credits in public/assets/LICENSES.md).
//
// Each animal comes out as parts (geometry + material) in its own space, baked: nose at -X, back up +Y, centred, one
// unit long nose to tail (seaLife.js sizes them). Each coral: up +Y, its base at y = 0, its largest side one unit.
// The sculpted ones come so already, painted as they are to be seen, with their limbs told apart (_rig: seaSwim.js).
// The scans' materials turn into the game's matte Lambert, keeping their photo texture.
import * as THREE from 'three';
import { gltfLoader } from './glb.js';

export const SEA_FILES = { animals: 'assets/models/sea-animals.glb', life: 'assets/models/sea-life.glb', reef: 'assets/models/sea-reef.glb' };
/** what each file holds */
export const ANIMAL_KEYS = ['greatWhite', 'shark', 'dolphin', 'ray', 'turtle', 'octopus', 'squid', 'cuttlefish', 'moray', 'seacucumber', 'lobster', 'hermitcrab', 'anglerfish', 'pufferfish'];
export const LIFE_KEYS = ['whale', 'seahorse', 'cowfish', 'nudibranch', 'nautilus'];
export const REEF_KEYS = ['brainRose', 'brainPlatygyra', 'staghorn', 'elkhorn', 'organPipe', 'barrelSponge', 'tubeSponge', 'tridacna', 'pocillopora'];

function lambert(m) {
  const l = new THREE.MeshLambertMaterial({
    map: m.map || null, color: m.color ? m.color.clone() : new THREE.Color(0xffffff), side: m.side || THREE.FrontSide,
    transparent: !!m.transparent, opacity: m.opacity === undefined ? 1 : m.opacity, alphaTest: m.alphaTest || 0,
  });
  if (l.map) l.map.anisotropy = 2;
  l.name = m.name || '';
  return l;
}

/** one named node's meshes, baked into its own space and fitted (kind: 'animal' | 'coral') */
export function bake(node, kind) {
  node.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(node.matrixWorld).invert();
  const parts = [], box = new THREE.Box3();
  node.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    // the meshopt-packed attributes come quantized: back to plain floats for the shaders that bend them
    for (const name of ['normal', 'uv']) {
      const a = g.getAttribute(name);
      if (a && (a.normalized || !(a.array instanceof Float32Array))) {
        const f = new Float32Array(a.count * a.itemSize);
        for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
        g.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize));
      }
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    g.computeBoundingBox(); box.union(g.boundingBox);
    const mats = Array.isArray(o.material) ? o.material.map(lambert) : lambert(o.material);
    parts.push({ geometry: g, material: mats });
  });
  if (!parts.length) return null;
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const m = new THREE.Matrix4();
  if (kind === 'animal') { const s = 1 / Math.max(1e-6, size.x); m.makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)); }
  else { const s = 1 / Math.max(1e-6, size.x, size.y, size.z); m.makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z)); }
  for (const p of parts) { p.geometry.applyMatrix4(m); p.geometry.computeBoundingBox(); p.geometry.computeBoundingSphere(); }
  const fit = new THREE.Box3(); for (const p of parts) fit.union(p.geometry.boundingBox);
  return { parts, box: fit };
}

/** a scan whose picture is too dark for the sea: shown as it is painted, in a colour of its own */
export function brighten(key, b) {
  if (key === 'seahorse') for (const p of b.parts) for (const m of [].concat(p.material)) { if (m.map) { m.map.colorSpace = THREE.NoColorSpace; m.map.needsUpdate = true; } m.color.setRGB(3.3, 2.35, 1.15); }
  return b;
}
/** a sculpted animal: one unit long as it is, its detail near by, further off and far off (lods), its picture as painted; info: where its jaw and limbs turn */
export function sculpted(node) {
  node.updateMatrixWorld(true);
  const lods = [], inv = new THREE.Matrix4().copy(node.matrixWorld).invert(), v = new THREE.Vector3(); let map = null;
  node.traverse((o) => {
    if (!o.isMesh) return; const from = o.geometry, g = new THREE.BufferGeometry(), M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), P = from.getAttribute('position'), N = from.getAttribute('normal'), U = from.getAttribute('uv'), R = from.getAttribute('_rig'), n = P.count, p = new Float32Array(n * 3), q = new Float32Array(n * 3), u = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M).toArray(p, i * 3); v.fromBufferAttribute(N, i).normalize().toArray(q, i * 3); u[i * 2] = U.getX(i); u[i * 2 + 1] = U.getY(i); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); if (R) g.setAttribute('_rig', R); g.setIndex(from.index); g.computeBoundingBox(); g.computeBoundingSphere();
    const lv = /_lod(\d)/.exec(o.name || o.parent.name); lods[lv ? +lv[1] : 0] = g; map = map || o.material.map;
  });
  if (!lods[0]) return null;
  if (map) { map.colorSpace = THREE.NoColorSpace; map.anisotropy = 4; map.needsUpdate = true; } // (painted as it is to be seen)
  const material = new THREE.MeshLambertMaterial({ map });
  return { parts: [{ geometry: lods[0], material }], lods, box: lods[0].boundingBox.clone(), info: { ...node.userData } };
}

export function createSeaModels(files = SEA_FILES) {
  const got = new Map(); // key → { parts, box }
  const state = Object.fromEntries(Object.keys(files).map((k) => [k, 'idle']));
  const waiting = [];
  function load(which) {
    if (state[which] !== 'idle') return;
    state[which] = 'loading';
    gltfLoader().load(files[which], (gltf) => {
      const keys = which === 'animals' ? ANIMAL_KEYS : which === 'life' ? LIFE_KEYS : REEF_KEYS;
      for (const key of keys) {
        const node = gltf.scene.getObjectByName(key);
        const b = node && (which === 'animals' ? sculpted(node) : bake(node, which === 'life' ? 'animal' : 'coral'));
        if (b) got.set(key, brighten(key, b));
      }
      state[which] = 'ready'; if (!Object.values(state).every((v) => v === 'ready')) return;
      while (waiting.length) waiting.shift()();
    }, undefined, (e) => { state[which] = 'failed'; console.warn('[sea] models failed to load', files[which], e); });
  }
  return {
    /** start fetching (the sea is near) */
    want() { for (const k in files) load(k); },
    get ready() { return Object.values(state).every((v) => v === 'ready'); },
    has: (key) => got.has(key),
    get: (key) => got.get(key) || null,
    state,
    whenReady(fn) { if (this.ready) fn(); else waiting.push(fn); },
  };
}
