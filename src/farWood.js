// The far woods (먼 숲): every tall tree past the real ones, out to where the air closes, each where the real one stands.
//
// The real trees (chunks.js) stand only a hundred metres or so round you: past that a wood was a coloured hillside, and its
// trees came up out of nothing as one walked. Here each of them is there from the first, as a picture of itself: the very tree
// (trunk, boughs, leaves), taken from eight sides and three heights with the way its leaves face, laid on a card that turns to
// the eye, and lit there by the same sun, sky and air as the real one. Two triangles a tree.
//
//   · where they stand is worked out by the same rule that plants the real ones (growth.js), in a worker, so nothing waits for it:
//     blocks of 192 m, those in view and near first
//   · a tree and its picture change places slowly, over a stretch of ground (farWoodAt.js OUT0 …), and each is all there before the
//     other begins to go. Where the real ground is not made yet, the picture simply stays
//   · the real trees past that stretch are then not drawn at all (chunks.js cull)
//
// A trial, in one place for now: farWoodAt.js TRY.
import * as THREE from 'three';
import { TYPES, liteParts, LEAF_LIGHT } from './vegetation.js';
import { windTime, rimLight } from './wind.js';
import { compileFor } from './warm.js';
import { CHUNK } from './reach.js';
import { TRY, KINDS, SIZE, REACH, FW, tryK } from './farWoodAt.js';
import { layBlock } from './farWoodLay.js';

const ATLAS = 2048, CELL = 128, SIDES = 8, UPS = [0.1, 0.62, 1.13], EDGE = 0.045, COLS = ATLAS / CELL; // UPS: rad, how steeply down they are taken; EDGE: a cell's empty rim
/** the pictures' colours held against the real trees at the same place in the same light: leaves by kind, and the wood (its furrows and moss are not drawn) */
const TONE = { pine: [1.05, 1.1, 1.15], snowpine: [1.05, 1.1, 1.15], pohutukawa: [1.49, 1.0, 1.08] }, LEAVES = [1.18, 1.22, 1.2], WOOD = [0.62, 0.62, 0.64];
const f3 = (v) => v.toFixed(4);

/** takes the pictures: one sheet of colours (as square roots: the darks keep their steps), one of which way what one sees faces */
function createPictures(renderer) {
  const sheet = () => new THREE.WebGLRenderTarget(ATLAS, ATLAS, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), rts = [sheet(), sheet()];
  const one = new THREE.WebGLRenderTarget(CELL * 2, CELL * 2, { samples: 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const sizes = KINDS.map(() => new THREE.Vector4(4, 4, 4, 0)); // how wide from its middle, half how high, how high its middle; its leaves let light through (1) or are needles
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100), sc = new THREE.Scene(), flat = new THREE.Camera(), quad = new THREE.Scene(), v = new THREE.Vector3();
  const copy = new THREE.ShaderMaterial({ uniforms: { t: { value: one.texture } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, u); }' });
  quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copy)); quad.children[0].frustumCulled = false;
  const paint = (m, leaf, face, look) => new THREE.ShaderMaterial({ uniforms: { map: { value: m.map }, tone: { value: new THREE.Color(m.color.r * look[0], m.color.g * look[1], m.color.b * look[2]) } }, side: leaf ? THREE.DoubleSide : THREE.FrontSide, blending: THREE.NoBlending, defines: { ...(leaf ? { LEAF: 1 } : {}), ...(face ? { FACE: 1 } : {}) },
    vertexShader: 'attribute vec3 color; varying vec2 u; varying vec3 c, n; void main(){ u = uv; c = color; n = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 u; varying vec3 c, n; uniform sampler2D map; uniform vec3 tone; void main(){ vec4 t = texture2D(map, u);
#ifdef LEAF
      t.rgb = min(t.rgb / max(t.a, .08), 1.); if (t.a < .3) discard;
#endif
#ifdef FACE
      vec3 k = normalize(n);
#ifdef LEAF
      if (!gl_FrontFacing) k = -k;
#endif
      
#ifdef LEAF
      gl_FragColor = vec4(k * .5 + .5, 1.); }
#else
      gl_FragColor = vec4(k * .5 + .5, 0.); } // (how much of it is leaf: 1, and 0 on the wood)
#endif
#else
      gl_FragColor = vec4(sqrt(clamp(t.rgb * tone * c, 0., 1.)), 1.); }
