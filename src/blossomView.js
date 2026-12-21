// The blossom hills (blossom.js) as you are in them: petals drifting down from the cherries round you and lying a
// while in the grass, and the fair sky the hills always keep (weather.steer, as the salt flat keeps its own).
// The trees, flowers and stones themselves: wonderFlora.js; the ground's colour, the grass and the sound of the
// meadow: world.js, grass.js, soundscape.js.
import * as THREE from 'three';
import { blossomField, blossomNear, blossomTree, TREE_CELL, avenueAt, avenueUV, AVENUE, AVE_STEP, AVE_ROW } from './blossom.js';
import { sample } from './world.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const N = touch ? 150 : 240; // petals in the air (and lying) round you at once
const AROUND = 34; // m: they fall from the trees this close to you

/** a petal: a small cupped oval, pale pink to white at its tip */
function petalGeometry() {
  const g = new THREE.PlaneGeometry(0.075, 0.06, 2, 2);
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, (x * x) * 6 + (y * y) * 4); // cupped
    const t = (y + 0.03) / 0.06; // base (deeper pink) to tip (near white)
    c[i * 3] = 1; c[i * 3 + 1] = 0.78 + 0.16 * t; c[i * 3 + 2] = 0.86 + 0.1 * t;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

export function createBlossomView(scene, weather) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: new THREE.Color(0xf6c9d6), emissiveIntensity: 0.32 });
  const mesh = new THREE.InstancedMesh(petalGeometry(), mat, N);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.name = 'blossomPetals';
  scene.add(mesh);
  const P = [];
  for (let i = 0; i < N; i++) P.push({ x: 0, y: -999, z: 0, vy: 0, ph: Math.random() * 6.283, ax: new THREE.Vector3(1, 0, 0), spin: 0, rest: Math.random() * 4, t: 0, sc: 0 });
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  let want = null, on = 0, px = 0, pz = 0;

  /** a tree close to you (the hills' own or the avenue's), or null: [x, z, crown height] */
  function treeNear() {
    for (let k = 0; k < 6; k++) {
      const x = px + (Math.random() * 2 - 1) * AROUND, z = pz + (Math.random() * 2 - 1) * AROUND;
      const t = blossomTree(Math.floor(x / TREE_CELL), Math.floor(z / TREE_CELL));
      if (t) return [t.x, t.z, 5 + t.s * 3];
      const [u, v] = avenueUV(x, z);
      if (Math.abs(u) < AVENUE.len / 2 && Math.abs(Math.abs(v) - AVE_ROW) < 3) {
        const uu = Math.round(u / AVE_STEP) * AVE_STEP, [ax, az] = avenueAt(uu, Math.sign(v) * AVE_ROW);
        return [ax, az, 5.5 + Math.random() * 2];
      }
    }
    return null;
  }
  function spawn(p) {
    const t = treeNear();
    if (!t) { p.rest = 0.5 + Math.random(); p.sc = 0; return; }
    const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 4;
    p.x = t[0] + Math.sin(a) * r; p.z = t[1] + Math.cos(a) * r;
    p.y = sample(p.x, p.z).h + t[2] * (0.55 + Math.random() * 0.4);
    p.vy = 0.32 + Math.random() * 0.3;
    p.spin = (Math.random() - 0.5) * 9;
    p.ax.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    p.sc = (0.8 + Math.random() * 0.5) * 1.6;
    p.rest = 0; p.t = 0;
  }

  let pastel = 0;
  return {
    /** call every frame, before the weather updates (it may steer the sky). x, z: where you are; now: seconds */
    update(dt, x, z, now) {
      px = x; pz = z;
      // the fair sky: on the hills and a little way round them
      const bn = blossomNear(x, z), w = bn > 0.35 ? 'clear' : null;
      pastel += (Math.min(1, Math.max(0, (bn - 0.2) / 0.45)) - pastel) * Math.min(1, dt * 0.6); // the pastel grade, eased in
      if (w !== want) { want = w; weather.steer(w); }
      // petals: only in among the trees
      const f = blossomField(x, z);
      on += ((f > 0.25 ? 1 : 0) - on) * Math.min(1, dt * 0.8);
      mesh.visible = on > 0.02;
      if (!mesh.visible) return;
      const wx = 0.55 + Math.sin(now * 0.13) * 0.35, wz = 0.25 + Math.cos(now * 0.09) * 0.2; // a light breeze, turning slowly
      for (let i = 0; i < N; i++) {
        const p = P[i];
        if (p.rest > 0) {
          p.rest -= dt; // lying in the grass a while, then another lets go somewhere
          if (p.rest <= 0) spawn(p);
        } else {
          p.t += dt;
          const sw = Math.sin(now * 1.9 + p.ph);
          p.x += (wx + Math.cos(p.ph) * sw * 0.5) * dt;
          p.z += (wz + Math.sin(p.ph) * sw * 0.5) * dt;
          p.y -= p.vy * (0.7 + 0.5 * Math.abs(sw)) * dt;
          const g = sample(p.x, p.z).h + 0.04;
          if (p.y <= g) { p.y = g; p.rest = 2 + Math.random() * 4; }
          if (Math.abs(p.x - px) > AROUND * 1.6 || Math.abs(p.z - pz) > AROUND * 1.6) { p.rest = Math.random(); p.sc = 0; } // left behind
        }
        if (!p.sc) { mesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); continue; }
        if (p.rest > 0) _q.setFromAxisAngle(_up, p.ph).multiply(_q2.setFromAxisAngle(_v.set(1, 0, 0), -1.5));
        else { _q.setFromAxisAngle(p.ax, p.t * p.spin + p.ph); _q2.setFromAxisAngle(_up, Math.sin(now * 1.9 + p.ph) * 0.8); _q.premultiply(_q2); }
        const fade = (p.rest > 0 ? Math.min(1, p.rest / 1.2) : Math.min(1, p.t * 3)) * on;
        _m.compose(_v.set(p.x, p.y, p.z), _q, _s.setScalar(p.sc * fade));
        mesh.setMatrixAt(i, _m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    /** 0..1 how far into the hills you are (main.js: the map, the tests) */
    get here() { return on; },
    /** 0..1 the hills' pastel grade (post.js) */
    get pastel() { return pastel; },
  };
}
