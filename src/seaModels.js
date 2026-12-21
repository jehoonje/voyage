// The sea's scanned animals and corals (tools/sea-models.mjs packs them from forbiddenlink/ocean-simulator's models;
// credits in public/assets/LICENSES.md): two files, fetched the first time the sea is near, never before.
//
// Each animal comes out as parts (geometry + material) in its own space, baked: nose at -X, back up +Y, centred, one
// unit long nose to tail (seaLife.js sizes them). Each coral: up +Y, its base at y = 0, its largest side one unit.
// The scans' materials turn into the game's matte Lambert, keeping their photo texture.
import * as THREE from 'three';
import { gltfLoader } from './glb.js';

export const SEA_FILES = { life: 'assets/models/sea-life.glb', reef: 'assets/models/sea-reef.glb' };
/** what each file holds */
export const LIFE_KEYS = ['shark', 'dolphin', 'ray', 'turtle', 'whale', 'octopus', 'squid', 'seahorse', 'moray', 'lobster', 'hermitcrab',
  'cuttlefish', 'pufferfish', 'cowfish', 'nudibranch', 'seacucumber', 'nautilus', 'parrotfish', 'wrasse', 'angelfish', 'grouper'];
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
function bake(node, kind) {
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

export function createSeaModels(files = SEA_FILES) {
  const got = new Map(); // key → { parts, box }
  const state = { life: 'idle', reef: 'idle' };
  const waiting = [];
  function load(which) {
    if (state[which] !== 'idle') return;
    state[which] = 'loading';
    gltfLoader().load(files[which], (gltf) => {
      const keys = which === 'life' ? LIFE_KEYS : REEF_KEYS;
      for (const key of keys) {
        const node = gltf.scene.getObjectByName(key);
        const b = node && bake(node, which === 'life' ? 'animal' : 'coral');
        if (b) got.set(key, b);
      }
      state[which] = 'ready';
      while (waiting.length) waiting.shift()();
    }, undefined, (e) => { state[which] = 'failed'; console.warn('[sea] models failed to load', files[which], e); });
  }
  return {
    /** start fetching (the sea is near) */
    want() { load('life'); load('reef'); },
    get ready() { return state.life === 'ready' && state.reef === 'ready'; },
    has: (key) => got.has(key),
    get: (key) => got.get(key) || null,
    state,
    whenReady(fn) { if (this.ready) fn(); else waiting.push(fn); },
  };
}
