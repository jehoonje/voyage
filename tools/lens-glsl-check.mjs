import * as THREE from 'three';
import { writeFileSync } from 'fs';
import { execSync } from 'child_process';
import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
const DIR = mkdtempSync(join(tmpdir(), 'lens-glsl-'));
const { LENS_SHADERS } = await import('../src/lensView.js');
const { POST_SHADERS } = await import('../src/post.js');
const { METEOR_SHADERS } = await import('../src/meteorsView.js');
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
for (const [name, [v, f]] of Object.entries({ ...LENS_SHADERS, ...METEOR_SHADERS, ...Object.fromEntries(Object.entries(POST_SHADERS).map(([k, x]) => ['post-' + k, x])) })) {
  for (const [kind, src, pre] of [['vert', v, VP], ['frag', f, FP]]) {
    const file = `${DIR}/${name}.${kind}`;
    writeFileSync(file, pre + inc(src));
    try { execSync(`glslangValidator ${file}`, { stdio: 'pipe' }); console.log('ok  ', name, kind); }
    catch (e) { bad++; console.log('FAIL', name, kind, '\n' + e.stdout.toString().split('\n').slice(0, 12).join('\n')); }
  }
}
process.exit(bad ? 1 : 0);
