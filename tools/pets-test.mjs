// The little ones taken along (src/pets/): where they go, on land and in the water, and what a save may say of them. node tools/pets-test.mjs
import { readFileSync, existsSync, statSync } from 'fs';
import { createFollow, FAR as LOST } from '../src/pets/follow.js';
import { createShore, EDGE } from '../src/pets/shore.js';
import { PETS, PET_IDS, chosenPet } from '../src/pets/list.js';
import { TREASURES } from '../src/treasureList.js';
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + n + (x === '' ? '' : '  (' + x + ')')); };
const DT = 1 / 60; let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);

/** you, going round a land: a list of [seconds, speed, turn (rad/s)]. on(P, a, t) looks at every frame */
function walk({ floor, nudge, dry, legs, nap = 4.5, wonder, can = () => true, dt = DT, jump, x = 0, z = 0, face = 0, on = () => {} }) {
  const f = createFollow({ floor, nudge, dry, nap, wonder, rnd }), P = { x, z, y: floor(x, z, 99), face, vy: 0, grounded: true }; let t = 0, went = 0, most = 0, fast = 0, prev = null;
  for (const [s, v, w = 0] of legs) for (let k = 0; k < Math.round(s / dt); k++) {
    t += dt; P.face += w * dt; P.x += Math.sin(P.face) * v * dt; P.z += Math.cos(P.face) * v * dt; const g = floor(P.x, P.z, P.y + 0.3);
    if (jump && jump(t) && P.grounded) { P.vy = 9.5; P.grounded = false; } if (!P.grounded || P.y - g > 0.6) { P.grounded = false; P.vy -= 26 * dt; P.y += P.vy * dt; if (P.y <= g) { P.y = g; P.grounded = true; P.vy = 0; } } else P.y = g;
    const a = f.step(dt, P, can(t, P)); if (f.went) went++; if (a.shown) { most = Math.max(most, Math.hypot(a.x - P.x, a.z - P.z)); if (prev) fast = Math.max(fast, Math.hypot(a.x - prev[0], a.z - prev[2]) / dt); prev = [a.x, a.y, a.z]; } else prev = null; on(P, a, t, f);
  }
  return { f, P, went, most, fast };
}
const flat = () => 0;
{ // out of the bag, along, and round to where one sees it
  let first = 0, still = null; const r = walk({ floor: flat, legs: [[2, 0], [10, 2.3], [6, 4.8], [9, 0]], on: (P, a, t, f) => { if (a.shown && !first) first = t; still = a; } });
  ok('it comes out of the bag once you stand on the ground', first > 0.3 && first < 1.2, first.toFixed(2) + ' s'); ok('never left behind, walking or running', r.went === 0 && r.most < 3.5, r.most.toFixed(2) + ' m');
  const q = Math.atan2(r.f.a.x - r.P.x, r.f.a.z - r.P.z) - r.P.face, d = Math.hypot(r.f.a.x - r.P.x, r.f.a.z - r.P.z); ok('you stop: it stands beside or before you, not under your feet', d > 1 && d < 2 && Math.cos(q) > -0.4, d.toFixed(2) + ' m'); ok('and lies down after a while', r.f.a.lie > 0.95);
}
for (const v of [8, 14, 24, 40]) { const r = walk({ floor: flat, legs: [[2, 0], [3, v * 0.5], [12, v, 0.25], [4, 0]] }); ok(`at ${v} m/s it is still with you`, r.went === 0 && r.most < 3 + v * 0.45, r.most.toFixed(1) + ' m, itself up to ' + r.fast.toFixed(0) + ' m/s'); }
{ const hills = (x, z) => 2.2 * Math.sin(x * 0.13) + 1.7 * Math.cos(z * 0.17); let off = 0; const r = walk({ floor: hills, legs: [[1, 0], [30, 4.8, 0.3], [20, 4.8, -0.7], [4, 0]], on: (P, a) => { if (a.shown && !a.flying) off = Math.max(off, Math.abs(a.y - hills(a.x, a.z))); } }); ok('over hills: its feet on the ground', off < 0.02 && r.went === 0, off.toFixed(3) + ' m'); }
{ // a cliff climbed down in one jump, a wall jumped up on, a narrow bridge over a gap
  const step = (x, z) => (z > 12 ? -3 : 0); let low = 0; const r = walk({ floor: step, legs: [[1.2, 0], [6, 4], [5, 0]], on: (P, a) => { low = a.y; } }); ok('down off a ledge three metres high: after you', r.went === 0 && low === -3);
  const up = (x, z) => (z > 12 ? 1.2 : 0); const s = walk({ floor: (x, z, y) => (z > 12 ? (y > 0.8 ? 1.2 : 0) : 0) || up(x, z) * 0, legs: [[1.2, 0]] }); void s;
  const box = (x, z, y) => (z > 12 && z < 16 && y >= 0.9 ? 1.2 : 0); let top = 0; const b = walk({ floor: box, legs: [[1.2, 0], [2.6, 4], [0.5, 4], [4, 0]], jump: (t) => t > 3.7 && t < 3.8, on: (P, a) => { top = Math.max(top, a.y); } }); ok('up on a rock after a jump: after you', b.P.y !== 1.2 || (b.f.a.y === 1.2 && b.went === 0), 'you ' + b.P.y + ', it ' + b.f.a.y.toFixed(2));
  const deck = (x, z, y) => (z > 6 && z < 40 ? (Math.abs(x) < 0.8 && y > -1 ? 0 : -20) : 0); let least = 0; const c = walk({ floor: deck, legs: [[1.2, 0], [12, 4.8], [3, 0]], on: (P, a) => { if (a.shown) least = Math.min(least, a.y); } }); ok('over a narrow bridge: it never goes off the side', c.went === 0 && least > -0.01);
  let fell = 0; const e = walk({ floor: deck, legs: [[1.2, 0], [4, 4.8], [8, 0], [4, 4.8]], on: (P, a) => { if (a.shown) fell = Math.min(fell, a.y); } }); ok('and stopping in the middle of it neither', fell > -0.01 && e.went === 0);
}
{ // a wall: it goes round as you did
  const wall = (q) => { if (Math.abs(q.z - 8) < 0.5 && Math.abs(q.x) < 5) q.z = q.z < 8 ? 7.5 : 8.5; return -Infinity; }; let inside = 0;
  const r = walk({ floor: flat, nudge: wall, face: 1.2, legs: [[1, 0], [6, 3], [0.8, 3, -1.3], [4, 3], [4, 0]], on: (P, a) => { if (a.shown && Math.abs(a.z - 8) < 0.49 && Math.abs(a.x) < 5) inside++; } }); ok('round a wall, never through it', inside === 0 && r.went === 0 && r.f.a.z > 8.4, r.f.a.z.toFixed(1));
}
{ // on to something it can't come along on, and off again
  const seen = []; const r = walk({ floor: flat, legs: [[2, 0], [3, 3], [5, 12], [3, 0]], can: (t) => t < 5 || t > 10, on: (P, a, t) => seen.push([t, a.shown]) }); ok('a ride: into the bag, and out again after', seen.some(([t, s]) => t > 5.6 && t < 10 && !s) && !seen.some(([t, s]) => t > 5.6 && t < 9.9 && s) && seen.at(-1)[1] && r.f.a.size === 1);
}
{ const f = createFollow({ floor: flat, rnd }), P = { x: 0, y: 0, z: 0, face: 0, grounded: true }; for (let i = 0; i < 200; i++) f.step(DT, P, true); const d0 = f.a.x - P.x; P.x += 300; P.z -= 40; f.shift(300, -40); f.step(DT, P, true); ok('once round the curled hills: it is moved with you, and nothing is noticed', f.a.shown && Math.abs(f.a.x - P.x - d0) < 0.1); P.x += 900; const a = f.step(DT, P, true); ok('carried somewhere else at once: out of the bag there', !a.shown); for (let i = 0; i < 120; i++) f.step(DT, P, true); ok('… a moment later', f.a.shown && Math.hypot(f.a.x - P.x, f.a.z - P.z) < 2); }
{ let look = 0; walk({ floor: flat, nap: 0, wonder: (x, z) => ({ x: 50, z: 0 }), legs: [[2, 0], [2, 2], [6, 0]], on: (P, a) => { if (a.alert && Math.abs(Math.atan2(Math.sin(Math.atan2(50 - a.x, -a.z) - a.yaw - a.look[0]), Math.cos(Math.atan2(50 - a.x, -a.z) - a.yaw - a.look[0]))) < 0.1) look++; } }); ok('something hidden near by: it looks that way', look > 30, (look * DT).toFixed(1) + ' s'); }
for (const dt of [1 / 30, 1 / 120, 1 / 20]) { const r = walk({ floor: flat, dt, legs: [[2, 0], [10, 4.8, 0.4], [6, 0]] }); ok(`the same at ${Math.round(1 / dt)} frames a second`, r.went === 0 && r.most < 3.5 && r.f.a.lie > 0.1, r.most.toFixed(2)); }

