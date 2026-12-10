// Paragliding (Lv.8): jump off somewhere high — or stand at the edge of a slope facing down it — and open a
// wing. The flight is a small physics model rather than a script:
//   · airspeed eases to a trim speed (9 m/s; 12.5 with the speed bar, i.e. holding Run);
//   · the wing sinks ~1 m/s in a straight line (0.95; 1.7 on the speed bar), more in a turn (a banked wing has
//     less lift to hold you up);
//   · steering banks the wing toward where the stick points, and the turn rate follows the bank;
//   · air rising up a slope you fly at (ridge lift) can hold you up or carry you higher;
//   · coming out of a fall, the canopy's opening shock brakes the drop over about a second.
// Touch the ground and you land on your feet (water: you're swimming). The wing is a Blender model
// (tools/paraglider.blend.py → public/assets/models/paraglider.glb); its origin sits at the pilot's shoulders.
import * as THREE from 'three';
import { sample, WATER_LEVEL } from './world.js';
import { SWIM_Y, SWIM_DEPTH } from './physics.js';
import { GLIDE_LVL } from './progress.js';
import { buzz } from './haptics.js';
export { GLIDE_LVL };

const TRIM = 9, BAR = 12.5;          // m/s airspeed: hands up / speed bar
const SINK = 0.95, BAR_SINK = 1.7;  // m/s sink rate in a straight line (a slow, long glide)
const MAX_BANK = 0.55;               // rad
const G = 9.8;
const DEPLOY_CLEAR = 3.2;            // metres of air under your feet before the wing will open in a fall
const SHOULDER = 1.02;               // metres above P.y where the risers clip in (seated pose)

/** hanging in the harness: legs out in front, hands up on the brake toggles; the brake side pulls down */
function flyPose(bank, now) {
  const sway = Math.sin(now * 0.0017) * 0.03;
  const l = Math.max(0, bank) / MAX_BANK, r = Math.max(0, -bank) / MAX_BANK; // which hand is pulling
  return {
    drop: -0.36, back: -0.05, lean: -0.12, twist: sway - bank * 0.15,
    legL: -1.28 + sway, legR: -1.22 - sway, kneeL: 0.75, kneeR: 0.8,
    armLX: -2.5 + 0.9 * r, armRX: -2.5 + 0.9 * l, armLZ: 0.32, armRZ: -0.32,
    elbowL: -0.9 - 0.4 * r, elbowR: -0.9 - 0.4 * l, headX: 0.12,
  };
}

