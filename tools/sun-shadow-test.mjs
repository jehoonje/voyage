// The grass takes the sun's shadow as the ground and the trees do (sunShadow.js): the sun is two lights taking turns
// (sky.js), and the resting one's shadow map is old; three's getShadowMask multiplied both maps in, so the old one's
// shadows (yours a step behind) lay on the grass alone and every grass pixel read two maps. Now each map counts by its
// light's own strength, as on the ground, and a light at rest is not read at all. Compiled with two shadowed lights
// by lens-glsl-check (grass-shadowed, meadow-blades-shadowed).
import { readFileSync } from 'node:fs';
import { SUN_SHADOW_W } from '../src/sunShadow.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
for (const f of ['grass.js', 'meadowBlades.js']) {
  const s = readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
  ok(s.includes('float sunLit = sunShadowW();') && !s.includes('getShadowMask();') && s.includes('${SUN_SHADOW_W}'), `${f}: the sun's shadow weighted light by light`);
}
ok(/if \( wi > 0\. \) \{/.test(SUN_SHADOW_W) && SUN_SHADOW_W.includes('return w > 0. ? s / w : 1.;'), 'a light at rest not read; the others by their strength');
ok(SUN_SHADOW_W.includes('#pragma unroll_loop_start') && SUN_SHADOW_W.includes('for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ )'), 'unrolled as three unrolls its own (a constant index into the shadow maps)');
const sky = readFileSync(new URL('../src/sky.js', import.meta.url), 'utf8');
ok((sky.match(/l\.castShadow = true;/g) || []).length === 1 && sky.includes('for (const l of [sun, sun2]) {'), "the sun's two lights the only shadow-casting lights in the world (three lists them first, so light i is map i)");
const g = readFileSync(new URL('./lens-glsl-check.mjs', import.meta.url), 'utf8');
ok(g.includes("GRASS['grass-shadowed']"), 'compiled with two shadowed lights');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
