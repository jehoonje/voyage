// How far the streamed chunks reach round you (chunks.js), kept apart so other code can know it without the terrain code.
import { Q } from './quality.js';
export const CHUNK = 48;
export const CHUNK_RADIUS = Q.chunkRadius; // phones stream a smaller ring of chunks (dense foliage is expensive); Settings → Graphics

/** how the far land lies under the great meadows, where grass stands on it blade by blade (farland.js, leaSheet.js): so much under the real ground, so much more right by its edge; m between its corners */
export const LEA_SINK = 0.35, LEA_LIFT = 0.7, LEA_STEP = 8;
