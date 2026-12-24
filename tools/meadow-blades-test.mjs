// The meadow's grass, blade by blade near the eye (meadowBlades.js), and the cards that take over from it (grass.js).
//   node tools/meadow-blades-test.mjs
import { readFileSync } from 'fs';
const noop = () => {};
const ctx = new Proxy({}, { get: (t, k) => k === 'getImageData' || k === 'createImageData' ? ((a, b, w, h) => ({ data: new Uint8ClampedArray((w || a || 1) * (h || b || 1) * 4) })) : (String(k).startsWith('create') ? () => ({ addColorStop: noop }) : noop), set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => ctx, style: {}, width: 0, height: 0 }), getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: true, addEventListener: noop });
const THREE = await import('three');
const { createGrass } = await import('../src/grass.js');
const { Cull } = await import('../src/meadowBlades.js');
const { standing } = await import('../src/turf.js');
const { sample, biome, splat, weights, meadowDry, autumnAt, winterAt } = await import('../src/world.js');
let failed = 0;
const ok = (name, c, extra = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!c) failed++; };
const scene = new THREE.Scene(), grass = createGrass(scene);
const meshes = scene.children.filter((m) => m.name === 'grass');
const [nearM, farM] = meshes, blades = meshes.filter((m) => m.geometry.attributes.aB);
const cards = [nearM, farM];
const cam = new THREE.PerspectiveCamera(60, 2, 0.3, 3600);
const aim = (x, y, z, tx, ty, tz) => { cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); };
const X = -1800, Z = 1140, H = sample(X, Z).h; // a wide meadow
const stand = (yaw = 0.6, dist = 9, up = 4.5) => { aim(X + Math.sin(yaw) * dist, H + up, Z + Math.cos(yaw) * dist, X, H + 1.3, Z); grass.update(X, Z); grass.view(cam); };
const tris = (m) => m.geometry.index.count / 3 * m.geometry.instanceCount;

