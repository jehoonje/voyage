// automatic resolution (autoRes.js): a phone that holds every page to 30 fps itself must not leave the picture blurry
// (33 ms is on time there), while frames really slower than that still make it smaller.
//   node tools/auto-res-test.mjs
import { createAutoRes, RES_MIN } from '../src/autoRes.js';
let fail = 0;
const ok = (n, c, x = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`); if (!c) fail++; };
// run a fake phone for `sec` seconds; frame(k) gives the frame time at scale k
function run(frame, sec, { cap = 0, from } = {}) {
  let k = 1; const r = createAutoRes({ setScale: (v) => { k = v; }, cap: () => cap });
  if (from) Object.assign(r.st, from), k = r.st.k;
  let t = 0; const ks = [];
  while (t < sec * 1000) { t += frame(k, t); r.tick(t); ks.push(k); }
  return { k, r, ks };
}
// 1. the phone holds 30 fps (Low Power Mode): 33.3 ms at every size
{
  const { k, r, ks } = run(() => 1000 / 30, 60);
  ok('a phone that holds 30 fps itself: the hold is recognised', r.st.held > 30, `aim ${r.aim().toFixed(1)} ms`);
  ok('and the picture climbs back to full', k === 1, `scale ${k}, lowest ${Math.min(...ks)}`);
  const late = run(() => 1000 / 30, 120).ks.slice(-1500);
  ok('and stays full (no stepping down and up again)', late.every((v) => v === 1));
}
// 2. the phone itself is slow: frames shrink with the pixels (GPU-bound, 60 fps at small sizes)
{
  const gpu = (k) => 22 * k * k + 4; // 26 ms at full, 13 ms at 0.65
  const { k, r } = run((kk) => Math.max(1000 / 60, Math.ceil(gpu(kk) / 16.67) * 16.67), 40);
  ok('a phone too slow for full size at 60 fps: still drawn smaller', k < 1, `scale ${k}`);
  ok('and no hold is imagined there', !r.st.held);
}
// 3. held at 30 and really slower than that (50 ms at full, 33 at 0.75): it still steps down
{
  const f = (k) => (k > 0.8 ? 50 : 1000 / 30);
  const { k, r } = run(f, 30, { from: { held: 1000 / 30, ms: 33.3 } });
  ok('held at 30 but frames of 50 ms: the picture still gets smaller', k <= 0.8, `scale ${k}`);
  ok('while the hold stays', r.st.held > 30);
}
// 4. the phone lets go (60 fps again): the hold ends, 16.7 ms is the aim again
{
  const { r } = run(() => 1000 / 60, 10, { from: { held: 1000 / 30, ms: 33.3 } });
  ok('frames back at 60: the hold ends', !r.st.held, `aim ${r.aim().toFixed(1)} ms`);
}
// 5. our own cap (?fps=30 / the cool-phone switch) still sets the aim outright
{
  const { k, r } = run(() => 1000 / 30, 20, { cap: 30 });
  ok('our own 30 fps switch: 33 ms on time, full size', k === 1 && r.aim() > 33 && !r.st.held);
}
// 6. a real 60 fps phone, steady: never touched
{
  const { ks } = run(() => 1000 / 60, 20);
  ok('a phone at 60 fps: full size throughout', ks.every((v) => v === 1));
}
// cost of climbing back, for the report
console.log(`     pixels at full vs ${RES_MIN}: ×${(1 / (RES_MIN * RES_MIN)).toFixed(2)}`);
console.log(fail ? `\n${fail} FAILED` : '\nall passed'); process.exit(fail ? 1 : 0);
