// Nothing shown before it is ready (src/wait.js), the clothes that were saved always put on, and what came with it: names on the other side's
// map, the whirls of its deep sea, the wire hook on its great mushrooms (src/other/hook.js), the animal masks there.
//   node tools/ready-first-test.mjs
import { readFileSync } from 'fs';
globalThis.addEventListener ??= () => {}; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const cls = new Set(); globalThis.document = { addEventListener() {}, hidden: false, documentElement: { classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), toggle: (c, v) => (v ? cls.add(c) : cls.delete(c)) } } };
globalThis.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 5);
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let n = 0, bad = 0; const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

/* ---------- the waiting sheet ---------- */
const { wait } = await import('../src/wait.js'), html = read('index.html'), main = read('src/main.js'), acc = read('src/account.js');
cls.add('boot'); wait.raise('page'); wait.raise('sign'); wait.drop('page'); ok('the sheet stays as long as anyone holds it', cls.has('hold') && !cls.has('boot') && wait.on); wait.drop('sign'); ok('and goes with the last of them', !cls.has('hold') && !wait.on);
{ let k = 0; const a = await wait.until(() => ++k > 3, 5000), t = performance.now(), b = await wait.until(() => { throw new Error('not yet'); }, 200); ok('it waits for what it is told to, and never for ever', a && !b && performance.now() - t < 900); }
{ wait.raise('sign', false, 60); const up = wait.on; await new Promise((r) => setTimeout(r, 120)); ok('one whose answer never comes is let go of all the same', up && !wait.on && !cls.has('hold') && /raise\('sign', false, 30000\)/.test(acc));
  wait.raise('x', false, 60); wait.drop('x'); wait.raise('x', false, 5000); await new Promise((r) => setTimeout(r, 120)); ok('and put up again it has its whole time anew', wait.on); wait.drop('x'); }