stand();
ok('three levels of single blades, all drawing something in a meadow', blades.length === 3 && blades.reduce((a, m) => a + m.geometry.instanceCount, 0) > 200, blades.map((m) => m.geometry.instanceCount).join(' + ') + ' tufts');
{
  // a blade is the same blade in every level it is in
  const at = (m, blade, verts) => { const p = m.geometry.attributes.position.array, f = m.geometry.attributes.aF.array, b = m.geometry.attributes.aB.array, i = blade * verts; return [p[i * 3], p[i * 3 + 2], b[i * 4 + 1], b[i * 4 + 2], b[i * 4 + 3], ...f.slice(i * 4, i * 4 + 4)]; };
  const same = (a, b) => a.every((v, k) => Math.abs(v - b[k]) < 1e-6);
  let all = true; for (let i = 0; i < 34; i++) if (!same(at(blades[0], i, 7), at(blades[2], i, 3)) || !same(at(blades[0], i, 7), at(blades[1], i, 5))) all = false;
  ok('a blade stays the same blade from one level to the next', all);
  // and the blades a level has over the next one's are gone before the tuft goes over to it
  const ends = blades.map((m) => { const b = m.geometry.attributes.aB.array; const set = new Map(); const p = m.geometry.attributes.position.array; for (let i = 0; i < b.length / 4; i++) set.set(p[i * 3].toFixed(5) + p[i * 3 + 2].toFixed(5) + b[i * 4 + 1].toFixed(5), b[i * 4 + 2]); return set; });
  const last = (a, b) => { let far = 0; for (const [k, v] of a) if (!b.has(k)) far = Math.max(far, v); return far; };
  const R = nearM.material.uniforms.uBlades.value;
  ok('what the next level leaves out has narrowed away by then', last(ends[0], ends[1]) <= R * 0.281 && last(ends[1], ends[2]) <= R * 0.641, `${last(ends[0], ends[1]).toFixed(1)} m, ${last(ends[1], ends[2]).toFixed(1)} m`);
  ok('all gone at the end of the reach', Math.max(...ends[2].values()) <= R * 1.001, `${R} m`);
}
{
  // only what is in view is sent, and nothing in view is left out
  const cull = new Cull(); cull.look(cam); const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const all = nearM.userData.tufts, sent = new Set(), at = nearM.geometry.attributes.aOff.array; for (let i = 0; i < nearM.geometry.instanceCount; i++) sent.add(at[i * 4] + ',' + at[i * 4 + 2]);
  const U = nearM.material.uniforms, pt = new THREE.Vector3(); let missed = 0, inView = 0;
  for (let i = 0; i < all.length; i += 4) {
    if (!all[i + 3]) continue;
    pt.set(all[i], all[i + 1] + 0.6, all[i + 2]); const d = Math.hypot(all[i] - X, all[i + 2] - Z);
    if (!fr.containsPoint(pt) || d > U.uBladeEnd.value || pt.distanceTo(cam.position) < U.uBlades.value) continue;
    inView++; if (!sent.has(all[i] + ',' + all[i + 2])) missed++;
  }
  ok('no tuft in view is left out', missed === 0 && inView > 300, `${inView} in view`);
  ok('those out of view are not sent', nearM.geometry.instanceCount < all.length / 4 * 0.5, `${nearM.geometry.instanceCount} of ${all.length / 4}`);
  const was = nearM.geometry.attributes.aOff.version; grass.view(cam); ok('standing still, nothing is sent again', nearM.geometry.attributes.aOff.version === was);
}
{
  // every meadow tuft near the eye is there as single blades, where its card stood (within the pull to its cell's middle)
  const have = []; for (const m of blades) { const a = m.geometry.attributes.aOff.array; for (let i = 0; i < m.geometry.instanceCount; i++) have.push([a[i * 4], a[i * 4 + 2]]); }
  const cull = new Cull(); cull.look(cam); let lone = 0, n = 0;
  for (const m of cards) { const all = m.userData.tufts; for (let i = 0; i < all.length; i += 4) { if (!(all[i + 3] < 0)) continue; const d = Math.hypot(all[i] - cam.position.x, all[i + 1] - cam.position.y, all[i + 2] - cam.position.z); if (d > 15 || !cull.sees(all[i], all[i + 1] + 0.45, all[i + 2], 0.2)) continue; n++; if (!have.some(([x, z]) => Math.hypot(x - all[i], z - all[i + 2]) < 0.33)) lone++; } }
  ok('every meadow tuft near the eye has its blades', lone === 0 && n > 100, `${n} tufts`);
}
{
  // single blades for every land's grass but the odd tuft of a beach or a swamp; none under snow
  let wrong = 0, n = 0; const lands = new Set();
  for (const [x, z] of [[X, Z], [-144, -166], [97, 25], [-1400, 1000], [-28, -14], [-22380, -2350]]) { grass.update(x, z); for (const m of cards) { const a = m.userData.tufts; for (let i = 0; i < a.length; i += 4) if (a[i + 3]) { n++; const b = biome(sample(a[i], a[i + 2])); if (a[i + 3] < 0) lands.add(b); if ((a[i + 3] < 0) === (b === 'beach' || b === 'swamp')) wrong++; if (winterAt(a[i], a[i + 2]) > 0.97) wrong++; } } }
  ok('single blades in every land but beaches and swamps', wrong === 0 && lands.has('meadow') && lands.has('forest') && lands.has('jungle'), `${n} tufts, ${[...lands].join(', ')}`);
}
{
  // autumn: its straw stands blade by blade too, where the green grass gives way to it, and the ground beneath knows
  const AX = 9378, AZ = 1630; // (by a sky lens, on a metasequoia avenue's autumn)
  ok('it is autumn there', autumnAt(AX, AZ) > 0.95);
  aim(AX + 3, sample(AX, AZ).h + 8, AZ + 4, AX, sample(AX, AZ).h + 1, AZ); await new Promise((r) => setTimeout(r, 750)); grass.update(AX, AZ); grass.view(cam);
  let straw = 0, green = 0, off = 0;
  for (const m of blades) { const o = m.geometry.attributes.aOff.array, c = m.geometry.attributes.aCol.array; for (let i = 0; i < m.geometry.instanceCount; i++) { const a = autumnAt(o[i * 4], o[i * 4 + 2]); if (c[i * 3 + 2] < 0) { straw++; if (!a) off++; } else { green++; if (a > 0.999) off++; } } }
  ok('straw on autumn ground, green grass on the rest', straw > 60 && off === 0, `${straw} straw, ${green} green`);
  const sw = [0, 0, 0, 0], s = sample(AX, AZ); splat(s, sw, 0); ok('the ground under the straw is shaded too', standing(s, AX, AZ, sw[0]) > 0.5, standing(s, AX, AZ, sw[0]).toFixed(2));
}
{
  // what is sent, against what was drawn before (every card, seen or not: 72×72 and 70×70 tufts of six triangles)
  const before = (72 * 72 + 70 * 70) * 6;
  stand(0.6, 24, 12); const high = [...cards, ...blades].reduce((a, m) => a + tris(m), 0);
  cam.aspect = 0.46; stand(); const upright = [...cards, ...blades].reduce((a, m) => a + tris(m), 0);
  cam.aspect = 2; stand(); const wide = [...cards, ...blades].reduce((a, m) => a + tris(m), 0);
  ok('the triangles stay within bounds', upright < before * 1.15 && high < before * 1.15 && wide < before * 1.75, `was ${(before / 1000).toFixed(0)}k; held upright ${(upright / 1000).toFixed(0)}k, sideways ${(wide / 1000).toFixed(0)}k, from high up ${(high / 1000).toFixed(0)}k`);
}
{
  // from the air no single blade is drawn
  aim(X, H + 80, Z, X + 40, H, Z); grass.update(X, Z); grass.view(cam);
  ok('from a glide high up, only cards', blades.every((m) => m.geometry.instanceCount === 0) && nearM.geometry.instanceCount > 0);
}
{
  // the ground under the grass knows where it stands: every single-blade tuft on it, none where none grows
  const sw = [0, 0, 0, 0], on = (x, z) => { const s = sample(x, z); splat(s, sw, 0); return standing(s, x, z, sw[0]); };
  stand(); let bare = 0, n = 0; for (const m of cards) { const a = m.userData.tufts; for (let i = 0; i < a.length; i += 4) if (a[i + 3] < 0) { n++; if (on(a[i], a[i + 2]) < 0.5) bare++; } }
  ok('the soil is shaded wherever the meadow grass stands', bare < n * 0.02 && n > 3000, `${bare} of ${n} tufts on unshaded ground`);
  let wrong = 0, looked = 0; for (let i = 0; i < 6000; i++) { const x = (i % 80) * 71 - 2800, z = Math.floor(i / 80) * 73 - 2700, b = biome(sample(x, z)); if (!['desert', 'beach', 'sea', 'river', 'snow', 'swamp'].includes(b)) continue; looked++; if (on(x, z) > 0.15) wrong++; /* a trace at a beach's green edge, where a few blades do stand */ }
  ok('and not on sand, snow or a swamp', wrong === 0, `${looked} places looked at`);
}
{
  // sun-dried ground: patches of it, not most of the meadow, the same for the ground and the grass
  let sum = 0, some = 0, n = 0; for (let i = 0; i < 20000; i++) { const v = meadowDry((i % 200) * 13.7 - 1400, Math.floor(i / 200) * 17.3 - 900); sum += v; if (v > 0.5) some++; n++; }
  ok('some of the meadow is sun-dried', some / n > 0.04 && some / n < 0.35, `${(some / n * 100).toFixed(0)}% of it, mean ${(sum / n).toFixed(2)}`);
  const g = readFileSync(new URL('../src/grass.js', import.meta.url), 'utf8'), w = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
  ok('ground and grass go by the same patches', g.includes('meadowDry(x, z)') && w.includes('meadowDry(x, z) * open'));
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