export function createGlider({ scene, P, progress, models, fx }) {
  const g = new THREE.Group();
  g.rotation.order = 'YXZ';
  g.visible = false;
  scene.add(g);
  let wing = null, base = 0;
  const ensureWing = () => {
    if (wing || !models) return !!wing;
    const m = models.make('paraglider', { fit: 'x', size: 7.47, center: false, ground: true });
    if (!m) return false;
    m.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    base = -0.65; // ground:true lifted the harness bottom to 0: put the shoulders back at the group origin
    m.position.y += base;
    wing = m; g.add(m);
    return true;
  };

  let active = false, v = 0, vy = 0, hdg = 0, bank = 0, open = 0, launchT = 0;

  const ground = (x, z) => Math.max(sample(x, z).h, WATER_LEVEL);
  const clearance = () => P.y - ground(P.x, P.z);
  /** a slope falling away in front of you: somewhere to run off */
  const launchEdge = () => {
    const s = Math.sin(P.face), c = Math.cos(P.face), h0 = sample(P.x, P.z).h;
    return h0 - sample(P.x + s * 14, P.z + c * 14).h > 5 && h0 - sample(P.x + s * 30, P.z + c * 30).h > 9;
  };

  function canDeploy() {
    if (active || P.swim || P.riding || progress.state.lvl < GLIDE_LVL) return false;
    if (!P.grounded) return clearance() > DEPLOY_CLEAR && P.vy < 2;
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
    return true;
  }

  function land(water) {
    active = false; g.visible = false;
    P.vy = 0; P.jumping = false;
    const s = Math.sin(hdg), c = Math.cos(hdg);
    if (water) {
      P.swim = true; P.y = SWIM_Y; P.vx = s * 1.2; P.vz = c * 1.2;
      fx.splash(P.x, WATER_LEVEL + 0.1, P.z, 10);
    } else {
      P.grounded = true; P.y = sample(P.x, P.z).h;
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
    const trim = bar ? BAR : TRIM;
    v += (trim - v) * Math.min(1, dt * 0.7);
    let sink = (bar ? BAR_SINK : SINK) / Math.max(0.6, Math.cos(bank)) ** 2; // load factor in a turn
    // ridge lift: the slope you fly toward pushes air up it
    const s = Math.sin(hdg), c = Math.cos(hdg);
    const hHere = sample(P.x, P.z).h, hAhead = sample(P.x + s * 18, P.z + c * 18).h;
    const rise = (hAhead - hHere) / 18;
    const near = Math.max(0, 1 - clearance() / 60); // strongest close over the slope
    const lift = rise > 0.12 ? Math.min(2.4, rise * 3.2) * near : 0;
    const target = -sink + lift;
    vy += (target - vy) * Math.min(1, dt * (open < 1 ? 1.1 : 1.6)); // the opening shock brakes a fall over a second

    // move
    P.vx = s * v; P.vz = c * v; P.vy = vy;
    P.x += P.vx * dt; P.z += P.vz * dt; P.y += vy * dt;
    P.face = hdg; P.grounded = false; P.swim = false;

    // the ground (or the sea) comes up: land
    const gH = sample(P.x, P.z).h;
    if (gH < SWIM_DEPTH && P.y <= SWIM_Y + 0.25) { land(true); return null; }
    if (P.y <= gH + 0.04 && launchT > 0.5) { land(false); return null; }
    if (P.y < gH) P.y = gH; // brushing the hill on the run-off

    // the wing above: over the shoulders, rolled with the bank, a little pitch with speed
    g.position.set(P.x, P.y + SHOULDER, P.z);
    g.rotation.set(-0.05 - (v - TRIM) * 0.02, hdg, -bank * 0.9);
    const sc = 0.35 + 0.65 * open; // it unfurls as it fills
    g.scale.set(sc, 0.6 + 0.4 * open, 1);
    if (Math.random() < dt * 0.6 && Math.abs(v) > 10) fx.smoke(P.x - s * 0.5, P.y + 0.4, P.z - c * 0.5, 1);
    return flyPose(bank, now);
  }

  return {
    get active() { return active; },
    /** a stand-in wing over another player who is flying */
    ghost() {
      const gg = new THREE.Group();
      gg.rotation.order = 'YXZ';
      const m = models && models.make('paraglider', { fit: 'x', size: 7.47, center: false, ground: true });
      if (m) { m.position.y += -0.65; gg.add(m); }
      scene.add(gg);
      let lastF = null, bk = 0;
      return {
        place(q, dt) {
          if (lastF !== null) { let d = q.f - lastF; d = Math.atan2(Math.sin(d), Math.cos(d)); bk += (Math.max(-0.5, Math.min(0.5, (d / Math.max(dt, 1e-3)) * 0.9)) - bk) * Math.min(1, dt * 3); }
          lastF = q.f;
          gg.position.set(q.x, q.y + SHOULDER, q.z);
          gg.rotation.set(-0.05, q.f, -bk * 0.9);
          return flyPose(bk, performance.now());
        },
        show(on) { gg.visible = on; },
        dispose() { scene.remove(gg); },
      };
    },
    /** heading to show on screen while flying (km/h, m/s up or down) */
    get readout() { return active ? { speed: v * 3.6, climb: vy } : null; },
    canDeploy, deploy, update,
    /** stow the wing without landing (a respawn, the title screen) */
    reset() { active = false; g.visible = false; },
  };
}
