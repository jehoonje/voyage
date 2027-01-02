// A race as it is seen (경기 화면): the craft on the land of the other side, what flies off them, and the eye that follows.
// race.js moves everything; nothing here changes what happens.
import * as THREE from 'three';
import { buildCraft } from './craft.js';
import { createSparks, createRibbon } from './fx.js';
import { createTrack } from './track.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const FLAME_V = 'varying vec2 vU; varying float vF; uniform float uT, uK; void main(){ vU = uv; vec3 p = position; p.z *= (.35 + 1.9 * uK) * (1. + .12 * sin(uT * 70.)); p.xy *= .75 + .35 * uK; vec4 mv = modelViewMatrix * vec4(p, 1.); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }';
const FLAME_F = 'varying vec2 vU; varying float vF; uniform float uT, uK; uniform vec3 uC; void main(){ float l = vU.y, n = .75 + .25 * sin(l * 30. - uT * 90.) * sin(vU.x * 18.8 + uT * 13.); float a = pow(1. - l, 1.6) * n * pow(vF, 1.2); vec3 c = mix(uC, vec3(1.), pow(1. - l, 4.) * .6); gl_FragColor = vec4(c * a * (.26 + .85 * uK), 1.); }';
const GLOW_F = 'varying vec2 vU; uniform vec3 uC; uniform float uK; void main(){ float d = length(vU * 2. - 1.); if (d > 1.) discard; gl_FragColor = vec4(uC * pow(1. - d, 2.2) * uK, 1.); }';

