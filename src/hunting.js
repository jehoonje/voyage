// Hunting: the rifle, the scope, your health, and the hunting grounds' edge.
//
//   · Hunting grounds (zones.js) open at Lv.6: below that their edge turns you back (on foot or riding).
//   · Inside one you can be hurt: wolves and bears come for you (animals.js). Health comes back slowly once you
//     are out of their ground and nothing has bitten you for a while; roast meat (or fish) by a fire to heal.
//     At zero you go down, wake at your tent (or the nearest plaza) and some of what you carried is lost.
//   · With the hunting rifle (crafted, Lv.6) you raise the scope inside a hunting ground: a little minigame.
//     The view swims with your breathing; hold your breath to steady it for a few seconds (then it shakes
//     while you catch it again), let the shot go, and work the bolt before the next. A head shot drops
//     anything; a body shot drops a deer, a hare or a wolf, and a boar or a bear may take more.
//     The shot carries: prey nearby bolts, predators come.
//   · Walk up to what you shot and dress it: meat, a hide, a stag's antlers, and XP.
//   · At sea it is a harpoon gun (작살총) instead: swimming or diving in the sea (under water too: the eye at the
//     diver's head, the breath and health still showing), from the same level, the same scope
//     (less glass to it), a shorter reach, a slower reload, the spear's line seen running out to what it struck (sea
//     life: seaLife.js). The sea's dangerous waters (zones.js, kind 'sea') are a hunting ground like any other.
import * as THREE from 'three';
import { sample, biome, WATER_LEVEL } from './world.js';
import { zoneAt, HUNT_LVL, noHunt } from './zones.js';
import { LAVA_HURT, LAVA_IN, wayOut } from './volcano.js';
import { nearestCamp } from './hubs.js';
import { SEA_SPECIES } from './seaLife.js';
import { t as tt } from './i18n.js';

export const MAX_HP = 100;
const ZOOM = 6, EYE = 1.55, RELOAD = 1.35, BREATH = 2.6, RANGE = 420;
const DIVE_EYE = 0.55; // under water the diver lies along the stroke: the eye is at the head, not a standing man's height
/** the harpoon gun: its glass, reload (s), reach (m), the spear's speed (m/s) */
export const HARPOON = { zoom: 3, reload: 2.1, range: 45, speed: 32 };
const SWAY = 0.0065;     // rad: how far the view drifts with each breath (at the scope's zoom, a slow figure of eight)
const REGEN = 2.5, REGEN_WAIT = 8; // health a second, once you have been left alone this long and are out of the ground
const LOSS = 0.3;        // share of each stack lost when you go down

