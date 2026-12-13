import { Group } from 'three';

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
