// Lighter far trees (vegetation.js liteParts, chunks.js cull): a chunk far from the eye draws its tall trees with a
// simplified trunk and half the leaf cards (grown to keep the crown full), sharing the per-tree fade; on a phone its
// ground cover is left out. And ?perf counts real draws per scene group (perfHud.js).
//   node tools/tree-lod-test.mjs
import { readFileSync } from 'fs';
const noop = () => {};
const ctx = new Proxy({}, { get: (t, k) => k === 'getImageData' || k === 'createImageData' ? ((a, b, w, h) => ({ data: new Uint8ClampedArray((w || a || 1) * (h || b || 1) * 4) })) : (String(k).startsWith('create') ? () => ({ addColorStop: noop }) : noop), set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => ctx, style: {}, width: 0, height: 0 }), getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: true, addEventListener: noop });
const { TYPES, TALL, liteParts } = await import('../src/vegetation.js');
let failed = 0;
const ok = (name, c, extra = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!c) failed++; };
const tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
let sumF = 0, sumL = 0, attrs = true, grown = true;
for (const t of TALL) {
  const L = liteParts(t); if (!L) { ok(`${t} has a lighter self`, false); continue; }
  const F = TYPES[t];
  ok(`${t}: same parts in the same order`, L.length === F.length);
  F.forEach(([g], i) => { for (const n in g.attributes) if (!L[i].attributes[n]) attrs = false; });
  const f = F.reduce((a, [g]) => a + tri(g), 0), l = L.reduce((a, g) => a + tri(g), 0);
  sumF += f; sumL += l;
  // a crown's kept cards are grown: the biggest card's edge in the lighter crown is longer than in the whole one
  const crownI = F.findIndex(([g, m]) => m.alphaTest && !g.index && g.attributes.position.count > 60);
  if (crownI >= 0) {
    const edge = (g) => { const P = g.attributes.position, d = (i, j) => Math.hypot(P.getX(j) - P.getX(i), P.getY(j) - P.getY(i), P.getZ(j) - P.getZ(i)); let m = 0; for (let i = 0; i < P.count; i += 6) m = Math.max(m, d(i, i + 1), d(i + 1, i + 2)); return m; }; // (along or across: a palm's far fronds are widened only: lite.js liteFronds)
    if (!(edge(L[crownI]) > edge(F[crownI][0]) * 1.2)) grown = false;
  }
  console.log(`  ${t}: ${f} → ${l} triangles`);
}
ok('the lighter trees keep every attribute the shaders read', attrs);
ok('their leaf cards are grown so the crown stays full', grown);
ok('a far wood draws well under 60% of the triangles', sumL < sumF * 0.6, `${sumL} of ${sumF}`);
ok('rocks, cactus and ground cover have no lighter self', !liteParts('rock') && !liteParts('fern') && !liteParts('cactus'));
const chunks = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
ok('a far chunk swaps its trees\' geometry, sharing the per-tree fade', chunks.includes("alt.setAttribute('aFade', fade);") && chunks.includes('m.geometry = m.userData.lod[far ? 1 : 0];'));
ok('far is measured from the eye (a glider high up sees most chunks far)', /Math\.hypot\(c\.sphere\.center\.x - camera\.position\.x, c\.sphere\.center\.y - camera\.position\.y/.test(chunks));
ok('on a phone a far chunk\'s ground cover is left out', chunks.includes('if (m.userData.low) m.visible = !far && (!m.userData.close || c.close);') && chunks.includes('LOD_ON && TOUCH && LOW_GROWTH.has(t)'));
ok('both geometries are disposed with the chunk', chunks.includes('for (const g of new Set([m.geometry, ...(m.userData.lod || [])]))'));
ok('?lod=0 turns it off to compare', chunks.includes('lod=0'));
ok('a trunk\'s shadow comes from its lighter copy, sharing the trees\' places, seen only by the shadow cameras', chunks.includes('sh.instanceMatrix = im.instanceMatrix;') && chunks.includes('sh.layers.set(SHADOW_ONLY)') && chunks.includes('m.userData.shadowBy.castShadow = cast;'));
ok('the crowns keep their own shadow (the dappled light through the leaves), but the meadows\' giants', chunks.includes("if ((lg.index || t === 'spire') && TALL.has(t))"));
const hud = readFileSync(new URL('../src/perfHud.js', import.meta.url), 'utf8');
ok('?perf counts real draws (main pass and shadows) per scene group, by triangles', hud.includes('renderer.renderBufferDirect = (camera, sc, geometry, material, object, group) =>') && hud.includes("'veg ' + o.name"));
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
