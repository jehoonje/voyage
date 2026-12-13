import { Group, Mesh, PointLight } from 'three';

// Getting shaders built before they are first needed. A material's shader program is built the first time something
// wearing it is drawn, and building one can take a good part of a frame (several frames on a phone): the hitch the
// first time a new kind of tree, ruin or animal comes into view. These build them early, while nothing is going on.
//
// The world is drawn into post.js's render target, not straight onto the screen, and a program built for the screen
// is a different program (its colour output differs): so they are built for that target.

/** build the shader programs for everything under obj (lit as `scene` is), for drawing into `target` */
export function compileFor(renderer, obj, camera, scene, target = null) {
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  try {
    if (renderer.compileAsync) return renderer.compileAsync(obj, camera, scene);
    renderer.compile(obj, camera, scene);
    return Promise.resolve();
  } finally {
    renderer.setRenderTarget(prev);
  }
}

/**
 * The downloaded models (glb.js), a few at a time as they arrive: a copy of each new one is put through compileFor,
 * so a ruin or a treehouse first seen from a glider doesn't stall the frame it comes into view.
 * models: glb.js's models (keys, make). Call tick(dt) once a frame.
 */
export function createModelWarmer({ renderer, scene, camera, models, target, perTick = 3, every = 0.25 }) {
  const seen = new Set();
  let t = 1; // after the first second: the start is busy enough
  return {
    tick(dt) {
      if ((t -= dt) > 0) return;
      t = every;
      const fresh = [];
      for (const k of models.keys()) { if (!seen.has(k)) { fresh.push(k); if (fresh.length >= perTick) break; } }
      if (!fresh.length) return;
      const tmp = new Group(); // just the copies, lit as the real scene is
      for (const k of fresh) {
        seen.add(k);
        try { const m = models.make(k); if (m) tmp.add(m); } catch { /* a model that won't copy: it builds when first seen */ }
      }
      if (tmp.children.length) compileFor(renderer, tmp, camera, scene, target()).catch(() => {});
    },
  };
}

// ---- the other light count -------------------------------------------------------------------------------------
// A lit material's shader is built for the number of lights in the scene. Lights that come and go — your lantern in
// a mine, the lamp in a house — change that number, and the frame they come on every lit thing in view needs a new
// shader built: the stop on first walking into a mine. So the shaders for one more point light are built ahead, a
// batch at a time while you're out walking, and the lantern finds them waiting. (three keeps each material's
// programs side by side, so building the other one early doesn't throw this one away.)

const lit = (m) => m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial
  || m.isShadowMaterial || (m.isShaderMaterial && m.lights));

/** what about an object (beside its material) picks a different shader */
function variantKey(o, m) {
  const g = o.geometry, a = g && g.attributes;
  let k = m.uuid + (o.isInstancedMesh ? 'I' : '') + (o.instanceColor ? 'C' : '') + (o.isSkinnedMesh ? 'S' : '') + (o.isBatchedMesh ? 'B' : '');
  if (a) {
    if (a.color) k += 'c' + a.color.itemSize;
    if (a.tangent) k += 't';
    if (a.uv1) k += 'u1';
    if (a.uv2) k += 'u2';
    if (g.morphAttributes && Object.keys(g.morphAttributes).length) k += 'm';
  }
  return k;
}

/** a stand-in carrying just what the shader is chosen by (no copy of the mesh's data) */
function standIn(o, m) {
  const p = new Mesh(o.geometry, m);
  p.isInstancedMesh = !!o.isInstancedMesh;
  p.instanceColor = o.instanceColor || null;
  p.isSkinnedMesh = !!o.isSkinnedMesh;
  p.isBatchedMesh = !!o.isBatchedMesh;
  p.morphTexture = o.morphTexture || null;
  p._colorsTexture = o._colorsTexture || null;
  p.frustumCulled = false;
  return p;
}

/**
 * Builds, a batch every `every` seconds, the shaders of everything in the scene for one point light more than it
 * has now (hidden things too: the lantern in the bag). Call tick(dt) once a frame. perBatch: shaders per batch.
 */
export function createLightWarmer({ renderer, scene, camera, target, every = 1.2, perBatch = 24 }) {
  const seen = new Set();
  let t = 3; // after the start has settled
  let lastCount = -1;
  return {
    tick(dt) {
      if ((t -= dt) > 0) return;
      t = every;
      // the count it builds for is "now + 1": if the lights of the scene change for good (a fire built), start over
      let n = 0;
      scene.traverseVisible((o) => { if (o.isPointLight) n++; });
      if (n !== lastCount) { lastCount = n; seen.clear(); }
      const batch = new Group();
      const extra = new PointLight(0xffffff, 0, 1); // never lights anything: only counted
      const stack = [scene];
      while (stack.length && batch.children.length < perBatch) {
        const o = stack.pop();
        if (o.isLight) continue;
        const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : null;
        if (mats && (o.isMesh || o.isInstancedMesh || o.isSkinnedMesh)) {
          for (const m of mats) {
            if (!lit(m)) continue;
            const k = variantKey(o, m);
            if (seen.has(k)) continue;
            seen.add(k);
            batch.add(standIn(o, m));
          }
        }
        for (let i = o.children.length - 1; i >= 0; i--) stack.push(o.children[i]);
      }
      if (!batch.children.length) { t = every * 3; return; } // all done for now: look again less often
      batch.add(extra); // counted with the scene's own lights (compile gathers both), and never in the scene itself
      try { compileFor(renderer, batch, camera, scene, target()).catch(() => {}); } catch { /* it builds when first lit */ }
    },
  };
}
