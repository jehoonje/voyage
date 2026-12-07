// How far the world reaches round you: the streamed chunks (chunks.js) and, paragliding, the far land (farland.js).
// Kept apart so the sky can know these without pulling in the terrain code.
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
export const CHUNK = 48;
export const CHUNK_RADIUS = touch ? 2 : 3; // phones stream a smaller ring of chunks (dense foliage is expensive)
export const FAR_STEP = CHUNK / 3;          // m between the far land's grid points (chunk edges fall on grid lines)
export const FAR_HALF = touch ? 33 : 48;    // grid points from the centre to the edge (~530 m / ~770 m)
export const FAR_REACH = FAR_HALF * FAR_STEP;
