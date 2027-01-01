// The passage (렌즈를 지나는 길): what happens round a lens once it is called to. It listens to the calls (gate.js), lights
// the lens and says a word when it answers, then takes you: lifts you off the ground, draws you in backwards, your
// face to the camera, faster and faster until you are gone into it, and the camera in after you, until the lens is all
// there is to see; there it goes off like a flashbang, and in that white the two worlds change places; and it spits you
// out on the other side, over and over along the ground.
//
// It owns nothing of either world. main.js tells it which lens is before you, lets it move P and the camera while it
// is on (`on`), and swaps the worlds when asked (swap). The flash is one white sheet in the page (#warp), faded by
// the browser alone, so it goes smoothly even while the next world is being put together.
import { SCALE } from '../character/character.js';
import * as THREE from 'three';
import { createGate, createPull, createPlunge, createLanding, flashAt, FLASHES, NEAR, OUT_T, PLUNGE_T, plungeEye } from './gate.js';
import { sfx } from '../sfx.js';
import { sstep, clamp } from '../noise.js';

const FALL_LEAN = 1.38; // rad: how far forward the falling clip already lies (character/grappleClips.js grFall)
const WARP_MIN = 0.45, WARP_MAX = 14; // s behind the light, at the least and at the most
const FLASH_IN = 0.05; // s: from nothing to all white (style.css #warp.on)
/** head tucked in, knees up, arms round them: how one goes over and over */
export const TUCK = { drop: -0.1, lean: 0.85, twist: 0, legL: -1.75, legR: -1.6, kneeL: 2.1, kneeR: 1.95, armLX: -1.0, armRX: -1.15, armLZ: 0.1, armRZ: -0.1, elbowL: -1.5, elbowR: -1.4, headX: 0.5 };

/* ---------- the sounds, made here ---------- */
const voice = {
  /** glass touched: the lens' answer, k how strongly */
  ring(k = 1, up = 0) {
    sfx.make((ctx, out) => {
      const t = ctx.currentTime, g = ctx.createGain(); g.gain.value = 0.5 * k; g.connect(out);
      [523.25, 783.99, 1174.66, 1567.98].forEach((f, i) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = 'sine'; o.frequency.value = f * 2 ** (up / 12) * (1 + (i - 1.5) * 0.0016); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.34 / (i + 1), t + 0.012 + i * 0.02); a.gain.exponentialRampToValueAtTime(0.0004, t + 2.4 - i * 0.25); o.connect(a).connect(g); o.start(t); o.stop(t + 2.5); });
    });
  },
  /** the pull: a low note climbing all the way, air rushing in over it; secs long */
  pull(secs) {
    sfx.make((ctx, out) => {
      const t = ctx.currentTime, g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 1.6); g.gain.exponentialRampToValueAtTime(1.5, t + secs); g.gain.exponentialRampToValueAtTime(0.0005, t + secs + 1.2); g.connect(out);
      for (const [m, type, a] of [[1, 'sine', 0.8], [1.5, 'triangle', 0.2], [2.01, 'sine', 0.24]]) { const o = ctx.createOscillator(), q = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(42 * m, t); o.frequency.linearRampToValueAtTime(58 * m, t + secs * 0.6); o.frequency.exponentialRampToValueAtTime(230 * m, t + secs); q.gain.value = a; o.connect(q).connect(g); o.start(t); o.stop(t + secs + 1.3); }
      const n = ctx.createBufferSource(), b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const f = ctx.createBiquadFilter(), w = ctx.createGain(); f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(180, t); f.frequency.exponentialRampToValueAtTime(420, t + secs * 0.6); f.frequency.exponentialRampToValueAtTime(3400, t + secs);
      w.gain.setValueAtTime(0.02, t); w.gain.linearRampToValueAtTime(0.3, t + secs * 0.7); w.gain.linearRampToValueAtTime(1.1, t + secs); n.buffer = b; n.loop = true; n.connect(f).connect(w).connect(g); n.start(t); n.stop(t + secs + 1.3);
    });
  },
  /** the flash: a crack that takes the hearing with it, and the ringing it leaves */
  bang() {
    sfx.make((ctx, out) => {
      const t = ctx.currentTime, n = ctx.createBufferSource(), b = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.07));
      const g = ctx.createGain(); g.gain.value = 1.5; n.buffer = b; n.connect(g).connect(out); n.start(t);
      for (const [f, a] of [[3520, 0.12], [5274, 0.045]]) { const o = ctx.createOscillator(), q = ctx.createGain(); o.frequency.value = f; q.gain.setValueAtTime(0, t); q.gain.linearRampToValueAtTime(a, t + 0.06); q.gain.setTargetAtTime(0, t + 0.5, 0.7); o.connect(q).connect(out); o.start(t); o.stop(t + 4); }
    });
  },
  /** through the skin: a deep wet drop, and a long bright breath after it */
  through() {
    sfx.make((ctx, out) => {
      const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.7); g.gain.setValueAtTime(1.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1); o.connect(g).connect(out); o.start(t); o.stop(t + 1.1);
      [261.63, 392, 587.33, 880, 1318.5].forEach((f, i) => { const p = ctx.createOscillator(), a = ctx.createGain(); p.type = 'sine'; p.frequency.value = f; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.13 / (1 + i * 0.4), t + 0.5 + i * 0.12); a.gain.setTargetAtTime(0, t + 1.6, 0.8); p.connect(a).connect(out); p.start(t); p.stop(t + 5.5); });
    });
  },
};

