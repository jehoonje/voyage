// Sculpts the desert's rock arch off the main thread (a second's work on a phone would stall the game): archView.js
// asks once, when a desert is near, and gets the finished shape's arrays back.
import { buildArch } from './treeModels.js';
import { ARCH, halfT, halfL } from './arches.js';

self.onmessage = () => {
  const g = buildArch(ARCH, halfT, ARCH.win, halfL), a = g.attributes;
  const out = { position: a.position.array, normal: a.normal.array, color: a.color.array };
  self.postMessage(out, [out.position.buffer, out.normal.buffer, out.color.buffer]);
};
