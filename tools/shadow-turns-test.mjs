// Headless check for the sun's two shadow maps (src/sky.js): while the two lights cross-fade, their maps are drawn
// on alternate frames (one a frame, each at least every other frame); otherwise only the light in use is drawn.
//
// That is the land; what moves is drawn into both, every frame, over the land laid by (src/moverShade.js).
//
//   node tools/shadow-turns-test.mjs
import * as THREE from 'three';
const noop = () => {};
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.devicePixelRatio = 1;
globalThis.document = { createElement: () => ({ getContext: () => null, style: {} }), getElementById: () => null, documentElement: { lang: 'en' } };
const { createEnvironment } = await import('../src/sky.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const scene = new THREE.Scene();
const env = createEnvironment(scene, 0.35);
const camera = new THREE.PerspectiveCamera();
const lights = [];
scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) lights.push(o); });
ok('two shadowed sun lights', lights.length === 2);

let frames = 0, fading = 0, both = 0, still = 0, worstGap = 0, outside = 0, outsideExtra = 0;
const since = [0, 0]; let splitWrong = 0, strayed = 0; const stood = lights.map(() => new THREE.Vector3());
const bio = { desert: 0, jungle: 0, forest: 0, meadow: 1, sea: 0, snow: 0, cold: 0 };
const wx = { cover: 0.3, rain: 0, snow: 0, dust: 0, fog: 0, storm: 0, flash: 0, rainbow: 0, wet: 0, snowCover: 0 };
let now = 1000;
for (let f = 0; f < 60 * 60; f++) { // a minute at 60 fps
  now += 1000 / 60;
  env.update(1 / 60, now, f * 0.17, 0, 0, camera, bio, wx);
  const lit = lights.map((l) => l.intensity > 0);
  const drawn = lights.map((l) => l.shadow.autoUpdate || l.shadow.needsUpdate); // as three decides it
  lights.forEach((l, i) => { if (l.shadow.split !== (lit[0] && lit[1])) splitWrong++; if (l.shadow.split && !drawn[i] && !l.position.equals(stood[i])) strayed++; stood[i].copy(l.position); });
  for (const l of lights) l.shadow.needsUpdate = false;
  frames++;
  if (lit[0] && lit[1]) {
    fading++;
    if (drawn[0] && drawn[1]) both++;
    for (let i = 0; i < 2; i++) { since[i] = drawn[i] ? 0 : since[i] + 1; worstGap = Math.max(worstGap, since[i]); }
  } else {
    outside++;
    for (let i = 0; i < 2; i++) { if (drawn[i] && !lit[i]) outsideExtra++; if (lit[i] && !drawn[i]) still++; since[i] = 0; }
  }
}
ok('the two lights cross-fade most of the time', fading > frames * 0.6, `${(100 * fading / frames).toFixed(0)}% of frames`);
ok('while they fade, only one map is drawn a frame (bar the first frame of a fade)', both <= 30, `${both} frames with both`);
ok('each fading map is at most a frame old', worstGap <= 1, `gap ${worstGap}`);
ok('outside a fade the light in use is drawn every frame, and the one at rest never', still === 0 && outsideExtra === 0);
ok('both are marked for the moving things while they fade, neither outside', splitWrong === 0, `${splitWrong}`);
ok('a light whose turn it isn\'t stays where its land was drawn from, though you run', strayed === 0, `${strayed}`);

{ // the shadow pass itself, with a renderer that only writes down what it is asked to draw
  const { freshShadows } = await import('../src/moverShade.js');
  const props = new Map(), P = (rt) => { if (!props.has(rt)) props.set(rt, {}); return props.get(rt); }, into = new Map(); let target = null, bound = {}, wholes = 0, blits = 0;
  const r = {
    properties: { get: P }, state: { bindFramebuffer: (k, f) => { bound[k] = f; } }, getContext: () => ({ READ_FRAMEBUFFER: 'r', DRAW_FRAMEBUFFER: 'd', blitFramebuffer() { blits++; into.set(bound.d, [...into.get(bound.r)]); } }),
    getRenderTarget: () => target, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, initRenderTarget: (rt) => { P(rt).__webglFramebuffer = rt; }, setRenderTarget: (rt) => { target = rt; if (rt) P(rt).__webglFramebuffer = rt; }, clear() { wholes++; into.set(target, []); },
    shadowMap: { enabled: true, autoUpdate: true, needsUpdate: false, render(ls, s) { for (const l of ls) { if (!l.shadow.autoUpdate && !l.shadow.needsUpdate) continue; l.shadow.map ||= new THREE.WebGLRenderTarget(8, 8); r.setRenderTarget(l.shadow.map); r.clear(); const go = (o) => { if (o.isMesh && o.castShadow) into.get(l.shadow.map).push(o.name + '@' + o.position.x); o.children.forEach(go); }; go(s); l.shadow.needsUpdate = false; } target = null; } },
  };
  freshShadows(r);
  const world = new THREE.Scene(), mesh = (name) => { const m = new THREE.Mesh(new THREE.BufferGeometry()); m.name = name; m.castShadow = true; world.add(m); return m; }, tree = mesh('tree'), runner = mesh('runner'), eye = new THREE.PerspectiveCamera(), two = [0, 1].map(() => ({ shadow: { autoUpdate: false, needsUpdate: false, split: false, map: null } }));
  const frame = (split, due) => { runner.position.x++; world.updateMatrixWorld(true); wholes = blits = 0; two.forEach((l, i) => { l.shadow.split = split; l.shadow.autoUpdate = !split && i === 0; l.shadow.needsUpdate = split && i === due; }); r.shadowMap.render(two, world, eye); return two.map((l) => (into.get(l.shadow.map) || []).join(' ')); };
  frame(false); const one = frame(false); ok('outside a fade the one map is drawn whole', wholes === 1 && one[0] === 'tree@0 runner@2' && blits === 0);
  tree.position.x = 5; tree.matrixAutoUpdate = true; let bad = 0, most = 0; frame(true, 1); const first = wholes; frame(true, 0); // (the runner sets off: once, both are drawn anew)
  for (let f = 1; f < 10; f++) { const m = frame(true, f % 2); most = Math.max(most, wholes); for (const t of m) if (!t.includes('tree@5') || !t.endsWith('runner@' + runner.position.x) || t.split('runner').length !== 2) bad++; }
  ok('in a fade the runner is where they are in both maps, every frame, once; the land is there too', bad === 0, `${bad}`); ok('and the land is drawn into one map a frame', most === 1 && first === 2);
  frame(false); tree.name = 'oak'; frame(false); const m = frame(true, 1); ok('a new fade starts from the land as it is, not as it was laid by in the last one', m.every((t) => t.includes('oak@5')) && wholes === 2);
  ok('nothing is left changed', tree.castShadow && runner.castShadow && target === null && eye.layers.mask === 1);
}

console.log(failed ? `\n${failed} failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
