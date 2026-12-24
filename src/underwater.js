// Under the sea: how the world looks with the eye below the surface.
//
//   · the water's own colour, losing its reds and then its greens the deeper you go (a thick, sea-coloured fog that
//     closes in with depth and by night, and post.js taking the colour out of what is left: uUnder, uDepth)
//   · shafts of light coming down from the surface along the sun's bent ray, swaying and flickering (빛줄기)
//   · the moving lines of light the waves throw on the floor (terrainMaterial.js, deeper when you are down there)
//     and on everything that lives down there (causticize: the corals, the kelp, the animals)
//   · motes drifting in the water (marine snow), close round the eye
//   · a soft focus beyond and before the diver, and the bright bits blooming (post.js, only down here)
//   · the surface overhead seen from below: Snell's window (ocean.js)
// The ideas follow forbiddenlink/ocean-simulator's GodRays / Caustics / UnderwaterParticles (MIT); written for this
// game's own lights and fog.
import * as THREE from 'three';
import { ATMOS } from './atmos.js';
import { sample } from './world.js';

/** the caustic net: two drifting layers of thin, bright lines (as on the floor, terrainMaterial.js) */
export const CAUSTIC_GLSL = /* glsl */ `
float causticNet(vec2 p, float t){
  float c = 0.;
  for (int i = 0; i < 2; i++) {
    float sc = i == 0 ? 1.1 : 1.9, sp = i == 0 ? 1. : -1.3;
    vec2 q = p * sc + vec2(t * .11 * sp, t * .07);
    float cs = abs(sin(q.x * 2.1 + sin(q.y * 1.7 + t * .6 * sp) * 1.6) + sin(q.y * 2.4 + sin(q.x * 1.9 - t * .5) * 1.6));
    c += pow(1. - smoothstep(0., .28, cs), 3.) * (i == 0 ? .7 : .45);
  }
  return c;
}`;

/** shared by every causticized material: time, and how bright the sun is up top */
export const CAUSTIC_U = { uCausT: { value: 0 }, uCausK: { value: 1 }, uCausFill: { value: 0 }, uCausFillC: { value: new THREE.Color(0.35, 0.62, 0.66) },
  uCausUnder: { value: 0 }, uCausTop: { value: new THREE.Color(0.035, 0.15, 0.22) },
  uCausSunV: { value: new THREE.Vector3(0, 1, 0) }, uCausSunC: { value: new THREE.Color(1, 1, 1) } };

/** Give a (Lambert) material the moving caustic light on whatever faces up, fading with depth (and the sea's swell
 *  between it and the sun). Works on instanced meshes too. extra(shader) can add more of its own. opts:
 *    thin: how much sunlight shows through it from behind (a fan, a leaf of seagrass, a soft coral)
 *    rim: a soft rim of the water's light where its outline turns away (so it reads against the dark water)
 *    min: the least it is lit down there, in the shade or against the light (of its own colour) */
export function causticize(mat, extra, opts = {}) {
  const thin = opts.thin || 0, rim = opts.rim ?? 0.35, minB = opts.min ?? 0.12;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    Object.assign(sh.uniforms, CAUSTIC_U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCausW;\nuniform float uCausT;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  {
    vec4 cw = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
      cw = instanceMatrix * cw;
    #endif
    vCausW = (modelMatrix * cw).xyz;
  }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCausW;\nuniform float uCausT, uCausK, uCausFill, uCausUnder;\nuniform vec3 uCausFillC, uCausTop, uCausSunV, uCausSunC;\n' + CAUSTIC_GLSL)
      .replace('#include <opaque_fragment>', `{
    float cd = -vCausW.y;
    if (cd > 0.) {
      float up = dot(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz));
      float cz = causticNet(vCausW.xz, uCausT) * (1. - smoothstep(1., 22., cd)) * uCausK;
      outgoingLight += diffuseColor.rgb * vec3(.55, .9, .85) * cz * (.2 + .8 * max(up, 0.)) * .5;
      outgoingLight += diffuseColor.rgb * uCausFillC * uCausFill; // down there the water's own glow lights every side
      #ifndef FLAT_SHADED
      {
        vec3 vdir = normalize(vViewPosition);
        // a rim of the water's light along the outline, the least light in the shade, sunlight through what is thin
        float rimK = pow(1. - clamp(abs(dot(normal, vdir)), 0., 1.), 2.5);
        outgoingLight += diffuseColor.rgb * uCausFillC * rimK * ${rim.toFixed(3)} * (.3 + .7 * uCausUnder) * (.4 + .6 * uCausK);
        outgoingLight = max(outgoingLight, diffuseColor.rgb * ${minB.toFixed(3)} * uCausUnder * (.3 + .7 * uCausK));
        ${thin > 0 ? `float tr = pow(max(dot(-vdir, uCausSunV), 0.), 3.);
        outgoingLight += diffuseColor.rgb * uCausSunC * (tr * .9 + .12) * ${thin.toFixed(3)} * (1. - smoothstep(2., 30., cd)) * uCausK * .6;` : ''}
      }
      #endif
      // seen from above the water, what lies deep is lost in its blue, as the floor is (terrainMaterial.js)
      outgoingLight = mix(outgoingLight, uCausTop, smoothstep(.8, 14., cd) * .9 * (1. - uCausUnder));
    }
  }
  #include <opaque_fragment>`);
    if (extra) extra(sh);
  };
  mat.customProgramCacheKey = () => 'caus' + (extra ? extra.key || 'x' : '') + `|${thin}|${rim}|${minB}`;
  return mat;
}

