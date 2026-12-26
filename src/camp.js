// Your camp out in the world: a tent you pitch and sleep in, and a telescope you set up to read the
// night sky. Both are real CC0 models (public/assets/models, see LICENSES.md), both are solid things
// the walker bumps into, and both are remembered in the save.
//
//   E by the tent      rest: a long fade, a rested buff (+speed) and a little XP, once in a while
//   E by the telescope look up: the eye goes to a wide round glass on a sky full of stars and the Milky Way
//                      (starglass.js). Sweep it about (drag, or the stick); hold a constellation in the
//                      middle and it lights up, its lines draw in and its name comes up. The first time,
//                      it is written in the journal and pays XP.
//
// The tent is pitched from the Camp menu (8 wood) and the telescope set up there too (5 wood, iron,
// crystal). Pitching again moves them.
import * as THREE from 'three';
import { models } from './glb.js';
import { sample } from './world.js';
import { SKY, createStarGlass, GLASS_FOV } from './starglass.js';

import { t as tt } from './i18n.js';

const STUFF = { wood: 'Wood', iron: 'Iron ore', quartz: 'Crystal', copper: 'Copper ore', coal: 'Coal' };
const costLine = (cost, count) => Object.entries(cost).map(([k, v]) => `${tt(STUFF[k] || k)} ${count(k)}/${v}`).join(' · ');

export const TENT_COST = { wood: 8 };
export const SCOPE_COST = { wood: 5, iron: 1, quartz: 1 };
export const REST_MS = 6 * 60e3; // the tent will rest you again after this long
export const REST_BUFF = { k: 0.12, secs: 240 }; // +12% pace for four minutes
export const REST_XP = 12;
export const STAR_XP = 25;

/** the eight constellations the telescope can find, with a line of their own; their stars are real ones
 *  (starglass.js: right ascension, declination, brightness) */
const NAMES = {
  plough: ['The Plough', 'Seven stars that point the way north'],
  hunter: ['The Hunter', 'A belt of three, a sword below it'],
  swan: ['The Swan', 'A long cross flying down the river of stars'],
  crown: ['The Crown', 'A small arc of stars, like a jewelled half-ring'],
  serpent: ['The Serpent', 'It coils up from the horizon, holding a cup'],
  ship: ['The Ship', 'A broad hull of dim stars, and a mast'],
  twins: ['The Twins', 'Two pale stars side by side, hands together'],
  lantern: ['The Lantern', 'One bright star in a little square of four'],
};
export const CONSTELLATIONS = SKY.map((c) => ({ id: c.id, name: NAMES[c.id][0], line: NAMES[c.id][1], stars: c.stars, lines: c.lines }));
const STAR_OF = Object.fromEntries(CONSTELLATIONS.map((c) => [c.id, c]));

/* a resting pose: down on one knee inside the tent door, then sitting */
const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };
const REST = { ...STAND, drop: -0.72, back: -0.28, lean: 0.12, legL: -1.9, legR: -1.75, kneeL: 1.45, kneeR: 1.4, armLX: -0.75, armRX: -0.75, armLZ: 0.12, armRZ: -0.12, elbowL: -0.6, elbowR: -0.6, headX: 0.2 };

/** how long the hands are busy: a tent is pitched in a couple of seconds, a telescope a little longer */
export const BUILD_SECS = { tent: 2.6, scope: 3.2 };