ok('one sign-in, told of twice, is gone in by once', /readyFor === user\.id \|\| going === user\.id\)\) return;/.test(acc) && /finally \{ going = null; wait\.drop\('sign'\)/.test(acc));
ok('there is not a word on it', !/<div id="boot"[^>]*>[^<]*(<[^>]*>)*[^<>\s]/.test(html.match(/<div id="boot".*/)[0].replace(/<[^>]*>/g, '')) && /html\.hold #boot\{opacity:1/.test(html));
ok('the page, the sign-in and the way into the world all wait behind it', /raise\('page'\)/.test(main) && /raise\('sign'/.test(acc) && /goIn\(\(\) => begin\(true\), true\)/.test(main) && /goIn\(beginTour\)/.test(main) && !/busyUntilSmooth/.test(main));
ok('the land, the models asked for and your body are what is waited for; a world over the way as well', /landReady = \(\) => \{ if \(world\.queue\.length \|\| farland\.state\.waiting >= 4 \|\| !hero\.ready\)/.test(main) && /models\.wanted === 0 \|\| performance\.now\(\) - landAt > MODELS_FOR/.test(main) && /lensSide\.on && !lensSide\.passage\.on/.test(main));

/* ---------- the clothes that were saved ---------- */
ok('nobody sets off before the saved clothes are on; should making them fail it is tried again', /await Promise\.race\(\[wearSaved\(\), sleep\(12000\)\]\);\s*how\(\)/.test(main) && /for \(let k = 0; k < 5; k\+\+\)/.test(main) && /await onReady\(/.test(acc));
ok('the others are told of the saved look, not of what is on the body just then', /look: loadSpec\(\) \|\| hero\.spec \}\); \/\//.test(main));
{ // workers that never answer: made on the page's own thread
  let made = 0; globalThis.Worker = class { constructor() { made++; } postMessage() {} terminate() {} }; const real = globalThis.setInterval; globalThis.setInterval = (f, ms) => real(f, ms / 100);
  const C = await import('../src/character/character.js'), src = read('src/character/character.js'); globalThis.setInterval = real;
  ok('workers that have gone quiet are given up, and what they had is made here', typeof C.loadSpec === 'function' && /quiet > QUIET\) giveUp\(\)/.test(src) && /for \(const p of l\) here\(p\.kind, p\.params, p\.quality\)\.then\(p\.resolve, p\.reject\)/.test(src) && /w\.onerror/.test(src)); }

/* ---------- names on the other side's map ---------- */
const mapSrc = read('src/map.js'), draw = mapSrc.slice(mapSrc.indexOf('  function draw() {'));
ok('each drawing of the map, of whichever land, starts with room for its names', draw.indexOf('labelBoxes.length = 0') > 0 && draw.indexOf('labelBoxes.length = 0') < draw.indexOf('if (over) over.marks('));

/* ---------- the whirls of the deep sea ---------- */
const { whirlsNear, land } = await import('../src/other/land.js'), { createStand } = await import('../src/other/stand.js'), { SEG, SMALL } = await import('../src/other/ground.js'), stand = createStand(SMALL / SEG), side = read('src/other/side.js');
{ const deep = whirlsNear(0, 0, 15000, []).filter((w) => w.sea && land(w.x, w.z, {}).h < -28).slice(0, 60), rule = side.match(/const aloft = (.*?);/)[1], f = new Function('P', 'w', 'wing', 'return ' + rule), w = { world: stand }, wing = { active: false };
  ok('one swimming over a deep sea is no longer taken for one up in the sky: its whirls take hold', deep.length > 20 && deep.every((q) => !f({ x: q.x, z: q.z, y: -1, grounded: true }, w, wing)), `${deep.length} looked at`);
  ok('up on an isle over the sea they still let you be', deep.every((q) => f({ x: q.x, z: q.z, y: 60, grounded: true }, w, wing))); }

/* ---------- the hook and the great mushrooms ---------- */
const { growthSheets } = await import('../src/other/growthView.js'), { GROVES, giantsOf, growingIn, capOver } = await import('../src/other/growth.js'), H = await import('../src/other/hook.js'), { createGrapple, HIP, grappleReach } = await import('../src/grapple.js'), THREE = await import('three');
growthSheets();
{ const all = GROVES.flatMap((g) => growingIn(g)).filter((q) => q.kind === 'shroom' && q.h >= H.LEAST); let rims = 0, level = 0, on = 0;
  for (const q of all) for (let a = 0; a < 8; a++) { const e = H.rimOf(q, Math.cos(a * 0.785), Math.sin(a * 0.785)); if (!e) continue; rims++; const m = capOver(q); if (Math.hypot(e.x - m.x, e.z - m.z) > Math.hypot(e.on.x - m.x, e.on.z - m.z)) level++; if (Math.abs(stand.groundAt(e.on.x, e.on.z, e.on.y + 0.3) - e.on.y) < 0.4) on++; }
  ok('every cap has an edge to hook all round, and a place in from it to stand', rims > all.length * 7.5 && level === rims && on > rims * 0.93, `${all.length} mushrooms, ${rims} edges, ${on} stood on`); }
{ // thrown and hauled, frame by frame, from many a place about the groves, at Lv.20
  let shots = 0, up = 0, most = 0; const fails = [];
  for (const g of GROVES) for (let a = 0; a < 26; a++) {
    const r = g.r * (0.25 + 0.05 * (a % 13)), x = g.x + Math.cos(a * 1.7) * r, z = g.z + Math.sin(a * 1.7) * r, P = { x, z, y: 0, vx: 0, vy: 0, vz: 0, face: 0, grounded: true, light: 0.66 }; P.y = Math.max(stand.drawn(x, z), 0); if (stand.groundAt(x, z, P.y) > P.y + 0.3) continue;
    const { createPhysics } = await import('../src/physics.js'), ph = createPhysics(stand, { colliders: () => [] }, { plain: true }); ph.setCeilings((x, z, y) => stand.ceilingAt(x, z, y));
    const hook = createGrapple({ scene: new THREE.Scene(), P, world: null, fx: null, sfx: null, level: () => 20, choose: (me, ux, uz, reach, keep) => H.chooseCap(stand, me, ux, uz, reach * H.FAR, keep), floorAt: (x, z) => stand.groundAt(x, z, P.y) });
    const ax = g.x - x, az = g.z - z; if (!hook.fire(ax, az)) continue; shots++; const to = hook.debug.anchor; most = Math.max(most, Math.hypot(to.x - x, to.y - P.y, to.z - z)); let t = 0;
    for (; t < 14 && (hook.busy || t < 0.1); t += 1 / 60) { hook.pre(1 / 60, ax, az, 0, 0, true); if (!hook.over) ph.step(P, 1 / 60, 0, 0, false); hook.post(); hook.render(); }
    if (P.grounded && P.y > to.y - 6 && Math.abs(stand.groundAt(P.x, P.z, P.y + 0.3) - P.y) < 0.5) up++; else fails.push([a, +(P.y - to.y).toFixed(1), +t.toFixed(1)].join('/'));
  }
  ok('the hook takes a cap from most places in a grove, and one ends up standing on it', shots >= 20 && up >= shots * 0.85, `${up} of ${shots}, the longest ${most.toFixed(0)} m ${fails.slice(0, 6).join(' ')}`);
  ok('it reaches twice as far as at home', H.FAR === 2 && most <= grappleReach(20) * 2 + 3 && most > 30); }
ok('its button is there and the wire is drawn in that world', !/body\.other :is\([^)]*#hookBtn/.test(read('src/style.css')) && /createGrapple\(\{ scene: w\.scene/.test(side) && /if \(lensSide\.on\) \{ if \(!lensSide\.fireHook\(\)\)/.test(main));

/* ---------- the animal masks there ---------- */
{ const { createBeast } = await import('../src/folk/beasts.js'), A = new THREE.Scene(), B = new THREE.Scene(); let at = A; const b = { kind: 'wolf', holder: new THREE.Group(), mesh: { geometry: {}, userData: {} }, rig: { reset() {}, update() {} } }, beast = createBeast(() => at, { ready: true, lend: () => b, giveBack() {} }, () => 5);
  beast.be('wolf'); const home = b.holder.parent === A; at = B; const strayed = beast.strayed; beast.off(); beast.be('wolf'); ok('a mask turns one into its animal in whichever world one is', home && strayed && b.holder.parent === B);
  ok('and does over there what it does at home: pace, jump, the lower eye, and the others see it', /lensSide\.on \? mask\.power\.pace/.test(main) && /lensSide\.on \? mask\.power\.jump/.test(main) && /- d\.mask\.eye/.test(side) && /bt: d\.mask\.id/.test(side) && /lensSide\.on && lensSide\.free/.test(main)); }
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