/* the whale */
const sea = (x, z) => z * 0.12, pond = (x, z) => (Math.hypot(x, z - 14) < 9 ? 2 : -1); // (a beach along x, the water on the +z side; a pond of nine metres)
function shore({ depth, at, secs, opt = () => ({}), dt = DT, on = () => {} }) { const splashes = []; const s = createShore({ depth, splash: (x, z, n) => splashes.push(n), blow: () => {}, rnd }); let t = 0, land = 0, prev = null, fast = 0; for (let i = 0; i < secs / dt; i++) { t += dt; const P = at(t); const w = s.step(dt, P, { can: true, view: 0, ...opt(t, P) }); if (w.shown) { if (depth(w.x, w.z) < 0.6) land++; if (prev) fast = Math.max(fast, Math.hypot(w.x - prev[0], w.z - prev[1]) / dt); prev = [w.x, w.z]; } else prev = null; on(w, P, t, s); } return { s, land, splashes, fast }; }
{ let from = 0, came = 0, up = 0, leaps = 0, was = 0; const r = shore({ depth: sea, at: () => ({ x: 0, y: 0, z: -3 }), secs: 40, on: (w, P, t) => { const d = Math.hypot(w.x - P.x, w.z - P.z); if (w.shown && !from) from = d; if (w.shown && !came && d < 16) came = t; if (w.y > 0.5 && was <= 0.5) leaps++; was = w.y; up = Math.max(up, w.y); } });
  ok('at the water\'s edge: it comes from far off', from > 45, from.toFixed(0) + ' m'); ok('… and is with you in a breath or two', came > 3 && came < 14, came.toFixed(1) + ' s'); ok('… leaping as it comes', leaps >= 2 && leaps < 8 && up < 2, leaps + ' leaps, ' + up.toFixed(1) + ' m up'); ok('never on the land', r.land === 0); ok('never quicker than it swims', r.fast < 14, r.fast.toFixed(1) + ' m/s'); }
{ let last = null, dist = 0; const r = shore({ depth: sea, at: (t) => (t < 25 ? { x: 0, y: 0, z: -2 } : { x: 0, y: 0, z: -2 - (t - 25) * 4 }), secs: 45, on: (w, P, t) => { last = w.shown; if (w.shown) dist = Math.hypot(w.x, w.z); } }); ok('you leave the water: it goes off and is gone', last === false && dist > 20, dist.toFixed(0) + ' m out'); }
{ let far = 0; const r = shore({ depth: sea, at: (t) => ({ x: t < 15 ? 0 : (t - 15) * 4.8, y: 0, z: -2 }), secs: 40, on: (w, P, t) => { if (t > 17) far = Math.max(far, Math.hypot(w.x - P.x, w.z - P.z)); } }); ok('along the beach at a run: it keeps up', far < EDGE + 12 && r.land === 0, far.toFixed(1) + ' m'); }
{ let far = 0; const r = shore({ depth: () => 8, at: (t) => ({ x: t < 15 ? 0 : (t - 15) * 9, y: 0, z: 60, }), opt: () => ({ afloat: true, boat: true }), secs: 35, on: (w, P, t) => { if (t > 18) far = Math.max(far, Math.hypot(w.x - P.x, w.z - P.z)); } }); ok('beside a boat at 9 m/s', far < 9 && r.land === 0, far.toFixed(1) + ' m'); }
{ let shown = 0; shore({ depth: () => -2, at: () => ({ x: 0, y: 0, z: 0 }), secs: 20, on: (w) => { if (w.shown) shown++; } }); ok('no water: no whale', shown === 0); shown = 0; const r = shore({ depth: pond, at: () => ({ x: 0, y: 0, z: 3 }), secs: 25, on: (w) => { if (w.shown) shown++; } }); ok('a pond with no room for it: none, or never out on its bank', r.land === 0, shown ? 'it came' : 'it stays away'); shown = 0; const p = shore({ depth: (x, z) => (Math.hypot(x, z - 5) < 2.5 ? 2 : -1), at: () => ({ x: 0, y: 0, z: 0 }), secs: 20, on: (w) => { if (w.shown) shown++; } }); ok('a puddle: none', shown === 0 && p.land === 0); }