export function createHunting({ P, progress, animals, hero, fx, work, crafting, tour, onRespawn, onChange, scene = null, ease = () => 1, bearCoat = () => 1, knife = () => 1 }) {
  const $ = (id) => document.getElementById(id);
  const scopeEl = $('scope'), hpEl = $('hp'), hpBar = $('hpBar'), hpTxt = $('hpTxt'), hurtEl = $('hurt');
  let hp = MAX_HP, lastHurt = -1e9, down = false, zone = null, gateSaid = -1e9, zoneSaid = null;
  // the scope
  let scoped = false, yaw = 0, pitch = 0, kick = 0, breath = 1, holding = false, winded = 0, reload = 0, swayT = 0, fov0 = 60, shake = 0;
  let range = 0, pending = null, noticeSaid = -1e9;

  /* ---------- sound: made here, not files (a crack and its echo off the hills; a bite) ---------- */
  let ac = null;
  const audio = () => {
    if (ac) return ac;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { ac = null; }
    return ac;
  };
  function noise(sec) {
    const c = audio(); if (!c) return null;
    const b = c.createBuffer(1, Math.ceil(c.sampleRate * sec), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function shotSound() {
    const c = audio(); if (!c) return;
    if (c.state === 'suspended') c.resume();
    const t = c.currentTime, src = c.createBufferSource(); src.buffer = noise(1.6);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(5200, t); lp.frequency.exponentialRampToValueAtTime(500, t + 0.35);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.55);
    const echo = c.createDelay(1); echo.delayTime.value = 0.32;
    const fb = c.createGain(); fb.gain.value = 0.28;
    const eg = c.createBiquadFilter(); eg.type = 'lowpass'; eg.frequency.value = 900;
    src.connect(lp); lp.connect(g); g.connect(c.destination);
    g.connect(echo); echo.connect(eg); eg.connect(fb); fb.connect(echo); eg.connect(c.destination);
    const thump = c.createOscillator(); thump.frequency.setValueAtTime(120, t); thump.frequency.exponentialRampToValueAtTime(38, t + 0.18);
    const tg = c.createGain(); tg.gain.setValueAtTime(0.7, t); tg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    thump.connect(tg); tg.connect(c.destination);
    src.start(t); thump.start(t); thump.stop(t + 0.25);
  }
  function boltSound(delay = 0) {
    const c = audio(); if (!c) return;
    const t = c.currentTime + delay;
    for (const [dt, f] of [[0, 2400], [0.18, 1600], [0.42, 2800]]) {
      const src = c.createBufferSource(); src.buffer = noise(0.05);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 6;
      const g = c.createGain(); g.gain.setValueAtTime(0.35, t + dt); g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.05);
      src.connect(bp); bp.connect(g); g.connect(c.destination); src.start(t + dt);
    }
  }
  /** a low growl: a wolf (or a bear) has seen you and is coming */
  function growlSound(big) {
    const c = audio(); if (!c) return;
    if (c.state === 'suspended') c.resume();
    const t = c.currentTime, o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(big ? 55 : 92, t); o.frequency.linearRampToValueAtTime(big ? 48 : 78, t + 1.1);
    const am = c.createGain(); am.gain.value = 0.55;
    const lfo = c.createOscillator(); lfo.frequency.value = big ? 14 : 21; const lg = c.createGain(); lg.gain.value = 0.45; lfo.connect(lg); lg.connect(am.gain);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = big ? 380 : 620; lp.Q.value = 3;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + 0.18); g.gain.setValueAtTime(0.32, t + 0.8); g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    o.connect(am); am.connect(lp); lp.connect(g); g.connect(c.destination); o.start(t); lfo.start(t); o.stop(t + 1.25); lfo.stop(t + 1.25);
  }
  function biteSound(big) {
    const c = audio(); if (!c) return;
    if (c.state === 'suspended') c.resume();
    const t = c.currentTime, o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(big ? 70 : 140, t); o.frequency.linearRampToValueAtTime(big ? 45 : 90, t + 0.4);
    const lfo = c.createOscillator(); lfo.frequency.value = 28; const lg = c.createGain(); lg.gain.value = big ? 25 : 40; lfo.connect(lg); lg.connect(o.frequency);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = big ? 500 : 900;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.45, t + 0.04); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    o.connect(lp); lp.connect(g); g.connect(c.destination); o.start(t); lfo.start(t); o.stop(t + 0.5); lfo.stop(t + 0.5);
  }

  function harpoonSound() { // a sharp thunk of the band, and the line hissing out
    const c = audio(); if (!c) return;
    if (c.state === 'suspended') c.resume();
    const t = c.currentTime, o = c.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    const g = c.createGain(); g.gain.setValueAtTime(0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.18);
    const src = c.createBufferSource(); src.buffer = noise(0.5);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 1.2;
    const hg = c.createGain(); hg.gain.setValueAtTime(0.0001, t); hg.gain.exponentialRampToValueAtTime(0.18, t + 0.03); hg.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    src.connect(bp); bp.connect(hg); hg.connect(c.destination); src.start(t);
  }

  /* ---------- the harpoon gun: a long barrel, a spear laid along it, a pistol grip; held like the rifle ---------- */
  const harpoon = (() => {
    const g = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color: 0x1f3540, roughness: 0.5 }), steel = new THREE.MeshStandardMaterial({ color: 0xb8c2c8, roughness: 0.3, metalness: 0.8 });
    const band = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 });
    const tube = (r0, r1, l, m, x, y, z, seg = 10) => { const t = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, l, seg).rotateX(Math.PI / 2), m); t.position.set(x, y, z); g.add(t); return t; };
    tube(0.016, 0.016, 0.62, body, 0, 0, 0.12);                   // the barrel
    tube(0.004, 0.004, 0.78, steel, 0, 0.022, 0.2, 6);            // the spear on top
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.05, 6).rotateX(Math.PI / 2), steel); tip.position.set(0, 0.022, 0.61); g.add(tip);
    tube(0.02, 0.02, 0.05, body, 0, 0, 0.44);                     // the muzzle
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.08, 0.03), body); grip.position.set(0, -0.045, -0.06); grip.rotation.x = 0.25; g.add(grip);
    for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.004, 4, 10, Math.PI), band); b.position.set(sx * 0.012, 0.03, 0.4); b.rotation.set(0, sx * Math.PI / 2, 0); g.add(b); }
    g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    g.visible = false;
    return g;
  })();
  // the spear in flight and its line back to the gun (only while one is out)
  const spear = new THREE.Group();
  { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xc8d2d8 })); spear.add(m);
    const tipM = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8eef2 })); tipM.position.z = 0.56; spear.add(tipM); }
  const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xe8e2d0, transparent: true, opacity: 0.7 }));
  line.frustumCulled = false; spear.visible = line.visible = false;
  if (scene) scene.add(spear, line);
  let flight = null; // { from, to, t, dur, back }
  /** in the sea (swimming or diving there): the harpoon gun, not the rifle */
  const atSea = () => !!P.swim && !P.riding && biome(sample(P.x, P.z)) === 'sea';
  const eyeY = () => P.y + (P.dive ? DIVE_EYE : EYE);
  let seaGun = false; // the scope that is up is the harpoon's

  /* ---------- the rifle in your hand ---------- */
  // a bolt-action hunting rifle with a scope, about a metre long, carried one-handed at your right side by its
  // balance point while you are in a hunting ground (character.js holds it: origin at the grip, muzzle down +z;
  // sizes are the character's own units, ×1.35 in the world)
  const rifle = (() => {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4428, roughness: 0.55 }), steel = new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.35, metalness: 0.8 });
    const box = (w, h, l, m, x, y, z, rx = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); b.position.set(x, y, z); b.rotation.x = rx; g.add(b); return b; };
    const tube = (r0, r1, l, m, x, y, z, seg = 10) => { const t = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, l, seg).rotateX(Math.PI / 2), m); t.position.set(x, y, z); g.add(t); return t; };
    const Z = -0.03; // the grip sits just ahead of the trigger guard, where it balances
    box(0.034, 0.072, 0.2, wood, 0, -0.03, Z - 0.29, 0.06);      // the butt stock, deeper toward the shoulder
    box(0.036, 0.08, 0.012, steel, 0, -0.034, Z - 0.395, 0.06);  // butt plate
    box(0.03, 0.04, 0.11, wood, 0, -0.008, Z - 0.15, -0.16);     // the wrist, sloping up into the action
    box(0.03, 0.034, 0.13, steel, 0, 0.008, Z - 0.03);           // receiver
    tube(0.004, 0.004, 0.03, steel, 0.024, 0.012, Z - 0.075, 6).rotation.set(0, Math.PI / 2, 0); // bolt handle
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), steel); knob.position.set(0.04, 0.008, Z - 0.075); g.add(knob);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.003, 5, 12, Math.PI), steel); guard.rotation.set(Math.PI, Math.PI / 2, 0); guard.position.set(0, -0.012, Z - 0.06); g.add(guard);
    box(0.032, 0.034, 0.22, wood, 0, -0.004, Z + 0.135);         // forend
    tube(0.0075, 0.0095, 0.3, steel, 0, 0.012, Z + 0.24, 8);      // barrel
    tube(0.012, 0.012, 0.15, steel, 0, 0.05, Z - 0.03);           // scope tube
    tube(0.019, 0.012, 0.045, steel, 0, 0.05, Z + 0.065);         // objective bell
    tube(0.012, 0.016, 0.03, steel, 0, 0.05, Z - 0.118);          // eyepiece
    box(0.01, 0.028, 0.012, steel, 0, 0.03, Z - 0.075); box(0.01, 0.028, 0.012, steel, 0, 0.03, Z + 0.02); // rings
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.016, 12), new THREE.MeshStandardMaterial({ color: 0x5a86a8, roughness: 0.1, metalness: 0.6 }));
    lens.position.set(0, 0.05, Z + 0.088); g.add(lens);
    g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    g.visible = false;
    return g;
  })();

  const has = () => !!(progress.state.craft && progress.state.craft.rifle);
  const lvlOk = () => progress.state.lvl >= HUNT_LVL;

  /* ---------- health ---------- */
  function setHp(v, why) {
    hp = Math.max(0, Math.min(MAX_HP, v));
    hud();
    if (hp <= 0 && !down) knockOut(why);
  }
  function hud() {
    const show = !!zone; // only in a hunting ground (outside one, whatever you are doing, it heals out of sight)
    hpEl.hidden = !show;
    hpBar.style.width = (hp / MAX_HP) * 100 + '%';
    hpTxt.textContent = Math.ceil(hp);
    hpEl.classList.toggle('low', hp < 35);
  }
  function hurt(dmg, a) {
    if (down || tour.active) return;
    lastHurt = performance.now() / 1000;
    shake = Math.min(1, shake + dmg / 30); hurtEl.classList.remove('fire');
    biteSound(a && (a.kind === 'bear' || a.kind === 'croc'));
    hurtEl.classList.remove('on'); void hurtEl.offsetWidth; hurtEl.classList.add('on');
    if (navigator.vibrate) navigator.vibrate(a && a.kind === 'bear' ? [80, 40, 120] : 60);
    // knocked back a little, away from the jaws
    const coat = a && a.kind === 'bear' ? bearCoat() : 1; // (a bearhide coat: 30% less, and it keeps you on your feet)
    if (a && coat === 1) { const dx = P.x - a.x, dz = P.z - a.z, d = Math.hypot(dx, dz) || 1; P.vx += dx / d * (a.kind === 'bear' ? 6 : 3); P.vz += dz / d * (a.kind === 'bear' ? 6 : 3); }
    if (scoped && dmg >= 20) leaveScope(); // a bear's blow knocks the rifle down
    setHp(hp - dmg * (ease()) * coat, a ? a.sp.name : '');
  }
  /* ---------- the burning ring (volcano.js): lava ---------- */
  let burnT = 0, burnSaid = -99;
  /** in the lava, however one came to be there (on foot, on wheels, over it on a hovercraft): it burns as long as one stays */
  function lava(dt, now) {
    if (down || tour.active) return;
    const s = sample(P.x, P.z);
    if (!(s.lava > LAVA_IN) || P.y - s.h > 0.75) { burnT = Math.min(burnT, 0); return; }
    lastHurt = now;
    if ((burnT -= dt) <= 0) {
      burnT = 0.42; hiss(); shake = Math.min(1, shake + 0.25); if (navigator.vibrate) navigator.vibrate(50);
      hurtEl.classList.add('fire'); hurtEl.classList.remove('on'); void hurtEl.offsetWidth; hurtEl.classList.add('on');
      if (fx) { fx.smoke(P.x, P.y + 0.15, P.z, 3, 0x3a2a26); if (fx.sparkle) fx.sparkle(P.x, P.y + 0.4, P.z, 5, 0xff8a3a); }
      if (now - burnSaid > 14) { burnSaid = now; progress.toast('Lava', tt('It burns: get off the lava'), ''); }
    }
    setHp(hp - LAVA_HURT * dt, 'lava');
  }
  function hiss() { // flesh and leather on a hot stove: a short hiss
    const c = audio(); if (!c) return; if (c.state === 'suspended') c.resume();
    const t = c.currentTime, src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(); src.buffer = noise(0.5); bp.type = 'highpass'; bp.frequency.value = 2600;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 0.42); src.connect(bp); bp.connect(g); g.connect(c.destination); src.start(t);
  }
  /** out of the ring altogether, at its nearer edge: nothing is lost by it but the way one had come */
  function castOut() {
    down = true; if (scoped) leaveScope();
    const dry = (x, z) => { const s = sample(x, z); return s.h > 1.2 && s.h < 40 && !s.riv && Math.hypot(sample(x + 3, z).h - s.h, sample(x, z + 3).h - s.h) < 1.6; };
    const spot = wayOut(P.x, P.z, dry), fade = $('fade'); fade.style.transition = 'opacity 1s'; fade.style.opacity = '1';
    setTimeout(() => {
      onRespawn && onRespawn(spot); hp = MAX_HP * 0.6; lastHurt = -1e9; hud();
      setTimeout(() => { fade.style.opacity = '0'; down = false; setTimeout(() => { fade.style.transition = ''; }, 1300); }, 500);
      progress.toast('Knocked out', tt('The lava was too much'), tt('You came to outside the burning ring'));
    }, 1200);
  }

  function knockOut(why) {
    if (why === 'lava') { castOut(); return; }
    down = true;
    if (scoped) leaveScope();
    const lost = [];
    for (const [id, n] of Object.entries(progress.state.items)) {
      const k = Math.floor(n * LOSS + (n >= 2 ? 0.5 : 0));
      if (k > 0 && progress.takeItem(id, k)) lost.push([id, k]);
    }
    const fade = $('fade');
    fade.style.transition = 'opacity 1.2s'; fade.style.opacity = '1';
    setTimeout(() => {
      onRespawn && onRespawn(respawnSpot());
      hp = MAX_HP * 0.6; lastHurt = -1e9; hud();
      setTimeout(() => { fade.style.opacity = '0'; down = false; setTimeout(() => { fade.style.transition = ''; }, 1300); }, 500);
      progress.toast('Knocked out', why ? tt('The {animal} got the better of you', { animal: tt(why).toLowerCase() }) : tt('You came to, sore and shaken'),
        lost.length ? tt('Lost on the way back: {what}', { what: lost.map(([id, k]) => `${tt(onChange ? onChange.itemName(id) : id)} ${k}`).join(', ') }) : tt('Nothing was lost'));
    }, 1400);
  }
  function respawnSpot() {
    const t = progress.state.tent;
    if (t) return { x: t.x + 2, z: t.z + 2, face: t.face || 0 };
    const best = nearestCamp(P.x, P.z); // (the nearest meeting camp: one every 10 km, hubs.js)
    return best ? { x: best.x + 6, z: best.z + 4, face: 0 } : { x: 0, z: 0, face: 0 };
  }

  /* ---------- the scope ---------- */
  let camRef = null;
  function enterScope(camYaw) {
    if (scoped || !canAim()) return false;
    audio();
    seaGun = atSea();
    scoped = true; yaw = camYaw + Math.PI; pitch = 0.02; kick = 0; reload = 0; range = 0;
    scopeEl.classList.toggle('harpoon', seaGun);
    P.vx = P.vz = 0; P.face = yaw;
    hero.root.visible = false;
    document.body.classList.add('scoped');
    scopeEl.hidden = false;
    boltSound();
    return true;
  }
  function leaveScope() {
    if (!scoped) return;
    scoped = false; holding = false;
    hero.root.visible = true;
    document.body.classList.remove('scoped', 'breath-hold', 'breath-out');
    scopeEl.hidden = true;
    scopeEl.classList.remove('harpoon');
    if (camRef) { camRef.fov = fov0; camRef.updateProjectionMatrix(); }
  }
  /** where the rifle points this moment (sway, the kick and any shaking included) */
  function aimDir(out) {
    const steady = holding ? 0.15 : winded > 0 ? 2.4 : 1;
    const calm = 1 - Math.min(0.6, progress.buff ? progress.buff('steady').k : 0); // a good cup of coffee: steadier hands
    const s = SWAY * steady * calm * (1 + shake * 3);
    const t = swayT;
    const yy = yaw + Math.sin(t * 0.85) * s + Math.sin(t * 2.3 + 1) * s * 0.35;
    const pp = pitch + kick + Math.sin(t * 1.7) * s * 0.6 + Math.sin(t * 0.55 + 2) * s * 0.4;
    return out.set(Math.sin(yy) * Math.cos(pp), Math.sin(pp), Math.cos(yy) * Math.cos(pp));
  }
  /** where the line of sight meets the ground (m), up to RANGE (the harpoon's: the sea floor, not the water) */
  function groundHit(o, d) {
    const far = seaGun ? HARPOON.range : RANGE;
    for (let s = seaGun ? 0.3 : 1; s < far; s += s < 40 ? 0.5 : 2) {
      const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s;
      if (y < (seaGun ? sample(x, z).h : Math.max(sample(x, z).h, WATER_LEVEL))) return s;
    }
    return Infinity;
  }
  const dir = new THREE.Vector3(), eye = new THREE.Vector3();
  /** what the shot would strike (nothing in the blossom hills, though one shoots from outside) */
  const game = (o, d, far) => { const h = animals.hitTest(o, d, far); return h && noHunt(h.a.x, h.a.z) ? null : h; };
  function fire() {
    if (!scoped || reload > 0 || pending) return;
    eye.set(P.x, eyeY(), P.z);
    aimDir(dir);
    const far = seaGun ? HARPOON.range : RANGE;
    if (seaGun) { harpoonSound(); kick = 0.02; reload = HARPOON.reload; }
    else { shotSound(); kick = 0.045; shake = Math.min(1, shake + 0.15); reload = RELOAD; boltSound(0.55); scopeEl.classList.remove('flash'); void scopeEl.offsetWidth; scopeEl.classList.add('flash'); }
    const g = groundHit(eye, dir);
    const hit = game(eye, dir, Math.min(g, far));
    animals.alarm(P.x, P.z, seaGun ? 30 : 160);
    const dist = hit ? hit.dist : Math.min(g, far);
    // the bullet takes a moment to get there (the spear rather longer: it is seen going)
    const ms = seaGun ? Math.max(120, dist / HARPOON.speed * 1000) : Math.min(600, (isFinite(dist) ? dist : 300) / 0.85);
    pending = { at: performance.now() + ms, hit, ground: isFinite(g) && g < far ? eye.clone().addScaledVector(dir, g) : null };
    if (seaGun) flight = { from: eye.clone().addScaledVector(dir, 0.6), to: eye.clone().addScaledVector(dir, isFinite(dist) ? dist : far), t: 0, dur: ms / 1000, back: 0 };
  }
  function land() {
    const { hit, ground } = pending; pending = null;
    if (hit) {
      const a = hit.a, dmg = hit.head ? 9 : seaGun ? 2 : 1;
      if (!seaGun || hit.point.y > -0.3) fx.splash(hit.point.x, hit.point.y, hit.point.z, 3);
      const fell = animals.hurt(a, dmg);
      if (fell) progress.toast('Hunting', hit.head ? tt('A clean shot · {animal}', { animal: tt(a.sp.name) }) : tt('Hit · {animal} is down', { animal: tt(a.sp.name) }),
        seaGun ? tt('{m} m · swim up to it to dress it', { m: Math.round(hit.dist) }) : tt('{m} m · walk up to it to dress it', { m: Math.round(hit.dist) }));
      else progress.toast('Hunting', seaGun ? tt('Hit · it is still swimming') : tt('Hit · it is still on its feet'), a.sp.predator ? tt('And it is coming for you') : tt('Another shot, quickly'));
    } else if (ground && !seaGun) {
      fx.smoke(ground.x, ground.y + 0.1, ground.z, 4, 0xb8a888);
    }
  }
  /** the spear out and the line reeled back in */
  function flightStep(dt) {
    if (!flight) { spear.visible = line.visible = false; return; }
    flight.t += dt;
    const out = Math.min(1, flight.t / flight.dur);
    const k = flight.t <= flight.dur ? out : Math.max(0, 1 - (flight.t - flight.dur - 0.25) / 0.6); // a moment there, then back in
    const p = spear.position.copy(flight.from).lerp(flight.to, k);
    spear.lookAt(p.x + (flight.to.x - flight.from.x), p.y + (flight.to.y - flight.from.y), p.z + (flight.to.z - flight.from.z));
    const a = lineGeo.attributes.position;
    a.setXYZ(0, flight.from.x, flight.from.y - 0.08, flight.from.z); a.setXYZ(1, p.x, p.y, p.z); a.needsUpdate = true;
    spear.visible = line.visible = true;
    if (flight.t > flight.dur + 0.85) flight = null;
  }

  function canAim() {
    if (!has() || !lvlOk() || down || P.riding || tour.active || noHunt(P.x, P.z)) return false;
    if (atSea()) return true; // the harpoon: anywhere in the sea
    return !!zone && !zone.ring && !P.swim && P.grounded !== false;
  }

  /* ---------- dressing what you shot ---------- */
  function butcher(a) {
    if (!a) return false;
    const ok = work.start({
      label: tt('Dressing the {animal}', { animal: tt(a.sp.name).toLowerCase() }), secs: (a.kind === 'rabbit' || a.len < 0.7 ? 1.4 : 2.6) * knife(),
      done: () => {
        const got = animals.butcher(a); if (!got) return; if (got.meat && knife() < 1) got.meat++; // (a hunter's knife: one more)
        const bits = [];
        for (const id of ['meat', 'hide', 'antler', 'crocHide', 'crocMeat', 'feather', 'seafood', 'sharkTooth']) if (got[id]) { if (progress.addItem(id, got[id])) bits.push(`${tt(onChange.itemName(id))} +${got[id]}`); else bits.push(tt('No room for the {item}', { item: tt(onChange.itemName(id)).toLowerCase() })); }
        progress.gain(got.xp);
        // a creature of the sea: its length kept, for the museum's records (museum.js)
        const rec = SEA_SPECIES[a.kind] === a.sp && progress.logSea && a.len > 0 ? progress.logSea(a.kind, a.len) : null;
        progress.toast('Hunting', tt('{animal} dressed', { animal: tt(a.sp.name) }), `${bits.join(' · ')} · +${got.xp} XP` + (rec && rec.record ? ` · ${tt('New record: {n} m', { n: a.len.toFixed(2) })}` : ''));
        onChange && onChange.refresh();
      },
    });
    if (ok) work.anchor(P.x, P.z);
    return ok;
  }

  /* ---------- input while the scope is up ---------- */
  const hold = (on) => {
    if (on && (winded > 0 || breath <= 0.05)) return;
    holding = on && scoped;
    document.body.classList.toggle('breath-hold', holding);
  };
  $('scFire').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fire(); });
  $('scBreath').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); hold(true); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('scBreath').addEventListener(ev, () => hold(false));
  $('scExit').addEventListener('click', (e) => { e.stopPropagation(); leaveScope(); onChange && onChange.refresh(); });
  addEventListener('keydown', (e) => {
    if (!scoped || (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA'))) return;
    if (e.code === 'KeyF' || e.code === 'Enter') { fire(); e.preventDefault(); }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') hold(true);
    if (e.code === 'Escape' || e.code === 'KeyQ') { leaveScope(); onChange && onChange.refresh(); }
  });
  addEventListener('keyup', (e) => { if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') hold(false); });

  return {
    get hp() { return hp; },
    get down() { return down; },
    get scoped() { return scoped; },
    get zone() { return zone; },
    has, canAim,
    enterScope, leaveScope, butcher,
    heal(n) { setHp(hp + n); },
    /** the camera turned by a drag while the scope is up: slower, the glass magnifies every twitch */
    look(dx, dy) { yaw -= dx * 0.006 / ZOOM * 1.2; pitch = Math.max(-0.6, Math.min(0.5, pitch - dy * 0.004 / ZOOM * 1.2)); },
    /** in the scope the eye is behind the glass */
    aim(camera) {
      if (!scoped) return;
      if (camRef !== camera) { camRef = camera; fov0 = camera.fov; }
      aimDir(dir);
      camera.position.set(P.x + Math.sin(yaw) * 0.25, eyeY(), P.z + Math.cos(yaw) * 0.25);
      camera.lookAt(camera.position.x + dir.x, camera.position.y + dir.y, camera.position.z + dir.z);
      camera.fov = fov0 / (seaGun ? HARPOON.zoom : ZOOM); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    },
    /** the yaw the third-person camera should take when the scope comes down */
    get camYaw() { return yaw - Math.PI; },
    /** what the gate says about (x, z) for a ride: '' or 'zone' */
    gate(x, z) { const zn = lvlOk() || tour.active ? null : zoneAt(x, z); return zn && !zn.ring ? 'zone' : ''; },
    update(dt) {
      const now = performance.now() / 1000;
      // from Lv.6 every explorer carries a hunting rifle (no need to make one)
      if (lvlOk() && !has() && !tour.active) {
        if (!progress.state.craft) progress.state.craft = {};
        progress.state.craft.rifle = true; progress.gain(0);
        progress.toast('Hunting', tt('You have a hunting rifle now'), tt('Raise the scope with Aim in a hunting ground'));
        onChange && onChange.refresh();
      }
      // where you are
      const zn = zoneAt(P.x, P.z);
      if (!lvlOk() && zn && !zn.ring && !tour.active && !P.riding) { // below Lv.6 the edge turns you back
        const dx = P.x - zn.x, dz = P.z - zn.z, d = Math.hypot(dx, dz) || 1;
        P.x = zn.x + dx / d * (zn.r + 0.4); P.z = zn.z + dz / d * (zn.r + 0.4);
        const vn = (P.vx * dx + P.vz * dz) / d; if (vn < 0) { P.vx -= vn * dx / d; P.vz -= vn * dz / d; }
        if (now - gateSaid > 5) { gateSaid = now; progress.toast('Hunting ground', tt('Too dangerous for you yet'), tt('Hunting grounds open at Lv.{n} · you are Lv.{m}', { n: HUNT_LVL, m: progress.state.lvl })); }
      }
      const inside = (lvlOk() || (zn && zn.ring)) && zn && !tour.active ? zn : null; // (the burning ring turns no one back: it only burns)
      if (inside !== zone) {
        zone = inside;
        if (zone && zoneSaid !== zone.key) {
          zoneSaid = zone.key;
          if (zone.ring) progress.toast('Danger zone', tt(zone.name), tt('Keep off the lava: it burns, and you will be thrown out of here'));
          else if (zone.kind === 'sea') progress.toast('Hunting ground', tt(zone.name), tt('Sharks hunt these waters · get out of the water, or raise the harpoon gun with Aim'));
          else progress.toast('Hunting ground', tt(zone.name), has() ? tt('Wolves and bears hunt here too · raise the scope with Aim') : tt('Wolves and bears hunt here · a rifle would help'));
        }
        if (!zone) zoneSaid = null;
        hud(); onChange && onChange.refresh();
      }
      if (scoped && (seaGun ? !atSea() : !zone)) leaveScope(); // out of the ground (or out of the sea) the scope comes down
      // in hand only in a hunting ground (the rifle), or in the sea (the harpoon gun)
      if (hero && hero.holdRight) { const gun = atSea() ? harpoon : zone && !zone.ring ? rifle : null; hero.holdRight(has() && lvlOk() && gun && !scoped && !down ? gun : null); }
      flightStep(dt);
      if (zone && zone.ring) lava(dt, now);
      // healing, once left alone and out of their ground (in the burning ring too, off the lava)
      if (!down && hp < MAX_HP && (!zone || zone.ring) && now - lastHurt > REGEN_WAIT) setHp(hp + REGEN * dt);
      shake = Math.max(0, shake - dt * 0.6);
      if (scoped && noHunt(P.x, P.z)) { leaveScope(); onChange && onChange.refresh(); } // (put down in the blossom hills with it up)
      if (!scoped) return;
      // the scope
      swayT += dt;
      kick *= Math.max(0, 1 - dt * 7);
      if (holding) { breath -= dt / BREATH; if (breath <= 0) { breath = 0; holding = false; winded = 2.2; document.body.classList.remove('breath-hold'); } }
      else if (winded > 0) { winded -= dt; breath = Math.min(1, breath + dt * 0.15); }
      else breath = Math.min(1, breath + dt * 0.4);
      document.body.classList.toggle('breath-out', winded > 0);
      if (reload > 0) reload = Math.max(0, reload - dt);
      if (pending && performance.now() >= pending.at) land();
      P.vx = P.vz = 0; P.face = yaw;
      // the reticle's read-outs
      eye.set(P.x, eyeY(), P.z); aimDir(dir);
      const g = groundHit(eye, dir), h = game(eye, dir, Math.min(g, RANGE));
      const r = h ? h.dist : g;
      range += ((isFinite(r) ? r : 0) - range) * Math.min(1, dt * 8);
      $('scRange').textContent = isFinite(r) ? `${Math.round(range)} m` : '— m';
      $('scTarget').textContent = h ? tt(h.a.sp.name) + (h.head ? ' · ' + tt('head') : '') : '';
      $('scBreathBar').style.width = breath * 100 + '%';
      scopeEl.classList.toggle('reloading', reload > 0);
      $('scFire').disabled = reload > 0;
    },
    /** what an animal's bite does (animals.js calls this) */
    bite: hurt,
    /** a wolf or a bear has seen you and is closing in: a growl, and (now and then) a word on what to do */
    notice(a) {
      if (!a) return;
      if (a.kind !== 'shark') growlSound(a.kind === 'bear' || a.kind === 'croc'); // (a shark comes without a sound)
      const now = performance.now() / 1000;
      if (now - noticeSaid < 25) return;
      noticeSaid = now;
      const lantern = a.kind === 'wolf' && crafting && crafting.has && crafting.has('lantern');
      if (a.kind === 'croc') { progress.toast('Hunting', tt('A crocodile is coming out of the water'), tt('Get away from the water, or raise the scope')); return; }
      if (a.kind === 'shark') { progress.toast('Hunting', tt('A shark is circling you'), tt('Get out of the water, or raise the harpoon gun')); return; }
      progress.toast('Hunting', tt(a.kind === 'bear' ? 'A bear has seen you' : 'A wolf has seen you'),
        lantern ? tt('Light your lantern and wolves keep off') : tt('Raise the scope before it closes in'));
    },
    rifle, harpoon,
    /** how far off the reticle rests (m, as the read-out shows it) */
    get range() { return range; },
    /** the scope that is up is the harpoon gun's */
    get seaGun() { return scoped && seaGun; },
    atSea,
  };
}
