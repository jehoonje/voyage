// The land curling up over one's head (말려 올라가는 땅), on the ordinary map: ?curl, a trial (index.js).
//
// The rolled autumn land (../roll/bend.js) was built to be bent: each of its materials knows how. Home has some 126 shaders in
// 58 files that don't. So here the bend is put into all of them at once, at the one door they all go through: the WebGL
// context's shaderSource. Every vertex shader that places things with the camera's projection gets a few lines after its own
// main: from where it put the corner on the screen, back to where that is before the camera (exact: only the projection is
// undone), turned about the tube's axis, and on to the screen again. The sky's own things (drawn at the far plane), pictures
// laid over the whole screen, and the sun's shadow maps are left as they are: the light and its shadows stay those of the flat land.
//
// How far it is bent lies in one small buffer all programs read (a uniform block: binding 0, which is every block's own when
// nobody says otherwise, and three uses none), written once a picture. Nothing here runs unless ?curl is in the address.
//
//   d   metres to the side of whoever stands there, across the way they faced when it began
//   k   1 / the tube's radius: 0 flat. What lies d to the side goes d·k radians round; at half a turn the two sides meet
//       overhead, and what is further off than that is folded away in the seam (there it is seen edge on: nothing)
import * as THREE from 'three';

/** what stands up more than CAP of the radius toward the axis is pressed together there (a mountain opposite would reach down through one); up to SOFT of that untouched */
const CAP = 0.62, SOFT = 0.35, SEAM = 0.84;
export const BEND = { k: 0, x: 0, y: 0, z: 0, sx: 1, sz: 0 }; // (sx, sz: which way is "to the side")

export const CURL_GLSL = /* glsl */ `
layout(std140) uniform CurlB { vec4 cuO, cuU, cuS; }; // where one stands and k; up and the seam (m); to the side and the cap (m): as the camera sees them
vec3 curlV(vec3 v){
  vec3 r = v - cuO.xyz; float k = cuO.w, d = dot(r, cuS.xyz), y = dot(r, cuU.xyz), D = clamp(d, -cuU.w, cuU.w), a = D * k, t = abs(D) / cuU.w, c = cuS.w, s = c * ${SOFT};
  float Y = y > s ? s + (y - s) / (1. + (y - s) / (c - s)) : y; Y = mix(y, Y, smoothstep(.0, .7, abs(a))) * (1. - smoothstep(${SEAM}, 1., t));
  float h = a * .5, sh = sin(h), ch = cos(h), sc = abs(h) < 1e-3 ? 1. : sh / h;
  return v + cuS.xyz * (D * ch * sc - Y * 2. * sh * ch - d) + cuU.xyz * (D * sh * sc + Y * (1. - 2. * sh * sh) - y);
}
`;
/** the same in JS, on the flat map: (x, y, z) to where it is drawn. Returns how far to the side it was */
export function curled(x, y, z, out) {
  const { k, sx, sz } = BEND, d = (x - BEND.x) * sx + (z - BEND.z) * sz, lim = seam(k), D = Math.max(-lim, Math.min(lim, d)), a = D * k, t = Math.abs(D) / lim, c = CAP / Math.max(k, 1e-6), s = c * SOFT, Y0 = y - BEND.y;
  const st = (p, q, v) => { const u = Math.min(1, Math.max(0, (v - p) / (q - p))); return u * u * (3 - 2 * u); };
  let Y = Y0 > s ? s + (Y0 - s) / (1 + (Y0 - s) / (c - s)) : Y0; Y = (Y0 + (Y - Y0) * st(0, 0.7, Math.abs(a))) * (1 - st(SEAM, 1, t));
  const h = a / 2, sh = Math.sin(h), ch = Math.cos(h), sc = Math.abs(h) < 1e-4 ? 1 : sh / h, X = D * ch * sc - Y * Math.sin(a);
  out.set(x + sx * (X - d), BEND.y + D * sh * sc + Y * Math.cos(a), z + sz * (X - d)); return d;
}
export const seam = (k) => Math.min(1e5, Math.PI / Math.max(k, 1e-6));

