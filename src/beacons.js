// Beacons (봉화대): stone braziers on the high ground, one to a stretch of country. Light one and it burns for a
// day, for everyone: your name on it, its fire seen from kilometres off, and the land round it shown on everyone's
// map. Lit beacons near enough to see each other's fire are linked, a chain across the land; lighting one that
// joins a chain is worth more. Nobody else has to be about: whoever lit the one before left it burning.
//
//   where    a beacon's place is the highest good ground of its cell (BEACON_CELL), from the terrain alone, so it is
//            the same for everyone; not every cell has one (low land, water, a wonder, a landmark in the way)
//   lit      by walking up and lighting it (the action button); it burns LIT_HOURS, then goes out and can be lit
//            again. Stored in Supabase (public.beacons: supabase/migrations/20261219_beacons.sql) — the apps before
//            this one don't know the table and are untouched. A guest's fire is their own (not stored).
//   linked   lit beacons within LINK of each other; a chain is all those linked one to the next
//   map      lit beacons (and their links) on everyone's map, the land round each (REVEAL) drawn in — only drawn: it
//            isn't added to your own charted land, so no XP for it (walking there still gives it)
//   XP       BEACON_XP for lighting one, + CHAIN_XP for each other beacon in the chain it joins (up to CHAIN_MAX)
import * as THREE from 'three';
import { hash2 } from './noise.js';
import { land as sample, biome } from './world.js';
import { wonderClear } from './wonders.js';
import { sitesNear as ruinSites } from './ruins.js';
import { sitesNear as mineSites } from './mines.js';

export const BEACON_CELL = 560;
export const LIT_HOURS = 24;
export const LINK = 1400; // m: lit beacons this close see each other's fire
export const REVEAL = 320; // m round a lit beacon drawn in on the map
export const BEACON_XP = 60, CHAIN_XP = 25, CHAIN_MAX = 12;
export const REACH = 3; // m from the brazier's middle: close enough to light it
const SEE = 3200; // m: a lit beacon's fire seen this far
const BUILD = 380; // m: its stone built this close
const MIN_H = 14; // m above the sea, at least: high ground
const slope = (x, z, e = 2) => Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);

const cache = new Map();
/** the beacon of a grid cell, or null: { key, x, z, y } */
export function beaconSite(ci, cj) {
  const key = ci + ',' + cj;
  if (cache.has(key)) return cache.get(key);
  let out = null;
  if (hash2(ci * 31 + 7, cj * 17 - 3) < 0.72) {
    // the highest good ground of the cell's middle part (a lattice over it)
    let best = null;
    for (let b = 1; b < 8; b++) for (let a = 1; a < 8; a++) {
      const x = (ci + a / 8 + (hash2(ci * 5 + a, cj * 3 + b) - 0.5) * 0.08) * BEACON_CELL, z = (cj + b / 8 + (hash2(ci * 7 - b, cj * 11 + a) - 0.5) * 0.08) * BEACON_CELL;
      const s = sample(x, z);
      if (s.h < MIN_H || s.riv || s.salt || s.swamp > 0.1 || biome(s) === 'jungle') continue; // (not under a jungle's roof)
      if (!best || s.h > best.y) best = { x, z, y: s.h };
    }
    if (best) {
      // its top must be good to stand on (it is walked up to), and clear of the great falls and the landmarks
      let ok = slope(best.x, best.z) < 0.45 && wonderClear(best.x, best.z) <= 0;
      for (let k = 0; ok && k < 6; k++) { const a = k * Math.PI / 3; if (slope(best.x + Math.cos(a) * 3, best.z + Math.sin(a) * 3) > 0.7) ok = false; }
      if (ok) for (const near of [ruinSites(best.x, best.z, 1), mineSites(best.x, best.z, 1)]) if (near.some((q) => Math.hypot(q.x - best.x, q.z - best.z) < 50)) ok = false;
      if (ok) out = { key, x: best.x, z: best.z, y: best.y };
    }
  }
  cache.set(key, out);
  return out;
}

/** m round a beacon kept clear of trees and bushes (chunks.js): its fire seen, the way up to it open */
export const CLEAR = 16;
/** how near the nearest beacon is to a point, if one is within CLEAR (else Infinity): for the vegetation */
export function beaconClear(x, z) {
  const s = beaconSite(Math.floor(x / BEACON_CELL), Math.floor(z / BEACON_CELL));
  return s ? Math.hypot(s.x - x, s.z - z) : Infinity;
}

