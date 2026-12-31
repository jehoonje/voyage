// The little one you take along (데리고 다니는 보물 친구): one of the treasures you have found (list.js), at a time, chosen in the bag. On land it goes after
// you (follow.js); the whale comes to you at the water (shore.js). Only you see it. Its body (tools/pets.blend.py) is
// fetched when it is first wanted, and only its own; it is one thing to draw.
import * as THREE from 'three';
import { gltfLoader } from '../glb.js';
import { PETS } from './list.js';
import { createFollow } from './follow.js';
import { createShore } from './shore.js';
import { createWalker } from './walker.js';
import { createHopper } from './hopper.js';
import { createSwimmer } from './swimmer.js';
import { createBouncer } from './bouncer.js';
import { createCrawler } from './crawler.js';
import { createFloater } from './floater.js';
import { shadeGap, lowShade, notByItself } from '../lowShade.js';
import { ease } from './rig.js';

const RIG = { walk: createWalker, hop: createHopper, swim: createSwimmer, bounce: createBouncer, crawl: createCrawler, float: createFloater };
const SHINE = { value: 0 };
/** a body with a light of its own in it (the star's yellow; its blue blanket only takes a little of it): PETS[k].glow.skin */
const shining = (mat, k) => { if (!(PETS[k].glow && PETS[k].glow.skin)) return mat; const was = mat.onBeforeCompile, key = mat.customProgramCacheKey(); mat.onBeforeCompile = (s, r) => { was.call(mat, s, r); s.uniforms.uShine = SHINE; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uShine;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * uShine * .7 * (.15 + smoothstep(.02, .2, vColor.r - vColor.b));'); }; mat.customProgramCacheKey = () => key + '|shine'; return mat; };
const CLOSE = 0.85; // m from the eye: nearer than this it is not drawn (never a back of a head filling the screen)

const GLOW_VS = `uniform float uPx, uA, uR; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * uR / max(-mv.z, 1.); }`;
const GLOW_FS = `uniform float uA, uW; void main(){ float r = length(gl_PointCoord - .5) * 2.; float g = pow(max(0., 1. - r), 2.6); if (g * uA < .004) discard; gl_FragColor = vec4(mix(vec3(1., .74, .36), vec3(1., .86, .52), uW) * g * uA, 1.); }`;

/**
 * land: { floor(x, z, y), nudge(q), dry(x, z, y), look() }; sea: { depth, surf, splash, blow }; wonder(x, z): something worth its looking at;
 * afloat: { level: the water's height when it is still; is(x, z): is there water to float on; surf } for those that go along on the water; say(what, d): what is heard of it, d m from you;
 * wear(mat, kind): what the game does to a material of its (the light on the sea floor); ready(group): its shaders built early.
 */
export function createPets({ scene, P, camera, land, sea, afloat = null, say = () => {}, wonder = () => null, wear = (m) => m, ready = () => {}, base = '' }) {
  const bodies = new Map(); // kind → { root, mesh, bones, mat, glow } or 'coming'
  let kind = null, body = null, rig = null, brain = null, there = null, here = land, far = null, size = 1, ride = 0, airT = 0, gap = null; const up = new THREE.Vector3(0, 1, 0), lean = new THREE.Vector3();
  const Q = { x: 0, y: 0, z: 0, face: 0, grounded: true, bag: 0 }, onWater = (x, z, y, g) => afloat && here === land && PETS[kind].sink !== undefined && g < afloat.level && y > afloat.level - 1.3 && afloat.is(x, z); // (floats: the water is as good as ground to it)

  function fetch(k) {
    if (bodies.has(k)) return; bodies.set(k, 'coming');
    gltfLoader().load(base + PETS[k].file, (g) => {
      const root = new THREE.Group(), o = g.scene, bones = {}; let mesh = null; o.traverse((m) => { if (m.isBone) bones[m.name] = m; if (m.isSkinnedMesh) mesh = m; }); if (!mesh) return;
      const mat = notByItself(shining(wear(new THREE.MeshLambertMaterial({ vertexColors: true, side: mesh.material.side }), k), k)), shade = lowShade(mesh); mesh.material = mat; mesh.castShadow = mesh.receiveShadow = true;
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, PETS[k].tall * 0.5, 0), Math.max(1.3, PETS[k].tall * 1.6)); // (however it bends)
      root.add(o); root.visible = false; root.userData.walker = true; let glow = null; // (walker: the salt flat's water gives it back, as it does whoever stands there: wondersView.js)
      if (bones.lamp) { const L = PETS[k].glow || {}, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([0, L.y ?? 0.13, L.z ?? 0], 3)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
        glow = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: { uPx: { value: Math.min(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, 2) }, uA: { value: 0 }, uR: { value: 620 * (L.r || 1) }, uW: { value: L.pale || 0 } }, vertexShader: GLOW_VS, fragmentShader: GLOW_FS, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })); // (adds its light and hides nothing: in the salt flat's mirror too)
        glow.renderOrder = 6; bones.lamp.add(glow); }
      bodies.set(k, { root, mesh, bones, mat, glow, shade }); ready(root); if (kind === k) take();
    }, undefined, () => { bodies.delete(k); far = k; });
  }
  /** in the land it is in, with the material that land asks for */
  function dress() {
    let m = body.mat; if (there) { if (!there.mats.has(kind)) there.mats.set(kind, notByItself(shining(there.wear(new THREE.MeshLambertMaterial({ vertexColors: true, side: body.mat.side })), kind))); m = there.mats.get(kind); }
    body.mesh.material = m; const land = there ? there.scene : scene; land.add(body.root); gap = shadeGap(land); up.set(0, 1, 0);
  }
  function take() { // the one chosen, its body in: into the world with it
    const b = bodies.get(kind); if (!b || b === 'coming') return; body = b; dress(); rig = RIG[PETS[kind].how](kind, b.bones);
    brain = PETS[kind].how === 'swim' ? createShore(sea) : createFollow({ floor, nudge: (q) => here.nudge(q), dry: (x, z, y) => here.dry(x, z, y), nap: PETS[kind].nap, wonder: (x, z) => (here === land ? wonder(x, z) : null) });
  }
  /** what it stands on there, coming from the height y */
  function floor(x, z, y) { const g = here.floor(x, z, y); return onWater(x, z, y, g) ? afloat.level : g; }
  function drop() { if (body) { body.root.visible = false; body.root.removeFromParent(); } body = rig = brain = null; }
  const seen = (on) => { if (body) body.root.visible = on; };

  /** the ground's own up under it, for its shadow (lowShade.js): easing over to it, so that the shadow doesn't jump at a step */
  function slope(x, y, z, dt) {
    const e = 0.3, f = (a, b) => { const d = here.floor(x + a, z + b, y + 0.2) - here.floor(x - a, z - b, y + 0.2); return Math.abs(d) < 0.9 ? d / (2 * e) : 0; }; // (more than that is an edge, not a slope)
    return up.lerp(lean.set(-f(e, 0), 1, -f(0, e)).normalize(), ease(12, dt)).normalize();
  }

  /** ctx: { can (on your feet; swim: the same, but for your swimming), afloat (swimming, or a boat under you), dive, rain (0…1), night (0…1), view (the way the camera looks) } */
  function update(dt, ctx) {
    if (!kind) return; if (!body) { if (!bodies.has(kind) && far !== kind) fetch(kind); return; }
    const swims = PETS[kind].how === 'swim';
    if (swims) {
      if (here !== land) { seen(false); return; }
      const w = brain.step(dt, P, { can: ctx.water, view: ctx.view, afloat: ctx.afloat, dive: ctx.dive, boat: ctx.boat }); if (!w.shown) { seen(false); return; }
      body.root.position.set(w.x, w.y, w.z); body.root.rotation.y = w.yaw; rig.update(w, dt); size = 0.35 + 0.65 * w.k; body.shade.set(gap, up);
      if (body.glow) body.glow.material.uniforms.uA.value = 0.75 * ctx.night * w.k;
    } else {
      here.look(); let p = P, can = ctx.can; if (PETS[kind].sink !== undefined && ctx.swim && afloat && here === land && P.y < afloat.level && P.y > afloat.level - 2.2 && afloat.is(P.x, P.z)) { p = Q; Q.x = P.x; Q.y = afloat.level; Q.z = P.z; Q.face = P.face; can = true; } // (you swim: it comes along on top)
      const a = brain.step(dt, p, can, ctx.view); airT = P.grounded ? airT : airT + dt; const thump = P.grounded && airT > 0.3 && !P.swim; if (P.grounded) airT = 0; if (!a.shown) { seen(false); ride = 0; return; }
      const wet = PETS[kind].sink !== undefined && !a.flying && a.y <= (afloat ? afloat.level : 0) + 0.01 && here.floor(a.x, a.z, a.y + 0.2) < a.y - 0.12 && onWater(a.x, a.z, a.y, -1) ? 1 : 0; ride += (wet - ride) * (1 - Math.exp(-7 * dt)); a.wet = wet; a.night = ctx.night; a.jolt = thump && Math.hypot(P.x - a.x, P.z - a.z) < 3 ? 1 : 0;
      a.rain = ctx.rain; a.air = 0; rig.update(a, dt, (x, z) => floor(x, z, a.y + 0.2)); const at = rig.pos || a; body.root.position.set(at.x, at.y + (ride > 0.01 ? ride * (afloat.surf(at.x, at.z) - afloat.level - PETS[kind].sink) : 0), at.z);
      if (rig.event) say(rig.event, Math.hypot(at.x - P.x, at.z - P.z)); if (body.glow) body.glow.material.uniforms.uA.value = SHINE.value = (rig.glow ?? 0.75 * ctx.night) * a.size; body.root.rotation.y = rig.yaw ?? a.yaw; size = a.size;
      const r = body.root.position; body.shade.set(gap, ride > 0.5 ? up.set(0, 1, 0) : slope(r.x, r.y, r.z, dt));
    }
    body.root.scale.setScalar(size * (PETS[kind].size || 1));
    const c = camera.position, y = body.root.position.y + PETS[kind].tall * 0.5; seen(Math.hypot(c.x - body.root.position.x, c.y - y, c.z - body.root.position.z) > (ctx.close || CLOSE));
  }

  return {
    update, get kind() { return kind; }, get body() { return body; }, get brain() { return brain; }, get rig() { return rig; },
    /** this one along from now on (its id, or null: none) */
    be(k) { if (k === kind) return; drop(); kind = k; far = null; if (k) { if (bodies.get(k) && bodies.get(k) !== 'coming') take(); else if (!bodies.has(k)) fetch(k); } },
    /** you are carried off, or gone somewhere it can't come: it is in the bag */
    away() { if (brain) brain.hide(); seen(false); },
    /** everything moved by so much at once (curl/loop.js) */
    shift(dx, dz) { if (brain) brain.shift(dx, dz); if (rig && rig.reset) rig.reset(); },
    /** into another land than home (roll/side.js), and home again (null): { scene, floor, nudge, dry, look, wear } */
    move(to) {
      if (brain) brain.hide(); seen(false); there = to; here = to || land; if (to) to.mats ||= new Map(); if (body) { dress(); if (rig.reset) rig.reset(); }
    },
  };
}
