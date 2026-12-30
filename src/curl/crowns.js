// The trees on the land overhead (index.js). The real ones (../chunks.js, ../wonderFlora.js) stand only some hundred metres round one
// while the land is up; past them stand pictures of those very trees, each where the real one will stand, turned as it is turned, its
// size: taken once from the real tree (its trunk, its boughs, its blossom) from eight sides and three heights, and laid on a card
// that always faces the eye. So a tree seen across the ring has a trunk and the shape it has close by, and when the real one takes
// over nothing changes but how fine it is. (Before, they were plain lumps on no trunk; jehoon, Dec 29: "모양이 다르고 나무기둥도 투명해서".)
// Two triangles a tree. The pictures are taken a few a frame while the land still lies flat.
import * as THREE from 'three';
import { CHUNK } from '../reach.js';
import { noiseTexture } from '../airlight.js';
import { rimLight } from '../wind.js';
import { TYPES, liteParts } from '../vegetation.js';
import { FLORA_KINDS } from '../wonderFloraPlan.js';
import { BEND, seesLand, CURL_SKY, SIDE, LAND, RING, ringGLSL } from './bend.js';
import { LOOP, stale, pic } from './loop.js';

/** m: how far the hills' real trees stand while the land is up: these take over from there */
export const NEAR = 125;
/** a tree in bake.js's lists: x, y, z, size, turn, kind, r, g, b, how wide for its height */
export const TREE = 10;
/** which trees there are pictures of. HILLS: the blossom hills' own (their light make: wonderFlora.js); WOOD: the land's (vegetation.js) */
export const HILLS = ['cherryA', 'cherryB', 'cherryC', 'cherryOld', 'redbud', 'tibetan', 'peach', 'almond'], WOOD = ['pine', 'snowpine', 'broad', 'birch', 'jungle', 'willow', 'palm', 'datepalm'];
const BLOCK = 4, SIZE = BLOCK * CHUNK; // squares of ground to a side drawn as one
const ATLAS = 2048, BIG = 128, SMALL = 64, SIDES = 8, UPS = [0.1, 0.62, 1.13], EDGE = 0.045, MILD = 0.68; // rad: how steeply down they are taken; EDGE: a cell's empty rim; MILD: kept this much darker, so a light petal fits
/** where in the picture one of them is: x, y, side (px) */
const cell = (k, up, side) => { const i = (k % 8) * SIDES * UPS.length + up * SIDES + side; return k < 8 ? [(i % 16) * BIG, Math.floor(i / 16) * BIG, BIG] : [(i % 32) * SMALL, 12 * BIG + Math.floor(i / 32) * SMALL, SMALL]; };

