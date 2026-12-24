// The sea's new life (seaFish.js, seaLife.js): the fish made in code, the schools they go in, the pods on their rounds, and what is
// drawn of it all (what cannot be made out from where one looks is not, so there is more in the sea and less to draw).
//   node tools/sea-fish-test.mjs
const noop = () => {};
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop: noop }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }), getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.Request = class { constructor(u) { this.url = u; } };
globalThis.fetch = () => new Promise(() => {});
import { readFileSync } from 'fs';
const THREE = await import('three');
const { sample, biome } = await import('../src/world.js');
const { zoneAt, zonesNear } = await import('../src/zones.js');
const { MADE_FISH, fishGeometry, fishSkin, madeFish, fishMade, makeFish } = await import('../src/seaFish.js');
const { createSeaLife, lifeCell, podRound, SCHOOL_FISH, FISH_NAMES, SEA_SPECIES, ROUNDS, POD } = await import('../src/seaLife.js');
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

/* ---------- each fish ---------- */
const tris = {}, bad = [];
for (const k of MADE_FISH) {
  for (const far of [false, true]) {
    const g = fishGeometry(k, far), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; g.computeBoundingBox(); const b = g.boundingBox;
    tris[k + (far ? ' far' : '')] = g.index.count / 3;
    for (let i = 0; i < p.count; i++) if (![p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), uv.getX(i), uv.getY(i)].every(Number.isFinite)) { bad.push(k); break; }
    if (Math.abs(b.max.x - b.min.x - 1) > 0.12 || Math.abs(b.max.z + b.min.z) > 0.03) bad.push(`${k} ${far}: ${(b.max.x - b.min.x).toFixed(2)} long`);
    for (const i of g.index.array) if (i >= p.count) { bad.push(k + ' index'); break; }
  }
  const s = fishSkin(k); let lo = 255, hi = 0; for (let i = 0; i < s.data.length; i += 4) { lo = Math.min(lo, s.data[i + 1]); hi = Math.max(hi, s.data[i + 1]); } if (hi - lo < 60 || s.data.length !== s.w * s.h * 4) bad.push(k + ' skin');
}
ok('every made fish is whole: one unit long, even on both sides, painted', !bad.length, bad.join(' | '));
ok('light enough to go in schools', MADE_FISH.filter((k) => k !== 'greatWhite' && k !== 'dolphinFar').every((k) => tris[k] <= 760 && tris[k + ' far'] <= 210), Object.entries(tris).filter(([k]) => /far$/.test(k)).map(([k, v]) => `${k} ${v}`).join(', '));
ok('a kind is made a slice at a time, and is there after', (() => { let n = 0; while (!fishMade('tuna') && n < 4000) { makeFish(1); n++; } return !!fishMade('tuna') && fishMade('tuna') === madeFish('tuna'); })());

/* ---------- where they are ---------- */
const kinds = {}; let cells = 0, sun = 0;
for (let j = -160; j < 160; j += 2) for (let i = -160; i < 160; i += 2) { const c = lifeCell(i, j); if (c.length) cells++; for (const e of c) { if (e.school) kinds[e.school] = (kinds[e.school] || 0) + 1; if (e.kind === 'oceanSunfish') sun++; } }
ok('every kind of school is somewhere in the sea', Object.keys(SCHOOL_FISH).every((k) => kinds[k] > 0), Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', '));
ok('eleven kinds of school fish, all named (four there were before)', Object.keys(SCHOOL_FISH).length === 11 && Object.keys(SCHOOL_FISH).every((k) => FISH_NAMES[k]) && sun > 0);
{ const ko = readFileSync(new URL('../src/i18n/ko.js', import.meta.url), 'utf8'), miss = [...Object.values(FISH_NAMES), SEA_SPECIES.greatWhite.name, SEA_SPECIES.oceanSunfish.name].filter((n) => !ko.includes(`'${n}': '`)); ok('each has its Korean name', !miss.length, miss.join(', ')); }
{ let n = 0, sq = 0, wrong = 0; for (let j = -18; j < 18; j++) for (let i = -18; i < 18; i++) { const s = sample((i + 0.5) * ROUNDS.grid, (j + 0.5) * ROUNDS.grid); if (biome(s) === 'sea' && s.h < -6) sq++; const p = podRound(i, j); if (!p) continue; n++; for (let k = 0; k < 24; k++) { const x = p.x + Math.cos(k * 0.262) * p.R, z = p.z + Math.sin(k * 0.262) * p.R, q = sample(x, z), zn = zoneAt(x, z); if (biome(q) !== 'sea' || q.h > -2 || (zn && zn.kind === 'sea')) wrong++; } }
  ok('more dolphins: pods on rounds of their own, in deep, safe water', n > sq * 0.25 && wrong === 0 && POD.n > 4, `${n} pods in ${sq} squares of open sea, ${POD.n} to the pod that comes to you`); }

