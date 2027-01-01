// The great meadows (greatMeadows.js) as you are in them: the hills' long shadows (leaLight.js), the daisies and the small yellow flowers
// (leaFlowers.js), the firs too far off for the chunks' own (leaFirs.js), the great white clouds that stand over the horizon there
// (leaClouds.js), and the fair sky that goes with them. Made the first time one comes near one; asleep everywhere else.
import * as THREE from 'three';
import { compileFor } from './warm.js';
import { leaVista, LEA_FIELDS } from './greatMeadows.js';
import { PART, BLADES } from './grass.js';
import { createLeaLight } from './leaLight.js';
import { createLeaFlowers } from './leaFlowers.js';
import { createLeaFirs } from './leaFirs.js';
import { createLeaClouds } from './leaClouds.js';
import { createLeaTree } from './leaTree.js';
import { createLeaSheet, leaSheetGlsl } from './leaSheet.js';
import { createSheetBlades } from './sheetBlades.js';
import { Cull } from './meadowBlades.js';
import { createSkyline } from './skyline.js';
import { NEAR } from './farland.js';

/** ground: the squares' own material for it (chunks.js leaGround); target: what the world is drawn into (post.js) */
export function createLeaView(scene, env, weather, { farland, renderer, ground, target }) {
  const light = createLeaLight(); let near = 0, side = 0, want = null, parts = null; const at = [0, 0], cull = new Cull();
  /** its shaders, built in the background while one is still on the way there: nothing is drawn with them till they are done */
  function build(camera) {
    const g = new THREE.Group(), sq = new THREE.PlaneGeometry(1, 1), P = parts, one = (m) => { const i = new THREE.InstancedMesh(m.geometry, m.material, 1); i.setColorAt(0, new THREE.Color(1, 1, 1)); return i; };
    sq.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12), 3)); sq.setAttribute('aL', new THREE.Float32BufferAttribute(new Float32Array(16), 4));
    g.add(new THREE.Mesh(sq, ground()), one({ geometry: P.firs.shape, material: P.firs.material }), new THREE.Mesh(P.flowers.mesh.geometry, P.flowers.mesh.material), new THREE.Mesh(P.clouds.mesh.geometry, P.clouds.mesh.material));
    g.add(new THREE.Mesh(P.far.parts[0].g, P.far.parts[0].mesh.material));
    for (const m of g.children) m.receiveShadow = true;
    const done = () => { P.ready = true; sq.dispose(); }; compileFor(renderer, g, camera, scene, target()).then(done, done); setTimeout(done, 5000);
  }
  return {
    get near() { return near; },
    /** the lone tree in its basin (leaTree.js: at, glow(k)), or null while no meadow is near */ get tree() { return parts && parts.tree; }, light, get parts() { return parts; },
    /** just before the picture is drawn: the flowers in view (as grass.js view) */
    view(camera, L) {
      if (!parts || !parts.ready) return; parts.flowers.update(camera, at[0], at[1], L, near);
      const F = parts.far; F.visible = near > 0; if (near > 0) { cull.look(camera); parts.hills.look(cull.x, cull.y, cull.z, parts.sheet.version); F.setLight(L.amb, L.sun, null); F.show(cull, parts.sheet.version, parts.hills); }
    },
    /** each frame before the weather moves on (it may steer the sky). x, z: where you are; now: s */
    update(dt, x, z, now, camera, still = false) {
      near = leaVista(x, z, 420); env.setMeadow(near); if (near > 0) { let b = 1e18; for (const f of LEA_FIELDS) { const d = (f.x - x) ** 2 + (f.z - z) ** 2; if (d < b) { b = d; side = f.a + 0.8 * f.flip; } } } // (the cloud stands to one side of the way out, where the light falls on it from the side)
      const w = near > 0.35 ? 'clear' : null; if (w !== want) { want = w; weather.steer(w); } // (the blossom hills do the same: blossomView.js)
      if (near > 0 && !parts) { parts = { flowers: createLeaFlowers(scene, PART), firs: createLeaFirs(scene, farland.ready, renderer), clouds: createLeaClouds(scene, env.skyUniforms, renderer), tree: createLeaTree(scene), sheet: createLeaSheet(), ready: false };
        parts.hills = createSkyline(parts.sheet.land); parts.far = createSheetBlades(scene, { glsl: leaSheetGlsl(NEAR.toFixed(1)), uniforms: { ...parts.sheet.uniforms, tReady: farland.ready }, stand: parts.sheet.stand, part: PART, from: BLADES }); build(camera);
      }
      if (parts && near > 0) parts.hills.look(camera.position.x, camera.position.y, camera.position.z, parts.sheet.version);
      if (parts && parts.ready) { parts.firs.update(x, z, near, still, camera.position, parts.hills); parts.tree.update(x, z, near); at[0] = x; at[1] = z; const c = env.skyUniforms.uCover.value; parts.clouds.update(Math.min(1, near * 1.6) * (1 - Math.min(1, Math.max(0, (c - 0.45) / 0.3))), camera.position, side, now); } // (under a closed sky there are none)
      if (parts) parts.sheet.update(dt, camera.position.x, camera.position.z, near, still ? 12 : 0.8);
      light.update(dt, x, z, near, env.skyUniforms.uDir.value, still ? 12 : 0.7);
    },
  };
}
