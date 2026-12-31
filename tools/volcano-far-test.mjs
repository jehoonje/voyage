// Headless checks for the great volcanoes from far off (src/volcanoFar.js, volcanoView.js): under every fire that shows stands
// its mountain, the one you will climb (jehoon, Dec 31: "멀리서 화산볼때 산이 조금 보이면서 불이나와야 할거같아").
//   node tools/volcano-far-test.mjs
import * as THREE from 'three';
import { land } from '../src/world.js';
import { VOLCANOES, volcanoOf, volcanoesNear } from '../src/volcano.js';
import { farCone, showAt, CONE_SHOW, FIRE_SHOW, CONE_WIDE } from '../src/volcanoFar.js';
import { createVolcanoView } from '../src/volcanoView.js';
import { FAR_SHADERS, SHEETS } from '../src/farland.js';
let n = 0, bad = 0; const ok = (w, c, x = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${w}${x !== '' ? '  ' + x : ''}`); };
const made = (v, ...a) => { const it = farCone(v, ...a); let r, k = 0; do { r = it.next(); k++; } while (!r.done); return { ...r.value, k }; };

ok('the mountain is all there before any of its fire is', CONE_SHOW[1] >= FIRE_SHOW[0] && FIRE_SHOW[0] > FIRE_SHOW[1] && CONE_SHOW[0] > CONE_SHOW[1] && showAt(CONE_SHOW, 4300) === 1 && showAt(FIRE_SHOW, 4300) === 0 && showAt(FIRE_SHOW, 3900) === 1 && showAt(CONE_SHOW, 4600) === 0);
{
  let worst = 0, mean = 0, k = 0, peak = 0, side = 0, tris = 0, steps = 0, gone = true;
  for (let i = 0; i < VOLCANOES; i += 5) {
    const v = volcanoOf(i), c = made(v), rows = 24, around = c.pos.length / 3 / rows; tris = c.ix.length / 3; steps = c.k;
    // the outline, from eight sides: how high it stands against the sky, beside the land's own
    let top = 0; for (let a = 0; a < 6.283; a += 0.02) for (let r = v.rc * 0.85; r < v.rc * 1.25; r += 4) top = Math.max(top, land(v.x + Math.sin(a) * r, v.z + Math.cos(a) * r).h);
    peak = Math.max(peak, Math.abs(top - c.top));
    // half way between its corners, over the flanks
    for (let q = 0; q < around; q += 3) for (let j = 8; j < rows - 1; j++) {
      const at = [[q, j], [q, j + 1], [(q + 1) % around, j]].map(([s, t]) => (s * rows + t) * 3), m = [0, 1, 2].map((d) => (c.pos[at[0] + d] + c.pos[at[1] + d] + c.pos[at[2] + d]) / 3), e = Math.abs(m[1] + 5 - land(v.x + m[0], v.z + m[2]).h);
      worst = Math.max(worst, e); mean += e; k++;
    }
    for (let q = 0; q < around; q++) { const o = (q * rows + rows - 1) * 3; side = Math.max(side, Math.abs(Math.hypot(c.pos[o], c.pos[o + 2]) - v.R * CONE_WIDE)); gone &&= c.hot[o / 3] <= -80 && c.hot[q * rows + 12] === -40; }
    // every face looks out and up (drawn from its front only)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(c.pos, 3)); g.setIndex(new THREE.BufferAttribute(c.ix, 1)); g.computeVertexNormals(); const N = g.attributes.normal; for (let q = 0; q < N.count; q++) if (N.getY(q) <= 0) bad++;
  }
  ok('it is the land\'s own shape', mean / k < 3 && worst < 32, `${(mean / k).toFixed(1)} m off on the whole, ${worst.toFixed(0)} m at most`);
  ok('as high as the one you climb', peak < 14, peak.toFixed(1) + ' m'); ok('as broad, and faded away at its edge', side < 0.5 && gone);
  ok('light: a few thousand triangles', tris < 4600, tris); ok('worked out a little at a time', steps > 60, steps); ok('lighter still on a weak phone', made(volcanoOf(3), 64, 12).ix.length / 3 < 2500);
}
{
  const F = FAR_SHADERS.frag();
  ok('it wears the far land\'s own material', /#ifdef CONE\s+uniform float uShow;/.test(F) && /gl_FragColor = vec4\(col, foot\)/.test(F) && /gl_FragColor = vec4\(col, 1\.\)/.test(F));
  ok('the far land is laid no further than it was, nor the haze moved', SHEETS[1].reach === 1300);
}
{
  // walked in on, from well out: at no step a fire without its mountain
  const scene = new THREE.Scene(), C = () => ({ value: new THREE.Color(0.5, 0.5, 0.5) }), env = { light: { day: 1 }, skyUniforms: { uFogC: C(), uHorizon: C() } }, cam = new THREE.PerspectiveCamera(60, 1, 0.3, 3600);
  const far = { group: { visible: true }, coneMaterial: () => new THREE.ShaderMaterial({ uniforms: { uShow: { value: 1 } } }) }; let warm; const V = createVolcanoView(scene, env, far, { warm: () => new Promise((r) => { warm = r; }) });
  const v = volcanoOf(26); let lone = 0, fires = 0, first = 0, cone = 0, away = 0, missing = 0;
  const walk = (from, to, step) => { for (let D = from; D > to; D -= step) { const px = v.x + Math.sin(v.a) * D, pz = v.z + Math.cos(v.a) * D; cam.position.set(px, 20, pz); V.update(0.016, D * 16, cam, px, 12, pz, { fire: 0 }, 900, true);
    if (D > 4590 && V.group.visible) away += V.group.children.some((g) => g.isGroup && g.visible && Math.hypot(g.children[0].position.x - px, g.children[0].position.z - pz) > 4595) ? 1 : 0;
    for (const g of V.group.children) if (g.isGroup && g.visible) { const [mt, ...fire] = g.children, d = Math.hypot(mt.position.x - px, mt.position.z - pz), lit = fire.some((m) => m.visible);
      if (lit) { fires++; first = Math.max(first, d); if (!mt.visible || mt.material.uniforms.uShow.value < 0.999 || !mt.geometry.attributes.position) lone++; } else cone = Math.max(cone, d); }
    if (D < 3900 && D < from - 40 * step && !V.group.children.some((g) => g.isGroup && g.visible && Math.hypot(g.children[0].position.x - v.x, g.children[0].position.z - v.z) < 1)) missing++; } };
  for (let i = 0; i < 200; i++) V.update(0.016, i, cam, v.x + Math.sin(v.a) * 3000, 12, v.z + Math.cos(v.a) * 3000, { fire: 0 }, 900, true);
  ok('nothing shows till its shaders are built', !!warm && !V.group.children.some((g) => g.isGroup && g.visible));
  warm(); await new Promise((r) => setTimeout(r));
  walk(4900, 900, 5);
  ok('no fire without its mountain, all the way in', fires > 500 && lone === 0, `${fires} looks`); ok('the fire is still seen four kilometres off', first > 4200, first.toFixed(0) + ' m'); ok('and the mountain from a little further', cone > first, cone.toFixed(0) + ' m'); ok('none beyond that, none missing within', away === 0 && missing === 0, `${away}, ${missing}`);
  let reach = 1e9; for (let i = 0; i < VOLCANOES; i++) { const q = volcanoOf(i); for (const s of [1, -1]) { const x = q.x + Math.sin(q.a) * s * (CONE_SHOW[0] - 1), z = q.z + Math.cos(q.a) * s * (CONE_SHOW[0] - 1); if (!volcanoesNear(x, z, 3700).some((w) => w.k === q.k)) reach = 0; } } ok('each is looked for as far off as it shows', reach > 0);
}
console.log(`\n${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
