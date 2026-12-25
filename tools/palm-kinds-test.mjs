// The beaches' palms in three kinds and each palm its own (jehoon, Dec 25: "뉴질랜드처럼 야자나무 다양하면 어떨까? 굵기나
// 크기나 뻣은모양, 코코넛크기등"): coconut palms, nikau and cabbage trees (treeModels.js), a stretch of coast growing one
// kind (chunks.js palmKind: one pair of meshes a chunk, as before), each palm with its own lean, height, frond spread
// and droop, and coconuts (vegetation.js). No more triangles than the coconut palm had, and the hook, the trunk you
// bump into and the felling all follow a palm's lean.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { vnoise } from '../src/noise.js';
import { buildModels } from '../src/treeModels.js';
import { liteTrunk, liteFronds, liteCards, liteTufts } from '../src/lite.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const chunks = src('chunks.js'), veg = src('vegetation.js'), forestry = src('forestry.js'), grapple = src('grapple.js');
const fn = (text, name, ...args) => { const i = text.indexOf(`export function ${name}`), b = text.slice(i, text.indexOf('\n}\n', i) + 2); return new Function(...args, b.replace(`export function ${name}`, 'return function'))(...args.map((a) => ({ vnoise })[a])); };

// shapes and their cost
const M = buildModels(), tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const OLD = { trunk: 504, leaves: 108 }; // (the coconut palm before: three nuts, 9 fronds)
for (const [k, trunk, leaves] of [['coconut palm', 'palmTrunk', 'palmFronds'], ['nikau', 'nikauTrunk', 'nikauFronds'], ['cabbage tree', 'cabbageTrunk', 'cabbageTufts'], ['date palm', 'dateTrunk', 'dateFronds']]) {
  ok(tri(M[trunk]) <= OLD.trunk && tri(M[leaves]) <= OLD.leaves, `${k}: no more triangles than the coconut palm had  trunk ${tri(M[trunk])} (≤${OLD.trunk}) · leaves ${tri(M[leaves])} (≤${OLD.leaves})`);
}
{ const area = (g) => { const p = g.attributes.position; let A = 0; for (let i = 0; i < p.count; i += 3) { const a = new THREE.Vector3().fromBufferAttribute(p, i), u = new THREE.Vector3().fromBufferAttribute(p, i + 1).sub(a), v = new THREE.Vector3().fromBufferAttribute(p, i + 2).sub(a); A += u.cross(v).length() / 2; } return A; };
  const cards = M.palmFronds.attributes.position.count / 6, A = area(M.palmFronds);
  ok(cards === 52 && Math.abs(A / 51.2 - 1) < 0.05, `a full coconut crown: 13 fronds in three ages, as much leaf to draw as the 9 had  ${cards} cards · ${A.toFixed(1)} m² (was 51.2)`);
  ok(Math.abs(area(M.dateFronds) / 36 - 1) < 0.06, `the date palm's crown as much leaf too  ${area(M.dateFronds).toFixed(1)} m² (36)`); }
