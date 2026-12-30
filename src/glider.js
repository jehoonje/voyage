// Paragliding (Lv.8): jump off somewhere high — or stand at the edge of a slope facing down it — and open a
// wing. The flight is a small physics model rather than a script:
//   · airspeed eases to a trim speed (9 m/s; 12.5 with the speed bar, i.e. holding Run);
//   · the wing sinks ~1 m/s in a straight line (0.95; 1.7 on the speed bar), more in a turn (a banked wing has
//     less lift to hold you up);
//   · steering banks the wing toward where the stick points, and the turn rate follows the bank;
//   · air rising up a slope you fly at (ridge lift) can hold you up or carry you higher, and so can a thermal (the
//     hot air rising in a dust devil, over the desert on a clear afternoon);
//   · coming out of a fall, the canopy's opening shock brakes the drop over about a second.
// Fly into a tree, a rock or a pillar and you glance off it: the wing slides along it, losing some speed (more the
// straighter you hit), instead of passing through.
// Touch the ground and you land on your feet (water: you're swimming). The wing is a Blender model
// (tools/paraglider.blend.py → public/assets/models/paraglider.glb); its origin sits at the pilot's shoulders.
import { sfx } from './sfx.js';
import * as THREE from 'three';
import { sample, WATER_LEVEL } from './world.js';
import { SWIM_Y, SWIM_DEPTH } from './physics.js';
import { offCliff } from './fallsCliff.js';
import { GLIDE_LVL } from './progress.js';
import { buzz } from './haptics.js';
import { createHandles, gripAt } from './gliderLines.js';
export { GLIDE_LVL };

const TRIM = 9, BAR = 12.5;          // m/s airspeed: hands up / speed bar
const SINK = 0.95, BAR_SINK = 1.7;  // m/s sink rate in a straight line (a slow, long glide)
const MAX_BANK = 0.55;               // rad
const G = 9.8;
const DEPLOY_CLEAR = 3.2;            // metres of air under your feet before the wing will open in a fall
const SHOULDER = 1.02;               // metres above P.y where the risers clip in (seated pose)
/** m from the shoulders down to the foot of the harness: its seat lies just under the thighs (at -0.65 the legs
 *  came through it and you hung below your own chair) */
export const HARNESS = -0.83;

const TAKE = 0.1; // the brakes are never quite let up: the slack taken in
const grip = (side, pull, sway) => { const g = gripAt(side, pull, sway * 0.4); g.y += SHOULDER; return g; };
/** the handles where the pose's hands are */
const inHand = (h, pose) => { const [l, r] = pose.grips; h.hold({ x: l.x, y: l.y - SHOULDER, z: l.z }, { x: r.x, y: r.y - SHOULDER, z: r.z }); return pose; };

/** hanging in the harness: legs out in front, hands up on the brake toggles; the brake side pulls down, and the
 *  body shifts its weight into the turn */
function flyPose(bank, now) {
  const sway = Math.sin(now * 0.0017) * 0.03;
  const l = Math.max(0, bank) / MAX_BANK, r = Math.max(0, -bank) / MAX_BANK; // which way it turns
  return {
    drop: -0.36, back: -0.05, lean: -0.12, twist: sway - bank * 0.15, chestRoll: -bank * 0.22, shiftX: bank * 0.04,
    legL: -1.28 + sway, legR: -1.22 - sway, kneeL: 0.75, kneeR: 0.8,
    armLX: -2, armRX: -2, armLZ: -0.6, armRZ: 0.6, elbowL: -0.9, elbowR: -0.9, headX: 0.12, // (what the arms start from: the grips below say where the hands are)
    // a fist on each brake handle, beside the head, the one on the side it turns to drawn down; metres from the feet, before the rig's swing (character/grip.js)
    grips: [grip(-1, TAKE + r * 0.8, sway), grip(1, TAKE + l * 0.8, -sway)],
  };
}

/* The wing and the pilot hang together as one rig that turns about the risers (the shoulders): bank into a turn
 * and the canopy swings in while the pilot's legs swing out, with a pendulum's lag and a small overshoot; speed up
 * and the wing surges ahead of you, brake and you swing forward under it. One rig, so the harness never slides
 * through the body. */
