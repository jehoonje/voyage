// Lays the far woods off the main thread (farWood.js asks for a block at a time, those you look toward first).
import { layBlock } from './farWoodLay.js';

self.onmessage = (e) => {
  const it = layBlock(e.data[0], e.data[1]); let r; while (!(r = it.next()).done); const o = r.value;
  self.postMessage(o, [o.at.buffer, o.how.buffer, o.lean.buffer, o.tint.buffer]);
};