const nutIds = new Set(); { const a = M.palmTrunk.attributes.aNut; for (let i = 0; i < a.count; i++) if (a.getW(i) > 1.5) nutIds.add(a.getW(i)); }
ok(nutIds.size === 6, `the coconut palm's six coconuts each told apart  ${[...nutIds].join(',')}`);
{ const a = M.nikauTrunk.attributes.aNut; let any = 0; for (let i = 0; i < a.count; i++) if (a.getW(i) > 1.5) any++; ok(a && any === 0, 'the nikau shares the palm bark, and none of it is taken for a coconut'); }
{ const box = new THREE.Box3().setFromBufferAttribute(M.nikauFronds.attributes.position), cbox = new THREE.Box3().setFromBufferAttribute(M.palmFronds.attributes.position);
  const rise = (b, top) => b.max.y - top; // how far the fronds reach above where they spring from
  ok(rise(box, 6.6) > 1.2 && rise(cbox, 5.4) < 1.0, `the nikau holds its fronds up like a feather duster, the coconut palm's arch over  nikau +${rise(box, 6.6).toFixed(2)} m · coconut +${rise(cbox, 5.4).toFixed(2)} m`); }
{ const ids = new Set(), a = M.dateTrunk.attributes.aNut; for (let i = 0; i < a.count; i++) if (a.getW(i) > 1.5) ids.add(a.getW(i));
  const fb = new THREE.Box3().setFromBufferAttribute(M.dateFronds.attributes.position), tb = new THREE.Box3().setFromBufferAttribute(M.dateTrunk.attributes.position);
  ok(ids.size === 4 && fb.max.y - 5.8 > 0.4 && tb.max.x - tb.min.x > 0.6, `the date palm: a thick trunk, stiff fronds held up (+${(fb.max.y - 5.8).toFixed(2)} m), four date clusters each its own (${[...ids].join(',')})`); }
{ const c = M.cabbageTrunk.attributes.color; let r = 0, b = 0; for (let i = 0; i < c.count; i++) { r += c.getX(i); b += c.getZ(i); }
  ok(b / r > 1.15 && r / c.count > 0.85, `the cabbage tree's bark a paler, greyer cork than the oaks' brown  (blue/red ${(b / r).toFixed(2)}, light ${(r / c.count).toFixed(2)})`); }
{ const b = new THREE.Box3().setFromBufferAttribute(M.cabbageTrunk.attributes.position); ok(b.max.x - b.min.x > 1.6 && b.max.z - b.min.z > 1.6, `the cabbage tree forks into a spread of branches  ${(b.max.x - b.min.x).toFixed(1)} × ${(b.max.z - b.min.z).toFixed(1)} m`); }
{ const lite = liteTrunk(M.palmTrunk); ok(lite !== M.palmTrunk && lite.attributes.aNut && tri(lite) < tri(M.palmTrunk), `the far, lighter coconut palm keeps its coconuts told apart  ${tri(lite)} triangles`); }

// far off: the crown thinned by whole fronds (a frond's cards stay joined end to end), no more triangles than before
for (const [k, segs] of [['palmFronds', 4], ['dateFronds', 4], ['nikauFronds', 6]]) {
  const L = liteFronds(M[k], segs), P = L.attributes.position, per = 6 * segs; let joined = true;
  for (let f = 0; f < P.count / per; f++) for (let c = 0; c < segs - 1; c++) { // card c's far end is card c+1's near end
    const o = f * per + c * 6, far = new THREE.Vector3().fromBufferAttribute(P, o + 1).add(new THREE.Vector3().fromBufferAttribute(P, o + 2)).multiplyScalar(0.5);
    const near = new THREE.Vector3().fromBufferAttribute(P, o + 6).add(new THREE.Vector3().fromBufferAttribute(P, o + 11)).multiplyScalar(0.5);
    if (far.distanceTo(near) > 1e-3) joined = false;
  }
  ok(joined && tri(L) <= tri(liteCards(M[k])), `${k} far off: whole fronds kept, joined end to end, no more triangles  ${tri(L)} (cards ${tri(liteCards(M[k]))})`);
}
{ const L = liteTufts(M.cabbageTufts, 3), tufts = M.cabbageTufts.attributes.position.count / 18, kept = L.attributes.position.count / 6;
  ok(kept === tufts * 2 && tri(L) + tri(M.cabbageTrunk) < tri(liteFronds(M.palmFronds, 4)) + tri(M.palmTrunk), `a cabbage tree far off keeps every tuft (two cards of three each), still lighter than a coconut palm far off  ${kept} cards of ${tufts * 3}`); }
ok(veg.includes("FROND_SEGS[t] && mat.alphaTest ? liteFronds(g, FROND_SEGS[t])") && /const FROND_SEGS = \{ palm: 4, datepalm: 4, nikau: 6 \}/.test(veg), 'the far palms drawn with them');

