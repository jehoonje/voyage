// A boat's water under way: spray thrown off the bow's shoulders, the wash boiling up behind the stern, and foam
// left lying on the water in a spreading V (the Kelvin wake) that widens and thins away behind the boat.
// Two pools, one draw each: spray as soft round points, foam as flat discs on the water.
import * as THREE from 'three';
import { WATER_LEVEL } from './world.js';

const SPRAY = 700, FOAM = 520, G = 9.8;

function softDisc(n = 64) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null; // (headless tests)
  const c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** foam: a lacy patch (bubbles clumped and broken), not a clean disc */
function foamTex(n = 128) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d');
  for (let i = 0; i < 260; i++) {
    const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * n * 0.44;
    const px = n / 2 + Math.cos(a) * r, py = n / 2 + Math.sin(a) * r, s = 1.5 + Math.random() * 5 * (1 - r / (n * 0.5));
    x.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.5})`;
    x.beginPath(); x.arc(px, py, s, 0, 6.283); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createWake(scene) {
  /* ---------- spray: points with their own size and alpha ---------- */
  const sp = { pos: new Float32Array(SPRAY * 3), vel: new Float32Array(SPRAY * 3), life: new Float32Array(SPRAY), max: new Float32Array(SPRAY),
    size: new Float32Array(SPRAY), alpha: new Float32Array(SPRAY), drag: new Float32Array(SPRAY), next: 0 };
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sp.pos, 3).setUsage(THREE.DynamicDrawUsage));
  sGeo.setAttribute('aSize', new THREE.BufferAttribute(sp.size, 1).setUsage(THREE.DynamicDrawUsage));
  sGeo.setAttribute('aAlpha', new THREE.BufferAttribute(sp.alpha, 1).setUsage(THREE.DynamicDrawUsage));
  const sMat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: softDisc() }, uScale: { value: 600 } },
    vertexShader: `attribute float aSize; attribute float aAlpha; varying float vA; uniform float uScale;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vA = aAlpha; gl_PointSize = aSize * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uMap; varying float vA;
      void main(){ vec4 t = texture2D(uMap, gl_PointCoord); if (t.a * vA < 0.01) discard; gl_FragColor = vec4(vec3(0.93,0.97,1.0), t.a * vA); }`,
    transparent: true, depthWrite: false,
  });
  const sPts = new THREE.Points(sGeo, sMat);
  sPts.frustumCulled = false; sPts.renderOrder = 3;
  sPts.onBeforeRender = (r, s, cam) => { const h = r.getDrawingBufferSize(tmp2).y; sMat.uniforms.uScale.value = h / (2 * Math.tan((cam.fov || 50) * Math.PI / 360)); };
  const tmp2 = new THREE.Vector2();

  /* ---------- foam: flat discs lying on the water, growing and thinning ---------- */
  const fo = { x: new Float32Array(FOAM), z: new Float32Array(FOAM), vx: new Float32Array(FOAM), vz: new Float32Array(FOAM), life: new Float32Array(FOAM),
    max: new Float32Array(FOAM), s0: new Float32Array(FOAM), s1: new Float32Array(FOAM), a0: new Float32Array(FOAM), rot: new Float32Array(FOAM), next: 0 };
  const fAlpha = new Float32Array(FOAM);
  const fGeo = new THREE.PlaneGeometry(1, 1); fGeo.rotateX(-Math.PI / 2);
  fGeo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(fAlpha, 1).setUsage(THREE.DynamicDrawUsage));
  const fMat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: foamTex() } },
    vertexShader: `attribute float aAlpha; varying float vA; varying vec2 vUv;
      void main(){ vA = aAlpha; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D uMap; varying float vA; varying vec2 vUv;
      void main(){ vec4 t = texture2D(uMap, vUv); float a = t.a * vA; if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.95,0.98,1.0), a); }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const fMesh = new THREE.InstancedMesh(fGeo, fMat, FOAM);
  fMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); fMesh.frustumCulled = false; fMesh.renderOrder = 2;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), sc = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < FOAM; i++) { m4.makeScale(0, 0, 0); fMesh.setMatrixAt(i, m4); }
  let added = false; // into the scene with the first wake (nothing to draw before a boat moves)

  function drop(x, y, z, vx, vy, vz, size, life, alpha, drag = 0.6) {
    const i = sp.next; sp.next = (i + 1) % SPRAY;
    sp.pos[i * 3] = x; sp.pos[i * 3 + 1] = y; sp.pos[i * 3 + 2] = z;
    sp.vel[i * 3] = vx; sp.vel[i * 3 + 1] = vy; sp.vel[i * 3 + 2] = vz;
    sp.life[i] = sp.max[i] = life; sp.size[i] = size; sp.alpha[i] = alpha; sp.drag[i] = drag;
  }
  function foam(x, z, vx, vz, s0, s1, life, a0) {
    const i = fo.next; fo.next = (i + 1) % FOAM;
    fo.x[i] = x; fo.z[i] = z; fo.vx[i] = vx; fo.vz[i] = vz; fo.s0[i] = s0; fo.s1[i] = s1;
    fo.life[i] = fo.max[i] = life; fo.a0[i] = a0; fo.rot[i] = Math.random() * 6.283;
  }
  const rnd = (a, b) => a + Math.random() * (b - a);

  /** per boat (keyed by its record): what was carried over between frames */
  const acc = new WeakMap();

  return {
    /**
     * the water a boat throws up this frame. b: { x, z, hdg, speed, halfL, halfW, top (its full speed), turn, motor }
     */
    emit(b, dt, key = b) {
      if (!added) { added = true; scene.add(sPts, fMesh); }
      const v = Math.abs(b.speed);
      let a = acc.get(key);
      if (!a) { a = { sp: 0, st: 0, fd: 0 }; acc.set(key, a); }
      if (v < 0.8 || dt <= 0) { a.fd = 0; return; }
      const k = Math.min(1, (v - 0.8) / Math.max(1, b.top - 0.8)); // 0 drifting … 1 flat out
      const s = Math.sin(b.hdg), c = Math.cos(b.hdg), dirn = Math.sign(b.speed) || 1;
      const fx = s * dirn, fz = c * dirn;   // the way the boat is going
      const rx = c, rz = -s;                // its starboard
      const W = WATER_LEVEL;
      const mot = b.motor ? 1 : 0.35;

      // bow spray: sheets peeled off each shoulder, thrown out and up; the outside of a turn throws more
      a.sp += dt * (30 + 230 * k * k) * mot;
      while (a.sp >= 1) {
        a.sp -= 1;
        const side = Math.random() < 0.5 ? -1 : 1, turnK = 1 + Math.max(0, -side * (b.turn || 0)) * 0.6;
        const along = b.halfL * rnd(0.35, 0.8) * dirn, across = b.halfW * rnd(0.7, 1.05) * side;
        const px = b.x + s * along + rx * across, pz = b.z + c * along + rz * across;
        const out = rnd(1.2, 3.2) * (0.4 + k) * turnK, up = rnd(0.8, 2.6) * (0.35 + k) * turnK, fwd = v * rnd(0.05, 0.25);
        drop(px, W + 0.05, pz, rx * side * out + fx * fwd, up, rz * side * out + fz * fwd, rnd(0.05, 0.16), rnd(0.5, 1.1), rnd(0.55, 0.9));
        if (Math.random() < 0.25) drop(px, W + 0.1, pz, rx * side * out * 0.5, up * 0.6, rz * side * out * 0.5, rnd(0.3, 0.6), rnd(0.6, 1.0), rnd(0.12, 0.22), 2.2); // a little mist
      }
      // the stern: water boiling up off the prop (a motorboat) or curling off the transom, left behind the boat
      a.st += dt * (b.motor ? 20 + 200 * k : 10 + 40 * k);
      while (a.st >= 1) {
        a.st -= 1;
        const across = b.halfW * rnd(-0.45, 0.45), back = -b.halfL * rnd(0.95, 1.15) * dirn;
        const px = b.x + s * back + rx * across, pz = b.z + c * back + rz * across;
        const up = b.motor ? rnd(0.6, 2.2) * (0.3 + k) : rnd(0.3, 0.9) * k, spread = rnd(-0.9, 0.9) * (0.3 + k);
        const keep = v * rnd(0.1, 0.45); // the wash still carries some of the boat's way
        drop(px, W + 0.04, pz, fx * keep + rx * spread, up, fz * keep + rz * spread, rnd(0.06, 0.2), rnd(0.4, 0.9), rnd(0.5, 0.85));
        if (b.motor && Math.random() < 0.3) drop(px, W + 0.15, pz, fx * keep * 0.6 + rx * spread, up * 0.5 + 0.3, fz * keep * 0.6 + rz * spread, rnd(0.45, 0.9), rnd(0.8, 1.4), rnd(0.1, 0.2), 2.5);
      }
      // foam laid down by distance run: a churned lane behind, and the V's two arms spreading from the bow
      a.fd += v * dt;
      const step = 0.32;
      while (a.fd >= step) {
        a.fd -= step;
        const life = rnd(2.4, 4.2) * (0.6 + 0.6 * k);
        // the lane behind the stern
        for (let n = 0; n < (b.motor ? 2 : 1); n++) {
          const across = b.halfW * rnd(-0.6, 0.6), back = -b.halfL * rnd(0.9, 1.2) * dirn;
          foam(b.x + s * back + rx * across, b.z + c * back + rz * across, rx * rnd(-0.25, 0.25), rz * rnd(-0.25, 0.25),
            b.halfW * rnd(0.8, 1.2), b.halfW * rnd(1.8, 2.8) * (0.6 + 0.6 * k), life, rnd(0.45, 0.75) * (0.5 + 0.5 * k));
        }
        // the arms: born at the shoulders, drifting out sideways (~19.5° to the track as the boat runs on)
        for (const side of [-1, 1]) {
          const along = b.halfL * rnd(0.2, 0.6) * dirn, across = b.halfW * 1.05 * side;
          const outV = v * 0.35 * rnd(0.8, 1.1);
          foam(b.x + s * along + rx * across, b.z + c * along + rz * across, rx * side * outV * 0.5, rz * side * outV * 0.5,
            rnd(0.35, 0.6), rnd(1.0, 1.8) * (0.6 + 0.5 * k), life * 0.8, rnd(0.35, 0.6) * (0.4 + 0.6 * k));
        }
      }
    },

    update(dt) {
      // spray: flies, slows in the air, falls; where it lands it is gone
      let live = false;
      for (let i = 0; i < SPRAY; i++) {
        if (sp.life[i] <= 0) { sp.alpha[i] = 0; continue; }
        live = true;
        sp.life[i] -= dt;
        const d = Math.exp(-sp.drag[i] * dt), j = i * 3;
        sp.vel[j] *= d; sp.vel[j + 2] *= d; sp.vel[j + 1] -= G * dt * (sp.drag[i] > 1 ? 0.25 : 1);
        sp.pos[j] += sp.vel[j] * dt; sp.pos[j + 1] += sp.vel[j + 1] * dt; sp.pos[j + 2] += sp.vel[j + 2] * dt;
        const age = 1 - sp.life[i] / sp.max[i];
        if (sp.pos[j + 1] < WATER_LEVEL && sp.vel[j + 1] < 0) sp.life[i] = 0;
        sp.alpha[i] = sp.life[i] <= 0 ? 0 : (sp.alpha[i] > 0 ? sp.alpha[i] : 0) * (1 - dt * 0.6 * (age > 0.6 ? 2 : 1));
        if (sp.drag[i] > 1) sp.size[i] += dt * 0.6; // mist billows
      }
      if (live || sp.dirty) {
        sGeo.attributes.position.needsUpdate = true; sGeo.attributes.aSize.needsUpdate = true; sGeo.attributes.aAlpha.needsUpdate = true;
        sp.dirty = live;
      }
      // foam: spreads, drifts out, thins
      let any = false;
      for (let i = 0; i < FOAM; i++) {
        if (fo.life[i] <= 0) { if (fAlpha[i] !== 0) { fAlpha[i] = 0; m4.makeScale(0, 0, 0); fMesh.setMatrixAt(i, m4); any = true; } continue; }
        any = true;
        fo.life[i] -= dt;
        const age = 1 - Math.max(0, fo.life[i]) / fo.max[i];
        const k = Math.exp(-0.4 * dt); fo.vx[i] *= k; fo.vz[i] *= k;
        fo.x[i] += fo.vx[i] * dt; fo.z[i] += fo.vz[i] * dt;
        const size = fo.s0[i] + (fo.s1[i] - fo.s0[i]) * (1 - (1 - age) * (1 - age));
        fAlpha[i] = fo.a0[i] * Math.min(1, age * 8) * (1 - age) * (1 - age);
        q.setFromAxisAngle(UP, fo.rot[i] + age * 0.4);
        fMesh.setMatrixAt(i, m4.compose(v3.set(fo.x[i], WATER_LEVEL + 0.03, fo.z[i]), q, sc.set(size, 1, size)));
      }
      if (any) { fMesh.instanceMatrix.needsUpdate = true; fGeo.attributes.aAlpha.needsUpdate = true; }
    },
  };
}
