// The tall grass about one's feet in the whorled meadow (발밑의 긴 풀): the game's own, blade by blade close by and in cards further off
// (../meadowBlades.js, ../grass.js), as the great meadows' windy plain has it, planted on this land and combed the way it lies here. Past
// those about one's feet it goes on in real blades (../sheetBlades.js), up the sides and overhead, to where a blade can no longer be told; from there on
// the ground wears its picture of the same grass (groundView.js), in the same colours and under the same waves of wind.
import * as THREE from 'three';
import { createBlades, Cull } from '../meadowBlades.js';
import { createSheetBlades } from '../sheetBlades.js';
import { nearAndFar, crossedCards, BLADES } from '../grass.js';
import { natureTextures } from '../textures.js';
import { BEND, rolled } from '../roll/bend.js';
import { rolledGrass } from '../roll/verge.js';
import { WHORL_GLSL } from './bend.js';
import { GRASS_GLSL, grassTone } from './tone.js';
import { heightsGlsl } from '../roll/sheets.js';
import { WU, LOOK_UV, LINES_GLSL } from './groundView.js';
import { C, NU, NZ, STEP, Z0, Z1, SHEET, TREE, drawn, goldAt, around, fromTree, sheetLight, LIGHT } from './land.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches, NO = { value: 0 };
/** the eye's view, asked of places on the flat */
class RolledCull extends Cull { constructor() { super(); this.v = new THREE.Vector3(); } sees(x, y, z, r) { const v = this.v; rolled(x, y, z, v); return super.sees(v.x, v.y, v.z, r); }
  /** m from the eye, as it is drawn */
  away(x, y, z) { const v = this.v; rolled(x, y, z, v); return Math.hypot(v.x - this.x, v.y - this.y, v.z - this.z); } }
const BLADE = [0.36, 0.46, 0.2]; // (the blades' own middling colour, which a tint is laid over)

/** the land's pictures of itself, and the grass on it, for the shader */
const LAND = `uniform sampler2D uLook, uLie;\n${LOOK_UV}\n${LINES_GLSL}\n${GRASS_GLSL}\nvec2 gWind = vec2(1., 0.);\n`;
/** its blades far from the eye: where each stands (sheetBlades.js). As tuft() plants them */
const SHEET_AT = LAND + heightsGlsl({ NU, NZ, STEP, Z0 }) + /* glsl */ `
void sheetAt(vec2 p, out float h, out vec2 rise, out vec3 tint, out float size, out float tall, out float bloom){
  vec2 uv = lookUv(p); h = hAt(p) - .03; rise = clamp(vec2(hAt(p + vec2(1., 0.)) - hAt(p - vec2(1., 0.)), hAt(p + vec2(0., 1.)) - hAt(p - vec2(0., 1.))) * .5, -1.6, 1.6);
  vec4 r = wN(p * .125), j = wN(p * 1.25); float d = length(vec2(p.x - floor(p.x / ${C}. + .5) * ${C}., p.y - ${TREE.z}.));
  tint = grassTone(min(1., textureLod(uLook, uv, 0.).a + (j.r - .5) * .4), .12) / vec3(${BLADE.join(', ')}) * (.9 + .2 * j.r); tall = 1.; bloom = 0.;
  size = (.62 + .3 * j.g) * (.78 + .4 * r.r) * (d < 9. ? .45 + .55 * d / 9. : 1.) * step(1.4, d) * step(${Z0 + 10}., p.y) * step(p.y, ${Z1 - 10}.);
}`;
/** and how it is lit there: by the light over the ridge toward the way in, turned as the land there is turned; and how far off it truly is */
const LIT = /* glsl */ `
  float roll = (root.x - uBend.x) * uBend.y, rc = cos(roll), rs = sin(roll); if (abs(roll) > 3.1416) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 eye = cameraPosition - rollP(root); eye.xy = vec2(eye.x * rc + eye.y * rs, eye.y * rc - eye.x * rs);
  { vec4 lk = textureLod(uLook, lookUv(root.xz), 0.); vec2 s0 = (lk.rg * 255. - 127.5) / 127.; vec3 N = vec3(s0.x, sqrt(max(.05, 1. - dot(s0, s0))), s0.y);
    gSun = vec3(uSunWay.x * rc + uSunWay.y * rs, uSunWay.y * rc - uSunWay.x * rs, uSunWay.z);
    float li = max(0., dot(N, gSun)) * smoothstep(-.16, .16, gSun.y / max(-gSun.z, .2) - lk.b * 1.4), day = dayAt(root.z) * uDim, o = max(${Z1}. - root.z, 1.);
    aCol *= (.42 + .58 * min(1.35, li / ${LIGHT[1].toFixed(3)})) * mix(1., day, smoothstep(9., 30., length(eye)));
    // (and what comes in at the far opening, and lies along the ridges' lips: as the ground has it, groundView.js)
    float lip = textureLod(uLie, lookUv(root.xz), 0.).a; lip *= lip; vFar = uOpen * uDim * clamp(N.z * 1.1 + .3, 0., 1.) * (exp(-o / 95.) * .9 + exp(-o / 260.) * .3) + mix(vec3(1.5, 1.5, .84), uOpen * 1.5, smoothstep(330., 720., root.z)) * lip * .8 * (.25 + .75 * dayAt(root.z)) * uDim;
    if (uTree.w > .003) { vec3 t = uTree.xyz - root; float q = dot(t, t); vFar += uGlow * uTree.w * (.35 + .65 * clamp(dot(normalize(t), N), 0., 1.)) / (1. + q * .012) * .8; } }`;

