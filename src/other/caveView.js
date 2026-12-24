// The hollow hill, drawn (cave.js has its shape): the hill and the hollow's roof in the rock everything here is made of,
// crystals that light the way in, air going up from the mouth so that it is found, and in the room the metal chest.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rockMaterial } from './rocks.js';
import { caveSheets, toWorld, standing, within, way, ROOM, CHEST, NU, NV, STEP, U0, V0 } from './cave.js';
import { CAVE, CAVE_MID } from './land.js';
import { sstep, hash2 } from '../noise.js';
import { makeTank, makeRegulator } from '../character/diveGear.js';

const SEEN = 420; // m
/** the two sheets as one mesh, in the pattern's metres about the mouth. C: which cave (land.js CAVE, vale.js GROTTO) */
export function caveGeometry(C = CAVE) {
  const { toWorld } = standing({ ...C, k: 1 }), { top, under, rock, thick } = caveSheets(C.v || 0), n = NU * NV, pos = new Float32Array(n * 6), inn = new Float32Array(n * 2), foot = new Float32Array(n * 2).fill(C.y), idx = [];
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const k = j * NU + i, u = U0 + i * STEP, p = toWorld(u, V0 + j * STEP), x = p.x - C.x, z = p.z - C.z;
    pos.set([x, Math.max(top[k], -1.5), z], k * 3); pos.set([x, Math.max(under[k], -1.5), z], (n + k) * 3); inn[n + k] = sstep(-1, 13, u);
  }
  // the lip of the mouth: corners just past it drawn back to where back and roof meet, so its edge runs smooth
  for (let j = 1; j < NV - 1; j++) for (let i = 1; i < NU - 1; i++) {
    const k = j * NU + i; if (rock[k] || under[k] < -1) continue; let x = 0, y = 0, z = 0, m = 0;
    const here = toWorld(U0 + i * STEP, V0 + j * STEP), hx = here.x - C.x, hz = here.z - C.z;
    for (const q of [k - 1, k + 1, k - NU, k + NU, k - NU - 1, k - NU + 1, k + NU - 1, k + NU + 1]) { if (!rock[q]) continue; const f = thick[q] / (thick[q] - thick[k]); x += pos[q * 3] + (hx - pos[q * 3]) * f; z += pos[q * 3 + 2] + (hz - pos[q * 3 + 2]) * f; y += under[q] + (under[k] - under[q]) * f; m++; }
    if (m) { pos.set([x / m, Math.max(-1.5, y / m), z / m], k * 3); pos.set([x / m, Math.max(-1.5, y / m), z / m], (n + k) * 3); }
  }
  for (let j = 0; j < NV - 1; j++) for (let i = 0; i < NU - 1; i++) {
    const a = j * NU + i, b = a + 1, c = a + NU, d = c + 1; if (!(rock[a] || rock[b] || rock[c] || rock[d])) continue;
    if (Math.max(top[a], top[b], top[c], top[d]) > -1.4) idx.push(a, b, c, b, d, c);
    if (Math.max(under[a], under[b], under[c], under[d]) > -1.4) idx.push(n + a, n + c, n + b, n + b, n + c, n + d);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aIn', new THREE.BufferAttribute(inn, 1)); g.setAttribute('aFoot', new THREE.BufferAttribute(foot, 1)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

/** the chest: brushed steel, banded and riveted, a round lock on its face; lid → 0 shut … 1 open */
export function makeChest(env = null, inside_ = null) {
  const g = new THREE.Group(), W = 1.5, D = 0.94, H = 0.58, R = D / 2;
  const phong = (color, o) => new THREE.MeshPhongMaterial({ color, envMap: env, combine: THREE.MixOperation, reflectivity: env ? 0.26 : 0, specular: 0x2a3236, shininess: 50, ...o });
  const steel = phong(0x8494a0, { emissive: 0x10181c }), dark = phong(0x4a555e, { shininess: 50, emissive: 0x0a1013 }), brass = phong(0xd9b25a, { emissive: 0x2a1e08 }), lamp = new THREE.MeshBasicMaterial({ color: 0x6ff5dc }), inside = new THREE.MeshLambertMaterial({ color: 0x23303a, emissive: 0x0c2a2c, side: THREE.DoubleSide });
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), put = (list, m, to = g) => { const o = new THREE.Mesh(mergeGeometries(list.map((q) => (q.index ? q.toNonIndexed() : q))), m); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  const T = 0.05; // (its walls)
  put([box(W, H, T, 0, H / 2 + 0.05, D / 2 - T / 2), box(W, H, T, 0, H / 2 + 0.05, -D / 2 + T / 2), box(T, H, D, W / 2 - T / 2, H / 2 + 0.05, 0), box(T, H, D, -W / 2 + T / 2, H / 2 + 0.05, 0), box(W, T, D, 0, 0.075, 0)], steel);
  const X = [-0.62, 0, 0.62], bands = []; for (const x of X) bands.push(box(0.13, H + 0.03, 0.03, x, H / 2 + 0.05, D / 2 + 0.006), box(0.13, H + 0.03, 0.03, x, H / 2 + 0.05, -D / 2 - 0.006));
  bands.push(box(W + 0.05, 0.07, D + 0.05, 0, 0.055, 0)); for (const z of [D / 2, -D / 2]) bands.push(box(W + 0.03, 0.06, 0.04, 0, H + 0.02, z)); for (const x of [W / 2, -W / 2]) bands.push(box(0.04, 0.06, D, x, H + 0.02, 0)); put(bands, dark);
  const rivets = [], ball = new THREE.SphereGeometry(0.018, 8, 6); for (const x of X) for (const dx of [-0.04, 0.04]) for (const y of [0.14, 0.34, 0.52]) rivets.push(ball.clone().translate(x + dx, y, D / 2 + 0.022)); for (const s of [-1, 1]) for (const z of [-0.3, 0, 0.3]) for (const y of [0.16, 0.5]) rivets.push(ball.clone().translate(s * (W / 2 + 0.004), y, z)); put(rivets, brass);
  // the lid: half a drum, on a hinge along its back
  const lid = new THREE.Group(); lid.position.set(0, H + 0.055, -D / 2); g.add(lid);
  const drum = (r, w, x) => { const c = new THREE.CylinderGeometry(r, r, w, 28, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2); return c.rotateX(0).translate(x, 0, D / 2); };
  const shell = drum(R, W, 0); { const p = shell.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, -p.getY(i)); shell.computeVertexNormals(); } shell.scale(1, 0.78, 1); shell.computeVertexNormals();
  const both = (geo, m) => { const o = put([geo], m, lid); m.side = THREE.DoubleSide; return o; }; both(shell, steel);
  const hoops = X.map((x) => { const h = new THREE.TorusGeometry(R + 0.006, 0.022, 6, 28, Math.PI).rotateY(Math.PI / 2); h.scale(3.0, 1, 1); h.translate(x, 0, 0); h.scale(1, 0.78, 1); h.translate(0, 0, D / 2); return h; }); put(hoops, dark, lid);
  put([box(W + 0.03, 0.05, 0.04, 0, 0.01, D), box(0.04, 0.05, D, W / 2, 0.01, D / 2), box(0.04, 0.05, D, -W / 2, 0.01, D / 2)], dark, lid);
  // the lock
  const lock = new THREE.Group(); lock.position.set(0, H + 0.02, D / 2 + 0.03); g.add(lock);
  put([new THREE.CylinderGeometry(0.115, 0.125, 0.05, 28).rotateX(Math.PI / 2)], brass, lock); const ring = put([new THREE.TorusGeometry(0.078, 0.011, 8, 32).translate(0, 0, 0.032)], lamp, lock), key = put([box(0.03, 0.09, 0.03, 0, 0, 0.035)], dark, lock);
  put([box(W - 0.1, 0.02, D - 0.1, 0, 0.13, 0)], inside);
  const gift = new THREE.Group(), tank = makeTank(), reg = makeRegulator(); tank.scale.setScalar(2); tank.position.set(0, -0.3, 0); reg.scale.setScalar(2.6); reg.position.set(0.28, 0.05, 0.06); if (inside_) gift.add(inside_); else gift.add(tank, reg); gift.position.set(0, 0.55, 0); gift.visible = false; g.add(gift);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.12, D - 0.12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9dfbe6, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); glow.position.y = H * 0.8; g.add(glow);
  return { g, gift, lamp, set(k) { lid.rotation.x = -1.95 * k; glow.material.opacity = Math.min(1, k * 1.6) * 0.42; key.rotation.z = Math.min(1, k * 5) * Math.PI / 2; lock.position.z = D / 2 + 0.03; ring.scale.setScalar(1 + 0.12 * k); } };
}

