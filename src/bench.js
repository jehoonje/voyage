// ?bench: a measurement run on the device itself. Standing still, it draws the same view a few seconds at a time
// with one layer taken away each time (the shadows, the grass, the trees, the autumn walks' trees, the sky and its
// clouds, then each picture pass on its own: the contact shade, the halos, the sun's shafts, the scene's depth, the
// 16-bit colour, 2 samples, none; then all the passes, half the resolution, then all of them at once), and
// shows what each one costs as a table. Each frame of a run waits for the graphics card to finish (a one-pixel read),
// so the 'busy' time is the work itself, not held to the screen's 16.7 ms: what is saved shows even at 60 fps — with the full view measured again at the end, so a phone that slowed down
// (warm) or a frame rate held at 30 (low power) shows in the numbers too. Nothing is changed for good: every layer
// comes back after its turn.
// the tall wood's kinds (vegetation.js TALL; kept apart here so this file loads nothing heavy)
const TALL = new Set(['pine', 'snowpine', 'broad', 'jungle', 'palm', 'cabbage', 'datepalm', 'pohutukawa', 'birch', 'willow', 'treefern', 'charred', 'charred2', 'charred3']);

const SETTLE = 800, MEASURE = 2200; // ms per step: let it settle, then measure (31 steps: about 1 min 40 s in all)
const OFF = 1 << 30; // a layer no camera sees (objects moved here are left out of the view and the shadow maps)

/** a preview build (Vercel's per-branch addresses, or this computer), where the settings offer "Measure performance" */
export const isPreview = (host = typeof location !== 'undefined' ? location.hostname : '') => /-jehoonjes-projects\.vercel\.app$/.test(host) || host === 'localhost' || host === '127.0.0.1';
const KEY = 'echo-bench';

/** ctl: { renderer, scene, post, setPlain(on), setHalf(on), setSky(off) }. Returns null where there is no page. It runs at once
 *  with ?bench on the address; the address is remembered for the tab (a sign-in comes back to the page without it),
 *  and begin() starts a run from the settings' button. */
