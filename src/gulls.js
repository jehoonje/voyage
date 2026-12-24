// The gulls over the shore: herring gulls, 1.4 m across the wings, white with a grey back and black wingtips. All of
// them are one draw. The wings are bent in the shader — down at the shoulder, the hand following a moment later, as a
// wing beats — and each bird flies by itself: it leans into its circle, beats its wings to climb, and glides down.
import * as THREE from 'three';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** the bird, wings out flat, facing +z: { geometry }, colours at the corners */
export function gullGeometry() {
  const P = [], C = [], I = [], W = [0.96, 0.96, 0.94], G = [0.62, 0.66, 0.7], K = [0.1, 0.1, 0.12], Y = [0.95, 0.72, 0.18];
  // the body: rings from the tail to the head, grey over the back
  const rings = [[-0.3, 0.004, 0.075, 0.012], [-0.2, 0.004, 0.045, 0.028], [-0.1, 0, 0.062, 0.056], [0.02, -0.004, 0.076, 0.072], [0.12, 0, 0.066, 0.064], [0.19, 0.012, 0.044, 0.046], [0.24, 0.022, 0.044, 0.044], [0.285, 0.022, 0.03, 0.03], [0.3, 0.018, 0.013, 0.014], [0.345, 0.008, 0.005, 0.006]], N = 8;
  rings.forEach(([z, y, rx, ry], r) => { for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2; P.push(Math.sin(a) * rx, y + Math.cos(a) * ry, z); C.push(...(r >= 8 ? Y : Math.cos(a) > 0.3 && r > 0 && r < 5 ? G : W)); } });
  for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < N; k++) { const a = r * N + k, b = r * N + (k + 1) % N; I.push(a, a + N, b, b, a + N, b + N); }
  // the wings: strips from the shoulder to the tip, a little curved from front to back; [out, leading edge z, trailing edge z]
  const ribs = [[0.045, 0.11, -0.085], [0.16, 0.135, -0.075], [0.27, 0.165, -0.05], [0.33, 0.17, -0.035], [0.44, 0.135, -0.035], [0.55, 0.075, -0.05], [0.64, 0.01, -0.075], [0.71, -0.075, -0.1]];
  for (const s of [1, -1]) {
    const o = P.length / 3;
    ribs.forEach(([x, a, b], i) => { for (let j = 0; j < 4; j++) { const t = j / 3; P.push(x * s, 0.035 + Math.sin(Math.PI * Math.min(1, t * 1.35)) * 0.012 * (1 - i * 0.08), a + (b - a) * t); C.push(...(i > 5 || (i === 5 && t < 0.5) ? K : t > 0.9 ? W : G)); } });
    for (let i = 0; i < ribs.length - 1; i++) for (let j = 0; j < 3; j++) { const a = o + i * 4 + j, b = a + 1, c = a + 4, d = c + 1; if (s < 0) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  return g;
}

/** ground(x, z): the height there. update(dt, t, px, pz, show 0..1) */
export function createGulls(scene, ground, count = 6) {
  const geo = gullGeometry(), fly = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2); fly.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aFly', fly); // x: where in the beat; y: how strong (0: gliding)
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 aFly;
// the wing past the shoulder, turned up by a1, and past the wrist by a2 more
vec3 wingBend(vec3 p, out float ang){ float s = abs(p.x), i = clamp(s - .045, 0., .285), o = max(s - .33, 0.);
  float a1 = .16 + aFly.y * .62 * sin(aFly.x), a2 = -.2 + aFly.y * .55 * sin(aFly.x - 1.1) - .1 * aFly.y, w = step(.0451, s); ang = (a1 + (o > 0. ? a2 : 0.)) * w * sign(p.x);
  p.y += w * (i * sin(a1) + o * sin(a1 + a2)); p.x = sign(p.x) * mix(s, .045 + i * cos(a1) + o * cos(a1 + a2), w); return p; }`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat wAng; vec3 bent = wingBend(position, wAng); { float c = cos(wAng), s = sin(wAng); objectNormal.xy = mat2(c, s, -s, c) * objectNormal.xy; }')
      .replace('#include <begin_vertex>', 'vec3 transformed = bent;');
    // from below the wings are white, but for their tips
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .93, .9), smoothstep(.3, .5, diffuseColor.g));');
  };
  mat.customProgramCacheKey = () => 'gulls';
  const mesh = new THREE.InstancedMesh(geo, mat, count); mesh.name = 'gulls'; mesh.frustumCulled = false; mesh.visible = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);
  const birds = Array.from({ length: count }, (_, i) => ({ a: i * 2.4, r: 15 + Math.random() * 17, h: 9 + Math.random() * 9, dir: Math.random() < 0.7 ? 1 : -1, x: 0, z: 0, y: 0, vy: 0, cx: 0, cz: 0, beat: Math.random() * 6, amp: 0, roll: 0, seed: Math.random() * 100, size: 0.95 + Math.random() * 0.2, floor: 0, look: 0 }));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), s = new THREE.Vector3();
  let was = 0;
  return {
    mesh, birds,
    update(dt, t, px, pz, show) {
      mesh.visible = show > 0.05;
      if (!mesh.visible) { was = 0; return; }
      dt = Math.min(dt, 0.1);
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        if (!was) { b.cx = px; b.cz = pz; b.floor = Math.max(ground(px, pz), 0); b.y = b.floor + b.h; }
        // round a circle that breathes and drifts after you; the wind behind it, then against
        b.cx += (px - b.cx) * dt * 0.05; b.cz += (pz - b.cz) * dt * 0.05;
        const r = b.r * (1 + 0.25 * Math.sin(t * 0.11 + b.seed)), v = 7.5 + 1.8 * Math.sin(b.a + b.seed); b.a += b.dir * v / r * dt;
        const x = b.cx + Math.cos(b.a) * r, z = b.cz + Math.sin(b.a) * r;
        if ((b.look -= dt) < 0) { b.look = 0.5; b.next = Math.max(ground(x, z), 0); } b.floor += ((b.next ?? b.floor) - b.floor) * Math.min(1, dt * 1.2);
        // up in bursts of wingbeats, down in long glides
        const want = b.floor + b.h + Math.sin(t * 0.37 + b.seed) * 3.2, climb = clamp((want - b.y) * 0.6, -1.1, 1.6); b.vy += (climb - b.vy) * Math.min(1, dt * 1.6); b.y += b.vy * dt;
        const beat = b.vy > 0.25 || ((t * 0.21 + b.seed) % 1) < 0.16 ? 1 : 0.05; b.amp += (beat - b.amp) * Math.min(1, dt * 3.5); b.beat += dt * (13 + 5 * b.amp);
        const bank = -b.dir * Math.atan(v * v / (r * 9.8)) * 0.9; b.roll += (bank - b.roll) * Math.min(1, dt * 2);
        const hdg = Math.atan2(-Math.sin(b.a) * b.dir, Math.cos(b.a) * b.dir);
        p.set(x, b.y + Math.sin(b.beat) * -0.035 * b.amp, z); q.setFromEuler(e.set(-Math.atan2(b.vy, v) * 0.9 + 0.03, hdg, b.roll)); m.compose(p, q, s.setScalar(b.size * show)); mesh.setMatrixAt(i, m);
        fly.setXY(i, b.beat, b.amp); b.x = x; b.z = z;
      }
      was = 1; mesh.instanceMatrix.needsUpdate = true; fly.needsUpdate = true;
    },
  };
}
