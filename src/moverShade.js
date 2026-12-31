// What moves throws its shadow afresh every frame; the land and the trees take turns (sky.js).
//
// While the sun's two lights cross-fade, their shadow maps are drawn on alternate frames, one a frame, so each is a frame old every other time. For what
// stands still that is as good as new: a map is read with the very place it was drawn from. But one who runs is most of a metre further on in a frame, and
// their shadow lay now at their feet, now behind them, again and again (jehoon's recording, Dec 31).
// So a map is kept in two layers. Its land is drawn on its turn and laid by (a second picture of the same size); each frame that picture is copied back,
// which costs next to nothing, and whatever moves is drawn over it, into both maps. Outside a cross-fade the one map in use is drawn whole, as ever.
//
// What moves is found, not listed: a thing that has once been somewhere else than the frame before counts as moving from then on.
import * as THREE from 'three';
import { FIGURE_SHADE } from './layers.js';

/** the renderer's shadow pass: sees the figures' shadow-casters, whichever camera looks (layers.js), and draws the moving things into every map with
 *  shadow.split set, each frame. (split: its light has stood still since its land was drawn, and it is not drawn whole just now) */
export function freshShadows(renderer) {
  const sm = renderer.shadowMap, was = sm.render, gl = renderer.getContext(), at = new WeakMap(), moving = new WeakSet(), kept = new WeakMap();
  const S = { movers: [], news: false }, over = { visible: true, layers: new THREE.Layers(), children: S.movers, isMesh: false }, nothing = () => {};
  /** does it stand elsewhere than the last time it was looked at? */
  function moved(o) {
    const e = o.matrixWorld.elements, p = at.get(o); if (!p) { at.set(o, Float32Array.from(e)); return false; }
    let d = 0; for (let i = 0; i < 16; i++) { const k = Math.abs(p[i] - e[i]); if (k > d) d = k; } if (d > 1e-4) { p.set(e); return true; } return false;
  }
  function look(o) { // (the instanced ones are the land's: trees, rocks, ground cover)
    if (!o.visible) return;
    if (o.isMesh && o.castShadow && !o.isInstancedMesh && (moving.has(o) || o.layers.isEnabled(FIGURE_SHADE) || moved(o))) { if (!moving.has(o)) { moving.add(o); S.news = true; } S.movers.push(o); }
    for (const c of o.children) look(c);
  }
  const fb = (rt) => renderer.properties.get(rt).__webglFramebuffer;
  function copy(from, to) {
    renderer.setRenderTarget(to); // (its size, and nothing cut off)
    renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, fb(from)); renderer.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb(to));
    gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
  function keep(l) { // the land just drawn into its map, laid by
    const m = l.shadow.map; let k = kept.get(l);
    if (!k || k.width !== m.width || k.height !== m.height) { if (k) k.dispose(); k = new THREE.WebGLRenderTarget(m.width, m.height, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); kept.set(l, k); renderer.initRenderTarget(k); }
    copy(m, k); k.userData = m;
  }
  /** drawn whole, their maps are no longer what was laid by (a fade begins after minutes of that): the land is drawn anew before it is used again */
  const whole = (ls, scene, camera) => { for (const l of ls) { const k = l.shadow && kept.get(l); if (k && (l.shadow.autoUpdate || l.shadow.needsUpdate)) k.userData = null; } return was.call(sm, ls, scene, camera); };
  const good = (l) => { const k = kept.get(l); return !!k && k.userData === l.shadow.map && !!fb(k); };
  sm.render = function (lights, scene, camera) {
    const mask = camera.layers.mask; camera.layers.enable(FIGURE_SHADE);
    try {
      const split = sm.enabled && (sm.autoUpdate || sm.needsUpdate) ? lights.filter((l) => l.shadow && l.shadow.split) : [];
      if (!split.length) return whole(lights, scene, camera);
      const back = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel(), others = lights.filter((l) => !split.includes(l)), auto = sm.autoUpdate, need = sm.needsUpdate;
      if (others.length) whole(others, scene, camera);
      S.movers.length = 0; S.news = false; look(scene);
      const due = split.filter((l) => l.shadow.needsUpdate || S.news || !good(l)); // (one that has just set off is still in the land laid by: once, both anew)
      if (due.length) {
        for (const o of S.movers) o.castShadow = false;
        try { for (const l of due) l.shadow.needsUpdate = true; sm.needsUpdate = need || !auto; was.call(sm, due, scene, camera); } finally { for (const o of S.movers) o.castShadow = true; }
        for (const l of due) keep(l);
      }
      for (const l of split) if (!due.includes(l)) copy(kept.get(l), l.shadow.map);
      if (S.movers.length) {
        const clear = renderer.clear; renderer.clear = nothing; for (const l of split) l.shadow.needsUpdate = true; sm.needsUpdate = need || !auto;
        try { was.call(sm, split, over, camera); } finally { renderer.clear = clear; }
      }
      for (const l of split) l.shadow.split = false; // (once a frame: whatever else is drawn in it reads the same maps)
      sm.needsUpdate = false; renderer.setRenderTarget(back, face, mip);
    } finally { camera.layers.mask = mask; }
  };
  return S;
}
