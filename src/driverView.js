// The driver's seat. On the trail buggy a button (or F) swaps the camera behind you for the view from the saddle:
// the eye where the rider's head is, looking out over the bars, the hands on the grips, the ground coming at you.
// The screen goes dark for a moment each way and nothing answers the controls meanwhile; the ride keeps doing
// what it was doing. In the seat the HUD steps back to the map, the radio, the gear and this button, Get off
// takes Jump's place and the lights stay; the camera turns with the stick and turning it doesn't change your way
// (main.js applies that over the player's own settings, which come back with the camera behind).
import * as THREE from 'three';
import { createBuggyCockpit } from './buggyCockpit.js';

// where the eyes are in the buggy's own frame (measured off the seated rider: head pivot 1.34 m up, 0.005 m back).
// A touch above and behind the head itself, as a seated rider sees over the bars: forward of it the bars fill the
// view, further back the collar comes into it
const EYE = new THREE.Vector3(0, 1.6, -0.2);
const NEAR = 0.07;        // the bars are half a metre off: the usual near plane would cut into them
const TILT = 0.7;         // how much of the hull's pitch and roll the eye takes (a head steadies itself a little)
const PITCH_LO = -0.75;   // looking up as far as this
const LOOK_DOWN = 0.26;   // and down no further than this past the resting view (any further and the body below looks wrong)
const BARS = Math.atan2(0.4, 0.6); // how far below level the bars are from the eye
const HFOV = 95;          // aimed-for width of view (degrees), within…
const VFOV_MIN = 60, VFOV_MAX = 84;
const vfovFor = (aspect) => THREE.MathUtils.clamp(2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(HFOV / 2)) / Math.max(0.2, aspect))), VFOV_MIN, VFOV_MAX);
/** the resting view: as near level as lets the bars and the hands still show along the bottom of the screen
 *  (an upright phone, with its tall view, looks almost straight ahead; one on its side tips down a little) */
const pitch0 = (aspect) => Math.max(0.02, BARS - THREE.MathUtils.degToRad(vfovFor(aspect) / 2) * 0.82);
const FADE_MS = 460;      // #fade's own transition (style.css), and a breath in the dark
const DARK_MS = 140;