const BUB_V = `attribute vec4 aB; uniform float uT, uPx; varying float vA; void main(){ float t = fract(aB.x + uT * (.05 + .02 * aB.y)), h = t * ${(-CAVE.y - 0.3).toFixed(1)}; vec3 p = vec3(sin(uT * .9 + aB.z * 40. + h * .5) * (.3 + h * .05) + (aB.z - .5) * (1.6 + h * .12), 1.6 + h, cos(uT * .7 + aB.w * 40. + h * .4) * (.3 + h * .05) + (aB.w - .5) * (1.2 + h * .12));
  vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = min(40., uPx * (.05 + .16 * aB.y * aB.y) * (1. + t) / max(-mv.z, .5)); vA = smoothstep(0., .03, t) * smoothstep(1., .96, t) * smoothstep(70., 30., -mv.z) * step(p.y, ${(-CAVE.y - 0.4).toFixed(1)}); }`;
const BUB_F = 'varying float vA; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float d = dot(q, q); if (d > 1. || vA < .02) discard; gl_FragColor = vec4(.8, 1., .95, (smoothstep(.3, .95, d) * .6 + smoothstep(.35, 0., length(q - vec2(-.38, -.42))) * .8 + .06) * vA); }';
export const CAVE_SHADERS = { bubbles: [BUB_V, BUB_F] };

