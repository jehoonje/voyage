// Touch joystick (left half), camera drag (right half), pinch to zoom (two fingers on the camera side, or both
// thumbs landing together anywhere), keyboard, jump/run buttons.
import { clamp } from './noise.js';
import { uiSize } from './uiSize.js';

export function createInput({ onJump, onMap, onLook, onZoom, onTap = () => {}, allow = () => true }) {
  const $ = (id) => document.getElementById(id);
  const joyEl = $('joy'), knob = $('knob'), touch = $('touch'), runBtn = $('runBtn');
  const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  const look = { id: null, lx: 0, ly: 0 };
  const pinch = { id: null, x: 0, y: 0, d: 0 }; // second finger of a pinch
  const first = { id: null, t: 0, x: 0, y: 0, moved: false }; // the most recent lone touch, to spot two thumbs landing together
  const TOGETHER = 260; // ms
  const pair = { a: null, b: null, t: 0, ax: 0, ay: 0, bx: 0, by: 0, cx: 0, cy: 0, dx: 0, dy: 0 }; // those two, till it is seen what they are about: where each came down, and where it is
  const keys = {};
  let running = false;

  function joyHome() {
    joy.ox = Math.max(90, innerWidth * 0.16);
    joy.oy = innerHeight - 110;
    joyEl.style.translate = `${joy.ox}px ${joy.oy}px`; // `translate`, not `transform`: Settings › Interface size scales it about its centre
    knob.style.transform = '';
  }
  joyHome();
  addEventListener('resize', () => { if (joy.id === null) joyHome(); });

  function joyRelease() { joy.id = null; joy.x = joy.y = 0; joyEl.classList.remove('act'); joyHome(); }
  touch.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const solo = joy.id === null && look.id === null;
    // both thumbs down at (nearly) the same moment, the first one still: that may be a pinch, wherever they are
    if (!solo && first.id !== null && !first.moved && e.timeStamp - first.t < TOGETHER && pinch.id === null) {
      // (perhaps: one pushes the stick and turns the view with two thumbs that land together as well. So each is what it
      // would be by itself, until they are seen to draw together or apart: see asPair)
      Object.assign(pair, { a: first.id, b: e.pointerId, t: e.timeStamp, ax: first.x, ay: first.y, bx: e.clientX, by: e.clientY, cx: first.x, cy: first.y, dx: e.clientX, dy: e.clientY });
    }
    if (solo) Object.assign(first, { id: e.pointerId, t: e.timeStamp, x: e.clientX, y: e.clientY, moved: false });
    else first.id = null;
    const left = e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.5; // a mouse always turns the view (it has W A S D to walk)
    // the first-visit walk may hold a side back while it teaches the other (allow: 'move' | 'look')
    if (left ? !allow('move') && joy.id === null : !allow('look')) return;
    if (left && joy.id === null) {
      Object.assign(joy, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
      joyEl.style.translate = `${joy.ox}px ${joy.oy}px`; // `translate`, not `transform`: Settings › Interface size scales it about its centre
      joyEl.classList.add('act');
    } else if (look.id === null) {
      Object.assign(look, { id: e.pointerId, lx: e.clientX, ly: e.clientY });
    } else if (pinch.id === null) {
      Object.assign(pinch, { id: e.pointerId, x: e.clientX, y: e.clientY, d: Math.hypot(e.clientX - look.lx, e.clientY - look.ly) });
    }
    try { touch.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
  });
  /** two thumbs that landed together: a pinch if both go sideways, each against the other; nothing of the kind once either
   *  goes another way, or a while has gone by */
  function asPair(e) {
    if (e.pointerId === pair.a) { pair.cx = e.clientX; pair.cy = e.clientY; } else if (e.pointerId === pair.b) { pair.dx = e.clientX; pair.dy = e.clientY; } else return;
    const ux = pair.cx - pair.ax, uy = pair.cy - pair.ay, vx = pair.dx - pair.bx, vy = pair.dy - pair.by, u = Math.hypot(ux, uy), v = Math.hypot(vx, vy);
    if (e.timeStamp - pair.t > 600 || (u > 16 && Math.abs(uy) > Math.abs(ux)) || (v > 16 && Math.abs(vy) > Math.abs(vx)) || ((u > 44 || v > 44) && Math.min(u, v) < 8)) { pair.a = pair.b = null; return; }
    if (u < 12 || v < 12 || ux * vx >= 0) return;
    joyRelease(); Object.assign(look, { id: pair.a, lx: pair.cx, ly: pair.cy }); Object.assign(pinch, { id: pair.b, x: pair.dx, y: pair.dy, d: Math.hypot(pair.dx - pair.cx, pair.dy - pair.cy) }); pair.a = pair.b = first.id = null;
  }
  touch.addEventListener('pointermove', (e) => {
    if (pair.a !== null) asPair(e);
    if (e.pointerId === first.id) {
      if (Math.hypot(e.clientX - first.x, e.clientY - first.y) > 14) first.moved = true;
      if (first.moved) first.id = null; else { first.x = e.clientX; first.y = e.clientY; }
    }
    if (e.pointerId === joy.id) {
      let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
      const k = uiSize(), l = Math.hypot(dx, dy), max = 56 * k; // the stick's reach on screen, at its drawn size
      if (l > max) { dx *= max / l; dy *= max / l; }
      joy.x = dx / max; joy.y = dy / max;
      knob.style.transform = `translate(${dx / k}px,${dy / k}px)`;
    } else if (e.pointerId === look.id || e.pointerId === pinch.id) {
      if (pinch.id !== null) { // two fingers: spread to zoom in, pinch to zoom out
        if (e.pointerId === look.id) { look.lx = e.clientX; look.ly = e.clientY; } else { pinch.x = e.clientX; pinch.y = e.clientY; }
        const d = Math.hypot(pinch.x - look.lx, pinch.y - look.ly);
        onZoom((pinch.d - d) * 4);
        pinch.d = d;
      } else {
        onLook(e.clientX - look.lx, e.clientY - look.ly);
        look.lx = e.clientX; look.ly = e.clientY;
      }
    }
  });
  const end = (e) => {
    if (e.pointerId === pair.a || e.pointerId === pair.b) pair.a = pair.b = null;
    // a quick touch that didn't move: a tap on the world (someone's avatar, say)
    if (e.pointerId === first.id) { first.id = null; if (!first.moved && e.type === 'pointerup' && e.timeStamp - first.t < 350) onTap(e.clientX, e.clientY); }
    if (e.pointerId === joy.id) joyRelease();
    if (e.pointerId === pinch.id) pinch.id = null;
    if (e.pointerId === look.id) { // the other finger keeps steering the camera
      if (pinch.id !== null) { Object.assign(look, { id: pinch.id, lx: pinch.x, ly: pinch.y }); pinch.id = null; } else look.id = null;
    }
  };
  touch.addEventListener('pointerup', end);
  touch.addEventListener('pointercancel', end);
  touch.addEventListener('wheel', (e) => { e.preventDefault(); onZoom(e.deltaY * (e.deltaMode === 1 ? 30 : 1)); }, { passive: false });

  addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return; // typing a sign or a name
    keys[e.code] = true;
    if (e.code === 'Space') { onJump(); e.preventDefault(); }
    if (e.code === 'KeyM') onMap();
    if (e.code === 'Equal' || e.code === 'NumpadAdd') onZoom(-120);
    if (e.code === 'Minus' || e.code === 'NumpadSubtract') onZoom(120);
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });

  $('jumpBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); onJump(); });
  runBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    running = !running;
    runBtn.classList.toggle('on', running);
    runBtn.setAttribute('aria-pressed', running);
  });
  $('mapBtn').addEventListener('click', onMap);
  $('radar').addEventListener('click', onMap); // the radar is the map, small: a tap opens it whole

  // a finger whose lifting never reached us (an overlay came up over it, the page lost the pointer): let go of it
  const reset = () => { if (joy.id !== null) joyRelease(); look.id = null; pinch.id = null; first.id = null; pair.a = pair.b = null; };
  touch.addEventListener('lostpointercapture', end);
  addEventListener('blur', reset);

  return {
    reset,
    /** which thumbs are down right now (the first-visit walk hides its demo while you're doing it yourself) */
    get touching() { return { joy: joy.id !== null, look: look.id !== null }; },
    /** movement intent in screen space: x right, y down, mag 0..1 */
    read() {
      let x = joy.x, y = joy.y;
      if (keys.KeyW || keys.ArrowUp) y = -1;
      if (keys.KeyS || keys.ArrowDown) y = 1;
      if (keys.KeyA || keys.ArrowLeft) x = -1;
      if (keys.KeyD || keys.ArrowRight) x = 1;
      // the keys on their own (the stick untouched): kf forward +1 / back −1, kt right +1 / left −1
      const kf = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
      const kt = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      return { x, y, mag: clamp(Math.hypot(x, y), 0, 1), run: running || keys.ShiftLeft || keys.ShiftRight, key: joy.id === null && (kf !== 0 || kt !== 0), kf, kt };
    },
  };
}
