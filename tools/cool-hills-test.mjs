// The blossom hills, run cool on a phone (jehoon, Dec 31): what stands beside the picture isn't drawn (but for the trees near by, for their
// shadows), the shrubs and the far trees have lighter makes, the nearest is drawn first, and the ground after what stands on it.
import { readFileSync } from 'fs';
import { wedgeOf, outside } from '../src/wedge.js';
let fail = 0; const ok = (m, c) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const src = readFileSync(new URL('../src/wonderFlora.js', import.meta.url), 'utf8'), ch = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
ok('the wedge is asked at all times, not only while the hills stand curled up', /cone = wedgeOf\(camera/.test(src));
const turn = +/wedgeOf\(camera, .*?, (0\.\d+), (0\.\d+), 60\)/.exec(src)[1], lean = +/wedgeOf\(camera, .*?, (0\.\d+), (0\.\d+), 60\)/.exec(src)[2];
ok('laid out anew before the eye has turned or leant past what was left round the picture', +/da > (0\.\d+)/.exec(src)[1] < turn && +/lastFill\.e\) > (0\.\d+)/.exec(src)[1] < lean);
// a phone held upright, looking level along -z: whatever may come into the picture before the next look round is kept
const cam = { fov: 60, zoom: 1, aspect: 390 / 844, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 5, 0, 1] } }, w = wedgeOf(cam, 0, turn, lean, 60), half = Math.atan(Math.tan(Math.PI / 6) * cam.aspect);
let lost = 0, spared = 0, n = 0; for (let a = -3.1; a < 3.1; a += 0.01) for (const d of [10, 40, 120, 240]) { const x = Math.sin(a) * d, z = -Math.cos(a) * d, out = outside(w, x, z, 16); n++; if (out) spared++; if (out && Math.abs(a) < half + 0.35) lost++; }
ok(`nothing lost that could be seen after a turn of 0.35; ${(spared / n * 100).toFixed(0)}% of what is round one spared`, lost === 0 && spared / n > 0.5);
ok('shrubs in lighter makes', /azalea: \[\['azaleaLite'/.test(src) && /spirea: \[\['spireaLite'/.test(src));
ok('the nearest first', src.includes('near.sort((a, b) => a.d - b.d)'));
ok('the ground after what stands on it, before the far land and the sky', /ground\.renderOrder = 800/.test(ch));
console.log(fail ? `\n${fail} FAILED` : '\nall cool-hills tests passed'); process.exit(fail ? 1 : 0);