#endif` });
  const jobs = []; let next = 0, fresh = false, done = false;
  function begin(k) {
    const name = KINDS[k], lite = liteParts(name), parts = TYPES[name].map(([geo, m], i) => ({ geo: (lite && lite[i]) || geo, m, leaf: m.alphaTest > 0 }));
    let r = 0, y0 = 1e9, y1 = -1e9; const g = [new THREE.Group(), new THREE.Group()];
    for (const p of parts) {
      const P = p.geo.attributes.position; for (let i = 0; i < P.count; i++) { r = Math.max(r, Math.hypot(P.getX(i), P.getZ(i))); y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); }
      for (const face of [0, 1]) { const m = new THREE.Mesh(p.geo, paint(p.m, p.leaf, face, p.leaf ? TONE[name] || LEAVES : WOOD)); m.frustumCulled = false; g[face].add(m); }
    }
    y0 = Math.max(y0, -0.6); sizes[k].set(r, (y1 - y0) / 2, (y0 + y1) / 2, name === 'pine' || name === 'snowpine' ? 0.5 : 1);
    for (let a = 0; a < UPS.length; a++) for (let b = 0; b < SIDES; b++) jobs.push({ k, g, a, b, last: a === UPS.length - 1 && b === SIDES - 1 });
  }
  return {
    colour: rts[0].texture, face: rts[1].texture, sizes, get done() { return done; },
    /** some more of them */
    step(n = 6) {
      if (done) return; if (!jobs.length && next < KINDS.length) begin(next++);
      const was = renderer.getRenderTarget(), auto = renderer.autoClear, shade = renderer.shadowMap.autoUpdate, cc = new THREE.Color(), ca = renderer.getClearAlpha(); renderer.getClearColor(cc); renderer.setClearColor(0, 0); renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
      if (!fresh) { fresh = true; for (const rt of rts) { renderer.setRenderTarget(rt); renderer.clear(); } }
      while (n-- > 0 && jobs.length) {
        const j = jobs.shift(), s = sizes[j.k], e = UPS[j.a], az = (j.b / SIDES) * Math.PI * 2, i = (j.k * UPS.length + j.a) * SIDES + j.b, h = s.y * Math.cos(e) + s.x * Math.sin(e), wide = 1 / (1 - 2 * EDGE);
        cam.left = -s.x * wide; cam.right = s.x * wide; cam.top = h * wide; cam.bottom = -h * wide; cam.updateProjectionMatrix(); v.set(Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e)); cam.position.set(0, s.z, 0).addScaledVector(v, 50); cam.lookAt(0, s.z, 0);
        for (const face of [0, 1]) {
          sc.clear(); sc.add(j.g[face]); renderer.setRenderTarget(one); renderer.clear(); renderer.render(sc, cam);
          rts[face].viewport.set((i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, CELL); renderer.setRenderTarget(rts[face]); renderer.render(quad, flat);
        }
        if (j.last) for (const g of j.g) for (const m of g.children) m.material.dispose();
      }
      if (!jobs.length && next >= KINDS.length) {
        done = true; renderer.setRenderTarget(null); const gl = renderer.getContext();
        for (const rt of rts) { const t = renderer.properties.get(rt.texture).__webglTexture; renderer.state.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); } renderer.state.unbindTexture(); one.dispose();
      }
      renderer.setRenderTarget(was); renderer.setClearColor(cc, ca); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shade;
    },
  };
}

