// How far the streamed chunks reach round you (chunks.js), kept apart so other code can know it without the terrain code.
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
export const CHUNK = 48;
export const CHUNK_RADIUS = touch ? 2 : 3; // phones stream a smaller ring of chunks (dense foliage is expensive)
