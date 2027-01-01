// Diving (잠수): from the surface of the sea, down under it.
//
// Swimming where the sea is deep enough, the context button says Dive: you go under, and the stick swims you about as
// on the surface while Up (the jump button, or Space) and Down (its neighbour, or C) take you up and down — or look
// steeply down or up as you swim ahead. You hang where you stop; the floor stops you. Surface brings you straight up.
// A breath lasts BREATH.secs (a little longer each level); the gauge under the health bar counts it down, flashing
// when it runs low. Out of breath: the world fades out and you come to on the nearest dry land you could walk to,
// gasping, facing the water. Back at the surface the breath comes back in a few seconds.
import { holdButton } from './holdBtn.js';
import { SWIM_Y } from './physics.js';
import { sample, biome } from './world.js';

export const DIVE_DEPTH = 2.4; // the sea has to be this deep to dive
export const BREATH = { secs: 40, perLvl: 1, max: 80, refill: 3, low: 0.25 };
const SINK = 1.7, RISE = 1.9; // m/s down and up
const UNDER = SWIM_Y - 0.55; // below this the head is under

/** how long a breath lasts at a level (s) */
export const breathSecs = (lvl) => Math.min(BREATH.max, BREATH.secs + Math.max(0, (lvl || 1) - 1) * BREATH.perLvl);

/** the breath (0..1) after dt: down while the head is under, back up at the surface */
export function breathStep(b, dt, under, secs) {
  return under ? Math.max(0, b - dt / secs) : Math.min(1, b + dt / BREATH.refill);
}

/** dry, walkable ground where you could stand: above the water, not a river bed or a swamp's pool, not a cliff */
export function walkable(x, z, sampleFn = sample, kindFn = biome) {
  const s = sampleFn(x, z);
  if (s.h < 0.35) return false;
  const b = kindFn(s);
  if (b === 'sea' || b === 'river') return false;
  const e = 1.2, gx = sampleFn(x + e, z).h - sampleFn(x - e, z).h, gz = sampleFn(x, z + e).h - sampleFn(x, z - e).h;
  return Math.hypot(gx, gz) / (2 * e) < 0.9;
}

/** the nearest walkable ground to (x, z), searched outward ring by ring: { x, z, face (toward the water), d } or null */
export function nearestLand(x, z, sampleFn = sample, reach = 900, kindFn = biome) {
  for (let r = 3; r <= reach; r += r < 40 ? 3 : r < 200 ? 6 : 12) {
    const steps = Math.max(12, Math.round(r * 2 * Math.PI / 4));
    let best = null;
    for (let k = 0; k < steps; k++) {
      const a = k / steps * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (!walkable(px, pz, sampleFn, kindFn)) continue;
      // a little way in from the water's edge, if the ground allows (not on the very lip of it)
      const ix = px + Math.sin(a) * 2.5, iz = pz + Math.cos(a) * 2.5;
      const spot = walkable(ix, iz, sampleFn, kindFn) ? { x: ix, z: iz } : { x: px, z: pz };
      best = { x: spot.x, z: spot.z, face: Math.atan2(x - spot.x, z - spot.z), d: r };
      break;
    }
    if (best) return best;
  }
  return null;
}

/**
 * ctx: { P, progress, tt, sfx, hero, buzz, onFaint(spot) → void (put the diver there), heightAt(x, z) (the waves),
 *        plunge(): one goes under, for its sound ·
 *        tank() → true with a diving suit on: the breath does not run out · quick() → how much quicker one goes up and down,
 *        elsewhere() → null, or another land than home's to dive by: its (x, z) → { h } (the other side: other/) }
 */