/** the beacons within r (m) of a point, nearest first */
export function beaconsNear(px, pz, r) {
  const c0 = Math.floor((px - r) / BEACON_CELL), c1 = Math.floor((px + r) / BEACON_CELL), d0 = Math.floor((pz - r) / BEACON_CELL), d1 = Math.floor((pz + r) / BEACON_CELL), out = [];
  for (let cj = d0; cj <= d1; cj++) for (let ci = c0; ci <= c1; ci++) { const s = beaconSite(ci, cj); if (s && Math.hypot(s.x - px, s.z - pz) <= r) out.push(s); }
  return out.sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
}

/** the chain a lit beacon is in: every lit one reached from it hop by hop (LINK apart at most). lit: [{ key, x, z }] */
export function chainOf(key, lit) {
  const byKey = new Map(lit.map((b) => [b.key, b]));
  if (!byKey.has(key)) return [];
  const seen = new Set([key]), stack = [key];
  while (stack.length) {
    const a = byKey.get(stack.pop());
    for (const b of lit) if (!seen.has(b.key) && Math.hypot(a.x - b.x, a.z - b.z) <= LINK) { seen.add(b.key); stack.push(b.key); }
  }
  return [...seen];
}
/** the links between lit beacons: [[a, b]] (each pair once) */
export function linksOf(lit) {
  const out = [];
  for (let i = 0; i < lit.length; i++) for (let j = i + 1; j < lit.length; j++) if (Math.hypot(lit[i].x - lit[j].x, lit[i].z - lit[j].z) <= LINK) out.push([lit[i], lit[j]]);
  return out;
}
/** XP for lighting a beacon that makes a chain of n (itself included) */
export const xpFor = (n) => BEACON_XP + CHAIN_XP * Math.min(CHAIN_MAX, Math.max(0, n - 1));

/** m the flame is drawn nearer the camera than the bowl's middle: past its rim (0.85) and logs */
export const FLAME_PUSH = 1.0;
/** how strong a lit beacon's glow is d m off: never gone close by (a halo round the fire), strongest from 60 m */
export const glowAlpha = (d) => ((1 - Math.min(1, d / SEE)) * 0.85 + 0.15) * (0.45 + 0.55 * Math.min(1, d / 60));
/** m over the ground its glow is drawn, d m off: round the flame close by, over the trees round it from 120 m */
export const glowLift = (d) => 2.7 + 1.8 * Math.min(1, d / 120);

/* ---------- how it looks: a stone plinth, an iron fire-bowl on it; lit, a fire and its glow seen far off ---------- */
function beaconGeometries() {
  const stone = new THREE.CylinderGeometry(0.95, 1.2, 1.3, 7).translate(0, 0.65, 0);
  const cap = new THREE.CylinderGeometry(1.05, 0.95, 0.18, 7).translate(0, 1.39, 0);
  const bowl = new THREE.CylinderGeometry(0.85, 0.42, 0.5, 10, 1, true).translate(0, 1.73, 0);
  const logs = new THREE.CylinderGeometry(0.62, 0.62, 0.12, 8).translate(0, 1.62, 0);
  return { stone, cap, bowl, logs };
}
// (uPush: the quad drawn that many m nearer the camera than its middle, so the fire-bowl's rim and the logs in it never
// hide the flame, whatever the angle; a tree or a person in front still does)
const FLAME_VS = 'varying vec2 vUv; uniform float uPush; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.); vec2 s = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); mv.xy += position.xy * s; mv.xyz += normalize(-mv.xyz) * min(uPush, length(mv.xyz) * .5); gl_Position = projectionMatrix * mv; }';
const FLAME_FS = `varying vec2 vUv; uniform float uT, uA;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
  void main(){ vec2 p = vUv - vec2(.5, 0.);
    float w = .32 * (1. - vUv.y) * (1. - vUv.y) + .02;
    float fl = n(vec2(p.x * 6., vUv.y * 3. - uT * 4.)) * .6 + n(vec2(p.x * 13., vUv.y * 7. - uT * 7.)) * .4;
    float a = (1. - smoothstep(w * .2, w, abs(p.x + (fl - .5) * .18 * vUv.y))) * (1. - smoothstep(.35 + fl * .3, 1., vUv.y)) * smoothstep(0., .06, vUv.y) * uA;
    vec3 c = mix(vec3(1.8, .55, .12), vec3(2.2, 1.7, .8), (1. - smoothstep(.05, .5, vUv.y)) * (1. - smoothstep(0., .2, abs(p.x))));
    gl_FragColor = vec4(c * a, a); }`;
