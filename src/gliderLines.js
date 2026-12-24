// What a paraglider pilot has hold of (패러글라이더의 줄과 손잡이): the risers led out round the head, and a brake
// handle in each fist, its cord running up through a pulley on the riser and on to the wing's trailing edge.
//
// The wing's model (tools/paraglider.blend.py) clips both risers in over the shoulders, straight up: through the big
// head of this hiker. Here they are spread, as a spreader bar would, and the lines above drawn in after them, less and
// less up to the canopy, which stays as it is.
// All in the rig's own space: metres, its origin between the shoulders, +z ahead; side −1 is −x (the bones named L), +1 is +x; one flies facing +z, so +x is on the left hand.
import * as THREE from 'three';

const RISER_TOP = 0.42, WING = 4.9;            // m: the top of the risers, and where the lines meet the canopy
const AT_FOOT = 0.02, AT_TOP = 0.25;           // m: how much further out they stand there
export const PULLEY = { x: 0.21 + AT_TOP, y: RISER_TOP - 0.02, z: -0.03 };
/** how far out a point of the lines at height y is moved */
export const spread = (y) => (y <= 0 ? AT_FOOT : y < RISER_TOP ? AT_FOOT + (AT_TOP - AT_FOOT) * (y / RISER_TOP) : Math.max(0, AT_TOP * (1 - (y - RISER_TOP) / (WING - RISER_TOP))));

/** where a fist holds its handle. pull 0..1: how far that brake is drawn down */
export function gripAt(side, pull = 0, sway = 0) {
  return { x: side * (0.385 + 0.02 * pull), y: -0.06 - 0.18 * pull + sway, z: 0.09 + 0.05 * pull };
}

const spreadGeo = new WeakMap();
function spreadOut(geo) {
  let g = spreadGeo.get(geo); if (g) return g;
  g = geo.clone(); const p = g.attributes.position, a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); a[i * 3] = x + Math.sign(x) * spread(y); a[i * 3 + 1] = y; a[i * 3 + 2] = p.getZ(i); }
  g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.computeBoundingBox(); g.computeBoundingSphere();
  spreadGeo.set(geo, g); return g;
}

const UP = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
let cordGeo, barGeo, cordMat, barMat, knobGeo;
/** a cord between two points */
function lay(m, ax, ay, az, bx, by, bz) {
  d.set(bx - ax, by - ay, bz - az); const l = d.length() || 1e-4;
  m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / l));
}

/** dress a wing (models.make('paraglider')) hung in rig: → { hold(gripL, gripR) } called each frame with gripAt's */
export function createHandles(rig, wing) {
  wing.traverse((o) => {
    if (!o.isMesh) return; const n = o.name || '';
    if (n.startsWith('lines')) o.geometry = spreadOut(o.geometry);
    else if (n.startsWith('toggles')) o.visible = false; // (its own handles hang where no hand is)
  });
  if (!cordGeo) {
    cordGeo = new THREE.CylinderGeometry(0.0075, 0.0075, 1, 5, 1, true); barGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.15, 8).rotateZ(Math.PI / 2); knobGeo = new THREE.SphereGeometry(0.021, 8, 6);
    cordMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.7 }); barMat = new THREE.MeshStandardMaterial({ color: 0xf2b53c, roughness: 0.65 });
  }
  const mk = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; rig.add(o); return o; };
  const sides = [-1, 1].map((s) => {
    const pulley = mk(knobGeo, cordMat); pulley.position.set(s * PULLEY.x, PULLEY.y, PULLEY.z);
    for (const [x, y, z] of [[1.35, 4.62, -0.78], [2.75, 3.72, -0.6]]) lay(mk(cordGeo, cordMat), s * PULLEY.x, PULLEY.y, PULLEY.z, s * x, y, z); // (on to the trailing edge)
    return { s, bar: mk(barGeo, barMat), a: mk(cordGeo, cordMat), b: mk(cordGeo, cordMat), up: mk(cordGeo, cordMat), knot: mk(knobGeo, barMat) };
  });
  return {
    hold(L, R) {
      for (const q of sides) {
        const g = q.s < 0 ? L : R, dx = q.s * PULLEY.x - g.x, dy = PULLEY.y - g.y, dz = PULLEY.z - g.z, l = Math.hypot(dx, dy, dz) || 1, k = Math.min(0.11, l * 0.6) / l;
        const nx = g.x + dx * k, ny = g.y + dy * k, nz = g.z + dz * k; // where the loop's two straps come together
        q.bar.position.set(g.x, g.y, g.z); q.knot.position.set(nx, ny, nz); q.knot.scale.setScalar(0.7);
        lay(q.a, g.x - 0.07, g.y, g.z, nx, ny, nz); lay(q.b, g.x + 0.07, g.y, g.z, nx, ny, nz); lay(q.up, nx, ny, nz, q.s * PULLEY.x, PULLEY.y, PULLEY.z);
      }
    },
  };
}