export function createDive(ctx) {
  const { P, progress, tt } = ctx;
  const $ = (id) => document.getElementById(id);
  const gauge = $('breath'), bar = $('breathBar'), txt = $('breathTxt'), downBtn = $('diveDown'), jumpBtn = $('jumpBtn');
  let breath = 1, fainting = false, warned = false, upHeld = false, downHeld = false, toSurface = false, wasActive = false, jumpLabel = null, duck = 0, idleTop = 0;
  const secs = () => breathSecs(progress.state.lvl) + (ctx.more ? ctx.more() : 0), tank = () => !!(ctx.tank && ctx.tank()), quick = () => (ctx.quick ? ctx.quick() : 1);
  const other = () => (ctx.elsewhere && ctx.elsewhere()) || null, noKind = () => '';
  const depthHere = () => -(other() || sample)(P.x, P.z).h;
  const seaHere = () => !!other() || biome(sample(P.x, P.z)) === 'sea'; // (all the water there is the sea)

  // holding Up (the jump button, Space) and Down (its neighbour, C)
  const hold = (el, set) => holdButton(el, () => P.dive, set);
  hold(jumpBtn, (v) => { upHeld = v; });
  hold(downBtn, (v) => { downHeld = v; });
  addEventListener('keydown', (e) => {
    if (!P.dive || (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA'))) return;
    if (e.code === 'Space') { upHeld = true; e.preventDefault(); }
    if (e.code === 'KeyC' || e.code === 'ControlLeft') { downHeld = true; e.preventDefault(); }
  });
  addEventListener('keyup', (e) => {
    if (e.code === 'Space') upHeld = false;
    if (e.code === 'KeyC' || e.code === 'ControlLeft') downHeld = false;
  });

  function hud(show) {
    if (!gauge) return;
    if (gauge.hidden !== !show) gauge.hidden = !show; // (only when it changes: set again each frame, the browser looked at the page anew)
    if (!show) return;
    bar.style.width = breath * 100 + '%';
    txt.textContent = tank() ? '∞' : Math.ceil(breath * secs());
    gauge.classList.toggle('low', breath < BREATH.low);
  }
  function stop() {
    P.dive = false; P.diveVy = 0; toSurface = false; upHeld = downHeld = false;
    P.tiltX = 0; P.tiltPivot = 0;
  }
  function faint() {
    fainting = true;
    stop();
    const fade = $('fade');
    if (fade) { fade.style.transition = 'opacity 1.3s'; fade.style.opacity = '1'; }
    if (ctx.sfx) ctx.sfx.play && ctx.sfx.play('bigSplash', { vol: 0.4 });
    setTimeout(() => {
      const o = other(), spot = (o ? nearestLand(P.x, P.z, o, 4000, noKind) : nearestLand(P.x, P.z)) || { x: 0, z: o ? 114 : 0, face: o ? Math.PI : 0 };
      ctx.onFaint && ctx.onFaint(spot);
      breath = 1; warned = false;
      setTimeout(() => {
        if (fade) fade.style.opacity = '0';
        fainting = false;
        setTimeout(() => { if (fade) fade.style.transition = ''; }, 1400);
        progress.toast('Diving', tt('You ran out of breath'), tt('You came to on the nearest shore'));
      }, 600);
    }, 1500);
  }

  return {
    get active() { return !!P.dive; },
    get breath() { return breath; },
    get fainting() { return fainting; },
    /** swimming on the sea where it is deep enough */
    canDive() { return !fainting && P.swim && !P.dive && !P.riding && seaHere() && depthHere() > DIVE_DEPTH; },
    start() {
      if (!this.canDive()) return false;
      P.dive = true; P.diveVy = -SINK; P.vy = -2.2; toSurface = false; duck = 0.9; idleTop = 0; // (head first under, a body length down)
      if (ctx.plunge) ctx.plunge(); // (its sound: deepSound.js)
      if (ctx.splash) ctx.splash(P.x, P.z);
      return true;
    },
    /** straight back up to the surface */
    surface() { if (P.dive) toSurface = true; },
    /** inp: the stick ({ y: -1 ahead }); pitch: the camera's (looking down > 0) */
    update(dt, inp, pitch, frozen) {
      if (P.dive && (!P.swim || P.riding)) stop(); // walked out of the water, or onto a boat
      const surf = ctx.heightAt ? ctx.heightAt(P.x, P.z) : 0;
      if (P.dive) {
        let vy = 0;
        if (toSurface) vy = RISE * 1.3;
        else if (duck > 0) { duck -= dt; vy = -SINK * 1.2; }
        else {
          if (upHeld) vy += RISE;
          if (downHeld) vy -= SINK;
          // swimming ahead looking steeply down (or up) takes you that way too
          const ahead = Math.max(0, -(inp ? inp.y : 0)) * (inp ? Math.min(1, inp.mag) : 0);
          if (pitch > 0.55) vy -= Math.min(1, (pitch - 0.55) * 2.5) * SINK * ahead;
          if (pitch < -0.08) vy += Math.min(1, (-0.08 - pitch) * 3) * RISE * ahead;
        }
        vy *= quick(); if (frozen) vy = 0;
        P.diveVy = vy;
        // back at the top: swimming on the surface again (going up, or just hanging there a moment)
        const atTop = P.y >= SWIM_Y + surf - 0.12;
        idleTop = atTop && vy === 0 ? idleTop + dt : 0;
        if (atTop && (vy > 0 || idleTop > 1.2)) stop();
        else {
          // the body tips toward the way it is going (head down going down)
          const hs = Math.hypot(P.vx, P.vz), want = Math.atan2(-P.vy, Math.max(0.6, hs)) * 0.9;
          P.tiltX = (P.tiltX || 0) + (Math.max(-1.1, Math.min(1.1, want)) - (P.tiltX || 0)) * Math.min(1, dt * 4);
          P.tiltPivot = 0.5;
        }
      }
      // the breath
      const under = !!P.dive && P.y < UNDER + surf;
      if (!fainting) breath = breathStep(breath, dt, under && !tank(), secs());
      if (under && !fainting && breath < BREATH.low && !warned) {
        warned = true;
        progress.toast('Diving', tt('Running out of breath'), tt('Swim up to the surface'));
        if (ctx.buzz) ctx.buzz('medium');
      }
      if (!under && breath > 0.6) warned = false;
      if (under && breath <= 0 && !fainting) faint();
      hud(!!P.dive || breath < 0.999 || fainting);
      document.body.classList.toggle('diving', !!P.dive);
      if (!!P.dive !== wasActive) {
        wasActive = !!P.dive;
        if (jumpBtn) {
          if (wasActive) { jumpLabel = jumpBtn.textContent; jumpBtn.textContent = tt('Up'); }
          else if (jumpLabel !== null) { jumpBtn.textContent = jumpLabel; jumpLabel = null; }
        }
      }
      return under;
    },
    /** testing aid */
    set breath(v) { breath = Math.max(0, Math.min(1, v)); },
  };
}