export function createDriverView({ camera, cam, hero, vehicles, renderer = null, daylight = () => 1, tt = (s) => s, onChange = () => {} }) {
  const doc = typeof document !== 'undefined' ? document : null;
  const btn = doc && doc.getElementById('viewBtn'), fade = doc && doc.getElementById('fade');
  let on = false, locked = false, held = null, pitch3p = cam.pitch, near0 = camera.near, fov0 = camera.fov;
  const pos = new THREE.Vector3(), qLook = new THREE.Quaternion(), qTilt = new THREE.Quaternion(), qYaw = new THREE.Quaternion();
  const ident = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), up = new THREE.Vector3(0, 1, 0);
  // the close-up buggy (made the first time you sit in it) and what it stands in for
  let rig = null, body = null;
  const shoulders = [new THREE.Vector3(), new THREE.Vector3()], lengths = [0.3, 0.28], tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  function dress(on) {
    const v = vehicles.vehicle;
    if (on && v) {
      if (!rig) rig = createBuggyCockpit({ renderer });
      // the rider's arm lengths, measured before they fold away, and the jacket's colours for the drawn sleeves
      hero.bone('upperArmL', tmpA); hero.bone('foreArmL', tmpB); lengths[0] = tmpA.distanceTo(tmpB);
      hero.bone('handL', tmpA); lengths[1] = tmpA.distanceTo(tmpB);
      rig.dressArms(hero.partColor('top'), hero.partColor('armband'));
      v.g.add(rig.group);
      body = v.g.getObjectByName('rideBody');
      if (body) body.visible = false;
    } else {
      if (rig) rig.group.removeFromParent();
      if (body) body.visible = true;
      body = null;
    }
    hero.hideParts(['hands', 'glove', 'pack', 'sling', 'rope'], on && !!v); // (and what hangs right behind the eyes)
    hero.hideArms(on && !!v);
  }

  const can = () => vehicles.riding && vehicles.rideKind === 'buggy';

  function paint() {
    if (!btn) return;
    btn.hidden = !can() && !on;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', on);
    const lbl = btn.querySelector('b'); // what a tap does: into the seat, or back behind
    if (lbl) lbl.textContent = tt(on ? '3rd person' : '1st person');
    btn.setAttribute('aria-label', tt(on ? 'Back to the view from behind' : "The view from the driver's seat"));
    btn.title = `${btn.getAttribute('aria-label')} (F)`;
  }

  /** straight in or out, no fade */
  function set(want) {
    want = !!want && can();
    if (want === on) { paint(); return; }
    on = want;
    if (on) {
      pitch3p = cam.pitch; near0 = camera.near; fov0 = camera.fov;
      const v = vehicles.vehicle;
      if (v) cam.yaw = v.hdg + Math.PI; // eyes front
      cam.pitch = pitch0(camera.aspect);
      camera.near = NEAR;
      dress(true);
    } else {
      cam.pitch = pitch3p; // the camera comes back behind you, looking the way you were looking
      camera.near = near0; camera.fov = fov0;
      dress(false);
    }
    camera.updateProjectionMatrix();
    hero.hideHead(on);
    if (doc) doc.body.classList.toggle('fpv', on);
    paint();
    onChange(on);
  }

  /** into the dark, change over (then run `during`), and back out; the controls wait for all of it */
  function swap(want, during) {
    if (locked) return false;
    if (!fade) { if (during) during(); set(want); return true; }
    locked = true;
    doc.body.classList.add('view-lock');
    fade.classList.add('on', 'block');
    setTimeout(() => {
      try { if (during) during(); } finally { set(want); }
      setTimeout(() => {
        fade.classList.remove('on');
        setTimeout(() => { locked = false; held = null; fade.classList.remove('block'); doc.body.classList.remove('view-lock'); paint(); }, FADE_MS);
      }, DARK_MS);
    }, FADE_MS);
    return true;
  }

  if (btn) btn.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
  function toggle() { if (!locked && (on || can())) swap(!on); }

  paint();
  return {
    /** the eye is in the seat */
    get on() { return on; },
    /** changing over: nothing answers the controls */
    get locked() { return locked; },
    toggle,
    /** leave the seat (and do `during` in the dark: getting off) */
    leave(during) { if (on) return swap(false, during); if (during) during(); return true; },
    /** while changing over the ride keeps the last thing the stick asked of it */
    hold(wish) { if (!locked) { held = wish; return wish; } return held; },
    /** every frame: out at once if the ride has gone from under you (a respawn, a travel, the Ride panel) */
    check() {
      if (on && !can() && !locked) {
        set(false);
        if (fade) { fade.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => fade.classList.remove('on'))); }
      } else if (btn && btn.hidden === can() && !on) paint();
    },
    /** look about: the same drag as behind you, kept to what a seated head can do */
    clampPitch(p) { return Math.max(PITCH_LO, Math.min(pitch0(camera.aspect) + LOOK_DOWN, p)); },
    /** put the camera at the rider's eyes. settle: the view drifts back to the road ahead (the stick is in use
     *  and the thumb has left the view a while) */
    aim(dt, settle) {
      const v = vehicles.vehicle;
      if (!on || !v) return false;
      if (settle) cam.pitch += (pitch0(camera.aspect) - cam.pitch) * Math.min(1, dt * 1.6);
      cam.pitch = this.clampPitch(cam.pitch);
      v.g.updateMatrixWorld();
      if (rig) rig.update(v, dt, { day: daylight(), lamps: !!(v.lamps && v.lamps.on), shoulders: [hero.bone('upperArmL', shoulders[0]), hero.bone('upperArmR', shoulders[1])], lengths });
      pos.copy(EYE).applyMatrix4(v.g.matrixWorld);
      // the hull's tilt, in the world's frame, taken in part: its quaternion with the heading taken out
      qYaw.setFromAxisAngle(up, -v.hdg);
      qTilt.copy(v.g.quaternion).multiply(qYaw);
      qTilt.slerpQuaternions(ident, qTilt, TILT);
      eul.set(-cam.pitch, cam.yaw, 0, 'YXZ');
      qLook.setFromEuler(eul);
      camera.position.copy(pos);
      camera.quaternion.copy(qTilt).multiply(qLook);
      // as wide a view as the screen allows: the same width across, phone upright or on its side
      const vf = vfovFor(camera.aspect);
      if (Math.abs(camera.fov - vf) > 0.05) { camera.fov = vf; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
      return true;
    },
    /** testing aid: move the eye ([x, y, z] in the ride's frame) */
    tuneEye(x, y, z) { EYE.set(x, y, z); },
    /** where the eye is (for the trees that fade between the hero and the camera: none, here) */
    get eye() { return pos; },
  };
}
