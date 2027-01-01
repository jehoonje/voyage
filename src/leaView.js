// The great meadows (greatMeadows.js) as you are in them: the hills' long shadows (leaLight.js), the daisies and the small yellow flowers
// (leaFlowers.js), the firs too far off for the chunks' own (leaFirs.js), and the weather that goes
// with them, by the shared clock: blue sky and white clouds, and about once a day something else, with a great rainbow after the rain (leaWeather.js). Made the first time one comes near one; asleep everywhere else.
import * as THREE from 'three';
import { compileFor } from './warm.js';
import { leaVista } from './greatMeadows.js';
import { PART, BLADES } from './grass.js';
import { createLeaLight } from './leaLight.js';
import { createLeaFlowers } from './leaFlowers.js';
import { createLeaFirs } from './leaFirs.js';
import { createLeaTree } from './leaTree.js';
import { createLeaSheet, leaSheetGlsl } from './leaSheet.js';
import { createSheetBlades } from './sheetBlades.js';
import { Cull } from './meadowBlades.js';
import { leaSky } from './leaWeather.js';
import { createSkyline } from './skyline.js';
import { NEAR } from './farland.js';

/** ground: the squares' own material for it (chunks.js leaGround); target: what the world is drawn into (post.js) */
export function createLeaView(scene, env, weather, { farland, renderer, ground, target }) {
  const light = createLeaLight(); let near = 0, want = null, force = null, jump = false, gust = 0, blow = 0.5, mist = 0.1, bow = 0, now0 = null, parts = null; const at = [0, 0], cull = new Cull();
  /** its shaders, built in the background while one is still on the way there: nothing is drawn with them till they are done */
  function build(camera) {
    const g = new THREE.Group(), sq = new THREE.PlaneGeometry(1, 1), P = parts, one = (m) => { const i = new THREE.InstancedMesh(m.geometry, m.material, 1); i.setColorAt(0, new THREE.Color(1, 1, 1)); return i; };
    sq.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12), 3)); sq.setAttribute('aL', new THREE.Float32BufferAttribute(new Float32Array(16), 4));
    g.add(new THREE.Mesh(sq, ground()), one({ geometry: P.firs.shape, material: P.firs.material }), new THREE.Mesh(P.flowers.mesh.geometry, P.flowers.mesh.material));
    g.add(new THREE.Mesh(P.far.parts[0].g, P.far.parts[0].mesh.material));
    for (const m of g.children) m.receiveShadow = true;
    const done = () => { P.ready = true; sq.dispose(); }; compileFor(renderer, g, camera, scene, target()).then(done, done); setTimeout(done, 5000);
  }
  return {
    get near() { return near; },
    /** the weather there just now; force(kind): keep one (testing aid, ?lea=), null: the calendar's again */ sky: { get now() { return now0; }, /** (testing aid: the land heaving all the time) */ get waves() { return force === 'wave'; }, force(k) { force = k; want = undefined; jump = true; } },
    /** s: how much further on than the clock the wind in the grass is: it runs faster in a gale and slower in a fog (main.js windTime) */ get gust() { return gust; },
    /** the lone tree in its basin (leaTree.js: at, glow(k)), or null while no meadow is near */ get tree() { return parts && parts.tree; }, light, get parts() { return parts; },
    /** just before the picture is drawn: the flowers in view (as grass.js view) */
    view(camera, L) {
      if (!parts || !parts.ready) return; parts.flowers.update(camera, at[0], at[1], L, near);
      const F = parts.far; F.visible = near > 0; if (near > 0) { cull.look(camera); parts.hills.look(cull.x, cull.y, cull.z, parts.sheet.version); F.setLight(L.amb, L.sun, null); F.show(cull, parts.sheet.version, parts.hills); }
    },
    /** each frame before the weather moves on (it may steer the sky). x, z: where you are; now: s */
    update(dt, x, z, now, camera, still = false, day = 0) {
      near = leaVista(x, z, 420); const W = near > 0 ? (now0 = leaSky(day, force)) : null, slow = still || jump ? 1 : Math.min(1, dt / 9);
      if (W) { blow += (W.wind - blow) * slow; mist += (W.mist - mist) * slow; bow += (W.bow - bow) * (still || jump ? 1 : Math.min(1, dt / 3)); gust += dt * (blow - 0.5) * 1.5 * near; }
      env.setMeadow(near, W ? bow : 0);
      const w = near > 0.35 ? W.state : null, key = w && w + W.cover; if (key !== want) { want = key; weather.steer(w, w && W.cover !== null ? { cover: W.cover } : null, still || jump); } jump = false; // (the blossom hills do the same: blossomView.js)
      if (near > 0 && !parts) { parts = { flowers: createLeaFlowers(scene, PART), firs: createLeaFirs(scene, farland.ready, renderer), tree: createLeaTree(scene), sheet: createLeaSheet(), ready: false };
        parts.hills = createSkyline(parts.sheet.land); parts.far = createSheetBlades(scene, { glsl: leaSheetGlsl(NEAR.toFixed(1)), uniforms: { ...parts.sheet.uniforms, tReady: farland.ready }, stand: parts.sheet.stand, part: PART, from: BLADES, much: 0.84 }); build(camera);
      }
      if (parts && near > 0) parts.hills.look(camera.position.x, camera.position.y, camera.position.z, parts.sheet.version);
      if (parts && parts.ready) { parts.firs.update(x, z, near, still, camera.position, parts.hills); parts.tree.update(x, z, near); at[0] = x; at[1] = z; }
      if (parts) parts.sheet.update(dt, camera.position.x, camera.position.z, near, still ? 12 : 0.8);
      light.update(dt, x, z, near, env.skyUniforms.uDir.value, still ? 12 : 0.7, mist, env.skyUniforms.uCover.value);
    },
  };
}
