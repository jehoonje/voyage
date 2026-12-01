import { sitesNear } from '../src/mines.js';
let best = null;
for (let i = 0; i < 4000 && !best; i++) {
  const a = Math.random() * 6.283, r = 300 + Math.random() * 2500;
  const list = sitesNear(Math.cos(a) * r, Math.sin(a) * r, 1);
  if (list[0]) best = list[0];
}
console.log(JSON.stringify({ x: +best.x.toFixed(1), z: +best.z.toFixed(1), face: +best.face.toFixed(2), y: +best.y.toFixed(1) }));
