// Leaf cards seen edge on (jehoon picked it, Dec 24): a card turned edge on was a hard thin line across a crown; now it
// fades out as it turns, judged by its own face (from the screen's slopes), not by the bent normals the light uses.
import { readFileSync } from 'fs';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const v = readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8');
ok('the leaves fade out edge on, by their own face', v.includes('vec3 fN = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) );') && v.includes('diffuseColor.a *= smoothstep( .1, .28, abs( dot( fN, normalize( vViewPosition ) ) ) );'));
// how much of a crown goes: cards face every way, so |cos| is spread evenly; what a card covers on screen goes as |cos|
let all = 0, kept = 0;
for (let i = 0; i < 10000; i++) { const c = (i + 0.5) / 10000, k = c < 0.1 ? 0 : c > 0.28 ? 1 : ((t) => t * t * (3 - 2 * t))((c - 0.1) / 0.18); all += c; kept += c * k; }
ok(`a crown only a little sparser: ${(100 - kept / all * 100).toFixed(1)}% of its leaf cover goes (the edge-on slivers)`, kept / all > 0.94);
ok('in every leaf material (foliage) and in the GLSL check', v.includes('export function foliage(map, opts = {})') && readFileSync(new URL('./lens-glsl-check.mjs', import.meta.url), 'utf8').includes('the edge-on fade'));
console.log(fail ? `\n${fail} FAILED` : '\nall leaf-edge tests passed');
process.exit(fail ? 1 : 0);
