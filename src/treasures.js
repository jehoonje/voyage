// The treasures in the world (treasureList.js: the list of them and their riddles). Each sits in its hiding place — a
// clam on the reef, a boat gone down, a ledge behind the great falls — built as you come near and let go again behind
// you. Close by it gives a glint now and then, no more; call out (echoCall.js) and it answers. Walk (or dive) up to it
// and it is yours: it hops up, turns once round to look at you, and goes along. The museum has a case for each.
import * as THREE from 'three';
import { createModels } from './glb.js';
import { museumSite } from './museum.js';
import { causticize } from './underwater.js';
import { bell } from './echoVoice.js';
import { TREASURES, TREASURE_IDS } from './treasureList.js';
import { museumAt, spotOf, placeOf, treasureClear } from './treasureSpots.js';

export const TREASURE_FILES = { treasures: 'assets/models/treasures.glb' };
const FETCH = 700, BUILD = 300, DROP = 380; // m: the models are asked for, the place is made, and let go again
export const REACH = 3.1, ANSWER = 320;      // m: near enough to take it out; near enough for it to hear you
const TAKE = 3.4;                            // s: how long it shows itself

museumAt(museumSite); // (the last of them is hidden behind it)
export { spotOf, placeOf, treasureClear };

const GLINT_VS = `uniform float uPx; attribute float aK; uniform float uT, uA; varying float vA;
void main(){ float t = fract(uT * .11 + aK), on = smoothstep(0., .03, t) * smoothstep(.12, .05, t); vA = on * uA;
  vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * (90. + 60. * on) / max(-mv.z, 1.); }`;
const GLINT_FS = `varying float vA; void main(){ vec2 q = abs(gl_PointCoord - .5) * 2.; float s = max(0., 1. - q.x * 12. - q.y) + max(0., 1. - q.y * 12. - q.x) + .5 * max(0., 1. - length(q) * 2.6);
  if (vA * s < .004) discard; gl_FragColor = vec4(vec3(1., .93, .74) * s * vA, 1.); }`;

/** found(id, first): one has been taken out. blocked(): not now (a ride, a menu...) */
export function createTreasures({ scene, P, progress, models = null, onFound = () => {} }) {
  if (!models) models = createModels(TREASURE_FILES);
  const live = new Map(); // id → { g, fig, glint }
  let asked = false, t = 0, scan = 0, taking = null;
  const wet = new Map(); // a material → the same one, for under the sea
  const seaMat = (m) => { if (!wet.has(m)) { const c = m.clone(); c.vertexColors = true; causticize(c, null, { rim: 0.3, min: 0.2 }); wet.set(m, c); } return wet.get(m); };
  const glintGeo = new THREE.BufferGeometry();
  glintGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.75, 0.2, 0.22, 0.4, 0.25, -0.2, 0.55, 0.25], 3)); glintGeo.setAttribute('aK', new THREE.Float32BufferAttribute([0, 0.37, 0.71], 1));

  function build(id) {
    const T = TREASURES[id], s = spotOf(id); if (!s || !models.has('treasures')) return;
    const g = new THREE.Group(), under = s.y < -1.5;
    const h = models.make('treasures', { pick: 'hide_' + T.hide, raw: true }), f = models.make('treasures', { pick: 'tre_' + id, raw: true });
    if (!h || !f) return;
    const fig = new THREE.Group(); fig.add(f); f.scale.setScalar(T.size); fig.position.set(...T.at); fig.rotation.y = T.turn;
    g.add(h, fig); g.position.set(s.x, s.y, s.z); g.rotation.y = s.face;
    if (under) g.traverse((o) => { if (o.isMesh) o.material = seaMat(o.material); });
    const glint = new THREE.Points(glintGeo, new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uA: { value: 1 }, uPx: { value: Math.min(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, 2) } },
      vertexShader: GLINT_VS, fragmentShader: GLINT_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glint.scale.setScalar(T.size); glint.renderOrder = 6; fig.add(glint);
    const has = progress.finds.has(id); fig.visible = !has;
    scene.add(g); live.set(id, { g, fig, glint, y0: T.at[1], turn: T.turn });
  }
  function drop(id) { const o = live.get(id); scene.remove(o.g); o.glint.material.dispose(); live.delete(id); }

  return {
    models,
    /** the one within reach that you haven't got yet: its id, or null */
    get near() {
      if (taking) return null;
      for (const [id, o] of live) { if (!o.fig.visible || progress.finds.has(id)) continue; const p = placeOf(id); if (Math.hypot(p[0] - P.x, p[2] - P.z) < REACH && Math.abs(p[1] - P.y) < 3) return id; }
      return null;
    },
    get busy() { return !!taking; },
    /** take out the one within reach */
    take() {
      const id = this.near; if (!id) return false;
      const p = placeOf(id); P.face = Math.atan2(p[0] - P.x, p[2] - P.z); P.vx = P.vz = 0;
      taking = { id, t: 0, said: false }; bell({ step: 1, gain: 0.5 }); bell({ step: 2, gain: 0.5, delay: 0.42 });
      return true;
    },
    /** those within earshot of (x, z), for a call to be answered: [{ x, z, d }] */
    hear(x, z) {
      const out = [];
      for (const id of TREASURE_IDS) { if (progress.finds.has(id)) continue; const p = placeOf(id); if (!p) continue; const d = Math.hypot(p[0] - x, p[2] - z); if (d < ANSWER) out.push({ x: p[0], z: p[2], d }); }
      return out.sort((a, b) => a.d - b.d);
    },
    update(dt) {
      t += dt;
      if ((scan -= dt) <= 0) {
        scan = 0.7;
        for (const id of TREASURE_IDS) {
          const s = spotOf(id); if (!s) continue; const d = Math.hypot(s.x - P.x, s.z - P.z);
          if (d < FETCH && !asked && models.start) { asked = true; models.start(); }
          if (d < BUILD && !live.has(id)) build(id); else if (d > DROP && live.has(id)) drop(id);
        }
      }
      for (const [id, o] of live) {
        const mine = taking && taking.id === id; o.glint.material.uniforms.uT.value = t;
        if (mine) continue;
        o.fig.visible = !progress.finds.has(id);
        o.fig.position.y = o.y0 + Math.max(0, Math.sin(t * 1.7)) * 0.008; o.fig.rotation.y = o.turn + Math.sin(t * 0.6) * 0.06; // (it breathes)
      }
      if (taking) {
        const o = live.get(taking.id), k = (taking.t += dt) / TAKE, e = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
        if (o) {
          const up = e(k / 0.3), away = e((k - 0.84) / 0.16), p = placeOf(taking.id), s = spotOf(taking.id), look = o.turn + Math.atan2(Math.sin(Math.atan2(P.x - p[0], P.z - p[2]) - s.face - o.turn), Math.cos(Math.atan2(P.x - p[0], P.z - p[2]) - s.face - o.turn)); // (the short way round)
          o.fig.position.y = o.y0 + up * 0.75 + Math.sin(k * 20) * 0.02 * up; o.fig.rotation.y = o.turn + (look - o.turn) * up + e((k - 0.12) / 0.5) * Math.PI * 2; o.fig.scale.setScalar((1 + up * 0.35) * (1 - away) + 1e-3);
          o.glint.material.uniforms.uA.value = 1 + up * 1.5;
        }
        if (k >= 1) {
          const id = taking.id; taking = null; if (o) { o.fig.visible = false; o.fig.scale.setScalar(1); }
          if (progress.addFind(id)) onFound(id);
        }
      }
    },
    /** testing aid */
    get live() { return live; },
  };
}
