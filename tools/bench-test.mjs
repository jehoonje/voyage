// ?bench (bench.js): standing still, each layer is taken away for a few seconds and the frame time measured; a
// table shows what each costs, the full view measured again at the end; a held 30 fps and a slowed phone are named;
// everything comes back after its turn.
//   node tools/bench-test.mjs
import * as THREE from 'three';
import { readFileSync } from 'fs';
const noop = () => {};
const el = { style: {}, textContent: '' };
globalThis.location = { search: '?bench', hostname: 'voyage-git-x-jehoonjes-projects.vercel.app' };
const store = {}; globalThis.sessionStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
globalThis.document = { createElement: () => el, body: { appendChild: noop }, getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
const { createBench, isPreview } = await import('../src/bench.js');
let failed = 0;
const ok = (name, c, extra = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!c) failed++; };
const scene = new THREE.Scene();
const grass = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()); grass.name = 'grass'; scene.add(grass);
const chunk = new THREE.Group(); chunk.name = 'chunk'; scene.add(chunk);
const pine = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 1); pine.name = 'pine'; chunk.add(pine);
const fern = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 1); fern.name = 'fern'; chunk.add(fern);
const renderer = { shadowMap: { autoUpdate: true, needsUpdate: false }, info: { programs: [1, 2, 3] } };
let plain = false, half = false;
const b = createBench({ renderer, scene, setPlain(v) { plain = v; }, setHalf(v) { half = v; } });
// a fake phone: 50 ms a frame, the grass costs 10, the trees 8, the picture passes 6; everything off is held at 33.3 ms
let now = 0, seenGrassOff = false, seenTreesOff = false;
for (let f = 0; f < 4000 && !/done/.test(el.textContent); f++) {
  let ms = 50;
  if (grass.layers.mask !== 1) { ms -= 10; seenGrassOff = true; }
  if (pine.layers.mask !== 1) { ms -= 8; seenTreesOff = true; }
  if (plain) ms -= 6;
  if (half) ms -= 5;
  ms = Math.max(33.3, ms);
  now += ms;
  b.frame(now, 8, true);
}
const T = el.textContent; if (process.env.SHOW) console.log(T);
ok('it runs through every step and says when it is done', /done/.test(T) && /no grass/.test(T) && /all off/.test(T) && /the end/.test(T));
const row = (n) => { const m = new RegExp(n + '\\s+([\\d.]+)\\s+([\\d.]+)').exec(T); return m ? [+m[1], +m[2]] : [NaN, NaN]; };
ok('the grass\'s cost shows (10 ms) against the full view just before it', Math.abs(row('no grass')[0] - row('no grass')[1] - 10) < 0.6, row('no grass').join(' vs '));
ok('the trees\' cost shows (8 ms), the ground cover not taken with them', Math.abs(row('no trees')[0] - row('no trees')[1] - 8) < 0.6 && fern.layers.mask === 1);
ok('the full view is measured before every step, and a steady one is said to be steady', (T.match(/^(no \w+|all off) +[\d.]+/gm) || []).length === 10 && /held at 50 ms all through/.test(T));
ok('it shows how many shaders there are around each step, and the drawing scale', /3>3/.test(T) && /1\.00/.test(T));
ok('a frame rate held at 30 is named', /held at 30/.test(T));
ok('every layer comes back after its turn', grass.layers.mask === 1 && pine.layers.mask === 1 && renderer.shadowMap.autoUpdate && !plain && !half && seenGrassOff && seenTreesOff);
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok('main.js: the plain picture without the passes, the resolution held while it measures', main.includes('if (benchPlain) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }') && main.includes('RES.tick(now, document.hidden || side.passage.on || twister.on || !!(bench && bench.active))'));
// a sign-in comes back to the page without ?bench: the tab remembers it
ok('the tab remembers ?bench (a sign-in comes back without it)', store['echo-bench'] === '1');
location.search = '';
const again = createBench({ renderer, scene, setPlain: noop, setHalf: noop });
el.textContent = ''; again.frame(1, 1, false);
ok('so it is still on after the address loses it', /waiting/.test(el.textContent));
delete store['echo-bench'];
const plainB = createBench({ renderer, scene, setPlain: noop, setHalf: noop });
el.textContent = 'x'; plainB.frame(1, 1, true);
ok('without either it stays off until asked', el.textContent === 'x' && !plainB.active);
plainB.begin(); plainB.frame(2, 1, true); plainB.frame(20, 1, true);
ok('the settings\' button starts a run', /starts in/.test(el.textContent));
ok('the button is for preview builds only, never the live game', isPreview('voyage-git-claude-x-jehoonjes-projects.vercel.app') && isPreview('localhost') && !isPreview('voyage-beta-one.vercel.app') && !isPreview(''));
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), ko = readFileSync(new URL('../src/i18n/ko.js', import.meta.url), 'utf8');
ok('it sits hidden in the graphics tab, shown only on a preview, with its Korean words', html.includes('id="setBench" hidden') && main.includes('if (bench && isPreview()) { b.hidden = false;') && ko.includes("'Measure performance': '성능 측정'"));
const tall = (f) => /TALL = new Set\(\[([^\]]*)\]/.exec(readFileSync(new URL('../src/' + f, import.meta.url), 'utf8'))[1];
ok('its list of tall trees matches vegetation.js', tall('bench.js') === tall('vegetation.js'));
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
