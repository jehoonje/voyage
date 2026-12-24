// Calling out (메아리 부르기), and what comes back.
//
// You cup your hands and call. The sound goes out over the land at the speed sound has, 343 metres a second, and you
// can see it go: a shell of light passing over the grass, the trees and on up the far ridges (airlight.js draws it on
// everything there is). Where it meets a hillside or a cliff that faces you it comes back, as late as that place is
// far, as dull as the air has made it, from the side it stands on: call in a valley and you hear the valley. Out on
// the plain nothing answers.
//
// Old ruins answer in a voice of their own: a stone bell, one to three of them, each with a thin light standing over it
// a while: that way. (The people who built them built them to answer: saga.js.)
//
// echoesAround is plain geometry on the land's own heights, so the tests can call in a valley too.
import * as THREE from 'three';
import { sample } from './world.js';
import { sitesWithin } from './landmarks.js';
import { AIR } from './airlight.js';
import { SOUND_SPEED, carried, call, bell } from './echoVoice.js';

const REACH = 1100, RAYS = 40, COOL = 5.5; // m; how many ways it listens; s between calls
const RUIN_REACH = 650, LIGHT_SECS = 9;

/** the echoes of a call at (x, y, z), y the mouth's height: [{ d, a, k }], nearest first — d metres to what sent it
 *  back, a the way it lies (radians, atan2(dx, dz)), k how much of it comes back (0..1) */
export function echoesAround(x, y, z, land = (px, pz) => sample(px, pz).h) {
  const hits = new Array(RAYS).fill(null);
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
    let prev = land(x, z), step = 9;
    for (let d = 14; d < REACH; d += step) {
      step = 9 + d * 0.035;
      const h = Math.max(0, land(x + dx * d, z + dz * d)), rise = (h - prev) / step;
      // a face standing up into the sound's way: higher than the mouth and steep toward you
      if (h > y + 5 + d * 0.02 && rise > 0.32) {
        // it answers as far as it is square to you: a slope that slants away sends the sound off elsewhere
        const e = step, gx = land(x + dx * d + e, z + dz * d) - land(x + dx * d - e, z + dz * d), gz = land(x + dx * d, z + dz * d + e) - land(x + dx * d, z + dz * d - e), g = Math.hypot(gx, gz) || 1;
        const facing = Math.min(1, Math.max(0, ((gx * dx + gz * dz) / g - 0.35) / 0.5));
        hits[i] = { d, a, k: Math.min(1, (rise - 0.15) * 1.3) * Math.min(1, (h - y) / 22) * facing }; break;
      }
      prev = h;
    }
  }
  // one hillside is one echo: from where it comes nearest to you, as the rest of it goes on round
  const same = (p, q) => p && q && Math.abs(p.d - q.d) < 24 + Math.min(p.d, q.d) * 0.34;
  const tops = hits.filter((h, i) => { if (!h || h.k < 0.2) return false; const l = hits[(i + RAYS - 1) % RAYS], r = hits[(i + 1) % RAYS]; return !(same(h, l) && l.d < h.d) && !(same(h, r) && r.d <= h.d); });
  // and the ear can't part sounds under about a tenth of a second (35 m there and back)
  tops.sort((p, q) => p.d - q.d);
  const out = [];
  for (const h of tops) {
    const o = out.find((e) => h.d - e.d < 32 && Math.cos(h.a - e.a) > 0.5) || out.find((e) => h.d - e.d < 14);
    if (o) { o.k = Math.min(1, o.k + h.k * 0.35); continue; }
    out.push({ ...h });
  }
  const loud = (e) => e.k / (1 + e.d / 200), top = Math.max(0, ...out.map(loud)); // (the faint ones are lost under the loud)
  return out.filter((e) => loud(e) > top * 0.34).sort((p, q) => loud(q) - loud(p)).slice(0, 4).sort((p, q) => p.d - q.d);
}