/** P, camera, cam (the player's view: yaw, pitch, dist), hero; tt; toast(kind, title, text); buzz(kind);
 *  lens() → { x, z, cy, r } before you now, or null; wake() the other side is wanted soon; ready() it can be stood in;
 *  begin() you are being taken: put everything away; swap() change the worlds over → { lens, to: { x, y, z, face } };
 *  end() you stand on the ground again; settled() the land one comes to is all there (the light waits for it a while) */
export function createPassage({ P, camera, cam, hero, tt, toast, buzz, lens, wake, ready, begin, swap, end, settled = null, floor = null, dust = () => {} }) {
  const gate = createGate(), body = document.body, warp = document.getElementById('warp');
  const answers = []; // { n, at (s), L, told }
  let mode = 'idle', pull = null, plunge = null, land = null, L = null, t0 = 0, t2 = 0, asked = false, seen = 0, camP = new THREE.Vector3(), look = new THREE.Vector3(), watch = new THREE.Vector3(), from = null, spin = 0, fov0 = 60, still = false, hits = 0, shake = 0, tucked = null, lying = false, puff = 0;
  const v = new THREE.Vector3(), v2 = new THREE.Vector3(), eye = new THREE.Vector3();
  const now = () => performance.now() / 1000;

  function tell(a) {
    if (a.n === 1) { voice.ring(0.9); buzz('light'); toast('Sky lens', tt('Something in the lens answered'), tt('Call again before the echo dies away')); }
    else if (a.n === 2) { FLASHES.forEach(([at], i) => setTimeout(() => { voice.ring(0.5 + i * 0.08, i * 2); buzz(i > 2 ? 'medium' : 'light'); }, at * 1000)); toast('Sky lens', tt('The lens is waking'), tt('Once more')); }
    else { voice.ring(1.2, 7); buzz('heavy'); }
  }
  function startPull(q) {
    L = q; mode = 'pull'; asked = false; from = { x: P.x, y: P.y, z: P.z };
    begin();
    pull = createPull(from, L); voice.pull(pull.total + PLUNGE_T - 0.1); fov0 = camera.fov;
    P.vx = P.vy = P.vz = 0; P.grounded = false; P.swim = false; P.jumping = false; spin = 0;
    camP.copy(camera.position); hero.play('grFall', { loop: true, rate: 1.25 });
    body.classList.add('cinema', 'cinema-fade');
  }
  /** the body, its front turned to the camera wherever it is, rolling and pitching as it goes; k: how wildly */
  function face(k, t) {
    v.copy(camera.position).sub(v2.set(P.x, P.y + 0.9, P.z)); const flat = Math.hypot(v.x, v.z) || 1e-3, up = Math.atan2(v.y, flat);
    const want = Math.atan2(v.x, v.z); let d = want - P.face; d = Math.atan2(Math.sin(d), Math.cos(d)); spin += (1 - spin) * 0.05;
    P.face += d * Math.min(1, 0.02 + spin * 0.12) ;
    P.tiltPivot = 0.9; P.tiltX = (-up - FALL_LEAN) * spin + (Math.sin(t * 2.7) * 0.17 + Math.sin(t * 4.3 + 1) * 0.09) * k; P.tiltZ = (Math.sin(t * 1.9) * 0.3 + Math.sin(t * 3.7 + 2) * 0.16) * k;
  }
  function level() { P.tiltX = 0; P.tiltZ = 0; P.tiltPivot = 0; hero.root.scale.setScalar(SCALE); }

  function stepPull(dt) {
    const s = pull.step(dt), u = s.u;
    P.x = s.x; P.y = s.y; P.z = s.z; P.vx = P.vy = P.vz = 0;
    face(s.phase === 'rise' ? 0.4 + 0.6 * s.lift : 1 - u * 0.55, s.t);
    { const thin = SCALE * (1 - 0.42 * s.stretch); hero.root.scale.set(thin, SCALE * (1 + 0.9 * s.stretch), thin); } // (drawn out from the size one is: it used to start from 1, and one came through a quarter smaller)
    hero.root.visible = s.shown > 0.02;
    if (s.phase !== 'rise' && !asked) { asked = true; wake(true); }
    if (s.done) { hero.root.visible = false; level(); hero.play(null); buzz('medium'); plunge = createPlunge(camP, L); plunge.fov = camera.fov; mode = 'plunge'; }
  }
  /** you are gone; the eye goes in after you, up to the skin, and as it touches all goes white */
  function stepPlunge(dt) { if (plunge.step(dt).done) through(); }
  function through() { // the light over everything, and behind it the worlds change places
    voice.bang(); voice.through(); buzz('heavy'); mode = 'warp'; t0 = now(); seen = 0;
    warp.hidden = false; warp.className = 'on';
  }
  function stepWarp() {
    const t = now() - t0;
    if (t < FLASH_IN + 0.05) return; // (fully white first)
    if (seen === 0) { if (!ready(t > WARP_MAX) && t < WARP_MAX) return; seen = 1; return; } // (one frame more, so the page has drawn the light)
    if (seen === 1) {
      const q = swap(); seen = 2; t2 = now(); plunge = null; L = q.lens;
      still = !!q.still; land = createLanding(L, q.to, floor); hits = 0; watch.set(0, 0, 0); from = q.to; P.face = land.state.dir; cam.yaw = q.to.face + Math.PI; cam.pitch = -0.17; cam.dist = cam.cur = 8.5;
      const s = still ? q.to : land.step(0); P.x = s.x; P.y = s.y; P.z = s.z; if (still) { P.face = q.to.face; land.state.k = 1; land.state.x = P.x; land.state.y = P.y; land.state.z = P.z; } return;
    }
    if (t < WARP_MIN || (settled && now() - t2 < 7 && !settled())) return;
    if (warp.classList.contains('calm')) { warp.hidden = true; warp.className = ''; } else warp.className = 'off'; setTimeout(() => { if (mode !== 'warp') { warp.hidden = true; warp.className = ''; } }, 1900);
    mode = 'land'; hero.root.visible = true;
    if (still) land.state.t = OUT_T; else hero.play('grFall', { loop: true, rate: 1.5 });
  }
  function stepLand(dt) {
    const s = land.step(dt), was = tucked;
    P.x = s.x; P.y = s.y; P.z = s.z; P.vx = P.vy = P.vz = 0; P.grounded = s.phase !== 'air' && s.phase !== 'hop';
    // over and over, head first, about the middle of the body
    P.tiltPivot = 0.62; P.tiltX = s.spin % (Math.PI * 2); P.tiltZ = Math.sin(s.t * 5.3) * 0.32 * (s.phase === 'air' ? 1 : s.phase === 'hop' ? 0.8 : s.phase === 'roll' ? (1 - s.u) * 0.6 : 0);
    if (s.phase === 'hop' || s.phase === 'roll') { if (!was) hero.play(null); tucked = TUCK; }
    if (s.phase === 'roll' && s.u > 0.5 && !lying) { lying = true; hero.play('lie', { loop: true }); }
    if (s.phase === 'lie') { tucked = null; P.tiltX = 0; }
    if (s.phase === 'rise') { // up again, and round to look back at it
      if (lying) { lying = false; hero.play(null); } P.tiltX = 0; P.land = 0.75 * (1 - s.u) ** 1.5;
      let d = from.face - P.face; d = Math.atan2(Math.sin(d), Math.cos(d)); P.face += d * Math.min(1, dt * 4.5 * Math.min(1, s.u * 3));
    }
    if (s.hits > hits) { hits = s.hits; shake = s.hard; if (!still) { sfx.thud(0.35 + 0.65 * s.hard); buzz(s.hard > 0.8 ? 'heavy' : s.hard > 0.4 ? 'medium' : 'light'); for (let i = 0; i < (s.hard > 0.8 ? 3 : 1); i++) dust(P.x, P.y, P.z); } }
    else if (s.phase === 'roll' && (puff -= dt) <= 0) { puff = 0.16; dust(P.x, P.y, P.z); }
    if (s.done) { level(); tucked = null; lying = false; hero.play(null); P.face = from.face; P.grounded = true; P.land = still ? 0.35 : 0; mode = 'idle'; body.classList.remove('cinema'); setTimeout(() => body.classList.remove('cinema-fade'), 700); if (camera.fov !== fov0) { camera.fov = fov0; camera.updateProjectionMatrix(); } gate.reset(); end(); }
  }

  return {
    gate,
    /** it has you (and the camera, and the screen) */
    get on() { return mode !== 'idle'; },
    get mode() { return mode; },
    /** behind the light, and the worlds already changed over */
    get changed() { return mode === 'warp' && seen >= 2; },
    /** you have just called out: does a lens hear it? */
    called() {
      const q = lens(); if (!q || mode !== 'idle' || answers.some((a) => a.n === 3)) return 0;
      const t = now(), d = Math.max(0, Math.hypot(P.x - q.x, P.y - q.cy, P.z - q.z) - q.r), n = gate.call(t);
      answers.push({ n, at: t + 0.5 + d / 343 + (n === 3 ? 0.25 : 0.1), L: q, told: false }); wake(n > 1);
      return n;
    },
    /** calls heard that still count (the button to call again shows while there are some) */
    get heard() { return mode === 'idle' ? gate.heard(now()) : 0; },
    /** how bright the lens before you stands, 0..1, and which it is */
    flash() {
      const t = now(); let k = 0, q = null;
      for (let i = answers.length - 1; i >= 0; i--) { const a = answers[i]; q = a.L; k = Math.max(k, flashAt(a.n, t - a.at)); if (a.n < 3 && t - a.at > 3.2) { answers.splice(i, 1); } }
      if (plunge) { q = L; k = Math.max(Math.min(k, 0.55), 0.3 + 0.7 * plunge.state.u ** 4); } // (what is in it stays to be seen till the last)
      if (mode === 'land') { q = L; k = Math.max(k, 0.9 * Math.exp(-land.state.t * 1.5)); }
      return { k, L: q };
    },
    update(dt) {
      const t = now();
      for (const a of answers) if (!a.told && t >= a.at) { a.told = true; tell(a); }
      if (mode === 'idle') { const a = answers.find((q) => q.n === 3); if (a && t > a.at + 0.55) { answers.length = 0; startPull(a.L); answers.push({ n: 3, at: t - 0.6, L: a.L, told: true }); } }
      else if (mode === 'pull') stepPull(dt);
      else if (mode === 'plunge') stepPlunge(dt);
      else if (mode === 'warp') { answers.length = 0; stepWarp(); }
      else if (mode === 'land') stepLand(dt);
    },
    /** the camera, while it has you. floor(x, z): the ground's height there */
    aim(floorAt, dt) {
      if (mode === 'plunge' || (mode === 'warp' && seen < 2 && plunge)) { // in after you: the lens comes up until there is nothing else
        const s = plunge.state, u = s.u; camP.set(s.x, s.y, s.z); camera.position.copy(camP); camera.lookAt(look.lerp(v.set(L.x, L.cy, L.z), Math.min(1, 0.06 + u)));
        const f = plungeEye(plunge.fov, s.k); if (Math.abs(f - camera.fov) > 0.05) { camera.fov = f; camera.updateProjectionMatrix(); }
        const j = 0.012 * (1 - u * 0.5); camera.rotateZ(Math.sin(s.t * 41) * j + u * u * 0.5); camera.rotateX(Math.sin(s.t * 47 + 1) * j);
        camera.updateMatrixWorld(); return true;
      }
      if (mode === 'pull' || (mode === 'warp' && seen < 2)) {
        const s = pull.state, a = s.away, u = s.u, side = 0.28 + Math.sin(s.t * 0.3) * 0.22;
        // before you as you are drawn off backwards: low, a few steps out from the lens, looking up past you into it
        const far = 4.6 + 1.6 * s.lift + 11 * sstep(0.35, 0.9, u), low = 0.85 - 0.5 * s.lift;
        eye.set(P.x + a.x * far - a.z * side, P.y + low - 5.5 * sstep(0.2, 0.9, u), P.z + a.z * far + a.x * side);
        const rate = s.phase === 'in' || mode === 'warp' ? 14 : 1.5 + 2.6 * u * u + 6 * sstep(0.86, 1, u);
        camP.lerp(eye, 1 - Math.exp(-dt * rate)); // (left further and further behind, then snatched after you)
        camP.y = Math.max(camP.y, floorAt(camP.x, camP.z) + 0.45);
        const lk = clamp(0.18 + 0.4 * u, 0, 0.6); look.set(P.x + (L.x - P.x) * lk * 0.12, P.y + 1 + (L.cy - P.y) * lk * 0.12, P.z + (L.z - P.z) * lk * 0.12);
        camera.position.copy(camP); camera.lookAt(look);
        const f = fov0 * (1 - 0.22 * sstep(0, 0.62, u) + 0.24 * sstep(0.84, 1, u)); if (Math.abs(f - camera.fov) > 0.05) { camera.fov = Math.min(105, f); camera.updateProjectionMatrix(); }
        if (u > 0) { const j = 0.006 * u * u; camera.rotateZ(Math.sin(s.t * 31) * j); camera.rotateX(Math.sin(s.t * 37 + 1) * j); }
        camera.updateMatrixWorld(); return true;
      }
      if (mode === 'land' || mode === 'warp') { // where the usual camera will take over, watching you come: out of the lens, at it, and down at its feet
        const w = sstep(0.62, 0.97, land.state.k), y = cam.yaw, ox = Math.sin(y), oz = Math.cos(y), to = land.state, at = to.hits ? to : to.thump;
        // (a few steps ahead of where you strike, and backing away before you as you come on)
        if (!still && w < 1) { if (to.t < 0.05 || !watch.lengthSq()) watch.set(at.x, 0, at.z); watch.lerp(v.set(at.x, 0, at.z), 1 - Math.exp(-dt * 7)); eye.set(watch.x + ox * 5.6 - oz * 1.9, 0, watch.z + oz * 5.6 + ox * 1.9); eye.y = Math.max(floorAt(watch.x, watch.z) + 1.5, floorAt(eye.x, eye.z) + 0.6); }
        v.set(from.x + ox * 8.5, 0, from.z + oz * 8.5); v.y = Math.max(from.y + 1.3 + Math.sin(-0.17 * 0.25) * 8.5, floorAt(v.x, v.z) + 0.6); if (still) eye.copy(v); else eye.lerp(v, w);
        v2.set(from.x, from.y + 1.3 + Math.tan((0.17 / 0.95) * 1.15) * 8.5, from.z); look.set(to.x, to.y + 0.8, to.z).lerp(v2, w);
        camP.copy(eye); camera.position.copy(camP); camera.lookAt(look);
        if (shake > 0.01) { shake *= Math.exp(-dt * 6); const j = shake * 0.035; camera.rotateX(Math.sin(to.t * 61) * j); camera.rotateZ(Math.sin(to.t * 47 + 1) * j); }
        const f = fov0 * (1 + 0.1 * (1 - w)); if (Math.abs(f - camera.fov) > 0.02) { camera.fov = f; camera.updateProjectionMatrix(); }
        camera.updateMatrixWorld(); return true;
      }
      return false;
    },
    /** how the body is held while it has you (hero.animate), or null */
    get pose() { return mode === 'land' ? tucked : null; },
    /** straight across, without the pull (a game carried on over there): the light, and the worlds changed behind it */
    cross() { L = lens() || { x: P.x, z: P.z + 30, cy: P.y + 40, r: 20 }; from = { x: P.x, y: P.y, z: P.z }; mode = 'warp'; plunge = null; t0 = now() - 0.35; seen = 0; pull = createPull(from, L); fov0 = camera.fov; warp.hidden = false; warp.className = 'on now calm'; body.classList.add('cinema', 'cinema-fade'); hero.root.visible = false; begin(); wake(true); },
    voice,
  };
}
export { NEAR };
