// A boat's water under way, from boat-water.glb (tools/boatwater.blend.py):
//   - the bow wave: a sheet of water peeled up off each shoulder, rising and curling out as it runs aft, its torn
//     lip flowing (the texture runs aft along it), taller and wider the faster the boat goes
//   - the stern wash: white water boiling up over the prop behind the transom
//   - spray: bursts torn off the bow wave's lip, flown as streaked cards that face the eye and lie along their flight
//   - foam left on the water: a churned lane behind and the V's two arms spreading out, laid as ribbons of lace
//     that widen and thin away
// Boats (raft.js) call emit() every frame they move; update() runs every frame.
import * as THREE from 'three';
import { WATER_LEVEL } from './world.js';

const CARDS = 90, TRAIL_N = 70, STEP = 0.55;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a);

/** Lambert (so it takes the day's light and the fog) with a per-instance alpha */
function withInstanceAlpha(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aAlpha;\nvarying float vIA;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvIA = aAlpha;');
    sh.fragmentShader = 'varying float vIA;\n' + sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= vIA;');
  };
  return mat;
}

export function createWake(scene, models) {
  let T = null;
  /** the file's shapes and textures, once it is in */
  function grab() {
    if (T || !models) return T;
    const g = models.make('boatWater', { raw: true });
    if (!g) return null;
    const by = {};
    g.traverse((o) => { if (o.isMesh) by[o.name] = o; });
    if (!by.bow_sheet || !by.stern_wash || !by.tex_spray || !by.tex_trail) return null;
    const look = (map, extra = {}) => new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveIntensity: 0.22, emissiveMap: map,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, ...extra });
    const sheetMap = by.bow_sheet.material.map, washMap = by.stern_wash.material.map;
    for (const m of [sheetMap, washMap, by.tex_trail.material.map]) { m.wrapS = m.wrapT = THREE.RepeatWrapping; m.needsUpdate = true; }
    T = {
      sheetGeo: by.bow_sheet.geometry, washGeo: by.stern_wash.geometry,
      sheetMat: look(sheetMap, { vertexColors: true }), washMat: look(washMap, { vertexColors: true }),
      sheetMap, washMap, sprayMap: by.tex_spray.material.map, trailMap: by.tex_trail.material.map,
      cardGeo: by.tex_spray.geometry,
    };
    // spray cards: one draw for all of them
    const geo = T.cardGeo.clone();
    geo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(cardA, 1).setUsage(THREE.DynamicDrawUsage));
    cards = new THREE.InstancedMesh(geo, withInstanceAlpha(look(T.sprayMap, { emissiveIntensity: 0.3 })), CARDS);
    cards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    cards.frustumCulled = false; cards.renderOrder = 4;
    cards.onBeforeRender = (r, s, cam) => orientCards(cam);
    for (let i = 0; i < CARDS; i++) cards.setMatrixAt(i, ZERO);
    scene.add(cards);
    // the foam on the water is painted (wakeMap.js): plain white by its alpha, piled up where trails cross
    const paintLook = (map, extra = {}) => new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...extra });
    T.trailMat = paintLook(T.trailMap, { vertexColors: true });
    T.washPaint = paintLook(T.washMap);
    T.washQuad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5); // its near edge at the transom
    return T;
  }

  /* ---------- spray cards ---------- */
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const cardA = new Float32Array(CARDS);
  const cd = Array.from({ length: CARDS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, s: 1, a: 1 }));
  let cards = null, nextCard = 0;
  function spray(x, y, z, vx, vy, vz, size, life, a) {
    const c = cd[nextCard]; nextCard = (nextCard + 1) % CARDS;
    c.p.set(x, y, z); c.v.set(vx, vy, vz); c.life = c.max = life; c.s = size; c.a = a;
  }
  const f = new THREE.Vector3(), d = new THREE.Vector3(), ax = new THREE.Vector3(), bx = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), m4 = new THREE.Matrix4();
  /** each card faces the eye, its streaks (drawn from its corner up its diagonal) laid along its flight */
  function orientCards(cam) {
    for (let i = 0; i < CARDS; i++) {
      const c = cd[i];
      if (c.life <= 0) { cardA[i] = 0; cards.setMatrixAt(i, ZERO); continue; }
      f.subVectors(c.p, cam.position).normalize();
      d.copy(c.v); if (d.lengthSq() < 1e-6) d.set(0, 1, 0); d.normalize();
      ax.copy(d).addScaledVector(f, -d.dot(f)); if (ax.lengthSq() < 1e-6) ax.set(0, 1, 0); ax.normalize();
      bx.crossVectors(f, ax).normalize();
      if (bx.y < 0) bx.negate();
      const age = 1 - c.life / c.max, s = c.s * (0.7 + age * 0.9);
      X.copy(ax).sub(bx).multiplyScalar(s * Math.SQRT1_2); Y.copy(ax).add(bx).multiplyScalar(s * Math.SQRT1_2);
      m4.makeBasis(X, Y, f); m4.setPosition(c.p);
      cards.setMatrixAt(i, m4);
      cardA[i] = c.a * Math.min(1, age * 10) * (1 - age) ** 1.4;
    }
    cards.instanceMatrix.needsUpdate = true; cards.geometry.attributes.aAlpha.needsUpdate = true;
  }

  /* ---------- foam ribbons on the water ---------- */
  function makeTrail() {
    const pos = new Float32Array(TRAIL_N * 2 * 3), uv = new Float32Array(TRAIL_N * 2 * 2), col = new Float32Array(TRAIL_N * 2 * 4).fill(1);
    const idx = [];
    for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
    const nrm = new Float32Array(TRAIL_N * 2 * 3); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setIndex(idx); geo.setDrawRange(0, 0);
    const mesh = new THREE.Mesh(geo, T.trailMat); mesh.frustumCulled = false;
    paintScene.add(mesh);
    return { mesh, pts: [] }; // pts: newest first { x, z, vx, vz, w, grow, age, life, a, u }
  }
  function drawTrail(t) {
    const pts = t.pts, n = Math.min(pts.length, TRAIL_N), geo = t.mesh.geometry;
    const P = geo.attributes.position.array, U = geo.attributes.uv.array, C = geo.attributes.color.array;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[Math.max(0, i - 1)], r = pts[Math.min(n - 1, i + 1)];
      let tx = q.x - r.x, tz = q.z - r.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const w = p.w * (1 + p.age * p.grow) * 0.5;
      const k = i * 2;
      P[k * 3] = p.x - tz * w; P[k * 3 + 1] = 0; P[k * 3 + 2] = p.z + tx * w;
      P[k * 3 + 3] = p.x + tz * w; P[k * 3 + 4] = 0; P[k * 3 + 5] = p.z - tx * w;
      U[k * 2] = p.u; U[k * 2 + 1] = 0; U[k * 2 + 2] = p.u; U[k * 2 + 3] = 1;
      const age = p.age / p.life;
      const a = p.a * Math.min(1, p.age * 3) * (1 - age) ** 1.6 * (i === n - 1 ? 0 : 1);
      C[k * 4 + 3] = a; C[k * 4 + 7] = a;
    }
    geo.setDrawRange(0, Math.max(0, n - 1) * 6);
    geo.attributes.position.needsUpdate = geo.attributes.uv.needsUpdate = geo.attributes.color.needsUpdate = true;
  }

  /* ---------- the foam on the water: every trail drawn from above into one map round the hero, and that map laid
     on the water as one flat sheet (no ribbons standing apart, crossings blend, nothing flickers on the sea) ---------- */
  const paintScene = new THREE.Scene();
  const SPAN = 140, RES = 1024;
  let rt = null, surface = null;
  const top = new THREE.OrthographicCamera(-SPAN / 2, SPAN / 2, SPAN / 2, -SPAN / 2, 0.1, 100);
  top.up.set(0, 0, -1);

  /* ---------- one rig per boat ---------- */
  const rigs = new Map();
  function rig(key) {
    let R = rigs.get(key);
    if (R) return R;
    if (!grab()) return null;
    const g = new THREE.Group();
    const sheet = T.sheetMat.clone(), wash = T.washMat.clone();
    const mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 3; g.add(m); return m; };
    const pm = T.washPaint.clone(), foot = new THREE.Mesh(T.washQuad, pm); foot.frustumCulled = false; paintScene.add(foot);
    R = { g, foot, bowR: mk(T.sheetGeo, sheet), bowL: mk(T.sheetGeo, sheet), stern: mk(T.washGeo, wash), mats: [sheet, wash, pm],
      k: 0, seen: 0, sp: 0, dist: 0, fd: 0, trails: [makeTrail(), makeTrail(), makeTrail()], idle: 0 };
    scene.add(g); rigs.set(key, R);
    return R;
  }
  function drop(key, R) {
    scene.remove(R.g); paintScene.remove(R.foot); R.mats.forEach((m) => m.dispose());
    for (const t of R.trails) { scene.remove(t.mesh); t.mesh.geometry.dispose(); }
    rigs.delete(key);
  }

  return {
    /** b: { x, z, hdg, speed, halfL, halfW, top (its full speed), turn, motor } */
    emit(b, dt, key = b) {
      const R = rig(key);
      if (!R || dt <= 0) return;
      R.seen = 0;
      const v = Math.max(0, b.speed), want = ss(0.8, b.top * 0.85, v);
      R.k += (want - R.k) * Math.min(1, dt * 2.5);
      const k = R.k, hm = b.motor ? 1 : 0.42;
      const s = Math.sin(b.hdg), c = Math.cos(b.hdg), rx = c, rz = -s;
      R.g.position.set(b.x, WATER_LEVEL, b.z); R.g.rotation.set(0, b.hdg, 0);
      // the bow wave off each shoulder, and the wash behind
      const sx = 0.3 + 0.35 * k, sy = (0.1 + 0.6 * k) * hm, sz = (b.halfL / 2.6) * (0.5 + 0.35 * k); // (hugging the hull: a low peeled-back wave, not wings)
      R.bowR.position.set(b.halfW * 1.04, 0, b.halfL * 0.7); R.bowR.scale.set(sx, sy, sz);
      R.bowL.position.set(-b.halfW * 1.04, 0, b.halfL * 0.7); R.bowL.scale.set(-sx, sy, sz);
      // only the boil right at the transom stands up; the white water it spreads into is painted on the sea
      R.stern.position.set(0, 0, -b.halfL * 0.96); R.stern.scale.set(b.halfW / 0.95 * 0.8, k * (b.motor ? 0.8 : 0.2), 0.18 + 0.22 * k);
      const op = ss(0.03, 0.25, k);
      R.mats[0].opacity = op * 0.95; R.mats[1].opacity = op * (b.motor ? 0.9 : 0.5);
      R.g.visible = op > 0.01;
      const back = -b.halfL * 0.95;
      R.foot.position.set(b.x + s * back, 0, b.z + c * back); R.foot.rotation.set(0, b.hdg, 0);
      R.foot.scale.set(b.halfW * (1.5 + 0.9 * k), 1, (b.motor ? 5 : 2.5) * (0.4 + 0.8 * k));
      R.mats[2].opacity = op * (b.motor ? 0.95 : 0.5); R.foot.visible = op > 0.01;
      // spray torn off the lip, more on the outside of a turn
      if (k > 0.25) {
        R.sp += dt * 26 * (k - 0.25) * hm;
        while (R.sp >= 1) {
          R.sp -= 1;
          const side = Math.random() < 0.5 ? -1 : 1, outer = 1 + Math.max(0, -side * (b.turn || 0)) * 0.8;
          const u = rnd(0.15, 0.55), along = b.halfL * 0.7 - 3.0 * u * sz, across = side * (b.halfW * 1.04 + 0.9 * sx * (0.4 + u));
          const px = b.x + s * along + rx * across, pz = b.z + c * along + rz * across, py = WATER_LEVEL + 0.55 * sy;
          const out = rnd(1.2, 3.0) * k * outer, up = rnd(0.8, 2.4) * k, fw = v * rnd(0.05, 0.2);
          spray(px, py, pz, rx * side * out + s * fw, up, rz * side * out + c * fw, rnd(0.45, 1.0) * (0.5 + 0.6 * k) * hm, rnd(0.45, 0.8), rnd(0.35, 0.7));
        }
      }
      // foam laid on the water as the boat runs: the lane behind, the two arms from the shoulders
      R.dist += v * dt; R.fd += v * dt;
      if (R.fd >= Math.max(STEP, v * 0.09) && k > 0.05) {
        R.fd = 0;
        const life = (b.motor ? 6 : 4) * (0.6 + 0.5 * k), u = R.dist / 4;
        const back = -b.halfL * 1.05, armZ = b.halfL * 0.2;
        const push = (t, x, z, vx, vz, w, grow, a, dec) => { t.pts.unshift({ x, z, vx, vz, w, grow, age: 0, life, a, u, dec }); if (t.pts.length > TRAIL_N) t.pts.length = TRAIL_N; };
        // the lane: churned white straight behind, spreading and settling
        push(R.trails[0], b.x + s * back, b.z + c * back, 0, 0, b.halfW * 1.8 * (0.5 + 0.6 * k), 0.3, 0.9 * Math.min(1, k * 1.6) * hm, 0);
        // the arms: thin broken crests leaving the shoulders, running out sideways at a steady pace, so they lie in
        // a V at ~19.5° to the track whatever the speed (the Kelvin wake)
        for (const [t, side] of [[R.trails[1], -1], [R.trails[2], 1]]) {
          const across = side * b.halfW * 1.0;
          const out = v * 0.354;
          push(t, b.x + s * armZ + rx * across, b.z + c * armZ + rz * across, rx * side * out, rz * side * out, 0.35 + 0.45 * k, 0.5, 0.7 * k * hm, 1);
        }
      }
    },

    /** draw the foam into its map (before the frame is drawn); cx, cz: where the hero is */
    paint(renderer, cx, cz) {
      const live = [...rigs.values()].some((R) => R.foot.visible || R.trails.some((t) => t.pts.length));
      if (!live) { if (surface) surface.visible = false; return; }
      if (!rt) {
        rt = new THREE.WebGLRenderTarget(RES, RES, { depthBuffer: false });
        surface = new THREE.Mesh(new THREE.PlaneGeometry(SPAN, SPAN).rotateX(-Math.PI / 2),
          new THREE.MeshLambertMaterial({ color: 0xf2f8ff, emissive: 0xffffff, emissiveIntensity: 0.18, alphaMap: rt.texture, transparent: true, depthWrite: false }));
        surface.frustumCulled = false; surface.renderOrder = 2; scene.add(surface);
      }
      const px = SPAN / RES; cx = Math.round(cx / px) * px; cz = Math.round(cz / px) * px; // (whole texels: no crawl)
      top.position.set(cx, 50, cz); top.lookAt(cx, 0, cz); top.updateMatrixWorld();
      const was = renderer.getRenderTarget(), clr = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false);
      renderer.render(paintScene, top);
      renderer.setRenderTarget(was); renderer.setClearColor(clr, ca);
      surface.position.set(cx, WATER_LEVEL + 0.025, cz); surface.visible = true;
    },

    update(dt) {
      if (!T) return;
      // the water runs aft along the bow wave and the wash
      T.sheetMap.offset.x -= dt * 0.85;
      T.washMap.offset.y += dt * 0.7;
      for (const [key, R] of rigs) {
        R.seen += dt;
        if (R.seen > 0.2) { // no longer under way here (stopped, gone, out of sight): settle
          R.k += (0 - R.k) * Math.min(1, dt * 3);
          const op = ss(0.03, 0.25, R.k); R.mats[0].opacity = op * 0.95; R.mats[1].opacity = op; R.g.visible = op > 0.01;
        }
        let any = false;
        for (const t of R.trails) {
          for (const p of t.pts) {
            p.age += dt;
            const kk = Math.exp(-(p.dec ? 0.08 : 0.5) * dt); p.vx *= kk; p.vz *= kk;
            p.x += p.vx * dt; p.z += p.vz * dt;
          }
          while (t.pts.length && t.pts[t.pts.length - 1].age >= t.pts[t.pts.length - 1].life) t.pts.pop();
          if (t.pts.length) any = true;
          drawTrail(t);
        }
        if (R.seen > 0.2) { R.mats[2].opacity = ss(0.03, 0.25, R.k); R.foot.visible = R.mats[2].opacity > 0.01; }
        R.idle = any || R.g.visible ? 0 : R.idle + dt;
        if (R.idle > 8) drop(key, R);
      }
      for (const c of cd) {
        if (c.life <= 0) continue;
        c.life -= dt;
        c.v.multiplyScalar(Math.exp(-0.9 * dt)); c.v.y -= 9 * dt;
        c.p.addScaledVector(c.v, dt);
      }
    },
  };
}
