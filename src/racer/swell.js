// The land that heaves under GREEN SWELL (움직이는 땅): three long waves going over it, the sum of them the same for the racers, the crew and everything
// that is drawn (heaved, below, puts it into a material). It is a great meadow's own heaving (leaHeave.js), drawn out for somebody who goes over it forty times as fast
// as on foot. By the race's own clock: the same wave meets you at the same moment every time, and can be learnt. No three.js here.
const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

/** o: { waves: [[long (m), high (m), how long one takes to go by (s), turned (radians)], …], way: [x, z], still: [[x, z, none within, all beyond], …], pull } */
export function createSwell({ waves, way, still, pull }) {
  const W = waves.map(([l, a, t, r]) => { const c = Math.cos(r), s = Math.sin(r), k = TAU / l; return { x: (way[0] * c - way[1] * s) * k, z: (way[0] * s + way[1] * c) * k, a, w: TAU / t }; }), out = { h: 0, up: 0, gx: 0, gz: 0 };
  return {
    /** s: the race's clock (race.js sets it, before anyone moves) */ now: 0, waves: W, still, /** m/s² down a slope of one in one */ pull, high: waves.reduce((a, w) => a + w[1], 0),
    /** at (x, z), soon s from now: h: m above where it lies still, up: how fast it rises, gx, gz: its slope (the same object each time) */
    at(x, z, soon = 0) { let m = 1; for (const [a, b, r0, r1] of still) m *= ease(r0, r1, Math.hypot(x - a, z - b)); out.h = out.up = out.gx = out.gz = 0; if (m <= 0) return out; const t = this.now + soon; for (const q of W) { const p = q.x * x + q.z * z - q.w * t, a = q.a * m, c = Math.cos(p) * a; out.h += Math.sin(p) * a; out.up -= q.w * c; out.gx += q.x * c; out.gz += q.z * c; } return out; },
  };
}
const f = (v) => v.toFixed(7);
/** the same sums for the graphics card: swellAt(p (x, z), out its slope). uSwT: the race's clock */
export const swellGlsl = (S) => `
uniform float uSwT;
float swellAt(vec2 p, out vec2 g){ float m = ${S.still.map(([x, z, a, b]) => `smoothstep(${f(a)}, ${f(b)}, distance(p, vec2(${f(x)}, ${f(z)})))`).join(' * ')}, h = 0.; g = vec2(0.); if (m <= 0.) return 0.; float q, c;
${S.waves.map((w) => `  q = dot(p, vec2(${f(w.x)}, ${f(w.z)})) - mod(${f(w.w)} * uSwT, 6.2831853); c = cos(q) * ${f(w.a)}; h += sin(q) * ${f(w.a)}; g += vec2(${f(w.x)}, ${f(w.z)}) * c;`).join('\n')}
  g *= m; return h * m; }`;
/** into a material whose meshes stand where they are drawn: what it puts at a place goes up and down with the land there. whole: each instance as one (a tree, a stone), and not corner by corner */
export function heaved(mat, S, uT, whole = false) {
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    if (was) was.call(mat, sh, r); sh.uniforms.uSwT = uT; const at = sh.vertexShader.lastIndexOf('}'), i = sh.vertexShader.search(/\bvoid\s+main\s*\(/);
    sh.vertexShader = sh.vertexShader.slice(0, i) + swellGlsl(S) + '\n' + sh.vertexShader.slice(i, at) + `
{ vec3 swV = vec3((gl_Position.x + projectionMatrix[2][0] * gl_Position.w) / projectionMatrix[0][0], (gl_Position.y + projectionMatrix[2][1] * gl_Position.w) / projectionMatrix[1][1], -gl_Position.w);
  vec2 swG, swP = ${whole ? '(modelMatrix * instanceMatrix[3]).xz' : 'cameraPosition.xz + (swV * mat3(viewMatrix)).xz'}; gl_Position += projectionMatrix * vec4(viewMatrix[1].xyz * swellAt(swP, swG), 0.); }
` + sh.vertexShader.slice(at);
  };
  mat.customProgramCacheKey = () => key() + (whole ? '|swell-whole' : '|swell'); return mat;
}
