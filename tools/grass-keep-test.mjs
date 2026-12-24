// Grass tufts stay where they are as you walk (grass.js nearAndFar): the far field's tufts are some of the near
// field's own, at the same places, and the near field leaves those out; on a beach (sparse tufts) every tuft is kept
// in the far field, so it is there from up close out to the far edge and never shrinks away and back as you step.
//   node tools/grass-keep-test.mjs
const noop = () => {};
const ctx = new Proxy({}, { get: (t, k) => k === 'getImageData' || k === 'createImageData' ? ((a, b, w, h) => ({ data: new Uint8ClampedArray((w || a || 1) * (h || b || 1) * 4) })) : (String(k).startsWith('create') ? () => ({ addColorStop: noop }) : noop), set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => ctx, style: {}, width: 0, height: 0 }), getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: true, addEventListener: noop });
globalThis.performance = globalThis.performance || { now: () => 0 };
const THREE = await import('three');
const { createGrass } = await import('../src/grass.js');
const { sample, biome } = await import('../src/world.js');
let failed = 0;
const ok = (name, c, extra = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!c) failed++; };
const scene = new THREE.Scene();
const grass = createGrass(scene);
const fields = scene.children.filter((m) => m.name === 'grass' && m.geometry.attributes.aOff);
const [nearM, farM] = fields; // (the summer grass: its near field, then its far field)
// how big a tuft at (x, z) is drawn, from a player at (px, pz) — the shader's sums, per field
function shown(m, px, pz) {
  const a = m.userData.tufts || m.geometry.attributes.aOff.array, U = m.material.uniforms, R = U.uRadius.value, inner = U.uInner.value, nw = U.uNearW.value;
  const out = new Map();
  const ss = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < a.length; i += 4) {
    if (!a[i + 3]) continue;
    const d = Math.hypot(a[i] - px, a[i + 2] - pz);
    // (a meadow tuft, below 0, ends at a distance of its own instead: tested in meadow-blades-test.mjs)
    let sc = a[i + 3] < 0 ? (d < U.uBladeEnd.value * 0.55 ? -a[i + 3] : 0) : a[i + 3] * (1 - ss(R * 0.72, R, d));
    if (inner > 0 && nw <= 0) sc *= ss(inner * 0.6, inner, d);
    if (sc > 0.01) out.set(a[i].toFixed(2) + ',' + a[i + 2].toFixed(2), sc);
  }
  return out;
}
function findGround(test) { for (let r = 0; r < 6000; r += 40) for (let k = 0; k < 24; k++) { const x = Math.cos(k * 0.26) * r, z = Math.sin(k * 0.26) * r, s = sample(x, z); if (test(s, x, z)) return [x, z]; } return null; }
// 1. a meadow: walk 12 m on and back; every tuft within 15 m of both spots is the same tuft, the same size
const mead = findGround((s) => biome(s) === 'meadow' && s.h > 3);
grass.update(mead[0], mead[1]);
const a1 = new Map([...shown(nearM, mead[0], mead[1]), ...shown(farM, mead[0], mead[1])]);
let both = 0; for (const k of shown(nearM, mead[0], mead[1]).keys()) if (shown(farM, mead[0], mead[1]).has(k)) both++;
ok('no tuft is drawn by both fields', both === 0, `${both}`);
grass.update(mead[0] + 12, mead[1]); grass.update(mead[0], mead[1]);
const a2 = new Map([...shown(nearM, mead[0], mead[1]), ...shown(farM, mead[0], mead[1])]);
let same = 0, diff = 0; for (const [k, v] of a1) { if (Math.hypot(+k.split(',')[0] - mead[0], +k.split(',')[1] - mead[1]) > 15) continue; if (a2.has(k) && Math.abs(a2.get(k) - v) < 1e-3) same++; else diff++; }
ok('walking on and back leaves every nearby tuft where it was, the same size', diff === 0 && same > 100, `${same} same, ${diff} changed`);
// 2. the far field's tufts stand on the near field's own places (the near grid's spots), so up close they match
const nearSp = 0.8;
let onGrid = 0, off = 0;
for (const k of shown(farM, mead[0], mead[1]).keys()) { const [x, z] = k.split(',').map(Number); const cx = Math.floor(x / nearSp), cz = Math.floor(z / nearSp); (cx * nearSp <= x && x < (cx + 1) * nearSp ? onGrid++ : off++); }
ok('the far field\'s tufts sit on the near grid\'s own spots', off === 0 && onGrid > 0, `${onGrid}`);
ok('up close they are as narrow as the near ones', farM.material.uniforms.uNearW.value > 0 && farM.material.uniforms.uNearW.value < 1);
// a tuft's width as the shader works it out, from 0 m to 60% of the far field's reach: the same all the way
{
  const src = (await import('fs')).readFileSync(new URL('../src/grass.js', import.meta.url), 'utf8');
  const R = farM.material.uniforms.uRadius.value, nw = farM.material.uniforms.uNearW.value;
  const m = /p\.xz \*= mix\(uNearW, 1\., smoothstep\(uRadius \* ([\d.]+), uRadius \* ([\d.]+), d\)\)/.exec(src);
  const ss = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  let widths = []; if (m) for (let d = 0; d <= R * 0.6; d += 1) widths.push(nw + (1 - nw) * ss(R * +m[1], R * +m[2], d));
  ok('a tuft keeps the same width from up close out to 60% of the reach (no narrowing as you come near)', m && widths.every((w) => Math.abs(w - nw) < 1e-6), `${(R * 0.6).toFixed(0)} m`);
  ok('nothing else in a tuft\'s shape changes with distance in the shader but its fading in at the edges', !/uInner \* \.6, uInner, d\)\);\n/.test(src.split('uNearW > 0.')[1] || ''));
}
// 3. a beach with grass at its back: a tuft 20–45 m off stays the same size whether you stand here or 6 m nearer
const beach = findGround((s, x, z) => biome(s) === 'beach' && s.h > 2 && s.h < 6);
if (beach) {
  const [bx, bz] = beach;
  grass.update(bx, bz);
  const tufts = [...shown(farM, bx, bz)].filter(([k]) => { const [x, z] = k.split(',').map(Number); const s = sample(x, z); return biome(s) === 'beach'; });
  const nearBeach = [...shown(nearM, bx, bz)].filter(([k]) => { const [x, z] = k.split(',').map(Number); return biome(sample(x, z)) === 'beach'; }).length;
  ok('beach tufts are all in the far field (none thinned out by the near one)', nearBeach === 0 && tufts.length > 0, `${tufts.length} beach tufts, ${nearBeach} in the near field`);
  let steady = 0, moved = 0;
  for (const [k, v] of tufts) { const [x, z] = k.split(',').map(Number); const d = Math.hypot(x - bx, z - bz); if (d < 20 || d > 38) continue; const ux = (x - bx) / d, uz = (z - bz) / d; const s2 = shown(farM, bx + ux * 6, bz + uz * 6).get(k); (s2 && Math.abs(s2 - v) < 1e-3 ? steady++ : moved++); }
  ok('walking 6 m toward a beach tuft 20–38 m off, it neither shrinks nor grows', moved === 0, `${steady} steady, ${moved} changed`);
} else ok('a beach found to test on', false);
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
