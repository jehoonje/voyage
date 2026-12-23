// A small read-out of how hard the device is working (?perf on the address): the frame time (average and worst over
// the last second), how many frames ran long, the draw calls and triangles a frame, how many shader programs are
// built, the resolution the scene is drawn at, and which of the heavier layers are on. Made so one screenshot from a
// phone says where the time goes. Off unless asked for: it costs nothing then.
import { Q, QUALITY } from './quality.js';

/** renderer: three's; post: post.js's (for its scale). Returns { frame(now) } to call once at the top of each frame,
 *  or null when ?perf isn't on the address */
export function createPerfHud(renderer, post, scene = null) {
  if (typeof location === 'undefined' || !/[?&]perf\b/.test(location.search) || typeof document === 'undefined') return null;
  const el = document.createElement('pre');
  el.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99999;margin:0;padding:6px 8px;background:rgba(0,0,0,.62);color:#cfe;font:11px/1.35 ui-monospace,Menlo,monospace;pointer-events:none;white-space:pre;border-radius:6px';
  document.body.appendChild(el);
  renderer.info.autoReset = false; // (one frame's worth across all the passes, reset here at the top of each frame)
  let last = 0, acc = 0, n = 0, worst = 0, long = 0, shown = 0, calls = 0, tris = 0, sCalls = 0, sTris = 0, fsCalls = 0, fsTris = 0;
  // the shadow maps' share, apart (three draws them inside render(): measured round its shadow pass)
  const sm = renderer.shadowMap, sr = sm.render.bind(sm);
  sm.render = (...a) => { const c = renderer.info.render.calls, t = renderer.info.render.triangles; sr(...a); fsCalls += renderer.info.render.calls - c; fsTris += renderer.info.render.triangles - t; };
  // what in the scene is drawn most: its top-level groups by draws (meshes × material groups) and triangles
  function heaviest() {
    if (!scene) return '';
    const rows = [];
    for (const top of scene.children) {
      if (!top.visible) continue;
      let d = 0, t = 0;
      top.traverseVisible((o) => {
        if (!o.isMesh && !o.isPoints && !o.isLine) return;
        const g = o.geometry; if (!g) return;
        const inst = o.isInstancedMesh ? o.count : 1; if (!inst) return;
        const per = (g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0)) / 3;
        d += Array.isArray(o.material) ? Math.max(1, g.groups.length) : 1; t += per * inst;
      });
      if (d) rows.push([top.name || top.type, d, t]);
    }
    rows.sort((a, b) => b[1] - a[1]);
    return rows.slice(0, 5).map(([k, d, t]) => `${k.slice(0, 14)} ${d}d ${(t / 1000).toFixed(0)}k`).join('  ');
  }
  return {
    frame(now) {
      if (last) {
        const dt = now - last;
        acc += dt; n++; worst = Math.max(worst, dt); if (dt > 50) long++;
        calls = Math.max(calls, renderer.info.render.calls); tris = Math.max(tris, renderer.info.render.triangles);
        sCalls = Math.max(sCalls, fsCalls); sTris = Math.max(sTris, fsTris);
      }
      last = now;
      renderer.info.reset(); fsCalls = 0; fsTris = 0;
      if (now - shown < 1000 || !n) return;
      const pr = renderer.getPixelRatio(), sc = post && post.scale ? post.scale : 1;
      el.textContent = `${(1000 / (acc / n)).toFixed(0)} fps  ${(acc / n).toFixed(1)} ms avg  ${worst.toFixed(0)} ms worst  ${long} long (>50 ms)\n`
        + `${calls} draws  ${(tris / 1000).toFixed(0)}k tris  ${renderer.info.programs ? renderer.info.programs.length : '?'} shaders\n`
        + `  of them shadows: ${sCalls} draws  ${(sTris / 1000).toFixed(0)}k tris\n`
        + `${QUALITY}  ×${(pr * sc).toFixed(2)} px  shadows ${Q.shadowMap}  light ${Q.light ? 'on' : 'off'}  smaa ${Q.smaa ? 'on' : 'off'}\n`
        + heaviest();
      shown = now; acc = 0; n = 0; worst = 0; long = 0; calls = 0; tris = 0; sCalls = 0; sTris = 0;
    },
  };
}