function cardMaterial(U) {
  const mat = new THREE.MeshLambertMaterial({ alphaToCoverage: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aAt; attribute vec3 aHow; attribute vec2 aLean; attribute vec3 aTint; uniform vec4 uSizes[${KINDS.length}]; uniform float uTime, uBorn; uniform vec2 uCome; uniform sampler2D tReady;
varying vec3 vTint, vWay; varying vec4 vSize; varying vec2 vQ, vTurn; varying float vShow; flat varying float vK;`)
      .replace('#include <begin_vertex>', `
  vec3 transformed; {
    int kd = int(aHow.y + .5); vec4 sz = uSizes[kd]; float sw = aHow.z, sy = aAt.w; vec3 U = vec3(aLean.x, sqrt(max(0., 1. - dot(aLean, aLean))), aLean.y), C = aAt.xyz + U * sz.z * sy, V = normalize(cameraPosition - C);
    float el = asin(clamp(dot(V, U), 0., .98)); vec3 R = normalize(cross(U, V)), H = cross(V, R); float tall = sz.y * cos(el) + sz.x * sin(el);
    vQ = position.xy * vec2(sz.x, tall); vSize = vec4(sz.x, sz.y, sz.w, tall); vWay = vec3((atan(V.x, V.z) - aHow.x) / 6.2831853, el, 0.); vTurn = vec2(cos(aHow.x), sin(aHow.x)); vK = float(kd); vTint = aTint * 1.9922;
    transformed = C + R * vQ.x * sw + H * position.y * (sz.y * cos(el) * sy + sz.x * sin(el) * sw);
    float hy = max(sz.z + position.y * sz.y, 0.); vec2 s = vec2(sin(uTime * 1.1 + aAt.x * .13 + aAt.z * .07), cos(uTime * .9 + aAt.x * .05 - aAt.z * .11)) * hy * hy * .0032 * sw; transformed.xz += vec2(s.x * vTurn.x + s.y * vTurn.y, s.y * vTurn.x - s.x * vTurn.y); // (as the real one sways: vegPatch.js)
    vec2 off = aAt.xz - cameraPosition.xz; ivec2 ch = ivec2(floor(aAt.xz / ${CHUNK}.)); float real = step(.5, texelFetch(tReady, ch & 15, 0).r) * step(max(abs(off.x), abs(off.y)), ${CHUNK * 7}.);
    vShow = uBorn * max(smoothstep(uCome.x, uCome.y, length(off)), 1. - real); if (vShow < .01) transformed = cameraPosition;
  }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTint, vWay; varying vec4 vSize; varying vec2 vQ, vTurn; varying float vShow; flat varying float vK; uniform sampler2D tTrees, tFace, uAirNoise; uniform float uRim; uniform vec3 uHorizon; vec3 cardN;`)
      .replace('#include <lights_lambert_pars_fragment>', LEAF_LIGHT)
      // (which of its pictures: the nearest; where one gives way to the next, leaf by leaf, so nothing jumps as one walks)
      .replace('#include <color_fragment>', `
  { if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > vShow) discard;
    vec2 w0 = vQ / vSize.x; float fine = exp2(floor(log2(clamp(.6 / max(length(fwidth(w0)), 1e-4), 6., 48.)))); vec4 h = textureLod(uAirNoise, (floor(w0 * fine) + .5 + vK * 7.) / 256., 0.); // (leaf by leaf, and never finer than the screen)
     float h0 = .5 + (fract(h.r * 7.31 + .13) - .5) * .3, h1 = .5 + (fract(h.r * 3.17 + .57) - .5) * .4, a = floor(vWay.x * ${SIDES}. + h0), el = vWay.y, u = el < ${UPS[1]} ? step(h1, (el - ${UPS[0]}) / ${f3(UPS[1] - UPS[0])}) : 1. + step(h1, (el - ${UPS[1]}) / ${f3(UPS[2] - UPS[1])});
    float e = u < .5 ? ${UPS[0]} : u < 1.5 ? ${UPS[1]} : ${UPS[2]}, tall = vSize.y * cos(e) + vSize.x * sin(e), here = vSize.w; // (its crown keeps its place in the crown, its trunk stays one straight trunk)
    float stem = smoothstep(-.15, -.55, vQ.y / here) * smoothstep(.4, .2, abs(vQ.x) / vSize.x); vec2 q = vec2(vQ.x / vSize.x, vQ.y / here * mix(1., cos(e) / cos(el) * here / tall, stem)), px = vQ / vec2(vSize.x, here);
    if (max(abs(q.x), abs(q.y)) > 1.03) discard;
    float i = (vK * ${UPS.length}. + u) * ${SIDES}. + mod(a, ${SIDES}.); vec2 at = vec2(mod(i, ${COLS}.), floor(i / ${COLS}.)) * ${CELL}., uv1 = (at + (q * ${f3(0.5 - EDGE)} + .5) * ${CELL}.) / ${ATLAS}., dx = dFdx(px) * ${f3(CELL * (0.5 - EDGE))}, dy = dFdy(px) * ${f3(CELL * (0.5 - EDGE))};
    float lod = clamp(.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-4)) - .35, 0., 3.); vec4 t = textureLod(tTrees, uv1, lod); float full = t.a * (1. + .3 * lod); if (full < .36) discard;
    vec3 k = t.rgb / t.a; vec4 fc = textureLod(tFace, uv1, lod); float leaf = clamp(fc.a / t.a, 0., 1.); diffuseColor.rgb = k * k * mix(vec3(1.), vTint, leaf); diffuseColor.a = smoothstep(.36, .62, full);
    vec3 n = fc.rgb / t.a * 2. - 1.; cardN = normalize(vec3(n.x * vTurn.x + n.z * vTurn.y, n.y, n.z * vTurn.x - n.x * vTurn.y) + vec3(0., 1e-3, 0.)); }`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize((viewMatrix * vec4(cardN, 0.)).xyz); vec3 nonPerturbedNormal = normal;')
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * uRim * pow(max(1. - abs(dot(normal, geometryViewDir)), 0.), 2.) * vSize.z;\n#include <opaque_fragment>');
    // (its haze is the far land's own, or the furthest trees stood out pale against the hill behind them: farland.js)
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('fogColor, fogNear, fogFar );', 'mix( fogColor, uHorizon * vec3( .9, .95, 1. ), .85 * smoothstep( 110., 900., airD ) ), fogNear, fogFar );'));
  };
  mat.customProgramCacheKey = () => 'far-wood'; return mat;
}

/** F: the far land's own uniforms (farland.js): which squares of real ground stand */
export function createFarWood({ renderer, scene, camera, farland, target = () => null }) {
  const F = farland.materials[0].uniforms, group = new THREE.Group(); group.name = 'far-wood'; group.visible = false; scene.add(group);
  let pics = null, mat = null, born = { value: 0 }, worker = null, busy = 0, ready = false, asked = null, by = null, want = [], planAt = null, planYaw = 9, k = 0, t = 0;
  const blocks = new Map(), quad = new THREE.PlaneGeometry(2, 2), look = new THREE.Vector3();

  function mesh(o) {
    const g = new THREE.InstancedBufferGeometry(); g.setIndex(quad.index); g.setAttribute('position', quad.attributes.position); g.setAttribute('normal', quad.attributes.normal);
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(o.at, 4)); g.setAttribute('aHow', new THREE.InstancedBufferAttribute(o.how, 3)); g.setAttribute('aLean', new THREE.InstancedBufferAttribute(o.lean, 2)); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(o.tint, 3, true)); g.instanceCount = o.n;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3((o.i + 0.5) * SIZE, (o.y0 + o.y1) / 2, (o.j + 0.5) * SIZE), Math.hypot(SIZE * 0.71 + 6, (o.y1 - o.y0) / 2 + 4));
    const m = new THREE.Mesh(g, mat); m.name = 'far-wood'; m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = false;
    m.onBeforeRender = () => { if (born.value === m.userData.k) return; born.value = m.userData.k; mat.uniformsNeedUpdate = true; };
    m.userData.k = 0; return m;
  }
  function laid(o) {
    const key = o.i + ',' + o.j, b = blocks.get(key); if (!b || b.there) return; b.there = true; if (!o.n) return;
    b.m = mesh(o); group.add(b.m);
  }
  function send() { // (two at a time on their way: the rest can still be put in another order)
    while (busy < 2 && want.length) {
      const q = want.pop(), key = q.i + ',' + q.j; if (blocks.has(key)) continue; blocks.set(key, { i: q.i, j: q.j, m: null, there: false });
      if (worker) { busy++; worker.postMessage([q.i, q.j]); } else { by = layBlock(q.i, q.j); busy = 2; }
    }
  }
  function start() {
    pics = createPictures(renderer); for (const t of KINDS) for (const [, m] of TYPES[t]) if (m.userData.pictured) m.userData.pictured.value = 1;
    mat = cardMaterial({ uSizes: { value: pics.sizes }, tTrees: { value: pics.colour }, tFace: { value: pics.face }, uAirNoise: F.uAirNoise, uHorizon: F.uHorizon, tReady: F.tReady, uTime: windTime, uRim: rimLight, uBorn: born, uCome: FW.come });
    try {
      worker = new Worker(new URL('./farWoodWorker.js', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => { busy--; laid(e.data); send(); };
      worker.onerror = () => { worker.terminate(); worker = null; busy = 0; for (const [key, b] of blocks) if (!b.there) blocks.delete(key); planAt = null; }; // (no workers here: a little a frame instead)
    } catch { worker = null; }
  }
  const off = (i, j, x, z) => Math.hypot(Math.max(0, i * SIZE - x, x - (i + 1) * SIZE), Math.max(0, j * SIZE - z, z - (j + 1) * SIZE));
  function plan(x, z, yaw) {
    want = []; const c = Math.ceil(REACH / SIZE), ci = Math.floor(x / SIZE), cj = Math.floor(z / SIZE);
    for (let j = cj - c; j <= cj + c; j++) for (let i = ci - c; i <= ci + c; i++) {
      const d = off(i, j, x, z), mx = (i + 0.5) * SIZE, mz = (j + 0.5) * SIZE; if (d > REACH || blocks.has(i + ',' + j) || Math.hypot(mx - TRY.x, mz - TRY.z) > TRY.r + SIZE) continue;
      const a = Math.abs(Math.atan2(Math.sin(Math.atan2(mx - x, mz - z) - yaw), Math.cos(Math.atan2(mx - x, mz - z) - yaw))); want.push({ i, j, d: d + (a > 0.9 && d > 200 ? 900 : 0) }); // (what you look toward first)
    }
    want.sort((p, q) => q.d - p.d);
    for (const [key, b] of blocks) if (b.there && off(b.i, b.j, x, z) > REACH + SIZE) { if (b.m) { group.remove(b.m); b.m.geometry.dispose(); } blocks.delete(key); }
  }
  /** is everything within r m of you laid out? */
  const covered = (x, z, r) => { for (let j = Math.floor((z - r) / SIZE); j <= Math.floor((z + r) / SIZE); j++) for (let i = Math.floor((x - r) / SIZE); i <= Math.floor((x + r) / SIZE); i++) { const b = blocks.get(i + ',' + j); if (!b || !b.there || (b.m && b.m.userData.k < 1)) return false; } return true; };

  return {
    group, /** testing aids */ fw: FW, get pictures() { return pics; }, get blocks() { return blocks; }, get state() { let n = 0, seen = 0; for (const b of blocks.values()) if (b.m) { n += b.m.geometry.instanceCount; seen++; } return { blocks: blocks.size, meshes: seen, trees: n, want: want.length, pics: !!pics && pics.done, ready, on: FW.at.value.w, k }; },
    get idle() { return !pics || (pics.done && ready && !want.length && !busy && covered(planAt[0], planAt[1], 300)); },
    /** each frame, once the camera stands. on: false indoors, under the sea, on another world; quick: nothing is on screen yet, so make haste */
    update(dt, x, z, on = true, quick = false) {
      k = on ? tryK(x, z) : 0; const near = on && Math.hypot(x - TRY.x, z - TRY.z) < TRY.r + REACH; group.visible = near && ready;
      if (!near) { FW.at.value.w = 0; return; }
      if (!pics) { start(); return; }
      if (!pics.done) pics.step(quick ? 24 : 6);
      else if (!asked) { asked = true; const g = new THREE.Group(); const m = mesh({ i: 0, j: 0, n: 1, at: new Float32Array(4), how: new Float32Array(3), lean: new Float32Array(2), tint: new Uint8Array(3), y0: 0, y1: 1 }); g.add(m); compileFor(renderer, g, camera, scene, target()).then(() => { ready = true; }, () => { ready = true; }); }
      camera.getWorldDirection(look); const yaw = Math.atan2(look.x, look.z);
      if (!planAt || Math.hypot(x - planAt[0], z - planAt[1]) > 60 || (want.length && Math.abs(Math.atan2(Math.sin(yaw - planYaw), Math.cos(yaw - planYaw))) > 0.6)) { planAt = [x, z]; planYaw = yaw; plan(x, z, yaw); }
      if (by) { const t0 = performance.now(); do { const r = by.next(); if (r.done) { by = null; busy = 0; laid(r.value); break; } } while (performance.now() - t0 < 2); }
      send();
      if (!ready) return;
      for (const b of blocks.values()) if (b.m) { const u = b.m.userData; if (u.k < 1) u.k = Math.min(1, u.k + dt / 0.9); b.m.renderOrder = 801 + Math.min(40, off(b.i, b.j, camera.position.x, camera.position.z) / 32); } // (nearest first; after the ground, before the far land)
      if ((t += dt) > 0.2) { t = 0; FW.at.value.w = covered(x, z, FW.how.value.y + 20) ? 1 : 0; } // (the real ones give way only once these stand)
    },
    /** the air over the trial: it stands back, as there is something to see. after sky.js has set it, before the far land asks */
    air(fog, A) { if (k <= 0 || !fog) return; const clear = Math.min(1, Math.max(0, (fog.far - 60) / 30)) * k; fog.near += (230 - fog.near) * clear; fog.far += (900 - fog.far) * clear; },
  };
}
