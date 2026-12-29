// The blossom hills curl up (벚꽃동산이 말려 올라간다; jehoon, Dec 29): at noon, on everyone's one clock, the land before one and
// behind one there rises and within a few breaths has closed far overhead, its groves and ponds hanging from it, lost at the very
// top in the sky and the clouds that were there before; it stands so all afternoon, and as the sun goes it lies down again. Nobody
// is moved anywhere: who is in the hills at noon sees it rise, who walks in later sees it rise as they come in over the edge,
// and who leaves sees it sink. From outside the hills it is the hills as ever.
// The tube lies across the cherry avenue, the same way for everyone, so that down the avenue the land ahead goes up, and friends
// further on stand on the wall where they truly are. Only the picture bends: feet, trees and water are where they were.
// High up (wings, a glider) it lies flat: nobody flies into the ceiling.
//
// ?ring=500: another radius (m) for the ring in the hills, to try.
// ?curl: the trial, for looking at it anywhere on the map: up once by itself, after that by the button. ?curl=300: another radius
// (m); ?curl&ahead: what lies before and behind one rises instead of the two sides; ?curl&hold=1 (or .5): held so far closed.
import * as THREE from 'three';
import { BEND, LAND, RING, hookShaders, dress, bentOf } from './bend.js';
import { SHEETS } from '../farland.js';
import { BLOSSOM, blossomField, AVENUE } from '../blossom.js';
import { createBake } from './bake.js';
import { AIR } from '../airlight.js';
import { TREES_TO as REAL } from '../wonderFlora.js';
import { compileFor } from '../warm.js';
import { createCrowns, NEAR } from './crowns.js';
import { isUp, inHills, isLow, NOON, FLAT, UP, DOWN } from './hours.js';

export const RADIUS = 400, STAY = 14; // m; s (how long the trial's one round stands)
const ease = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * u * (u * (u * 6 - 15) + 10); };
/** how closed it is (0 flat … 1), t seconds into a round */
export function closedAt(t) { return t < UP ? ease(t / UP) : t < UP + STAY ? 1 : t < UP + STAY + DOWN ? 1 - ease((t - UP - STAY) / DOWN) : 0; }