/** takes the pictures. partsOf(kind): a hill tree's meshes, once they are there */
function createPictures(renderer, partsOf) {
  const rt = new THREE.WebGLRenderTarget(ATLAS, ATLAS, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const one = new THREE.WebGLRenderTarget(BIG * 2, BIG * 2, { samples: 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const sizes = Array.from({ length: 16 }, () => new THREE.Vector4(4, 4, 4, 1)); // how wide from its middle, half how high, how high its middle; and its own glow
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100), sc = new THREE.Scene(), flat = new THREE.Camera(), quad = new THREE.Scene(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
  const copy = new THREE.ShaderMaterial({ uniforms: { t: { value: one.texture }, w: { value: 1 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 u; uniform float w; void main(){ u = uv * w; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, u); }' });
  quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copy)); quad.children[0].frustumCulled = false;
  // (the leaves read from a smaller copy of their picture, as the real ones out where these take over)
  const paint = (map, leaf, lit, soft, cut, own, snow, full = 0.55) => new THREE.ShaderMaterial({ uniforms: { map: { value: map }, lit: { value: lit }, soft: { value: soft }, snow: { value: snow }, less: { value: 1.4 }, full: { value: full } }, side: leaf ? THREE.DoubleSide : THREE.FrontSide, blending: THREE.NoBlending, defines: { ...(own ? { OWN: 1 } : {}), ...(leaf ? { LEAF: 1 } : {}) },
    vertexShader: 'attribute vec3 color; varying vec2 u; varying vec3 c; void main(){ u = uv; c = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 u; varying vec3 c; uniform sampler2D map; uniform float lit, soft, snow, less, full; void main(){ vec4 t = texture2D(map, u, less);
#ifdef LEAF
#ifdef OWN
      { vec2 q = u * vec2(textureSize(map, 0)), x = dFdx(q), y = dFdy(q); t.a *= 1. + full * clamp(.5 * log2(max(max(dot(x, x), dot(y, y)), 1.)) + less, 0., 6.); }
#else
      t.rgb = min(t.rgb / max(t.a, .08), 1.);
#endif
      if (t.a < ${cut.toFixed(2)}) discard;
#endif
      vec3 k = t.rgb * lit; if (soft > 0.) { float sl = dot(k, vec3(.299, .587, .114)); vec3 sp = 1. - (1. - mix(vec3(sl), k, 1. - .55 * soft)) * (1. - .3 * soft); k = mix(k, sp, min(1., soft * 1.6)); }
      k = mix(k * c, vec3(.86, .92, .97) * (.55 + .45 * c.g), snow); gl_FragColor = vec4(k * ${MILD}, 1.); }` });
  const jobs = [], done = new Set(), begun = new Set();
  function begin(k) {
    const hill = k < 8, name = (hill ? HILLS : WOOD)[k % 8], K = FLORA_KINDS[name]; let parts;
    if (hill) { const far = partsOf(K.lod || name); if (!far) return; parts = far.map((m) => ({ geo: m.geometry, m: m.material, leaf: m.material.alphaTest > 0 })); }
    else { const lite = liteParts(name); parts = TYPES[name].map(([geo, m], i) => ({ geo: (lite && lite[i]) || geo, m, leaf: m.alphaTest > 0 })); }
    begun.add(k); let r = 0, y0 = 1e9, y1 = -1e9; const g = new THREE.Group(), soft = hill ? K.soft ?? 0.3 : 0;
    for (const p of parts) { const P = p.geo.attributes.position; for (let i = 0; i < P.count; i++) { r = Math.max(r, Math.hypot(P.getX(i), P.getZ(i))); y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); } const m = new THREE.Mesh(p.geo, paint(p.m.map, p.leaf, p.leaf && hill ? K.lit : p.m.color.r, p.leaf ? soft : 0, hill ? 0.5 : 0.3, hill, name === 'snowpine' && p.leaf ? 0.6 : 0, 0.55)); m.frustumCulled = false; g.add(m); }
    sizes[k].set(r, (y1 - y0) / 2, (y0 + y1) / 2, hill ? K.glow || 0 : 0);
    for (let a = 0; a < UPS.length; a++) for (let b = 0; b < SIDES; b++) jobs.push({ k, g, a, b, last: a === UPS.length - 1 && b === SIDES - 1 });
  }
  let fresh = false;
  return {
    texture: rt.texture, sizes, /** have all of these been taken? */ has: (ks) => ks.every((k) => done.has(k)),
    /** some more of them */
    step(ks, n = 8) {
      const next = ks.find((k) => !begun.has(k)); if (next !== undefined) begin(next); /* (a kind a frame) */ if (!jobs.length) return;
      const was = renderer.getRenderTarget(), auto = renderer.autoClear, shade = renderer.shadowMap.autoUpdate, cc = new THREE.Color(), ca = renderer.getClearAlpha(); renderer.getClearColor(cc); renderer.setClearColor(0, 0); renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
      if (!fresh) { fresh = true; renderer.setRenderTarget(rt); renderer.clear(); }
      while (n-- > 0 && jobs.length) {
        const j = jobs.shift(), s = sizes[j.k], e = UPS[j.a], az = (j.b / SIDES) * Math.PI * 2, [x, y, w] = cell(j.k, j.a, j.b), h = s.y * Math.cos(e) + s.x * Math.sin(e), wide = 1 / (1 - 2 * EDGE);
        cam.left = -s.x * wide; cam.right = s.x * wide; cam.top = h * wide; cam.bottom = -h * wide; cam.updateProjectionMatrix(); v.set(Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e)); cam.position.set(0, s.z, 0).addScaledVector(v, 50); cam.up.copy(up); cam.lookAt(0, s.z, 0);
        sc.clear(); sc.add(j.g); one.viewport.set(0, 0, w * 2, w * 2); renderer.setRenderTarget(one); renderer.clear(); renderer.render(sc, cam);
        copy.uniforms.w.value = w / BIG; rt.viewport.set(x, y, w, w); renderer.setRenderTarget(rt); renderer.render(quad, flat); if (j.last) { done.add(j.k); for (const m of j.g.children) m.material.dispose(); }
      }
      if (!jobs.length && ks.every((k) => begun.has(k))) { renderer.setRenderTarget(null); const gl = renderer.getContext(), t = renderer.properties.get(rt.texture).__webglTexture; renderer.state.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); renderer.state.unbindTexture(); }
      renderer.setRenderTarget(was); renderer.setClearColor(cc, ca); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shade;
    },
  };
}

/** bake: the land's picture, and the trees that stand there (bake.js) */
export function createCrowns(renderer, scene, farland, bake, partsOf) {
  const group = new THREE.Group(); group.name = 'curl-crowns'; scene.add(group); const pics = createPictures(renderer, partsOf);
  const F = farland.materials[0].uniforms, U = { uGrow: { value: 0 }, uNear: { value: 1e3 }, tTrees: { value: pics.texture }, uSizes: { value: pics.sizes }, uRim: rimLight, uCurlB: LAND.uCurlB, uCurlF: LAND.uCurlF, uCurlT: LAND.uCurlT, tReady: F.tReady, uAirNoise: { value: noiseTexture() }, uTop: F.uTop, uHorizon: F.uHorizon, uCloudMap: F.uCloudMap, uTime: F.uTime };
  const mat = new THREE.MeshLambertMaterial();
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aAt; attribute vec3 aHow; attribute vec3 aTint; uniform float uGrow, uNear; uniform vec4 uSizes[16], uCurlB; uniform vec2 uCurlF; uniform sampler2D tReady;
varying vec3 vTint, vSize, vWay; varying vec2 vQ; varying float vSe, vShow, vGlow; flat varying float vK;`)
      // (the card stood up to face the eye: where the tree is drawn, not where it stands. Its light is that of the tree as it stands)
      .replace('#include <beginnormal_vertex>', `
  float cJ = cuC.y; int kd = int(aHow.y + .5); vec4 sz = uSizes[kd]; float gw = aHow.z; mat3 V = mat3(viewMatrix); vec3 aP = aAt.xyz - vec3(uCurlF.x, 0., uCurlF.y), cuC = (viewMatrix * vec4(aP + vec3(0., sz.z * aAt.w, 0.), 1.)).xyz;
  vec3 cU = cuU.xyz, cS = cuS.xyz, cT = cross(cS, cU); float cA = clamp(dot(cuC - cuO.xyz, cS), -cuU.w, cuU.w) * cuO.w; vec3 cE = -curlV(cuC);
  vec3 cV = normalize(cS * dot(cE, cS * cos(cA) + cU * sin(cA)) + cU * dot(cE, cU * cos(cA) - cS * sin(cA)) + cT * dot(cE, cT));
  float cEl = asin(clamp(dot(cV, cU), 0., .98)); vec3 cR = normalize(cross(cU, cV)), cP = cross(cV, cR), cW = transpose(V) * cV;
  vWay = vec3((atan(cW.x, cW.z) - aHow.x) / 6.2831853, cEl, 0.); vSize = vec3(sz.x, sz.y, 1.); vQ = position.xy * vec2(sz.x, sz.y * cos(cEl) + sz.x * sin(cEl)); vK = float(kd); vTint = aTint * 2.; vGlow = sz.w;
  vSe = abs(dot(cuC - cuO.xyz, cS)) / cuU.w;
  { ivec2 ch = ivec2(floor(aP.xz / ${CHUNK}.)); float off = distance(aP.xz, uCurlB.xy), real = step(.5, texelFetch(tReady, ch & 15, 0).r) * step(max(abs(aP.x - cameraPosition.x), abs(aP.z - cameraPosition.z)), ${CHUNK * 7}.);
    vShow = uGrow * (kd < 8 ? smoothstep(uNear - 24., uNear - 12., off) : 1. - real) * mix(1. - smoothstep(.86, .94, vSe), step(vSe, 1.), cJ) * (1. - smoothstep(uCurlB.w, ${RING.end - 20}., off)); }
  vec3 objectNormal = transpose(V) * normalize(cU * .75 + (cR * position.x + cP * position.y + cV * .35) * .45);
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(0.);
#endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = transpose(V) * (cuC + (cR * vQ.x * gw + cP * vQ.y) * aAt.w) + cameraPosition; if (vShow < .01) transformed = vec3(0.);');
    // (which of its pictures: between two of them clump by clump, now one, now the other, so nothing jumps as one walks)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTint, vSize, vWay; varying vec2 vQ; varying float vSe, vShow, vGlow; flat varying float vK; uniform sampler2D tTrees; uniform sampler2D uAirNoise; uniform vec3 uTop, uHorizon; uniform float uTime, uRim;
${ringGLSL()}${CURL_SKY}`)
      .replace('#include <fog_fragment>', `{ float dC = length(vFogPos), yC = uAirUp.w + dot(vFogPos, uAirUp.xyz); vec3 vv = vFogPos / max(dC, 1e-3);
    vec3 far = mix(fogColor, uHorizon * vec3(.9, .95, 1.), .85 * smoothstep(110., 900., dC)); far = mix(far, mix(uHorizon, uTop, pow(smoothstep(-.02, .65, dot(vv, uAirUp.xyz)), .75)), smoothstep(.0, .12, dot(vv, uAirUp.xyz)));
    gl_FragColor.rgb = curlSky(airOver(gl_FragColor.rgb, vv, dC, yC, far, fogNear, fogFar), transpose(mat3(viewMatrix)) * vv, vSe, yC, (transpose(mat3(viewMatrix)) * vFogPos + cameraPosition).xz); }`)
      .replace('#include <color_fragment>', `
  { vec2 g = vQ / vSize.x * 9.; vec4 h = textureLod(uAirNoise, (floor(g) + .5 + vK * 7.) / 256., 0.); float h0 = fract(h.r * 7.31 + .13), h1 = fract(h.r * 3.17 + .57), a = floor(vWay.x * ${SIDES}. + h0), el = vWay.y, u = el < ${UPS[1]} ? step(h1, el / ${UPS[1]}) : 1. + step(h1, (el - ${UPS[1]}) / ${(UPS[2] - UPS[1]).toFixed(3)});
    float e = u < .5 ? ${UPS[0]} : u < 1.5 ? ${UPS[1]} : ${UPS[2]}; float tall = vSize.y * cos(e) + vSize.x * sin(e), here = vSize.y * cos(el) + vSize.x * sin(el); /* (its crown keeps its place in the crown, its trunk stays one straight trunk) */
    float stem = smoothstep(-.15, -.55, vQ.y / here) * smoothstep(.4, .2, abs(vQ.x) / vSize.x); vec2 q = vec2(vQ.x / vSize.x, vQ.y / here * mix(1., cos(e) / cos(el) * here / tall, stem)), px = vQ / vSize.x;
    if (max(abs(q.x), abs(q.y)) > 1.02 || textureLod(uAirNoise, gl_FragCoord.xy / 256., 0.).r * .7 + fract(dot(gl_FragCoord.xy, vec2(.7548, .5698))) * .3 > vShow * 1.02) discard;
    bool big = vK < 7.5; float side = big ? ${BIG}. : ${SMALL}., cols = big ? 16. : 32., i = mod(vK, 8.) * ${SIDES * UPS.length}. + u * ${SIDES}. + mod(a, ${SIDES}.); vec2 at = vec2(mod(i, cols), floor(i / cols)) * side + vec2(0., big ? 0. : ${12 * BIG}.);
    vec2 uv1 = (at + (q * ${(0.5 - EDGE).toFixed(3)} + .5) * side) / ${ATLAS}., dx = dFdx(px) * side * ${(0.5 - EDGE).toFixed(3)}, dy = dFdy(px) * side * ${(0.5 - EDGE).toFixed(3)}; float lod = clamp(.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-4)), 0., big ? 3. : 2.);
    vec4 t = textureLod(tTrees, uv1, lod); if (t.a * (1. + .25 * lod) < (vK > 5.5 && vK < 7.5 ? .55 : .42)) discard; vec3 k = t.rgb / t.a * ${(1 / MILD).toFixed(4)}; float petal = 1.; if (!big) k *= .8;
    if (big) { float l = dot(k, vec3(.4, .4, .2)), out1 = smoothstep(230., 480., length(vViewPosition)); // (held against the real ones at the same place, kind by kind; far out the orchards, of thinner bloom, read as bloom still)
      if (vK > 5.5) k *= vec3(1.12, .96, .87); else if (vK > 3.5) k = mix(k, vec3(l), vK > 4.5 ? 0. : .25) * 1.15; else { petal = smoothstep(.2, .42, k.r); k = mix(k, vec3(l), .12) * 1.1 * mix(.45, 1., smoothstep(.1, .24, k.r)); }
      if (vK > 3.5) { petal = vK > 5.5 ? .25 : smoothstep(.05, .2, k.r); if (vK < 4.5 || vK > 5.5) k = mix(k, (vK > 6.5 ? vec3(1., .84, .87) : vK > 5.5 ? vec3(.98, .7, .76) : vec3(.86, .42, .66)) * (.35 + l), .5 * out1); } } diffuseColor.rgb = k * vTint; totalEmissiveRadiance += k * (big ? vGlow * .95 * petal : uRim * .35); }`);
  };
  const quad = new THREE.PlaneGeometry(2, 2), blocks = new Map(); let seen = -1, loopV = LOOP.s;
  const off = (b, x, z) => Math.hypot(Math.max(0, Math.abs((b.i + 0.5) * SIZE - x) - SIZE / 2), Math.max(0, Math.abs((b.j + 0.5) * SIZE - z) - SIZE / 2)), far = Math.ceil((SIDE * CHUNK) / 2 / SIZE);
  /** (TREE numbers each: bake.js) */
  function mesh(out) {
    const n = out.length / TREE, g = new THREE.InstancedBufferGeometry(), at = new Float32Array(n * 4), how = new Float32Array(n * 3), tint = new Uint8Array(n * 3); g.setIndex(quad.index); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, quad.attributes[k]);
    for (let i = 0; i < n; i++) { const o = i * TREE; at.set([out[o], out[o + 1], out[o + 2], out[o + 3]], i * 4); how.set([out[o + 4], out[o + 5], out[o + 9]], i * 3); for (let q = 0; q < 3; q++) tint[i * 3 + q] = Math.min(255, out[o + 6 + q] * 127.5); }
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('aHow', new THREE.InstancedBufferAttribute(how, 3)); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3, true)); g.instanceCount = n;
    const m = new THREE.Mesh(g, mat); m.name = 'curl-crowns'; m.matrixAutoUpdate = false; m.frustumCulled = false; return m;
  }
  /** one block, once all its squares are there */
  function lay(i, j) {
    const out = []; for (let b = 0; b < BLOCK; b++) for (let a = 0; a < BLOCK; a++) { const t = bake.trees.get((i * BLOCK + a) + ',' + (j * BLOCK + b)); if (!t) return false; for (const f of t) out.push(f); }
    let y0 = 1e9, y1 = -1e9; for (let o = 0; o < out.length; o += TREE) { y0 = Math.min(y0, out[o + 1]); y1 = Math.max(y1, out[o + 1] + 12); }
    const m = out.length ? mesh(out) : null; if (m) group.add(m); blocks.set(i + ',' + j, { i, j, m, y0, y1 }); return true;
  }
  const kinds = (hills) => (hills ? [0, 1, 2, 3, 4, 5, 6, 7] : []).concat([8, 9, 10, 11, 12, 13, 14, 15]);
  return {
    group, samples: () => [mesh([0, 0, 0, 1, 0, 0, 1, 1, 1, 1])], sheet: null, // (the far land's own uniforms: its haze goes by these)
    /** the pictures of the trees that stand hereabouts: some more of them; true once they are all taken */
    ready(hills) { const ks = kinds(hills); if (pics.has(ks)) return true; pics.step(ks); return false; },
    /** grow: how far they have come up (0 … 1); frustum: the camera's (nothing out of view, or folded away past the top, is drawn) */
    set near(m) { U.uNear.value = m; }, get trees() { let n = 0; for (const b of blocks.values()) if (b.m && b.m.visible) n += b.m.geometry.instanceCount; return n; },
    update(x, z, grow, frustum) {
      if (!this.sheet) { this.sheet = F; }
      U.uGrow.value = grow; group.visible = grow > 0.001;
      if (loopV !== LOOP.s) { loopV = LOOP.s; for (const [k, b] of blocks) if (pic(() => (LOOP.fold || !LOOP.set || off(b, x, z) < 420) && stale(b.i * SIZE, b.j * SIZE, (b.i + 1) * SIZE, (b.j + 1) * SIZE)) || LOOP.alls === LOOP.s) { if (b.m) { group.remove(b.m); b.m.geometry.dispose(); } blocks.delete(k); } } // (the ring's seam: loop.js)
      if (bake.trees.size !== seen || !bake.waiting) { // (a block or two a frame, as their squares come)
        seen = bake.trees.size; const ci = Math.floor(x / SIZE), cj = Math.floor(z / SIZE); let n = 0;
        for (let r = 0; r <= far && n < 2; r++) for (let j = cj - r; j <= cj + r && n < 2; j++) for (let i = ci - r; i <= ci + r && n < 2; i++) if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) === r && !blocks.has(i + ',' + j) && lay(i, j)) n++;
        for (const [k, b] of blocks) if (off(b, x, z) > SIZE * (far + 1)) { if (b.m) { group.remove(b.m); b.m.geometry.dispose(); } blocks.delete(k); }
      }
      if (!group.visible) return;
      for (const b of blocks.values()) if (b.m) b.m.visible = off(b, x, z) < RING.end && seesLand(frustum, b.i * SIZE - LOOP.fx, b.j * SIZE - LOOP.fz, SIZE, 2, b.y0, b.y1, 0.95 + 0.05 * BEND.join);
    },
  };
}
