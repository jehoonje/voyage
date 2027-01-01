// Works out the land's map off the main thread, a tile at a time (landMap.js).
import { tileRows } from './landMapTile.js';

self.onmessage = (e) => { const [ti, tj] = e.data, it = tileRows(ti, tj); let r; while (!(r = it.next()).done); self.postMessage([ti, tj, r.value], [r.value.buffer]); };
