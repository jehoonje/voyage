// The hangar (격납고): where the twenty stand, one at a time, on a round of light before a great window onto the desert. A scene
// of its own, drawn in the world's place while a craft is being chosen.
import * as THREE from 'three';
import { buildCraft } from './craft.js';
import { SHIPS } from './ships.js';

const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, ease = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const SKY = /* glsl */ `varying vec2 vU; uniform float uT; uniform vec3 uHue;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){ vec2 p = vU * 2. - 1.; float r = length(p); if (r > 1.) discard;
  vec3 c = mix(vec3(.86, .5, .84), vec3(.16, .1, .46), smoothstep(-.5, .75, p.y)); c += vec3(.5, .3, .4) * exp(-pow((p.y + .3) * 5., 2.));
  c += step(.9965, h(floor(p * 150.))) * smoothstep(-.1, .7, p.y) * (.4 + .6 * sin(uT * 2. + p.x * 90.));
  vec2 q = p - vec2(.34, .1); float R = .27, d = length(q); vec2 e = mat2(.94, -.34, .34, .94) * q; float ring = length(e * vec2(1., 4.6)); // a ringed world
  float band = smoothstep(.34, .36, ring) * smoothstep(.58, .55, ring) * (.55 + .45 * sin(ring * 120.)) * (1. - .6 * smoothstep(.45, .46, ring) * smoothstep(.478, .465, ring));
  if (d < R) { vec3 s = normalize(vec3(q / R, sqrt(max(0., 1. - d * d / R / R)))); float l = max(0., dot(s, normalize(vec3(-.6, .55, .4)))); vec3 w = mix(vec3(.3, .2, .62), vec3(.98, .76, .92), n(vec2(s.x * 1.5, s.y * 9. + n(s.xy * 3.) * 1.4))); c = mix(c, w * (.12 + 1.15 * l), .93); }
  if (!(d < R && e.y > 0.)) c = mix(c, vec3(.95, .82, 1.) * 1.05, band * .75);
  float d1 = -.34 + .07 * sin(p.x * 3.1 + 1.) + .03 * sin(p.x * 8.), d2 = -.5 + .08 * sin(p.x * 2.3 + 3.4) + .025 * sin(p.x * 11.);
  c = mix(c, vec3(.2, .15, .48), smoothstep(d1 + .006, d1 - .006, p.y)); c = mix(c, vec3(.075, .06, .24), smoothstep(d2 + .006, d2 - .006, p.y));
  c *= 1. - .35 * smoothstep(.86, 1., r); gl_FragColor = vec4(c * 1.05, 1.); }`;
const FLOOR = /* glsl */ `varying vec3 vW; uniform float uT; uniform vec3 uHue, uHue2;
float line(float d, float w){ return smoothstep(w, 0., abs(d)); }
void main(){ float r = length(vW.xz), a = atan(vW.x, vW.z), fw = fwidth(r) * 1.4; vec3 c = vec3(.016, .014, .04) * (1. + .5 * smoothstep(9., 2., r));
  c += uHue * (line(r - 3.1, .035 + fw) * 1.5 + line(r - 3.42, .012 + fw) * .7); // the round it stands on
  float seg = step(.5, fract(a / 6.28318 * 48.)); c += uHue2 * line(r - 3.75, .05 + fw) * seg * .6; float p = fract(r * .11 - uT * .22); c += uHue * exp(-pow((p - .5) * 26., 2.)) * smoothstep(13., 3.5, r) * .22 * step(3.1, r);
  float ray = pow(abs(sin(a * 6.)), 60.) * smoothstep(3.9, 5., r) * smoothstep(13., 6., r); c += uHue * ray * .3; c += uHue * .1 * exp(-r * r * .12);
  c *= smoothstep(26., 8., r); gl_FragColor = vec4(c, 1.); }`;

