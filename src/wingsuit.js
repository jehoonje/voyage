// The wingsuit (윙슈트): what lies in the chest of the violet vale's cave (other/cave.js CHEST2). Worn from the bag it takes
// the paraglider's place: off a cliff, or out of a long fall, Jump opens it, and one lies on the air face down, arms and
// legs spread, webs of cloth between them. How it flies: wingsuitFlight.js.
//
// The body is the rig's own, posed and turned about its chest (character.js tiltQ); the webs are drawn from where its
// shoulders, hands, hips and ankles are after the pose, whichever body it is, so they are always between the limbs.
import * as THREE from 'three';
import { flySuit, opened, TOP } from './wingsuitFlight.js';
import { holdButton } from './holdBtn.js';
import { clamp, sstep, mix } from './noise.js';

const CHEST = 1.02;       // m from the feet: what it turns about
const LEAN = 0.13;        // rad: how far off its way the body lies, chest up
const CLEAR_AIR = 3.2;    // m of air under one before it opens in a fall
const JOINTS = ['upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'spine'];

/* ---------- the cloth ---------- */
let CLOTH = null, TRAIL = null;
/** navy going violet to the edge, panels sewn with ribs; the piping along its edge has the cave's light in it */
function cloth() {
  if (CLOTH) return CLOTH; const N = 256, draw = (f) => { const c = document.createElement('canvas'); c.width = c.height = N; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  // (u: from the body out along the limb; v: from the limb back to the free edge, which is at the top)
  const map = draw((q) => { const g = q.createLinearGradient(0, N, 0, 0); g.addColorStop(0, '#23246a'); g.addColorStop(0.5, '#4a3fb8'); g.addColorStop(1, '#8f6cf0'); q.fillStyle = g; q.fillRect(0, 0, N, N);
    for (let i = 0; i <= 7; i++) { const x = (i / 7) * N, h = q.createLinearGradient(x - 18, 0, x + 18, 0); h.addColorStop(0, 'rgba(8,8,34,0)'); h.addColorStop(0.5, 'rgba(8,8,34,.5)'); h.addColorStop(1, 'rgba(8,8,34,0)'); q.fillStyle = h; q.fillRect(x - 18, 0, 36, N); q.fillStyle = 'rgba(190,180,255,.3)'; q.fillRect(x - 0.8, 0, 1.6, N); }
    q.fillStyle = 'rgba(10,10,38,.45)'; q.fillRect(0, N * 0.9, N, N * 0.1); q.fillStyle = '#b9f7e4'; q.fillRect(0, 0, N, 9); });
  const glow = draw((q) => { q.fillStyle = '#16123e'; q.fillRect(0, 0, N, N); const g = q.createLinearGradient(0, 0, 0, 34); g.addColorStop(0, '#7dffdc'); g.addColorStop(0.3, '#46d6b6'); g.addColorStop(1, '#16123e'); q.fillStyle = g; q.fillRect(0, 0, N, 34); q.fillStyle = '#3a3490'; for (let i = 0; i <= 7; i++) q.fillRect((i / 7) * N - 1, 0, 2, N); });
  CLOTH = new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.62, metalness: 0, side: THREE.DoubleSide }); CLOTH.name = 'wingsuit'; return CLOTH;
}
const REACH_OUT = 1.6; // (how far past the hand the wing goes: so many forearms)
const NU = 9, NW = 8, V = (NU + 1) * (NW + 1);
/** the three webs as one shape; set(at, billow, flap, now): at is where the joints are, about whatever it is hung on */
export function webs() {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(V * 9), uv = new Float32Array(V * 6), ix = [];
  for (let m = 0; m < 3; m++) for (let i = 0; i <= NU; i++) for (let j = 0; j <= NW; j++) { const k = m * V + i * (NW + 1) + j; uv[k * 2] = i / NU; uv[k * 2 + 1] = j / NW; if (i < NU && j < NW) { const a = k, b = k + 1, c = k + NW + 1, d = c + 1; ix.push(a, c, b, b, c, d); } }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix);
  const tip = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), hem = new THREE.Vector3(), put = (k) => { pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z; };
  g.userData.set = (J, billow, flap, now) => {
    // which way is the back: the cloth bellies out to it
    const [sL, eL, hL, sR, eR, hR, tL, kL, fL, tR, kR, fR] = J; a.subVectors(sR, sL); b.addVectors(tL, tR).multiplyScalar(0.5); c.addVectors(sL, sR).multiplyScalar(0.5).sub(b); n.crossVectors(c, a).normalize(); // (the shoulders' line and the spine's; out of the back)
    for (let m = 0; m < 2; m++) {
      const S = m ? sR : sL, E = m ? eR : eL, H = m ? hR : hL, T = m ? tR : tL, K = m ? kR : kL, F = m ? fR : fL; hem.lerpVectors(K, F, 0.72); tip.subVectors(H, E).multiplyScalar(REACH_OUT).add(H); // (out past the hand on a stay, and down to the ankle)
      for (let i = 0; i <= NU; i++) {
        const u = i / NU; if (u < 0.5) a.lerpVectors(S, E, u * 2); else a.lerpVectors(E, tip, u * 2 - 1); const deep = Math.pow(1 - u, 0.62) * 0.86 + 0.14;
        for (let j = 0; j <= NW; j++) { // down the side from the armpit to the thigh, less and less of it toward the hand
          const w = j / NW; if (w < 0.62) b.lerpVectors(S, T, w / 0.62); else b.lerpVectors(T, hem, (w - 0.62) / 0.38);
          p.copy(a).addScaledVector(q.subVectors(b, S), deep); const belly = Math.sin(Math.min(1, u * 1.15) * Math.PI) * Math.sin(Math.PI * (0.12 + 0.88 * w) ** 0.8 * 0.97);
          p.addScaledVector(n, belly * 0.11 * billow + w * w * Math.sin(now * 0.041 + u * 8 + m * 2) * 0.011 * flap); put(m * V + i * (NW + 1) + j);
        }
      }
    }
    for (let i = 0; i <= NU; i++) { const u = i / NU, arc = Math.sin(u * Math.PI); // between the legs, its hem cut back in the middle
      for (let j = 0; j <= NW; j++) { const w = (j / NW) * (1.16 - 0.26 * arc); if (w < 0.5) { a.lerpVectors(tL, kL, w * 2); b.lerpVectors(tR, kR, w * 2); } else { a.lerpVectors(kL, fL, w * 2 - 1); b.lerpVectors(kR, fR, w * 2 - 1); } p.lerpVectors(a, b, u).addScaledVector(n, arc * 0.08 * billow * Math.sin(Math.PI * Math.min(1, w + 0.1)) + w * w * Math.sin(now * 0.037 + u * 7) * 0.012 * flap); put(2 * V + i * (NW + 1) + j); } }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals();
  };
  return g;
}
/** the light that comes off the hands: two ribbons of where they have been */
function trails() {
  const n = 30, pos = new Float32Array(n * 12), col = new Float32Array(n * 16), ix = [], g = new THREE.BufferGeometry(), was = [[], []];
  for (let m = 0; m < 2; m++) for (let i = 0; i < n - 1; i++) { const k = (m * n + i) * 2; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(ix);
  TRAIL = TRAIL || new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const o = new THREE.Mesh(g, TRAIL), d = new THREE.Vector3(), e = new THREE.Vector3(), s = new THREE.Vector3(), at = new THREE.Vector3(); o.frustumCulled = false; o.renderOrder = 6; let gap = 0;
  return { o, clear() { was[0].length = was[1].length = 0; },
    /** hands: in the world; k: how bright (how fast it goes); eye: the camera's place */
    set(dt, hands, k, eye) {
      const add = (gap += dt) > 0.022; if (add) gap = 0; o.position.copy(hands[0]);
      for (let m = 0; m < 2; m++) {
        const l = was[m]; if (add || !l.length) { l.unshift(hands[m].clone()); if (l.length > n) l.pop(); } l[0].copy(hands[m]);
        for (let i = 0; i < n; i++) { const p = l[Math.min(i, l.length - 1)], q = l[Math.min(i + 1, l.length - 1)], r = l[Math.max(0, Math.min(i, l.length - 1) - 1)], t = i / (n - 1), a = (1 - t) ** 1.6 * k * Math.min(1, i / 2) * 0.62; d.subVectors(r, q); e.subVectors(eye, p); const dist = e.length(); s.crossVectors(d, e); const len = s.length(); s.multiplyScalar(len > 1e-6 ? (0.006 + 0.0011 * dist) * (1 - 0.6 * t) / len : 0);
          for (let b = 0; b < 2; b++) { const v = (m * n + i) * 2 + b; at.copy(p).addScaledVector(s, b ? -1 : 1).sub(o.position); pos[v * 3] = at.x; pos[v * 3 + 1] = at.y; pos[v * 3 + 2] = at.z; col[v * 4] = mix(0.45, 0.5, t); col[v * 4 + 1] = mix(1, 0.4, t); col[v * 4 + 2] = mix(0.88, 1, t); col[v * 4 + 3] = a; } }
      }
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
    } };
}

/* ---------- how one lies in it ---------- */
const _q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
/** the way the whole body is turned: its heading, how far over it lies (0 upright … 1 along its way), its bank */
export function lie(out, hdg, pitch, bank, k) { return out.setFromAxisAngle(Y, hdg).multiply(_q.setFromAxisAngle(X, (Math.PI / 2 - pitch - LEAN) * k)).multiply(_q.setFromAxisAngle(Y, -bank * k)); }
/** arms and legs: spread, the arm it turns to drawn in a little and the other reaching; swept back in a dive */
export function suitPose(bank, dive, now, k = 1) {
  const f = Math.sin(now * 0.0023) * 0.03, l = Math.max(0, -bank) * 0.22, r = Math.max(0, bank) * 0.22, arm = 1.3 - dive * 0.5, leg = 0.36 - dive * 0.15; // (bank > 0: round to its left, the rig's +x hand)
  return { drop: 0, back: 0, lean: -0.1 * k, twist: 0, chestRoll: bank * 0.1, legL: 0.04 - f, legR: 0.04 + f, legLZ: -leg, legRZ: leg, kneeL: 0.035 + f, kneeR: 0.035 - f, /* (straight: bent even a little, spread legs read as bowed) */ toeL: 0.95, toeR: 0.95,
    armLX: 0.12, armRX: 0.12, armLZ: -(arm + f + l - r * 0.6), armRZ: arm - f + r - l * 0.6, elbowL: -0.1, elbowR: -0.1, headX: -0.62 * k, headY: bank * 0.3 };
}

/** a body in one: cloth, light off its hands. hero: the character; about: its P */
function dressing(scene, hero) {
  const g = webs(), mesh = new THREE.Mesh(g, cloth()), T = trails(), J = JOINTS.map(() => new THREE.Vector3()), H = [new THREE.Vector3(), new THREE.Vector3()]; mesh.castShadow = true; mesh.frustumCulled = false; mesh.visible = T.o.visible = false; mesh.name = 'wingsuit'; scene.add(mesh, T.o);
  return {
    mesh, clear: () => T.clear(),
    /** after the body is posed. open: 0..1 */
    draw(dt, P, now, open, fast, eye) {
      const on = open > 0.02 && hero.root.visible; mesh.visible = T.o.visible = on; if (!on) return; hero.joints(JOINTS, J); H[0].copy(J[2]); H[1].copy(J[5]);
      mesh.position.set(P.x, P.y, P.z); for (const v of J) v.sub(mesh.position); g.userData.set(J, open * (0.75 + 0.35 * fast), 0.6 + fast, now); T.set(dt, H, open * sstep(0.12, 0.7, fast), eye);
    },
    hide() { mesh.visible = T.o.visible = false; T.clear(); }, dispose() { scene.remove(mesh, T.o); g.dispose(); T.o.geometry.dispose(); },
  };
}

/** what lies in the chest: one spread out, empty, as if someone were in it */
export function giftSuit() {
  const o = new THREE.Group(), s = (x, y, z = 0) => new THREE.Vector3(x, y, z), J = [s(-0.17, 0.42), s(-0.44, 0.3), s(-0.7, 0.16), s(0.17, 0.42), s(0.44, 0.3), s(0.7, 0.16), s(-0.1, -0.12), s(-0.2, -0.44), s(-0.3, -0.74), s(0.1, -0.12), s(0.2, -0.44), s(0.3, -0.74)], g = webs(); g.userData.set(J, 1.2, 0, 0);
  const suit = new THREE.MeshStandardMaterial({ color: 0x1c1d4c, roughness: 0.6, emissive: 0x141040 }), limb = (a, b, r) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, a.distanceTo(b), 4, 10), suit); m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize()); return m; };
  o.add(new THREE.Mesh(g, cloth())); for (const [a, b, r] of [[0, 1, 0.055], [1, 2, 0.045], [3, 4, 0.055], [4, 5, 0.045], [6, 7, 0.075], [7, 8, 0.055], [9, 10, 0.075], [10, 11, 0.055]]) o.add(limb(J[a], J[b], r)); const body = limb(s(0, 0.34), s(0, -0.08), 0.15); body.scale.z = 0.7; o.add(body); o.scale.setScalar(0.62); return o;
}

