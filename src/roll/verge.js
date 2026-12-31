// What grows and lies along the rolled land's road (길섶): home's own straw, blade by blade close by and in cards further off, and home's own
// fallen leaves (../grass.js, ../meadowBlades.js: the same shaders and pictures), so the avenue in here is the avenue out there. Only their last
// step is changed: each corner is rolled with the land (bend.js). Off the road there is none, and none of it is worked out.
import * as THREE from 'three';
import { createField, nearAndFar, crossedCards, flatCard, fallPictures, BLADES } from '../grass.js';
import { createBlades, Cull } from '../meadowBlades.js';
import { sstep } from '../noise.js';
import { BEND, BEND_GLSL, rolled } from './bend.js';
import { GU } from './groundView.js';
import { C, drawn, offRoad, avenueAt, pathAt, litterAt, around } from './land.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches, NO = { value: 0 };
/** the eye's view, asked of places on the flat */
class RolledCull extends Cull { constructor() { super(); this.v = new THREE.Vector3(); } sees(x, y, z, r) { const v = this.v; rolled(x, y, z, v); return super.sees(v.x, v.y, v.z, r); } }

/** home's grass (every mesh in group) made to stand on a land that curls up: each corner is rolled with it. glsl: its bend; uniforms: what that and own() want; own: what else to change of the
 *  vertex shader. Gives the materials */
export function rolledGrass(group, glsl, uniforms, name, own = (vs) => vs) {
  const done = new Set(); group.traverse((o) => { const m = o.material; o.name = o.name === 'grass' ? name : o.name; if (!m || done.has(m)) return; done.add(m); Object.assign(m.uniforms, uniforms);
    m.vertexShader = own(m.vertexShader).replace('void main(){', glsl + 'void main(){').replace('vWorld = p;', 'p = rollP(p); vWorld = p;').replace('vWorld = wp;', 'wp = rollP(wp); vWorld = wp;')
      .replace('vec4 mvPosition = vec4(mat3(viewMatrix) * q, 1.);', 'vec4 mvPosition = viewMatrix * vec4(p, 1.);'); }); // (the blades are put together from the eye, for far-off lands; these lie close to the middle of their own)
  return done;
}

export function createVerge(scene) {
  const group = new THREE.Group(); group.name = 'roll-verge'; scene.add(group); const ground = { h: 0 }, at = (x, z) => { ground.h = offRoad(x, z) < 68 ? drawn(x, z) : -9; return ground; };
  /** the straw's size at (u, z) (below 0: blade by blade close by), its tint into out; as grass.js straw() has it */
  function straw(u, z, r, s, out, jx) {
    const a = avenueAt(u, z); if (jx >= a || r >= 0.9 * a || jx < pathAt(u, z) * 1.2 || jx < litterAt(u, z) * 0.85) return 0;
    const v = 0.85 + r * 0.3; out[0] = 1.05 * v; out[1] = 0.98 * v; out[2] = 0.9 * v; return -0.95 * (0.7 + r * 0.5) * (0.98 + 0.26 * around(u, z, 12, 41));
  }
  const map = fallPictures(), cells = C / 0.8;
  const cards = nearAndFar(group, { grid: touch ? 72 : 92, spacing: 0.8, geometry: crossedCards(3, 1.15), map: map.straw, place: straw, blades: BLADES, bladeGrid: touch ? 86 : 108, ground: at, cells }, { grid: touch ? 70 : 96, spacing: 1.6, width: 2.1, nearW: 1.15 });
  const leaves = createField(group, {
    grid: 96, spacing: 0.75, geometry: flatCard(1.5), map: map.leaves, stiff: 0, ground: at, cells: C / 0.75,
    place(u, z, r, s, out, jx) { const k = litterAt(u, z) * sstep(0, 0.3, avenueAt(u, z)); if (r >= Math.min(1, k * 1.4)) return 0; const v = 0.85 + jx * 0.3; out[0] = v; out[1] = 0.6 * v; out[2] = 0.42 * v; return 1 + r * 0.5; },
  });
  const single = createBlades(group, {
    spacing: 0.8, reach: BLADES, part: NO, thatch: 34, levels: [[BLADES * 0.28, 96, 3], [BLADES * 0.64, 58, 2], [BLADES, 46, 1]],
    cellAt(cx, cz, o) {
      const t = cards.at(cx, cz, 0.8), c = cards.rgb; if (!(t.scale < 0)) { o.scale = 0; return; }
      o.scale = -t.scale; o.r = c[0]; o.g = c[1]; o.b = -c[2]; o.x = t.x; o.z = t.z; const h = t.y, slope = (g) => Math.max(-1.2, Math.min(1.2, (g - h) * 2)); o.y = h - 0.03; o.sx = slope(drawn(o.x + 0.5, o.z)); o.sz = slope(drawn(o.x, o.z + 0.5));
    },
  });
  // rolled with the land, and lit by its light
  const done = rolledGrass(group, BEND_GLSL, { ...BEND, uSunWay: GU.uSunW }, 'roll-verge');
  const cull = new RolledCull(), all = [cards, leaves]; let on = true;
  return {
    group, mats: done,
    setLight(amb, sun) { single.setLight(amb, sun, null); for (const f of all) f.setLight(amb, sun, null); },
    /** once a frame, the bend set and the camera placed */
    update(x, z, camera) {
      const want = offRoad(x, z) < 90; if (want !== on) { on = want; group.visible = on; } if (!on) return;
      single.player(x, z); for (const f of all) f.update(x, z); cull.look(camera); single.fill(x, z); single.show(cull); cards.show(cull);
    },
  };
}