const RAYS = 28, RAY_WRAP = 26, RAY_LEN = 42;
const SNOW = 1100, SNOW_BOX = 22;

/** the light shafts: long soft quads hanging from the surface along the bent sun ray, turned to face the eye */
function makeRays() {
  const pos = [], corner = [], shaft = [], seed = [], idx = [];
  for (let i = 0; i < RAYS; i++) {
    const bx = (Math.random() * 2 - 1) * RAY_WRAP, bz = (Math.random() * 2 - 1) * RAY_WRAP, w = 0.8 + Math.random() * 2.6, s = Math.random();
    const b = i * 4;
    for (const [cx, cy] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { pos.push(0, 0, 0); corner.push(cx, cy); shaft.push(bx, bz, w); seed.push(s); }
    idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 2));
  g.setAttribute('aShaft', new THREE.Float32BufferAttribute(shaft, 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
  g.setIndex(idx);
  const u = { uEye: { value: new THREE.Vector3() }, uRay: { value: new THREE.Vector3(0.2, -1, 0.1).normalize() }, uTime: { value: 0 }, uK: { value: 0 }, uCol: { value: new THREE.Color(0.75, 0.95, 1) }, uTop: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec2 aCorner; attribute vec3 aShaft; attribute float aSeed;
      uniform vec3 uEye, uRay; uniform float uTime, uTop;
      varying vec2 vC; varying float vA, vS, vY, vD;
      void main(){
        vec2 rel = mod(aShaft.xy - uEye.xz + ${RAY_WRAP}., ${RAY_WRAP * 2}.) - ${RAY_WRAP}.;
        rel += vec2(sin(uTime * .21 + aSeed * 9.), cos(uTime * .17 + aSeed * 7.)) * 1.2; // the shafts sway as the surface does
        vec3 top = vec3(uEye.x + rel.x, uTop, uEye.z + rel.y);
        vec3 side = normalize(cross(uRay, normalize(uEye - top) + vec3(1e-4)));
        float w = aShaft.z * (1. + aCorner.y * 1.3);
        vec3 p = top + uRay * (aCorner.y * ${RAY_LEN}.) + side * aCorner.x * w;
        vC = aCorner; vS = aSeed; vY = p.y; vD = distance(p, uEye);
        vA = 1. - smoothstep(${(RAY_WRAP * 0.45).toFixed(1)}, ${RAY_WRAP}., length(rel));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uK; uniform vec3 uCol;
      varying vec2 vC; varying float vA, vS, vY, vD;
      void main(){
        float across = 1. - abs(vC.x); across *= across;
        float along = smoothstep(0., .05, vC.y) * (1. - smoothstep(.25, 1., vC.y));
        float flick = .5 + .5 * sin(uTime * (.35 + vS * .5) + vS * 40.) * sin(uTime * (.23 + vS * .3) + vS * 13.);
        float a = across * along * (.35 + .65 * flick) * vA * uK * .55 * smoothstep(2.5, 9., vD); // (none in your face)
        gl_FragColor = vec4(uCol, a);
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false; mesh.renderOrder = 5;
  return { mesh, u };
}

/** marine snow: slow motes in a box that travels with the eye (each wraps round it) */
function makeSnow() {
  const p = new Float32Array(SNOW * 3), s = new Float32Array(SNOW);
  for (let i = 0; i < SNOW; i++) { p[i * 3] = Math.random() * SNOW_BOX; p[i * 3 + 1] = Math.random() * SNOW_BOX; p[i * 3 + 2] = Math.random() * SNOW_BOX; s[i] = Math.random(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  const u = { uEye: { value: new THREE.Vector3() }, uTime: { value: 0 }, uK: { value: 0 }, uCol: { value: new THREE.Color() }, uPx: { value: 1 }, uTop: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, fog: false,
    vertexShader: /* glsl */ `
      attribute float aS; uniform vec3 uEye; uniform float uTime, uPx, uTop; varying float vA;
      void main(){
        vec3 q = position + vec3(sin(uTime * .1 + aS * 30.) * .6 + uTime * .05, -uTime * (.04 + aS * .05), cos(uTime * .13 + aS * 20.) * .6);
        vec3 rel = mod(q - uEye + ${SNOW_BOX / 2}., ${SNOW_BOX}.) - ${SNOW_BOX / 2}.;
        vec3 w = uEye + rel;
        vec4 mv = viewMatrix * vec4(w, 1.);
        float d = -mv.z;
        vA = (1. - smoothstep(${(SNOW_BOX * 0.25).toFixed(1)}, ${(SNOW_BOX * 0.5).toFixed(1)}, length(rel))) * smoothstep(.3, 1.2, d) * step(w.y, uTop - .2);
        gl_PointSize = (1. + aS * 2.2) * uPx * 7. / max(d, .5);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uK; uniform vec3 uCol; varying float vA;
      void main(){ float r = length(gl_PointCoord - .5); gl_FragColor = vec4(uCol, (1. - smoothstep(.15, .5, r)) * vA * uK * .7); }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false; pts.renderOrder = 6;
  return { pts, u };
}

/** the water's colour at depth d (m) by this light: shallow sunny turquoise down to a dark blue, near black by night */
export function waterColor(d, day, out = new THREE.Color()) {
  const k = Math.exp(-Math.max(0, d) / 16);
  out.setRGB(0.01 + 0.085 * k * k, 0.06 + 0.36 * k, 0.15 + 0.4 * k); // (clear blue near the top, the reds gone first)
  return out.multiplyScalar(0.12 + 0.88 * day);
}

/**
 * scene, env (sky.js), post (post.js), ocean (ocean.js).
 * for another sea than home's (other/): floorAt(x, z) its floor, colour(d, day, out) its water's, clear: how much further one sees.
 * update(dt, now, camera, light) each frame after the sky has set its own fog: returns how far under the eye is (0: dry).
 */
export function createUnderwater(scene, env, post, ocean, { floorAt = (x, z) => sample(x, z).h, colour = waterColor, clear = 1 } = {}) {
  const rays = makeRays(), snow = makeSnow();
  rays.mesh.visible = snow.pts.visible = false;
  scene.add(rays.mesh, snow.pts);
  // round the eye, a shell of the water's colour: past the fog the sky dome must not show through down here
  const shell = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 12), new THREE.MeshBasicMaterial({ color: 0x0b3a46, side: THREE.BackSide, fog: false, depthWrite: true }));
  shell.renderOrder = 899; shell.frustumCulled = false; shell.visible = false;
  scene.add(shell);

  const col = new THREE.Color(), sunDir = new THREE.Vector3();
  let k = 0, depth = 0, under = false;
  return {
    get under() { return under; },
    /** how far below the surface the eye is (m) */
    get depth() { return depth; },
    update(dt, now, camera, light, focus = 6) {
      const c = camera.position;
      const top = ocean ? ocean.heightAt(c.x, c.z) : 0;
      const floor = floorAt(c.x, c.z);
      under = c.y < top - 0.04 && floor < c.y; // in the water itself, not a cave under the land
      depth = under ? top - c.y : 0;
      k = under ? 1 : 0; // (the surface is a sharp line: in or out, at once)
      ATMOS.under.value = k;
      CAUSTIC_U.uCausT.value = now / 1000;
      CAUSTIC_U.uCausK.value = 0.15 + 0.85 * light.day;
      const day = light.day;
      CAUSTIC_U.uCausFill.value = under ? 0.08 + 0.34 * day : 0;
      CAUSTIC_U.uCausUnder.value = k;
      // the sun as the shaders see it (the light through thin things)
      CAUSTIC_U.uCausSunV.value.copy(env.sun.position).sub(env.sun.target.position).normalize().transformDirection(camera.matrixWorldInverse);
      CAUSTIC_U.uCausSunC.value.copy(env.sun.color).multiplyScalar(Math.min(1.4, env.sun.intensity || 1));
      CAUSTIC_U.uCausTop.value.setRGB(0.035, 0.15, 0.22).multiplyScalar(0.12 + 0.88 * day);
      colour(depth, day, col);
      if (ocean) ocean.uniforms.uDeep.value.copy(col);
      const seeFar = clear * (14 + 40 * day) * (1 - Math.min(0.5, depth / 70));
      post.setUnder && post.setUnder(k, depth, col, focus, seeFar);
      shell.visible = rays.mesh.visible = snow.pts.visible = under;
      if (!under) return 0;
      // the fog: the water's own colour, closing in with depth and in the dark
      const f = scene.fog;
      f.color.copy(col);
      const see = clear * (14 + 40 * day) * (1 - Math.min(0.5, depth / 70));
      f.near = 0.4; f.far = see;
      shell.position.copy(c); shell.material.color.copy(col);
      // the light shafts, along the sun's ray bent as it enters the water
      sunDir.copy(env.sun.position).sub(env.sun.target.position).normalize();
      const sy = Math.max(0.2, sunDir.y);
      rays.u.uRay.value.set(-sunDir.x * 0.4, -1, -sunDir.z * 0.4).normalize();
      rays.u.uEye.value.copy(c); rays.u.uTop.value = top;
      rays.u.uTime.value = now / 1000;
      rays.u.uK.value = day * Math.min(1, sy * 1.6) * (1 - Math.min(1, depth / 45));
      rays.u.uCol.value.setRGB(0.7, 0.93, 1).lerp(col, 0.2);
      snow.u.uEye.value.copy(c); snow.u.uTime.value = now / 1000; snow.u.uTop.value = top;
      snow.u.uK.value = 1;
      snow.u.uCol.value.copy(col).multiplyScalar(2.2).addScalar(0.12);
      snow.u.uPx.value = Math.min(devicePixelRatio || 1, 2);
      return depth;
    },
  };
}
