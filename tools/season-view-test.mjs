// The season trees (autumn walks, maple woods: seasons.js) drawn only round you and toward where you look: they were
// all drawn, whole, out to 170 m on every side (jehoon's phone, Dec 28: over a maple wood "seasons 47d 1055k", with
// their shadows up to 1.2M more). Every tree that can be in the picture is still there: all within 70 m (their shadows,
// a quick turn), and the rest in a cone 40° wider than the view each side, chosen again after a turn of 17°.
//   node tools/season-view-test.mjs
const noop = () => {};
const ctx = new Proxy({}, { get: (t, k) => (k === 'getImageData' || k === 'createImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4), width: w, height: h }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop: noop }) : k === 'measureText' ? () => ({ width: 10 }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
const el = () => ({ getContext: () => ctx, width: 0, height: 0, style: {}, addEventListener: noop, appendChild: noop, setAttribute: noop, classList: { add: noop, remove: noop, toggle: noop } });
globalThis.document = { createElement: el, getElementById: el, body: el(), documentElement: el(), addEventListener: noop, querySelector: () => null };
globalThis.Request = class { constructor(u) { this.url = u; } }; globalThis.fetch = () => new Promise(() => {});
globalThis.matchMedia = () => ({ matches: true, addEventListener: noop });
const { featuredWalks } = await import('../src/walks.js');
const { treeInView, KEEP_ROUND, VIEW_SPARE, VIEW_TURN } = await import('../src/seasons.js');
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const walks = featuredWalks().filter((w) => w.trees && w.trees.length > 50);
ok('a maple wood to stand in', walks.length > 0, walks.length ? `${walks[0].trees.length} trees` : '');
let all = 0, shown = 0, missed = 0, looks = 0;
const FOV = 60, half = Math.atan(Math.tan((FOV * Math.PI) / 360) * 1); // (a phone held upright: the wider half-angle is the vertical one)
for (const w of walks.slice(0, 3)) {
  const ts = w.trees, cx = ts.reduce((a, t) => a + t.x, 0) / ts.length, cz = ts.reduce((a, t) => a + t.z, 0) / ts.length;
  for (let k = 0; k < 12; k++) {
    const yaw = (k / 12) * 6.2832, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const view = { on: true, x: cx - fx * 9, z: cz - fz * 9, fx, fz, cos: Math.cos(half + VIEW_SPARE) }; // (the camera 9 m behind you)
    for (const t of ts) {
      const d2 = (t.x - cx) ** 2 + (t.z - cz) ** 2; if (d2 > 170 * 170) continue;
      all++; const on = treeInView(view, t, d2); if (on) shown++;
      // the view as it may be just before the trees are chosen again: turned up to VIEW_TURN either way
      for (const turn of [-VIEW_TURN, VIEW_TURN]) {
        const vx = Math.sin(yaw + turn), vz = Math.cos(yaw + turn), dx = t.x - view.x, dz = t.z - view.z, l = Math.hypot(dx, dz);
        looks++; if ((dx * vx + dz * vz) / l > Math.cos(half) && !on) missed++;
      }
    }
  }
}
ok('no tree that can be in the picture is left out, even just before a turn is caught', missed === 0, `${missed} of ${looks} looks`);
ok('...and far fewer are drawn', shown < all * 0.75, `${shown} of ${all} (${Math.round(100 * shown / all)}%)`);
ok('everything within 70 m stays, whichever way you look (shadows: the sun\'s box is 40 to 55 m)', KEEP_ROUND >= 70 && treeInView({ on: true, x: 0, z: 0, fx: 0, fz: 1, cos: 0.99 }, { x: 0, z: -60 }, 60 * 60));
ok('looking steeply down, all of them', treeInView({ on: false }, { x: 0, z: -160 }, 160 * 160));
if (failed) { console.log(`\n${failed} failed`); process.exitCode = 1; } else console.log('\nall passed');
process.exit(failed ? 1 : 0);