export function createCurl({ renderer, scene, camera, params, tt, time, target }) {
  const trial = params.has('curl'), R = Math.min(900, Math.max(120, parseFloat(params.get('ring') || params.get('curl')) || RADIUS)); RING.R = R; let hold = trial && params.has('hold') ? Math.min(1, Math.max(0, parseFloat(params.get('hold')))) : -1;
  let partsOf = () => null, ahead = params.has('ahead'), home = true, land = null, crowns = null, bake = null, t = -1, mode = 'round', c = 0, from = null, btn = null, there = false, awake = false, built = 0, was = 0, px = 0, pz = 0, rush = false; const hook = hookShaders(renderer, camera, (sc, cam) => home && sc === scene && cam === camera, air);
  const wide = Math.max(1, R / 244); // (the further off the walls, the clearer)
  /** the air inside: clearer, so that the walls and the ceiling show (at home the haze lies low and closes some way off, which is
   *  just where they go up). Only while this one picture is drawn: whatever else asks after the fog finds it as it was */
  function air(sc) {
    const f = sc.fog, A = AIR.uAirFar.value, n = f.near, d = f.far, x = A.x, w = A.w, far = crowns && crowns.sheet; f.near = n * (1 + c); f.far = d * (1 + 3 * c * wide); A.x = x * (1 + 0.1 * c); A.w = w * (1 + 0.65 * c * wide);
    if (far) { far.fogNear.value = f.near; far.fogFar.value = f.far; }
    return () => { f.near = n; f.far = d; A.x = x; A.w = w; };
  }
  function button() {
    btn = document.createElement('button'); btn.type = 'button'; btn.id = 'curlBtn';
    btn.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top, 0px) + 64px);transform:translateX(-50%);z-index:30;padding:9px 16px;border:0;border-radius:999px;background:rgba(18,22,28,.55);color:#fff;font:600 13px/1.2 inherit;font-family:inherit;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)';
    btn.addEventListener('click', () => { mode = mode === 'up' || (mode === 'round' && t >= 0 && t < UP + STAY) ? 'down' : 'up'; label(); }); document.body.append(btn); label();
  }
  const label = () => { const q = tt(mode === 'up' || (mode === 'round' && t >= 0 && t < UP + STAY) ? 'Lay the land flat' : 'Curl up the land'); if (btn.textContent !== q) btn.textContent = q; };
  /** the hills' real trees give way to the crowns from afar inward as the haze lifts from them: nothing changes all at once */
  let least = NEAR; const near = () => REAL + (least - REAL) * Math.min(1, Math.max(0, (c - 0.04) / 0.5));
  const F = new THREE.Frustum(), M = new THREE.Matrix4();
  /** everything it needs, made the first time the hills are near in the afternoon (or for the trial) */
  function wake() {
    awake = true; if (bake) return; bake = createBake(); LAND.tCurlC.value = bake.colour; LAND.tCurlH.value = bake.height; crowns = createCrowns(renderer, scene, land, bake, partsOf);
  }
  /** its shaders, built ahead while the land still lies flat */
  function build() {
    built = 1; const g = new THREE.Group(), geo = land.group.children[0].geometry; for (const m of bentOf(land)) g.add(new THREE.Mesh(geo, m)); for (const o of crowns.samples()) g.add(o);
    compileFor(renderer, g, camera, scene, target()).catch(() => {}).then(() => { built = 2; });
  }
  function trialRound(dt, ready) {
    if (hold >= 0) return hold;
    if (mode === 'round') { if (t >= 0 || ready) t = t < 0 ? 0 : t + dt; const v = closedAt(Math.max(0, t)); if (t > UP + STAY + DOWN) { mode = 'down'; from = { c: 0, goal: 0, u: 1 }; } return v; }
    t = -1; return toward(mode === 'up' ? 1 : 0, dt);
  }
  /** on its way up, or down, from wherever it was: off gently, and gently home */
  function toward(goal, dt) {
    from ??= { c, goal, u: c === goal ? 1 : 0 }; if (from.goal !== goal) from = { c, goal, u: 0 }; from.u = Math.min(1, from.u + dt / (goal ? UP : DOWN)); return from.c + (goal - from.c) * ease(from.u);
  }
  /** flat, at once (carried off, in at a door …) */
  function lay(farland, stop = true) { if (stop) { c = 0; from = null; } BEND.k = 0; LAND.uCurlB.value.z = 0; if (was > 0) { was = 0; dress(farland, scene, F, 0); crowns.group.visible = false; } }
  return {
    /** the far land and the near water, once they are made and before they are first drawn */
    meet(farland, env, flora) { land = farland; partsOf = (k) => flora.partsOf(k); env.waterUniforms.uCurlB = LAND.uCurlB; LAND.uCurlB.value.w = SHEETS[0].reach - 55; }, // (as far as the finer sheet is sure to lie)
    hook, scene, trial, get bake() { return bake; }, set ahead(v) { ahead = v; }, set hold(v) { hold = v; }, /** testing aid: at once as far up as the hour and the place have it */ hurry() { rush = true; }, /** (and: from where on the pictures stand in for the real trees) */ set least(m) { least = m; }, get closed() { return c; }, /** m: how far the hills' real trees are wanted */ get treesTo() { return c > 0 ? near() : Infinity; }, get crowns() { return crowns; }, get state() { return { awake, built, there, waiting: bake ? bake.waiting : -1 }; }, radius: R,
    lay() { if (land) lay(land); },
    /** once a frame, the camera placed, before anything asks what is in view. ground(): its height under one; on: walking the ordinary land (not in a house, under the sea …) */
    update(dt, P, yaw, farland, on, ground) {
      if (Math.hypot(P.x - px, P.z - pz) > 300) { c = 0; from = null; } px = P.x; pz = P.z; // (elsewhere all at once: the land there begins flat)
      home = on; const tod = time(), about = trial || (tod > NOON - 0.045 && tod < FLAT + 0.01 && Math.hypot(P.x - BLOSSOM.x, P.z - BLOSSOM.z) < BLOSSOM.r + BLOSSOM.edge + 420);
      if (!about && c <= 0) { awake = false; if (was > 0) lay(farland); return; }
      if (!awake) wake(); if (trial && !btn) button();
      bake.update(P.x, P.z, c > 0 ? 0.8 : 2.5, dt);
      const taken = crowns.ready(!trial || blossomField(P.x, P.z) > 0), ready = built === 2 && (c > 0 || (taken && !bake.waiting && farland.state.waiting < 3)); if (!built && !bake.waiting && farland.state.near > 0) build();
      let v;
      if (trial) v = trialRound(dt, ready);
      else { // (the hour, the place, how high one is)
        there = isUp(tod) && inHills(blossomField(P.x, P.z), there) && isLow(P.y - ground(), there); if (rush && ready) { rush = false; if (there) from = { c: 1, goal: 1, u: 1 }; } v = toward(there && ready ? 1 : 0, dt);
      }
      if (!on) { lay(farland); return; }
      const at = c; c = v;
      if (at <= 0 || Math.hypot(P.x - BEND.x, P.z - BEND.z) > 60) BEND.y = P.y;
      if (at <= 0 || !(BEND.k > 0)) { const a = yaw + (ahead ? Math.PI / 2 : 0); if (trial) { BEND.sx = Math.cos(a); BEND.sz = -Math.sin(a); } else { BEND.sx = AVENUE.c; BEND.sz = AVENUE.s; } } // (which way is up the wall. The trial: the tube runs the way one looks as it begins; ahead: across it)
      BEND.x = P.x; BEND.z = P.z; BEND.y += (P.y - BEND.y) * Math.min(1, dt * 1.6); BEND.k = c > 0.0005 ? c / R : 0;
      if (!(BEND.k > 0)) { crowns.update(P.x, P.z, 0, F); lay(farland, false); if (btn) label(); return; }
      was = c; camera.updateMatrixWorld(); F.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const up = Math.min(1, c * 6); LAND.uCurlB.value.set(P.x, P.z, up * up * (3 - 2 * up), LAND.uCurlB.value.w);
      crowns.near = near(); crowns.update(P.x, P.z, Math.min(1, c * 40), F); dress(farland, scene, F, c); if (btn) label();
    },
  };
}