// which kind where: groves along the shore, one kind a chunk
const palmKind = fn(chunks, "palmKind", "vnoise"), CH = 48;
const n = { palm: 0, nikau: 0, cabbage: 0 }; let same = 0, pairs = 0;
for (let i = -150; i < 150; i++) for (let j = -150; j < 150; j++) {
  const k = palmKind((i + 0.5) * CH, (j + 0.5) * CH); n[k]++;
  pairs++; if (palmKind((i + 1.5) * CH, (j + 0.5) * CH) === k) same++;
}
const tot = n.palm + n.nikau + n.cabbage, pc = (k) => n[k] / tot * 100;
ok(pc('palm') > 40 && pc('palm') < 60 && pc('nikau') > 20 && pc('nikau') < 38 && pc('cabbage') > 12 && pc('cabbage') < 30, `coconut palms on about half the shores, nikau and cabbage trees on the rest  ${pc('palm').toFixed(0)}% · ${pc('nikau').toFixed(0)}% · ${pc('cabbage').toFixed(0)}%`);
{ const area = (g) => { const p = g.attributes.position; let A = 0; for (let i = 0; i < p.count; i += 3) { const a = new THREE.Vector3().fromBufferAttribute(p, i), u = new THREE.Vector3().fromBufferAttribute(p, i + 1).sub(a), v = new THREE.Vector3().fromBufferAttribute(p, i + 2).sub(a); A += u.cross(v).length() / 2; } return A; };
  const mean = (n.palm * area(M.palmFronds) + n.nikau * area(M.nikauFronds) + n.cabbage * area(M.cabbageTufts)) / tot;
  ok(Math.abs(mean / 51.2 - 1) < 0.08, `along the shores as much leaf to draw in all as the coconut palms alone had  ${mean.toFixed(1)} m² a palm (51.2)`); }
