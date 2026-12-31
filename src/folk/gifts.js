// What the things the people of the land give do in the world, where a number in the game is not enough (rewards.js has
// the numbers): flowers that open where you walk, smoke behind you in the air, a firework, a mask on your face, a glass
// buoy left on the water, a music box while you sit, and what stands before your own house. All of it is drawn and heard
// here only, by you (a firework is told to those near you: main.js). Nothing here is made before it is first needed.
import * as THREE from 'three';
import { makeProp } from './props.js';
import { REWARDS } from './rewards.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const HOME_SEE = 90, HOME_R = 1.2, LANTERN_SEE = 3000, BLOOM_LIFE = 20, BLOOMS = 72, BLOOM_STEP = 0.62, PUFFS = 150, PUFF_LIFE = 9, SPARKS = 130, RISE = 1.15, BURN = 2.7, GRAMO = [11, 17];
export const HOME_PIECES = Object.keys(REWARDS).filter((k) => REWARDS[k].at === 'home');
const PIECE = { chime: 'mychime', nameplate: 'myplate', patchwork: 'mypatch', bear: 'mybear', shelf: 'myshelf', lantern: 'mylamp', gramophone: 'mygramo' };

/** where the pieces stand: on an arc just outside the plot, either side of the way to the door, on dry and even ground.
 *  Always the same place for the same piece. h(x, z): the ground; free(x, z): nothing stands there */
export function homeSpots(home, R, h, free = () => true) {
  const out = {}, y0 = h(home.x, home.z), taken = [];
  const good = (x, z) => { const y = h(x, z); return y > 0.45 && Math.abs(y - y0) < 4 && Math.abs(h(x + 0.8, z) - h(x - 0.8, z)) < 0.9 && Math.abs(h(x, z + 0.8) - h(x, z - 0.8)) < 0.9 && free(x, z) && taken.every((q) => Math.hypot(q.x - x, q.z - z) > 1.5); };
  HOME_PIECES.forEach((id, i) => {
    const side = i % 2 ? 1 : -1, first = 0.3 + 0.24 * (i >> 1);
    for (let j = 0; j < 120; j++) { // (round it, then a step further out, and another)
      const k = j % 40;
      const a = home.face + side * (first + 0.24 * (k >> 1)) * (k % 2 ? -1 : 1), d = R + HOME_R + 1.6 * ((j / 40) | 0), x = home.x + Math.sin(a) * d, z = home.z + Math.cos(a) * d;
      if (Math.abs(Math.atan2(Math.sin(a - home.face), Math.cos(a - home.face))) < 0.2 || !good(x, z)) continue;
      taken.push({ x, z }); out[id] = { x, z, face: a }; return;
    }
  });
  return out;
}

/** a little tune, four bars, over and over: [beat, how long (beats), half steps from A4] */
export const TUNE = [[0, 1, 3], [1, 1, 7], [2, 1, 12], [3, 1.5, 10], [4.5, 0.5, 8], [5, 1, 7], [6, 2, 3], [8, 1, 5], [9, 1, 8], [10, 1, 12], [11, 1.5, 10], [12.5, 0.5, 7], [13, 1, 5], [14, 2, 3],
  [0, 4, -9], [2, 2, -2], [4, 4, -4], [6, 2, 0], [8, 4, -7], [10, 2, 0], [12, 2, -2], [14, 2, -9]];
const BEAT = 0.56, BARS = 16;

/** ctx: scene, P, camera, progress, rewards, homes, fx, sfx, hero, tt, ground(x, z), sea(x, z) the water's height or null,
 *  night() 0..1, wind() 0..1, name(), sitting(), inAir(), riding(), hidden(), stories() how many ended, plotR, tell(what), radio */
