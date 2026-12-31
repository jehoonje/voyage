// A figure's shadow on the ground: one mesh of all it wears, on its own bones, drawn into the sun's shadow maps and nowhere else (layers.js).
//
// The parts are some 100,000 triangles together, the head alone 40,000; a shadow of 8 cm dots shows none of that. Each has a copy cut on a grid four
// times as coarse, and they are joined, so a whole figure is one draw of some ten thousand. (Dec 23 gave each part a
// copy of its own, on a layer the shadow maps never saw: since then nobody had a shadow. jehoon, Dec 31.)
// It starts at the feet: lowShade.js.
import * as THREE from 'three';
import { FIGURE_SHADE } from '../layers.js';
import { shadeGap, lowShade } from '../lowShade.js';

/** what lies flat on something else, or is too thin for a dot of the shadow map: left out */
const FLAT = new Set(['zip', 'armband', 'soles', 'topZone', 'straps', 'slingStrap', 'placket', 'neckrib', 'ropeBelt', 'tee', 'inner']);
export const casts = (kind) => !FLAT.has(kind);
/** m above the feet by which it is drawn where it is again (lowShade.js) */
const KNEE = 1;

/** parts: [{ kind, geo }] → one geometry; parts[i].at is then where its triangles are, [from, how many] in the whole index */
export function join(parts) {
  let nv = 0, ni = 0; for (const p of parts) { nv += p.geo.attributes.position.count; ni += p.geo.index.count; }
  const g = new THREE.BufferGeometry(), pos = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), a = parts[0].geo.attributes, si = new a.skinIndex.array.constructor(nv * 4), sw = new a.skinWeight.array.constructor(nv * 4); let v = 0, i = 0;
  for (const p of parts) {
    const { position, skinIndex, skinWeight } = p.geo.attributes, x = p.geo.index.array; pos.set(position.array, v * 3); si.set(skinIndex.array, v * 4); sw.set(skinWeight.array, v * 4);
    p.at = [i, x.length]; for (let k = 0; k < x.length; k++) idx[i + k] = x[k] + v; i += x.length; v += position.count;
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4, a.skinIndex.normalized)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, a.skinWeight.normalized));
  g.setIndex(new THREE.BufferAttribute(idx.slice(), 1)); g.userData.whole = idx; return g;
}

export function createShade(root, skeleton, bind) {
  const mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), up = new THREE.Vector3(0, 1, 0);
  let mesh = null, parts = [], low = null, land = null, gap = null, on = true, seen = () => true;
  function drop() { if (!mesh) return; root.remove(mesh); mesh.geometry.dispose(); mesh.customDepthMaterial.dispose(); mesh = low = null; }
  /** the parts put away (seen) take their shadow with them */
  function pick() {
    if (!mesh) return; const g = mesh.geometry, to = g.index.array, from = g.userData.whole; let n = 0;
    for (const p of parts) if (seen(p.kind)) { to.set(from.subarray(p.at[0], p.at[0] + p.at[1]), n); n += p.at[1]; }
    g.setDrawRange(0, n); g.index.needsUpdate = true; mesh.visible = on && n > 0;
  }
  return {
    get mesh() { return mesh; }, up,
    /** what it wears now; sphere: round the whole of it, for a figure that is left out where it can't be seen (null: never) */
    wear(list, sphere = null) {
      drop(); parts = list; if (!list.length) return;
      mesh = new THREE.SkinnedMesh(join(parts), mat); mesh.name = 'shade'; mesh.userData.shadowOnly = true; mesh.layers.set(FIGURE_SHADE); mesh.castShadow = true;
      mesh.boundingSphere = sphere; mesh.frustumCulled = !!sphere; low = lowShade(mesh, KNEE); land = null; root.add(mesh); mesh.bind(skeleton, bind); pick();
    },
    show(f) { seen = f; pick(); },
    set on(v) { on = v; pick(); },
    /** once a frame: where it stands */
    step() { if (!mesh) return; if (root.parent !== land) { land = root.parent; gap = land && land.isScene ? shadeGap(land) : { up: 0, on: 0 }; } low.set(gap, up, root.position.y); },
    dispose() { drop(); mat.dispose(); },
  };
}
