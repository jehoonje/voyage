// Great white clouds inside the curled-up land (index.js): along the join overhead, and in the two ways out of the tube, where
// the land is coarsest and gives way to the sky. They are the rolled autumn land's own clouds (../roll/cloudsView.js: solid
// shapes that carry their light with them), the coarser cut of each. They swell up as the land closes and are gone before it lies
// flat; drawn before the land behind them, so what they cover is not worked out at all.
import * as THREE from 'three';
import { noiseTexture } from '../airlight.js';
import { V, F, shapesOf } from '../roll/cloudsView.js';
import { BEND } from './bend.js';

/** [round (rad from underfoot, + to the side), along (m), off the land (share of the radius), size (m), turn, shape]. Along the join they go by as one walks; those in the ways out keep their distance */
const JOIN = [[3.02, 60, 0.02, 84, 0.4, 0], [3.28, 250, 0.01, 62, 2.1, 1], [2.98, 430, 0.03, 100, 1.2, 0], [3.3, 640, 0.02, 74, 3.6, 1], [3.05, 850, 0.02, 66, 5.0, 2]], PERIOD = 1060;
const ENDS = [[2.5, 760, 0.0, 128, 0.7, 0], [-2.2, 800, 0.0, 118, 2.9, 1], [1.5, 820, -0.02, 132, 1.9, 1], [-1.25, 840, -0.02, 124, 4.1, 0]];

export function createCurlClouds(scene, land, sky) {
  const group = new THREE.Group(); group.name = 'curl-clouds'; group.visible = false; scene.add(group); const list = []; let asked = false;
  const base = { uSunW: land.uLDir, uSunC: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uBounce: { value: new THREE.Color() }, uT: sky, uAirNoise: { value: noiseTexture() } };
  function fetchThem() {
    if (asked) return; asked = true;
    fetch('assets/roll-clouds.bin').then((r) => r.arrayBuffer()).then((buf) => {
      const shapes = shapesOf(buf), add = ([round, along, off, size, turn, k], end) => {
        const own = { uSunO: { value: new THREE.Vector3() }, uSize: { value: size } }, mesh = new THREE.Mesh(shapes[k * 2 + 1], new THREE.ShaderMaterial({ vertexShader: '// UNBENT\n' + V, fragmentShader: F, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...base, ...own } }));
        mesh.name = 'curl-cloud'; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.renderOrder = 800; group.add(mesh); list.push({ round, along, off, size, turn, end, mesh, own }); };
      for (const c of JOIN) add(c, 0); for (const c of ENDS) { add(c, 1); add([-c[0], c[1], c[2], c[3], c[4] + 1.3, c[5]], -1); }
    }).catch(() => { asked = false; });
  }
  const m = new THREE.Matrix4(), turn = new THREE.Quaternion(), about = new THREE.Quaternion(), q = new THREE.Quaternion(), axis = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), s = new THREE.Vector3(), ball = new THREE.Sphere(), sees = Object.getPrototypeOf(new THREE.Frustum()).intersectsSphere;
  return {
    group, fetch: fetchThem, list, samples: () => list.slice(0, 1).map((o) => new THREE.Mesh(o.mesh.geometry, o.mesh.material)),
    /** c: how closed; the frustum: the camera's */
    update(c, frustum) {
      const grow = Math.min(1, Math.max(0, (c - 0.52) / 0.42)); group.visible = grow > 0.01 && list.length > 0; if (!group.visible) return;
      const { k, x, y, z, sx, sz } = BEND, R = 1 / k, ax = -sz, az = sx, on = x * ax + z * az; axis.set(ax, 0, az); // (along the tube)
      const day = land.uDay.value, L = land.uSunC.value, most = Math.max(L.r, L.g, L.b, 1e-3), mixed = (o, n, r, g, b) => o.setRGB(n[0] + (r - n[0]) * day, n[1] + (g - n[1]) * day, n[2] + (b - n[2]) * day); // (white by day whatever the land about them, blue by night)
      mixed(base.uSunC.value, [0.1, 0.13, 0.22], 1.5 * L.r / most, 1.45 * L.g / most, 1.4 * L.b / most); mixed(base.uShade.value, [0.1, 0.12, 0.23], 0.92, 0.98, 1.06); mixed(base.uBounce.value, [0.08, 0.1, 0.17], 0.84, 0.86, 0.88);
      for (const o of list) {
        const a = o.round, r = R * (1 - o.off), g = grow * grow * (3 - 2 * grow), size = o.size * (0.25 + 0.75 * g); let l = o.end ? o.end * o.along : (((o.along - on) % PERIOD) + PERIOD * 1.5) % PERIOD - PERIOD / 2;
        const lat = Math.sin(a) * r, h = R - Math.cos(a) * r; at.set(x + sx * lat + ax * l, y + h, z + sz * lat + az * l);
        // its foot on the land there: turned about the tube as the land is
        about.setFromAxisAngle(axis, a); turn.setFromAxisAngle(up, o.turn); q.copy(about).multiply(turn); m.compose(at, q, s.setScalar(size * (0.4 + 0.6 * g))); o.mesh.matrix.copy(m); o.mesh.matrixWorldNeedsUpdate = true;
        o.own.uSunO.value.copy(land.uLDir.value).applyQuaternion(q.invert());
        ball.center.copy(at); ball.radius = size * 1.7; o.mesh.visible = (!o.end ? Math.abs(l) < 520 : true) && sees.call(frustum, ball);
      }
    },
  };
}
