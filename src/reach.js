// How far the streamed chunks reach round you (chunks.js), kept apart so other code can know it without the terrain code.
import { Q } from './quality.js';
export const CHUNK = 48;
export const CHUNK_RADIUS = Q.chunkRadius; // phones stream a smaller ring of chunks (dense foliage is expensive); Settings → Graphics
