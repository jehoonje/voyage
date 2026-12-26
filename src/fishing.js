// Fishing from the bank, or from a raft or boat lying still (never while swimming).
//  cast → wait (the float bobs; small nibbles tease) → BITE (the float plunges: strike now) →
//  small fish come straight in; bigger or rarer ones fight: hold to reel, ease off when the line
//  gets tight or it snaps → reel in → show the catch (a big one is held overhead for everyone to see).
// What bites depends on the water (sea / river), the land around it, the shared time of day and the weather.
import * as THREE from 'three';
import { fishFigure, wantFish } from './seaFish.js';
import { sample, biome } from './world.js';
import { boggy } from './swamp.js';
import { partOfDay } from './clock.js';
import { trophyPose } from './emotes.js';
import { t as tt } from './i18n.js';
import { sfx } from './sfx.js';


/**
 * model: which fish (seaFish.js); stretch: longer than its cm would make it (a mere line of a fish); glow: emissive
 * cm: size range; where: weight by water; near: needs this terrain close by; when: parts of day; weather
 * fight: 0 = comes straight in, otherwise how hard it pulls
 */
export const SPECIES = {
  minnow: { label: 'Minnow', model: 'minnow', cm: [12, 22], xp: 10, rarity: 'Common', where: { river: 60, sea: 40 }, hint: 'Rivers and the sea, any time' },
  clown: { label: 'Clownfish', model: 'clown', cm: [9, 14], xp: 15, rarity: 'Common', where: { sea: 18 }, when: ['dawn', 'day', 'dusk'], hint: 'The sea, by day' },
  tang: { label: 'Blue tang', model: 'tang', cm: [18, 30], xp: 15, rarity: 'Common', where: { sea: 18 }, when: ['dawn', 'day', 'dusk'], hint: 'The sea, by day' },
  snapper: { label: 'Red snapper', model: 'snapper', cm: [35, 70], xp: 25, rarity: 'Uncommon', where: { sea: 14, river: 20 }, fight: 0.5, hint: 'Rivers and the sea' },
  sunfish: { label: 'Sunfish', model: 'sunny', cm: [25, 45], xp: 30, rarity: 'Uncommon', where: { sea: 16 }, near: 'desert', when: ['day'], fight: 0.45, hint: 'Sea off desert coasts, by day' },
  piranha: { label: 'Jungle piranha', model: 'piranha', cm: [15, 30], xp: 30, rarity: 'Uncommon', where: { river: 18 }, near: 'jungle', fight: 0.55, hint: 'Jungle rivers' },
  frostchar: { label: 'Frost char', model: 'char', cm: [30, 60], xp: 35, rarity: 'Uncommon', where: { river: 16, sea: 10 }, near: 'snow', fight: 0.55, hint: 'Cold water below snowy peaks' },
  goldcarp: { label: 'Golden carp', model: 'carp', cm: [50, 90], xp: 80, rarity: 'Rare', where: { river: 7 }, when: ['dawn', 'dusk'], fight: 0.75, hint: 'Rivers at dawn and dusk' },
  moonfin: { label: 'Moonfin', model: 'moonfin', glow: 0x1d3150, cm: [40, 80], xp: 80, rarity: 'Rare', where: { river: 7, sea: 5 }, when: ['night'], fight: 0.8, hint: 'Any water, only at night' },
  stormeel: { label: 'Storm eel', model: 'eel', stretch: [2.4, 2.4, 2.4], cm: [60, 120], xp: 100, rarity: 'Rare', where: { sea: 9 }, weather: ['rain', 'storm'], fight: 0.95, hint: 'The sea in rain or storm' },
};
const ROD_LEN = 2.3, RELEASE_AT = 1.85, FLIGHT = 0.6;
const WAIT = [1.5, 4.5], STRIKE = 1.0;

/** a fish of this species, as the rod brings it in (also the museum's mounted ones) */
export const fishMeshOf = (id) => fishFigure(SPECIES[id].model, SPECIES[id].glow);