const LIGHT_VS = `varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0., position.y, 0., 1.); mv.x += position.x * length(modelMatrix[0].xyz) * (1. + -mv.z * .012); vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
const LIGHT_FS = `uniform float uA, uT; varying vec2 vUv; varying float vD;
void main(){ float x = abs(vUv.x - .5) * 2.; float a = (exp(-x * x * 14.) + .4 * exp(-x * x * 90.)) * smoothstep(1., .15, vUv.y) * smoothstep(0., .04, vUv.y);
  a *= .8 + .2 * sin(vUv.y * 60. - uT * 5.); gl_FragColor = vec4(vec3(1., .84, .58) * a * uA * exp(-vD / 900.), 1.); }`;

/** land: the ground it goes out over (home's, unless told otherwise); ruins: whether old stones answer it there */
export function createEchoCall({ scene, camera, P, others = () => [], land = (x, z) => sample(x, z).h, ruins = true }) {
  let last = -1e9;
  const waves = [null, null]; // the call, and the strongest echo of it: { x, y, z, t0, power, reach }
  const col = [new THREE.Color(1, 0.8, 0.54), new THREE.Color(0.66, 0.86, 1)], v = new THREE.Vector3();
  const lights = [], geo = new THREE.PlaneGeometry(2.6, 90); geo.translate(0, 45, 0);

  function light(x, z, at, thin = 1) {
    const mat = new THREE.ShaderMaterial({ uniforms: { uA: { value: 0 }, uT: { value: 0 } }, vertexShader: LIGHT_VS, fragmentShader: LIGHT_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat); m.position.set(x, sample(x, z).h - 1, z); m.scale.set(thin, thin, 1); m.frustumCulled = false; m.renderOrder = 903; scene.add(m);
    lights.push({ m, at });
  }
  /** the way (−1 left … 1 right) of a direction in the world, as the camera looks now */
  function side(a) { camera.getWorldDirection(v); return Math.sin(Math.atan2(v.x, v.z) - a); }

  return {
    get ready() { return performance.now() - last > COOL * 1000; },
    /** call out from (x, y, z). mine: yours (the ruins answer you); another's: only the sound of it, and its light */
    fire(x = P.x, y = P.y + 1.5, z = P.z, { mine = true, pitch = 1 } = {}) {
      const now = performance.now();
      if (mine) { if (now - last < COOL * 1000) return false; last = now; }
      const off = Math.hypot(x - P.x, z - P.z), lead = mine ? 0.42 : off / SOUND_SPEED; // (the hands go up first)
      const c = carried(off), pan = off > 2 ? side(Math.atan2(x - P.x, z - P.z)) : 0;
      call({ delay: lead, gain: 1.5 * c.gain, cut: c.cut + 3000, pan, pitch });
      waves[0] = { x, y, z, t0: now + (mine ? lead * 1000 : 0), power: mine ? 1 : 0.7, reach: REACH, c: col[0] };
      if (!mine) return true;
      const es = echoesAround(x, y, z, land);
      let best = null;
      for (const e of es) {
        const w = carried(e.d * 2);
        call({ delay: lead + (2 * e.d) / SOUND_SPEED, gain: 1.7 * e.k * w.gain, cut: w.cut, pan: side(e.a), wet: 0.5 + Math.min(0.5, e.d / 500), pitch });
        if (!best || e.k / (1 + e.d / 200) > best.k / (1 + best.d / 200)) best = e;
      }
      if (best) {
        const bx = x + Math.sin(best.a) * best.d, bz = z + Math.cos(best.a) * best.d;
        waves[1] = { x: bx, y: land(bx, bz), z: bz, t0: waves[0].t0 + (best.d / SOUND_SPEED) * 1000, power: 0.42 * best.k, reach: best.d * 1.25, c: col[1] };
      } else waves[1] = null;
      if (!ruins) return true;
      // the ruins
      const rs = sitesWithin('ruin', x, z, RUIN_REACH).map((r) => ({ r, d: Math.hypot(r.x - x, r.z - z) })).filter((q) => q.d > 30).sort((p, q) => p.d - q.d).slice(0, 3);
      rs.forEach(({ r, d }, i) => {
        const t = lead + (2 * d) / SOUND_SPEED + 0.5 + i * 0.35, a = Math.atan2(r.x - x, r.z - z), w = carried(d * 1.2);
        bell({ delay: t, gain: 1.1 * w.gain + 0.12, cut: w.cut, pan: side(a), step: i });
        light(r.x, r.z, now + t * 1000);
      });
      // and a treasure still hidden hereabouts: a small high bell, after all the rest (treasures.js)
      others(x, z).slice(0, 2).forEach((q, i) => {
        const t = lead + (2 * q.d) / SOUND_SPEED + 1.5 + i * 0.5, w = carried(q.d), pan = side(Math.atan2(q.x - x, q.z - z));
        bell({ delay: t, gain: 0.7 * w.gain + 0.12, pan, step: 3 }); bell({ delay: t + 0.22, gain: 0.5 * w.gain + 0.08, pan, step: 4 });
        light(q.x, q.z, now + t * 1000, 0.34);
      });
      return true;
    },
    /** call every frame, after the camera is set */
    update() {
      const now = performance.now();
      waves.forEach((w, i) => {
        const V = AIR[i ? 'uPulseV2' : 'uPulseV'].value, C = AIR[i ? 'uPulseC2' : 'uPulseC'].value;
        const r = w ? ((now - w.t0) / 1000) * SOUND_SPEED : -1;
        if (!w || r > w.reach) { if (w) waves[i] = null; C.w = 0; return; }
        if (r < 0) { C.w = 0; return; }
        v.set(w.x, w.y, w.z).applyMatrix4(camera.matrixWorldInverse);
        V.x = v.x; V.y = v.y; V.z = v.z; V.w = r;
        const k = w.power * 1.05 * Math.exp(-r / 520) * (1 - Math.max(0, r / w.reach - 0.8) * 5);
        C.x = w.c.r * k; C.y = w.c.g * k; C.z = w.c.b * k; C.w = 1;
      });
      for (let i = lights.length - 1; i >= 0; i--) {
        const l = lights[i], t = (now - l.at) / 1000;
        if (t > LIGHT_SECS) { scene.remove(l.m); l.m.material.dispose(); lights.splice(i, 1); continue; }
        l.m.visible = t > 0; l.m.material.uniforms.uT.value = t;
        l.m.material.uniforms.uA.value = t > 0 ? Math.min(1, t / 0.5) * Math.min(1, (LIGHT_SECS - t) / 3) * 0.9 : 0;
      }
    },
    /** testing aid */
    get state() { return { waves: waves.map((w) => w && +(((performance.now() - w.t0) / 1000) * SOUND_SPEED).toFixed(0)), lights: lights.length }; },
  };
}
