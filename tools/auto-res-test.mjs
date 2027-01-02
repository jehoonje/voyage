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
// 3b. frames on time, but now and then the page stops for 0.12–0.15 s with no work of ours in it (the phone putting
//     the picture on screen): a smaller picture can't help that, so it stays sharp, and climbs back if it was lowered
{
  const stall = (k, t) => (Math.floor(t / 1300) !== Math.floor((t + 16.7) / 1300) ? 140 : 1000 / 60); // one 140 ms stop every 1.3 s
  const { k, ks } = run(stall, 40);
  ok('on time with a short stop every second or so: the picture stays full size', k === 1 && Math.min(...ks) === 1, `scale ${k}, lowest ${Math.min(...ks)}`);
  const back = run(stall, 40, { from: { k: RES_MIN, ms: 16.7 } });
  ok('...and from the smallest it climbs back to full', back.k === 1, `scale ${back.k}`);
  const slow = run(() => 60, 20);
  ok('but frames that are all long (60 ms each) still step it down', slow.k < 1, `scale ${slow.k}`);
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
// 7. our own 30 cap, and a phone that misses 33 ms by a little at the bigger sizes (frames of 50 ms, 49 on average:
//    jehoon's maple road at ×1.40 px): it gets smaller until frames come on time, and stays there
{
  const f = (k) => (k > 0.75 ? 50 : 1000 / 30);
  const { k, ks } = run(f, 600, { cap: 30, from: { k: 0.8, ms: 48.6 } });
  ok('capped at 30, frames of 50 ms: smaller until on time', k === 0.7, `scale ${k}`);
  const late = ks.slice(-3000); // (the last ~100 s)
  let changes = 0; for (let n = 1; n < late.length; n++) if (late[n] !== late[n - 1]) changes++;
  ok('and does not keep stepping up and down', changes <= 2, `${changes} changes in the last 100 s`);
  ok('...capped and on time at every size: full size kept', run(() => 1000 / 30, 60, { cap: 30 }).ks.every((v) => v === 1));
  // a third of frames missing (39 ms) is not 'clearly missing': left alone
  let n2 = 0; const third = run(() => (n2++ % 3 === 0 ? 50 : 1000 / 30), 60, { cap: 30 });
  ok('...a frame in three late: left at full size', third.ks.every((v) => v === 1));
  // it cooled down: the bigger size is tried again later and kept
  const cool = run((kk, t) => (t < 60000 && kk > 0.75 ? 50 : 1000 / 30), 400, { cap: 30, from: { k: 0.8, ms: 48.6 } });
  ok('...and once the phone keeps up again, back to full size', cool.k === 1, `scale ${cool.k}`);
}
// ?sharp=90: the picture climbs only to 90%, still steps down when slow and back up to 90% once there is room
{
  let k = 0.9; const r = createAutoRes({ setScale: (v) => { k = v; }, max: 0.9 });
  let t = 0, low = 1;
  while (t < 40000) { const ms = t < 8000 ? 30 : 12; t += ms; r.tick(t); low = Math.min(low, k); }
  ok('?sharp=90: starts at 90%, steps down when slow, climbs back to 90% and no higher', r.st.k === 0.9 && low < 0.9, `scale ${r.st.k}, lowest ${low}`);
  const main = (await import('fs')).readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  ok('...and the game reads it from the address', /\[\?&\]sharp=/.test(main) && main.includes('max: SHARP_MAX'));
  ok('phones climb to 90% unless the address says otherwise, computers to full', main.includes("matchMedia('(pointer: coarse)').matches ? 0.9 : 1"));
}
// the sign-in card's land (jehoon, Jan 2: 20 fps there): none of the game's savings ran before one had gone in
{
  const main = (await import('fs')).readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), line = main.split('\n').find((l) => l.startsWith('  if (!started) {')) || '', bg = main.slice(main.indexOf('function driftBg(dt)'), main.indexOf('function driftBg(dt)') + 1100);
  ok('behind the sign-in card too the picture is as sharp as the phone keeps up with, once the sheet is off it', /draw\(now\); if \(!wait\.on\) autoRes\(now\); return;/.test(line));
  ok('...of the land only what is in view, and not the explorer out of sight', /if \(!wait\.on\) \{ world\.cull\(camera, bg\.x, bg\.z, env\.shadowBox\); hero\.root\.visible = false; \}/.test(bg));
  ok('...who is there again on every way in: the walk, the game, the wardrobe', (main.match(/hero\.root\.visible = true;/g) || []).length >= 5 && /function beginTour\(\)[\s\S]{0,420}hero\.root\.visible = true;/.test(main) && /function openCreator[\s\S]{0,1100}hero\.root\.visible = true;/.test(main) && /getElementById\('start'\)\.hidden = true;\s+hero\.root\.visible = true;/.test(main));
}
// cost of climbing back, for the report
console.log(`     pixels at full vs ${RES_MIN}: ×${(1 / (RES_MIN * RES_MIN)).toFixed(2)}`);
console.log(fail ? `\n${fail} FAILED` : '\nall passed'); process.exit(fail ? 1 : 0);