const swing = () => ({ r: 0, rv: 0, p: 0, pv: 0 });
function swingStep(sw, dt, rollT, pitchT) {
  for (let t = Math.min(dt, 0.25); t > 1e-6; t -= 0.03) {
    const h = Math.min(t, 0.03);
    sw.rv += ((rollT - sw.r) * 6.8 - sw.rv * 2.7) * h; // ~2.6 rad/s, a little under-damped: it settles in a swing or two
    sw.r += sw.rv * h;
    sw.pv += ((pitchT - sw.p) * 9 - sw.pv * 2.4) * h;
    sw.p += sw.pv * h;
  }
}
/** the rig's roll and pitch for a bank and a change of airspeed (m/s²), plus a little rough air */
const rollFor = (bank, now) => -bank * 0.9 + Math.sin(now * 0.0011) * 0.022 + Math.sin(now * 0.0029 + 1.3) * 0.012;
const pitchFor = (acc, now) => -0.04 + Math.max(-0.28, Math.min(0.28, acc * 0.07)) + Math.sin(now * 0.0013 + 0.4) * 0.012;
/** pose the rig: the wing about the shoulders, and the pilot (the character root) about the same point */
function hang(group, PP, sw, hdg) {
  group.rotation.set(sw.p, hdg, sw.r);
  PP.tiltX = sw.p; PP.tiltZ = sw.r; PP.tiltPivot = SHOULDER;
}
const unhang = (PP) => { if (PP) { PP.tiltX = PP.tiltZ = 0; PP.tiltPivot = 0; } };

