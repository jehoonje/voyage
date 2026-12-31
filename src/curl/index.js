// The blossom hills curl up (벚꽃동산이 말려 올라간다; jehoon, Dec 29): at noon, on everyone's one clock, the land before one and
// behind one there rises and within a few breaths has closed far overhead, its groves and ponds hanging from it: what lies either side
// of the very top is one and the same land, the ring being closed, and runs on across it (jehoon's pick, Dec 30, over a strip of open
// sky there; while it rises the sky narrows and shuts). It stands so until seven, just after the sun, and lies down again. Who is in
// the hills at noon sees it rise; who comes in later goes in through a moment of white, and out again through another (stay.js).
// From outside the hills it is the hills as ever, but for the shimmer along their edge (edgeView.js).
// The tube lies across the cherry avenue, so that down the avenue the land ahead goes up, and friends further on stand on the
// wall where they truly are. Its two ends are sewn together: straight on, one comes round to where one began (loop.js).
// Only the picture bends: feet, trees and water are where they were.
//
// ?ring=500: another radius (m) for the ring in the hills, to try.
// ?curl: the trial, for looking at it anywhere on the map: up once by itself, after that by the button. ?curl=300: another radius
// (m); ?curl&ahead: what lies before and behind one rises instead of the two sides; ?curl&hold=1 (or .5): held so far closed.
import * as THREE from 'three';
import { BEND, LAND, RING, hookShaders, dress, dressNew, bentOf, deepOf } from './bend.js';
import { SHEETS } from '../farland.js';
import { blossomField } from '../blossom.js';
import { createBake } from './bake.js';
import { AIR } from '../airlight.js';
import { TREES_TO as REAL } from '../wonderFlora.js';
import { compileFor } from '../warm.js';
import { createCrowns, NEAR } from './crowns.js';
import { NOON, FLAT, UP, DOWN, isUp } from './hours.js';
import { LOOP, EDGE, inside, reach } from './loop.js';
import { createStay, ease } from './stay.js';
import { createEdgeView } from './edgeView.js';
import { createFlash } from '../flash.js';
import { land as ground0 } from '../world.js';

