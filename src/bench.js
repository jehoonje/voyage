// ?bench: a measurement run on the device itself. Standing still, it draws the same view a few seconds at a time
// with one layer taken away each time (the shadows, the grass, the trees, the ground cover, the waterfall plants,
// the people, the water's surface, the last picture passes, half the resolution, then all of them at once), and
// shows what each one costs as a table — with the full view measured again at the end, so a phone that slowed down
// (warm) or a frame rate held at 30 (low power) shows in the numbers too. Nothing is changed for good: every layer
// comes back after its turn.
// the tall wood's kinds (vegetation.js TALL; kept apart here so this file loads nothing heavy)
const TALL = new Set(['pine', 'snowpine', 'broad', 'jungle', 'palm', 'cabbage', 'datepalm', 'pohutukawa', 'birch', 'willow', 'charred', 'charred2', 'charred3']);

const SETTLE = 1000, MEASURE = 2600; // ms per step: let it settle, then measure
const OFF = 1 << 30; // a layer no camera sees (objects moved here are left out of the view and the shadow maps)

/** a preview build (Vercel's per-branch addresses, or this computer), where the settings offer "Measure performance" */
export const isPreview = (host = typeof location !== 'undefined' ? location.hostname : '') => /-jehoonjes-projects\.vercel\.app$/.test(host) || host === 'localhost' || host === '127.0.0.1';
const KEY = 'echo-bench';

/** ctl: { renderer, scene, post, setPlain(on), setHalf(on) }. Returns null where there is no page. It runs at once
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
  const LAYERS = {
    shadows: { on() { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; }, off() { renderer.shadowMap.autoUpdate = true; } },
    grass: { on() { hide((o) => o.name === 'grass'); }, off: showAll },
    trees: { on() { hide((o) => isVeg(o, true)); }, off: showAll },
    cover: { on() { hide((o) => isVeg(o, false)); }, off: showAll },
    flora: { on() { hide((o) => o.name === 'wonderFlora' || o.name === 'swamp' || o.name === 'blossom'); }, off: showAll },
    people: { on() { hide((o) => o.name === 'character' || o.name === 'others'); }, off: showAll },
    water: { on() { hide((o) => o.name === 'ocean' || o.name === 'water'); }, off: showAll },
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
  el.style.cssText = 'position:fixed;left:6px;right:6px;top:calc(env(safe-area-inset-top) + 40px);z-index:99999;margin:0;padding:8px 10px;background:rgba(0,0,0,.78);color:#cfe;font:11px/1.4 ui-monospace,Menlo,monospace;pointer-events:none;white-space:pre;border-radius:6px';
  el.textContent = '?bench: on — it starts once you are in the world'; // (shown at once, so it is plain whether it is on)
  let i = -1, t0 = 0, last = 0, on = [], times = [], cpus = [], running = false;
  const begin = () => { if (running && i >= 0 && i < STEPS.length) return; running = true; i = -1; waitFrom = 0; last = 0; rows.length = 0; el.textContent = '?bench: on — it starts once you are in the world'; if (!el.parentNode) document.body.appendChild(el); };
  const rows = [];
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
  function table(done) {
    // one line a layer: the full view just before, then without it (ms a frame), the difference, our own cpu ms,
    // and how many shaders exist after it (a jump: taking it away made new ones), and the drawing scale
    let out = `?bench  ${done ? 'done' : `measuring ${i + 1}/${STEPS.length} — stand still`}\n` + 'step          full  without   diff   cpu  shaders scale\n';
    for (let k = 1; k < rows.length; k += 2) {
      const a = rows[k - 1], b = rows[k];
      out += `${b.name.padEnd(11)} ${f1(a.ms)}  ${f1(b.ms)} ${((b.ms - a.ms >= 0 ? '+' : '') + (b.ms - a.ms).toFixed(1)).padStart(6)} ${f1(b.cpu)}  ${String(a.progs).padStart(3)}>${String(b.progs).padEnd(3)} ${b.scale.toFixed(2)}\n`;
    }
    if (rows.length % 2 === 1 && rows.length > 1) { const z = rows[rows.length - 1]; out += `${'full'.padEnd(11)} ${f1(z.ms)}  (the end)  cpu ${z.cpu.toFixed(1)}  shaders ${z.progs}\n`; }
    if (done && rows.length > 2) {
      const fulls = rows.filter((r) => r.name === 'full'), lo = Math.min(...fulls.map((r) => r.ms)), slow = fulls.filter((r) => r.ms > lo * 1.4);
      if (slow.length) out += `the full view itself was slow at ${slow.length} of ${fulls.length} checks (${slow.map((r) => r.ms.toFixed(0)).join(', ')} ms): a slow spell came by itself, not from a layer\n`;
      else out += `the full view held at ${lo.toFixed(0)} ms all through: the differences are the layers'\n`;
      const floor = rows.find((r) => r.name === 'all off');
      if (floor && Math.abs(floor.ms - 33.3) < 2.5 && floor.cpu < 25) out += 'all off stays at ~33 ms: the frame rate is held at 30 (low power mode?)\n';
    }
    el.textContent = out;
  }
  return {
    get active() { return running && i >= 0 && i < STEPS.length; },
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
        table(i >= STEPS.length);
        return;
      }
      table(false);
    },
  };
}
