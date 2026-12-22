// Headless checks for the lightning and its thunder (lightning.js, thunder.js):
//   · the thunder comes d / 343 m/s after the flash; near: a sharp crack, loud; far: low (the air takes the high
//     notes), quieter and rolling on longer;
//   · each bolt runs unbroken from the cloud base (~1.6 km up, as seen from d away) down to the horizon, with some
//     branches, within its budget of segments;
//   · each strike has a way and a distance (weather.js); the sound is made on the spot through sfx.synth, and plays
//     on a stand-in audio context without a slip.
//
//   node tools/lightning-test.mjs
import { readFileSync } from 'fs';
import { thunderDelay, thunderOf, playThunder, SOUND_SPEED } from '../src/thunder.js';
import { boltShape } from '../src/lightning.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

ok('a kilometre off: thunder about three seconds after the flash', Math.abs(thunderDelay(1000) - 1000 / 343) < 1e-9 && SOUND_SPEED === 343 && thunderDelay(1029) > 2.99 && thunderDelay(1029) < 3.01);
const near = thunderOf(500), far = thunderOf(6000);
ok('near: a sharp crack, loud; far: no crack, low, quieter, longer', near.crack > 0.5 && far.crack === 0 && far.cut < near.cut / 4 && far.vol < near.vol && far.len > near.len, JSON.stringify({ near, far }));

let rs = 1; const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
let joined = true, reachTop = true, reachGround = true, branches = 0, maxSeg = 0;
for (let k = 0; k < 200; k++) {
  const d = 500 + rnd() * 7500, segs = boltShape(rnd() * 6.28, d, rnd);
  maxSeg = Math.max(maxSeg, segs.length);
  const main = segs.filter((s) => s[4] === 0);
  if (Math.abs(main[0][1] - Math.atan2(1600, d)) > 1e-9) reachTop = false;
  if (Math.abs(main[main.length - 1][3]) > 1e-9) reachGround = false;
  for (let i = 1; i < main.length; i++) if (Math.abs(main[i][0] - main[i - 1][2]) > 1e-9 || Math.abs(main[i][1] - main[i - 1][3]) > 1e-9) joined = false;
  if (segs.some((s) => s[4] > 0)) branches++;
}
ok('every bolt runs unbroken from the cloud base to the horizon', joined && reachTop && reachGround);
ok('most have branches; never past the budget', branches > 120 && maxSeg <= 160, `(${branches}/200 branched, at most ${maxSeg} segments)`);

// on a stand-in audio context
const node = () => ({ connect(n) { return n || this; }, start() {}, stop() {}, frequency: { value: 0 }, Q: { value: 0 }, gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} }, type: '', buffer: null });
const ctx = { currentTime: 10, sampleRate: 8000, createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }), createBufferSource: node, createBiquadFilter: node, createGain: node };
let threw = null; try { playThunder(ctx, node(), 400); playThunder(ctx, node(), 7000); } catch (e) { threw = e; }
ok('it plays (near and far) without a slip', !threw, threw ? threw.message : '');

const wx = readFileSync(new URL('../src/weather.js', import.meta.url), 'utf8'), sfx = readFileSync(new URL('../src/sfx.js', import.meta.url), 'utf8'), main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok('each strike has a way and a distance (weather.js)', wx.includes('out.strike++; out.strikeAz') && wx.includes('out.strikeDist = 500 +'));
ok('the sound goes through the world bus (sfx.synth: its level, mute and muffle apply)', sfx.includes('synth(fn) { if (!ctx || ctx.state !== \'running\' || !on) return; try { fn(ctx, master); }'));
ok('drawn and heard every frame, no bolt seen indoors', main.includes('lightning.update(sky, now / 1000, indoorsNow())'));
ok('its shader is compiled with the rest', readFileSync(new URL('./lens-glsl-check.mjs', import.meta.url), 'utf8').includes('LIGHTNING_SHADERS'));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