/** the pilot's reach for obstacles: harness to canopy (m above P.y), and how far round the body counts */
const BODY_LO = 0.1, BODY_HI = 2.6, BODY_R = 0.55;
export function createGlider({ scene, P, progress, models, fx, obstacles = null, thermal = null, deck = null, open: early = () => false, down = () => false }) {
  // down(): nobody flies here now (the blossom hills curl up, curl/): the wing goes down, briskly from high up, gently at the end, and nothing holds it up
  // early(): the wing opens now whatever your level (the first-visit walk lends you one)
  // deck: the rope bridges (bridges.js): floorAt(x, z, y, reach) their planks under you, bump(x, z, y, tall) their side
  const near = [], landAt = (x, z) => sample(x, z).h;
  let bumpAt = -1e9;
  /** glance off whatever the pilot is flying into: pushed back out to its side, the heading turned along it */
  function glance(now) {
    if (!obstacles) return false;
    obstacles(P.x, P.z, near);
    let hit = false;
    for (const o of near) {
      if (P.y + BODY_HI < o.y0 || P.y + BODY_LO > o.y1) continue; // over it or under its crown
      const dx = P.x - o.x, dz = P.z - o.z, rr = o.r + BODY_R, d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 1e-4, nx = dx / d, nz = dz / d;
      P.x = o.x + nx * rr; P.z = o.z + nz * rr; // back out to its surface
      if (turnOff(nx, nz, now, o.leafy)) hit = true;
    }
    return hit;
  }
  /** flown into something whose side faces (nx, nz): the heading turned along it */
  function turnOff(nx, nz, now, leafy = false) {
    let hx = Math.sin(hdg), hz = Math.cos(hdg);
    const into = hx * nx + hz * nz;
    if (into >= 0) return false;
    // keep only the part of the heading along the surface: a glancing blow barely turns you, a straight one
    // swings you round to whichever side you were already leaning (or the nearer one)
    hx -= nx * into; hz -= nz * into;
    if (Math.hypot(hx, hz) < 0.15) { const side = bank !== 0 ? Math.sign(bank) : (Math.random() < 0.5 ? -1 : 1); hx = -nz * side; hz = nx * side; }
    hdg = Math.atan2(hx, hz);
    v = Math.max(5.5, v * (1 - 0.4 * -into)); // the straighter the hit, the more speed it costs
    bank *= 0.4;
    if (now - bumpAt > 350) {
      bumpAt = now; buzz(-into > 0.6 ? 'medium' : 'light');
      if (fx) fx.smoke(P.x - nx * BODY_R, P.y + 1.2, P.z - nz * BODY_R, 2, leafy ? 0x6f8f4e : 0x9a9690); // leaves or dust knocked off
    }
    return true;
  }
  const g = new THREE.Group();
  g.rotation.order = 'YXZ';
  g.visible = false; g.name = 'glider';
  scene.add(g);
  let wing = null, base = 0, handles = null;
  const ensureWing = () => {
    if (wing || !models) return !!wing;
    const m = models.make('paraglider', { fit: 'x', size: 7.47, center: false, ground: true });
    if (!m) return false;
    m.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    base = HARNESS; // ground:true lifted the harness bottom to 0: put the shoulders back at the group origin
    m.position.y += base;
    wing = m; g.add(m); handles = createHandles(g, m);
    return true;
  };

  let active = false, v = 0, vy = 0, hdg = 0, bank = 0, open = 0, launchT = 0;
  const sw = swing();

  const ground = (x, z) => Math.max(sample(x, z).h, WATER_LEVEL);
  const planks = (reach) => (deck ? deck.floorAt(P.x, P.z, P.y, reach) : null);
  const clearance = () => P.y - Math.max(ground(P.x, P.z), planks(0.5) ?? -Infinity);
  /** a slope falling away in front of you: somewhere to run off */
  const launchEdge = () => {
    const s = Math.sin(P.face), c = Math.cos(P.face), h0 = sample(P.x, P.z).h;
    return h0 - sample(P.x + s * 14, P.z + c * 14).h > 5 && h0 - sample(P.x + s * 30, P.z + c * 30).h > 9;
  };

  function canDeploy() {
    if (active || P.swim || P.riding || (progress.state.lvl < GLIDE_LVL && !early())) return false;
    if (!P.grounded) return clearance() > Math.max(DEPLOY_CLEAR, (P.jumpReach || 0) + 0.8) && P.vy < 2; // (never at the top of your own jump)
    return launchEdge();
  }

  function deploy() {
    if (!canDeploy() || !ensureWing()) return false;
    active = true; open = 0; launchT = 0;
    buzz('medium'); // the wing snaps open
    hdg = P.face;
    const hs = Math.hypot(P.vx, P.vz);
    v = Math.max(6.5, Math.min(BAR, hs));
    vy = P.grounded ? 0.6 : P.vy; // a run-off launch lifts you clear; a fall keeps its speed until the wing bites
    P.grounded = false; P.jumping = false;
    g.visible = true;
    // the canopy fills behind you and surges overhead: the rig starts tipped back and swings through
    Object.assign(sw, swing(), { p: -0.18, pv: vy > 0 ? 0.2 : 0.6 });
    return true;
  }

  function land(water, on = null) {
    active = false; g.visible = false;
    unhang(P); // on your feet (or swimming): upright again
    P.vy = 0; P.jumping = false;
    const s = Math.sin(hdg), c = Math.cos(hdg);
    if (water) {
      P.swim = true; P.y = SWIM_Y; P.vx = s * 1.2; P.vz = c * 1.2;
      fx.splash(P.x, WATER_LEVEL + 0.1, P.z, 10);
      sfx.play('bigSplash', { jitter: 0.08 }); // down off the wing into the water
    } else {
      P.grounded = true; P.y = on ?? sample(P.x, P.z).h;
      P.vx = s * Math.min(v, 4); P.vz = c * Math.min(v, 4); // a few running steps out of the landing
      P.land = Math.min(1, Math.abs(vy) / 6);
      fx.smoke(P.x, P.y + 0.1, P.z, 3);
    }
  }

  /** one step of flight; wish = { x, z, mag } camera-relative stick, bar = holding Run. Returns the pose. */
  function update(dt, now, wish, bar) {
    if (!active) return null;
    launchT += dt;
    open = Math.min(1, open + dt * 1.6);

    // steering: bank toward where the stick points; the turn follows the bank (coordinated turn: ω = g·tanφ / v)
    let want = 0;
    if (wish && wish.mag > 0.1) {
      let d = Math.atan2(wish.x, wish.z) - hdg;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      want = Math.max(-1, Math.min(1, d / 0.9)) * MAX_BANK * Math.min(1, wish.mag * 1.2);
    }
    bank += (want - bank) * Math.min(1, dt * 1.8);
    const turn = (G * Math.tan(bank)) / Math.max(5, v);
    hdg += turn * dt;

    // airspeed and sink
    const trim = bar ? BAR : TRIM, v0 = v;
    v += (trim - v) * Math.min(1, dt * 0.7);
    const acc = dt > 0 ? (v - v0) / dt : 0;
    let sink = (bar ? BAR_SINK : SINK) / Math.max(0.6, Math.cos(bank)) ** 2; // load factor in a turn
    // ridge lift: the slope you fly toward pushes air up it
    const s = Math.sin(hdg), c = Math.cos(hdg);
    const hHere = sample(P.x, P.z).h, hAhead = sample(P.x + s * 18, P.z + c * 18).h;
    const rise = (hAhead - hHere) / 18;
    const near = Math.max(0, 1 - (P.y - ground(P.x, P.z)) / 60); // strongest close over the slope
    const lift = rise > 0.12 ? Math.min(2.4, rise * 3.2) * near : 0;
    // a thermal under you (a dust devil marks one: dustDevils.js) carries you up
    const therm = thermal ? thermal(P.x, P.y, P.z) : 0;
    const target = down() ? -Math.min(11, 2.2 + 0.12 * Math.max(0, clearance())) : -sink + lift + therm;
    vy += (target - vy) * Math.min(1, dt * (open < 1 ? 1.1 : 1.6)); // the opening shock brakes a fall over a second

    // move
    P.vx = s * v; P.vz = c * v; P.vy = vy;
    P.x += P.vx * dt; P.z += P.vz * dt; P.y += vy * dt;
    P.face = hdg; P.grounded = false; P.swim = false;

    // trees, rocks and pillars: glance off and slide along them
    if (glance(now)) { P.vx = Math.sin(hdg) * v; P.vz = Math.cos(hdg) * v; P.face = hdg; }
    // the great falls' cliffs: turned along the face, never into it (it would land you half way up it, inside the rock)
    { const n = offCliff(P, landAt, 1.6); if (n && turnOff(n[0], n[1], now)) { P.vx = Math.sin(hdg) * v; P.vz = Math.cos(hdg) * v; P.face = hdg; } }

    // a rope bridge: down onto its planks, or against its side and along it
    { const top = planks(0.9), b = top === null && deck ? deck.bump(P.x, P.z, P.y, BODY_HI) : null;
      if (top !== null && P.y <= top + 0.04 && launchT > 0.5) { land(false, top); return null; }
      if (b) { P.x = b[2]; P.z = b[3]; if (turnOff(b[0], b[1], now)) { P.vx = Math.sin(hdg) * v; P.vz = Math.cos(hdg) * v; P.face = hdg; } } }

    // the ground (or the sea) comes up: land
    const gH = sample(P.x, P.z).h;
    if (gH < SWIM_DEPTH && P.y <= SWIM_Y + 0.25) { land(true); return null; }
    if (P.y <= gH + 0.04 && launchT > 0.5) { land(false); return null; }
    if (P.y < gH) P.y = gH; // brushing the hill on the run-off

    // the wing above, clipped in at the shoulders; wing and pilot swing as one rig about that point
    swingStep(sw, dt, rollFor(bank, now), pitchFor(acc, now));
    g.position.set(P.x, P.y + SHOULDER, P.z);
    hang(g, P, sw, hdg);
    const sc = 0.35 + 0.65 * open; // it unfurls as it fills
    g.scale.set(sc, 0.6 + 0.4 * open, 1);
    if (Math.random() < dt * 0.6 && Math.abs(v) > 10) fx.smoke(P.x - s * 0.5, P.y + 0.4, P.z - c * 0.5, 1);
    return inHand(handles, flyPose(bank, now));
  }

  return {
    get active() { return active; },
    /** a stand-in wing over another player who is flying */
    ghost() {
      const gg = new THREE.Group();
      gg.rotation.order = 'YXZ'; gg.name = 'glider (other)';
      const m = models && models.make('paraglider', { fit: 'x', size: 7.47, center: false, ground: true });
      let hh = null; if (m) { m.position.y += HARNESS; gg.add(m); hh = createHandles(gg, m); }
      scene.add(gg);
      let lastF = null, lastV = null, bk = 0, acc = 0, PP = null;
      const gs = swing();
      return {
        place(q, dt, peerP) {
          if (lastF !== null) { let d = q.f - lastF; d = Math.atan2(Math.sin(d), Math.cos(d)); bk += (Math.max(-0.5, Math.min(0.5, (d / Math.max(dt, 1e-3)) * 0.9)) - bk) * Math.min(1, dt * 3); }
          lastF = q.f;
          const qv = Number(q.v) || 0; // their airspeed, when it is sent: speeding up or slowing swings the rig
          if (lastV !== null && dt > 0) acc += ((qv - lastV) / dt - acc) * Math.min(1, dt * 4);
          lastV = qv;
          const now = performance.now();
          swingStep(gs, dt, rollFor(bk, now), pitchFor(acc, now));
          gg.position.set(q.x, q.y + SHOULDER, q.z);
          if (peerP) { PP = peerP; hang(gg, PP, gs, q.f); } else gg.rotation.set(gs.p, q.f, gs.r);
          const pose = flyPose(bk, now); return hh ? inHand(hh, pose) : pose;
        },
        show(on) { gg.visible = on; },
        dispose() { scene.remove(gg); unhang(PP); },
      };
    },
    /** heading to show on screen while flying (km/h, m/s up or down) */
    get readout() { return active ? { speed: v * 3.6, climb: vy } : null; },
    canDeploy, deploy, update,
    /** let go of the wing in the air (Lv.20, the button over Run): you fall from here, carrying the wing's speed */
    drop() {
      if (!active) return false;
      unhang(P); active = false; g.visible = false;
      P.grounded = false; P.jumping = true; P.vy = Math.min(P.vy, 0);
      buzz('medium');
      return true;
    },
    /** stow the wing without landing (a respawn, the title screen) */
    reset() { if (active) unhang(P); active = false; g.visible = false; },
  };
}
