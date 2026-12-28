// Settings › Graphics › "Cooler phone (30 fps)" (main.js): half the frames a second, evenly spaced, kept on the device,
// off unless chosen, and the automatic resolution does not take the slower pace for a phone struggling.
//   node tools/cool-test.mjs
import { readFileSync } from 'fs';
let failed = 0;
const ok = (name, c, extra = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!c) failed++; };
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ko = readFileSync(new URL('../src/i18n/ko.js', import.meta.url), 'utf8');
// the pacing rule, as main.js has it, on a 60 Hz and a 120 Hz screen
const pace = (hz, cap, secs = 2) => { let capLast = 0; const drawn = []; for (let f = 1; f <= hz * secs; f++) { const now = f * 1000 / hz; if (cap && now - capLast < 1000 / cap - 4) continue; capLast = now; drawn.push(now); } return drawn; };
const gaps = (d) => d.slice(1).map((t, k) => t - d[k]);
const g60 = gaps(pace(60, 30)), g120 = gaps(pace(120, 30));
ok('main.js paces frames by the cap', main.includes('if (fpsCap && now - capLast < 1000 / fpsCap - 4) return;'));
ok('on a 60 Hz screen: 30 frames a second, every one 33 ms apart', pace(60, 30).length === 60 && g60.every((g) => Math.abs(g - 33.33) < 0.1), `${pace(60, 30).length / 2}/s`);
ok('on a 120 Hz screen too', g120.every((g) => Math.abs(g - 33.33) < 0.1) && pace(120, 30).length === 60);
ok('without it, every frame', pace(60, 0).length === 120);
ok('off unless chosen, kept on this device', main.includes("coolOn = localStorage.getItem('echo-cool') === '1'") && main.includes("let fpsCap = FPS_ASKED || (coolOn && !FPS_FREE ? 30 : 0);") && main.includes("localStorage.setItem('echo-cool', coolOn ? '1' : '')"));
ok('the automatic resolution takes 33 ms as on time when it is on', main.includes('cap: () => fpsCap') && main.includes('RES.repace();') && readFileSync(new URL('../src/autoRes.js', import.meta.url), 'utf8').includes('cap() ? 1000 / cap()'));
ok('a switch in the graphics tab, with a line on what it does, in Korean too', html.includes('id="setCool"') && ko.includes("'Cooler phone (30 fps)': '발열 줄이기 (30프레임)'") && ko.includes("'Draws half as many frames a second: the phone stays cooler and the battery lasts longer, a little less smooth.'"));
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
ok('while the map is open (it covers the whole screen) the world is not drawn, though it goes on', main.includes('if (map.open && !(bench && bench.active)) return;') && /#map\{position:fixed;inset:0;z-index:20;background:/.test(css));
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