/** d: { scene, P, hero, cam, fx, sfx, buzz, tt, world: { ground(x, z, y), ceiling?, sea(x, z), lift?(o), clear?(o) }, may(): not in the water, on
 *  a ride …, reach(): how high one's own jumps go, smoke: the dust's colour, onDown(q) } */
export function createWingsuit(d) {
  const { P, hero, buzz, sfx, fx } = d, $ = (id) => document.getElementById(id), want = { x: 0, z: 0, look: 0, bar: false }, Q = new THREE.Quaternion();
  let o = null, wear = null, open = 0, flat = 0, last = { hdg: 0, pitch: 0, bank: 0 }, spent = false, up = false, down = false, label = null, hush = 0, dive = 0, told = false;
  const above = () => P.y - Math.max(d.world.ground(P.x, P.z, P.y), d.world.sea(P.x, P.z));
  const edge = () => { const s = Math.sin(P.face), c = Math.cos(P.face), g = (r) => Math.max(d.world.ground(P.x + s * r, P.z + c * r, P.y + 1), d.world.sea(P.x + s * r, P.z + c * r)); return P.y - g(14) > 5 && P.y - g(30) > 9; };
  if (typeof document !== 'undefined') {
    const hold = (el, set) => holdButton(el, () => !!o, set); hold($('jumpBtn'), (q) => { up = q; }); hold($('diveDown'), (q) => { down = q; });
    addEventListener('keydown', (e) => { if (!o || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) return; if (e.code === 'Space') { up = !e.repeat || up; e.preventDefault(); } if (e.code === 'KeyC' || e.code === 'ControlLeft') { down = true; e.preventDefault(); } });
    addEventListener('keyup', (e) => { if (e.code === 'Space') up = false; if (e.code === 'KeyC' || e.code === 'ControlLeft') down = false; }); addEventListener('blur', () => { up = down = false; });
  }
  function buttons(on) { document.body.classList.toggle('winged', on); up = down = false; const b = $('jumpBtn'); if (!b) return; if (on) { label = b.textContent; b.textContent = d.tt('Up'); } else if (label !== null) { b.textContent = label; label = null; } }
  const canDeploy = () => { if (o || P.swim || P.dive || P.riding || !d.may()) return false; if (!P.grounded) return above() > Math.max(CLEAR_AIR, d.reach()) && P.vy < 2; return edge(); };
  function end() { last = { hdg: o.hdg, pitch: o.pitch, bank: o.bank }; o = null; buttons(false); }
  return {
    get active() { return !!o; }, canDeploy,
    /** how fast it goes: 0 … 1 at the most (the eye stands back for it) */
    get rush() { return o ? sstep(24, TOP, o.v) * Math.min(1, o.t) : 0; },
    get readout() { return o ? { speed: o.v * 3.6, climb: Math.sin(o.pitch) * o.v + o.lift } : null; }, get state() { return o; },
    deploy() {
      if (!canDeploy()) return false; if (P.grounded) spent = false; if (!wear) wear = dressing(d.scene, hero); wear.clear();
      const hs = Math.hypot(P.vx, P.vz), way = hs > 2 && !P.grounded ? Math.atan2(P.vx, P.vz) : P.face; o = opened(P.x, P.y + (P.grounded ? 0.15 : 0), P.z, way, hs, P.grounded ? 0 : Math.max(-30, P.vy), !spent); spent = true;
      P.grounded = false; P.jumping = false; P.flung = false; buttons(true); buzz('medium'); sfx.play('flashJump', { vol: 0.8, rate: 0.72, jitter: 0.05 }); if (fx.flash) fx.flash(P.x, P.y + 0.3, P.z, Math.sin(way), Math.cos(way));
      if (!told && d.hint) { told = true; d.hint(); } return true;
    },
    /** wish: the stick, over the ground { x, z, mag }; bar: Run held; held: hands off. → the pose, or null: come down */
    update(dt, now, wish, bar, held = false) {
      if (!o) return null; const m = held || !wish ? 0 : wish.mag; want.x = m ? wish.x * m : 0; want.z = m ? wish.z * m : 0; want.bar = !!bar && !held;
      const p = d.cam.pitch, look = p > 0.5 ? -(p - 0.5) * 1.6 : p < 0.02 ? (0.02 - p) * 1.35 : 0; want.look = held ? 0 : clamp(((up ? 1 : 0) - (down ? 1 : 0)) * 0.72 || look, -1, 1); // (its buttons, held; else the way one looks, as the UFO)
      o.x = P.x; o.y = P.y; o.z = P.z; const got = flySuit(o, dt, want, d.world), c = Math.cos(o.pitch) * o.v; P.x = o.x; P.y = o.y; P.z = o.z; P.vx = Math.sin(o.hdg) * c; P.vz = Math.cos(o.hdg) * c; P.vy = Math.sin(o.pitch) * o.v; P.face = o.hdg; P.grounded = false; P.swim = false;
      if (o.hit > 6 && now > hush) { hush = now + 420; buzz(o.hit > 24 ? 'heavy' : 'medium'); sfx.thud(Math.min(0.8, 0.15 + o.hit / 80)); fx.smoke(P.x, P.y + 1, P.z, 3, d.smoke); }
      if (got) { // down: a few quick steps, or a splash
        const v = Math.min(got.v, got.water ? 9 : 7.5); P.vx = Math.sin(o.hdg) * v; P.vz = Math.cos(o.hdg) * v; P.vy = got.water ? Math.max(-9, got.vy) : -1; P.jumping = false; end(); for (let i = 0; i < (got.water ? 0 : 3); i++) fx.smoke(P.x + (i - 1) * 0.5, P.y + 0.1, P.z, 3, d.smoke); buzz(got.v > 40 ? 'medium' : 'light'); if (d.onDown) d.onDown(got); return null;
      }
      // coming in low it sits back on the air, chest up: feet nearly under it as they touch
      const a = above(), low = o.t > 1 ? (1 - sstep(0.6, 6, a)) * sstep(-0.5, -0.02, o.pitch) : 0; open += (1 - open) * Math.min(1, dt * 5); flat += ((1 - 0.3 * low) * sstep(0, 0.3, o.t) - flat) * Math.min(1, dt * 9);
      dive += (clamp((-o.pitch - 0.25) / 0.7, 0, 1) - dive) * Math.min(1, dt * 5); lie(Q, o.hdg, o.pitch, o.bank, flat); P.tiltQ = Q; P.tiltPivot = CHEST; return suitPose(o.bank, dive, now);
    },
    /** once a frame after the body is posed, flying or not (the eye: the camera's place) */
    after(dt, now, eye) {
      if (P.grounded || P.swim || P.riding) spent = false;
      if (!o) { // folded: back upright, the cloth gone
        if (open <= 0) return; open = Math.max(0, open - dt * 5); flat = Math.max(0, flat - dt * 4.2); if (flat > 0.01) { lie(Q, P.face, last.pitch, last.bank, flat * flat * (3 - 2 * flat)); P.tiltQ = Q; P.tiltPivot = CHEST; } else { flat = 0; P.tiltQ = null; P.tiltPivot = 0; } if (open <= 0) { P.tiltQ = null; P.tiltPivot = 0; flat = 0; }
      }
      if (wear) wear.draw(dt, P, now, open, o ? clamp(o.v / TOP, 0, 1) : 0.2, eye); if (open <= 0 && wear) wear.hide();
    },
    /** folded in the air: one falls from here with the speed it had */
    drop() { if (!o) return false; const c = Math.cos(o.pitch) * o.v; P.vx = Math.sin(o.hdg) * c * 0.55; P.vz = Math.cos(o.hdg) * c * 0.55; P.vy = Math.min(0, Math.sin(o.pitch) * o.v); P.jumping = true; P.grounded = false; end(); buzz('medium'); return true; },
    /** put away at once (sent somewhere, the title screen) */
    reset() { if (o) end(); open = flat = 0; P.tiltQ = null; P.tiltPivot = 0; if (wear) wear.hide(); },
    /** another player's (net.js ghost) */
    ghost(char, scene = d.scene) { return ghostSuit(char, scene, d.eye); },
  };
}
/** another player in one. eye(): the camera's place */
export function ghostSuit(char, scene, eye) {
  const w = dressing(scene, char), q4 = new THREE.Quaternion(); let f = null, y = null, bank = 0, pitch = 0, k = 0, PP = null, dt_ = 0, fast = 0.5;
  return {
    place(q, dt, who) { PP = who; dt_ = dt; const e = Math.max(dt, 1e-3), df = f === null ? 0 : Math.atan2(Math.sin(q.f - f), Math.cos(q.f - f)), vy = y === null ? 0 : (q.y - y) / e; f = q.f; y = q.y; fast += (clamp((q.v || 0) / 60, 0.2, 1) - fast) * Math.min(1, dt * 3);
      bank += (clamp(df / e / 4.4, -1, 1) * 1.25 - bank) * Math.min(1, dt * 5); pitch += (clamp(Math.atan2(vy, Math.max(12, q.v || 0)), -1.2, 0.9) - pitch) * Math.min(1, dt * 4); k += (1 - k) * Math.min(1, dt * 5); if (who) { lie(q4, q.f, pitch, bank, k); who.tiltQ = q4; who.tiltPivot = CHEST; } return suitPose(bank, clamp((-pitch - 0.25) / 0.7, 0, 1), performance.now()); },
    after() { if (PP) w.draw(dt_, PP, performance.now(), k, fast, eye()); },
    show(on) { if (!on) w.hide(); }, dispose() { w.dispose(); if (PP) { PP.tiltQ = null; PP.tiltPivot = 0; } },
  };
}

/** the paraglider and the wingsuit as one to whoever asks what is flown at home: the suit, while it is worn (worn()) */
export function joinWings(glider, suit, worn) {
  const it = () => (suit.active ? suit : glider);
  return {
    get active() { return suit.active || glider.active; }, get suit() { return suit.active; }, get rush() { return suit.rush; }, get readout() { return it().readout; }, get worn() { return worn(); },
    canDeploy: () => !glider.active && !suit.active && (worn() ? suit : glider).canDeploy(), deploy: () => !glider.active && !suit.active && (worn() ? suit : glider).deploy(),
    update: (dt, now, wish, bar) => it().update(dt, now, wish, bar), after: (dt, now, eye) => suit.after(dt, now, eye), drop: () => it().drop(), reset() { glider.reset(); suit.reset(); },
    ghost: () => glider.ghost(), ghostSuit: (char) => suit.ghost(char), parts: { glider, suit },
  };
}