ok(same / pairs > 0.85, `a grove of one kind runs on along the shore (next chunk the same kind)  ${(same / pairs * 100).toFixed(0)}%`);
ok(chunks.includes("const shoreKind = palmKind((cx + 0.5) * CHUNK, (cz + 0.5) * CHUNK);") && chunks.includes("if (t === 'palm' && b === 'beach') t = shoreKind;"), 'a chunk grows one kind of beach palm (one pair of meshes, as before: no more draws)');
ok(/s\.oasis > 0\.12 && b === 'desert' \? \(r < 0\.26 \* s\.oasis \? 'datepalm'/.test(chunks), 'the oases grow date palms of their own');

// each palm its own
const palmLean = fn(chunks, 'palmLean');
const slope = (x, z) => 3.8 - 0.08 * x; // (a beach falling toward +x: the sea; here 3 m up the sand, above where the tide makes them lean further: palm-shore-lean-test)
let mx = 0, sum = 0, toward = 0, N = 2000;
for (let q = 0; q < N; q++) { const [l, d] = palmLean('palm', (q + 0.5) / N, 10, 0, slope); mx = Math.max(mx, l); sum += l; if (Math.cos(d) > 0.4) toward++; }
ok(mx > 0.22 && mx < 0.28 && sum / N > 0.07, `coconut palms lean, some barely, some by up to ~15°  mean ${(sum / N * 57.3).toFixed(1)}° · most ${(mx * 57.3).toFixed(1)}°`);
ok(toward / N > 0.8, `and lean over toward the sea, give or take  ${(toward / N * 100).toFixed(0)}%`);
for (const t of ['nikau', 'datepalm']) { let m2 = 0; for (let q = 0; q < N; q++) m2 = Math.max(m2, palmLean(t, (q + 0.5) / N, 0, 0, slope)[0]); ok(m2 < 0.05, `the ${t === 'nikau' ? 'nikau' : 'date palms'} stand nearly straight  ≤${(m2 * 57.3).toFixed(1)}°`); }
{ const S = forestry.match(/const STRETCH = ({[^}]*})/)[1]; const ST = new Function(`return ${S}`)(); ok(ST.palm[1] >= 0.6 && ST.palm[0] + ST.palm[1] > 1.4, `coconut palms short and stout to tall and slender  ${ST.palm[0]}–${(ST.palm[0] + ST.palm[1]).toFixed(2)} of the model's height`); }
ok(veg.includes("float shown = floor(palmHash(ip, 3.) * 7.), size = mix(.7, 1.4, palmHash(ip, 7.));"), 'each palm its own number of coconuts (none to six) and their size');
{ const tex = src('textures.js'); ok(tex.includes('strap: strapTuft([10, 11].includes(new Date().getMonth()))') && tex.includes('if (flowering) { // late spring into summer (Nov, Dec)'), 'the cabbage trees in flower in November and December (creamy sprays out of the tufts)'); }
{ const tex = src('textures.js'); ok(/datepalm: \[\[G\.dateTrunk, M\.dateBark\]/.test(veg) && veg.includes('for (const mat of [M.palmBark, M.dateBark])') && tex.includes("barkDate: bark({") && tex.includes('scales: 6'), "the date palm's trunk a lattice of old leaf bases, its dates shown palm by palm as the coconuts are"); }
ok(veg.includes('spread = mix(.86, 1.16, palmHash(ip, 11.)), droop = mix(-.35, 1., palmHash(ip, 13.))'), 'each coconut palm spreads and droops its fronds its own way');
ok(veg.includes('spread = mix(.88, 1.12, palmHash(ip, 17.)), droop = mix(-.2, .5, palmHash(ip, 19.))'), 'the nikau and the date palms each spread and bow their fronds a little their own way');
ok(veg.includes("key() + (mat === M.palmBark ? '|nuts|tint' : '|nuts|dates')") && veg.includes("key() + '|fronds'") && veg.includes("key() + '|stiff'"), 'those drawn with programs of their own (not shared with the other bark and leaves)');
ok(/if \(tint === 'palm'\)/.test(chunks) && /nikau: \[\[G\.nikauTrunk, M\.palmBark\], \[G\.nikauFronds, M\.nikau, 'palm'\]\]/.test(veg) && /cabbage: \[\[G\.cabbageTrunk, M\.bark\], \[G\.cabbageTufts, M\.cabbage, 'palm'\]\]/.test(veg), "every kind keeps each palm's own leaf colour (palmShade)");

// the hook, bumping into it, felling
ok(/nikau: 0\.22, cabbage: 0\.3/.test(chunks) && /nikau: \[\[3, 0\.3\], \[6\.9, 1\.9\]\]/.test(chunks), 'a trunk to bump into and a top for the hook, for each kind');
ok(chunks.includes("tree.lx = tl * Math.cos(tree.leanDir); tree.lz = tl * Math.sin(tree.leanDir);") && chunks.includes('key: t.key, lx: t.lx, lz: t.lz })') && grapple.includes('x: t.x + (t.lx || 0) * up'), 'the hook bites a leaning palm where its trunk is at that height');
ok(forestry.includes("treeTurn(qYaw, t.rr, t.lean || 0, t.leanDir || 0)") && chunks.includes('Math.tan(tree.lean = leans[q * 2])'), 'a felled palm falls (and grows back) from its own lean');
ok(/CHOPPABLE = new Set\(\[[^\]]*'nikau', 'cabbage', 'datepalm'/.test(forestry), 'the new kinds can be felled like the coconut palm');
// the lean direction (forestry treeTurn): the top tips toward the heading
{ const turn = new Function('THREE', `const UP = new THREE.Vector3(0,1,0), qLean = new THREE.Quaternion(), leanAxis = new THREE.Vector3(); ${forestry.slice(forestry.indexOf('export function treeTurn'), forestry.indexOf('\n}\n', forestry.indexOf('export function treeTurn')) + 2).replace('export function treeTurn', 'return function treeTurn')}`)(THREE);
  const q = turn(new THREE.Quaternion(), 0.3, 0.2, 1.0), top = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  ok(Math.abs(Math.atan2(top.z, top.x) - 1.0) < 1e-3 && Math.abs(Math.acos(top.y) - 0.2) < 1e-3, `a palm tips toward its heading by its lean (as the hook reckons it)  ${Math.atan2(top.z, top.x).toFixed(3)} rad · ${Math.acos(top.y).toFixed(3)} rad`); }
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