/** d: { w: the other world, renderer, camera, kit, hero (or null) }; race; quiet: no eye of its own (a film) */
export function createRaceView(d, race) {
  const { w, renderer, camera, kit, hero, riders = null } = d, scene = w.scene, C = race.C, DUST = C.look.dust || 0x8479d8, MIRED = { lava: 0xff8a2c, water: 0xbfeeff, bog: 0x8fae4a }[C.look.mire] || 0x8fae4a, sparks = createSparks(scene), track = createTrack(scene, C), trash = [], keep = (o) => { trash.push(o); return o; };
  const cone = keep(new THREE.CylinderGeometry(0.06, 1, 3.2, 20, 8, true).rotateX(-Math.PI / 2).translate(0, 0, -1.6)); { const u = cone.attributes.uv, p = cone.attributes.position; for (let i = 0; i < u.count; i++) u.setY(i, clamp(-p.getZ(i) / 3.2, 0, 1)); }
  const disc = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), quat = new THREE.Quaternion();
  let seats = 0;
  const all = race.all.map((c) => {
    const mine = c.you && hero, ship = c.ship, k = buildCraft(ship, kit, { doll: mine ? null : ship.hue[0] }), FU = { uT: kit.T, uK: { value: 0 }, uC: { value: new THREE.Color(ship.hue[0]) } }, fm = keep(new THREE.ShaderMaterial({ uniforms: FU, vertexShader: FLAME_V, fragmentShader: FLAME_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    const flames = k.tails.map(({ p, r }) => { const m = new THREE.Mesh(cone, fm); m.position.copy(p); m.scale.set(r, r, 1); m.renderOrder = 4; k.body.add(m); return m; });
    const GU = { uC: { value: new THREE.Color(ship.hue[0]) }, uK: { value: 0.3 } }, glow = new THREE.Mesh(disc, keep(new THREE.ShaderMaterial({ uniforms: GU, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: GLOW_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); glow.renderOrder = 2; scene.add(glow); scene.add(k.g); k.g.rotation.order = 'YXZ';
    return { c, k, mine, who: riders ? (mine ? riders.me : c.you ? null : riders.get(seats++)) : null, close: false, FU, GU, flames, glow, tail: createRibbon(scene, ship.hue[0]), roll: 0, pitch: 0, slip: 0, boost: 0, dust: Math.random(), st: { t: 0, v: 0, boost: 0, steer: 0, drift: 0, trick: 0 }, gone: false };
  });
  const me = all.find((a) => a.c === race.you) || all[0];
  const cam = { yaw: me.c.yaw, x: 0, y: 0, z: 0, roll: 0, shake: 0, fov: 62, kick: 0, set: false, i: me.c.i }, old = { fov: camera.fov, zoom: camera.zoom, near: camera.near, far: camera.far }; let t = 0, film = null, done = 0, mode = 'auto'; const AT = {};

  // lines of air going by, when it is fast
  const LN = 70, la = new Float32Array(LN * 6), lg = keep(new THREE.BufferGeometry()), lm = keep(new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 } }, vertexShader: 'attribute float aE; varying float vE; void main(){ vE = aE; gl_Position = projectionMatrix * vec4(position, 1.); }', fragmentShader: 'varying float vE; uniform float uK; void main(){ gl_FragColor = vec4(vec3(.85, .9, 1.25) * uK * vE, 1.); }', transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending })); { const e = new Float32Array(LN * 2); for (let i = 0; i < LN; i++) e[i * 2 + 1] = 1; lg.setAttribute('position', new THREE.BufferAttribute(la, 3).setUsage(THREE.DynamicDrawUsage)); lg.setAttribute('aE', new THREE.BufferAttribute(e, 1)); } const lines = new THREE.LineSegments(lg, lm), L0 = Array.from({ length: LN }, () => [Math.random() * 6.283, 2.2 + Math.random() * 6, -Math.random() * 60]); lines.frustumCulled = false; lines.renderOrder = 9; scene.add(lines);

  function craft(a, dt, now) {
    const { c, k, st } = a, out = c.wreck > 0; if (out !== a.gone) { a.gone = out; if (out) a.tail.clear(); } const blink = c.safe > 0 && Math.floor(t * 14) % 2 === 0; k.g.visible = !out; a.glow.visible = !out; if (out) { if (a.who && !a.mine) a.who.char.root.visible = false; return; }
    const vf = Math.min(1.3, c.v / 200), b = (c.boosting ? 1 : 0) + (c.pad > 0 || c.kick > 0 ? 0.7 : 0); a.boost += (Math.min(1.3, b) - a.boost) * Math.min(1, dt * 7); const dr = clamp(c.drift, 0, 1);
    a.roll += ((-c.steer * (0.42 + 0.3 * dr) * (0.35 + 0.65 * vf)) - a.roll) * Math.min(1, dt * 7); a.pitch += (clamp(-Math.atan2(c.vy, Math.max(40, c.v)) * 0.85, -0.6, 0.6) - 0.05 * a.boost - a.pitch) * Math.min(1, dt * 8); a.slip += ((c.rate || 0) * 0.13 * (1 + dr) - a.slip) * Math.min(1, dt * 6);
    st.v = vf; st.boost = Math.min(1, a.boost); st.steer = c.steer; st.drift = dr; const near = v1.set(c.x, c.y, c.z).distanceToSquared(camera.position) < 420 * 420; k.g.position.set(c.x, c.y + Math.sin(t * 2.3 + c.k) * 0.06, c.z); k.g.rotation.set(a.pitch, c.yaw + a.slip, a.roll); if (near) k.update(dt, st); k.g.scale.setScalar(blink ? 0.001 : 1);
    a.FU.uK.value = clamp(0.12 + 0.5 * vf + 0.55 * a.boost, 0, 1.25) * (c.hot > 0 ? 0.15 : 1);
    const h = C.groundAt(c.s, c.w); a.glow.position.set(c.x, h + 0.32, c.z); a.glow.scale.set(7.5, 1, 7.5); a.GU.uK.value = 0.5 / (1 + Math.max(0, c.y - h - 2) * 0.25);
    k.g.updateMatrixWorld(); v1.set(0, 0, 0); for (const q of k.tails) v1.add(q.p); v1.multiplyScalar(1 / k.tails.length); k.body.localToWorld(v1); a.tail.update(dt, v1, 0.16 + 0.6 * a.boost + 0.2 * vf, 0.3 + 0.26 * a.boost);
    // the sand, or the sea, behind it
    if (near && c.up < 2.5 && c.v > 40) { a.dust += dt * c.v * 0.16; const n = Math.min(4, Math.floor(a.dust)); a.dust -= n; if (n) { if (C.wetAt(c.s, c.w)) sparks.spray(c.x - Math.sin(c.yaw) * 2, h + 0.3, c.z - Math.cos(c.yaw) * 2, c.vx, c.vz, n * 2); else sparks.dust(c.x - Math.sin(c.yaw) * 2.5, h + 0.2, c.z - Math.cos(c.yaw) * 2.5, c.vx, c.vz, n, DUST, 1.7); } }
    if (near && dr > 0.25 && !c.air) { const hue = c.drift > 2 ? 0xff7ad0 : c.drift > 1.2 ? 0xffc46b : 0x8ff7e6, s = Math.sign(c.steer); if (Math.random() < dt * 55) sparks.sparks(c.x + Math.cos(c.yaw) * 1.3 * s, h + 0.7, c.z - Math.sin(c.yaw) * 1.3 * s, { x: c.vx, y: 2, z: c.vz }, 2, hue, 0.35); }
    if (c.hot > 0 && Math.random() < dt * 26) sparks.dust(c.x, c.y + 0.6, c.z, c.vx, c.vz, 1, 0x3a3048, 1.6, 9); if (c.hull < c.g.hull * 0.3 && Math.random() < dt * 12) sparks.sparks(c.x, c.y + 0.4, c.z, { x: c.vx, y: 3, z: c.vz }, 2, 0xff8a5c, 0.4);
    if (a.who) { a.who.char.lite?.(!(a.mine && c.done && !film)); // (the lighter figure, while one flies by: it was two fifths of all that is drawn; whole again for the turn round you at the end)
      const d2 = v1.set(c.x, c.y, c.z).distanceToSquared(camera.position); a.close = a.mine || d2 < (a.close ? 62 * 62 : 52 * 52); const seen = riders.sit(a.who, k.chair, scene, dt, now, c.steer, a.close && !blink); if (k.rider) k.rider.visible = !seen; }
  }
  /** the eye */
  function eye(dt, now) {
    const c = me.c, vf = Math.min(1.2, c.v / 200), grid = race.phase === 'grid' ? -race.t : 0;
    const head = c.v > 15 ? Math.atan2(c.vx, c.vz) : c.yaw, yaw = c.yaw + wrap(head - c.yaw) * 0.5; cam.yaw = wrap(cam.yaw + wrap(yaw - cam.yaw) * (1 - Math.exp(-dt * 7.5))); cam.shake = Math.max(0, cam.shake - dt * 2.4); cam.kick += ((c.boosting || c.kick > 0 || c.pad > 0 ? 1 : 0) - cam.kick) * Math.min(1, dt * 4);
    if (c.wreck > 0) { cam.roll *= 0.95; place(c.x, c.y, c.z, dt, 12, 5.5, 0); return; }
    if (c.done || race.over) { // home: round it once, slowly
      done += dt; const a = cam.yaw + Math.PI + done * 0.45, r = 9 + Math.min(4, done); const px = c.x + Math.sin(a) * r, pz = c.z + Math.cos(a) * r, py = Math.max(c.y + 1.6 + Math.min(2, done * 0.5), C.groundAt(c.s, c.w) + 1.5); const e = 1 - Math.exp(-dt * 6); if (done < dt * 1.5) { cam.x = camera.position.x; cam.y = camera.position.y; cam.z = camera.position.z; } cam.x += c.vx * dt + (px - cam.x) * e; cam.y += (py - cam.y) * e; cam.z += c.vz * dt + (pz - cam.z) * e; camera.position.set(cam.x, cam.y, cam.z); camera.up.set(0, 1, 0); camera.lookAt(c.x, c.y + 0.9, c.z); fov(dt, 50); return;
    }
    if (grid > 0.9) { // along the grid, over the heads of the crew, and round behind you
      const u = 1 - clamp((grid - 0.9) / 3.3, 0, 1), k = ease(u), s = mix(34, -13, k) + me.c.s - (me.c.s > C.len / 2 ? C.len : 0), side = Math.cos(u * 3.1) * mix(15, 1, k), q = C.place(s, side, AT); camera.position.set(q.x, C.groundAt(s, side) + mix(2.2, 5.4, Math.sin(k * 2.4)), q.z); camera.up.set(0, 1, 0); v1.set(c.x, c.y + 1.1, c.z); C.place(s + 30, 0, AT); v2.set(AT.x, C.groundAt(s + 30, 0) + 5, AT.z); v1.lerp(v2, ease((u - 0.72) / 0.28) * 0.55); camera.lookAt(v1); fov(dt, mix(44, 60, k)); cam.yaw = c.yaw; cam.set = false; return;
    }
    const dist = 6.7 + 2.1 * vf + 1.7 * cam.kick, hgt = 2.55 + 0.45 * vf; place(c.x, c.y, c.z, dt, dist, hgt, vf); void now;
  }
  function place(x, y, z, dt, dist, hgt, vf) {
    const c = me.c; let px = x - Math.sin(cam.yaw) * dist, pz = z - Math.cos(cam.yaw) * dist; cam.i = c.i; C.locate(px, pz, c.i, AT); const l = C.left(AT.i, AT.f) - 1.2, r = -C.right(AT.i, AT.f) + 1.2, q = clamp(AT.w, r, l) - AT.w; px += AT.nx * q; pz += AT.nz * q; const g = C.groundAt(AT.s, clamp(AT.w, r, l)), py = Math.max(y + hgt, g + 1.5);
    if (!cam.set) { cam.set = true; cam.y = py; cam.ex = camera.position.x - px; cam.ey = camera.position.y - py; cam.ez = camera.position.z - pz; cam.blend = 1; } cam.blend = Math.max(0, (cam.blend || 0) - dt * 1.3); const b = ease(cam.blend);
    cam.y += (py - cam.y) * (1 - Math.exp(-dt * (py > cam.y ? 15 : 9))); const sh = cam.shake * 0.5 + cam.kick * 0.035 + 0.012 * vf, n1 = Math.sin(t * 61) * Math.sin(t * 37 + 1), n2 = Math.sin(t * 53 + 2) * Math.sin(t * 41); cam.y = Math.max(cam.y, g + 1.2);
    camera.position.set(px + cam.ex * b + n1 * sh, cam.y + cam.ey * b + n2 * sh, pz + cam.ez * b + n2 * sh); cam.roll += (c.steer * 0.085 * vf - cam.roll) * Math.min(1, dt * 4); const sx = Math.cos(cam.yaw), sz = -Math.sin(cam.yaw); camera.up.set(-sx * cam.roll, 1, -sz * cam.roll).normalize();
    v1.set(x + Math.sin(cam.yaw) * 13, y + 1.5 + clamp(c.vy * 0.05, -1.4, 1.4), z + Math.cos(cam.yaw) * 13); camera.lookAt(v1); fov(dt, 60 + 15 * vf + 11 * cam.kick);
  }
  const fov = (dt, to) => { const wide = camera.aspect < 1.5 ? 6 : 0; cam.fov += (to + wide - cam.fov) * (1 - Math.exp(-dt * 4)); if (Math.abs(camera.fov - cam.fov) > 0.01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); } };
  function air(dt) { const k = clamp((me.c.v - 165) / 80, 0, 1) * 0.35 + cam.kick * 0.4, on = k > 0.02 && !film && !me.c.done && me.c.wreck <= 0; lines.visible = on; if (!on) return; lm.uniforms.uK.value = k; for (let i = 0; i < LN; i++) { const q = L0[i]; q[2] += dt * (110 + me.c.v * 0.5); if (q[2] > -1.5) { q[2] = -45 - Math.random() * 20; q[0] = Math.random() * 6.283; q[1] = 2.4 + Math.random() * 6; } const x = Math.cos(q[0]) * q[1] * 1.4, y = Math.sin(q[0]) * q[1], j = i * 6, e = 2.5 + 5 * cam.kick; la[j] = la[j + 3] = x; la[j + 1] = la[j + 4] = y; la[j + 2] = q[2]; la[j + 5] = q[2] - e; } lg.attributes.position.needsUpdate = true; }

  camera.near = 0.4; camera.far = w.view; camera.zoom = 1; camera.updateProjectionMatrix();
  return {
    all, me, track, sparks, cam, race,
    /** what has just happened, as it is seen */
    event(e) {
      const a = e.c && all[e.c.k], c = e.c; if (!a) return; const v = { x: c.vx, y: c.vy, z: c.vz }, hue = c.ship.hue[0]; const mine = a === me;
      if (e.what === 'wall') { const s = Math.sign(c.w); sparks.sparks(c.x + c.nx * s * 1.4, c.y, c.z + c.nz * s * 1.4, v, Math.min(30, 8 + e.k * 0.4), 0xffe0a8, 1); if (mine) cam.shake = Math.max(cam.shake, Math.min(0.9, e.k / 70)); }
      else if (e.what === 'rock' || e.what === 'stem') { sparks.sparks(c.x, c.y + 0.5, c.z, v, 26, e.what === 'rock' ? 0xffc08a : 0x9dffcf, 1.3); if (e.what === 'stem') sparks.spores(c.x, c.y + 3, c.z, v); if (mine) cam.shake = Math.min(1.4, 0.4 + e.k / 80); }
      else if (e.what === 'struck') { sparks.sparks(c.x, c.y, c.z, v, 32, 0xffd0a0, 1.5); if (mine) cam.shake = Math.max(cam.shake, 1.2); } else if (e.what === 'mire') { sparks.boom(c.x, c.y - 1, c.z, { x: v.x * 0.2, y: 4, z: v.z * 0.2 }, MIRED, MIRED); sparks.dust(c.x, c.y - 1, c.z, c.vx * 0.2, c.vz * 0.2, 18, MIRED, 3, 8); if (mine) cam.shake = Math.max(cam.shake, 0.9); } else if (e.what === 'skim') sparks.sparks(c.x, c.y - 1, c.z, v, 26, MIRED, 1.2);
      else if (e.what === 'jet') { sparks.sparks(c.x, c.y, c.z, v, 34, 0xff8a2c, 1.5); sparks.dust(c.x, c.y, c.z, c.vx, c.vz, 10, DUST, 3, 9); if (mine) cam.shake = Math.max(cam.shake, 1.1); }
      else if (e.what === 'spring') sparks.spores(c.x, c.y + 2, c.z, v); else if (e.what === 'wreck') { sparks.boom(c.x, c.y, c.z, v, hue, 0xfff0c8); if (mine) cam.shake = 1.6; } else if (e.what === 'knock') { sparks.sparks((c.x + me.c.x) / 2, c.y, (c.z + me.c.z) / 2, v, 14, 0xffffff, 0.8); cam.shake = Math.max(cam.shake, 0.3); }
      else if (e.what === 'cell') sparks.cell(c.x, c.y + 0.4, c.z, v, 0x9fe8ff); else if (e.what === 'pad' || e.what === 'turbo' || e.what === 'pulse') sparks.sparks(c.x, c.y, c.z, v, 12, hue, 0.6); else if (e.what === 'land' && mine) { cam.shake = Math.max(cam.shake, 0.22); sparks.dust(c.x, c.y - 1.2, c.z, c.vx, c.vz, 12, DUST, 2.4, 7); }
    },
    update(dt, now) {
      t += dt; kit.T.value += dt; for (const a of all) craft(a, dt, now); if (film) film(dt, camera); else eye(dt, now); camera.updateMatrixWorld(); air(dt); if (lines.visible) { lines.position.set(0, 0, 0); } sparks.update(dt, renderer.domElement.height); track.update(dt, me.c, me.c.took, race.phase === 'grid' ? -race.t : null, race.t);
      const f = me.c, ahead = film ? 0 : 0.45; w.update(dt, now, f.x + f.vx * ahead, f.y, f.z + f.vz * ahead, camera, 0, 0, false, 1);
    },
    /** an eye of somebody else's: fn(dt, camera), or null */
    set film(fn) { film = fn; if (fn) hero && (hero.root.visible = false); }, set mode(m) { mode = m; },
    /** how high over the head of craft c is on the screen: into out {x, y (px), show, d} */
    tag(c, out, W, H) { v3.set(c.x, c.y + 2.6, c.z); out.d = v3.distanceTo(camera.position); v3.project(camera); out.show = v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.1 && c.wreck <= 0; out.x = ((v3.x + 1) / 2) * W; out.y = ((1 - v3.y) / 2) * H; return out; },
    dispose() { void mode; for (const a of all) { scene.remove(a.k.g, a.glow); a.tail.dispose(); a.k.dispose(); } scene.remove(lines); sparks.dispose(); track.dispose(); if (riders) riders.up(); for (const o of trash) o.dispose(); if (hero) hero.root.visible = true; camera.fov = old.fov; camera.zoom = old.zoom; camera.near = old.near; camera.far = old.far; camera.up.set(0, 1, 0); camera.updateProjectionMatrix(); },
  };
}
