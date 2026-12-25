// A resting light's shadow map left unread (shadowSkip.js): three's lighting read every shadow-casting light's map for
// every lit pixel, the sun's resting second light (no strength) too; now it reads it only when the light has strength.
// The picture the same (a zero light adds nothing); every lit thing in the world reads one soft shadow instead of two
// while one light rests. Compiled here as three's Lambert with the sun's two shadowed lights.
import * as THREE from 'three';
import { writeFileSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { SHADOW_SKIP } = await import('../src/shadowSkip.js');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
ok(SHADOW_SKIP && THREE.ShaderChunk.lights_fragment_begin.includes('receiveShadow && dot( directLight.color, vec3( 1. ) ) > 0. ) ? getShadow('), 'three\'s light loop reads a light\'s shadow only when it has strength');
ok(readFileSync(new URL('../src/sky.js', import.meta.url), 'utf8').includes("import './shadowSkip.js';"), 'patched with the sky, before anything is drawn');
// compile three's Lambert fragment shader with it, two shadowed directional lights, as the game has
const inc = (s) => s.replace(/#include <(\w+)>/g, (_, k) => inc(THREE.ShaderChunk[k]));
const unroll = (s) => s.replace(/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*0\s*;\s*i\s*<\s*(\w+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g, (_, n, body) => { const N = { NUM_DIR_LIGHTS: 2, NUM_DIR_LIGHT_SHADOWS: 2, NUM_HEMI_LIGHTS: 1 }[n] ?? 0; let out = ''; for (let k = 0; k < N; k++) out += body.replace(/\[\s*i\s*\]/g, `[ ${k} ]`).replace(/UNROLLED_LOOP_INDEX/g, k); return out; });
const head = `#version 300 es
precision highp float; precision highp int;
#define varying in
#define texture2D texture
out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor
uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic;
#define NUM_DIR_LIGHTS 2
#define NUM_DIR_LIGHT_SHADOWS 2
#define NUM_HEMI_LIGHTS 1
#define NUM_POINT_LIGHTS 0
#define NUM_SPOT_LIGHTS 0
#define NUM_RECT_AREA_LIGHTS 0
#define NUM_SPOT_LIGHT_SHADOWS 0
#define NUM_POINT_LIGHT_SHADOWS 0
#define NUM_SPOT_LIGHT_MAPS 0
#define NUM_SPOT_LIGHT_COORDS 0
#define NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS 0
#define NUM_LIGHT_PROBES 0
#define NUM_CLIPPING_PLANES 0
#define UNION_CLIPPING_PLANES 0
#define USE_SHADOWMAP
#define SHADOWMAP_TYPE_PCF_SOFT
vec4 linearToOutputTexel(vec4 v){ return v; }
`;
const dir = mkdtempSync(join(tmpdir(), 'skip-'));
const file = join(dir, 'lambert.frag');
writeFileSync(file, head + unroll(inc(THREE.ShaderLib.lambert.fragmentShader)).replace(/^float average\( const in vec3 v \).*$/m, ''));
let compiled = true, msg = '';
try { execSync(`glslangValidator ${file}`, { stdio: 'pipe' }); } catch (e) { compiled = false; msg = e.stdout.toString().split('\n').slice(0, 6).join('\n'); }
ok(compiled, 'three\'s Lambert compiles with it and the sun\'s two shadowed lights' + (msg ? '\n' + msg : ''));
rmSync(dir, { recursive: true, force: true });
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