export function createGifts(ctx) {
  const { scene, P, camera, progress, rewards, sfx, tt, ground } = ctx, dummy = new THREE.Object3D(), col = new THREE.Color();
  const dots = (n, tex, size, blending) => {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3).fill(-9999), c = new Float32Array(n * 4);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(c, 4).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ size, map: tex, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true, blending })); m.frustumCulled = false; m.renderOrder = 6; scene.add(m);
    return { m, p, c, up() { g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; } };
  };
  let softTex = null; const soft = () => {
    if (softTex) return softTex; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.35, 'rgba(255,255,255,.75)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return (softTex = new THREE.CanvasTexture(c));
  };
  const halo = (color, size) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft(), color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.scale.setScalar(size); s.renderOrder = 6; return s; };

  /* ---------- flowers where you walk ---------- */
  let blooms = null; const bed = []; let last = null, nextBloom = 0, foot = 1;
  function bloomStep(dt) {
    const on = rewards.on('flowerpouch') && !ctx.hidden(); if (!on && !bed.length) return;
    if (!blooms) { const m = makeProp('bloom'); blooms = new THREE.InstancedMesh(m.geometry, m.material.clone(), BLOOMS); /* (a material of its own: the folding chair and all their things wear that one, drawn one by one; shared between the two ways of drawing it went back and forth every frame, and on somebody's phone the chair was not there) */ blooms.frustumCulled = false; blooms.count = 0; blooms.setColorAt(0, col.setHex(0xffffff)); scene.add(blooms); }
    if (on && P.grounded && !P.swim && !ctx.riding()) {
      if (!last) last = { x: P.x, z: P.z };
      const d = Math.hypot(P.x - last.x, P.z - last.z);
      if (d > 6) last = { x: P.x, z: P.z }; else if (d > BLOOM_STEP) {
        foot = -foot; const a = Math.atan2(P.x - last.x, P.z - last.z), o = foot * (0.16 + 0.2 * Math.random()), x = P.x + Math.cos(a) * o, z = P.z - Math.sin(a) * o; last = { x: P.x, z: P.z };
        if (Math.abs(ground(x, z) - P.y) < 0.5) bed[nextBloom] = { x, y: ground(x, z), z, t: 0, r: Math.random() * TAU, s: 0.85 + 0.6 * Math.random(), c: [0xf6f2ea, 0xffd75e, 0xf59ac4, 0xb99cf0, 0xff9a7a][(Math.random() * 5) | 0] }; nextBloom = (nextBloom + 1) % BLOOMS;
      }
    }
    let n = 0;
    for (let i = 0; i < bed.length; i++) {
      const b = bed[i]; if (!b) continue; b.t += dt; if (b.t > BLOOM_LIFE) { bed[i] = undefined; continue; }
      const k = Math.min(1, b.t / 0.5), up = (k < 1 ? 1 - (1 - k) ** 3 * (1 + 1.2 * k) : 1) * clamp((BLOOM_LIFE - b.t) / 1.5, 0, 1);
      dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(0.08 * Math.sin(b.t * 1.7 + b.r), b.r, 0.08 * Math.cos(b.t * 1.3 + b.r)); dummy.scale.setScalar(Math.max(0.001, up * b.s)); dummy.updateMatrix(); blooms.setMatrixAt(n, dummy.matrix); blooms.setColorAt(n, col.setHex(b.c)); n++;
    }
    blooms.count = n; blooms.visible = n > 0; blooms.instanceMatrix.needsUpdate = true; if (blooms.instanceColor) blooms.instanceColor.needsUpdate = true; if (!n && !on) bed.length = 0;
  }

  /* ---------- smoke behind you in the air ---------- */
  let trail = null, puffs = [], puffAt = 0, since = 0, hue = 0;
  const SMOKE = [[0.95, 0.5, 0.2], [0.9, 0.3, 0.5], [0.45, 0.4, 0.85], [0.25, 0.65, 0.85]];
  function smokeStep(dt) {
    const on = rewards.on('smoke') && ctx.inAir(); if (!on && !puffs.length) { if (trail) trail.m.visible = false; return; }
    if (!trail) trail = dots(PUFFS, soft(), 3.2, THREE.NormalBlending); trail.m.visible = true;
    if (on) { since += Math.hypot(P.vx, P.vy || 0, P.vz) * dt; hue += dt * 0.12; const gap = 1.1; let k = 0; while (since > gap && k++ < 6) { since -= gap; const b = since / Math.max(0.1, Math.hypot(P.vx, P.vy || 0, P.vz)); puffs.push({ i: puffAt, x: P.x - P.vx * b + (Math.random() - 0.5) * 0.3, y: P.y + 0.9 - (P.vy || 0) * b, z: P.z - P.vz * b + (Math.random() - 0.5) * 0.3, t: 0, c: SMOKE[(hue | 0) % 4], d: SMOKE[((hue | 0) + 1) % 4], u: hue % 1 }); puffAt = (puffAt + 1) % PUFFS; } }
    const { p, c } = trail; if (puffs.length > PUFFS) puffs = puffs.slice(-PUFFS);
    puffs = puffs.filter((q) => { q.t += dt; const a = clamp(q.t / 0.25, 0, 1) * clamp(1 - q.t / PUFF_LIFE, 0, 1) * 0.55, i = q.i; if (q.t >= PUFF_LIFE) { c[i * 4 + 3] = 0; p[i * 3 + 1] = -9999; return false; }
      p[i * 3] = q.x + 0.25 * q.t; p[i * 3 + 1] = q.y - 0.05 * q.t; p[i * 3 + 2] = q.z + 0.1 * q.t; for (let k = 0; k < 3; k++) c[i * 4 + k] = q.c[k] + (q.d[k] - q.c[k]) * q.u; c[i * 4 + 3] = a; return true; });
    trail.up();
  }

  /* ---------- a firework ---------- */
  const shows = []; let sky = null;
  const boom = (d, loud) => sfx.make((ac, out) => {
    const t = ac.currentTime + Math.min(1.2, d / 340), g = ac.createGain(), o = ac.createOscillator(), n = ac.createBufferSource(), b = ac.createBuffer(1, ac.sampleRate * 0.9, ac.sampleRate), q = b.getChannelData(0), lp = ac.createBiquadFilter(), v = loud / (1 + d / 60);
    for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.exp(-i / ac.sampleRate * 6); n.buffer = b; lp.type = 'lowpass'; lp.frequency.setValueAtTime(1800, t); lp.frequency.exponentialRampToValueAtTime(260, t + 0.6);
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.35); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
    o.connect(g); n.connect(lp).connect(g); g.connect(out); o.start(t); n.start(t); o.stop(t + 0.9); n.stop(t + 0.9); o.onended = () => { o.disconnect(); n.disconnect(); lp.disconnect(); g.disconnect(); };
  });
  const FIRE = [[1, 0.72, 0.25], [1, 0.35, 0.55], [0.4, 0.75, 1], [0.55, 1, 0.5], [0.8, 0.55, 1]];
  /** from (x, y, z) up into the sky; star: it opens as a star */
  function firework(x, y, z, { star = false, high = 34 + Math.random() * 10 } = {}) {
    if (!sky) sky = dots(SPARKS * 4, soft(), 1.15, THREE.AdditiveBlending);
    const free = [0, 1, 2, 3].find((k) => !shows.some((s) => s.slot === k)); if (free === undefined) return false;
    const c = FIRE[(Math.random() * 5) | 0], c2 = FIRE[(Math.random() * 5) | 0], v = [], tilt = Math.atan2(camera.position.x - x, camera.position.z - z);
    for (let i = 0; i < SPARKS; i++) {
      if (star) { const a = (i / SPARKS) * TAU, k = (a / TAU * 10) % 2, r = (k < 1 ? 1 - 0.55 * k : 0.45 + 0.55 * (k - 1)) * 9 * (i % 3 ? 1 : 0.6), lx = Math.sin(a) * r, ly = Math.cos(a) * r; v.push(lx * Math.cos(tilt), ly, -lx * Math.sin(tilt)); } else { const u = Math.random() * 2 - 1, a = Math.random() * TAU, q = Math.sqrt(1 - u * u), r = 9.5 * (0.72 + 0.28 * Math.random()); v.push(Math.cos(a) * q * r, u * r, Math.sin(a) * q * r); }
    }
    shows.push({ slot: free, x, y, z, high, v, c, c2, t: 0, bang: false }); sfx.play('fishCast', { vol: 0.5, rate: 0.7, at: { x, z } }); return true;
  }
  function fireStep(dt) {
    if (!sky) return; sky.m.visible = shows.length > 0; if (!shows.length) return; const { p, c } = sky;
    for (const s of [...shows]) {
      s.t += dt; const o = s.slot * SPARKS, u = Math.min(1, s.t / RISE), top = s.y + s.high * (1 - (1 - u) ** 2);
      if (s.t < RISE) { for (let i = 0; i < SPARKS; i++) { const k = o + i, b = i * 0.012; p[k * 3] = s.x + 0.1 * Math.sin(i * 7 + s.t * 20) * b; p[k * 3 + 1] = i < 40 ? top - i * 0.09 : -9999; p[k * 3 + 2] = s.z; c.set([1, 0.8, 0.45, i < 40 ? 0.8 - i * 0.019 : 0], k * 4); } continue; }
      if (!s.bang) { s.bang = true; boom(Math.hypot(s.x - P.x, s.z - P.z, s.high), 1); }
      const t = s.t - RISE, sp = (1 - Math.exp(-2.6 * t)) / 1.5, fade = clamp(1 - t / BURN, 0, 1);
      for (let i = 0; i < SPARKS; i++) { const k = o + i, q = i % 4 ? s.c : s.c2, tw = t > 1.1 ? 0.45 + 0.55 * Math.sin(i * 12.9 + t * 26) : 1; p[k * 3] = s.x + s.v[i * 3] * sp; p[k * 3 + 1] = s.y + s.high + s.v[i * 3 + 1] * sp - 1.5 * t * t; p[k * 3 + 2] = s.z + s.v[i * 3 + 2] * sp; const w = Math.max(0, 1 - t * 3); c.set([q[0] + (1 - q[0]) * w, q[1] + (1 - q[1]) * w, q[2] + (1 - q[2]) * w, fade * tw], k * 4); }
      if (t > BURN) { for (let i = 0; i < SPARKS; i++) p[(o + i) * 3 + 1] = -9999; shows.splice(shows.indexOf(s), 1); }
    }
    sky.up();
  }

  /* ---------- the mask ---------- */
  const FACE = Object.fromEntries(Object.keys(REWARDS).filter((k) => REWARDS[k].at === 'face').map((k) => [k, REWARDS[k].beast ? 'mask_' + REWARDS[k].beast : 'wornmask'])), made = {};
  let eyes = null, worn = '';
  function maskStep() {
    const on = P.dive ? '' : Object.keys(FACE).find((k) => rewards.on(k)) || ''; if (on !== worn && ctx.hero.headgear) {
      worn = on; if (on && !made[on]) { const m = makeProp(FACE[on]), mask = made[on] = new THREE.Group(); m.position.set(0, 1.0, 0.128); mask.add(m); mask.userData.eyes = [-1, 1].map((k) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 8).scale(1.25, 0.62, 0.5), new THREE.MeshBasicMaterial({ color: 0x1c1612 })); e.position.set(k * 0.062, 1.03, 0.2); e.rotation.z = k * 0.3; mask.add(e); return e; }); }
      ctx.hero.headgear(on ? made[on] : null); eyes = on ? made[on].userData.eyes : null;
    }
    if (worn && eyes) { const n = clamp(ctx.night() * 1.3 - 0.15, 0, 1); for (const e of eyes) e.material.color.setRGB(0.012 + 1.0 * n, 0.008 + 0.72 * n, 0.006 + 0.2 * n); }
  }

  /* ---------- the buoy ---------- */
  let buoy = null;
  function buoyStep(t) {
    const at = rewards.buoy, near = at && Math.hypot(at[0] - P.x, at[1] - P.z) < 900 && !ctx.hidden();
    if (!near) { if (buoy) buoy.visible = false; return; }
    if (!buoy) { buoy = new THREE.Group(); const g = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), new THREE.MeshLambertMaterial({ color: 0x7fd0d4, emissive: 0x2a8a90, emissiveIntensity: 0, transparent: true, opacity: 0.82 })); buoy.add(g); for (const r of [0, 1.05, 2.1]) { const q = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.018, 6, 28), new THREE.MeshLambertMaterial({ color: 0xc9a36a })); q.rotation.y = r; buoy.add(q); } buoy.userData = { g, h: halo(0x8ff0f0, 5) }; buoy.add(buoy.userData.h); scene.add(buoy); }
    const n = ctx.night(), y = ctx.sea(at[0], at[1]); buoy.visible = true; buoy.position.set(at[0], (y ?? 0) + 0.12, at[1]); buoy.rotation.set(0.14 * Math.sin(t * 1.1), t * 0.08, 0.14 * Math.cos(t * 0.9)); buoy.userData.g.material.emissiveIntensity = 1.3 * n; const d = camera.position.distanceTo(buoy.position); buoy.userData.h.material.opacity = 0.7 * n; buoy.userData.h.scale.setScalar(Math.max(5, d * 0.03));
  }
  function leaveBuoy() {
    const f = { x: P.x + Math.sin(P.face) * 1.6, z: P.z + Math.cos(P.face) * 1.6 }, y = ctx.sea(f.x, f.z);
    if (y === null) { progress.toast('Glass Buoy', tt('Not here'), tt('Go out on the water first')); return false; }
    rewards.set('buoy', [f.x, f.z]); progress.toast('Glass Buoy', tt('Left on the water'), tt('The map shows it from now on')); return true;
  }

  /* ---------- the music box ---------- */
  let tuneT = 0, tuneOut = null, satFor = 0;
  function tuneStep(dt) {
    const on = rewards.on('musicbox') && ctx.sitting(); satFor = on ? satFor + dt : 0;
    if (!on) { if (tuneOut) { tuneOut(); tuneOut = null; } tuneT = 0; return; }
    if (satFor < 1.2 || (tuneT -= dt) > 0) return;
    tuneT = BARS * BEAT; tuneOut = null;
    sfx.make((ac, out) => {
      const bus = ac.createGain(), t0 = ac.currentTime + 0.05; bus.gain.value = 0.16; bus.connect(out);
      for (const [b, l, k] of TUNE) for (const [m, v] of [[1, 1], [3.01, 0.22], [5.4, 0.07]]) { const o = ac.createOscillator(), g = ac.createGain(), t = t0 + b * BEAT; o.type = 'sine'; o.frequency.value = 440 * 2 ** ((k + 12) / 12) * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * (k < 0 ? 0.6 : 1), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + Math.max(0.8, l * BEAT * 1.7) / (m > 1 ? 2 : 1)); o.connect(g).connect(bus); o.start(t); o.stop(t + Math.max(0.85, l * BEAT * 1.75)); }
      setTimeout(() => { try { bus.disconnect(); } catch { /* gone */ } }, (BARS * BEAT + 3) * 1000);
      tuneOut = () => { bus.gain.setTargetAtTime(0, ac.currentTime, 0.12); };
    });
  }

  /* ---------- before your house ---------- */
  const yard = new Map(); let spots = null, spotsOf = '', look = 0, lightK = 0, chimeT = 1, playing = false, waved = 0;
  const label = (text) => { const c = document.createElement('canvas'); c.width = 512; c.height = 176; const g = c.getContext('2d'); g.fillStyle = '#4a2f18'; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 96; do { g.font = `700 ${s}px "Gowun Batang", "Noto Serif KR", serif`; s -= 6; } while (g.measureText(text).width > 460 && s > 30); g.fillText(text, 256, 92); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  function raise(id, p) {
    const g = new THREE.Group(), y = ground(p.x, p.z), m = makeProp(PIECE[id]); g.position.set(p.x, y, p.z); g.rotation.y = p.face; g.add(m); const o = { id, g, p, y };
    if (id === 'nameplate') { const n = String(ctx.name() || '').slice(0, 24); o.name = n; const q = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.32), new THREE.MeshLambertMaterial({ map: label(n), transparent: true })); q.position.set(0, 1.12, 0.048); g.add(q); }
    if (id === 'chime') { o.pipes = makeProp('chime'); o.pipes.scale.setScalar(1.7); o.pipes.position.set(0.44, 1.86, 0); g.add(o.pipes); }
    if (id === 'patchwork') { o.light = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.2, 5, 4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: patches(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 })); o.light.position.set(0, 0.03, 1.2); g.add(o.light); }
    if (id === 'shelf') { const n = Math.min(24, ctx.stories()); o.books = n; const cols = [0xc84a4a, 0x2aa8c8, 0xe8c04a, 0x5fb48a, 0x8a5ab0, 0xe8762c, 0x4a6a9a, 0xb98652]; for (let i = 0; i < n; i++) { const h = 0.25 + 0.05 * ((i * 7) % 4), b = new THREE.Mesh(new THREE.BoxGeometry(0.062, h, 0.2), new THREE.MeshLambertMaterial({ color: cols[i % 8] })); b.position.set(-0.43 + (i % 12) * 0.078, (i < 12 ? 0.58 : 0.145) + h / 2, 0.02); g.add(b); } }
    if (id === 'lantern') { o.halo = halo(0xffb860, 3); o.halo.position.set(0.48, 2.08, 0); g.add(o.halo); }
    g.traverse((q) => { if (q.isMesh && !q.material.transparent) q.castShadow = true; }); scene.add(g); return o;
  }
  let patchTex = null; const patches = () => { if (patchTex) return patchTex; const c = document.createElement('canvas'); c.width = 160; c.height = 128; const g = c.getContext('2d'), K = ['#d8487a', '#e8c04a', '#4a9ad0', '#5fb48a', '#8a5ab0', '#e8762c']; for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) { g.fillStyle = K[(((y * 5 + x) * 3) + y) % 6]; g.fillRect(x * 32 + 2, y * 32 + 2, 28, 28); } patchTex = new THREE.CanvasTexture(c); patchTex.colorSpace = THREE.SRGBColorSpace; return patchTex; };
  const lower = (o) => { scene.remove(o.g); o.g.traverse((q) => { if (q.isMesh && !q.userData.shared && q.material && q.material.map && q.material.map !== patchTex) { q.material.map.dispose(); q.material.dispose(); } }); };
  function yardStep(dt, t) {
    const home = ctx.house();
    if ((look -= dt) <= 0) {
      look = 0.6; const d = home ? Math.hypot(home.x - P.x, home.z - P.z) : Infinity, show = home && !ctx.hidden();
      const key = home ? `${home.x.toFixed(1)},${home.z.toFixed(1)},${home.face.toFixed(2)}` : ''; if (key !== spotsOf) { for (const o of yard.values()) lower(o); yard.clear(); spotsOf = key; spots = null; }
      if (show && !spots && (d < HOME_SEE || (rewards.on('lantern') && d < LANTERN_SEE))) spots = homeSpots(home, ctx.plotR, ground, ctx.free);
      for (const id of HOME_PIECES) {
        const see = id === 'lantern' ? (ctx.night() > 0.05 ? LANTERN_SEE : HOME_SEE) : HOME_SEE, want = show && spots && spots[id] && rewards.on(id) && d < see, o = yard.get(id);
        if (want && !o) { yard.set(id, raise(id, spots[id])); if (ctx.clear) ctx.clear(spots[id].x, spots[id].z); } else if (o && !want) { lower(o); yard.delete(id); } else if (o && ((id === 'shelf' && o.books !== Math.min(24, ctx.stories())) || (id === 'nameplate' && o.name !== String(ctx.name() || '').slice(0, 24)))) { lower(o); yard.delete(id); }
      }
      const gr = yard.get('gramophone'), gd = gr ? Math.hypot(gr.p.x - P.x, gr.p.z - P.z) : Infinity;
      if (!playing && gd < GRAMO[0] && !ctx.riding() && !ctx.radio.on) { playing = true; ctx.radio.rideOn(); } else if (playing && gd > GRAMO[1]) { playing = false; if (!ctx.riding()) ctx.radio.rideOff(); }
    }
    if (!yard.size) return;
    const n = ctx.night(), w = ctx.wind();
    const L = yard.get('lantern'); if (L) { lightK += ((n > 0.12 ? 1 : 0) - lightK) * Math.min(1, dt * 1.5); const d = Math.hypot(camera.position.x - L.p.x, camera.position.z - L.p.z); L.halo.material.opacity = lightK * (0.75 + 0.06 * Math.sin(t * 3.1)); L.halo.scale.setScalar(Math.max(2.6, d * 0.022)); }
    const Q = yard.get('patchwork'); if (Q) Q.light.material.opacity = 0.42 * clamp(1 - n * 2.2, 0, 1);
    const C = yard.get('chime'); if (C) {
      C.pipes.rotation.z = (0.03 + 0.16 * w) * Math.sin(t * (1.7 + w)); C.pipes.rotation.x = (0.02 + 0.1 * w) * Math.sin(t * 1.3 + 1);
      if ((chimeT -= dt) <= 0) { chimeT = (0.35 + Math.random() * 2.2) / (0.35 + 1.6 * w); const d = Math.hypot(C.p.x - P.x, C.p.z - P.z), v = (0.05 + 0.16 * w) * clamp(1 - d / 30, 0, 1) ** 2; if (v > 0.002) ring(v); }
    }
    const B = yard.get('bear'); if (B) { const d = Math.hypot(B.p.x - P.x, B.p.z - P.z); if (d < 6 && waved <= 0) waved = 2.4; waved = d > 14 ? 0 : waved > 0.01 ? waved - dt : 0.005; B.g.rotation.z = waved > 0.02 ? 0.12 * Math.sin(waved * 9) * Math.min(1, waved) : 0; B.g.rotation.y = d < 14 ? B.p.face + clamp(Math.atan2(Math.sin(Math.atan2(P.x - B.p.x, P.z - B.p.z) - B.p.face), Math.cos(Math.atan2(P.x - B.p.x, P.z - B.p.z) - B.p.face)), -1.1, 1.1) : B.p.face; }
  }
  const ring = (v) => sfx.make((ac, out) => { const t = ac.currentTime + 0.01, f = [1046.5, 1174.7, 1396.9, 1568, 1760][(Math.random() * 5) | 0]; for (const [m, a, l] of [[1, 1, 2.4], [2.76, 0.4, 1.2], [5.4, 0.14, 0.5]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0003, t + l); o.connect(g).connect(out); o.start(t); o.stop(t + l + 0.05); o.onended = () => { o.disconnect(); g.disconnect(); }; } });

  let clock = 0;
  return {
    firework, leaveBuoy,
    /** one of yours, up from before you */
    sendUp() { const x = P.x + Math.sin(P.face) * 3, z = P.z + Math.cos(P.face) * 3, y = P.y; if (!firework(x, y, z)) return false; if (ctx.tell) ctx.tell({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, z: Math.round(z * 10) / 10 }); return true; },
    update(dt) { clock += dt; bloomStep(dt); smokeStep(dt); fireStep(dt); maskStep(); buoyStep(clock); tuneStep(dt); yardStep(dt, clock); },
    /** the solid ones, for the walker */
    colliders(x, z, R, out) { for (const o of yard.values()) if (Math.abs(o.p.x - x) < R + 1 && Math.abs(o.p.z - z) < R + 1) out.push({ x: o.p.x, z: o.p.z, r: { shelf: 0.42, gramophone: 0.26, bear: 0.22 }[o.id] || 0.1, top: o.y + 1.2 }); return out; },
    debug: { yard, shows, get blooms() { return blooms; }, get puffs() { return puffs; } },
  };
}