/** riders: who sits in them (riders.js); mine(i): is that one's own craft */
export function createHangar(kit, riders = null, mine = () => false) {
  const scene = new THREE.Scene(); scene.name = 'hangar'; scene.background = new THREE.Color(0x06050f); scene.fog = new THREE.Fog(0x0a0820, 14, 46);
  const cam = new THREE.PerspectiveCamera(38, 2, 0.1, 120), U = { uT: kit.T, uHue: { value: new THREE.Color(0x8ff7e6) }, uHue2: { value: new THREE.Color(0xb9a5ff) } }, hue = new THREE.Color(), hue2 = new THREE.Color();
  const mat = (f) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: f, fog: false });
  const win = new THREE.Mesh(new THREE.CircleGeometry(8.6, 72), mat(SKY)); win.position.set(1.5, 4.6, -15); scene.add(win);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(70, 70).rotateX(-Math.PI / 2), mat(FLOOR)); floor.position.y = -1.55; scene.add(floor);
  const wall = new THREE.MeshStandardMaterial({ color: 0x15132e, metalness: 0.7, roughness: 0.42, envMap: kit.env, envMapIntensity: 0.55 });
  { const frame = new THREE.Mesh(new THREE.TorusGeometry(8.9, 0.55, 14, 80), wall); frame.position.copy(win.position); scene.add(frame); const lip = new THREE.Mesh(new THREE.TorusGeometry(8.55, 0.05, 8, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xb9a5ff).multiplyScalar(1.5) })); lip.position.copy(win.position); lip.position.z += 0.4; scene.add(lip);
    const back = new THREE.Mesh(new THREE.RingGeometry(8.9, 40, 64), wall); back.position.copy(win.position); back.position.z -= 0.2; scene.add(back); }
  // the ribs of the hall, each with a line of light in it
  const rib = new THREE.InstancedMesh(new THREE.TorusGeometry(12.5, 0.42, 8, 48, Math.PI), wall, 6), strip = new THREE.InstancedMesh(new THREE.TorusGeometry(12.0, 0.035, 6, 64, Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6f7cff).multiplyScalar(1.4) }), 6), M = new THREE.Matrix4(); for (let i = 0; i < 6; i++) { M.makeTranslation(1, -2.2, -13 + i * 4.6); rib.setMatrixAt(i, M); strip.setMatrixAt(i, M); } scene.add(rib, strip);
  scene.add(new THREE.HemisphereLight(0xa99cf6, 0x2a2060, 2.4)); const key = new THREE.DirectionalLight(0xfff0fa, 6.2); key.position.set(-5, 7, 6); const back = new THREE.DirectionalLight(0xffc4ec, 3.4); back.position.set(4, 5, -9); const rimL = new THREE.PointLight(0xffffff, 30, 14, 1.6); rimL.position.set(-3, 0.3, -2.4); scene.add(key, back, rimL);
  // motes hanging in the light
  { const n = 260, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 22; p[i * 3 + 1] = Math.random() * 8 - 1.5; p[i * 3 + 2] = (Math.random() - 0.5) * 20; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfc4ff, size: 0.028, transparent: true, opacity: 0.55, depthWrite: false })); scene.add(m); win.userData.motes = m; }
  const made = new Map(), st = { t: 0, v: 0.12, boost: 0, steer: 0, drift: 0, trick: 0 }; let cur = -1, last = -1, was = null, turn = 0.6, t = 0, since = 9, dir = 1, spin = 0;
  const get = (i) => { if (!made.has(i)) made.set(i, buildCraft(SHIPS[i], kit, { doll: SHIPS[i].hue[0], shadow: false })); return made.get(i); };
  return {
    scene, cam, get, made,
    show(i, d = 1) { if (i === cur) return; if (was) { scene.remove(was.g); if (riders) for (const r of [mine(last) ? riders.me : riders.get(last)]) r.char.root.visible = false; } was = cur >= 0 ? get(cur) : null; last = cur; cur = i; const c = get(i); scene.add(c.g); since = 0; dir = d; t = 0; hue.set(SHIPS[i].hue[0]); hue2.set(SHIPS[i].hue[1]); },
    /** nobody left in the seats: it is not looked at */
    rest() { if (riders) riders.up(); },
    /** turned by hand */
    push(dx) { spin = dx; turn += dx; },
    /** at: where across the screen it stands (−1 … 1); near: how close the eye */
    update(dt, aspect, at = -0.05) {
      kit.T.value += dt; t += dt; since += dt; spin *= Math.exp(-dt * 3); turn += dt * 0.32 + spin * dt * 4; U.uHue.value.lerp(hue, Math.min(1, dt * 5)); U.uHue2.value.lerp(hue2, Math.min(1, dt * 5)); rimL.color.copy(U.uHue.value);
      const c = get(cur), cyc = t % 6.2; st.trick = cyc > 1.4 && cyc < 3.6 ? (cyc - 1.4) / 2.2 : 0; st.boost = cyc > 4.1 && cyc < 5.4 ? ease(Math.min((cyc - 4.1) * 3, (5.4 - cyc) * 3)) : 0; st.v = 0.14 + 0.5 * st.boost + 0.25 * Math.sin(st.trick * Math.PI); st.steer = Math.sin(t * 0.8) * 0.35; st.drift = Math.sin(st.trick * Math.PI);
      const k = ease(since / 0.42); c.g.position.set((1 - k) * 9 * dir, 0.15 + Math.sin(t * 1.5) * 0.06, 0); c.g.rotation.set(0, turn + (1 - k) * 1.2 * dir, (1 - k) * -0.5 * dir, 'YXZ'); c.g.scale.setScalar(mix(0.9, 1, k)); c.update(dt, st);
      if (riders) { const who = (i) => (mine(i) ? riders.me : riders.get(i)), now = performance.now(), r = who(cur); scene.updateMatrixWorld(); c.rider.visible = !riders.sit(r, c.chair, scene, dt, now, st.steer, true); if (was && last >= 0) { const o = who(last); was.rider.visible = o !== r && !riders.sit(o, was.chair, scene, dt, now, 0, true); } }
      if (was) { was.g.position.x = -k * 11 * dir; was.g.rotation.z = k * 0.4 * dir; if (k >= 1) { scene.remove(was.g); was = null; const o = riders && (mine(last) ? riders.me : riders.get(last)), r = riders && (mine(cur) ? riders.me : riders.get(cur)); if (o && o !== r) o.char.root.visible = false; } }
      const far = aspect > 1.9 ? 7.9 : 8.8, yaw = Math.sin(t * 0.13) * 0.1 - 0.12; cam.aspect = aspect; cam.position.set(Math.sin(yaw) * far, 1.75 + Math.sin(t * 0.21) * 0.12, Math.cos(yaw) * far); cam.lookAt(0, 0.55, 0); cam.setViewOffset(1000 * aspect, 1000, -at * 500 * aspect, 40, 1000 * aspect, 1000); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      const m = win.userData.motes; m.rotation.y += dt * 0.01;
    },
    get turn() { return turn; }, set turn(v) { turn = v; },
    dispose() { if (riders) riders.up(); for (const c of made.values()) c.dispose(); made.clear(); scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); },
  };
}
void TAU;