export function createBench(ctl) {
  if (typeof location === 'undefined' || typeof document === 'undefined') return null;
  let asked = /[?&]bench\b/.test(location.search);
  try { if (asked) sessionStorage.setItem(KEY, '1'); else asked = sessionStorage.getItem(KEY) === '1'; } catch { /* no storage: the address alone */ }
  const { renderer, scene } = ctl;
  const hidden = new Map(); // object → its layers before
  const hide = (test) => scene.traverse((o) => { if (test(o) && !hidden.has(o)) { hidden.set(o, o.layers.mask); o.traverse((c) => { if (!hidden.has(c)) hidden.set(c, c.layers.mask); c.layers.mask = OFF; }); } });
  const showAll = () => { for (const [o, m] of hidden) o.layers.mask = m; hidden.clear(); };
  const topOf = (o) => { let t = o; while (t.parent && !t.parent.isScene) t = t.parent; return t; };
  const isVeg = (o, tall) => o.isInstancedMesh && topOf(o).name === 'chunk' && o.name && o.name !== 'ground' && TALL.has(o.name) === tall;
  const pt = (name) => ({ on() { if (ctl.post && ctl.post.setTest) ctl.post.setTest(name, false); }, off() { if (ctl.post && ctl.post.setTest) ctl.post.setTest(name, true); } });
  const LAYERS = {
    shadows: { on() { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; }, off() { renderer.shadowMap.autoUpdate = true; } },
    grass: { on() { hide((o) => o.name === 'grass'); }, off: showAll },
    trees: { on() { hide((o) => isVeg(o, true)); }, off: showAll },
    seasons: { on() { hide((o) => o.name === 'seasons'); }, off: showAll },
    sky: { on() { hide((o) => o.name === 'sky'); if (ctl.setSky) ctl.setSky(true); }, off() { showAll(); if (ctl.setSky) ctl.setSky(false); } },
    // the picture passes, one at a time (post.js setTest): the contact shade, the halos and the eye, the sun's
    // shafts, the scene's depth (the light in the air and the contact shade need it), the 16-bit colour, fewer samples
    ao: pt('ao'), bloom: pt('bloom'), shafts: pt('shafts'), depth: pt('depth'), hdr: pt('hdr'), msaa2: pt('msaa2'), msaa0: pt('msaa0'),
    post: { on() { ctl.setPlain(true); }, off() { ctl.setPlain(false); } },
    half: { on() { ctl.setHalf(true); }, off() { ctl.setHalf(false); } },
  };
  const ALL = Object.keys(LAYERS);
  // the full view is measured again before every step, so a phone that slows down partway (or a slow spell that
  // comes and goes by itself) shows as a slower full view, not as that layer's cost
  const STEPS = [];
  for (const k of [...ALL, 'all']) STEPS.push(['full', []], [k === 'all' ? 'all off' : 'no ' + k, k === 'all' ? ALL : [k]]);
  STEPS.push(['full', []]);
  const progs = () => (renderer.info && renderer.info.programs ? renderer.info.programs.length : 0);
  const scaleNow = () => (ctl.post && typeof ctl.post.scale === 'number' ? ctl.post.scale : 1);

  const el = document.createElement('pre');
  el.style.cssText = 'position:fixed;left:4px;right:4px;top:calc(env(safe-area-inset-top) + 40px);z-index:99999;margin:0;padding:8px 10px;background:rgba(0,0,0,.78);color:#cfe;font:11px/1.4 ui-monospace,Menlo,monospace;pointer-events:none;white-space:pre;border-radius:6px';
  el.textContent = '?bench: on — it starts once you are in the world'; // (shown at once, so it is plain whether it is on)
  let i = -1, t0 = 0, last = 0, on = [], times = [], cpus = [], running = false;
  const begin = () => { if (running && i >= 0 && i < STEPS.length) return; running = true; i = -1; waitFrom = 0; last = 0; rows.length = 0; el.style.background = 'rgba(0,0,0,.78)'; el.textContent = '?bench: on — it starts once you are in the world'; if (!el.parentNode) document.body.appendChild(el); };
  const rows = []; let sideFb = null; const px1 = new Uint8Array(4);
  let waitFrom = 0; // starts once you are in the world and it has had time to fill in
  if (asked) begin();
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
  function start(k, now) {
    for (const n of on) LAYERS[n].off();
    i = k; t0 = now; times = []; cpus = [];
    on = k < STEPS.length ? STEPS[k][1] : [];
    for (const n of on) LAYERS[n].on();
  }
  const f1 = (v) => v.toFixed(1).padStart(6);
  const STEP_MS = SETTLE + MEASURE;
  function table(done, now = 0) {
    // one line a layer, narrow enough for a phone held upright: the full view just before, then without it (ms a
    // frame), the difference and our own cpu ms; new shaders and the drawing scale on a line below the table
    const left = done ? 0 : Math.max(0, Math.ceil(((STEPS.length - i) * STEP_MS - (now - t0)) / 1000));
    el.style.background = done ? 'rgba(0,80,35,.9)' : 'rgba(0,0,0,.78)';
    let out = done ? '?bench  ■ DONE — take a screenshot now\n' : `?bench  ${i + 1}/${STEPS.length}  ${left} s left — stand still\n`;
    out += 'busy ms    full   w/o   diff frame\n';
    const born = [];
    for (let k = 1; k < rows.length; k += 2) {
      const a = rows[k - 1], b = rows[k], d = b.cpu - a.cpu;
      out += `${b.name.replace(/^no /, '').padEnd(8)} ${f1(a.cpu)}${f1(b.cpu)} ${((d >= 0 ? '+' : '') + d.toFixed(1)).padStart(6)}${f1(b.ms)}\n`;
      if (b.progs !== a.progs) born.push(`${b.name.replace(/^no /, '')} ${b.progs - a.progs > 0 ? '+' : ''}${b.progs - a.progs}`);
    }
    if (rows.length % 2 === 1 && rows.length > 1) { const z = rows[rows.length - 1]; out += `${'full'.padEnd(8)} ${f1(z.cpu)}  (end)${f1(z.ms)}\n`; }
    if (rows.length) out += `scale ${rows[0].scale.toFixed(2)}  shaders ${rows[0].progs}${born.length ? ', new: ' + born.join(', ') : ', no new ones'}\n`;
    if (done && rows.length > 2) {
      const fulls = rows.filter((r) => r.name === 'full'), lo = Math.min(...fulls.map((r) => r.cpu)), slow = fulls.filter((r) => r.cpu > lo * 1.4);
      if (slow.length) out += `full view slow at ${slow.length} of ${fulls.length} checks (${slow.map((r) => r.cpu.toFixed(0)).join(', ')} ms busy): a slow spell came by itself\n`;
      else out += `the full view held at ${lo.toFixed(0)} ms busy all through\n`;
      const floor = rows.find((r) => r.name === 'all off');
      if (floor && Math.abs(floor.ms - 33.3) < 2.5 && floor.cpu < 25) out += 'all off stays at ~33 ms a frame though busy less: held at 30 fps (low power mode?)\n';
    }
    el.textContent = wrap(out);
  }
  // no line wider than a phone held upright: long ones are broken at a space (jehoon's table, 12-28: cut at the edge)
  function wrap(text, w = 40) {
    return text.split('\n').map((l) => { const o = []; while (l.length > w) { let k = l.lastIndexOf(' ', w); if (k <= 0) k = w; o.push(l.slice(0, k)); l = '  ' + l.slice(k).trimStart(); } o.push(l); return o.join('\n'); }).join('\n');
  }
  return {
    get active() { return running && i >= 0 && i < STEPS.length; },
    /** at the end of each frame of a run: wait for the graphics card to finish it (a one-pixel read from a side
     *  target), so the frame's busy time is the work itself */
    sync() {
      const gl = renderer.getContext && renderer.getContext(); if (!gl || !gl.readPixels) return;
      if (!sideFb) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); sideFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, sideFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (renderer.resetState) renderer.resetState(); }
      const was = gl.getParameter(gl.FRAMEBUFFER_BINDING);
      gl.bindFramebuffer(gl.FRAMEBUFFER, sideFb); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1); gl.bindFramebuffer(gl.FRAMEBUFFER, was);
    },
    /** start a run now (the settings' "Measure performance"), from a few seconds' wait */
    begin,
    /** each frame, once in the world: now (rAF time), cpu (ms of our own work last frame) */
    frame(now, cpu, playing) {
      if (!running) return;
      const dt = last ? now - last : 0; last = now;
      if (!playing) { el.textContent = '?bench: waiting for you to enter the world'; return; }
      if (!waitFrom) { waitFrom = now; return; }
      if (i < 0) { const left = Math.ceil((6000 - (now - waitFrom)) / 1000); el.textContent = `?bench: starts in ${left} s — stand still, let go of the stick`; if (left <= 0) start(0, now); return; }
      if (i >= STEPS.length) return;
      if (now - t0 > SETTLE && dt > 0 && dt < 500) { times.push(dt); cpus.push(cpu); }
      if (now - t0 > SETTLE + MEASURE) {
        rows.push({ name: STEPS[i][0], ms: med(times), cpu: med(cpus), progs: progs(), scale: scaleNow() });
        start(i + 1, now);
        table(i >= STEPS.length, now);
        return;
      }
      table(false, now);
    },
  };
}
