// Being on the other side (다른 세계에서의 한 걸음): goes over and comes back, and steps the game while you are there.
//
// Home stands still meanwhile, all of it: nothing of its loop runs (main.js returns here instead), so nothing that
// lives in it has to know there is anywhere else. What works here is what one's own body can do — walk and run, twice
// as fast as at home; jump, five times as high; swim, dive, call out — and in the menu one way to travel, back to the
// lens. No ride of home's, no paraglider, no hook, no making; the wingsuit, once it has been found (in the violet vale: vale.js,
// ../wingsuit.js); from Lv.30 a UFO of its own (ufo.js). A turning mist that gets hold of
// one throws one kilometres off (thrown.js). What one does here is worth ten times the XP (progress.js setOver).
import * as THREE from 'three';
import { createOtherWorld } from './index.js';
import { swellAt } from './ground.js';
import { createOtherMap } from './map.js';
import { createPassage, NEAR } from './passage.js';
import { createThrown } from './thrown.js';
import { createUfo } from './ufo.js';
import { UFO_LVL } from './ufoFlight.js';
import { land, SILVER, LANDING, REACH } from './land.js';
import { placeOf } from './growth.js';
import { SPRING } from './drift.js';
import { wildAt } from './wild.js';
import { LIFT } from './wildView.js';
import { chooseCap, FAR } from './hook.js';
import { createGrapple } from '../grapple.js';
import { CHEST, CHEST2, within } from './cave.js';
import { valeNear } from './vale.js';
import { createWingsuit, ghostSuit } from '../wingsuit.js';
import { CAVE } from './land.js';
import { bell } from '../echoVoice.js';
import { hash2 } from '../noise.js';
import { sample, biome } from '../world.js';
import { createPhysics, SWIM_Y } from '../physics.js';
import { createEchoCall } from '../echoCall.js';
import { createFx } from '../fx.js';
import { createUnderwater } from '../underwater.js';
import { compileFor } from '../warm.js';
import { trace } from './trace.js';
import { createRacerDoor } from '../racer/door.js';
import { RACER_LVL } from '../racer/spot.js';
import { AIR } from '../airlight.js';
import { lensOf, LENSES, LENS_R } from '../lens.js';
import { sfx } from '../sfx.js';
import { noiseSource } from '../noiseLoop.js';

export const LIGHT_G = 0.66, BOUNCE = 0.4; // one weighs less there: how much; and the share of a fall's speed the ground gives back, once
export const FLEET = 2, LEAP = 5; // (how much quicker on one's feet, how much higher one jumps)
export const OFF = 600000; // m: where the other side lies, for the net's cells (net.js realm)
/** the words for a place over there: its kind and where it is choose one, the same for everyone */
export const NAMES = {
  basin: ['Basin of the Silver Lens'], sea: ['The Mint Sea', 'Sea That No River Feeds', 'The Teal Deep'], shore: ['Shore of Pale Foam', 'Where the Dunes Go Under'],
  arch: ['The Bent Stone', 'Arch of the Long Light', 'Gate Without a Wall'], spires: ['The Broken Crowns', 'Spires of the Still Sky', 'Listening Teeth'],
  canyon: ['The Split Tableland', 'Gorge of the Mint Thread', 'Walls That Keep the Echo', 'The Deep Cut'],
  bloom: ['Field That Wakes at a Step', 'The Sleeping Meadow', 'Meadow of Slow Breath'], choir: ['The Standing Choir', 'Ring of Five Voices'],
  isle: ['The Rootless Isle', 'Island That Let Go', 'Garden With No Ground'], whale: ['Back of the Sky Whale'],
  vale: ['The Violet Vale', 'Valley of Hanging Light', 'Where the Roots Shine'],
  grove: ['The Lantern Wood', 'Under the Great Caps', 'Grove of the Slow Glow'], crystal: ['Garden of Standing Glass', 'The Singing Shards', 'Field of Violet Points'],
  mount: ['The Dark Range', 'Mountains Nobody Climbed'], high: ['The Great Dunes', 'Crest of the Tall Sand', 'Towers the Wind Built'], dunes: ['The Navy Sands', 'Desert of Sleeping Waves', 'Dunes Under the Ringed World', 'Sands of the Low Mist'],
};
const PLACE = 1500; // m: a place's name holds for a square this wide
export const placeKey = (kind, x, z) => kind + ':' + Math.floor(x / PLACE) + ',' + Math.floor(z / PLACE);
export const nameOf = (kind, x, z) => { const l = NAMES[kind], c = PLACE; return l[Math.floor(hash2(Math.floor(x / c) + 5, Math.floor(z / c) - 9) * l.length) % l.length]; };

/** the colour of its water at a depth: mint light near the top, going teal, then nearly dark */
export function otherWater(d, day, out = new THREE.Color()) { const k = Math.exp(-Math.max(0, d) / 17); return out.setRGB(0.012 + 0.12 * k * k, 0.12 + 0.5 * k, 0.17 + 0.4 * k); }

