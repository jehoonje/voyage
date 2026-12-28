// Headless checks for the ?perf read-out (perfHud.js) and the forest's costs: off unless asked for; when on it shows
// frame time, long frames, draws, triangles, shaders and the heavy layers; main.js ticks it at the top of each frame.
//   node tools/perf-hud-test.mjs
import { readFileSync } from 'fs';
const hud = readFileSync(new URL('../src/perfHud.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const { createPerfHud } = await import('../src/perfHud.js');
ok('off unless ?perf is on the address (nothing made, nothing costs)', createPerfHud({ info: {} }, null) === null);
ok('shows frame time (average and worst), long frames, draws, triangles, shaders and the heavy layers', ['ms avg', 'ms worst', 'long (>50 ms)', 'draws', 'tris', 'shaders', 'shadows', 'light', 'smaa'].every((w) => hud.includes(w)));
ok('counts a whole frame across every pass (reset once a frame, not per pass)', hud.includes('renderer.info.autoReset = false;') && hud.includes('renderer.info.reset();'));
ok('main.js makes it and ticks it at the top of each frame', main.includes('const perfHud = createPerfHud(renderer, post, scene, () =>') && main.includes('if (perfHud) perfHud.frame(now);'));
ok('and the shadow maps\' share apart, and what in the scene is drawn most', hud.includes('of them shadows:') && hud.includes('function heaviest()') && hud.includes('sm.render = (...a) =>'));
const ocean = readFileSync(new URL('../src/ocean.js', import.meta.url), 'utf8');
ok('the sea\'s underside is drawn only from near or under the water (not a second pass over the whole sea from above)', ocean.includes("const side = eye.y < 1.5 ? THREE.DoubleSide : THREE.FrontSide;"));
ok('and where a slow frame\'s time goes: our own work (update, render calls) against the wait after it, loops a frame, time since load and since back from the background, queued chunks', hud.includes('wait ${') && hud.includes('loops ${') && hud.includes("document.addEventListener('visibilitychange'") && hud.includes('renderer.render = (...a) =>') && main.includes('if (perfHud) perfHud.done();'));
ok('the heaviest groups go on two lines (a phone cut the one long line off)', hud.includes("rows.slice(0, 3).join('  ')"));
ok('?fps=30 caps the frame rate (a test against a phone slowing as it warms)', main.includes("const FPS_ASKED =") && main.includes('if (fpsCap && now - capLast < 1000 / fpsCap - 4) return;'));
ok('and the groups with the most draw calls', hud.includes("'\\nmost draws: '"));
// a frame over 100 ms is named: our own work before it, new shaders, and what happened since (a save, chunks, a step
// of the resolution, a first find)
{
  globalThis.location = { search: '?perf' };
  const els = []; globalThis.document = { createElement: () => { const e = { style: {}, textContent: '' }; els.push(e); return e; }, body: { appendChild() {} }, addEventListener() {} };
  let progs = 120; const renderer = { info: { autoReset: true, render: { calls: 0, triangles: 0 }, memory: { textures: 5, geometries: 9 }, get programs() { return { length: progs }; }, reset() {} }, render() {}, renderBufferDirect() {}, shadowMap: { render() {} }, getPixelRatio: () => 1 };
  const h = createPerfHud(renderer, { scale: 1 });
  h.frame(1000); h.done(); h.frame(1016.7); h.note('save', 41.6); h.note('chunk×1', 12); progs = 122; renderer.info.memory.textures = 6; h.done();
  h.frame(1180);
  const L = h.longs[0] || '';
  ok('a frame over 100 ms is named with what happened before it', /^163ms/.test(L) && L.includes('+2 shader') && L.includes('+1 tex') && L.includes('save 42') && L.includes('chunk×1 12'), L);
  h.frame(1196.7); h.frame(1213.4);
  ok('...frames on time add no line', h.longs.length === 1);
  ok('...and says how long the page\'s thread was held in it (a probe every 8 ms), and samples the graphics card\'s time every 30th frame', L.includes('thread held') && readFileSync(new URL('../src/perfWatch.js', import.meta.url), 'utf8').includes('(function probe()') && hud.includes('if (++nth % 30 === 0 && waitCard())'));
  ok('main.js notes the save, chunks built, a step of the resolution and a first find', ["perfHud.note('save'", "perfHud.note('chunk×'", "perfHud.note('scale→'", "perfHud.note('first find')"].every((w) => main.includes(w)));
}
// the page's time outside the frame (perfWatch.js), set up before any other module
{
  const w = readFileSync(new URL('../src/perfWatch.js', import.meta.url), 'utf8');
  ok('?perf times every timer, other frame callback and event handler, by where it was set up, and main.js imports it first of all', main.split('\n').find((l) => l.startsWith('import ')).includes("from './perfWatch.js'") && ['window.setTimeout = function', 'window.setInterval = function', 'window.requestAnimationFrame = function', 'EventTarget.prototype.addEventListener = function'].every((x) => w.includes(x)) && main.includes('perfWatch.own = step;'));
  ok('...nothing is wrapped without ?perf', w.includes("const ON = typeof location !== 'undefined' && /[?&]perf\\b/.test(location.search)") && /if \(ON\) \{/.test(w));
  ok('...and what went up to the graphics card each frame (textures, buffers, shaders), shown on a long frame and a second at a time', w.includes("for (const n of ['texImage2D', 'texSubImage2D'") && w.includes("for (const n of ['bufferData', 'bufferSubData']") && hud.includes('up tex ${u.tex}') && hud.includes('up/s tex'));
  ok('a long frame names its large texture uploads by size, and counts mipmap builds', w.includes('u.big.push([b, dims(a, n)])') && w.includes('G.generateMipmap') && hud.includes('mips ${u.mip}') && hud.includes('watch.up.big.length = 0'));
  ok('the two longest frames since the page opened stay shown (the last three alone let a big one scroll away)', hud.includes("'\\nlongest: ' + l") && hud.includes('if (longest.length > 2) longest.pop()'));
  ok('long lines wrap inside the screen (on a phone their ends were cut off)', hud.includes('white-space:pre-wrap;overflow-wrap:anywhere;right:6px'));
  ok('...and the read-out shows it with the running page animations', hud.includes('other js ${tot.toFixed(0)} ms/s') && hud.includes('document.getAnimations()'));
}
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