/* the list, the bodies and the save */
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), ko = (await import('../src/i18n/ko.js')).default;
ok('all twelve treasures of the book can come', PET_IDS.join() === Object.keys(TREASURES).join());
for (const k of PET_IDS) { const f = new URL('../public/' + PETS[k].file, import.meta.url); ok(`${k}: its body is there, and light`, existsSync(f) && statSync(f).size < 120e3, existsSync(f) ? Math.round(statSync(f).size / 1024) + ' KB' : ''); ok(`${k}: its line is in Korean`, !!ko[PETS[k].desc]); }
{ // each on its own bones, over hills, at a walk and a run, standing a while, a leap in between: nothing flies apart, and what stands on the ground stands
  const THREE = await import('three'), hills = (x, z) => 1.2 * Math.sin(x * 0.2) + 0.9 * Math.cos(z * 0.23);
  const RIG = { walk: (await import('../src/pets/walker.js')).createWalker, hop: (await import('../src/pets/hopper.js')).createHopper, bounce: (await import('../src/pets/bouncer.js')).createBouncer, crawl: (await import('../src/pets/crawler.js')).createCrawler, float: (await import('../src/pets/floater.js')).createFloater };
  for (const k of PET_IDS) {
    if (!RIG[PETS[k].how]) continue; const b = readFileSync(new URL('../public/' + PETS[k].file, import.meta.url)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), bones = {}, set = new Set(j.skins[0].joints), all = j.nodes.map((n, i) => { if (!set.has(i)) return null; const o = new THREE.Bone(); o.name = n.name; o.position.fromArray(n.translation || [0, 0, 0]); bones[n.name] = o; return o; });
    j.nodes.forEach((n, i) => { if (all[i]) for (const c of n.children || []) if (all[c]) all[i].add(all[c]); }); const roots = all.filter((o) => o && !(o.parent && o.parent.isBone)), rig = RIG[PETS[k].how](k, bones); let sick = 0, off = 0, far = 0, ev = 0; const v = new THREE.Vector3(), G = new THREE.Group(); G.add(...roots);
    walk({ floor: hills, nap: PETS[k].nap, legs: [[2, 0], [6, 1.6, 0.3], [8, 4.8, -0.4], [14, 0], [3, 3]], jump: (t) => t > 12 && t < 12.05, on: (P, a, t) => {
      if (!a.shown) return; a.air = 0; a.rain = 0; a.night = 1; a.wet = 0; a.jolt = t > 26 && t < 26.01 ? 1 : 0; rig.update(a, DT, hills); if (rig.event) ev++; const p = rig.pos || a; G.position.set(p.x, p.y, p.z); G.rotation.y = rig.yaw ?? a.yaw; G.updateMatrixWorld(true); far = Math.max(far, Math.hypot(p.x - a.x, p.z - a.z)); if (PETS[k].how !== 'float') off = Math.max(off, hills(p.x, p.z) - p.y);
      for (const n in bones) { bones[n].getWorldPosition(v); if (!Number.isFinite(v.x + v.y + v.z + bones[n].quaternion.w) || v.distanceTo(G.position) > 1.6) sick++; }
    } });
    ok(`${k}: holds together, never under the ground, never far from where it should be`, sick === 0 && off < 0.03 && far < 1.2, `${sick}, ${off.toFixed(3)} m, ${far.toFixed(2)} m` + (ev ? `, heard ${ev} times` : ''));
  }
}
{ // you swim, and it is to come along on top: out of the bag at the water, not from as high over it as your back is when you stand
  const top = (bag) => { const f = createFollow({ floor: flat, rnd }), P = { x: 0, y: 0, z: 0, face: 0, grounded: true, bag }; let m = 0, from = null; for (let t = 0; t < 2; t += DT) { const a = f.step(DT, P, true); if (a.shown) { from ??= a.y; m = Math.max(m, a.y); } } return [from, m]; };
  const [w, wm] = top(0), [l] = top(undefined); ok('swimming, it comes out of the bag at the water', w < 0.1 && wm < 0.5, `from ${w.toFixed(2)} m, up to ${wm.toFixed(2)} m`); ok('standing, from your back', l > 0.9, `${l.toFixed(2)} m`);
  ok('and the bag of one who swims is at the water', /const Q = \{[^}]*bag: 0 \}/.test(read('src/pets/index.js')));
}
{ // its shadow: drawn into the sun's map as far up and on as the ground looks off itself, or anything so low throws none
  const THREE = await import('three'), { shadeGap, lowShade, notByItself } = await import('../src/lowShade.js'), sky = read('src/sky.js'), C = THREE.ShaderChunk, L = THREE.ShaderLib;
  const sun = new THREE.DirectionalLight(); sun.castShadow = true; sun.shadow.bias = +/shadow\.bias = (-[\d.]+)/.exec(sky)[1]; sun.shadow.normalBias = +/normalBias = ([\d.]+)/.exec(sky)[1]; sun.shadow.camera.near = 1; sun.shadow.camera.far = 640; const S = new THREE.Scene(); S.add(new THREE.DirectionalLight(), sun);
  const g = shadeGap(S), all = g.up + g.on * 0.85; ok('the ground looks further off itself than the smaller pets are tall (so they need it)', PET_IDS.filter((k) => PETS[k].tall < all + 0.01).length >= 5, `${all.toFixed(2)} m under a high sun`);
  const m = new THREE.Mesh(), s = lowShade(m), sh = { uniforms: {}, vertexShader: L.depth.vertexShader }; m.customDepthMaterial.onBeforeCompile(sh); s.set(g, { x: 0, y: 1, z: 0 });
  ok('raised by just that', Math.abs(sh.uniforms.uUp.value.y - g.up) < 1e-6 && sh.uniforms.uOn.value > g.on && sh.uniforms.uOn.value < g.on + 0.05 && sh.vertexShader.includes('mvPosition.xyz += ((viewMatrix * vec4(uUp') && C.project_vertex.includes('gl_Position = projectionMatrix * mvPosition;'));
  const w = { uniforms: {}, vertexShader: L.lambert.vertexShader }; notByItself(new THREE.MeshLambertMaterial()).onBeforeCompile(w); ok('and it is not shaded by its own raised self', /vDirectionalShadowCoord\[ i \]\.z -= /.test(w.vertexShader) && C.shadowmap_vertex.includes('vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;'));
  const px = read('src/pets/index.js'); ok('every pet, at home and in the rolled land', (px.match(/notByItself\(shining\(/g) || []).length === 2 && px.includes('shade = lowShade(mesh)') && (px.match(/body\.shade\.set\(gap/g) || []).length === 2 && px.includes('gap = shadeGap(land)'));
}
ok('the salt flat gives it back, its light too', /root\.userData\.walker = true/.test(read('src/pets/index.js')) && read('src/wondersView.js').includes('if (!c.userData.walker) continue;') && read('src/wondersView.js').includes('sky * (1. - me.a) + me.rgb') && read('src/pets/index.js').includes('blendSrcAlpha: THREE.ZeroFactor'));
const found = new Set(['fennec', 'whale', 'pearl']);
ok('a save: only one that was found, and that can come', chosenPet('fennec', found) === 'fennec' && chosenPet('frog', found) === null && chosenPet('pearl', found) === 'pearl' && chosenPet('toString', found) === null && chosenPet({ a: 1 }, found) === null && chosenPet(undefined, found) === null);
const main = read('src/main.js'), store = read('src/store.js'), inv = read('src/inventory.js');
ok('the one tried by ?pet= is never written into the save', /const PET_TRY = /.test(main) && /PET_TRY.on\) \{ PET_TRY.id = on \? k : null; \} else \{/.test(main)); ok('the one picked is written down at once (the save knows it has changed)', /setPet\(id\) \{[^\n]*dirty = true/.test(read('src/progress.js')) && /progress\.setPet\(on \? k : null\); saveAll\(\)/.test(main)); ok('and it is not counted as gear made', /k !== 'pet'/.test(inv)); ok('two saves joined keep it', /{ pet }/.test(store)); ok('its files are in the list of what is whose', /pet-<id>/.test(read('public/assets/LICENSES.md')));
console.log(bad ? bad + ' failed' : 'all good'); process.exit(bad ? 1 : 0);
