// Render layers shared across modules.
/** drawn only into the sun's shadow maps, never on screen: a figure's lighter shadow-caster (character.js), which the
 *  sun's shadow cameras see (sky.js) and nothing else does */
export const SHADOW_ONLY = 7;
// (three asks the camera that looks at the scene, not the sun's, which things go into the shadow maps, so on layer 7 alone nothing has
// ever been drawn there: the trunks' and bridges' copies, chunks.js, bridges.js, seasons.js. Left so: a wood of them has a price of its own.)
/** the figures' shadow-caster (character/shade.js): let into the shadow maps, and only there, by shadesIn */
export const FIGURE_SHADE = 8;
/** the renderer's shadow pass sees FIGURE_SHADE too, whichever camera looks; its picture doesn't */
export function shadesIn(renderer) {
  const sm = renderer.shadowMap, was = sm.render;
  sm.render = function (lights, scene, camera) { const m = camera.layers.mask; camera.layers.enable(FIGURE_SHADE); try { return was.call(sm, lights, scene, camera); } finally { camera.layers.mask = m; } };
}