/* ---------- into every shader ---------- */
const PLACES = /projectionMatrix\s*\*/, SKY = /gl_Position\.z\s*=\s*gl_Position\.w\s*\*|\.xyww/, MAIN = /\bvoid\s+main\s*\(\s*(?:void)?\s*\)/;
/** the far land's haze (../farland.js) is worked out from where a thing lies on the flat: from where it is drawn, instead */
export const FAR_AIR = [
  ['vec3 vv = (viewMatrix * vec4(v, 0.)).xyz;', 'vec3 vv = normalize(vCurl); float dC = length(vCurl), yC = uAirUp.w + dot(vCurl, uAirUp.xyz);'],
  // (lost in the haze high up, it takes the sky's colour there, not the horizon's)
  ['.85 * smoothstep(110., 900., d));', `.85 * smoothstep(110., 900., dC)); float hC = dot(vv, uAirUp.xyz);
  far = mix(far, mix(uHorizon, uTop, pow(smoothstep(-.02, .65, hC), .75)), smoothstep(.0, .12, hC));`],
  ['airOver(col, normalize(vv), d, vW.y, far', 'airOver(col, vv, dC, yC, far'],
  ['airOver(col, normalize(vv), d * .5, vW.y, far', 'airOver(col, vv, dC * (.5 + .4 * step(.0001, vSeam)), yC, far'],
  // (toward the sheet's end it lets the sky through, its clouds, stars and northern lights: no edge. soften, below)
  ['  gl_FragColor = vec4(col, 1.);', '  gl_FragColor = vec4(col, vSeam > .0001 ? 1. - smoothstep(820., 1180., d) : 1.);'],
  // (along every shore its a goes 0 … 1 through the burning ring's own .2: from the ground a hair of a line, from right above a dark ring round each water)
  ['(1. - smoothstep(.24, .3, vL.a));', '(1. - smoothstep(.24, .3, vL.a)) * step(28000., length(vW.xz));'],
  // (and seen from right above, close by, open land wants its tufts and patches: from the ground they lie too flat to tell)
  ['  float fire = smoothstep(.1, .17, vL.a)', `  if (vSeam > .0001) { float up1 = 1. - smoothstep(300., 900., d); g *= mix(1., (.62 + .3 * tn(vW.xz * .017 + 30.) + .34 * tn(vW.xz * .41) * up1 + .16 * tn(vW.xz * 1.3 + 5.) * up1), (1. - wood) * (1. - snowK)); }
  float fire = smoothstep(.1, .17, vL.a)`],
  // where the two sides meet overhead, two lands that never lay side by side: a long bank of cloud lies over the join
  ['  col = hz;', `  col = hz;
  if (vSeam > .6) { vec2 q = vDrawn.xz + uTime * vec2(1.3, .7); float s = tn(q * .013) * .45 + tn(q * .034 + 9.) * .3 + tn(q * .083 - 4.) * .17 + tn(q * .19) * .08, k = smoothstep(.0, .16, vSeam + (s - .5) * .34 - .87 + .19 * smoothstep(.93, 1., vSeam));
    col = mix(col, mix(fogColor, uHorizon, .5) * (.8 + .5 * s) + uSunC * (.02 + .3 * s * s), k); }`],
];
export function bentSource(src) {
  if (!src.startsWith('#version 300 es')) return src;
  if (src.includes('gl_FragCoord') || !src.includes('gl_Position')) { // (a fragment shader)
    if (!src.includes(FAR_AIR[0][0]) || !src.includes('tReady')) return src;
    for (const [a, b] of FAR_AIR) src = src.replace(a, b);
    return src.replace(MAIN, 'in vec3 vCurl, vDrawn; in float vSeam;\nvoid main()');
  }
  if (!PLACES.test(src.replace('uniform mat4 projectionMatrix;', '')) || SKY.test(src) || !MAIN.test(src)) return src;
  const far = src.includes('attribute float aLift'), fog = /\bvec3\s+vFogPos\b/.test(src), pts = /gl_PointSize/.test(src);
  return src.replace(MAIN, `${CURL_GLSL}${far ? 'out vec3 vCurl, vDrawn; out float vSeam;\n' : ''}void curlMain()`) + `
void main(){
  curlMain(); mat4 P = projectionMatrix;${far ? ' vSeam = 0.; vDrawn = vec3(0.); vCurl = vec3((gl_Position.x + P[2][0] * gl_Position.w) / P[0][0], (gl_Position.y + P[2][1] * gl_Position.w) / P[1][1], -gl_Position.w);' : ''}
  if (cuO.w > 0. && P[3][3] < .5) {
    float w = gl_Position.w; vec3 v = curlV(vec3((gl_Position.x + P[2][0] * w) / P[0][0], (gl_Position.y + P[2][1] * w) / P[1][1], -w));${far ? ' vSeam = min(1., abs(dot(vCurl - cuO.xyz, cuS.xyz)) / cuU.w);' : ''}
    gl_Position = vec4(P[0][0] * v.x + P[2][0] * v.z, P[1][1] * v.y + P[2][1] * v.z, gl_Position.z + P[2][2] * (v.z + w), -v.z);${far ? ' vCurl = v; vDrawn = (inverse(viewMatrix) * vec4(v, 1.)).xyz;' : ''}${fog ? '\n#ifdef USE_FOG\n    vFogPos = v;\n#endif\n' : ''}${pts ? ' if (w > 0. && v.z < 0.) gl_PointSize *= clamp(w / -v.z, .1, 4.);' : ''}
  }
}`;
}