/** now defaults to this device's clock; the game hands in the shared server clock (see clock.js) */
export function createCamp({ scene, world, P, progress, fx, time = () => Date.now(), build = null, onFind = null, freeTent = () => false, freeScope = () => false, onScope = () => {}, warm = () => 1 }) {
  const group = new THREE.Group();
  scene.add(group); group.name ||= 'camp'; // (?perf names it)
  let tent = null, scope = null; // { x, y, z, face, g }
  let resting = 0, restPhase = '', restDone = false; // seconds into a rest
  let campJob = false; // a tent or a telescope going up behind the work gauge
  let observing = null, lookCool = 0; // at the eyepiece: { yaw, pitch, lock }
  let mixer = null, tilt = null; // the telescope's own tilt animation
  let lampPivot = null, lampGlow = null; // the lantern hanging by the tent, swinging a little
  const glass = createStarGlass(scene); // the sky in the telescope
  let camRef = null, fovSaved = null; // the camera's own field of view, given back when you step away
  const eye = new THREE.Vector3(), view = new THREE.Vector3();
  const fadeEl = typeof document !== 'undefined' ? document.getElementById('fade') : null;

  const starsSeen = () => (progress.state.stars ? [...progress.state.stars] : []);
  const bygone = (id) => starsSeen().includes(id);

  /* ---------------------------------- the tent ---------------------------------- */

  function clearGround(x, z, r = 1.2) {
    const h = sample(x, z).h;
    if (h < 0.25) return null; // in the water
    const e = r;
    const gx = sample(x + e, z).h - sample(x - e, z).h, gz = sample(x, z + e).h - sample(x, z - e).h;
    if (Math.hypot(gx, gz) / (2 * e) > 0.6) return null; // too steep to lie on
    if (world.nearestTree && world.nearestTree(x, z, r + 1)) return null;
    return h;
  }

  function pay(cost, what) {
    for (const [id, n] of Object.entries(cost)) if (progress.count(id) < n) {
      progress.toast(what, tt('Not enough materials'), costLine(cost, (k) => progress.count(k)));
      return false;
    }
    for (const [id, n] of Object.entries(cost)) progress.takeItem(id, n);
    return true;
  }

  /** what a piece of work needs, without taking it */
  function has(cost) { return Object.entries(cost).every(([id, n]) => progress.count(id) >= n); }
  function shortOf(cost, what) {
    progress.toast(what, tt('Not enough materials'), costLine(cost, (k) => progress.count(k)));
  }

  /** run a build behind the gauge; without a gauge (tests) it is done at once */
  function begin(label, secs, done) {
    if (!build || !build.start) return done();
    const ok = build.start({
      label, secs,
      done: () => { campJob = false; done(); },
      onCancel: () => { campJob = false; },
    });
    if (ok) { campJob = true; build.anchor(P.x, P.z); }
    return ok;
  }

  /** the tent and the little camp around it: a bedroll, a chair, a lantern by the door */
  /* your name, small, over your tent (a sprite: it faces the camera from any side) */
  let ownerName = '';
  function nameTag(name) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const c = cv.getContext('2d');
    c.font = '600 30px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    const w = Math.min(244, c.measureText(name).width + 28);
    c.fillStyle = 'rgba(12,14,16,.55)';
    c.beginPath(); c.roundRect ? c.roundRect(128 - w / 2, 10, w, 44, 22) : c.rect(128 - w / 2, 10, w, 44); c.fill();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(name, 128, 33, 230);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(1.05, 0.26, 1); sp.position.y = 2.9; sp.renderOrder = 3; sp.name = 'nameTag';
    return sp;
  }
  function tagTent(g, peak = g.userData.peak || 2.2, name = g.userData.owner ?? ownerName) {
    g.userData.peak = peak;
    const old = g.getObjectByName('nameTag');
    if (old) { g.remove(old); old.material.map.dispose(); old.material.dispose(); }
    if (!name) return;
    const tag = nameTag(name);
    tag.position.y = peak + 0.22; // just over the tent's peak
    g.add(tag);
  }
  function dressTent(g, name) {
    if (name !== undefined) g.userData.owner = name; // someone else's tent: their name over it
    const m = models.make('bellTent', { fit: 'x', size: 3.6 });
    let peak = 1.7;
    if (m) { m.updateMatrixWorld(true); const top = new THREE.Box3().setFromObject(m).max.y; if (isFinite(top)) peak = top; g.add(m); }
    else { // the model has not arrived yet: a canvas cone stands in for it
      const canvas = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.7, 9), new THREE.MeshLambertMaterial({ color: 0xc0764e }));
      canvas.position.y = 0.85; g.add(canvas);
    }
    tagTent(g, peak, g.userData.owner ?? ownerName);
    const bed = models.make('sleepingBag', { fit: 'z', size: 1.9 });
    if (bed) { bed.position.set(1.95, 0.02, 0.45); bed.rotation.y = 0.5; g.add(bed); }
    const chair = models.make('campChair', { fit: 'y', size: 0.86 });
    if (chair) { chair.position.set(-1.95, 0, 0.6); chair.rotation.y = -0.6; g.add(chair); }
    // the lantern hangs on a crooked pole by the door, so it can swing in the night air
    lampPivot = null; lampGlow = null;
    const pole = new THREE.Group();
    const wood = new THREE.MeshLambertMaterial({ color: 0x7d5c3a });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.62, 6), wood);
    shaft.position.y = 0.81; pole.add(shaft);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.46, 6), wood);
    arm.position.set(-0.21, 1.6, 0); arm.rotation.z = Math.PI * 0.5; pole.add(arm);
    pole.position.set(0.75, 0, 1.5);
    pole.rotation.y = 0.5;
    const hook = new THREE.Group(); // the swinging part: the lantern under the arm
    hook.position.set(-0.4, 1.56, 0);
    const lamp = models.make('campLantern', { fit: 'y', size: 0.34 });
    if (lamp) { lamp.position.y = -0.34; hook.add(lamp); }
    else {
      const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.22, 6), new THREE.MeshLambertMaterial({ color: 0x6c6a63 }));
      tin.position.y = -0.2; hook.add(tin);
    }
    lampGlow = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    lampGlow.position.y = -0.24; // in the glass, where the flame sits
    hook.add(lampGlow);
    pole.add(hook);
    g.add(pole);
    lampPivot = hook;
  }

  /** where a bit of the camp stands, once the group is turned to face the hiker */
  function localOf(x, z, face, lx, lz) {
    return { x: x + Math.cos(face) * lx + Math.sin(face) * lz, z: z - Math.sin(face) * lx + Math.cos(face) * lz };
  }

  /** pitch (or move) the tent just ahead of the hiker: checked now, stood up when the gauge fills */
  function pitchTent() {
    if (restPhase || observing || campJob) { progress.toast('Tent', tt('Finish what you are doing first'), tt('Step back from the telescope')); return false; }
    if (P.swim || !P.grounded) { progress.toast('Tent', tt("Can't pitch it here"), tt('Try dry land')); return false; }
    const x = P.x + Math.sin(P.face) * 2.4, z = P.z + Math.cos(P.face) * 2.4;
    const y = clearGround(x, z, 1.9);
    if (y === null) { progress.toast('Tent', tt('Not enough room here'), tt('Find flat, dry, open ground')); return false; }
    if (!tent && !freeTent() && !has(TENT_COST)) { shortOf(TENT_COST, 'Tent'); return false; }
    return begin(tt(tent ? 'Moving the tent' : 'Pitching the tent'), BUILD_SECS.tent, () => placeTent(x, y, z));
  }

  function placeTent(x, y, z) {
    if (!tent && !freeTent() && !pay(TENT_COST, 'Tent')) return false; // the wood was spent elsewhere meanwhile
    if (tent) { group.remove(tent.g); lampPivot = null; lampGlow = null; }
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const face = P.face + Math.PI; // the door looks back at you
    g.rotation.y = face;
    dressTent(g);
    group.add(g);
    tent = { x, y, z, face, g };
    progress.state.tent = { x, z, y, face };
    progress.toast('Tent', tt('Tent pitched'), '');
    progress.gain(8);
    return true;
  }

  /** a rest: the hero sits down, the screen dims, and the road feels shorter afterwards */
  function rest() {
    if (restPhase) return false;
    if (observing) return false; // the eye is still at the barrel: step back first (the panel says so)
    if (campJob || (build && build.busy)) return false;
    if (!tent) return false;
    const left = (progress.state.restAt || 0) + REST_MS - time();
    if (left > 0) {
      progress.toast('Tent', tt("You're already rested"), tt('Rest again in {n} min', { n: Math.ceil(left / 60000) }));
      return false;
    }
    P.vx = P.vz = 0;
    resting = 0; restPhase = 'down'; restDone = false;
    return true;
  }

  /* ---------------------------------- the telescope ---------------------------------- */

  function telescopeModel() {
    const g = new THREE.Group();
    const m = models.make('telescope', { fit: 'y', size: 1.7 });
    if (m) g.add(m);
    else {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.4, 8), new THREE.MeshLambertMaterial({ color: 0x39404c }));
      tube.position.y = 1.1; tube.rotation.z = 0.6; g.add(tube);
    }
    // the file brings its own 'tilt' clip: the barrel lifts to the sky while you look through it
    const clips = models.clips ? models.clips('telescope') : [];
    if (mixer) { mixer.stopAllAction(); mixer = null; tilt = null; }
    if (clips.length) {
      mixer = new THREE.AnimationMixer(g);
      tilt = mixer.clipAction(clips[0]);
      tilt.setLoop(THREE.LoopOnce, 1);
      tilt.clampWhenFinished = true;
      tilt.play();
      tilt.paused = true;
    }
    return g;
  }

  function setTelescope() {
    if (restPhase || observing || campJob) { progress.toast('Telescope', tt('Finish what you are doing first'), tt('Step back from the telescope')); return false; }
    if (P.swim || !P.grounded) { progress.toast('Telescope', tt("Can't set it up here"), tt('Try dry land')); return false; }
    const x = P.x + Math.sin(P.face + 1.6) * 2.2, z = P.z + Math.cos(P.face + 1.6) * 2.2;
    const y = clearGround(x, z, 1.1);
    if (y === null) { progress.toast('Telescope', tt('Not enough room here'), tt('Find flat, dry, open ground')); return false; }
    if (!scope && !freeScope() && !has(SCOPE_COST)) { shortOf(SCOPE_COST, 'Telescope'); return false; }
    return begin(tt(scope ? 'Moving the telescope' : 'Setting up the telescope'), BUILD_SECS.scope, () => placeScope(x, y, z));
  }

  function placeScope(x, y, z) {
    if (!scope && !freeScope() && !pay(SCOPE_COST, 'Telescope')) return false;
    onScope();
    if (scope) group.remove(scope.g);
    const g = telescopeModel();
    g.position.set(x, y, z);
    g.rotation.y = P.face;
    group.add(g);
    scope = { x, y, z, g };
    progress.state.scope = { x, z, y };
    progress.toast('Telescope', tt('Telescope set up'), tt('On a clear night, look up · every star has a name'));
    progress.gain(8);
    return true;
  }

  /** look up: the eye to the glass, pointing the way the barrel faces */
  function look() {
    if (observing) return stopLooking();
    if (restPhase) return false; // a rest is in progress: lie still until it is done
    if (campJob || (build && build.busy)) return false; // something is going up under the gauge
    if (!scope) return false;
    observing = { yaw: P.face + Math.PI, pitch: 0.8, lock: -1, near: -1 };
    if (tilt) { tilt.reset(); tilt.paused = false; tilt.play(); } // the barrel lifts to the sky
    P.vx = P.vz = 0;
    if (!progress.state.stars) progress.state.stars = [];
    glass.show(true);
    fovSaved = null;
    const panel = document.getElementById('stars');
    if (panel) { panel.hidden = false; panel.classList.remove('found', 'near'); }
    writePanel();
    return true;
  }
  function stopLooking() {
    if (!observing) return false;
    observing = null;
    if (tilt) { tilt.paused = true; }
    glass.show(false);
    if (camRef && fovSaved !== null) { camRef.fov = fovSaved; camRef.updateProjectionMatrix(); }
    fovSaved = null;
    const panel = document.getElementById('stars');
    if (panel) { panel.hidden = true; panel.classList.remove('found', 'near'); }
    return true;
  }

  /** the glass's words: the one in the middle (its name and line), or a nudge, and the count */
  function writePanel() {
    const lockC = observing && observing.lock >= 0 ? CONSTELLATIONS[observing.lock] : null;
    const nameEl = document.getElementById('stName'), descEl = document.getElementById('stDesc'), cnt = document.getElementById('stCount'), hint = document.getElementById('stHint');
    if (nameEl) nameEl.textContent = lockC ? tt(lockC.name) : '';
    if (descEl) descEl.textContent = lockC ? tt(lockC.line) : '';
    if (hint) hint.textContent = lockC ? '' : observing && observing.near >= 0 ? tt('Something there · bring it to the middle') : tt('Drag to sweep the sky · find a constellation');
    if (cnt) cnt.textContent = tt('{n} of {all} constellations found', { n: starsSeen().length, all: CONSTELLATIONS.length });
    const panel = document.getElementById('stars');
    if (panel) { panel.classList.toggle('found', !!lockC); panel.classList.toggle('near', !lockC && !!observing && observing.near >= 0); }
  }

  /** where the middle of the glass points */
  function viewDir(out = view) {
    const o = observing;
    return out.set(Math.sin(o.yaw) * Math.cos(o.pitch), Math.sin(o.pitch), Math.cos(o.yaw) * Math.cos(o.pitch));
  }
  const PITCH_LO = 0.2, PITCH_HI = 1.5;

  /** a figure has come into the middle of the glass: the first time, it goes in the journal */
  function sighted(i) {
    const c = CONSTELLATIONS[i];
    if (!c) return;
    if (!bygone(c.id)) {
      progress.state.stars.push(c.id);
      progress.gain(STAR_XP);
      progress.toast('A constellation', tt(c.name), `${tt(c.line)} · +${STAR_XP} XP`);
      if (onFind) onFind(c, true);
    } else if (onFind) onFind(c, false);
  }

  /* ---------------------------------- walking into them ---------------------------------- */

  /* other players' tents and telescopes, as they tell us (net 'share'): drawn and solid, nothing more */
  const others = new Map(); // peer id → { tent: { x, y, z, face, g } | null, scope: { x, y, z, g } | null }
  function showOther(id, name, t, sc) {
    let o = others.get(id);
    if (!o) { o = { tent: null, scope: null }; others.set(id, o); }
    const same = (a, b) => a && b && Math.abs(a.x - b.x) < 0.05 && Math.abs(a.z - b.z) < 0.05;
    if (!same(o.tent, t)) {
      if (o.tent) { group.remove(o.tent.g); o.tent = null; }
      if (t) {
        const g = new THREE.Group(), y = sample(t.x, t.z).h;
        g.position.set(t.x, y, t.z); g.rotation.y = t.face || 0;
        const keep = [lampPivot, lampGlow]; // dressing a tent takes over the lantern that swings: keep ours
        dressTent(g, name);
        [lampPivot, lampGlow] = keep;
        g.userData.dressed = !!models.ready;
        group.add(g); o.tent = { x: t.x, y, z: t.z, face: t.face || 0, g };
        if (world.hideTreesNear) world.hideTreesNear(t.x, t.z, 2.2);
      }
    } else if (o.tent && o.tent.g.userData.owner !== name) tagTent(o.tent.g, undefined, name);
    if (!same(o.scope, sc)) {
      if (o.scope) { group.remove(o.scope.g); o.scope = null; }
      if (sc) { const g = telescopeModel(), y = sample(sc.x, sc.z).h; g.position.set(sc.x, y, sc.z); group.add(g); o.scope = { x: sc.x, y, z: sc.z, g }; }
    }
  }
  function hideOther(id) {
    const o = others.get(id);
    if (!o) return;
    if (o.tent) group.remove(o.tent.g);
    if (o.scope) group.remove(o.scope.g);
    others.delete(id);
  }
  function tentSolids(t, out) {
    out.push({ x: t.x, z: t.z, r: 1.7, top: t.y + 1.5, kind: 'tent' });
    const bed = localOf(t.x, t.z, t.face, 1.95, 0.45);
    out.push({ x: bed.x, z: bed.z, r: 0.5, top: t.y + 0.5, kind: 'bedroll' });
    const chair = localOf(t.x, t.z, t.face, -1.95, 0.6);
    out.push({ x: chair.x, z: chair.z, r: 0.34, top: t.y + 0.55, kind: 'chair' });
    const lamp = localOf(t.x, t.z, t.face, 0.75, 1.5);
    out.push({ x: lamp.x, z: lamp.z, r: 0.18, top: t.y + 1.7, kind: 'lantern-pole' });
  }

  /** solid circles: the tent is a big one, the telescope a small one */
  function colliders() {
    const out = [];
    for (const o of others.values()) {
      if (o.tent && Math.abs(o.tent.x - P.x) < 40 && Math.abs(o.tent.z - P.z) < 40) tentSolids(o.tent, out);
      if (o.scope) out.push({ x: o.scope.x, z: o.scope.z, r: 0.4, top: Infinity, kind: 'telescope' });
    }
    if (tent) {
      out.push({ x: tent.x, z: tent.z, r: 1.7, top: tent.y + 1.5, kind: 'tent' });
      const bed = localOf(tent.x, tent.z, tent.face, 1.95, 0.45);
      out.push({ x: bed.x, z: bed.z, r: 0.5, top: tent.y + 0.5, kind: 'bedroll' });
      const chair = localOf(tent.x, tent.z, tent.face, -1.95, 0.6);
      out.push({ x: chair.x, z: chair.z, r: 0.34, top: tent.y + 0.55, kind: 'chair' });
      const lamp = localOf(tent.x, tent.z, tent.face, 0.75, 1.5);
      out.push({ x: lamp.x, z: lamp.z, r: 0.18, top: tent.y + 1.7, kind: 'lantern-pole' });
    }
    if (scope) out.push({ x: scope.x, z: scope.z, r: 0.4, top: Infinity, kind: 'telescope' });
    return out;
  }

  /** the tent or the telescope within reach, if any (for the action button) */
  function nearTent(maxD = 2.6) { return tent && Math.hypot(tent.x - P.x, tent.z - P.z) < maxD ? tent : null; }
  function nearScope(maxD = 2.2) { return scope && Math.hypot(scope.x - P.x, scope.z - P.z) < maxD ? scope : null; }

  function nextConstellation() {
    const unseen = CONSTELLATIONS.filter((c) => !bygone(c.id));
    return unseen[0] || null;
  }

  return {
    get pitch() { return tent ? { ...tent, g: undefined } : null; },
    get scope() { return scope ? { ...scope, g: undefined } : null; },
    get observing() { return !!observing; },
    /** the constellation held in the middle of the glass, if any */
    get constellation() { return observing && observing.lock >= 0 ? CONSTELLATIONS[observing.lock] : null; },
    get busy() { return !!restPhase; },
    get building() { return campJob; },
    /** the telescope's own tilt clip is running (the barrel lifting to the sky) */
    get tilting() { return !!tilt && tilt.isRunning() && !tilt.paused; },
    pitchTent, rest, setTelescope, look, stopLooking,
    /** your tent (a pitched one is kept in the save and stands until you pitch it somewhere else): { x, y, z, face } */
    get tent() { return tent ? { x: tent.x, y: tent.y, z: tent.z, face: tent.face } : (progress.state.tent || null); },
    /** the name written over your tent */
    setOwner(name) { ownerName = (name || '').slice(0, 16); if (tent) tagTent(tent.g); },
    nearTent, nearScope, colliders, nextConstellation, showOther, hideOther,
    /** what others are shown of yours: your tent and telescope */
    get shareable() { return { tent: tent ? [+tent.x.toFixed(2), +tent.z.toFixed(2), +tent.face.toFixed(3)] : null, scope: scope ? [+scope.x.toFixed(2), +scope.z.toFixed(2)] : null }; },
    starsSeen, total: CONSTELLATIONS.length,
    /** after a save loads: put back a tent and a telescope that were left standing */
    restore() {
      const t = progress.state.tent, s = progress.state.scope;
      // a camp pitched before its models finished unpacking is dressed again now
      if (tent && !tent.g.userData.dressed) {
        while (tent.g.children.length) tent.g.remove(tent.g.children[0]);
        dressTent(tent.g);
        tent.g.userData.dressed = true;
      }
      for (const o of others.values()) if (o.tent && !o.tent.g.userData.dressed) {
        const g = o.tent.g, name = g.userData.owner, keep = [lampPivot, lampGlow];
        while (g.children.length) g.remove(g.children[0]);
        dressTent(g, name); [lampPivot, lampGlow] = keep; g.userData.dressed = true;
      }
      if (scope && !scope.g.userData.dressed) {
        while (scope.g.children.length) scope.g.remove(scope.g.children[0]);
        scope.g.add(telescopeModel());
        scope.g.userData.dressed = true;
      }
      if (t && !tent) {
        const g = new THREE.Group();
        g.position.set(t.x, t.y, t.z);
        const face = t.face || 0;
        g.rotation.y = face;
        dressTent(g);
        group.add(g); tent = { ...t, face, g };
        if (world.hideTreesNear) world.hideTreesNear(t.x, t.z, 2.2);
      }
      if (s && !scope) {
        const g = telescopeModel();
        g.position.set(s.x, s.y, s.z);
        group.add(g); scope = { ...s, g };
      }
    },
    /** the camera in the telescope: the eye at the eyepiece, looking where you have swung the glass.
     *  away: the glass is turned on someone else (watcher.js), so the sky is put away meanwhile */
    aim(camera, now, away = false) {
      if (!observing || !scope) return;
      glass.group.visible = !away;
      if (away) return;
      if (fovSaved === null) { camRef = camera; fovSaved = camera.fov; }
      eye.set(scope.x + Math.sin(P.face + Math.PI) * 0.55, scope.y + 1.75, scope.z + Math.cos(P.face + Math.PI) * 0.55);
      viewDir();
      camera.position.copy(eye);
      camera.lookAt(eye.x + view.x, eye.y + view.y, eye.z + view.z);
      if (Math.abs(camera.fov - GLASS_FOV) > 0.01) { camera.fov = GLASS_FOV; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
      glass.place(eye);
      void now;
    },
    /** a drag across the glass: the sky follows your finger, slowly, as a big lens magnifies */
    pan(dx, dy) {
      if (!observing) return;
      const k = 0.006 * GLASS_FOV / 60;
      observing.yaw -= dx * k;
      observing.pitch = Math.max(PITCH_LO, Math.min(PITCH_HI, observing.pitch - dy * k));
    },
    /** the stick (or W A S D) swings the glass steadily */
    steer(x, y, dt) {
      if (!observing || (Math.abs(x) < 0.08 && Math.abs(y) < 0.08)) return;
      const rate = 0.55;
      observing.yaw -= x * rate * dt;
      observing.pitch = Math.max(PITCH_LO, Math.min(PITCH_HI, observing.pitch - y * rate * dt));
    },
    /** testing aid: swing the glass straight at a constellation */
    pointAt(id, now = time()) {
      if (!observing) return false;
      const i = CONSTELLATIONS.findIndex((c) => c.id === id);
      if (i < 0) return false;
      const d = glass.centre(i, now / 1000);
      observing.yaw = Math.atan2(d.x, d.z);
      observing.pitch = Math.asin(Math.max(-1, Math.min(1, d.y)));
      return true;
    },
    glass,
    /** per-frame: a rest in progress, and the look-up timer */
    update(dt, now) {
      if (restPhase) {
        resting += dt;
        if (restPhase === 'down' && resting > 0.9) { if (fadeEl) fadeEl.classList.add('on'); restPhase = 'rest'; resting = 0; }
        else if (restPhase === 'rest' && resting > 1.5) {
          restPhase = 'up'; resting = 0; restDone = true;
          progress.state.restAt = time();
          const secs = REST_BUFF.secs * warm(); // (under a warm blanket: longer)
          progress.addBuff('speed', REST_BUFF.k, secs);
          progress.gain(REST_XP);
          progress.toast('Rested', tt('The road feels shorter'), tt('+{p}% pace for {m} min', { p: Math.round(REST_BUFF.k * 100), m: Math.round(secs / 60) }) + ` · +${REST_XP} XP`);
        } else if (restPhase === 'up' && resting > 0.5) {
          if (fadeEl) fadeEl.classList.remove('on');
          restPhase = ''; resting = 0;
        }
        return REST;
      }
      if (mixer) mixer.update(dt);
      // the lantern by the tent swings on its hook, slower than the fire flickers
      if (lampPivot) {
        const t = now / 1000;
        lampPivot.rotation.z = Math.sin(t * 0.9) * 0.075 + Math.sin(t * 2.3) * 0.012;
        lampPivot.rotation.x = Math.sin(t * 0.63 + 1.2) * 0.045;
        if (lampGlow) lampGlow.material.opacity = 0.44 + Math.sin(t * 3.1) * 0.07 + Math.sin(t * 7.7) * 0.03;
      }
      if (lookCool > 0) lookCool = Math.max(0, lookCool - dt);
      if (observing && (!scope || Math.hypot(scope.x - P.x, scope.z - P.z) > 3.2)) stopLooking(); // walked off
      // the glass reads the sky: what is near the middle, and what has just locked there
      if (observing) {
        const r = glass.update(dt, time() / 1000, viewDir());
        const was = observing.lock, wasNear = observing.near;
        observing.lock = r.lock; observing.near = r.near;
        if (r.found >= 0) sighted(r.found);
        if (was !== r.lock || wasNear !== r.near || r.found >= 0) writePanel();
      }
      void now;
      return null;
    },
    /** testing aid */
    debug() {
      return {
        tent: tent ? { x: +tent.x.toFixed(1), z: +tent.z.toFixed(1) } : null,
        scope: scope ? { x: +scope.x.toFixed(1), z: +scope.z.toFixed(1) } : null,
        stars: starsSeen().length, observing: observing ? (observing.lock >= 0 ? CONSTELLATIONS[observing.lock].id : '') : null, resting: restPhase, tilt: !!tilt,
      };
    },
    CONSTELLATIONS,
  };
}
