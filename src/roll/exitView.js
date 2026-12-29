// The way out, plain to see (출구): a shaft of pale light standing on the road where one came in, tall enough to be made out from the
// far side of it all, and a mark on the screen that says how far it is: on the light itself while that is in view, else an arrow the
// shorter way round. Both stand quite still. One quad, and two small pieces of the page.
import * as THREE from 'three';
import { pointAt } from '../beacon.js';
import { rolled } from './bend.js';
import { near, roadY, roadZ } from './land.js';
import { sstep } from '../noise.js';

const TALL = 118, WIDE = 11, AHEAD = 46, PAD = [64, 170, 250]; // m; m along the road the arrow points when it is out of sight; px kept clear of the edges
/** how far it is from (x, z), the short way round (m), as it is said */
export const away = (x, z = roadZ(0)) => { const d = Math.hypot(near(x), z - roadZ(0)); return d < 100 ? Math.max(5, Math.round(d / 5) * 5) : Math.round(d / 10) * 10; };

export function createExitView(scene, tt) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide, fog: false, uniforms: { uFoot: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uK: { value: 1 } },
    vertexShader: 'uniform vec3 uFoot, uUp; varying vec2 vQ; void main(){ vQ = vec2(position.x * 2., position.y); vec3 s = normalize(cross(uUp, cameraPosition - uFoot)); gl_Position = projectionMatrix * viewMatrix * vec4(uFoot + uUp * position.y * ' + TALL.toFixed(1) + ' + s * position.x * ' + (WIDE * 2).toFixed(1) + ', 1.); }',
    fragmentShader: 'varying vec2 vQ; uniform float uK; void main(){ float x = abs(vQ.x), y = vQ.y, core = exp(-x * x * 34.), wide = exp(-x * x * 5.) * smoothstep(1., .55, x); float k = (core * .62 + wide * .4) * smoothstep(1., .12, y) * smoothstep(0., .01, y); gl_FragColor = vec4(vec3(1., .93, .74) * k * uK, 0.); }',
  });
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), beam = new THREE.Mesh(geo, mat); beam.frustumCulled = false; beam.renderOrder = 940; beam.name = 'roll-exit'; scene.add(beam);
  const foot = mat.uniforms.uFoot.value, up = mat.uniforms.uUp.value, v = new THREE.Vector3(); let layer = null, spot = null, said = null, was = -1, wait = 0;
  if (typeof document !== 'undefined' && document.body) {
    layer = document.createElement('div'); layer.id = 'rollWay'; layer.setAttribute('aria-hidden', 'true'); spot = document.createElement('i'); spot.className = 'fk-spot way'; spot.hidden = true; said = document.createElement('small'); spot.append(document.createElement('b'), said); layer.append(spot); document.body.append(layer);
  }
  return {
    beam,
    hide() { if (spot) spot.hidden = true; was = -1; },
    /** once a frame, the bend set and the camera placed. show: may the mark be there */
    update(P, camera, show) {
      const u = near(P.x), a = rolled(P.x - u, roadY(0) - 1, roadZ(0), foot); up.set(-Math.sin(a), Math.cos(a), 0);
      const d = camera.position.distanceTo(foot); mat.uniforms.uK.value = 0.14 + 0.86 * sstep(20, 190, d); // (close by, the shimmer itself is seen in it)
      if (!spot) return; const off = Math.hypot(u, P.z - roadZ(0)); if (!show || off < 12) { if (!spot.hidden) spot.hidden = true; return; } if (spot.hidden) spot.hidden = false;
      v.copy(foot).addScaledVector(up, 12).project(camera); const w = innerWidth, h = innerHeight, seen = v.z < 1 && Math.abs(v.x) < 0.8 && v.y < 1 - (2 * PAD[1]) / h && v.y > -1 + (2 * PAD[2]) / h;
      if (seen) v.copy(foot).addScaledVector(up, 12); else { const x = P.x - Math.sign(u) * Math.min(AHEAD, Math.abs(u)), z = P.z + Math.max(-AHEAD, Math.min(AHEAD, roadZ(x) - P.z)); rolled(x, Math.max(roadY(x), P.y) + 2, z, v); }
      pointAt(spot, v, camera, w, h, PAD); const m = away(P.x, P.z); if (m !== was && --wait <= 0) { was = m; wait = 12; said.textContent = tt('Exit {m} m', { m }); }
    },
  };
}