export function createMeadowGrass(scene) {
  const group = new THREE.Group(), ground = { h: 0 }, tone = [0, 0, 0]; group.name = 'whorl-grass'; scene.add(group); const at = (x, z) => { ground.h = drawn(x, z); return ground; };
  /** a tuft's size at (u, z) (below 0: blade by blade close by), its tint into out (below 0, red and green: tall fine grass, that goes in waves) */
  function tuft(u, z, r, s, out, jx) {
    const d = fromTree(u, z); if (d < 1.4) return 0; const flat = LIGHT[1], lit = 0.42 + 0.58 * Math.min(1.35, sheetLight(u, z) / flat), v = (0.9 + jx * 0.2) * lit;
    grassTone(Math.min(1, goldAt(u, z) + (jx - 0.5) * 0.3), 0.12, tone); for (let k = 0; k < 3; k++) out[k] = (-tone[k] / BLADE[k]) * v; out[2] = -out[2];
    return -(0.62 + 0.3 * r) * (0.98 + 0.3 * around(u, z, 8, 41)) * (d < 9 ? 0.45 + 0.55 * (d / 9) : 1);
  }
  const cards = nearAndFar(group, { grid: touch ? 72 : 92, spacing: 0.8, geometry: crossedCards(3, 1.15), map: natureTextures().grass, place: tuft, blades: BLADES, bladeGrid: touch ? 86 : 108, ground: at, cells: C / 0.8 }, { grid: touch ? 70 : 96, spacing: 1.6, width: 2.1, nearW: 1.15 });
  for (const m of [...group.children]) { m.visible = false; group.remove(m); } // (their places alone are wanted: past the blades about one's feet no painted card stands for them, but more blades, below)
  const single = createBlades(group, {
    spacing: 0.8, reach: BLADES, part: NO, thatch: 34, levels: [[BLADES * 0.28, 96, 3], [BLADES * 0.64, 58, 2], [BLADES, 46, 1]],
    cellAt(cx, cz, o) {
      const t = cards.at(cx, cz, 0.8), c = cards.rgb; if (!(t.scale < 0)) { o.scale = 0; return; }
      o.scale = -t.scale; o.r = c[0]; o.g = c[1]; o.b = c[2]; o.x = t.x; o.z = t.z; const h = t.y, slope = (g) => Math.max(-1.2, Math.min(1.2, (g - h) * 2)); o.y = h - 0.03; o.sx = slope(drawn(o.x + 0.5, o.z)); o.sz = slope(drawn(o.x, o.z + 0.5));
    },
  });
  // rolled with the land, lit by its light, and bowed by its own wind: along the lines the grass is combed in
  const far = createSheetBlades(group, { glsl: SHEET_AT, uniforms: {}, part: NO, round: C, from: BLADES,
    stand(x, z, s, out) {
      if (z + s / 2 < Z0 + 10 || z - s / 2 > Z1 - 10) return false; let lo = 1e9, hi = -1e9; const n = s > 20 ? 6 : 2;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const h = SHEET.h[Math.max(0, Math.min(NZ - 1, Math.round((z + (j / n - 0.5) * s - Z0) / STEP))) * NU + ((Math.round((x + (i / n - 0.5) * s) / STEP) % NU) + NU) % NU]; if (h < lo) lo = h; if (h > hi) hi = h; }
      out[0] = (lo + hi) / 2; out[1] = (hi - lo) / 2 + 1.5 + s * 0.05; return true;
    } });
  for (const p of far.parts) { const m = p.mesh.material; if (m.fragmentShader.includes('vFar')) continue; m.fragmentShader = m.fragmentShader.replace('varying vec3 vCol', 'varying vec3 vFar; varying vec3 vCol').replace('receiveShadow ? sunShadowW() : clamp(vCloudSh, 0., 1.)', 'receiveShadow ? sunShadowW() : 1.').replace('float fd = distance', 'lit += vFar * .8;\n  float fd = distance'); }
  rolledGrass(group, WHORL_GLSL, { ...BEND, ...WU, uSunWay: WU.uSunW }, 'whorl-grass', (vs) => { const sheet = vs.startsWith('#define SHEET'); vs = vs.replace('const vec2 WIND = vec2(.8, .6);', (sheet ? '' : LAND) + '#define WIND gWind\n')
    .replace('vec2 leaLay(vec2 p, out vec2 D){', 'vec2 leaLay(vec2 p, out vec2 D){ D = gWind; return linesAt(p); }\nvec2 leaLayHome(vec2 p, out vec2 D){')
    .replace('float leaWave(vec2 f, float t){', 'float leaWave(vec2 f, float t){ return whWave(f, uTime); }\nfloat leaWaveHome(vec2 f, float t){')
    .replace('vec3 leaGusts(vec2 f, float t){', 'vec3 leaGusts(vec2 f, float t){ return vec3(whWave(f, uTime)); }\nvec3 leaGustsHome(vec2 f, float t){')
    .replace('float leaCrest(vec3 g){', 'float leaCrest(vec3 g){ return g.x; }\nfloat leaCrestHome(vec3 g){').replace('float leaSwirl(vec3 g){', 'float leaSwirl(vec3 g){ return 0.; }\nfloat leaSwirlHome(vec3 g){')
    .replace('float leaMound(vec2 f){', 'float leaMound(vec2 f){ return .5; }\nfloat leaMoundHome(vec2 f){')
    .replace('float gustAt(vec2 p, float t){', 'float gustAt(vec2 p, float t){ return whWave(linesAt(p) + 40., uTime) * .8; }\nfloat gustAtHome(vec2 p, float t){')
    .replace('void main(){', `void main(){ gWind = normalize((textureLod(uLie, lookUv(${sheet ? 'aCell.xy + mat2(aCell.z, -aCell.w, aCell.w, aCell.z) * position.xz' : 'aOff.xz'}), 0.).rg * 255. - 127.5) / 127.);`);
    // (its light turns with the land it stands on)
    return sheet ? vs.replace('vec3 eye = -near;', LIT).replace('varying vec3 vCol', 'uniform float uDim; uniform vec3 uOpen, uGlow; uniform vec4 uTree; varying vec3 vFar; vec3 gSun;\nvarying vec3 vCol').replace('normalize(-q)', 'normalize(eye)').replace('dot(n, uSunWay)', 'dot(n, gSun)').replace('normalize(uSunWay + toEye)', 'normalize(gSun + toEye)').replace('max(uSunWay.y, 0.)', 'max(gSun.y, 0.)') : vs; });
  const cull = new RolledCull();
  return {
    group,
    setLight(amb, sun) { single.setLight(amb, sun, null); far.setLight(amb, sun, null); },
    /** once a frame, the bend set and the camera placed */
    update(x, z, camera) { single.player(x, z); far.player(x, z); cards.update(x, z); cull.look(camera); single.fill(x, z); single.show(cull); far.show(cull); },
  };
}
