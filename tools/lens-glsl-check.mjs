import * as THREE from 'three';
import { writeFileSync } from 'fs';
import { execSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
const DIR = mkdtempSync(join(tmpdir(), 'lens-glsl-'));
const { LENS_SHADERS } = await import('../src/lensView.js');
const { POST_SHADERS } = await import('../src/post.js');
const { METEOR_SHADERS } = await import('../src/meteorsView.js');
const { LIGHTNING_SHADERS } = await import('../src/lightning.js');
const { DEVIL_SHADERS } = await import('../src/dustDevilsView.js');
const { PRECIP_SHADERS } = await import('../src/weather.js');
const inc = (s) => s.replace(/#include <(\w+)>/g, (_, k) => inc(THREE.ShaderChunk[k]));
const VP = `#version 300 es
precision highp float; precision highp int;
#define attribute in
#define varying out
#define texture2D texture
uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic;
in vec3 position; in vec3 normal; in vec2 uv;
`;
const FP = `#version 300 es
precision highp float; precision highp int;
#define varying in
#define texture2D texture
#define gl_FragColor pc_fragColor
out highp vec4 pc_fragColor;
uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic;
`;
let bad = 0;
// the terrain's material (three's Lambert with our changes, as onBeforeCompile makes it)
const { createTerrainMaterial } = await import('../src/terrainMaterial.js');
const tsh = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
createTerrainMaterial().onBeforeCompile(tsh);
const DEFS = `#define average three_average
#define USE_COLOR
#define NUM_DIR_LIGHTS 2
#define NUM_HEMI_LIGHTS 1
#define NUM_POINT_LIGHTS 0
#define NUM_SPOT_LIGHTS 0
#define NUM_RECT_AREA_LIGHTS 0
#define NUM_DIR_LIGHT_SHADOWS 0
#define NUM_SPOT_LIGHT_SHADOWS 0
#define NUM_POINT_LIGHT_SHADOWS 0
#define NUM_SPOT_LIGHT_MAPS 0
#define NUM_SPOT_LIGHT_COORDS 0
#define NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS 0
#define NUM_LIGHT_PROBES 0
#define NUM_CLIPPING_PLANES 0
#define UNION_CLIPPING_PLANES 0
#define USE_FOG
`;
const { STONE_PATCH } = await import('../src/lensView.js');
const stoneV = (src) => src.replace('#include <common>', '#include <common>\n' + STONE_PATCH.head).replace('#include <begin_vertex>', '#include <begin_vertex>' + STONE_PATCH.body);
const STONES = { 'lens-stones': [DEFS + '#define FLAT_SHADED\nin vec3 color;\n' + stoneV(THREE.ShaderLib.lambert.vertexShader), DEFS + '#define FLAT_SHADED\nvec4 linearToOutputTexel(vec4 v){ return v; }\n' + THREE.ShaderLib.lambert.fragmentShader],
  'lens-stones-depth': [DEFS + '#define DEPTH_PACKING 3201\n' + stoneV(THREE.ShaderLib.depth.vertexShader), DEFS + '#define DEPTH_PACKING 3201\n' + THREE.ShaderLib.depth.fragmentShader] };
// the foliage: the snow and the sun through the leaves (leafLight.js), on three's Lambert as vegetation.js patches it
const { LEAF_HEAD, LEAF_BODY } = await import('../src/leafLight.js');
const folF = THREE.ShaderLib.lambert.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\n' + LEAF_HEAD).replace('#include <opaque_fragment>', LEAF_BODY);
const folV = THREE.ShaderLib.lambert.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;').replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.)).xyz;');
const { CLOUD_HEAD } = await import('../src/cloudShadow.js');
const { DEW_HEAD } = await import('../src/dew.js');
const folF2 = folF.replace('#include <common>', '#include <common>\n' + CLOUD_HEAD).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= cloudShadow(vWPos);');
// the vegetation as vegPatch.js really patches it: the rocks (their own surface: stoneDetail.js), a cactus (rim), a
// willow's leaves (flutter, hang, rim), as instanced meshes
const { vegPatch } = await import('../src/vegPatch.js');
const veg = (opts, defs = '') => { const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }; vegPatch(sh, opts); return [DEFS + defs + '#define USE_INSTANCING\nin mat4 instanceMatrix;\nin vec3 color;\n' + sh.vertexShader, DEFS + defs + 'vec4 linearToOutputTexel(vec4 v){ return v; }\n' + sh.fragmentShader]; };
const VEG = { 'veg-rock': veg({ stone: true }), 'veg-cactus': veg({ rim: true }), 'veg-willow': veg({ flutter: true, hang: true, rim: true }), 'veg-plain': veg({}), 'veg-bark': veg({ bark: 1 }, '#define USE_MAP\n#define USE_BUMPMAP\n#define MAP_UV uv\n#define BUMPMAP_UV uv\n') };
// dressed and mined stone (stoneDetail.js stonePatch): the ruins' blocks, the mines' rock
const { stonePatch } = await import('../src/stoneDetail.js');
const stoneMat = (defs) => { const m = stonePatch(new THREE.MeshLambertMaterial(), { lichen: 1, streak: .5 }); const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }; m.onBeforeCompile(sh); return [DEFS + defs + 'in vec3 color;\n' + sh.vertexShader, DEFS + defs + 'vec4 linearToOutputTexel(vec4 v){ return v; }\n' + sh.fragmentShader]; };
const DRESSED = { 'stone-ruin': stoneMat(''), 'stone-instanced': stoneMat('#define USE_INSTANCING\nin mat4 instanceMatrix;\n') };
const FOLIAGE = { foliage: [DEFS + 'in vec3 color;\n' + folV, DEFS + 'vec4 linearToOutputTexel(vec4 v){ return v; }\n' + folF2] };
// the grass's own shader (grass.js needs a page to load, so its source is read as text)
const { readFileSync } = await import('fs');
const gsrc = readFileSync(new URL('../src/grass.js', import.meta.url), 'utf8');
const lit = (name) => { const a = gsrc.indexOf('const ' + name + ' = /* glsl */ `') ; const b = gsrc.indexOf('`;', a); return gsrc.slice(gsrc.indexOf('`', a) + 1, b).replace('${CLOUD_HEAD}', CLOUD_HEAD).replace('${DEW_HEAD}', DEW_HEAD); };
const GRASS = { grass: [DEFS + lit('VERT'), DEFS + lit('FRAG')] };
// the water, as a phone draws it and as a computer does (the whole sky mirrored)
const { WATER_SHADERS } = await import('../src/sky.js');
const WATER = { water: [DEFS + WATER_SHADERS.vert(), DEFS + WATER_SHADERS.frag()], 'water-fullsky': [DEFS + '#define FULL_SKY\n' + WATER_SHADERS.vert(), DEFS + '#define FULL_SKY\n' + WATER_SHADERS.frag()] };
// the sea as ocean.js makes it: its own vertex shader (the swell, and the shallows' breakers) and the water's
// fragment shader with the waves put in
const { OCEAN_SHADERS } = await import('../src/ocean.js');
const OCEAN = { ocean: [DEFS + OCEAN_SHADERS.vert, DEFS + OCEAN_SHADERS.patchWater(WATER_SHADERS.frag())], 'ocean-fullsky': [DEFS + OCEAN_SHADERS.vert, DEFS + '#define FULL_SKY\n' + OCEAN_SHADERS.patchWater(WATER_SHADERS.frag())] };
const TERRAIN = { terrain: [DEFS + 'in vec3 color;\n' + tsh.vertexShader, DEFS + 'vec4 linearToOutputTexel(vec4 v){ return v; }\n' + tsh.fragmentShader] };
for (const [name, [v, f]] of Object.entries({ ...WATER, ...OCEAN, ...TERRAIN, ...STONES, ...DRESSED, ...VEG, ...FOLIAGE, ...GRASS, ...LENS_SHADERS, ...METEOR_SHADERS, ...LIGHTNING_SHADERS, ...DEVIL_SHADERS, ...PRECIP_SHADERS, ...Object.fromEntries(Object.entries(POST_SHADERS).map(([k, x]) => ['post-' + k, x])) })) {
  for (const [kind, src, pre] of [['vert', v, VP], ['frag', f, FP]]) {
    const file = `${DIR}/${name}.${kind}`;
    writeFileSync(file, pre + inc(src));
    try { execSync(`glslangValidator ${file}`, { stdio: 'pipe' }); console.log('ok  ', name, kind); }
    catch (e) { bad++; console.log('FAIL', name, kind, '\n' + e.stdout.toString().split('\n').slice(0, 12).join('\n')); }
  }
}
rmSync(DIR, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