const GLOW_FS = `varying vec2 vUv; uniform float uA;
  void main(){ float d = length(vUv - .5) * 2.; float a = (pow(max(0., 1. - d), 3.) * .7 + pow(max(0., 1. - d * 1.8), 1.2) * .6) * uA; gl_FragColor = vec4(vec3(1.6, .75, .25) * a, a); }`;

/**
 * The beacons as you play. opts: { scene, P, progress (toast, gain), sfx, tt, now () => server ms,
 *   db: { load() → Promise<[{ key, x, z, name, at, mine }]|null>, light(site, name) → Promise<{ ok, name? }> } | null,
 *   name () → your name }
 */
export function createBeacons({ scene, P, progress, sfx, tt, now, db, name }) {
  const G = beaconGeometries();
  const stoneMat = new THREE.MeshLambertMaterial({ color: 0x8d8478 }), ironMat = new THREE.MeshLambertMaterial({ color: 0x3a3430 });
  const logMat = new THREE.MeshLambertMaterial({ color: 0x4a2e1a }), logLitMat = new THREE.MeshLambertMaterial({ color: 0x4a2e1a, emissive: 0xff5a10, emissiveIntensity: 0.9 });
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), disc = new THREE.PlaneGeometry(1, 1);
  const flameU = { uT: { value: 0 }, uA: { value: 1 }, uPush: { value: FLAME_PUSH } };
  const flameMat = new THREE.ShaderMaterial({ uniforms: flameU, vertexShader: FLAME_VS, fragmentShader: FLAME_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const lit = new Map(); // key → { key, x, z, name, at, mine }
  const built = new Map(); // key → { group, fire, glow }
  let loadAt = -1e9, tick = 0, near = null, toldNear = '';
  const LIT_MS = LIT_HOURS * 3600e3;
  const isLit = (key) => { const b = lit.get(key); return !!b && now() - b.at < LIT_MS; };
  const litList = () => [...lit.values()].filter((b) => now() - b.at < LIT_MS);

  function build(s) {
    const g = new THREE.Group();
    g.position.set(s.x, s.y - 0.15, s.z);
    for (const [geo, mat] of [[G.stone, stoneMat], [G.cap, stoneMat], [G.bowl, ironMat], [G.logs, logMat]]) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; g.add(m); }
    const fire = new THREE.Mesh(quad, flameMat); fire.position.y = 1.5; fire.scale.set(1.9, 3.2, 1); fire.frustumCulled = false; fire.renderOrder = 4;
    g.add(fire);
    scene.add(g);
    return { group: g, fire };
  }
  // the far glows: one sprite each for the lit ones in sight (they stay seen kilometres off)
  const glows = [];
  function glowFor(i) {
    if (!glows[i]) {
      const m = new THREE.Mesh(disc, new THREE.ShaderMaterial({ uniforms: { uA: { value: 1 }, uPush: { value: 0 } }, vertexShader: FLAME_VS, fragmentShader: GLOW_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      m.frustumCulled = false; m.renderOrder = 4; scene.add(m); glows[i] = m;
    }
    return glows[i];
  }

  async function reload() {
    if (!db) return;
    loadAt = now();
    const rows = await db.load();
    if (!rows) return;
    for (const [k, b] of lit) if (!b.local) lit.delete(k);
    for (const r of rows) lit.set(r.key, r);
  }

  return {
    /** for the map: every lit beacon in the land, the links between them, and the nearby unlit ones */
    get mapList() {
      const L = litList();
      const unlit = beaconsNear(P.x, P.z, 2400).filter((s) => !isLit(s.key)).map((s) => ({ x: s.x, z: s.z, lit: false }));
      return { lit: L.map((b) => ({ x: b.x, z: b.z, lit: true, name: b.name })), unlit, links: linksOf(L).map(([a, b]) => [a.x, a.z, b.x, b.z]), reveal: REVEAL };
    },
    /** is a map cell (its middle, world m) in sight of a lit beacon's fire */
    revealed(x, z) { for (const b of litList()) if (Math.abs(b.x - x) < REVEAL && Math.abs(b.z - z) < REVEAL && Math.hypot(b.x - x, b.z - z) < REVEAL) return true; return false; },
    /** the beacon close enough to light (null if none, or it is burning) */
    get nearUnlit() { return near && !isLit(near.key) ? near : null; },
    get nearLit() { return near && isLit(near.key) ? lit.get(near.key) : null; },
    isLit,
    async light(s = near) {
      if (!s || isLit(s.key)) return false;
      const me = name();
      const rec = { key: s.key, x: s.x, z: s.z, name: me, at: now(), mine: true, local: !db };
      let res = db ? await db.light(s, me) : { ok: true };
      if (res && !res.ok && res.name) { lit.set(s.key, { key: s.key, x: s.x, z: s.z, name: res.name, at: res.at || now(), mine: false }); progress.toast('Beacon', tt('Already burning'), tt('Lit by {name}', { name: res.name })); return false; }
      if (!res || !res.ok) rec.local = true; // (couldn't be stored: it burns on your screen)
      lit.set(s.key, rec);
      const chain = chainOf(s.key, litList());
      progress.gain(xpFor(chain.length));
      sfx.play('ignite', { jitter: 0 });
      progress.toast('Beacon', tt('You lit the beacon'), chain.length > 1 ? tt('{n} beacons linked · +{xp} XP', { n: chain.length, xp: xpFor(chain.length) }) : `+${xpFor(1)} XP`);
      return true;
    },
    update(dt, camera) {
      const t = now();
      if (t - loadAt > 60e3) reload();
      flameU.uT.value += dt;
      // build the stones near by, drop the far ones
      if ((tick -= dt) <= 0) {
        tick = 0.7;
        const want = new Set();
        for (const s of beaconsNear(P.x, P.z, BUILD)) { want.add(s.key); if (!built.has(s.key)) built.set(s.key, { ...build(s), s }); }
        for (const [k, b] of built) if (!want.has(k)) { scene.remove(b.group); built.delete(k); }
      }
      // close enough to light, or to read whose fire it is
      near = null;
      for (const [, b] of built) if (Math.hypot(P.x - b.s.x, P.z - b.s.z) < REACH && Math.abs(P.y - b.s.y) < 4) near = b.s;
      if (near && isLit(near.key) && toldNear !== near.key) { toldNear = near.key; const b = lit.get(near.key); progress.toast('Beacon', tt('Lit by {name}', { name: b.name }), tt('{n} beacons linked', { n: chainOf(near.key, litList()).length })); }
      if (!near) toldNear = '';
      for (const [k, b] of built) {
        const on = isLit(k);
        b.fire.visible = on;
        b.group.children[3].material = on ? logLitMat : logMat; // (the logs glowing under a fire)
      }
      // the far glows of the lit ones in sight
      let i = 0;
      for (const b of litList()) {
        const d = Math.hypot(b.x - P.x, b.z - P.z);
        if (d > SEE || i >= 24) continue;
        // (the fire's glow: close by, round the flame itself, so a trunk or a branch in the way never hides the fire
        // altogether; further off, over the trees round it)
        const g = glowFor(i++), y = (built.get(b.key)?.s.y ?? sample(b.x, b.z).h) + glowLift(d);
        // (kept inside the camera's far plane: brought in along the line of sight, and grown to look as big)
        const dx = b.x - camera.position.x, dy = y - camera.position.y, dz = b.z - camera.position.z, D = Math.hypot(dx, dy, dz), k = D > 280 ? 280 / D : 1;
        g.position.set(camera.position.x + dx * k, camera.position.y + dy * k, camera.position.z + dz * k);
        const size = Math.max(5, D * 0.09) * k * (1 + 0.08 * Math.sin(t / 180 + i));
        g.scale.set(size, size, 1);
        g.material.uniforms.uA.value = glowAlpha(d);
        g.visible = true;
      }
      for (; i < glows.length; i++) glows[i].visible = false;
    },
  };
}
