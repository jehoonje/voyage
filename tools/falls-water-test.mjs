// Headless checks for what the great falls do to whoever is there (all six of them, the same code for each):
//   · their cliffs are walls: nobody walks, runs, jumps, flash-jumps, swims, falls, rides or flies into the rock, nor is
//     set up on it from below; one stands on, and stops at, the face that is drawn (fallsCliff.js);
//   · no slot behind the fallen rock at the foot of the dry cliffs (one walked up the scree and in);
//   · the water carries you: hard by the falling water, easing off down the pool, swimmers and boats alike; up top a
//     wader standing still stays put, until the last few metres before the lip (wonders.js fallsCurrent);
//   · what is drawn moves the way and at the pace that carries you (wondersView.js reads the same field), in the same
//     five draw calls as before;
//   · the riverside trees are lit like the land's own (wonderFlora.js).
//
//   node tools/falls-water-test.mjs
import { readFileSync } from 'fs';
import * as THREE from 'three';
const els = new Map();
globalThis.addEventListener ??= () => {};
globalThis.document = { visibilityState: 'visible', addEventListener() {}, getElementById(id) { if (!els.has(id)) els.set(id, { id, hidden: true, innerHTML: '', textContent: '', addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, closest() { return null; } }); return els.get(id); } };
const { createPhysics } = await import('../src/physics.js');
const { sample } = await import('../src/world.js');
const W = await import('../src/wonders.js');
const { FALLSES, fallsWorld, fallsFrame, rimS, rimEdge, cliffW, lipS, fallsCurrent, fallsSpeed, fallsFlow, LIP_V, BRINK, FALLS } = W;
const { skinGround, offCliff, rockBetween, SKIN, SKIN_HALF } = await import('../src/fallsCliff.js');
const { createRafts, BOATS } = await import('../src/raft.js');
const { createGlider } = await import('../src/glider.js');
const { surroundings } = await import('../src/soundscape.js');
const { FLORA_KINDS, TREE_KINDS } = await import('../src/wonderFloraPlan.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const world = { solidsNear: (x, z, out) => { out.length = 0; return out; } };
const phys = createPhysics(world, { colliders: () => [] });
const body = (x, z, o = {}) => { const h = sample(x, z).h, wet = h < -1.15; return { x, z, y: wet ? -1.1 : h, vx: 0, vy: 0, vz: 0, face: 0, grounded: true, swim: wet, jumping: false, pace: 1, jumpH: 2, ...o }; };

/* ---------------- the cliffs are walls ---------------- */
{
  const ways = { walking: {}, running: { run: true }, 'at full speed': { run: true, pace: 2.5 }, jumping: { run: true, pace: 2.5, jump: true },
    'flash-jumping': { run: true, pace: 2.5, jump: true, flash: true }, 'on a slow phone (20 fps)': { run: true, pace: 2.5, jump: true, dt: 0.05 }, 'off the top': { run: true, top: true } };
  for (const [name, K] of Object.entries(ways)) {
    let inside = 0, leap = 0, over = 0, n = 0;
    for (const G of FALLSES) for (let t = -200; t <= 160; t += 13) {
      const e = rimEdge(t), [x, z] = fallsWorld(K.top ? e - 14 : e + 9, t, G), dir = K.top ? 1 : -1, dt = K.dt || 1 / 60;
      const P = body(x, z, { pace: K.pace || 1, face: Math.atan2(G.dx * dir, G.dz * dir) }), rim = sample(...fallsWorld(e - cliffW(t) - 2, t, G)).h;
      n++;
      for (let i = 0; i < 3.5 / dt; i++) {
        if (K.jump && i % 40 === 20) phys.jump(P);
        if (K.flash && i % 40 === 34) phys.flash(P);
        const was = P.y;
        phys.step(P, dt, G.dx * dir, G.dz * dir, !!K.run);
        inside = Math.max(inside, skinGround(P.x, P.z) - P.y);
        if (!K.top) { leap = Math.max(leap, P.y - was - (K.jump ? 1.2 : 0.6)); if (P.y > rim - 1) over++; }
      }
    }
    ok(`${name}: never into the rock`, inside < 0.1 && leap <= 0 && over === 0, `${n} places, ${inside.toFixed(2)} m of rock over the feet at worst`);
  }
  // going in under the falling water, one is stopped by the rock behind it, and can get out again
  const G = FALLSES[0], [x, z] = fallsWorld(rimS(0) + 5, 0, G), P = body(x, z);
  P.pace = 3; for (let i = 0; i < 300; i++) phys.step(P, 1 / 60, -G.dx, -G.dz, true);
  const [s] = fallsFrame(P.x, P.z);
  ok('behind the falling water there is room to swim, and then rock', P.swim && s - rimS(0) > 0.2 && s - rimS(0) < 2.4, `${(s - rimS(0)).toFixed(2)} m from the rim's foot`);
}
{ // the slot that lay behind the scree
  let worst = 0, over = 0, m = 0;
  for (const G of FALLSES) for (let t = -190; t <= 160; t += 2) {
    if (Math.abs(t) < G.hw + 16) continue;
    const e = rimEdge(t), foot = sample(...fallsWorld(e + 0.2, t, G)).h;
    let dip = 0; for (let u = 0; u > -cliffW(t); u -= 0.15) dip = Math.max(dip, foot - sample(...fallsWorld(e + u, t, G)).h);
    m++; if (dip > 1.2) over++; worst = Math.max(worst, dip);
  }
  ok('no slot between the fallen rock and the cliff (it was up to 10 m deep)', over === 0, `${m} places, ${worst.toFixed(2)} m at worst`);
}
{ // one face for the eye and the body
  const view = src('wondersView.js');
  ok('the face is drawn by the same shape that stops you', /const ROWS = SKIN, half = SKIN_HALF/.test(view) && /const \[ns, nt\] = rimOut\(t\)/.test(view));
  let off = 0, n = 0;
  for (const G of FALLSES) for (let t = -150; t <= 150; t += 7) for (const [f, out] of SKIN.slice(1, -1)) {
    const e = rimEdge(t), cw = cliffW(t), k = (rimS(t + 2) - rimS(t - 2)) / 4, l = Math.hypot(1, k), at = fallsWorld(e + f * cw + out / l, t - (out * k) / l, G);
    const h = sample(...fallsWorld(e + f * cw, t, G)).h; // (what the drawn point's height is)
    n++; if (Math.abs(skinGround(...at) - h) > 2.5) off++;
  }
  ok('...at its own height', off < n * 0.02, `${off} of ${n} points off by over 2.5 m (on a face that falls 10 m to the metre)`);
  ok('no cliff, no wall: nothing of it away from the rims', skinGround(0, 0) === -Infinity && skinGround(FALLS.x + 200, FALLS.z) === -Infinity && !offCliff({ x: 300, y: 0, z: 200, vx: 1, vz: 0 }, (x, z) => sample(x, z).h));
}
{ // the grapple's wire, the wing, rides and boats
  let through = 0, clear = 0, n = 0;
  const seen = (x, z) => Math.max(sample(x, z).h, skinGround(x, z));
  for (const G of FALLSES) for (const t of [-110, -85, 85, 110]) {
    const e = rimEdge(t), [ax, az] = fallsWorld(e + 12, t, G), top = sample(...fallsWorld(e - 14, t, G)).h, [bx, bz] = fallsWorld(e - 14, t, G), [cx, cz] = fallsWorld(e - 40, t, G);
    n++;
    if (phys.lineBlocked(ax, seen(ax, az) + 1.35, az, bx, top + 2.5, bz)) through++; // from the foot, at a low branch back from the rim: through the rock
    if (!phys.lineBlocked(bx, top + 1.35, bz, cx, sample(cx, cz).h + 7, cz)) clear++; // both up on the tableland
  }
  ok('no tree up on the tableland hooked through the rock', through === n, `${through} of ${n}`);
  ok('...and nothing in the way of one up there with you', clear === n, `${clear} of ${n}`);
  ok('the wire gives way only to a metre of rock (one brushing the rim holds)', !rockBetween(0, 50, 0, 10, 50, 0, seen));
  const scene = new THREE.Scene(), G = FALLSES[4];
  let bad = 0, flown = 0;
  for (const t of [-120, -90, 90, 120]) {
    const e = rimEdge(t), [x, z] = fallsWorld(e + 60, t, G), P = { x, z, y: 18, vx: -G.dx * 8, vz: -G.dz * 8, vy: 0, face: Math.atan2(-G.dx, -G.dz), grounded: false, swim: false, riding: false };
    const wing = createGlider({ scene, P, progress: { state: { lvl: 30 }, toast() {} }, fx: { smoke() {}, splash() {} }, models: { make: () => new THREE.Group() } });
    if (!wing.deploy()) continue;
    flown++;
    for (let i = 0; i < 60 * 12 && wing.active; i++) { wing.update(1 / 60, i * 16.7, { x: -G.dx, z: -G.dz, mag: 1 }, false); if (sample(P.x, P.z).h - P.y > 1.5) bad++; }
  }
  ok('the wing is turned along the cliff, not into it', flown > 0 && bad === 0, `${flown} flights, ${bad} frames in the rock`);
  ok('boats and rides are stopped by the same rock', /-Math\.max\(sample\(x, z\)\.h, skinGround\(x, z\)\)/.test(src('raft.js')) && /skinGround\(hx, hz\)/.test(src('vehicles.js')));
}

/* ---------------- the water carries you ---------------- */
{
  const o = [0, 0];
  for (const [k, G] of FALLSES.entries()) {
    const tag = `#${k}`, D = [G.dx, G.dz];
    const at = (out, t = 0) => { const [x, z] = fallsWorld(rimS(t) + out, t, G); const w = fallsCurrent(x, z, o); return { w, v: Math.hypot(...o), down: (o[0] * D[0] + o[1] * D[1]) / (Math.hypot(...o) || 1) }; };
    const v = [3, 8, 16, 30, 60].map((u) => at(u));
    ok(`${tag}: the pool carries you off downstream, hardest by the falling water`, v.every((q, i) => q.w === 2 && q.down > 0.95 && (!i || q.v < v[i - 1].v)) && v[0].v > 4 && v[4].v > 0.6 && v[4].v < 1.6, v.map((q) => q.v.toFixed(1)).join(' '));
    let still = 0; for (const t of [-45, -20, 0, 20, 45]) { const [x, z] = fallsWorld(rimS(t) + 6, t, G), P = body(x, z); for (let i = 0; i < 900; i++) phys.step(P, 1 / 60, 0, 0, false); const [s, tt] = fallsFrame(P.x, P.z); if (s - rimS(Math.max(-G.hw, Math.min(G.hw, tt))) < 25) still++; }
    ok(`${tag}: a swimmer who does nothing is out from under it in 15 s`, still === 0);
    // up top: gentle; faster toward the lip; always toward it
    let slack = true, uphill = 0, prev = 0;
    for (const b of [60, 40, 24, 14, 8, 3]) { const [x, z] = fallsWorld(lipS(0) - b, 0, G), w = fallsCurrent(x, z, o), q = Math.hypot(...o); if (!w || q < prev - 1e-6) slack = false; prev = q; if (o[0] * D[0] + o[1] * D[1] < 0) uphill++; }
    ok(`${tag}: the river gathers pace to the lip`, slack && uphill === 0 && Math.abs(prev - LIP_V) < 0.5, `${prev.toFixed(1)} m/s at the lip`);
  }
  ok('nothing carries you anywhere else', fallsCurrent(0, 0, o) === 0 && fallsCurrent(-4000, 3000, o) === 0 && o[0] === 0);
  // the wader
  const G = FALLSES[4], stand = (b, secs) => { const [x, z] = fallsWorld(lipS(0) - b, 0, G), P = body(x, z); for (let i = 0; i < secs * 60; i++) phys.step(P, 1 / 60, 0, 0, false); return { P, moved: Math.hypot(P.x - x, P.z - z) }; };
  ok('standing still in the wide pool you stay where you are', stand(40, 20).moved < 0.05);
  ok(`...in the last ${BRINK} m the water has you: over the lip, down into the pool, and off with it`, (() => { const q = stand(4, 14); const [s] = fallsFrame(q.P.x, q.P.z); return q.P.swim && s > rimS(0) + 6; })());
  const up = body(...fallsWorld(lipS(0) - 4, 0, G)); for (let i = 0; i < 240; i++) phys.step(up, 1 / 60, -G.dx, -G.dz, false);
  ok('...and one can still walk back out of it', fallsFrame(up.x, up.z)[0] < lipS(0) - 6, `${(lipS(0) - fallsFrame(up.x, up.z)[0]).toFixed(1)} m back after 4 s`);
}
{ // boats: a raft and a rowboat let go near the falling water, and one rowed at it
  const G = FALLSES[1], [x, z] = fallsWorld(rimS(0) + 14, 0, G);
  const P = body(x, z, { swim: false, y: 0.2, face: Math.atan2(-G.dx, -G.dz) }), progress = { state: { lvl: 1, items: {} }, count: () => 99, takeItem: () => true, toast() {}, gain() {}, addItem() {} };
  const hero = { hand(side, out = new THREE.Vector3()) { return out.set(P.x, P.y + 1, P.z); } }, scene = new THREE.Scene();
  const raft = createRafts({ scene, P, hero, progress, fx: { splash() {}, chips() {}, smoke() {} }, onPickup() {} });
  P.swim = true; P.y = -1.1;
  raft.build(); let now = 0;
  const run = (secs, wish) => { for (let i = 0; i < secs * 60; i++) { now += 16.7; raft.update(1 / 60, now, wish); raft.postUpdate(now, 1 / 60); } };
  run(5, null);
  const r = raft.all[0];
  ok('a raft is launched in the pool', !!r);
  if (r) {
    const back = () => fallsFrame(r.x, r.z)[0] - rimS(0);
    P.x = r.x + 1.5; P.z = r.z; P.swim = true; P.y = -1.1; // (swum over to it)
    const a = back(); raft.board(); run(6, null);
    ok('a raft nobody rows is carried off down the pool', raft.aboard && back() > a + 5, `${a.toFixed(0)} → ${back().toFixed(0)} m out`);
    ok('...its rider with it', Math.hypot(P.x - r.x, P.z - r.z) < 1.5);
    let near = 99; for (let i = 0; i < 40; i++) { run(0.5, { x: -G.dx, z: -G.dz, mag: 1 }); near = Math.min(near, back()); }
    const nose = near - BOATS.raft.halfL * 0.85;
    ok('rowed hard at the falls it goes in under them, and stops at the rock', near < 9 && nose > -0.1, `its bow ${nose.toFixed(1)} m from the rim's foot`);
  }
}

/* ---------------- what is seen, and heard ---------------- */
{
  const view = src('wondersView.js');
  ok('the drawn water runs by the same field: the flow map, the lip, the pool', /fallsFlow\(x, z\), v = fallsSpeed\(x, z\)/.test(view) && /poolSpeed\(mid \+ 3\)/.test(view) && /LIP_V \*/.test(view));
  const mk = view.slice(view.indexOf('function makeFalls('), view.indexOf('/* The salt flat\'s mirror'));
  ok('five draw calls for the whole of it, as before', (mk.match(/\bsheet\('/g) || []).length === 3 && (mk.match(/group\.add\(/g) || []).length === 3, `${(mk.match(/\bsheet\('/g) || []).length} sheets, the cliff, the spray`);
  const frag = (n) => { const a = view.indexOf(`const ${n} = /* glsl */`); return view.slice(a, view.indexOf('}`;', a)); };
  const looks = (n) => (frag(n).match(/texture2D\(/g) || []).length;
  // (the river: along() holds one look and is asked four times over)
  const river = looks('RIVER_FRAG') - 1 + (frag('RIVER_FRAG').match(/along\(d[01]/g) || []).length;
  ok('few looks at a texture a pixel, and no noise worked out in the shaders', river <= 6 && looks('CURTAIN_FRAG') <= 4 && looks('FOAM_FRAG') <= 6 && !/float n1\(/.test(frag('RIVER_FRAG') + frag('CURTAIN_FRAG') + frag('FOAM_FRAG')), `river ${river}, falls ${looks('CURTAIN_FRAG')}, pool ${looks('FOAM_FRAG')} (two of them the spray bank's own)`);
  // the flow map never points back up the river, and turns with it
  let bad = 0, n = 0;
  for (const G of FALLSES) for (let i = 1; i < 15; i++) { const [x, z] = G.river[i], f = fallsFlow(x, z), p = G.river[i - 1], l = Math.hypot(p[0] - x, p[1] - z); n++; if ((f[0] * (p[0] - x) + f[1] * (p[1] - z)) / l < 0.2 || fallsSpeed(x, z) < 0.4) bad++; }
  ok('the river is drawn running down to the falls all the way', bad === 0, `${n} places`);
  const g = (s, t, G = FALLSES[4]) => surroundings(...fallsWorld(s, t, G)).great;
  const foot = g(rimS(0) + 10, 0), pool = g(-65, 0), lip = g(lipS(0) - 3, 0), rapids = (() => { const G = FALLSES[4], [x, z] = G.river[10]; return surroundings(x, z).great; })();
  ok('heard as it is seen: the roar at the foot, muffled back from the lip', foot.near > 0.85 && lip.near > 0.8 && pool.near < foot.near * 0.6, `${foot.near.toFixed(2)} ${lip.near.toFixed(2)} ${pool.near.toFixed(2)}`);
  ok('...the river\'s rush: loud at the lip and down the rapids, low on the wide pool', lip.rapids > 0.7 && rapids.rapids > 0.4 && pool.rapids < 0.3 && foot.rapids === 0, `${lip.rapids.toFixed(2)} ${rapids.rapids.toFixed(2)} ${pool.rapids.toFixed(2)}`);
}

/* ---------------- the riverside trees ---------------- */
{
  const fl = src('wonderFlora.js');
  const riverside = ['alderA', 'alderB', 'birch'];
  ok('the riverside trees\' textures are read as they are painted (no black trees)', riverside.every((k) => FLORA_KINDS[k].asPainted && TREE_KINDS.has(k)) && /src\.map\.colorSpace = THREE\.NoColorSpace/.test(fl));
  ok('...the swamps\' and the salt flats\' plants left as they were', Object.keys(FLORA_KINDS).every((k) => riverside.includes(k) || /^wild[A-Z]/.test(k) || !FLORA_KINDS[k].asPainted));
}
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
