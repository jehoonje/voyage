// ?curl (a trial, jehoon, Dec 29: "게임맵전체를 이형태로 구성하는건 어때?" … "해보자"): wherever one stands on the map, the land on both sides
// curls up, closes overhead, stays a while and lies down again; over and over, or by the button. ?curl=300: another radius (m);
// ?curl&ahead: what lies before and behind one rises instead of the two sides; ?curl&hold=1 (or .5): held so far closed (for looking at it). Only the picture bends: feet, trees and water are where they were.
import { BEND, hookShaders, soften } from './bend.js';
import { AIR } from '../airlight.js';
import { createCrowns } from './crowns.js';

export const RADIUS = 244, UP = 9, STAY = 14, DOWN = 7, REST = 5; // m; s
const ease = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * u * (u * (u * 6 - 15) + 10); };
/** how closed it is (0 flat … 1), t seconds into a round */
export function closedAt(t) { return t < UP ? ease(t / UP) : t < UP + STAY ? 1 : t < UP + STAY + DOWN ? 1 - ease((t - UP - STAY) / DOWN) : 0; }

export function createCurl({ renderer, scene, camera, params, tt }) {
  const R = Math.min(900, Math.max(120, parseFloat(params.get('curl')) || RADIUS)); let hold = params.has('hold') ? Math.min(1, Math.max(0, parseFloat(params.get('hold')))) : -1;
  let ahead = params.has('ahead'), home = true, crowns = null, t = -1, mode = 'round', c = 0, from = null, btn = null; const hook = hookShaders(renderer, (s, cam) => home && s === scene && cam === camera, air);
  /** the air inside: clearer, so that the walls and the ceiling show (at home the haze lies low and closes some way off, which is
   *  just where they go up). Only while this one picture is drawn: whatever else asks after the fog finds it as it was */
  function air(s) {
    const f = s.fog, A = AIR.uAirFar.value, n = f.near, d = f.far, x = A.x, w = A.w, far = crowns && crowns.sheet; f.near = n * (1 + c); f.far = d * (1 + 3 * c); A.x = x * (1 + 0.1 * c); A.w = w * (1 + 0.65 * c);
    if (far) { far.fogNear.value = f.near; far.fogFar.value = f.far; }
    return () => { f.near = n; f.far = d; A.x = x; A.w = w; };
  }
  function button() {
    btn = document.createElement('button'); btn.type = 'button'; btn.id = 'curlBtn';
    btn.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top, 0px) + 64px);transform:translateX(-50%);z-index:30;padding:9px 16px;border:0;border-radius:999px;background:rgba(18,22,28,.55);color:#fff;font:600 13px/1.2 inherit;font-family:inherit;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)';
    btn.addEventListener('click', () => { mode = mode === 'up' || (mode === 'round' && t >= 0 && t < UP + STAY) ? 'down' : 'up'; label(); }); document.body.append(btn); label();
  }
  const label = () => { const s = tt(mode === 'up' || (mode === 'round' && t >= 0 && t < UP + STAY) ? 'Lay the land flat' : 'Curl up the land'); if (btn.textContent !== s) btn.textContent = s; };
  return {
    hook, scene, set ahead(v) { ahead = v; }, set hold(v) { hold = v; }, get closed() { return c; }, get crowns() { return crowns; }, radius: R,
    /** once a frame, the camera placed, before anything asks what is in view. on: walking the ordinary land (not in a house, under the sea …) */
    update(dt, P, yaw, farland, on) {
      home = on; if (!btn) button(); if (!crowns) {
        crowns = createCrowns(scene, farland, Math.PI * R + 20);
        const lay = farland.update; farland.update = (x, z, L, ms, y) => lay.call(farland, x, z, L, ms, y + 200); // (its nearest tiles laid finer, as they are for one flying: here they stand up before one)
      }
      const ready = !crowns.waiting && farland.state.near > 0, at = c;
      if (hold >= 0) c = hold;
      else if (mode === 'round') { if (t >= 0 || ready) t = t < 0 ? 0 : (t + dt) % (UP + STAY + DOWN + REST); c = closedAt(Math.max(0, t)); }
      else { t = -1; const goal = mode === 'up' ? 1 : 0; from ??= { c, goal, u: 0 }; if (from.goal !== goal) from = { c, goal, u: 0 }; from.u += dt / (goal ? UP : DOWN); c = from.c + (goal - from.c) * ease(from.u); }
      if (!on) c = 0;
      if (at <= 0 || Math.hypot(P.x - BEND.x, P.z - BEND.z) > 60) BEND.y = P.y;
      if (at <= 0 || !(BEND.k > 0)) { const a = yaw + (ahead ? Math.PI / 2 : 0); BEND.sx = Math.cos(a); BEND.sz = -Math.sin(a); } // (the tube runs the way one looks as it begins; ahead: across it)
      BEND.x = P.x; BEND.z = P.z; BEND.y += (P.y - BEND.y) * Math.min(1, dt * 1.6); BEND.k = c > 0.0005 ? c / R : 0;
      crowns.update(P.x, P.z, Math.min(1, c * 5), c > 0 ? 1 : 3); soften(farland, scene, camera.position.x, camera.position.z); label();
    },
  };
}
