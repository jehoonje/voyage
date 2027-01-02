// A small read-out of how hard the device is working (?perf on the address): the frame time (average and worst over
// the last second), how many frames ran long, the draw calls and triangles a frame, how many shader programs are
// built, the resolution the scene is drawn at, and which of the heavier layers are on. Made so one screenshot from a
// phone says where the time goes. Off unless asked for: it costs nothing then.
import { Q, QUALITY } from './quality.js';
import { takeWatch, watch } from './perfWatch.js';

/** renderer: three's; post: post.js's (for its scale). Returns { frame(now) } to call once at the top of each frame,
 *  or null when ?perf isn't on the address */
export function createPerfHud(renderer, post, scene = null, pending = null) {
  if (typeof location === 'undefined' || !/[?&]perf\b/.test(location.search) || typeof document === 'undefined') return null;
  const el = document.createElement('pre'); el.className = 'perf'; // (racer/racer.css leaves it up in a race)
  el.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99999;margin:0;padding:6px 8px;background:rgba(0,0,0,.62);color:#cfe;font:11px/1.35 ui-monospace,Menlo,monospace;pointer-events:none;white-space:pre-wrap;overflow-wrap:anywhere;right:6px;border-radius:6px';
  document.body.appendChild(el); watch.skip = el; // (its own text changes are not counted)
  renderer.info.autoReset = false; // (one frame's worth across all the passes, reset here at the top of each frame)
  // where a slow frame's time goes: our own work (update, and the render calls that hand the frame to the graphics
  // card), against the wait after it for the next frame (the graphics card, or the phone holding frames back); whether
  // the frame loop runs more than once a frame; work still queued; how long since the page loaded and since it last
  // came back from the background (a phone can run a page slowly until then)
  let t0 = 0, cpuAcc = 0, rAcc = 0, rNow = 0, dup = 0, hidden = 0, backAt = 0;
  const rr = renderer.render.bind(renderer);
  renderer.render = (...a) => { const s = performance.now(); rr(...a); rNow += performance.now() - s; };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hidden++; else backAt = performance.now(); });
  const ago = (ms) => (ms < 120e3 ? `${(ms / 1000).toFixed(0)} s` : `${(ms / 60e3).toFixed(0)} min`);
  let last = 0, acc = 0, n = 0, worst = 0, long = 0, shown = 0, calls = 0, tris = 0, sCalls = 0, sTris = 0, fsCalls = 0, fsTris = 0;
  // the shadow maps' share, apart (three draws them inside render(): measured round its shadow pass)
  const sm = renderer.shadowMap, sr = sm.render.bind(sm);
  sm.render = (...a) => { const c = renderer.info.render.calls, t = renderer.info.render.triangles; sr(...a); fsCalls += renderer.info.render.calls - c; fsTris += renderer.info.render.triangles - t; };
  // what in the scene is really drawn most: each draw (main pass and shadow maps) counted against the top-level group
  // it belongs to, by triangles; a group with no name goes by its first child's or its mesh's kind
  const top = new WeakMap(), per = new Map(), shown5 = new Map();
  const rbd = renderer.renderBufferDirect.bind(renderer);
  const kindOf = (o) => (o.name ? 'veg ' + o.name : 'chunk');
  function labelOf(o) {
    let t = o; while (t.parent && !t.parent.isScene) t = t.parent;
    if (!t.parent) return 'post';
    if (t.name === 'chunk') return kindOf(o);
    if (t.name) return t.name;
    let n = ''; t.traverse((c) => { if (!n && c.name && !c.isBone) n = c.name; });
    return n || `${t.type}·${(o.geometry && o.geometry.type || '').replace('Geometry', '')}`;
  }
  renderer.renderBufferDirect = (camera, sc, geometry, material, object, group) => {
    let k = top.get(object); if (k === undefined) { k = labelOf(object); top.set(object, k); }
    const r = per.get(k) || [0, 0]; per.set(k, r);
    const idx = geometry.index, cnt = group ? group.count : (idx ? idx.count : (geometry.attributes.position ? geometry.attributes.position.count : 0));
    const inst = object.isInstancedMesh ? object.count : (geometry.isInstancedBufferGeometry ? geometry.instanceCount : 1);
    r[0]++; r[1] += Math.min(cnt, geometry.drawRange.count) / 3 * (inst === Infinity ? 1 : inst);
    return rbd(camera, sc, geometry, material, object, group);
  };
  // the page's own time outside the frame (perfWatch.js): timers, other frame callbacks, events, a second's worth;
  // the CSS animations running; the frame loop's time is not in it
  function outside() {
    const [tot, rows] = takeWatch(3), all = typeof document.getAnimations === 'function' ? document.getAnimations() : [];
    const tag = (a) => { const t = a.effect && a.effect.target; return (a.animationName || a.transitionProperty || 'anim') + (t ? '@' + (t.id || (typeof t.className === 'string' && t.className.split(' ')[0]) || t.tagName) : ''); };
    const names = [...new Set(all.map(tag))].slice(0, 3).join(' ');
    const kb = (b) => (b / 1e3).toFixed(0) + 'kB', up = `\nup/s tex ${upSec.tex}×${kb(upSec.texB)}  buf ${upSec.buf}×${kb(upSec.bufB)}`;
    upSec.tex = upSec.texB = upSec.buf = upSec.bufB = 0;
    const dw = [...domSecWhat].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => `${k} ${v}`).join(' '); const dom = `  page changes/s ${domSec}${dw ? ': ' + dw : ''}`; domSec = 0; domSecWhat.clear();
    return up + dom + `\nother js ${tot.toFixed(0)} ms/s  css anim ${all.length}${names ? ': ' + names : ''}` + (rows.length ? '\n  ' + rows.map(([k, v]) => `${k} ${v.toFixed(0)}`).join('\n  ') : '');
  }
  function heaviest() {
    const rows = [...shown5].sort((a, b) => b[1][1] - a[1][1]).slice(0, 6).map(([k, [d, t]]) => `${String(k).slice(0, 13)} ${d}d ${(t / 1000).toFixed(0)}k`);
    // and by draw calls (many small draws cost as much as many triangles: a model in hundreds of pieces)
    const byD = [...shown5].sort((a, b) => b[1][0] - a[1][0]).slice(0, 3).map(([k, [d]]) => `${String(k).slice(0, 13)} ${d}d`);
    return rows.slice(0, 3).join('  ') + (rows.length > 3 ? '\n' + rows.slice(3).join('  ') : '') + '\nmost draws: ' + byD.join('  ');
  }
  // a frame over 100 ms, named: what our own frame before it took, new shaders, new textures and shapes, and what
  // else happened since (note(): a save, chunks built, a step of the resolution, a place's first discovery), the last
  // three kept on screen, so one screenshot names the cause of a stall while walking
  const upSec = { tex: 0, texB: 0, buf: 0, bufB: 0 }; let domSec = 0; const domSecWhat = new Map();
  const notes = [], longs = [], longest = []; let lastCpu = 0, lastR = 0, progsWas = 0, texWas = 0, geoWas = 0;
  // the graphics card's share, sampled: every 30th frame waits at its end for the card to finish it (a one-pixel
  // read from a side target), so 'busy' is our work and the card's together, for that frame
  let nth = 0, busyAcc = 0, busyN = 0, sideFb = null; const px1 = new Uint8Array(4);
  function waitCard() {
    const gl = renderer.getContext && renderer.getContext(); if (!gl || !gl.readPixels) return false;
    if (!sideFb) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); sideFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, sideFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (renderer.resetState) renderer.resetState(); }
    const was = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sideFb); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1); gl.bindFramebuffer(gl.FRAMEBUFFER, was);
    return true;
  }
  const progsNow = () => (renderer.info.programs ? renderer.info.programs.length : 0);
  return {
    /** something that happened this frame, with how long it took (ms), for a long frame's line */
    note(tag, ms) { if (notes.length < 8) notes.push(ms != null ? `${tag} ${ms.toFixed(0)}` : tag); },
    /** the long frames' lines (tests) */
    get longs() { return longs; },
    /** call when the frame's work is done (after the last render) */
    done() {
      if (!t0) return;
      lastCpu = performance.now() - t0; lastR = rNow; cpuAcc += lastCpu; rAcc += rNow;
      if (++nth % 30 === 0 && waitCard()) { busyAcc += performance.now() - t0; busyN++; }
      t0 = 0; rNow = 0;
    },
    frame(now) {
      if (now === last) { dup++; t0 = performance.now(); rNow = 0; return; } // a second frame loop in the same frame
      t0 = performance.now(); rNow = 0;
      const pg = progsNow(), mem = renderer.info.memory;
      if (last && now - last > 100) {
        const d = (a, b, w) => (a > b ? ` +${a - b} ${w}` : '');
        const u = watch.up, kb = (b) => (b > 1e6 ? (b / 1e6).toFixed(1) + 'MB' : (b / 1e3).toFixed(0) + 'kB');
        const top = [...watch.domWhat].sort((a, b) => b[1] - a[1])[0];
        const bigs = u.big.slice().sort((a, b) => b[0] - a[0]).slice(0, 3).map(([b, d]) => `${d} ${kb(b)}`).join(' ');
        const ups = (u.tex ? ` up tex ${u.tex}×${kb(u.texB)}${bigs ? ' (' + bigs + ')' : ''}` : '') + (u.mip ? ` mips ${u.mip}` : '') + (u.bufB > 64e3 ? ` buf ${u.buf}×${kb(u.bufB)}` : '') + (u.comp ? ` link ${u.comp}` : '') + (watch.dom ? ` dom ${watch.dom} ${top ? top[0] : ''}` : '');
        longs.unshift(`${(now - last).toFixed(0)}ms ${ago(now)}: cpu ${lastCpu.toFixed(0)} (render ${lastR.toFixed(0)}) thread held ${watch.gap.toFixed(0)}${ups}${d(pg, progsWas, 'shader')}${d(mem.textures, texWas, 'tex')}${d(mem.geometries, geoWas, 'geo')}${notes.length ? ', ' + notes.join(', ') : ''}`);
        if (longs.length > 3) longs.pop();
        // and the longest two since the page opened, kept (the last three alone let a big one scroll away)
        longest.push([now - last, longs[0]]); longest.sort((a, b) => b[0] - a[0]); if (longest.length > 2) longest.pop();
      }
      progsWas = pg; texWas = mem.textures; geoWas = mem.geometries; notes.length = 0; watch.gap = 0;
      domSec += watch.dom; for (const [k, v] of watch.domWhat) domSecWhat.set(k, (domSecWhat.get(k) || 0) + v); watch.dom = 0; watch.domWhat.clear();
      upSec.tex += watch.up.tex; upSec.texB += watch.up.texB; upSec.buf += watch.up.buf; upSec.bufB += watch.up.bufB;
      watch.up.tex = watch.up.texB = watch.up.buf = watch.up.bufB = watch.up.comp = watch.up.mip = 0; watch.up.big.length = 0;
      if (last) {
        const dt = now - last;
        acc += dt; n++; worst = Math.max(worst, dt); if (dt > 50) long++;
        calls = Math.max(calls, renderer.info.render.calls); tris = Math.max(tris, renderer.info.render.triangles);
        sCalls = Math.max(sCalls, fsCalls); sTris = Math.max(sTris, fsTris);
      }
      last = now;
      renderer.info.reset(); fsCalls = 0; fsTris = 0;
      if (per.size) { shown5.clear(); for (const [k, v] of per) shown5.set(k, [v[0], v[1]]); per.clear(); }
      if (now - shown < 1000 || !n) return;
      const pr = renderer.getPixelRatio(), sc = post && post.scale ? post.scale : 1;
      const cpu = cpuAcc / n, rnd = rAcc / n, q = pending ? pending() : '';
      el.textContent = `${(1000 / (acc / n)).toFixed(0)} fps  ${(acc / n).toFixed(1)} ms avg  ${worst.toFixed(0)} ms worst  ${long} long (>50 ms)\n`
        + `${calls} draws  ${(tris / 1000).toFixed(0)}k tris  ${renderer.info.programs ? renderer.info.programs.length : '?'} shaders\n`
        + `  of them shadows: ${sCalls} draws  ${(sTris / 1000).toFixed(0)}k tris\n`
        + `${QUALITY}${/[?&]fps=[1-9]/.test(location.search) ? ' (fps cap ' + new URLSearchParams(location.search).get('fps') + ')' : ''}  ×${(pr * sc).toFixed(2)} px  shadows ${Q.shadowMap}  light ${Q.light ? 'on' : 'off'}  smaa ${Q.smaa ? 'on' : 'off'}\n`
        + `cpu ${cpu.toFixed(1)} ms (update ${(cpu - rnd).toFixed(1)}  render ${rnd.toFixed(1)})  wait ${Math.max(0, acc / n - cpu).toFixed(1)} ms  loops ${dup ? 1 + dup / n : 1}\n`
        + (busyN ? `busy with the graphics card ${(busyAcc / busyN).toFixed(1)} ms (every 30th frame)\n` : '')
        + `up ${ago(now)}  back ${hidden ? ago(now - backAt) + ' ago' : 'never'} (${hidden}×)  ${q ? q + '  ' : ''}tex ${mem.textures} geo ${mem.geometries}\n`
        + heaviest() + outside() + (longs.length ? '\nlong: ' + longs.join('\nlong: ') : '') + longest.filter(([, l]) => !longs.includes(l)).map(([, l]) => '\nlongest: ' + l).join('');
      cpuAcc = 0; rAcc = 0; dup = 0; busyAcc = 0; busyN = 0;
      shown = now; acc = 0; n = 0; worst = 0; long = 0; calls = 0; tris = 0; sCalls = 0; sTris = 0;
    },
  };
}
