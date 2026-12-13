// Headless check for the sun's two shadow maps (src/sky.js): while the two lights cross-fade, their maps are drawn
// on alternate frames (one a frame, each at least every other frame); otherwise only the light in use is drawn.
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
const since = [0, 0];
const bio = { desert: 0, jungle: 0, forest: 0, meadow: 1, sea: 0, snow: 0, cold: 0 };
const wx = { cover: 0.3, rain: 0, snow: 0, dust: 0, fog: 0, storm: 0, flash: 0, rainbow: 0, wet: 0, snowCover: 0 };
let now = 1000;
for (let f = 0; f < 60 * 60; f++) { // a minute at 60 fps
  now += 1000 / 60;
  env.update(1 / 60, now, 0, 0, 0, camera, bio, wx);
  const lit = lights.map((l) => l.intensity > 0);
  const drawn = lights.map((l) => l.shadow.autoUpdate || l.shadow.needsUpdate); // as three decides it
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

console.log(failed ? `\n${failed} failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