/** in at the door, before the first shader is built. want(scene, camera): is this the picture that bends? */
export function hookShaders(renderer, want, air = null) {
  const gl = renderer.getContext(), put = gl.shaderSource; let n = 0;
  gl.shaderSource = function (sh, src) { const s = bentSource(src); if (s !== src) n++; return put.call(gl, sh, s); };
  const data = new Float32Array(12), was = new Float32Array(12).fill(NaN), buf = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, buf); gl.bufferData(gl.UNIFORM_BUFFER, 48, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buf);
  const o = new THREE.Vector3(), render = renderer.render;
  renderer.render = function (scene, camera) {
    const k = want(scene, camera) ? BEND.k : 0; data[3] = k;
    if (k > 0) {
      camera.updateMatrixWorld(); const M = camera.matrixWorldInverse;
      o.set(BEND.x, BEND.y, BEND.z).applyMatrix4(M).toArray(data, 0); o.set(0, 1, 0).transformDirection(M).toArray(data, 4); data[7] = seam(k); o.set(BEND.sx, 0, BEND.sz).transformDirection(M).toArray(data, 8); data[11] = CAP / k;
    }
    let same = true; for (let i = 0; i < 12; i++) if (data[i] !== was[i]) { same = false; break; }
    if (!same) { was.set(data); gl.bindBuffer(gl.UNIFORM_BUFFER, buf); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, data); }
    const back = k > 0 && air ? air(scene) : null, r = render.call(renderer, scene, camera); if (back) back(); return r;
  };
  hookSight();
  return { get shaders() { return n; } };
}

/* ---------- what is in view ---------- */
/** whatever asks "is this ball in the camera's view?" (three itself, the ground's squares, animals, fish) is told where the ball is drawn */
let sight = false;
function hookSight() {
  if (sight) return; sight = true;
  const S = new THREE.Sphere(), plain = THREE.Frustum.prototype.intersectsSphere;
  THREE.Frustum.prototype.intersectsSphere = function (ball) {
    const k = BEND.k; if (!(k > 0)) return plain.call(this, ball);
    const P = this.planes; if (P[0].normal.dot(P[1].normal) < -0.999) return plain.call(this, ball); // (the sun's own box: flat)
    const r = ball.radius, c = ball.center; if (r * k > 0.9) return true;
    const d = curled(c.x, c.y, c.z, S.center); if (Math.abs(d) - r > seam(k)) return false;
    S.radius = r * Math.max(1, 1 + k * (r - (c.y - BEND.y))) * 1.06 + 1; return plain.call(this, S);
  };
}

/** the far land's tiles that reach out to where it fades away wear a see-through twin of their material, drawn over the finished sky (the nearer ones stay solid, drawn before it: no sky is worked out behind them) */
export function soften(farland, scene, x, z) {
  for (const m of farland.group.children) {
    let mat = m.userData.solid; if (!mat) { mat = m.userData.solid = m.material; m.geometry.computeBoundingBox(); }
    if (!mat.userData.thin) { const t = (mat.userData.thin = new THREE.ShaderMaterial({ vertexShader: mat.vertexShader, fragmentShader: mat.fragmentShader, side: mat.side, transparent: true })); t.uniforms = mat.uniforms; }
    const b = m.geometry.boundingBox, px = m.position.x, pz = m.position.z, far = Math.hypot(Math.max(Math.abs(px + b.min.x - x), Math.abs(px + b.max.x - x)), Math.max(Math.abs(pz + b.min.z - z), Math.abs(pz + b.max.z - z))) > 800;
    m.material = far ? mat.userData.thin : mat; m.renderOrder = far ? -10 : 850;
  }
  for (const o of scene.children) if (o.isPoints && o.renderOrder === 901) o.renderOrder = -20; // (the stars, before it)
}
