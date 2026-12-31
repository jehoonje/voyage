// Render layers shared across modules.
/** drawn only into the sun's shadow maps, never on screen: a figure's lighter shadow-caster (character.js), which the
 *  sun's shadow cameras see (sky.js) and nothing else does */
export const SHADOW_ONLY = 7;
// (three asks the camera that looks at the scene, not the sun's, which things go into the shadow maps, so on layer 7 alone nothing has
// ever been drawn there: the trunks' and bridges' copies, chunks.js, bridges.js, seasons.js. Left so: a wood of them has a price of its own.)
/** the figures' shadow-caster (character/shade.js): let into the shadow maps, and only there, by moverShade.js */
export const FIGURE_SHADE = 8;
