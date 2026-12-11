// A boat's water under way, as light particles (two instanced draws in all):
//   - spray: streaks thrown off the bow's shoulders and the stern, each a soft stretched dash lying along its own
//     flight and turned to the eye (so it reads as a flung jet of water, not a bead)
//   - foam: ragged patches of froth laid flat on the water — a lane behind and the two arms of the V spreading
//     from the bow — that widen and thin away
// Boats (raft.js) call emit() every frame they move; update() runs every frame.
import * as THREE from 'three';
import { WATER_LEVEL } from './world.js';

const SPRAY = 160, FOAM = 320;
const rnd = (a, b) => a + Math.random() * (b - a);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function canvasTex(w, h, draw) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null; // (headless tests)
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** a dash of flung water: bright core, soft sides, a tapering tail (along x) */
const streakTex = () => canvasTex(128, 32, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.55)'); g.addColorStop(0.85, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.beginPath(); x.ellipse(w / 2, h / 2, w / 2, h * 0.32, 0, 0, Math.PI * 2); x.fill();
  // a few drops breaking off its head
  for (let i = 0; i < 5; i++) { x.fillStyle = `rgba(255,255,255,${0.4 + Math.random() * 0.4})`; x.beginPath(); x.arc(w * (0.75 + Math.random() * 0.22), h / 2 + (Math.random() - 0.5) * h * 0.6, 1.5 + Math.random() * 2, 0, 7); x.fill(); }
});
/** froth: a ragged lace of bubbles, thick in the middle, broken at the edges */
const foamTex = () => canvasTex(128, 128, (x, w) => {
  for (let i = 0; i < 420; i++) {
    const a = Math.random() * 6.283, r = Math.pow(Math.random(), 0.7) * w * 0.46;
    const s = 1 + Math.random() * 4.5 * (1 - r / (w * 0.5));
    x.fillStyle = `rgba(255,255,255,${0.35 + Math.random() * 0.5})`;
    x.beginPath(); x.arc(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r, s, 0, 7); x.fill();
  }
});

/** Lambert (the day's light and the fog) with a per-instance alpha */
function instancedAlpha(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aAlpha;\nvarying float vIA;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvIA = aAlpha;');
    sh.fragmentShader = 'varying float vIA;\n' + sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= vIA;');
  };
  return mat;
}
function pool(scene, n, geo, map, order, lit = true) {
  const alpha = new Float32Array(n);
  geo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  const opts = { map, transparent: true, depthWrite: false, side: THREE.DoubleSide };
  // (the streaks turn to the eye, so the sun would light their backs: they glow a little instead, like lit spray)
  const mat = instancedAlpha(lit ? new THREE.MeshLambertMaterial({ color: 0xf4faff, emissive: 0xffffff, emissiveIntensity: 0.25, ...opts })
    : new THREE.MeshBasicMaterial({ color: 0xe6f0f6, fog: true, ...opts }));
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.renderOrder = order;
  const Z = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < n; i++) mesh.setMatrixAt(i, Z);
  return { mesh, alpha, added: false, add() { if (!this.added) { this.added = true; scene.add(mesh); } } };
}

