// Sculpts the desert's rock arch off the main thread (a second's work on a phone would stall the game): archView.js
// asks once, when a desert is near, and gets the finished shape's arrays back.
import { buildArch } from './treeModels.js';
import { ARCH_KINDS, halfT, halfL, farCell } from './arches.js';

self.onmessage = () => {
  // each kind twice: as sculpted, and coarser for far off (archView.js)
  const out = ARCH_KINDS.flatMap((A) => [A, { ...A, cell: farCell(A) }].map((B) => { const a = buildArch(B, (y) => halfT(y, A), A.win, halfL).attributes; return { position: a.position.array, normal: a.normal.array, color: a.color.array }; }));
  self.postMessage(out, out.flatMap((o) => [o.position.buffer, o.normal.buffer, o.color.buffer]));
};
