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
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