export const RADIUS = 244, STAY = 14; // m; s (how long the trial's one round stands)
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
    awake = true; if (bake) return; bake = createBake(); LAND.tCurlC.value = bake.colour; LAND.tCurlH.value = bake.height; LAND.tCurlV.value = bake.there; crowns = createCrowns(renderer, scene, land, bake, partsOf);
  }
  /** its shaders, built ahead while the land still lies flat */
  function build() {
    built = 1; const g = new THREE.Group(), geo = land.group.children[0].geometry; for (const m of [...bentOf(land), deepOf(land)]) g.add(new THREE.Mesh(geo, m)); for (const o of crowns.samples()) g.add(o);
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
  function lay(farland, stop = true) { if (stop) { c = 0; from = null; } BEND.k = 0; LAND.uCurlB.value.z = 0; LAND.uCurlS.value.z = 0; if (was > 0) { was = 0; dress(farland, scene, F, 0); crowns.group.visible = false; } }
  /** the hills' own afternoon (stay.js): the white, what has to be there before it clears, and the shimmer along the edge */
  let stay = null, edge = null, walled = false, post = null, move = () => {}; const C = 2 * Math.PI * R;
  const pictures = () => crowns && crowns.ready(true), ready = () => built === 2 && !!pictures() && bake.nearer(17) === 0;
  function round(dt, P, tod, on, may) {
    const fast = rush && !!bake && ready(); if (fast) rush = false;
    const back = stay.step(dt, P.x, P.z, tod, on, may, fast); if (back) { move(back[0], back[1]); px = P.x; pz = P.z; }
    c = stay.c;
  }
  /** the true ground, made ready while the ring's still stands: a little of it a frame, one kind after another, nearest first; then all of it at once (stay.js) */
  function ground({ world, foot }, farland, flora) {
    let turn = 0;
    return {
      stage(x, z, moved) { turn = (turn + 1) % 3; const a = turn === 0 ? world.stage(x, z, moved, 2.5) : (staged[0] && world.stage(x, z, moved, 0)), b = turn === 1 ? flora.stage(x, z, moved, 2.5) : staged[1], f = !moved || (turn === 2 ? farland.stage(x, z, 2.5) : staged[2]); staged = [a, b, f]; return !!(a && b && f); },
      swap(moved) { world.swap(moved); flora.swap(); if (moved) farland.swap(); else farland.unstage(); LAND.uCurlF.value.set(LOOP.fx, LOOP.fz); staged = [false, false, false]; foot(); },
      drop() { world.unstage(); flora.unstage(); farland.unstage(); staged = [false, false, false]; },
    };
  }
  let staged = [false, false, false];
  const about = (P, tod) => (tod > NOON - 0.045 && tod < FLAT + 0.01 && reach(P.x, P.z) < EDGE + 420);
  const Q = { x: 0, z: 0 };
  return {
    /** the far land and the near water, once they are made and before they are first drawn. d: what it asks of the game: { post, buzz, land(), aloft(), move(dx, dz), settled() } */
    meet(farland, env, flora, d) {
      land = farland; farland.laid = (m) => dressNew(m, farland, scene, F, was); partsOf = (k) => flora.partsOf(k); env.waterUniforms.uCurlB = LAND.uCurlB; env.waterUniforms.uCurlS = LAND.uCurlS; LAND.uCurlB.value.w = SHEETS[0].reach - 55; // (as far as the finer sheet is sure to lie)
      if (!d || trial) return; post = d.post; move = d.move; edge = createEdgeView((x, z) => ground0(x, z).h); stay = createStay({ C, land: ground0, flash: createFlash({ onStart: () => d.buzz('medium') }), ready, settled: d.settled, d: { ...d, ...ground(d, farland, flora) } });
      this.flash = stay;
    },
    hook, scene, trial, get bake() { return bake; }, set ahead(v) { ahead = v; }, set hold(v) { hold = v; }, /** testing aid: at once as far up as the hour and the place have it */ hurry() { rush = true; }, /** (and: from where on the pictures stand in for the real trees) */ set least(m) { least = m; }, get closed() { return c; }, /** m: how far the hills' real trees are wanted */ get treesTo() { return c > 0 ? near() : Infinity; }, get crowns() { return crowns; }, get state() { return { awake, built, there: !!stay && stay.in, waiting: bake ? bake.waiting : -1, mode: stay ? stay.mode : '', lap: LOOP.lap }; }, radius: R,
    /** going over the edge: nothing one does counts just now */
    get held() { return !!stay && stay.held; },
    /** in the hills while they stand curled up (no wings there) */
    get within() { return !!stay && stay.in; },
    /** one's place as it is drawn (loop.js): what stands close round one is laid out by it */
    seen(P) { Q.x = P.x + LOOP.dx; Q.z = P.z + LOOP.dz; return Q; },
    /** (carried off by a tornado; or wherever the land has to lie flat, for good) */
    lay() { if (stay && stay.in) { stay.reset(); c = 0; } if (land) lay(land); },
    /** before one is in the game yet: what one will see there is got ready */
    early(P) { const tod = time(); if (!stay || !isUp(tod) || !inside(P.x, P.z)) return; if (!awake) wake(); stay.plan(P.x, P.z); bake.update(P.x, P.z, 4, 0.02); pictures(); if (!built && bake.nearer(6) === 0) build(); },
    /** once a frame, the camera placed (by one's true place), before anything asks what is in view. ground(): its height under one; on: the land is seen (not in a room of its own); may: nothing else has one */
    update(dt, P, yaw, farland, on, ground, may = true) {
      if (trial && Math.hypot(P.x - px, P.z - pz) > 300) { c = 0; from = null; } px = P.x; pz = P.z; // (elsewhere all at once: the land there begins flat)
      home = on; const tod = time(), near_ = trial || about(P, tod) || (stay && (stay.in || stay.held));
      if (LOOP.lap && on) { camera.position.x += LOOP.dx; camera.position.z += LOOP.dz; camera.updateMatrixWorld(); }
      if (!near_ && c <= 0) { awake = false; if (walled) { walled = false; post.setGate(null); } if (was > 0) lay(farland); if (stay) stay.step(dt, P.x, P.z, tod, on, may); return; }
      if (!awake) wake(); if (trial && !btn) button(); if (stay) stay.plan(P.x, P.z);
      LAND.uCurlF.value.set(LOOP.fx, LOOP.fz); bake.update(P.x + LOOP.dx + LOOP.fx, P.z + LOOP.dz + LOOP.fz, stay && stay.held ? 12 : stay && stay.mode === 'wait' ? 4 : c > 0 ? Math.min(4, 0.8 * Math.max(1, dt * 60)) : 2.5, dt); /* (a share of the time there is: on a phone with ten pictures a second, 0.8 ms of each never caught up with somebody running) */ if (!built && bake.nearer(6) === 0 && farland.state.near > 0) build();
      let v;
      if (trial) { const taken = crowns.ready(blossomField(P.x, P.z) > 0); v = trialRound(dt, built === 2 && (c > 0 || (taken && !bake.waiting && farland.state.waiting < 3))); }
      else { if (c <= 0) pictures(); round(dt, P, tod, on, may); v = c; }
      if (edge) { const g = on ? edge.show(dt, camera.position, stay.open(tod) && may) : null; if (g || walled) { post.setGate(g); walled = !!g; } }
      if (!on) { lay(farland, false); return; }
      const at = BEND.k * R; c = v; const X = P.x + LOOP.dx, Z = P.z + LOOP.dz;
      if (at <= 0 || Math.hypot(X - BEND.x, Z - BEND.z) > 60) BEND.y = P.y;
      if (at <= 0 || !trial) { const a = yaw + (ahead ? Math.PI / 2 : 0); if (trial) { BEND.sx = Math.cos(a); BEND.sz = -Math.sin(a); } else { BEND.sx = LOOP.sx; BEND.sz = LOOP.sz; } } // (which way is up the wall. The trial: the tube runs the way one looks as it begins; ahead: across it)
      BEND.x = X; BEND.z = Z; BEND.y += (P.y - BEND.y) * Math.min(1, dt * 1.6); BEND.k = c > 0.0005 ? c / R : 0; BEND.C = !trial && c >= 1 && LOOP.on ? C : 0; const j = trial ? 0 : Math.min(1, Math.max(0, (c - 0.8) / 0.2)); /* (the trial's ring isn't sewn: its two sides are two lands) */ BEND.join = LAND.uCurlT.value = j * j * (3 - 2 * j); LAND.uCurlW.value.set(BEND.sx * C, BEND.sz * C, BEND.join); LAND.uCurlS.value.set(BEND.sx, BEND.sz, BEND.k);
      if (!(BEND.k > 0)) { crowns.update(X + LOOP.fx, Z + LOOP.fz, 0, F); lay(farland, false); if (btn) label(); return; }
      was = c; camera.updateMatrixWorld(); F.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const up = Math.min(1, c * 6); LAND.uCurlB.value.set(X, Z, up * up * (3 - 2 * up), LAND.uCurlB.value.w);
      crowns.near = near(); crowns.update(X + LOOP.fx, Z + LOOP.fz, Math.min(1, c * 40), F); dress(farland, scene, F, c); if (btn) label();
    },
  };
}
