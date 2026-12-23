// A small read-out of how hard the device is working (?perf on the address): the frame time (average and worst over
// the last second), how many frames ran long, the draw calls and triangles a frame, how many shader programs are
// built, the resolution the scene is drawn at, and which of the heavier layers are on. Made so one screenshot from a
// phone says where the time goes. Off unless asked for: it costs nothing then.
import { Q, QUALITY } from './quality.js';

/** renderer: three's; post: post.js's (for its scale). Returns { frame(now) } to call once at the top of each frame,
 *  or null when ?perf isn't on the address */
export function createPerfHud(renderer, post) {
  if (typeof location === 'undefined' || !/[?&]perf\b/.test(location.search) || typeof document === 'undefined') return null;
  const el = document.createElement('pre');
  el.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99999;margin:0;padding:6px 8px;background:rgba(0,0,0,.62);color:#cfe;font:11px/1.35 ui-monospace,Menlo,monospace;pointer-events:none;white-space:pre;border-radius:6px';
  document.body.appendChild(el);
  renderer.info.autoReset = false; // (one frame's worth across all the passes, reset here at the top of each frame)
  let last = 0, acc = 0, n = 0, worst = 0, long = 0, shown = 0, calls = 0, tris = 0;
  return {
    frame(now) {
      if (last) {
        const dt = now - last;
        acc += dt; n++; worst = Math.max(worst, dt); if (dt > 50) long++;
        calls = Math.max(calls, renderer.info.render.calls); tris = Math.max(tris, renderer.info.render.triangles);
      }
      last = now;
      renderer.info.reset();
      if (now - shown < 1000 || !n) return;
      const pr = renderer.getPixelRatio(), sc = post && post.scale ? post.scale : 1;
      el.textContent = `${(1000 / (acc / n)).toFixed(0)} fps  ${(acc / n).toFixed(1)} ms avg  ${worst.toFixed(0)} ms worst  ${long} long (>50 ms)\n`
        + `${calls} draws  ${(tris / 1000).toFixed(0)}k tris  ${renderer.info.programs ? renderer.info.programs.length : '?'} shaders\n`
        + `${QUALITY}  ×${(pr * sc).toFixed(2)} px  shadows ${Q.shadowMap}  light ${Q.light ? 'on' : 'off'}  smaa ${Q.smaa ? 'on' : 'off'}`;
      shown = now; acc = 0; n = 0; worst = 0; long = 0; calls = 0; tris = 0;
    },
  };
}