export function createWake(scene) {
  /* ---------- spray streaks ---------- */
  const sp = pool(scene, SPRAY, new THREE.PlaneGeometry(1, 1), streakTex(), 4, false);
  const sd = Array.from({ length: SPRAY }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, len: 0.4, w: 0.08, a: 1 }));
  let sNext = 0;
  function streak(x, y, z, vx, vy, vz, len, w, life, a) {
    const d = sd[sNext]; sNext = (sNext + 1) % SPRAY;
    d.p.set(x, y, z); d.v.set(vx, vy, vz); d.life = d.max = life; d.len = len; d.w = w; d.a = a;
  }
  const f = new THREE.Vector3(), dv = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), m4 = new THREE.Matrix4(), Z0 = new THREE.Matrix4().makeScale(0, 0, 0);
  // each streak faces the eye and lies along its flight (worked out where the camera is known)
  sp.mesh.onBeforeRender = (r, s, cam) => {
    for (let i = 0; i < SPRAY; i++) {
      const d = sd[i];
      if (d.life <= 0) { sp.alpha[i] = 0; sp.mesh.setMatrixAt(i, Z0); continue; }
      f.subVectors(d.p, cam.position).normalize();
      dv.copy(d.v); if (dv.lengthSq() < 1e-6) dv.set(0, -1, 0); dv.normalize();
      X.copy(dv).addScaledVector(f, -dv.dot(f)); if (X.lengthSq() < 1e-6) X.set(0, 1, 0); X.normalize();
      Y.crossVectors(f, X).normalize();
      const age = 1 - d.life / d.max, stretch = 0.6 + Math.min(1.4, d.v.length() * 0.25);
      m4.makeBasis(X.multiplyScalar(d.len * stretch), Y.multiplyScalar(d.w * (1 + age)), f); m4.setPosition(d.p);
      sp.mesh.setMatrixAt(i, m4);
      sp.alpha[i] = d.a * Math.min(1, age * 8) * (1 - age);
    }
    sp.mesh.instanceMatrix.needsUpdate = true; sp.mesh.geometry.attributes.aAlpha.needsUpdate = true;
  };

  /* ---------- foam on the water ---------- */
  const fo = pool(scene, FOAM, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), foamTex(), 2);
  const fd = Array.from({ length: FOAM }, () => ({ x: 0, z: 0, vx: 0, vz: 0, life: 0, max: 1, s0: 1, s1: 2, a: 1, rot: 0, dec: 1 }));
  let fNext = 0;
  function froth(x, z, vx, vz, s0, s1, life, a, dec) {
    const d = fd[fNext]; fNext = (fNext + 1) % FOAM;
    Object.assign(d, { x, z, vx, vz, s0, s1, life, max: life, a, rot: Math.random() * 6.283, dec });
  }
  const q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), scl = new THREE.Vector3();

  const acc = new WeakMap();
  return {
    /** b: { x, z, hdg, speed, halfL, halfW, top (its full speed), turn, motor } */
    emit(b, dt, key = b) {
      const v = Math.max(0, b.speed);
      let a = acc.get(key); if (!a) { a = { sp: 0, st: 0, fd: 0 }; acc.set(key, a); }
      if (v < 0.8 || dt <= 0) { a.fd = 0; return; }
      sp.add(); fo.add();
      const k = ss(0.8, b.top * 0.85, v), hm = b.motor ? 1 : 0.45;
      const s = Math.sin(b.hdg), c = Math.cos(b.hdg), rx = c, rz = -s, W = WATER_LEVEL;
      // bow: streaks peeled off each shoulder, out and up and back along the hull; more on the outside of a turn
      a.sp += dt * (8 + 70 * k) * hm;
      while (a.sp >= 1) {
        a.sp -= 1;
        const side = Math.random() < 0.5 ? -1 : 1, outer = 1 + Math.max(0, -side * (b.turn || 0)) * 0.7;
        const along = b.halfL * rnd(0.3, 0.75), across = side * b.halfW * rnd(0.9, 1.05);
        const out = rnd(1.0, 2.6) * (0.4 + k) * outer, up = rnd(0.9, 2.4) * (0.35 + k) * hm, back = -v * rnd(0.05, 0.25);
        streak(b.x + s * along + rx * across, W + 0.08, b.z + c * along + rz * across,
          rx * side * out + s * back, up, rz * side * out + c * back, rnd(0.5, 0.95) * (0.6 + 0.6 * k), rnd(0.1, 0.18), rnd(0.35, 0.65), rnd(0.7, 0.95));
      }
      // stern: water kicked up off the prop (a motor), or curling off the transom
      a.st += dt * (b.motor ? 10 + 50 * k : 3 + 10 * k);
      while (a.st >= 1) {
        a.st -= 1;
        const across = b.halfW * rnd(-0.4, 0.4), back = -b.halfL * rnd(0.95, 1.1);
        const keep = v * rnd(0.15, 0.4), spread = rnd(-0.8, 0.8) * (0.3 + k);
        streak(b.x + s * back + rx * across, W + 0.06, b.z + c * back + rz * across,
          s * keep + rx * spread, rnd(0.5, 1.8) * (0.3 + k) * hm, c * keep + rz * spread, rnd(0.4, 0.8), rnd(0.1, 0.18), rnd(0.3, 0.55), rnd(0.65, 0.9));
      }
      // foam laid by distance run: the lane behind, and the V's arms leaving the shoulders at a steady sideways pace
      // (0.354 × the speed: the Kelvin angle, ~19.5° to the track)
      a.fd += v * dt;
      const step = Math.max(0.45, v * 0.07);
      while (a.fd >= step) {
        a.fd -= step;
        const life = rnd(2.2, 3.6) * (0.7 + 0.5 * k);
        const back = -b.halfL * rnd(0.95, 1.2);
        for (let n = 0; n < (b.motor ? 2 : 1); n++) {
          const across = b.halfW * rnd(-0.5, 0.5);
          froth(b.x + s * back + rx * across, b.z + c * back + rz * across, rx * rnd(-0.3, 0.3), rz * rnd(-0.3, 0.3),
            b.halfW * rnd(1.0, 1.5), b.halfW * rnd(2.2, 3.2) * (0.6 + 0.5 * k), life, rnd(0.75, 1) * (0.5 + 0.5 * k) * (b.motor ? 1 : 0.7), 0.6);
        }
        if (k > 0.15) for (const side of [-1, 1, -1, 1]) {
          const along = b.halfL * rnd(-0.1, 0.5), across = side * b.halfW * rnd(1.0, 1.2), out = v * 0.354 * rnd(0.9, 1.05);
          froth(b.x + s * along + rx * across, b.z + c * along + rz * across, rx * side * out, rz * side * out,
            rnd(0.6, 0.9), rnd(1.2, 1.9), life * 0.85, rnd(0.6, 0.85) * k * hm, 0.05);
        }
      }
    },

    update(dt) {
      for (const d of sd) {
        if (d.life <= 0) continue;
        d.life -= dt;
        d.v.multiplyScalar(Math.exp(-0.8 * dt)); d.v.y -= 9.8 * dt;
        d.p.addScaledVector(d.v, dt);
        if (d.p.y < WATER_LEVEL && d.v.y < 0) d.life = 0;
      }
      if (!fo.added) return;
      for (let i = 0; i < FOAM; i++) {
        const d = fd[i];
        if (d.life <= 0) { if (fo.alpha[i] !== 0) { fo.alpha[i] = 0; fo.mesh.setMatrixAt(i, Z0); } continue; }
        d.life -= dt;
        const age = 1 - Math.max(0, d.life) / d.max, kk = Math.exp(-d.dec * dt);
        d.vx *= kk; d.vz *= kk; d.x += d.vx * dt; d.z += d.vz * dt;
        const size = d.s0 + (d.s1 - d.s0) * (1 - (1 - age) * (1 - age));
        q.setFromAxisAngle(UP, d.rot + age * 0.3);
        fo.mesh.setMatrixAt(i, m4.compose(pos.set(d.x, WATER_LEVEL + 0.03, d.z), q, scl.set(size, 1, size)));
        fo.alpha[i] = d.a * Math.min(1, age * 6) * (1 - age) ** 1.5;
      }
      fo.mesh.instanceMatrix.needsUpdate = true; fo.mesh.geometry.attributes.aAlpha.needsUpdate = true;
    },
  };
}
