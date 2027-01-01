// Pōhutukawa, New Zealand's Christmas tree, along the coasts (treeModels.js, chunks.js nearCoast): a chunk by the sea
// grows its broadleaf trees as pōhutukawa — short thick trunk splitting low into great spreading limbs, a broad flat
// dome wider than tall, leaning out toward the sea, crimson with flowers in December and January (textures.js) — the
// whole chunk the one way (no more draws) and no more triangles than the oak it stands for.
import { readSrc } from './read-src.mjs';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { buildModels } from '../src/treeModels.js';
import { sample } from '../src/world.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const chunks = readSrc('chunks.js'), veg = readSrc('vegetation.js'), tex = src('textures.js'), forestry = src('forestry.js');
const M = buildModels(), tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
ok(tri(M.pohuTrunk) <= tri(M.broadTrunk) && tri(M.pohuCrown) <= tri(M.broadCrown), `no more triangles than the oak  trunk ${tri(M.pohuTrunk)} (${tri(M.broadTrunk)}) · crown ${tri(M.pohuCrown)} (${tri(M.broadCrown)})`);
const b = new THREE.Box3().setFromBufferAttribute(M.pohuCrown.attributes.position), w = b.max.x - b.min.x, h = b.max.y;
const o = new THREE.Box3().setFromBufferAttribute(M.broadCrown.attributes.position);
ok(w > h * 1.25 && w > (o.max.x - o.min.x) * 1.2, `a broad flat dome, wider than tall  ${w.toFixed(1)} m wide, ${h.toFixed(1)} m tall (the oak ${(o.max.x - o.min.x).toFixed(1)} wide)`);
{ const t = new THREE.Box3().setFromBufferAttribute(M.pohuTrunk.attributes.position); ok(t.max.x - t.min.x > 4, `its limbs spread out wide and low  ${(t.max.x - t.min.x).toFixed(1)} m`); }
// where: by the sea
const i = chunks.indexOf('export function nearCoast'), nearCoast = new Function('sample', chunks.slice(i, chunks.indexOf('\n}\n', i) + 2).replace('export function nearCoast', 'return function'))(sample);
let coastBeach = 0, nb = 0, inland = 0, ni = 0;
for (let k = 0; k < 400; k++) { const x = (k % 20) * 211 - 2100, z = Math.floor(k / 20) * 197 - 1900, s = sample(x, z); if (s.h > 0.5 && s.h < 3) { nb++; if (nearCoast(x, z) !== null) coastBeach++; } if (s.h > 40) { ni++; if (nearCoast(x, z) !== null) inland++; } }
ok(coastBeach / Math.max(1, nb) > 0.4, `found along the coasts  ${(coastBeach / Math.max(1, nb) * 100).toFixed(0)}% of low shore ground`);
ok(chunks.includes('.h < -6) return a; } // (the open sea'), "by the open sea only (its depth), not by a lake or a river (the lilies' lakes have no such depth near: chunks.js lilyHere)");
ok(chunks.includes("else if (t === 'broad' && coastal) t = 'pohutukawa';") && chunks.includes('const seaward = nearCoast(X + 0.5 * CHUNK, Z + 0.5 * CHUNK), coastal = seaward !== null;'), "a coastal chunk's broadleaf all pōhutukawa (one pair of meshes: no more draws)");
ok(chunks.includes("t === 'pohutukawa' ? 0.03 + u * 0.12") && chunks.includes("if (t === 'pohutukawa' && sea !== null) dir = sea + (w - 0.5) * 1.3;") && chunks.includes('(x, z) => sample(x, z).h, seaward);'), 'leaning out over the sea, as they do (the chunk\'s heading to the water, found once)');
ok(tex.includes('pohutukawaSpray([11, 0].includes(new Date().getMonth()))'), 'in flower in December and January');
ok(/pohutukawa: \[\[G\.pohuTrunk, M\.bark\], \[G\.pohuCrown, M\.pohutukawa, 'broad'\]\]/.test(veg), "the oak's bark (a shade of its own each) and each tree its own green (the broadleaf tint)");
ok(/CHOPPABLE = new Set\(\[[^\]]*'pohutukawa'/.test(forestry) && /pohutukawa: 0\.5,/.test(chunks) && /pohutukawa: \[\[1\.2, 0\.55\], \[3\.8, 2\.9\]\]/.test(chunks) && chunks.includes("pohutukawa: 'snowpine'"), 'felled, bumped into and hooked like a tree; under snow in a winter land like the oaks');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
