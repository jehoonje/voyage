// The tall grass about one's feet in the whorled meadow (발밑의 긴 풀): the game's own, blade by blade close by and in cards further off
// (../meadowBlades.js, ../grass.js), as the great meadows' windy plain has it, planted on this land and combed the way it lies here. Past
// it the ground wears its picture of the same grass (groundView.js), in the same colours and under the same waves of wind.
import * as THREE from 'three';
import { createBlades, Cull } from '../meadowBlades.js';
import { nearAndFar, crossedCards, BLADES } from '../grass.js';
import { natureTextures } from '../textures.js';
import { BEND, rolled } from '../roll/bend.js';
import { rolledGrass } from '../roll/verge.js';
import { WHORL_GLSL } from './bend.js';
import { GRASS_GLSL, grassTone } from './tone.js';
import { WU, LOOK_UV, LINES_GLSL } from './groundView.js';
import { C, drawn, goldAt, around, fromTree, sheetLight, LIGHT } from './land.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches, NO = { value: 0 };
/** the eye's view, asked of places on the flat */
class RolledCull extends Cull { constructor() { super(); this.v = new THREE.Vector3(); } sees(x, y, z, r) { const v = this.v; rolled(x, y, z, v); return super.sees(v.x, v.y, v.z, r); } }
const BLADE = [0.36, 0.46, 0.2]; // (the blades' own middling colour, which a tint is laid over)

export function createMeadowGrass(scene) {
  const group = new THREE.Group(), ground = { h: 0 }, tone = [0, 0, 0]; group.name = 'whorl-grass'; scene.add(group); const at = (x, z) => { ground.h = drawn(x, z); return ground; };
  /** a tuft's size at (u, z) (below 0: blade by blade close by), its tint into out (below 0, red and green: tall fine grass, that goes in waves) */
  function tuft(u, z, r, s, out, jx) {
    const d = fromTree(u, z); if (d < 1.4) return 0; const flat = LIGHT[1], lit = 0.42 + 0.58 * Math.min(1.35, sheetLight(u, z) / flat), v = (0.9 + jx * 0.2) * lit;
    grassTone(Math.min(1, goldAt(u, z) + (jx - 0.5) * 0.3), 0.12, tone); for (let k = 0; k < 3; k++) out[k] = (-tone[k] / BLADE[k]) * v; out[2] = -out[2];
    return -(0.62 + 0.3 * r) * (0.98 + 0.3 * around(u, z, 8, 41)) * (d < 9 ? 0.45 + 0.55 * (d / 9) : 1);
  }
  const cards = nearAndFar(group, { grid: touch ? 72 : 92, spacing: 0.8, geometry: crossedCards(3, 1.15), map: natureTextures().grass, place: tuft, blades: BLADES, bladeGrid: touch ? 86 : 108, ground: at, cells: C / 0.8 }, { grid: touch ? 70 : 96, spacing: 1.6, width: 2.1, nearW: 1.15 });
  const single = createBlades(group, {
    spacing: 0.8, reach: BLADES, part: NO, thatch: 34, levels: [[BLADES * 0.28, 96, 3], [BLADES * 0.64, 58, 2], [BLADES, 46, 1]],
    cellAt(cx, cz, o) {
      const t = cards.at(cx, cz, 0.8), c = cards.rgb; if (!(t.scale < 0)) { o.scale = 0; return; }
      o.scale = -t.scale; o.r = c[0]; o.g = c[1]; o.b = c[2]; o.x = t.x; o.z = t.z; const h = t.y, slope = (g) => Math.max(-1.2, Math.min(1.2, (g - h) * 2)); o.y = h - 0.03; o.sx = slope(drawn(o.x + 0.5, o.z)); o.sz = slope(drawn(o.x, o.z + 0.5));
    },
  });
  // rolled with the land, lit by its light, and bowed by its own wind: along the lines the grass is combed in
  const own = `uniform sampler2D uLook, uLie;\n${LOOK_UV}\n${LINES_GLSL.replaceAll('texture2D', 'texture2D')}\n${GRASS_GLSL}\nvec2 gWind = vec2(1., 0.);\n#define WIND gWind\n`;
  rolledGrass(group, WHORL_GLSL, { ...BEND, ...WU, uSunWay: WU.uSunW }, 'whorl-grass', (vs) => vs.replace('const vec2 WIND = vec2(.8, .6);', own)
    .replace('float leaWave(vec2 p, float t){', 'float leaWave(vec2 p, float t){ return whWave(linesAt(p), uTime); }\nfloat leaWaveHome(vec2 p, float t){')
    .replace('float gustAt(vec2 p, float t){', 'float gustAt(vec2 p, float t){ return whWave(linesAt(p) + 40., uTime) * .8; }\nfloat gustAtHome(vec2 p, float t){')
    .replace('void main(){', 'void main(){ gWind = normalize((textureLod(uLie, lookUv(aOff.xz), 0.).rg * 255. - 127.5) / 127.);')
    .replaceAll('vec2(.8, .6) * (wave', 'WIND * (wave').replace('vec3(1.4, 1.66, 1.25)', 'vec3(1.02, 1.09, .87) * (1. + .42 * gOut)')
    // (past the blades they sink away into the ground's own picture of the grass, and wear its light: no line of dark tufts where they begin)
    .replace('  p *= sc;\n', `  gOut = smoothstep(${(BLADES - 3).toFixed(1)}, ${(BLADES + 12).toFixed(1)}, d); if (aCol.r < 0.) sc *= 1. - .8 * gOut;\n  p *= sc;\n`).replace('vec2 gWind =', 'float gOut = 0.; vec2 gWind ='));
  const cull = new RolledCull();
  return {
    group,
    setLight(amb, sun) { single.setLight(amb, sun, null); cards.setLight(amb, sun, null); },
    /** once a frame, the bend set and the camera placed */
    update(x, z, camera) { single.player(x, z); cards.update(x, z); cull.look(camera); single.fill(x, z); single.show(cull); cards.show(cull); },
  };
}