/** the whole body whipping from side to side: k: how hard */
function thrash(m, dt, k) { const u = m.userData.swim; if (!u) return; u.uSwimT.value += dt * (2 + 3.5 * k); u.uSwimA.value += (0.16 * k - u.uSwimA.value) * Math.min(1, dt * 8); u.uBody.value.x = Math.sin(u.uSwimT.value * 2.6) * 0.5 * k; }

/** what kind of land is close to a fishing spot (for the near-terrain fish) */
function surroundings(x, z) {
  const near = new Set();
  for (const [dx, dz] of [[0, 0], [30, 0], [-30, 0], [0, 30], [0, -30], [60, 60], [-60, -60], [60, -60], [-60, 60]]) near.add(biome(sample(x + dx, z + dz)));
  return near;
}

export function createFishing({ scene, P, hero, progress, fx, getWeather, onPickup, onCatch, onState, gifts = { bite: () => 1, strain: () => 1, glow: () => 0 } }) {
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.022, ROD_LEN, 6).translate(0, ROD_LEN / 2, 0), new THREE.MeshLambertMaterial({ color: 0x3a2a1c }));
  rod.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 8).translate(0, 0.25, 0), new THREE.MeshLambertMaterial({ color: 0x1c1c1c })));
  const float = new THREE.Group();
  float.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe8352a })));
  float.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xf4f2ea })));
  for (const m of float.children) { m.material.emissive.setHex(0x9ce84a); m.material.emissiveIntensity = 0; } // (a glow float: folk/rewards.js)
  const SEG = 18, linePos = new Float32Array((SEG + 1) * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xe8e8e0, transparent: true, opacity: 0.75 }));
  line.frustumCulled = false;
  const caught = {};
  const fishOf = (n) => { let m = caught[n]; if (!m) { m = caught[n] = fishMeshOf(n); m.visible = false; m.rotation.order = 'YXZ'; scene.add(m); } return m; }; // (made when first caught)
  rod.visible = float.visible = line.visible = false;
  scene.add(rod, float, line);

  // the fight meter (tension + how far it's come in), shown above the action button
  const meter = document.getElementById('fishMeter'), tensEl = document.getElementById('fmTension'), progEl = document.getElementById('fmProgress');

  let state = 'off', t = 0, biteAt = 0, nibbles = [], spot = null, catchName = null, catchCm = 0, water = 'sea', near = new Set();
  const topBox = new THREE.Box3(); let topOff = null; // how high the character's hat reaches
  let hold = false, pull = 0, tension = 0, snapT = 0, surge = 0, surgeT = 0, fightT = 0, big = false, pose = null;
  const lo = new THREE.Vector3(), hi = new THREE.Vector3(), dir = new THREE.Vector3(), tip = new THREE.Vector3(), fp = new THREE.Vector3(), from = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const setState = (s) => { state = s; t = 0; onState && onState(s); };

  // fishing from a boat at rest: seated, the line goes out the way you face (legs stay put, only the arms cast)
  let boat = null;
  const afloat = () => !!(boat && boat.aboard);
  const play = (name, o = {}) => hero.play(name, { ...o, upper: afloat() });
  function spotFromBoat() {
    if (!boat.still) return null;
    for (const da of [0, 0.3, -0.3, 0.6, -0.6]) {
      const a = P.face + da, sx = Math.sin(a), sz = Math.cos(a);
      for (const d of [6, 5, 4, 3.2]) {
        const x = P.x + sx * d, z = P.z + sz * d, s = sample(x, z);
        if (s.h < -0.7) return { x, z, river: !!s.riv };
      }
    }
    return null;
  }

  // a cast reaches this far; a gently shelving beach often only gets deep enough a little way out
  const REACH = 13, DEEP = -0.7;
  function findSpot() {
    if (bogHere()) return null; // (no fishing in a swamp: bogHere)
    if (afloat()) return spotFromBoat();
    if (P.swim || !P.grounded || sample(P.x, P.z).h < -0.3) return null;
    for (const da of [0, 0.35, -0.35, 0.7, -0.7]) {
      const a = P.face + da, sx = Math.sin(a), sz = Math.cos(a);
      for (let d = 2.5; d <= REACH; d += 0.5) {
        const x = P.x + sx * d, z = P.z + sz * d, s = sample(x, z);
        if (s.h < DEEP) {
          const d2 = Math.min(REACH, d + 1.5), s2 = sample(P.x + sx * d2, P.z + sz * d2); // a little further out if still water
          return s2.h < DEEP ? { x: P.x + sx * d2, z: P.z + sz * d2, river: !!s2.riv } : { x, z, river: !!s.riv };
        }
      }
    }
    return null;
  }
  /** in a swamp, or facing its water: no fishing there (main.js says so rather than nothing) */
  function bogHere() {
    if (boggy(sample(P.x, P.z))) return true;
    for (const d of [3, 6, 9]) if (boggy(sample(P.x + Math.sin(P.face) * d, P.z + Math.cos(P.face) * d))) return true;
    return false;
  }
  /** water in front of you, but nowhere deep enough for a fish within a cast */
  function shallowAhead() {
    if (bogHere() || afloat() || P.swim || !P.grounded || findSpot()) return false;
    for (const da of [0, 0.35, -0.35]) {
      const a = P.face + da;
      for (let d = 1.5; d <= 8; d += 0.5) if (sample(P.x + Math.sin(a) * d, P.z + Math.cos(a) * d).h < -0.05) return true;
    }
    return false;
  }

  /** the fish that can bite here and now, with their weights */
  function candidates() {
    const when = partOfDay(), wx = getWeather ? getWeather() : 'clear';
    return Object.entries(SPECIES).filter(([, s]) => (s.where[water] || 0) > 0
      && (!s.near || near.has(s.near)) && (!s.when || s.when.includes(when)) && (!s.weather || s.weather.includes(wx)));
  }
  let easy = false; // the first-visit tour: a minnow that comes straight in, so the first catch can't get away
  function pick() {
    const opts = candidates();
    if (easy && opts.some(([n]) => n === 'minnow')) return 'minnow';
    let r = Math.random() * opts.reduce((a, [, s]) => a + s.where[water], 0);
    for (const [n, s] of opts) { r -= s.where[water]; if (r <= 0) return n; }
    return opts[0][0];
  }

  function newWait(scale = 1) {
    const perk = progress.perks.bite, buff = progress.buff('bite').k;
    const w = (WAIT[0] + Math.random() * (WAIT[1] - WAIT[0])) * perk * (1 - buff) * scale * gifts.bite();
    biteAt = t + w;
    nibbles = [];
    const n = Math.floor(Math.random() * 3); // 0–2 little nibbles before the real bite
    for (let i = 0; i < n; i++) nibbles.push(t + w * (0.25 + 0.6 * Math.random()));
  }

  function end() {
    setState('off');
    rod.visible = float.visible = line.visible = false;
    for (const m of Object.values(caught)) m.visible = false;
    meter.hidden = true; hold = false; pose = null; topOff = null; // measured again next time (the look may change)
    play(null);
  }

  function updateRod() {
    hero.hand('R', lo); hero.hand('L', hi);
    const fw = new THREE.Vector3(Math.sin(P.face), 0, Math.cos(P.face));
    dir.copy(hi).sub(lo).normalize().multiplyScalar(1.2).addScaledVector(UP, 0.5).addScaledVector(fw, 0.35).normalize();
    if (state === 'fight') dir.addScaledVector(fw, 0.5 + tension * 0.6).normalize(); // the rod bends toward the fish
    rod.position.copy(lo).addScaledVector(dir, -0.25);
    rod.quaternion.setFromUnitVectors(UP, dir);
    tip.copy(rod.position).addScaledVector(dir, ROD_LEN);
  }

  function drawLine(slack) {
    const len = tip.distanceTo(float.position);
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG;
      fp.copy(tip).lerp(float.position, u);
      fp.y -= Math.sin(Math.PI * u) * len * 0.12 * slack;
      linePos.set([fp.x, fp.y, fp.z], i * 3);
    }
    lineGeo.attributes.position.needsUpdate = true;
  }

  function landed() {
    const sp = SPECIES[catchName], where = biome(sample(P.x, P.z));
    // leave 'reel' before anything else happens: whatever goes wrong below, this catch is paid out once
    big = sp.rarity === 'Rare' || catchCm >= sp.cm[0] + (sp.cm[1] - sp.cm[0]) * 0.8 || catchCm >= 60;
    setState(big ? 'trophy' : 'show');
    if (big) { play(null); rod.visible = float.visible = line.visible = false; }
    const log = progress.logCatch(catchName, catchCm, where);
    const kept = progress.addItem('fish_' + catchName, 1);
    progress.gain(sp.xp);
    const note = log.first ? tt('New in your field guide!') : log.record ? tt('New record! Your best was {cm} cm', { cm: log.prev }) : `+${sp.xp} XP`;
    progress.toast(sp.rarity === 'Rare' ? 'Rare catch!' : 'Catch!', `${tt(sp.label)} · ${catchCm} cm`, kept ? note : tt('Bag full · you let it go'));
    if (kept) onPickup && onPickup(`${sp.label} +1`);
    onCatch && onCatch({ species: catchName, cm: catchCm, big });
  }

  return {
    get active() { return state !== 'off'; },
    /** 'cast' | 'wait' | 'bite' | 'fight' | 'reel' | 'show' | 'trophy' | 'off' */
    get state() { return state; },
    /** a body pose while holding up a big catch (else null: the mocap clips drive the body) */
    get pose() { return pose; },
    /** the tour's first catch: no fight, no snapped line */
    setEasy(v) { easy = !!v; },
    canFish() { return state === 'off' && !!findSpot(); },
    /** facing water that is too shallow to fish in (say so, rather than nothing) */
    shallowAhead() { return state === 'off' && shallowAhead(); },
    /** in a swamp by its water (no fishing here) */
    bogAhead() { if (state !== 'off' || !bogHere()) return false; for (const d of [2, 4, 6, 9]) if (sample(P.x + Math.sin(P.face) * d, P.z + Math.cos(P.face) * d).h < -0.05) return true; return !!(boat && afloat()); },
    /** the rafts and boats, so you can fish from one that's lying still */
    setBoat(b) { boat = b; },
    /** what could bite here right now (for the field guide's "biting now" hint) */
    bitingNow() { const s = findSpot(); if (!s) return []; water = s.river ? 'river' : 'sea'; near = surroundings(s.x, s.z); return candidates().map(([n]) => n); },
    start() {
      spot = findSpot();
      if (!spot) return false;
      water = spot.river ? 'river' : 'sea';
      near = surroundings(spot.x, spot.z);
      if (!afloat()) { P.face = Math.atan2(spot.x - P.x, spot.z - P.z); P.vx = P.vz = 0; } // (on a boat you keep your seat)
      setState('cast'); wantFish();
      rod.visible = true;
      play('fishCast', { rate: 1.3 });
      return true;
    },
    /** the action button: strike on a bite; during a nibble you spook it; otherwise wind in */
    reel() {
      if (state === 'bite') {
        catchName = pick();
        const c = SPECIES[catchName];
        catchCm = Math.round(c.cm[0] + Math.pow(Math.random(), 1.6) * (c.cm[1] - c.cm[0])); // big ones are scarcer
        if (c.fight || catchCm >= 45) { // a fighter: hold to reel
          setState('fight'); pull = 0.08; tension = 0.25; snapT = 0; surge = 0; surgeT = 1 + Math.random(); fightT = 0;
          meter.hidden = false;
          play('fishReel', { rate: 1.6, loop: true });
          if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
          return;
        }
      } else if (state === 'wait' && nibbles.some((n) => Math.abs(t - n) < 0.45)) {
        progress.toast('Fishing', tt('Too early!'), tt('It was only nibbling · wait for the float to sink'));
        newWait(0.8);
        return;
      } else if (state === 'wait' || state === 'cast') {
        catchName = null;
      } else return;
      setState('reel');
      from.copy(float.position);
      play('fishReel', { rate: 2.2 });
    },
    /** testing aid: hold up a catch straight away */
    debugTrophy(name = 'moonfin', cm = 70) {
      catchName = name; catchCm = cm;
      const m = fishOf(name), len = cm / 100 * 1.6, sp = SPECIES[name];
      if (sp.stretch) m.scale.set(len * sp.stretch[0], len * sp.stretch[1], len * sp.stretch[2]); else m.scale.setScalar(len);
      m.visible = true; setState('trophy'); play(null);
    },
    /** holding the button during a fight reels in */
    setHold(on) { hold = on; },
    cancel() { if (state !== 'off' && state !== 'trophy') end(); },
    update(dt) {
      { const g = 0.9 * gifts.glow(); for (const m of float.children) m.material.emissiveIntensity = g; }
      if (state === 'off') return;
      t += dt;
      const now = performance.now() / 1000;
      if (state !== 'trophy') updateRod();
      if (state === 'cast') {
        if (hero.clipTime < RELEASE_AT) { float.visible = line.visible = false; }
        else {
          if (!float.visible) sfx.play('fishCast'); // the rod whips forward and the line goes out
          const u = Math.min(1, (hero.clipTime - RELEASE_AT) / (FLIGHT * 1.3));
          float.visible = line.visible = true;
          float.position.set(tip.x + (spot.x - tip.x) * u, tip.y + (0.02 - tip.y) * u + Math.sin(Math.PI * u) * 1.6, tip.z + (spot.z - tip.z) * u);
          drawLine(0.3);
          if (u >= 1) {
            fx.splash(spot.x, 0.05, spot.z, 5);
            sfx.play('fishSplash', { vol: 0.7 });
            setState('wait'); newWait();
            play('fishIdle', { loop: true });
          }
        }
      } else if (state === 'wait' || state === 'bite') {
        let y = 0.02 + Math.sin(now * 2.1) * 0.025;
        if (state === 'wait') {
          for (const n of nibbles) { const d = t - n; if (d > 0 && d < 0.35) y -= 0.05 * Math.sin((d / 0.35) * Math.PI); }
          if (nibbles.some((n) => t - n > 0 && t - n < dt * 1.5)) fx.splash(spot.x, 0.04, spot.z, 1);
          if (t > biteAt) {
            setState('bite');
            sfx.play('fishSplash', { vol: 0.45, rate: 1.25 }); // the float plunges
            fx.splash(spot.x, 0.05, spot.z, 6);
            if (navigator.vibrate) navigator.vibrate(120); // (Android browsers; the iOS app taps through the splash sound)
          }
        }
        if (state === 'bite') {
          y -= 0.22 * Math.min(1, t * 6) * (0.7 + 0.3 * Math.sin(t * 14)); // pulled right under
          if (t > STRIKE + progress.perks.strike) {
            progress.toast('Fishing', tt('It got away…'), tt('Strike the moment the float sinks'));
            setState('wait'); newWait();
          }
        }
        float.position.set(spot.x, y, spot.z);
        drawLine(1);
      } else if (state === 'fight') {
        fightT += dt;
        const sp = SPECIES[catchName], power = Math.max(0.35, sp.fight || 0.4);
        if ((surgeT -= dt) <= 0) { // the fish makes a run now and then
          surge = surge > 0 ? 0 : power;
          surgeT = surge ? 0.5 + Math.random() * 0.8 : 1.2 + Math.random() * 1.8;
          if (surge) fx.splash(float.position.x, 0.05, float.position.z, 4);
        }
        if (hold) { pull += dt * 0.2 * (1 - surge * 0.6); tension += dt * (0.32 + surge * 1.0) * gifts.strain(); }
        else { pull -= dt * (0.03 + surge * 0.08); tension -= dt * 0.75; }
        tension = Math.max(0, Math.min(1, tension)); pull = Math.max(0, Math.min(1, pull));
        snapT = tension >= 1 ? snapT + dt : 0;
        tensEl.style.height = tension * 100 + '%'; // the tension gauge stands upright at the side
        tensEl.classList.toggle('hot', tension > 0.8);
        progEl.style.width = pull * 100 + '%';
        meter.classList.toggle('surge', surge > 0);
        // the float drags about on the surface
        float.position.set(spot.x + Math.sin(now * 3) * 0.3 * (1 - pull), 0.02 - 0.06 * surge, spot.z + Math.cos(now * 2.3) * 0.3 * (1 - pull));
        float.position.lerp(tip, pull * 0.55);
        float.position.y = Math.min(float.position.y, 0.05);
        drawLine(0.15 * (1 - tension));
        if (snapT > 0.45) {
          progress.toast('Fishing', tt('The line snapped!'), tt('Ease off when the line turns red'));
          if (navigator.vibrate) navigator.vibrate(200);
          end(); return;
        }
        if (pull <= 0 && fightT > 5) { progress.toast('Fishing', tt('It got away…'), tt('Hold to reel in, let go when it pulls hard')); end(); return; }
        if (pull >= 1) { meter.hidden = true; setState('reel'); from.copy(float.position); play('fishReel', { rate: 2.2 }); }
      } else if (state === 'reel') {
        const u = Math.min(1, t / 1.4), k = u * u * (3 - 2 * u);
        float.position.copy(from).lerp(tip, k);
        float.position.y = Math.max(float.position.y, 0.02 + Math.sin(Math.PI * k) * 0.6 * k);
        drawLine(1 - k);
        if (catchName) {
          const m = fishOf(catchName), sp = SPECIES[catchName], len = catchCm / 100 * 1.6;
          m.visible = true;
          if (sp.stretch) m.scale.set(len * sp.stretch[0], len * sp.stretch[1], len * sp.stretch[2]); else m.scale.setScalar(len);
          m.position.copy(float.position).add(new THREE.Vector3(0, -m.scale.z * 0.5, 0));
          m.rotation.set(-Math.PI / 2, P.face, Math.sin(now * 9) * 0.3); thrash(m, dt, 1); // hanging by the mouth, thrashing
        }
        if (u >= 1) { if (catchName) landed(); else { progress.toast('Fishing', tt('Nothing this time'), tt('Cast again whenever you like')); end(); } }
      } else if (state === 'show') {
        const m = fishOf(catchName);
        m.position.copy(tip).add(new THREE.Vector3(0, -m.scale.z * 0.55, 0));
        m.rotation.z = Math.sin(now * 9) * 0.25 * Math.max(0, 1 - t); thrash(m, dt, Math.max(0, 1 - t * 0.7));
        float.position.copy(tip);
        drawLine(0);
        if (t > 1.4) end();
      } else if (state === 'trophy') {
        // held up overhead in both hands, lying across them
        pose = trophyPose(t);
        const m = fishOf(catchName);
        hero.hand('R', lo); hero.hand('L', hi);
        // raised over the head: the arms are short, so the fish sits just above the hat (never in the head),
        // centred over the hands and bobbing with them
        m.position.copy(lo).add(hi).multiplyScalar(0.5);
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        const gb = m.geometry.boundingBox, half = (gb.max.y - gb.min.y) * m.scale.y / 2;
        if (topOff === null) { topBox.setFromObject(hero.root); topOff = topBox.max.y - hero.root.position.y; } // hat top, in the rest pose
        m.position.y = Math.max(m.position.y, P.y + topOff) + half + 0.03 + Math.sin(t * 5.5) * 0.03;
        m.rotation.set(0, P.face + Math.PI / 2, Math.sin(now * 9) * 0.1 * Math.max(0, 1 - t / 2)); thrash(m, dt, 0.75 * Math.max(0, Math.sin(t * 3.1 + 0.6)) * Math.max(0, 1 - t / 3));
        if (t > 2.8) end();
      }
    },
  };
}
