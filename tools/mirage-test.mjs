// Headless checks for the mirage over hot ground (post.js):
//   · only a band just under the horizon, only far off, only over hot ground through the middle of a clear day
//     (the desert, the salt flats), never at night, in rain or under cloud;
//   · it shows what lies the same angle above the horizon (the ray bent back up), and the air over it wavers.
//
//   node tools/mirage-test.mjs
import { readFileSync } from 'fs';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const post = readFileSync(new URL('../src/post.js', import.meta.url), 'utf8'), main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

ok('a band just under the horizon (about 0.1–2.6° down)', post.includes('smoothstep(-.045, -.012, el) * (1. - smoothstep(-.004, .002, el))'));
ok('only far off (70 m and more), never the sky itself', post.includes('smoothstep(70., 160., z) * (1. - step(.999997, d))'));
ok('the ray bent back up: the same angle above the horizon', post.includes('vec3 rr = ray - 2. * el * uUpView;'));
// mirrored about the horizon: el → −el, the rest kept
{
  const up = [0, 0.97, 0.243], n = Math.hypot(...up), u = up.map((x) => x / n), ray = [0.1, -0.03, -0.99], rl = Math.hypot(...ray), r = ray.map((x) => x / rl);
  const el = r[0] * u[0] + r[1] * u[1] + r[2] * u[2], rr = r.map((x, i) => x - 2 * el * u[i]);
  const el2 = rr[0] * u[0] + rr[1] * u[1] + rr[2] * u[2];
  ok('the bent ray looks as far above the horizon as the pixel is below it', Math.abs(el2 + el) < 1e-12 && Math.abs(Math.hypot(...rr) - 1) < 1e-12);
}
ok('the air over it wavers', post.includes('the air over hot ground wavers'));
ok('hot ground only: the desert, the salt flats, a clear day\'s middle, no rain, by day', main.includes('Math.min(1, bio.desert * 1.2 + bio.salt) * mid * clear * (1 - (sky.rain || 0)) * env.light.day'));
ok('the up direction is known whenever the light is drawn', post.includes("uniforms.uUpView.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);\n"));

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