/** d: what it needs of the game (main.js) */
export function createOtherSide(d) {
  const { renderer, scene, camera, post, hero, P, cam, tt, buzz } = d;
  let w = null, door = null, thrown = null, ufo = null, wing = null, hook = null, hookAim = [0, 1], on = false, phys = null, cry = null, fx = null, map = null, under = null, ctxT = 0, home = null, base = null, from = null, stage = 0, wanted = 0, still = null, moveRef = null, lookAt = new THREE.Vector3(), hudT = 0, radarT = 0, placeT = 0, kind = '', edge = 0, wake = 0, hum = null, seaT = 0;
  let dim = 0, taking = null; // (how far in the cave the eye is; the chest being opened)
  let readyAt = 0, first = 0, sprung = false, sprang = false, sung = false;
  let homeward = false, letGo = 0, told_ = 'idle'; // (on the way back; what of this side has been let go of, behind the light)
  const wind = { x: 0, z: 0 }, body = document.body, $ = (id) => document.getElementById(id), touch = matchMedia('(pointer: coarse)').matches;

  /* ---------- made ready, a little at a time ---------- */
  function make() {
    if (w) return w;
    w = createOtherWorld({ renderer, models: d.models, warm: (o) => compileFor(renderer, o, camera, w.scene, post.target) });
    phys = createPhysics(w.world, { colliders: () => [] }, { plain: true }); phys.setCeilings((x, z, y) => w.world.ceilingAt(x, z, y));
    cry = createEchoCall({ scene: w.scene, camera, P, land: (x, z) => land(x, z, {}).h, ruins: false });
    fx = createFx(w.scene);
    thrown = createThrown({ P, camera, cam, hero, world: w.world, ground: w.ground, whirls: w.whirls, sfx, buzz, fx, begin() { if (wing) wing.reset(); hook.reset(); d.putAway(); P.wind = null; },
      end(q) { d.input().reset(); d.leftGround(); placeT = 4.5; sprung = false; d.toast('Whirl', tt('The whirl threw you'), tt('{d} km from where it took you', { d: (q.d / 1000).toFixed(1) })); d.save(); } });
    ufo = createUfo({ P, hero, cam, tt, buzz, sfx, fx, scene: w.scene, world: w.world, sea: (x, z) => surfAt(x, z), fleet: FLEET, level: () => d.progress.state.lvl, toast: (k, a, b) => d.toast(k, a, b), onOff() { d.leftGround(); sprung = true; d.context(); } });
    wing = createWingsuit({ scene: w.scene, P, hero, cam, fx, sfx, buzz, tt, smoke: 0x8d82cf, eye: () => camera.position, may: () => d.winged() && !ufo.riding && !passage.on && !thrown.on && !taking && !hook.busy, reach: () => 3, hint: () => d.toast('Wingsuit', tt('You fly'), tt('Stick to turn · look down to dive, up to climb on your speed')), onDown() { sprung = true; d.leftGround(); d.context(); },
      world: { ground: (x, z, y) => w.world.groundAt(x, z, y), ceiling: (x, z, y) => w.world.ceilingAt(x, z, y), sea: (x, z) => Math.max(-0.4, surfAt(x, z) - 0.3),
        lift(o) { const s = Math.sin(o.hdg), c = Math.cos(o.hdg), h = land(o.x, o.z, {}).h, up = (land(o.x + s * 45, o.z + c * 45, {}).h - h) / 45; return up > 0.12 ? Math.min(9, up * 13) * Math.max(0, 1 - (o.y - Math.max(0, h)) / 90) : 0; } } });
    // the wire hook takes the great mushrooms, twice as far off as a tree at home (hook.js)
    hook = createGrapple({ scene: w.scene, P, world: null, fx, sfx, buzz, canUse: d.hookWorn, hands: d.hookHands, hookModel: d.hookModel, level: () => d.progress.state.lvl,
      choose: (me, ux, uz, reach, keep) => chooseCap(w.world, me, ux, uz, reach * FAR, keep), floorAt: (x, z) => w.world.groundAt(x, z, P.y) });
    // ECHO RACER, and who runs it (racer/): while a race has the screen nothing else here is stepped but what `idle` says
    door = createRacerDoor({ P, tt, camera, scene: w.scene, drawn: (x, z) => w.world.drawn(x, z), buzz, level: () => d.progress.state.lvl, toast: (k, a, b) => d.toast(k, a, b), putAway() { wing.reset(); hook.reset(); d.putAway(); d.emotes.stop(); P.vx = P.vz = 0; },
      game: () => ({ w, renderer, camera, post, hero, sfx, buzz, draw, idle, local: d.local, radioOn: d.radioOn, name: d.name, save: () => d.save(), gain: (n) => d.progress.gain(n), racer: { get: () => (d.progress.state.craft || {}).racer, set: (v) => d.progress.setRacer(v) } }),
      back() { cam.yaw = P.face + Math.PI; hero.root.visible = true; camera.zoom = 1; camera.near = 0.3; camera.far = w.view; camera.updateProjectionMatrix(); d.input().reset(); for (let i = 0; i < 24 && !w.prepare(P.x, P.z, 40, 1); i++) { /* the land here again */ } ctxT = 0; d.save(); } });
    map = createOtherMap({ P, tt, whales: () => w.drift.whales, peers: () => { const o = []; for (const [id, p] of d.net.peers) if (p.char && p.char.root.visible) o.push({ id, x: p.P.x, z: p.P.z, name: p.name || '' }); return o; } });
    under = createUnderwater(w.scene, { sun: w.key }, post, { heightAt: surfAt, uniforms: { uDeep: { value: new THREE.Color() } } }, { floorAt: (x, z) => land(x, z, {}).h, colour: (dp, day, out) => otherWater(dp, day, out).multiplyScalar(1 - 0.74 * dim), clear: 1.7 });
    return w;
  }
  /** ms of getting ready; true once one can go */
  function prepare(ms) {
    const at = still || w.landing;
    if (stage === 0) { if (w.prepare(at.x, at.z, ms, ms > 20 ? 6 : 1)) stage = 1; }
    else if (stage === 1) { // its shaders, and one's own body's for its light
      stage = 2; ufo.ready(); const t = post.target, done = () => { stage = 3; };
      Promise.all([compileFor(renderer, w.scene, camera, w.scene, t), compileFor(renderer, hero.root, camera, w.scene, t)]).then(done, done);
    }
    return stage >= 3;
  }

  /** how high the sea stands at (x, z) now */
  const surfAt = (x, z) => swellAt(x, z, land(x, z, {}).depth);

  /* ---------- home, as the silver will show it ---------- */
  /** where to take it from, near (x, z), away from the lens' bare bed; and which way the finest view is: mountains
   *  standing up, water lying near, woods. { x, y, z, best (atan2(x, z)) } */
  function vantage(L, x, z) {
    let ax = x - L.x, az = z - L.z; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l; const px = L.x + ax * 138, pz = L.z + az * 138, y = Math.max(sample(px, pz).h, 0) + 34, N = 24, sc = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a); let k = -2.2 * Math.max(0, -(sx * ax + cz * az) - 0.55); // (not back at the lens)
      for (const d of [180, 320, 600, 1000, 1600, 2400]) { const s = sample(px + sx * d, pz + cz * d), b = biome(s); if (s.h < 0) k += d < 1200 ? 0.55 : 0.2; else k += Math.min(1.4, Math.max(0, ((s.h - y) / d) * 7)) + (b === 'forest' || b === 'snow' ? 0.18 : 0); }
      sc.push(k);
    }
    let best = 0, top = -1e9; for (let i = 0; i < N; i++) { const k = sc[i] + 0.7 * (sc[(i + 1) % N] + sc[(i + N - 1) % N]); if (k > top) { top = k; best = (i / N) * Math.PI * 2; } }
    return { x: px, y, z: pz, best };
  }
  /** a picture all round of the land about lens L, in the morning light: what the silver lens has on it over there */
  function takeHome(L) {
    const { env, clouds, world, weather, bio } = d;
    if (!home) home = new THREE.WebGLCubeRenderTarget(touch ? 384 : 640, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const at = vantage(L, base.x, base.z), eye = new THREE.CubeCamera(0.4, 3600, home), now = performance.now(), t0 = env.time, vis = hero.root.visible;
    eye.position.set(at.x, at.y, at.z); eye.coordinateSystem = renderer.coordinateSystem; eye.updateCoordinateSystem(); eye.updateMatrixWorld(true);
    const fair = { snowCover: 0, ...(weather.last || {}), cover: 0.42, rain: 0, snow: 0, dust: 0, fog: 0, storm: 0, flash: 0, rainbow: 0, wet: 0 }, prev = renderer.getRenderTarget();
    hero.root.visible = false; env.setVista(1); // (the haze standing well back, as from a hilltop)
    try {
      env.time = 0.285; // (a little after sunrise)
      eye.children.forEach((c, i) => {
        env.update(0, now, at.x, at.z, at.y, c, bio, fair); AIR.uAirHalo.value.w = 1; // (the air is lit as this one of the six looks)
        if (!i) clouds.tick(now, fair);
        world.cull(c, at.x, at.z, null);
        home.texture.generateMipmaps = i === 5; renderer.setRenderTarget(home, i); renderer.render(scene, c);
      });
    } finally { renderer.setRenderTarget(prev); hero.root.visible = vis; env.setVista(0); env.time = t0; }
    w.silver.setHome(home.texture, 1, at.best);
  }

  /* ---------- over, and back ---------- */
  function enter() {
    on = true; body.classList.add('other'); w.scene.add(hero.root); camera.far = w.view; camera.near = 0.3; camera.updateProjectionMatrix();
    d.net.realm(w.scene, OFF); d.onEnter(); w.cave.setOpen(!!d.progress.suit, true); w.vale.setOpen(!!d.progress.wing, true); taking = null; d.map.setOver(map); d.progress.setOver(true); P.leap = LEAP; P.light = LIGHT_G; sprung = false; kind = ''; edge = 0; P.pace = 1; P.grip = null; P.surf = 0; P.wind = null; P.dive = false; P.riding = false; P.hooked = false;
    post.setUnder(0, 0, new THREE.Color(0, 0, 0)); post.setHeat(0); post.setGlare(0);
    AIR.uPulseC.value.w = 0; AIR.uPulseC2.value.w = 0;
    hum = startHum(); sfx.setEcho([]); sfx.plaza(0);
  }
  function leave() {
    if (door) door.hide(); if (ufo) ufo.drop(); if (wing) wing.reset(); if (hook) hook.reset(); if (thrown) thrown.stop(); if (camera.zoom !== 1) camera.zoom = 1;
    on = false; body.classList.remove('other'); scene.add(hero.root); camera.far = 3600; camera.near = 0.3; camera.updateProjectionMatrix(); d.map.setOver(null); d.progress.setOver(false); P.leap = 1; P.light = 1; P.surf = 0; P.dive = false;
    d.net.realm(null); AIR.uPulseC.value.w = 0; AIR.uPulseC2.value.w = 0; if (hum) { hum(); hum = null; } d.progress.setOther(null); P.wind = null;
  }
  /** going back, behind the light: what this side can make again is given up before home is drawn once more, a frame
   *  apart from it, so the two never ask for memory together. True once done */
  function lighten() {
    if (letGo++ === 0) { w.ground.dispose(); stage = 0; wanted = 0; return false; }
    if (letGo === 2) { if (home) { w.silver.setHome(w.blank, 0); home.dispose(); } return false; }
    return letGo > 4; // (a frame or two for the chip to take it all in)
  }
  /** the lens you stand before, or null */
  function before() {
    if (on) return Math.hypot(P.x - SILVER.x, P.z - SILVER.z) < NEAR ? w.lens : null;
    if (d.away()) return null; // (indoors, in a mine …)
    const L = lensOf(P.x, P.z);
    return Math.hypot(P.x - L.x, P.z - L.z) < NEAR ? { x: L.x, z: L.z, cy: L.cy, r: LENS_R, L } : null;
  }
  let homeTo = null; // (going home to somebody: { x, z, face })
  /** somewhere dry beside a lens, as far out as one comes to lie */
  function besideLens(L) { for (let k = 0, a = Math.random() * 6.283; k < 24; k++, a += 0.9) { const x = L.x + Math.sin(a) * 84, z = L.z + Math.cos(a) * 84; if (sample(x, z).h > 0.6) return { x, z }; } return { x: L.x, z: L.z + 84 }; }
  const passage = createPassage({
    settled: () => on || d.homeReady(),
    P, camera, cam, hero, tt, buzz, toast: d.toast, lens: () => (still ? { x: from.x, z: from.z, cy: from.cy, r: LENS_R, L: from } : before()),
    wake: (soon) => { if (on) return; make(); wanted = Math.max(wanted, soon ? 2 : 1); },
    // (nothing is drawn meanwhile: as much of each frame as it takes; and if it is late, all the rest at one go)
    ready(late) { if (on) return lighten(); const t = performance.now(), gap = Math.min(400, t - (readyAt || t)); readyAt = t; if (late) while (!w.prepare((still || w.landing).x, (still || w.landing).z, 300, 8)) { /* on */ } return prepare(Math.max(32, gap * 0.8)); },
    floor: (x, z) => (on ? w.world.drawn(x, z) : d.floor(x, z)), dust: (x, y, z) => (on ? fx.smoke(x, y + 0.1, z, 3, 0x8d82cf) : d.fx.dust(x, y, z)),
    begin() { if (ufo) ufo.drop(); if (wing) wing.reset(); if (hook) hook.reset(); d.putAway(); if (on) { homeward = true; letGo = 0; d.progress.setOther(null); d.save(); } else homeward = false; if (!on && !still) { from = lensOf(P.x, P.z); base = { x: P.x, z: P.z }; } },
    swap() {
      if (!on) {
        takeHome(from); enter();
        const to = still || w.landing, q = { lens: w.lens, to: { x: to.x, z: to.z, y: Math.max(w.world.groundAt(to.x, to.z, land(to.x, to.z, {}).h), SWIM_Y), face: still ? Math.atan2(SILVER.x - to.x, SILVER.z - to.z) : LANDING.face }, still: !!still };
        still = null; d.progress.setOther({ x: to.x, z: to.z, id: from.id }); d.save(); return q;
      }
      const to = homeTo; homeTo = null; leave();
      if (to) { from = lensOf(to.x, to.z); base = { x: to.x, z: to.z }; d.placeHome(to.x, to.z, to.face); d.save(); return { lens: { x: from.x, z: from.z, cy: from.cy, r: LENS_R }, to: { x: to.x, y: P.y, z: to.z, face: to.face }, still: true }; } // (to a friend: simply there)
      from = LENSES[Math.floor(Math.random() * LENSES.length)]; base = besideLens(from); d.placeHome(base.x, base.z, Math.atan2(from.x - base.x, from.z - base.z)); d.save(); // (out of any one of the lenses that stand round the first plaza, never mind which one went in by)
      return { lens: { x: from.x, z: from.z, cy: from.cy, r: LENS_R }, to: { x: base.x, y: P.y, z: base.z, face: P.face } };
    },
    end() { homeward = false; letGo = 0; d.input().reset(); if (on) { P.y = Math.max(P.y, w.world.drawn(P.x, P.z)); arrive(); } else d.onHome(); },
  });
  let told = false, hinted = false;
  function arrive() { placeT = 0; if (!told) { told = true; d.toast('The Other Side', tt('Another world'), tt('Call three times before the silver lens to go home')); } else d.toast('The Other Side', tt('Another world'), ''); if (!hinted && d.progress.state.lvl >= RACER_LVL && !((d.progress.state.craft || {}).racer || {}).races) { hinted = true; d.toast('Echo Racer', 'ECHO RACER', tt('There are races at the mushroom grove: go and talk to Nova')); } }

  /** a low voice the place has: three notes that never quite agree, and a wind */
  function startHum() {
    let stop = null;
    const go = () => sfx.make((ctx, out) => {
      const g = ctx.createGain(), t = ctx.currentTime, all = []; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.085, t + 6); g.connect(out);
      for (const [f, a, l] of [[55, 1, 0.07], [82.6, 0.5, 0.05], [110.4, 0.34, 0.11], [164.4, 0.13, 0.083]]) { const o = ctx.createOscillator(), q = ctx.createGain(), m = ctx.createOscillator(), mg = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; q.gain.value = a; m.frequency.value = l; mg.gain.value = a * 0.55; m.connect(mg).connect(q.gain); o.connect(q).connect(g); o.start(t); m.start(t); all.push(o, m); }
      const n = noiseSource(ctx, 6, 0.94);
      const f = ctx.createBiquadFilter(), q = ctx.createGain(), m = ctx.createOscillator(), mg = ctx.createGain(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.7; q.gain.value = 0.27; m.frequency.value = 0.06; mg.gain.value = 190; m.connect(mg).connect(f.frequency); n.connect(f).connect(q).connect(g); n.start(t); m.start(t); all.push(n, m);
      stop = () => { const u = ctx.currentTime; g.gain.cancelScheduledValues(u); g.gain.setTargetAtTime(0, u, 0.6); setTimeout(() => { for (const o of all) try { o.stop(); } catch { /* already */ } g.disconnect(); }, 4000); };
    });
    let timer = 0; const tryIt = () => { if (!go()) timer = setTimeout(tryIt, 1500); }; tryIt();
    return () => { clearTimeout(timer); if (stop) stop(); };
  }

  /** what goes on while a race has the screen: the clock, the sounds, and oneself, for the others, where one stood when it began */
  function idle(dt) {
    d.clock(dt); sfx.listen(P.x, P.z); sfx.update(); d.radio(); d.autoRes(performance.now());
    d.net.update(dt, d.state({ x: P.x, y: P.y, z: P.z, rm: null, face: P.face, speed: 0, swim: false, grounded: true, sitting: false, fishing: false, md: '', bt: 0, rc: 1, ov: true, wx: base.x, wz: base.z }));
  }
  /* ---------- a frame of it ---------- */
  function step(dt, now) {
    if (homeward && letGo) return; // (all white, and this side already going)
    if (door.on) { door.step(dt, now); return; }
    const inp = d.input().read(), held = passage.on || thrown.on || d.map.open || !!taking || door.busy;
    if (held) { inp.x = inp.y = inp.mag = 0; inp.run = false; }
    if (inp.mag > 0.15 && d.emotes.current) d.emotes.stop();
    const pose = d.emotes.update(dt), prefs = d.camPrefs();
    if (inp.mag > 0.12 && !prefs.steer && !ufo.riding && !wing.active) { if (moveRef === null) moveRef = cam.yaw; } else moveRef = null; // (the UFO goes where one looks, always; and so does the wingsuit)
    const yaw = moveRef === null ? cam.yaw : moveRef, fx_ = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let mx = fx_ * -inp.y + rx * inp.x, mz = fz * -inp.y + rz * inp.x; const ml = Math.hypot(mx, mz); let wx = 0, wz = 0;
    if (ml > 0.01 && inp.mag > 0.08) { mx /= ml; mz /= ml; wx = mx * inp.mag; wz = mz * inp.mag; if (!ufo.flying && !wing.active) { let q = Math.atan2(mx, mz) - P.face; q = Math.atan2(Math.sin(q), Math.cos(q)); P.face += q * Math.min(1, dt * 12); } }
    d.stride(); // (your own pace and jump, as at home: level, buffs; and what this place makes of them)
    P.pace *= FLEET; P.jumpH *= LEAP; d.dive.update(dt, inp, cam.pitch, held);
    let ph = { impact: 0, splash: 0 }, how = null; const was = P.swim;
    const aloft = P.y - Math.max(0, w.world.drawn(P.x, P.z)) > 25 && (P.grounded || wing.active); // (up on an isle, a whale, a cap: no whirl reaches there. Over the sea, up from its face: one swims there as if on the ground, and its bed may be a hundred metres down)
    { const j = w.drift.update(dt, P, camera, renderer.domElement.height, ufo.riding ? 0.35 + ufo.rush : wing.rush * 0.5); // a jelly come down on: up again, higher
      if (j && !passage.on && !thrown.on && !ufo.riding && !taking) { wing.reset(); P.vy = Math.sqrt(2 * 26 * LIGHT_G * SPRING); P.grounded = false; P.jumping = true; P.flashed = false; sprung = true; buzz('medium'); sfx.play('jump', { vol: 0.7, rate: 0.8, jitter: 0.05 }); if (!sprang) { sprang = true; d.toast('Light jellies', tt('They throw you up'), tt('The ring of them climbs to a great cap')); } } }
    { const free = !passage.on && !thrown.on && !taking, e = w.wild.update(dt, P, camera, ufo.flying, free);
      if (free && !ufo.riding && !wing.active && e.lift) { P.vy += (LIFT - P.vy) * Math.min(1, dt * 4); if (P.vy < 4) P.vy = 4; P.grounded = false; P.jumping = true; sprung = true; }
      if (e.said === 'wrong') { buzz('light'); d.toast('Standing stones', tt('Not that one'), tt('Call out again to hear the tune')); }
      if (e.said === 'open') { buzz('heavy'); d.toast('Standing stones', tt('The ring opens'), tt('Step into the light: it carries you up')); d.progress.discoverOver('song:' + Math.round(e.at.x) + ',' + Math.round(e.at.z), tt('The song of five stones')); d.save(); } }
    if (!passage.on) thrown.feel(dt, !taking && !P.dive && !ufo.riding && !d.map.open && !aloft && !hook.busy);
    if (thrown.on) { thrown.step(dt); how = thrown.pose; }
    else if (!passage.on) how = ufo.update(dt, now, wx, wz, Math.max(0, -inp.y) * Math.min(1, inp.mag), held);
    const winging = !passage.on && !thrown.on && !ufo.riding && wing.active; if (winging) { const l = Math.hypot(wx, wz); how = wing.update(dt, now, l > 0.01 ? { x: wx / l, z: wz / l, mag: Math.min(1, l) } : null, inp.run, held); P.wind = null; P.surf = 0.26 + surfAt(P.x, P.z); if (!wing.active) d.context(); }
    const afoot = !passage.on && !thrown.on && !ufo.riding && !winging && !taking && !P.dive; if (!afoot) hook.pre(dt, 0, 1, 0, 0, false);
    if (!passage.on && !thrown.on && (ufo.riding || winging)) { const e = w.hold(P); if (e > 0.6 && edge <= 0) { edge = 40; d.toast('The Other Side', tt('Only mist from here on'), tt('The land ends twenty kilometres from the lens')); } edge -= dt; }
    else if (!passage.on && !thrown.on) {
      P.wind = aloft ? null : w.whirls.push(P.x, P.z, wind);
      if (P.wind && P.swim) { P.vx += P.wind.x * dt * 3; P.vz += P.wind.z * dt * 3; }
      P.surf = (P.dive ? 0 : 0.26) + surfAt(P.x, P.z); // (this sea bears one a little higher than home's)
      hookAim = Math.hypot(wx, wz) > 0.2 ? [wx, wz] : [fx_, fz]; hook.pre(dt, hookAim[0], hookAim[1], wx, wz, afoot); if (hook.busy) sprung = true;
      const air = !P.grounded, fell = P.vy;
      if (!hook.over) ph = phys.step(P, dt, wx, wz, inp.run); // (swung up over a cap's edge: the hook has you)
      hook.post();
      if (P.swim) sprung = false;
      else if (air && P.grounded) { // down again: the ground gives, once, and up you go a little (then it is only the ground)
        if (!sprung && fell < -6.5) { sprung = true; P.vy = Math.min(14, -fell * BOUNCE); P.grounded = false; P.jumping = true; P.land = 0.5; sfx.play('jump', { vol: 0.6, jitter: 0.1 }); fx.smoke(P.x, P.y + 0.1, P.z, 2, 0x8d82cf); }
        else sprung = false;
      }
      const e = w.hold(P); if (e > 0.6 && edge <= 0) { edge = 40; d.toast('The Other Side', tt('Only mist from here on'), tt('The land ends twenty kilometres from the lens')); buzz('light'); } edge -= dt;
      if (was && !P.dive && !P.swim && P.grounded && P.y - SWIM_Y > 0.35) { hero.edge(P.y - SWIM_Y); P.vx *= 0.2; P.vz *= 0.2; }
      d.falls(dt); d.landing(ph, fx);
      if (ph.impact > 11) { P.land = Math.min(1, (ph.impact - 9) / 10); fx.smoke(P.x, P.y + 0.1, P.z, 3); }
      if (ph.splash > 4) { fx.splash(P.x, SWIM_Y + 1.1, P.z, Math.min(14, 4 + ph.splash)); sfx.play('bigSplash', { jitter: 0.08 }); }
    }
    w.drift.stood(ufo.riding || winging || passage.on || thrown.on ? { grounded: false } : P, w.world);
    P.land = Math.max(0, P.land - dt * 3);
    const hs = Math.hypot(P.vx, P.vz); if (!passage.on && !thrown.on) d.hookMoves(afoot, hook);
    hero.animate(dt, P, ufo.riding || winging ? 0 : hs, passage.on ? passage.pose : how || pose); d.mask.update(dt, now, !!(passage.on || thrown.on || how || pose || taking)); wing.after(dt, now, camera.position); hook.render();
    d.hookUi(afoot && !P.swim && !held && hook.unlocked, hook.unlocked, hook.ready, hook.busy);

    if (prefs.follow && !held && !thrown.on && (inp.mag > 0.12 || wing.active) && hs > 0.6 && d.lookIdle()) { const q = Math.atan2(Math.sin(P.face + Math.PI - cam.yaw), Math.cos(P.face + Math.PI - cam.yaw)); if (Math.abs(q) < 2.4) cam.yaw += Math.sign(q) * Math.min(Math.abs(q), (ufo.riding || wing.active ? 2.6 : 1.5) * Math.min(1, hs / 3) * Math.min(1, Math.abs(q) / 0.6) * dt); }
    if (!passage.aim((x, z) => Math.max(0, land(x, z, {}).h), dt) && !thrown.aim(dt)) view(dt);

    const fl = passage.flash(), k = fl.k; wake += ((k > 0.02 ? 1 : 0) - wake) * Math.min(1, dt * 3);
    w.wild.run(dt, P, ufo.flying && !passage.on && !thrown.on);
    w.update(dt, now, P.x, P.y, P.z, camera, k, wake, thrown.fast, Math.max(ufo.rush, wing.rush * 0.6));
    dim += (Math.max(within(camera.position.x, camera.position.y, camera.position.z), w.vale.within(camera.position.x, camera.position.y, camera.position.z)) - dim) * Math.min(1, dt * 2.5);
    if (taking) opening(dt);
    { const s = under.update(dt, now, camera, w.light, Math.max(2, camera.position.distanceTo(lookAt.set(P.x, P.y + 1, P.z)))) > 0; if (s) AIR.uAirHalo.value.w = 0; w.submerged(s); }
    cry.update(); fx.update(dt, camera.position); d.lamp(dt);
    if ((seaT -= dt) <= 0) { seaT = 0.5; const s = land(P.x, P.z, {}); sea = Math.max(0, Math.min(1, s.h < 0 ? 1 : 1 - (s.h - 0.3) / 7)); }
    sfx.listen(P.x, P.z); if (sea > 0.02) sfx.loop('amb:beach', sea * 0.6); const below = d.deepSound(dt, { eye: under.depth, surf: surfAt(P.x, P.z), hs }); if (P.swim && !below) sfx.loop('swim', 0.25 + 0.75 * Math.min(1, hs / 2.5)); if (wing.active) { const k = wing.readout.speed / 330; sfx.loop('wind', 0.4 + 0.6 * Math.min(1, k), 0.85 + 0.45 * Math.min(1, k)); } sfx.update();
    d.emoji(dt); d.radio();
    d.net.update(dt, d.state({ x: P.x, y: P.y, z: P.z, rm: null, face: P.face, speed: hs, swim: P.swim, grounded: P.grounded, sitting: false, fishing: false, md: ufo.riding ? 'u' : wing.active ? 'w' : hook.md || (P.swim && d.suited() ? 's' : ''), bt: d.mask.id, ov: true, wx: base.x, wz: base.z }));
    if (!passage.on && !thrown.on) d.progress.exploreOver(P.x, P.z, wing.active ? 1 : ufo.riding ? 0 : undefined); // (from the UFO only what lies right under it: it goes ten times as fast)
    if (passage.on || thrown.on) door.hide(); else door.update(dt, now);
    hud(dt); d.autoRes(now); draw(now);
  }
  let sea = 0;
  /** the usual camera: behind and above, kept over the ground and out of the rock */
  let lifted = 0, wingRush = 0;
  function view(dt) {
    const pitch = cam.pitch, up = Math.max(0, -pitch) / 0.95, orbit = pitch > 0 ? pitch : pitch * 0.25, head = P.y + 1.3 - d.mask.eye;
    const ox = Math.sin(cam.yaw) * Math.cos(orbit), oy = Math.sin(orbit), oz = Math.cos(cam.yaw) * Math.cos(orbit);
    wingRush += (wing.rush - wingRush) * Math.min(1, dt * 2.6); const rush = Math.max(ufo.rush, wingRush); let want = cam.dist * (1 - 0.45 * up); if (ufo.riding) want = Math.max(want, 7.5) + 4.5 * rush; else if (wing.active) want = Math.max(want, 5.6) + 2.6 * wingRush;
    { const z = camera.zoom + (1 / (1 + 0.32 * rush) - camera.zoom) * Math.min(1, dt * 3); if (Math.abs(z - camera.zoom) > 1e-4) { camera.zoom = Math.abs(z - 1) < 1e-3 ? 1 : z; camera.updateProjectionMatrix(); } }
    if (!P.dive && valeNear(P.x, P.z)) for (let t = 1.2; t < want; t += 0.6) if (w.world.drawn(P.x + ox * t, P.z + oz * t) > head + oy * t + 1.6) { want = Math.max(1.6, t - 0.8); break; } // (nor through the steps of the vale's walls)
    for (let t = 0.8; t < want; t += 0.4) if (w.world.inside(P.x + ox * t, head + oy * t - 0.25, P.z + oz * t)) { want = Math.max(1.2, t - 0.45); break; } // (a rock between: in front of it)
    cam.cur += (want - cam.cur) * Math.min(1, dt * (want < cam.cur ? 22 : 5));
    const cx = P.x + ox * cam.cur, cz = P.z + oz * cam.cur;
    const floor = w.world.drawn(cx, cz); let cy = Math.max(head + oy * cam.cur, P.dive ? floor + 0.5 : Math.max(floor, 0) + 0.6);
    if (ufo.riding) { const free = head + oy * cam.cur, need = Math.max(0, Math.max(floor, 0) + 1.2 - free); lifted += (need - lifted) * (1 - Math.exp(-dt * (need > lifted ? 9 : 2.2))); cy = Math.max(free + lifted, Math.max(floor, 0) + 0.35); } else lifted = 0; // (skimming the dunes: over them, not up and down with each)
    if (P.dive && head < -0.9) cy = Math.min(cy, surfAt(cx, cz) - 0.3); // (under the sea the eye stays under with the diver)
    camera.position.set(cx, cy, cz);
    lookAt.set(P.x, head + Math.tan(up * 1.15) * cam.cur, P.z); camera.lookAt(lookAt); camera.updateMatrixWorld();
  }
  function hud(dt) {
    d.clock(dt);
    if ((radarT -= dt) <= 0) { radarT = 0.2; if (!body.classList.contains('cinema') && !d.map.open) { if (body.classList.contains('radar-min')) d.arrow(); else d.map.radar(d.radarCv); } }
    if ((ctxT -= dt) <= 0) { ctxT = 0.15; d.context(); }
    if ((hudT -= dt) <= 0) { hudT = 0.3; d.chips(); }
    if ((placeT -= dt) <= 0 && !passage.on && !thrown.on) { placeT = 1.2; const q = w.drift.on ? 'whale' : (P.y < w.world.drawn(P.x, P.z) + 40 && wildAt(P.x, P.z)) || placeOf(P.x, P.z, P.y), n = nameOf(q, P.x, P.z); if (q + n !== kind) { kind = q + n; d.progress.showPlaceAs('ow:' + kind, tt(n), tt('The Other Side')); } d.progress.discoverOver(q === 'whale' ? 'whale:0,0' : placeKey(q, P.x, P.z), tt(n)); }
  }
  function draw(now) {
    if (d.map.open) return;
    d.daze(now); const L = w.light; post.setSun(w.sky.uniforms.uDir.value, w.sunColor, L.dusk, L.day, 1700, 0);
    post.render(w.scene, camera, now / 1000, 0.35, 0.5, 0, w.sky.uniforms);
  }

  /** the chest within reach, and still shut */
  const by = (c) => Math.hypot(P.x - c.x, P.z - c.z) < c.reach && Math.abs(P.y - c.y) < 3, chestNear = () => (!on || taking ? null : !d.progress.suit && by(CHEST) ? CHEST : !d.progress.wing && by(CHEST2) && w.vale.chest ? CHEST2 : null);
  const TAKE = 4.4; // s: the lid, what lies in it coming up, once round, and to you
  function opening(dt) {
    const at = taking.at, own = at === CHEST2 ? w.vale : w.cave, c = own.chest, t = (taking.t += dt), e = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); }, g = c.gift;
    if (t > 0.35 && !taking.lid) { taking.lid = true; own.setOpen(true); buzz('medium'); sfx.thud(0.3); for (let i = 0; i < 4; i++) bell({ step: i + 1, gain: 0.45, delay: 0.5 + i * 0.16 }); }
    g.visible = t > 0.9 && t < TAKE; const up = e((t - 0.9) / 1.3), away = e((t - 3.3) / 1.0);
    g.position.set(0, 0.35 + up * 1.35 + Math.sin(t * 2.4) * 0.04, 0); g.rotation.y = up * 1.2 + e((t - 1.6) / 2) * Math.PI * 2;
    if (away > 0) { c.g.worldToLocal(lookAt.set(P.x, P.y + 1, P.z)); g.position.lerp(lookAt, away); } g.scale.setScalar(Math.max(0.01, 1 - away * 0.75));
    if ((taking.spark -= dt) <= 0 && t > 0.8) { taking.spark = 0.22; fx.sparkle(at.x, at.y + 0.9 + up, at.z, 4, at === CHEST2 ? 0xb79dff : 0x9dfbe6); }
    if (t >= TAKE) { taking = null; g.visible = false; if (at === CHEST2) d.gotWing(); else d.gotSuit(); }
  }
  const depthOf = (x, z) => land(x, z, {});
  /** to the lens. False if you are at it already */
  const atLens = () => Math.hypot(P.x - LANDING.x, P.z - LANDING.z) < 26, free = () => on && !passage.on && !thrown.on && !door.busy && !taking;
  function toLens() {
    if (!free()) return false;
    if (atLens()) { d.toast('Travel', tt('You are before the lens'), ''); return false; }
    return goTo(LANDING.x, LANDING.z, LANDING.face, tt('You arrive at the sky lens'), tt('Call three times to go home'));
  }
  /** anywhere over here, behind the dark */
  function goTo(x, z, face, title, text = '') {
    if (!free()) return false;
    const f = $('fade'); f.classList.add('on'); d.emotes.stop();
    setTimeout(() => {
      wing.reset(); ufo.drop(); d.leftGround(); P.x = x; P.z = z; P.y = Math.max(w.world.groundAt(x, z, land(x, z, {}).h), SWIM_Y); P.vx = P.vy = P.vz = 0; P.face = face; P.swim = false; P.grounded = true; cam.yaw = P.face + Math.PI; cam.pitch = -0.17; cam.dist = cam.cur = 8.5;
      for (let i = 0; i < 40 && !w.prepare(P.x, P.z, 60, 1); i++) { /* the land there, all of it, behind the dark */ }
      placeT = 0; setTimeout(() => f.classList.remove('on'), 250); d.toast('Travel', title, text);
    }, 480);
    return true;
  }
  /** the UFO in the ride tray: as vehicles.js lists home's: [id, name, a word, can't] */
  const rides = {
    items() { const no = ufo.why(); return [['ufo', 'UFO', ufo.flying ? tt('Riding · {v} km/h · tap to get off', { v: ufo.kmh }) : no || tt('{blurb} · {v} km/h', { blurb: tt('Fly anywhere over this land'), v: Math.round(ufo.top * 3.6) }), !!no && !ufo.flying]]; },
    pick() { if (passage.on || thrown.on || taking) return; wing.reset(); if (ufo.flying) ufo.off(); else { d.emotes.stop(); ufo.call(); } d.context(); },
  };
  return {
    passage, step, draw, toLens, UFO_LVL,
    /** beside somebody: over here (from here, or from home), or home from here. { x, z } is where they are. False: not now */
    beside(q, title) { const a = Math.random() * 6.283; let x = q.x, z = q.z; for (let k = 0; k < 24; k++) { const r = 2.5 + k * 0.6; x = q.x + Math.sin(a + k * 0.9) * r; z = q.z + Math.cos(a + k * 0.9) * r; if (land(x, z, {}).h > 0.3) break; } return goTo(x, z, Math.atan2(q.x - x, q.z - z), title); },
    visit(q) { if (this.busy) return false; const a = Math.random() * 6.283, L = LENSES[Math.floor(Math.random() * LENSES.length)]; this.resume({ x: q.x + Math.sin(a) * 3, z: q.z + Math.cos(a) * 3, id: L.id }); return true; },
    goHome(x, z, face) { if (!free()) return false; homeTo = { x, z, face }; passage.cross(); return true; },
    get atLens() { return atLens(); },
    /** it has you, whatever it is: a lens, a whirl. Nothing you press does anything */
    get held() { return passage.on || !!(thrown && thrown.on) || !!(door && door.busy); },
    /** who runs ECHO RACER, within reach; and talked to */
    get racerNear() { return on && !!door && P.grounded && !ufo.riding && !wing.active && !passage.on && !thrown.on && door.near; }, racerTalk() { door.talk(); }, get racer() { return door; },
    /** on one's own feet, with nothing holding one: may one be an animal (folk/beasts.js) */
    get free() { return on && !this.held && !ufo.riding && !wing.active && !hook.busy && !taking; },
    ground: (x, z) => w.world.drawn(x, z), smoke: (x, y, z, n, c) => fx.smoke(x, y, z, n, c),
    get hook() { return hook; }, hookGhost: (md, char) => hook.ghost(md, char),
    /** the hook's button; false: nothing in reach */
    fireHook() { if (passage.on || thrown.on || ufo.riding || wing.active || taking || P.dive || P.swim || d.map.open) return true; if (!hook.unlocked) return true; d.emotes.stop(); return hook.fire(hookAim[0], hookAim[1]); },
    get riding() { return !!ufo && ufo.riding; }, get flying() { return !!ufo && ufo.flying && !ufo.landing; },
    /** what can be ridden here (vehicles.js setAway), or null: home's */
    get rides() { return on ? rides : null; },
    ufoOff() { ufo.off(); }, ufoGhost: () => ufo.ghost(w.scene),
    get thrown() { return thrown; }, get ufo() { return ufo; },
    get on() { return on; },
    /** something of the passage or of the other side has the screen: home's keys and buttons stand back */
    get busy() { return on || passage.on; },
    /** the light covers all of home: no need to step it (but for the first few frames of a game carried on over there: home
     *  has to have been drawn once, to have its picture taken) */
    get covered() { return passage.mode === 'warp' && !on && !passage.changed && !(still && first-- > 0); },
    get base() { return base; }, get world() { return w; }, get from() { return from; },
    /** the land to dive by there (dive.js elsewhere), or null: home's */
    sea: () => (on ? depthOf : null),
    get chestNear() { return !!chestNear(); }, get wing() { return wing; }, wingGhost: (char) => ghostSuit(char, w.scene, () => camera.position), get canWing() { return on && !!wing && !P.grounded && wing.canDeploy(); }, get canLeap() { return on && !!wing && P.grounded && wing.canDeploy(); }, openWing() { if (wing.deploy()) { d.emotes.stop(); d.context(); } }, foldWing() { if (wing.drop()) { sprung = false; d.context(); } }, get opening() { return !!taking; },
    openChest() { const c = chestNear(); if (!c) return; taking = { at: c, t: 0, spark: 0, lid: false }; P.vx = P.vz = 0; P.face = Math.atan2(c.x - P.x, c.z - P.z); d.input().reset(); },
    /** the hollow hill, for whoever is told of it (testing) */
    CAVE,
    /** come to on its shore (out of breath) */
    place(x, z, face) { P.x = x; P.z = z; P.y = Math.max(w.world.groundAt(x, z, land(x, z, {}).h), SWIM_Y); P.vx = P.vy = P.vz = 0; P.face = face; P.swim = false; P.grounded = true; cam.yaw = face + Math.PI; for (let i = 0; i < 40 && !w.prepare(x, z, 60, 1); i++) { /* behind the dark */ } },
    splash(x, z) { fx.splash(x, SWIM_Y + 1.1, z, 9); },
    /** call out over there; false: the last one is still in the air */
    call(pitch) { const r = cry.fire(P.x, P.y + 1.5, P.z, { mine: true, pitch }); if (r && w.wild.called(P.x, P.z) && !sung) { sung = true; d.toast('Standing stones', tt('The stones answer'), tt('Touch them in the order they sang')); } return r; },
    hear(x, y, z, pitch) { if (Math.hypot(x - P.x, z - P.z) < 900) { cry.fire(x, y + 1.5, z, { mine: false, pitch }); w.wild.called(x, z); } },
    jump(flash) {
      if (passage.on || thrown.on || ufo.riding || wing.active || d.map.open || P.dive || d.dive.fainting) return;
      if (hook.busy) { hook.release(4); return; } // (on the wire: Jump lets go of it, as at home)
      if (sprung && !P.grounded && P.vy < 9 && P.y - w.world.groundAt(P.x, P.z, P.y) < 0.9) { P.grounded = true; sprung = false; } // (on the little bounce one can go straight up again)
      if (!P.grounded && P.vy < 2 && P.y - w.world.groundAt(P.x, P.z, P.y) > (P.jumpReach || 0) * LEAP + 0.8 && wing.canDeploy()) { this.openWing(); return; } // (a real fall: open at once)
      if (!P.grounded && flash && phys.flash(P)) { sfx.play('flashJump', { jitter: 0.04 }); buzz('medium'); fx.flash(P.x, P.y + 0.05, P.z, Math.sin(P.face), Math.cos(P.face)); return; }
      if (!P.grounded && wing.canDeploy()) { this.openWing(); return; } // (or at the top of one's own leap, once more)
      const g = P.grounded; if (phys.jump(P) && g) sfx.play('jump', { jitter: 0.08 });
    },
    /** at home, once a frame: a little of what is to come, once a lens has answered */
    tick(dt) { passage.update(dt); if (passage.mode !== told_) { told_ = passage.mode; const i = renderer.info; trace(told_ === 'idle' ? null : `${homeward ? 'home' : 'over'} · ${told_} · ${i.memory.geometries} geo ${i.memory.textures} tex ${i.programs ? i.programs.length : 0} prog · x${post.scale}`); } if (!passage.on) readyAt = 0; if (!on && wanted && w && stage < 3 && (!passage.on || passage.mode === 'pull')) prepare(wanted > 1 ? 7 : 4); },
    /** how bright the lens at home answers now, and which: { k, L } */
    answer() { const f = passage.flash(); return { k: f.k, L: f.L && f.L.L ? f.L.L : null }; },
    /** the game carried on over there, at o ({ x, z, id }); your place at home as it stands is the lens' */
    resume(o) { make(); from = LENSES.find((L) => L.id === o.id) || lensOf(P.x, P.z); if (Math.hypot(P.x - from.x, P.z - from.z) > NEAR * 1.4) d.placeHome(from.x, from.z + 84, Math.PI); base = { x: P.x, z: P.z }; still = { x: o.x, z: o.z }; first = 14; wanted = 2; stage = Math.min(stage, 0); passage.cross(); },
    where: () => (homeward ? null : { x: P.x, z: P.z, id: from ? from.id : '' }), REACH,
  };
}
