// Fewer stops in the frame (jehoon, Dec 28: "퀄리티는 유지하면서 버벅임과 끈김을 해결해줘. 그리고 멀리보이는 곳을 깨지게
// 유지해야하면 차라리 안개처리해"):
//  - lamps stay in the scene dark when they are out (the player's lantern, the lamp in a house or an igloo), so lighting
//    one or putting it out never changes how many lights the shaders are built for (a rebuild of every shader in view),
//  - three's light loop works a point or spot light out only where it reaches (the same picture: a dark lamp adds nothing),
//  - far off the air closes altogether by 2 km, where the far land grows coarse, and the far land is laid only that far.
//   node tools/steady-frames-test.mjs
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
const { LAMP_SKIP, SHADOW_SKIP } = await import('../src/shadowSkip.js');
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const L = THREE.ShaderChunk.lights_fragment_begin;
ok('a point light and a spot light add themselves only where they reach', LAMP_SKIP && SHADOW_SKIP && (L.match(/if \( directLight\.visible \) RE_Direct\(/g) || []).length === 2);
{
  const p = L.indexOf('getPointLightInfo'), s = L.indexOf('getSpotLightInfo'), d = L.indexOf('getDirectionalLightInfo');
  const pre = (a) => L.lastIndexOf('RE_Direct(', L.indexOf('RE_Direct(', a)) > 0 && L.slice(L.indexOf('RE_Direct(', a) - 26, L.indexOf('RE_Direct(', a)).includes('directLight.visible');
  ok('...the point and spot lights, not the sun and moon (always lit, always in reach)', pre(p) && pre(s) && !pre(d));
}
const ch = read('src/character/character.js');
ok('the player\'s lantern light stays in the scene when it is out', /keepGlow\(scene\) \{ glowKept = true; glow\.visible = true; if \(scene\) scene\.add\(glow\); \}/.test(ch) && /root\.localToWorld\(glow\.position\)/.test(ch) && /glow\.visible = glowKept; glow\.intensity = 0;/.test(ch) && !/glow\.visible = false; glow\.intensity = 0;/.test(ch));
ok('...kept so for the player only', /const hero = createCharacter\(scene\); hero\.keepGlow\(scene\);/.test(read('src/main.js')) && (read('src/main.js').match(/keepGlow\(/g) || []).length === 1);
ok('...in the scene itself, so hiding the figure (a mask, the telescope, aiming) takes no light out of the count', /scene\.add\(glow\)/.test(ch));
ok('no shaders built a second time for a light that no longer comes and goes (the light warmer is gone from the game)', !/lightWarmer|createLightWarmer\(/.test(read('src/main.js')));
const homes = read('src/homes.js');
ok('the lamp in a house or an igloo is never taken out of the scene', !/roomLight\.visible\s*=/.test(homes) && /if \(roomK <= 0\.01\) roomLight\.intensity = 0;/.test(homes));
{
  // three's Lambert, as the game draws it at night by a fire: the sun's two shadowed lights, three lamps and a headlamp
  const N = { NUM_DIR_LIGHTS: 2, NUM_DIR_LIGHT_SHADOWS: 2, NUM_HEMI_LIGHTS: 1, NUM_POINT_LIGHTS: 3, NUM_SPOT_LIGHTS: 1, NUM_SPOT_LIGHT_COORDS: 0 };
  const inc = (t) => t.replace(/#include <(\w+)>/g, (_, k) => inc(THREE.ShaderChunk[k]));
  const unroll = (t) => t.replace(/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*0\s*;\s*i\s*<\s*(\w+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g, (_, n, body) => { let out = ''; for (let k = 0; k < (N[n] ?? 0); k++) out += body.replace(/\[\s*i\s*\]/g, `[ ${k} ]`).replace(/UNROLLED_LOOP_INDEX/g, k); return out; });
  const defs = ['NUM_DIR_LIGHTS 2', 'NUM_DIR_LIGHT_SHADOWS 2', 'NUM_HEMI_LIGHTS 1', 'NUM_POINT_LIGHTS 3', 'NUM_SPOT_LIGHTS 1', 'NUM_RECT_AREA_LIGHTS 0', 'NUM_SPOT_LIGHT_SHADOWS 0', 'NUM_POINT_LIGHT_SHADOWS 0', 'NUM_SPOT_LIGHT_MAPS 0', 'NUM_SPOT_LIGHT_COORDS 0', 'NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS 0', 'NUM_LIGHT_PROBES 0', 'NUM_CLIPPING_PLANES 0', 'UNION_CLIPPING_PLANES 0'].map((d) => '#define ' + d).join('\n');
  const head = `#version 300 es\nprecision highp float; precision highp int;\n#define varying in\n#define texture2D texture\nout highp vec4 pc_fragColor;\n#define gl_FragColor pc_fragColor\nuniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic;\n${defs}\n#define USE_SHADOWMAP\n#define SHADOWMAP_TYPE_PCF_SOFT\nvec4 linearToOutputTexel(vec4 v){ return v; }\n`;
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path'), { execSync } = await import('node:child_process');
  const dir = mkdtempSync(join(tmpdir(), 'lamps-')), file = join(dir, 'lambert.frag');
  writeFileSync(file, head + unroll(inc(THREE.ShaderLib.lambert.fragmentShader)).replace(/^float average\( const in vec3 v \).*$/m, ''));
  let compiled = true, msg = '';
  try { execSync(`glslangValidator ${file}`, { stdio: 'pipe' }); } catch (e) { compiled = false; msg = String(e.stdout || e.message).split('\n').slice(0, 6).join('\n'); }
  rmSync(dir, { recursive: true, force: true });
  ok('...and three\'s Lambert compiles with it: the sun\'s two shadowed lights, three lamps and a headlamp', compiled, msg);
}
const { AIR, AIR_END } = await import('../src/airlight.js');
const air = read('src/airlight.js');
ok('the air closes by 1.2 km, from half that on (where the far land grows coarse)', AIR_END === 1200 && AIR.uAirFar.value.w === AIR_END && air.includes('float end = uAirFar.w > 0. ? 1. - smoothstep(uAirFar.w * .5, uAirFar.w, d) : 1.;'));
ok('...but a sandstorm\'s column is still seen coming from far off', read('src/tornadoView.js').includes('#define AIR_NO_END\n${AIR_GLSL}') && air.includes('#ifdef AIR_NO_END'));
{
  const lost = (d, x = 2900, w = AIR_END) => { const s = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }; return 1 - Math.exp(-d / x) * (1 - s(w * 0.5, w, d)); };
  ok('...a ridge by day as before up to 600 m, four fifths gone at 1 km (where the coarse land starts), gone at 1.2 km', Math.abs(lost(590) - (1 - Math.exp(-590 / 2900))) < 1e-9 && lost(1000) > 0.78 && lost(1200) === 1, `${lost(590).toFixed(2)} ${lost(1000).toFixed(2)} ${lost(1200).toFixed(2)}`);
}
ok('...set each frame in this world (the other world keeps its own, far clear air: 0)', /AIR\.uAirFar\.value\.w = AIR_END;/.test(read('src/sky.js')) && /set\(AIR\.uAirFar\.value, 7400, 58, 0\.12, 0\)/.test(read('src/other/index.js')));
const { SHEETS } = await import('../src/farland.js').catch(() => ({ SHEETS: null }));
ok('the far land laid out only as far as the haze lets it be seen (it reached 3.5 km)', SHEETS && SHEETS[1].reach === AIR_END + 100 && SHEETS[1].reach < 3500 && SHEETS[0].reach <= 960);
// the day's journal asked for Seoul's date every frame (half a millisecond of text work): now once in 30 s
{
  const d = read('src/diary.js');
  let n = 0; const real = Date.prototype.toLocaleDateString; Date.prototype.toLocaleDateString = function (...a) { n++; return real.apply(this, a); };
  globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {} };
  const { createDiary } = await import('../src/diary.js');
  const P = { x: 0, z: 0 }, diary = createDiary({ P, progress: { areaKm2: () => 0, state: {} }, db: {}, tt: (x) => x });
  const before = n; for (let i = 0; i < 600; i++) diary.update(1 / 60);
  Date.prototype.toLocaleDateString = real;
  ok('the journal works out the date about once in 30 s, not every frame (600 frames)', n - before <= 1 && d.includes('t - dayAt > 30e3'), `${n - before} times`);
}
// the page's own elements, written each frame only when they change: setting hidden (or an attribute) again to the
// same value still makes the browser look at the page anew (?perf counted 169 such changes a second standing still)
{
  const m = read('src/main.js'), bots = read('src/bots.js'), net = read('src/net.js'), dive = read('src/dive.js');
  ok('name tags, the breath gauge, the context buttons, the scope view and the light button are written only when they change',
    !/b\.label\.hidden = (true|false)/.test(bots) && !/p\.label\.hidden = (true|false)/.test(net) && dive.includes('if (gauge.hidden !== !show) gauge.hidden = !show;')
    && m.includes('setHidden(ctxBtn, ') && m.includes('setHidden(ctxAlt, ') && m.includes('setHidden(scopeWatch, ') && m.includes("if (lb.getAttribute('aria-pressed') !== on)")
    && /const setHidden = \(el, v\) => \{ if \(el && el\.hidden !== v\) el\.hidden = v; \};/.test(m));
}
// other players' homes from the server: built one a frame, not a whole answer in one frame (a stop of a second and more)
{
  const h = read('src/homes.js');
  ok("the server's homes are built one a frame", h.includes('if (toShow.length) showNext();') && /function sync\(rows, box, full\) \{[\s\S]*?toShow\.push\(r\)/.test(h) && !/for \(const r of rows\) \{ if \(r\.mine\) continue; showOther\(r\);/.test(h));
}
if (failed) { console.log(`\n${failed} failed`); process.exitCode = 1; } else console.log('\nall passed');
