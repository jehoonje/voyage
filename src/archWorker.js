// Sculpts the desert's rock arch off the main thread (a second's work on a phone would stall the game): archView.js
// asks once, when a desert is near, and gets the finished shape's arrays back.
import { buildArch } from './treeModels.js';
import { ARCH_KINDS, halfT, halfL } from './arches.js';

self.onmessage = () => {
  const out = ARCH_KINDS.map((A) => { const a = buildArch(A, (y) => halfT(y, A), A.win, halfL).attributes; return { position: a.position.array, normal: a.normal.array, color: a.color.array }; });
  self.postMessage(out, out.flatMap((o) => [o.position.buffer, o.normal.buffer, o.color.buffer]));
};
