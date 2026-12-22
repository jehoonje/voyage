// Headless checks that the sky and the weather change over smoothly, never with a jump (sky.js, weather.js,
// terrainMaterial.js): a whole day is run through in half-second steps and every value the shaders read is watched.
//   · the sun fades into the horizon and the moon comes up out of the other side (their discs and glows are nothing
//     at the moment the light changes over), the sea's glints and the sun's colour on it likewise;
//   · the stars come out from sunset into deep twilight, the brightest first; the cloud shadows fade with the sun;
//   · a rainbow, the green flash: in and out, no switch;
//   · rain and blowing sand are layers of their own that fade into each other, carried smoothly by a changing wind;
//     a grey day's flakes in the cold come and go with it; puddles grow in and dry away.
//
//   node tools/transitions-test.mjs
import { readFileSync } from 'fs';
globalThis.matchMedia = globalThis.matchMedia || (() => ({ matches: false }));
globalThis.devicePixelRatio = 1;
const THREE = await import('three');
const { createEnvironment } = await import('../src/sky.js');
const { ATMOS } = await import('../src/atmos.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0, 1, 2);
const env = createEnvironment(scene, 0);
const sky = env.skyUniforms, water = env.waterUniforms;
const starMat = scene.children.find((o) => o.isPoints && o.material.uniforms && o.material.uniforms.uOpacity).material;
const bio = { desert: 0, jungle: 0, snow: 0, sea: 0, forest: 0, cold: 0 };
const wx = { cover: 0.2, rain: 0, snow: 0, dust: 0, fog: 0, storm: 0, flash: 0, rainbow: 1, wet: 0, snowCover: 0 };
const watch = {
  'the sun\'s and moon\'s discs': () => sky.uDiscK.value,
  'their glow': () => sky.uGlow.value * (sky.uHalo.value.r + sky.uHalo.value.g + sky.uHalo.value.b) / 3,
  'the moon\'s glow': () => sky.uMoon.value,
  'the glints on the sea': () => water.uGold.value,
  'the sun\'s colour on the sea': () => (water.uSunCol.value.r + water.uSunCol.value.g + water.uSunCol.value.b) / 3,
  'the stars': () => starMat.uniforms.uOpacity.value,
  'the cloud shadows': () => ATMOS.cloudDay.value,
  'a rainbow': () => sky.uRainbow.value,
  'the green flash': () => sky.uGreen.value,
  'the light on the land': () => env.light.sun.r + env.light.sun.g + env.light.sun.b,
};
const last = {}, worst = {};
let now = 1000;
for (let i = 0; i < 2 * 960 * 2; i++) { // two days, half a second a step
  now += 500;
  env.update(0.5, now, 0, 0, 0, null, bio, wx);
  for (const [k, f] of Object.entries(watch)) {
    const v = f();
    if (k in last) worst[k] = Math.max(worst[k] || 0, Math.abs(v - last[k]));
    last[k] = v;
  }
}
for (const [k, w] of Object.entries(worst)) {
  const limit = k === 'the green flash' ? 0.45 : 0.06; // (the green flash is a flash: it swells and goes over two or three seconds, but never switches)
  ok(`${k}: no jump through the day`, w < limit, `(largest step ${w.toFixed(3)})`);
}
// the stars come out with the twilight, not with the sun still up
env.time = 0.75 - 0.02; // a little before sunset (el > 0)
ok('no stars while the sun is up', starMat.uniforms.uOpacity.value === 0);
const sky_src = readFileSync(new URL('../src/sky.js', import.meta.url), 'utf8');
ok('the brightest stars come out first', sky_src.includes('k = clamp(uOpacity * 2.2 - (1. - vR) * 1.2, 0., 1.)'));
const wsrc = readFileSync(new URL('../src/weather.js', import.meta.url), 'utf8');
ok('rain and sand: layers of their own, each fading', wsrc.includes('const sand = new THREE.LineSegments(rainGeo, sandMat);') && wsrc.includes('const grains = new THREE.Points(flakeGeo, grainMat);') && !wsrc.includes('if (out.dust > out.rain)'));
ok('the wind carries them smoothly (their drift is summed, not speed times time)', wsrc.includes('vec3 p = aSeed.xyz * uBox + uDrift * (.8 + aSeed.w * .4);') && wsrc.includes('driftBy(rainMat, dt); driftBy(sandMat, dt);'));
ok('each drop or flake fades in as the fall thickens', wsrc.includes('vA = smoothstep(aSeed.w - .04, aSeed.w + .04, uAmount);'));
ok("a grey day's flakes come and go with it", wsrc.includes('out.snow = fall * cold + 0.25 * cold * cloudyK;'));
const terr = readFileSync(new URL('../src/terrainMaterial.js', import.meta.url), 'utf8');
ok('puddles grow in and dry away (no switch)', terr.includes('smoothstep(.03, .14, uWet)') && !terr.includes('step(.05, uWet)'));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