/* ---------- a while in the sea ---------- */
const box = new THREE.Box3(new THREE.Vector3(-0.5, -0.12, -0.15), new THREE.Vector3(0.5, 0.12, 0.15)), parts = [{ geometry: new THREE.BoxGeometry(1, 0.24, 0.3), material: new THREE.MeshLambertMaterial() }];
const models = { want: noop, ready: true, has: () => true, get: () => ({ parts, box }) };
const find = (kind) => { for (let j = -120; j < 120; j++) for (let i = -120; i < 120; i++) { const e = lifeCell(i, j).find((q) => q.school === kind); if (e && !zonesNear(e.x, e.z, 200).length) return e; } return null; };
const spots = ['sardine', 'butterflyfish', 'tuna'].map(find); let land = 0, air = 0, far = 0, ms = 0, frames = 0, drawn = 0, hidden = 0; const near = {};
for (const e of spots) {
  const life = createSeaLife(new THREE.Scene(), models, { spray: noop, heightAt: () => 0 }), cam = new THREE.PerspectiveCamera(60, 0.56, 0.1, 3600), py = Math.max(sample(e.x, e.z).h + 1.5, -5); let now = 1000;
  for (let f = 0; f < 60 * 22; f++) {
    now += 16.7; const a = f * 0.004; cam.position.set(e.x + Math.sin(a) * 5, py + 1, e.z + Math.cos(a) * 5); cam.lookAt(e.x, py, e.z); cam.updateMatrixWorld();
    const t = performance.now(); life.update(1 / 60, now, e.x, e.z, { py, swimming: false, diving: true, atSea: true, inSeaZone: null, harpoon: false, down: false, onBite: noop, onNotice: noop, onSting: noop, face: 0, speed: 0, camera: cam, under: true, see: 50 }, true); if (f > 600) { ms += performance.now() - t; frames++; }
    if (f % 60 === 0 && f > 300) for (const s of life.schools) { let m = 0; for (const q of s.members) { if (q.y > 0.05) air++; if (s.seen !== false && Math.hypot(q.x - e.x, q.z - e.z) < 60 && sample(q.x, q.z).h > q.y + 0.05) { land++; if (process.env.V) console.log(s.kind, (sample(q.x, q.z).h - q.y).toFixed(2), Math.hypot(q.x - e.x, q.z - e.z).toFixed(0)); } m = Math.max(m, Math.hypot(q.x - s.x, q.z - s.z)); if (!Number.isFinite(q.x + q.y + q.z)) far += 100; } if (m > 60) far++; if (Math.hypot(s.x - e.x, s.z - e.z) < 60) near[s.kind] = Math.max(near[s.kind] || 0, s.members.length); if (s.seen === false) hidden++; else drawn++; }
  }
}
ok('the schools keep together, in the water and off the floor', land < 6 && air === 0 && far === 0, `${land} in the ground, ${air} in the air, ${far} strayed`);
ok('a ball of sardines is a crowd', (near.sardine || 0) >= 70, JSON.stringify(near));
ok('what is out of sight is not drawn', hidden > drawn * 0.5, `${drawn} schools drawn, ${hidden} not`);
ok('and it all costs little', ms / frames < 4, `${(ms / frames).toFixed(2)} ms a frame here`);
console.log(failed ? `${failed} FAILED` : 'all good'); process.exit(failed ? 1 : 0);
