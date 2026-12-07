// The far land, for paragliding: up in the air you can see a long way, further than the streamed chunks reach
// (chunks.js, ~150 m). While you fly, a coarse sheet of the land — the same heights and ground colours, forests a
// shade darker for their canopy — is laid out to ~750 m round you, with a hole where the real chunks are. The sky
// pulls its fog back to match (sky.js setReach), so the horizon opens up and the hills stand out sharp and far.
//
// Heights are cached per grid point, so moving on only samples the new edge; the sampling is spread over frames.
import * as THREE from 'three';
import { sample, groundColor, weights } from './world.js';
import { CHUNK, CHUNK_RADIUS, FAR_STEP as S, FAR_HALF as H, FAR_REACH } from './reach.js';
export { FAR_REACH };

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const N = H * 2 + 1;
const PER_FRAME = touch ? 500 : 900;       // new samples per frame
const DROP = 1.6;                          // m the sheet sits below the land, so the real chunks always win

export function createFarLand(scene) {
  const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = -1;
  scene.add(mesh);

  const cache = new Map(); // "gx,gz" → [h, r, g, b]
  const rgb = [0, 0, 0];
  function at(gx, gz) {
    const key = gx + ',' + gz;
    let v = cache.get(key);
    if (v) return v;
    const x = gx * S, z = gz * S, s = sample(x, z);
    groundColor(s, x, z, rgb);
    const [, w, f] = weights(s);
    const canopy = s.h > 2.2 && s.h < 36 ? Math.max(f, w) * 0.3 : 0; // trees seen from above: darker, greener
    v = [Math.max(s.h, -3), rgb[0] * (1 - canopy), rgb[1] * (1 - canopy * 0.6), rgb[2] * (1 - canopy)];
    cache.set(key, v);
    return v;
  }

  let want = null, job = null, shown = null;
  function start(ccx, ccz) {
    job = { ccx, ccz, gx0: ccx * 3 - H, gz0: ccz * 3 - H, i: 0 };
  }
  function work() {
    let n = 0;
    while (job.i < N * N) {
      const ix = job.i % N, iz = (job.i / N) | 0;
      const gx = job.gx0 + ix, gz = job.gz0 + iz;
      if (!cache.has(gx + ',' + gz)) { if (n >= PER_FRAME) return false; n++; }
      job.i++;
    }
    // every point is ready: write the sheet in one go
    for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
      const v = at(job.gx0 + ix, job.gz0 + iz), k = (iz * N + ix) * 3;
      pos[k] = (job.gx0 + ix) * S; pos[k + 1] = v[0] - DROP; pos[k + 2] = (job.gz0 + iz) * S;
      col[k] = v[1]; col[k + 1] = v[2]; col[k + 2] = v[3];
    }
    // cells, leaving a hole one cell inside the square of real chunks
    const R = CHUNK_RADIUS, lo = (job.ccx - R) * 3 + 1, hi = (job.ccx + R + 1) * 3 - 1, loz = (job.ccz - R) * 3 + 1, hiz = (job.ccz + R + 1) * 3 - 1;
    const idx = [];
    for (let iz = 0; iz < N - 1; iz++) for (let ix = 0; ix < N - 1; ix++) {
      const gx = job.gx0 + ix, gz = job.gz0 + iz;
      if (gx >= lo && gx + 1 <= hi && gz >= loz && gz + 1 <= hiz) continue;
      const a = iz * N + ix, b = a + 1, c = a + N, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    geo.setIndex(idx);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    geo.computeVertexNormals();
    shown = job.ccx + ',' + job.ccz;
    // forget points well out of reach
    if (cache.size > N * N * 2.5) {
      for (const key of cache.keys()) {
        const [gx, gz] = key.split(',').map(Number);
        if (Math.abs(gx - job.ccx * 3) > H + 12 || Math.abs(gz - job.ccz * 3) > H + 12) cache.delete(key);
      }
    }
    job = null;
    return true;
  }

  return {
    /** k: 0..1 how much of the far view is wanted (0 on the ground) */
    update(px, pz, k) {
      if (k < 0.01) { mesh.visible = false; return; }
      const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
      want = ccx + ',' + ccz;
      if (want !== shown && (!job || job.ccx + ',' + job.ccz !== want)) start(ccx, ccz);
      if (job) work();
      mesh.visible = shown !== null;
    },
  };
}
