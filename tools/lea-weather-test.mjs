// The great meadows' weather (src/leaWeather.js): a plain blue day most of the time, about one thing else a day and every kind of it in turn, never
// snow; after every rain a rainbow while the sun is up; the same for everyone; and nothing that jumps.
//   node tools/lea-weather-test.mjs
import { readFileSync } from 'node:fs';
const { leaSky, leaEvent, KINDS, PLAIN } = await import('../src/leaWeather.js');
let bad = 0; const ok = (m, c, i = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m} ${i}`); if (!c) bad++; };
const read = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const D0 = 1910000, N = 600, count = {}; let twice = 0, out = 0;
for (let d = D0; d < D0 + N; d++) { const e = leaEvent(d); count[e.kind] = (count[e.kind] || 0) + 1; if (leaEvent(d + 1).kind === e.kind) twice++; if (e.from < 0.15 || e.to > 0.72) out++; }
ok('one thing a day, and every kind comes round', KINDS.every((k) => count[k] >= N * 0.12), JSON.stringify(count));
ok('never the same two days running, and over before the sunset', twice === 0 && out === 0);
let plain = 0, all = 0, dark = 0, noBow = 0, rains = 0, states = new Set(); const STEP = 1 / 960;
for (let d = D0; d < D0 + 60; d++) {
  let wet = false, bow = 0, late = 0;
  for (let t = 0; t < 1; t += STEP) { const s = leaSky(d + t); all++; states.add(s.state); if (!s.kind) plain++; if (s.state === 'rain' || s.state === 'storm') { wet = true; if (s.bow > 0) bow = -9; } if (s.bow > 0.5) { bow++; if (t > 0.79 || t < 0.25) dark++; late = t; } }
  if (wet) { rains++; if (bow < 90) noBow++; } else if (bow) noBow++;
}
ok('most of the day is the plain day', plain / all > 0.6 && plain / all < 0.85, `${((100 * plain) / all).toFixed(0)} %`);
ok('after every rain, and only then, a rainbow stands for a minute and a half at the least', rains >= 25 && noBow === 0, `${rains} rains`);
ok('always by daylight', dark === 0); ok('never snow', ![...states].some((s) => /snow/i.test(s)), [...states].join(' '));
ok('the same for everyone at the same moment', JSON.stringify(leaSky(D0 + 0.5)) === JSON.stringify(leaSky(D0 + 0.5)) && !/Math\.random|Date\.now/.test(read('leaWeather.js')));
ok('any one of them can be looked at by name', KINDS.every((k) => leaSky(D0 + 0.5, k).kind === k) && leaSky(D0 + 0.5, 'rainbow').bow === 1 && leaSky(D0 + 0.5, 'fair').kind === null && PLAIN.bow === 0);
/* and what hangs on it */
const W = await (async () => { const noop = () => {}; globalThis.devicePixelRatio = 1; globalThis.matchMedia ??= () => ({ matches: false }); const { createWeather } = await import('../src/weather.js'); return createWeather({ add: noop }); })();
const cam = { position: { x: 0, y: 0, z: 0 } }, go = (s, bio = {}, alt = 0) => { let o; for (let i = 0; i < s * 10; i++) o = W.update(0.1, cam, { cold: 0, desert: 0, ...bio }, { night: 0 }, alt); return o; };
W.steer('fair', { cover: 0.6 }); const a = go(120).cover; W.steer('rain'); const b = go(120), r = b.rain; W.steer(null); ok('the sky turns to it, with as much cloud as it says, and lets go again', Math.abs(a - 0.6) < 0.01 && r > 0.7 && b.cover > 0.85);
W.steer('fog', null, true); ok('set down there one finds the weather that is, not the one that was', go(0.1).fog > 0.8);
const main = read('main.js'), sky = read('sky.js');
ok('no snow falls on its hills, however high', /standY \* \(1 - leaView\.near\)/.test(main) && go(60, {}, 80).snow > 0.1 && go(60, {}, 0).snow < 0.01);
ok('the wind in its grass runs with it', /windTime\.value = now \/ 1000 \+ leaView\.gust/.test(main));
ok('its rainbow is its own, and the common one stays away', /uRainbow\.value = \(1 - lea\)/.test(sky) && /uBow\.value\.w = bow \* lea/.test(sky));
console.log(bad ? `\n${bad} failed` : '\nall good'); process.exit(bad ? 1 : 0);