export function createCave(scene, sky) {
  const group = new THREE.Group(); group.name = 'other-cave'; group.position.set(CAVE.x, CAVE.y, CAVE.z); group.visible = false; scene.add(group);
  // (in the scene from the first, dark: a light come later would have every material there made again)
  const light = new THREE.PointLight(0xb4f4e8, 0, 40, 0.75); { const p = toWorld(ROOM.u + 1.5, ROOM.v); light.position.set(p.x, CAVE.y + 4.6, p.z); } scene.add(light);
  let built = false, chest = null, bub = null, open = 0, want = 0, t = 0, gem = null;
  function build() {
    built = true;
    const m = new THREE.Mesh(caveGeometry(), rockMaterial(true)); m.castShadow = m.receiveShadow = true; group.add(m);
    // crystals along the way, and a ring of them about the room
    const spots = []; for (let i = 0; i < 9; i++) { const u = 5 + i * 2.9, s = i & 1 ? 1 : -1; spots.push([u, way(u) + s * 2.75, 0.55 + 0.4 * hash2(i, 3)]); } for (let i = 0; i < 11; i++) { const a = i * 0.571 + 0.3, r = ROOM.r * 0.8; if (Math.cos(a) * r < -7) continue; spots.push([ROOM.u + Math.cos(a) * r, ROOM.v + Math.sin(a) * r, 0.8 + 0.9 * hash2(i, 7)]); }
    const shard = new THREE.CylinderGeometry(0.09, 0.15, 1, 6).translate(0, 0.42, 0), tip = new THREE.ConeGeometry(0.09, 0.22, 6).translate(0, 1.03, 0), one = mergeGeometries([shard.toNonIndexed(), tip.toNonIndexed()]);
    gem = new THREE.MeshLambertMaterial({ color: 0x2a9a90, emissive: 0x1a6a62, flatShading: true }); const list = spots.flatMap(([u, v, h], i) => [0, 1, 2].map((k) => [u + (hash2(i, k) - 0.5) * 0.7, v + (hash2(k, i) - 0.5) * 0.7, h * (1 - k * 0.27), hash2(i * 3, k + 5)]));
    const im = new THREE.InstancedMesh(one, gem, list.length), o = new THREE.Object3D(); list.forEach(([u, v, h, a], i) => { const p = toWorld(u, v); o.position.set(p.x - CAVE.x, -0.05, p.z - CAVE.z); o.rotation.set((a - 0.5) * 0.8, a * 9, (0.5 - ((a * 7) % 1)) * 0.8); o.scale.set(h * 1.1, h, h * 1.1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.computeBoundingSphere(); im.receiveShadow = true; group.add(im);
    chest = makeChest(sky.uniforms.uStill.value); chest.g.position.set(CHEST.x - CAVE.x, 0, CHEST.z - CAVE.z); chest.g.rotation.y = CHEST.yaw; group.add(chest.g); chest.set(open);
    const N = 90, g = new THREE.BufferGeometry(), a = new Float32Array(N * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('aB', new THREE.BufferAttribute(a, 4));
    bub = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uPx: { value: 900 } }, vertexShader: BUB_V, fragmentShader: BUB_F, transparent: true, depthWrite: false })); bub.frustumCulled = false; bub.renderOrder = 6; const p = toWorld(-6, 0); bub.position.set(p.x - CAVE.x, 0, p.z - CAVE.z); group.add(bub);
  }
  return {
    group, get chest() { return chest; }, light,
    /** made at once (behind the light, or when one comes near) */
    build() { if (!built) build(); },
    /** its lid: open for good (true), or shut */
    setOpen(on, now = false) { want = on ? 1 : 0; if (now) { open = want; if (chest) chest.set(open); } },
    within,
    update(dt, x, z, px) {
      const d = Math.hypot(x - CAVE_MID.x, z - CAVE_MID.z); if (d < SEEN && !built) build();
      group.visible = built && d < SEEN; t += dt; if (!group.visible) { light.intensity = 0; return; }
      bub.material.uniforms.uT.value = t; bub.material.uniforms.uPx.value = px;
      if (open !== want) { open += Math.sign(want - open) * Math.min(Math.abs(want - open), dt / 1.3); chest.set(open * open * (3 - 2 * open)); }
      light.intensity = (d < 90 ? 1 : 0) * (9 + 0.6 * Math.sin(t * 1.7) + 4 * Math.sin(open * Math.PI)); chest.lamp.color.setRGB(0.3 + 0.13 * Math.sin(t * 2.2), 0.93, 0.84);
      gem.emissive.setRGB(0.04, 0.33 + 0.05 * Math.sin(t * 0.9), 0.3);
    },
    dispose() { group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); scene.remove(group, light); },
  };
}
