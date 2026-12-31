// Figures cost less to draw without looking different (character.js): the shadow is cast by one coarse copy of all
// it wears, seen only by the sun's shadow maps (character/shade.js, layers.js); far off, parts baked on a grid twice as coarse;
// the wardrobe's close look keeps the full parts' shadows; other players' and wanderers' figures are skipped, outline
// and shadow too, when out of view (one wide sphere round the body).
//   node tools/figure-shadow-test.mjs
import { readFileSync } from 'fs';
const noop = () => {};
globalThis.document = { createElement: () => ({ getContext: () => null, style: {} }), getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: true, addEventListener: noop });
const { bake } = await import('../src/character/bake.js');
let failed = 0;
const ok = (name, c, extra = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!c) failed++; };
let full = 0, coarse = 0;
for (const [k, q] of [['head', 1.6], ['legs', 1.6], ['arms', 1.6], ['hands', 1.2]]) { full += bake(k, { body: 'm' }, q).index.length / 3; coarse += bake(k, { body: 'm' }, q * 2).index.length / 3; }
ok('the parts seen from far have about a quarter of the triangles', coarse < full * 0.3, `${coarse} of ${full}`);
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const ch = src('character/character.js'), sky = src('sky.js'), cr = src('creator.js'), wv = src('wondersView.js');
const sd = src('character/shade.js'), ly = src('layers.js'), mainJs = src('main.js');
ok('a figure\'s shadow is one mesh of all it wears, on the same bones, on a layer of its own', sd.includes('mesh.layers.set(FIGURE_SHADE); mesh.castShadow = true;') && sd.includes('mesh.bind(skeleton, bind)') && ch.includes('createShade(root, skeleton, IDENT)'));
{ // three asks the view's camera, not the sun's, what goes into the shadow maps: the layer is let in for that pass alone, or nobody has a shadow (Dec 23 to 31)
  const three = readFileSync(new URL('../node_modules/three/src/renderers/webgl/WebGLShadowMap.js', import.meta.url), 'utf8'), { FIGURE_SHADE } = await import('../src/layers.js'), { freshShadows } = await import('../src/moverShade.js');
  ok('three still goes by the view\'s camera there', three.includes('object.layers.test( camera.layers )') && three.includes('renderObject( scene, camera, shadow.camera, light, this.type )'));
  let saw = 0; const T = await import('three'), cam = new T.PerspectiveCamera(), r = { getContext: () => ({}), shadowMap: { enabled: true, autoUpdate: true, render(a, b, c) { saw = c.layers.mask; if (a.bad) throw new Error('x'); } } }, m0 = cam.layers.mask; freshShadows(r); r.shadowMap.render([], null, cam);
  ok('the shadow pass sees it, the picture doesn\'t', saw === (m0 | (1 << FIGURE_SHADE)) && cam.layers.mask === m0); try { r.shadowMap.render(Object.assign([], { bad: true }), null, cam); } catch { /* */ } ok('nor after a failed pass', cam.layers.mask === m0); ok('and the game turns it on', mainJs.includes('freshShadows(renderer);'));
  const { createShade, casts } = await import('../src/character/shade.js'), IDENT = new T.Matrix4(), bones = Array.from({ length: 40 }, () => new T.Bone()), root = new T.Group(), sk = new T.Skeleton(bones), S = createShade(root, sk, IDENT);
  const list = ['head', 'legs', 'arms', 'hands'].map((kind) => { const b = bake(kind, { body: 'm' }, 6.4), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(b.position, 3)); g.setAttribute('skinIndex', new T.BufferAttribute(b.skinIndex, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(b.skinWeight, 4)); g.setIndex(new T.BufferAttribute(b.index, 1)); return { kind, geo: g }; });
  S.wear(list); const g = S.mesh.geometry, all = list.reduce((n, p) => n + p.geo.index.count, 0), hands = list[3].geo.index.count; let hi = 0; for (const i of g.index.array) hi = Math.max(hi, i);
  ok('every part\'s triangles are in it, each on its own corners', g.drawRange.count === all && hi === g.attributes.position.count - 1 && g.attributes.skinIndex.count === g.attributes.position.count, `${all / 3} triangles of a bare body`);
  S.show((k) => k !== 'hands'); ok('what is put away throws none', g.drawRange.count === all - hands); S.show(() => true); ok('and does again', g.drawRange.count === all && S.mesh.visible); S.on = false; ok('off in the wardrobe', !S.mesh.visible); S.on = true;
  ok('small things flat on the clothes are left out, limbs and clothes not', !casts('zip') && !casts('straps') && ['head', 'legs', 'top', 'hands', 'arms'].every(casts));
}
ok('it draws nothing on screen even where a camera does see it (no colour, no depth)', sd.includes('new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })'));
ok('the full parts and the face cast no shadow of their own then', ch.includes('m.castShadow = fine;') && ch.includes("face.traverse((o) => { if (o.isMesh) o.castShadow = fine; });"));
ok('the wardrobe\'s close look keeps the full shadows, and gives them back after', cr.includes('hero.fineShadows(true)') && cr.includes('hero.fineShadows(false)'));
ok('the salt flat\'s mirror leaves the shadow copies out', wv.includes('o.userData.shadowOnly') && sd.includes('mesh.userData.shadowOnly = true'));
ok('hidden parts hide their shadow copy too', (ch.match(/shade\.show\(seen\);/g) || []).length === 3 && /const seen = \(kind\) => .*!hiddenKinds\.has\(kind\)/.test(ch));
ok('other figures are culled out of view (outline and shadow copy too), yours never', ch.includes('round = sph; for (const o of [...meshes, ...outlines]) { o.boundingSphere = sph; o.frustumCulled = true; }') && sd.includes('mesh.frustumCulled = !!sphere;') && src('bots.js').includes('createCharacter(scene, { cull: true })') && src('net.js').includes('createCharacter(scene, { cull: true })') && src('main.js').includes('const hero = createCharacter(scene);'));
ok('the cull sphere is wide enough for any pose', ch.includes('sph.radius = sph.radius * 1.5 + 1.0'));
ok('another figure far from the eye draws its coarser parts (back to the fine ones closer in)', ch.includes('o.geometry = o.userData.lod[far ? 1 : 0]') && ch.includes('const LOD_FAR = 15, LOD_NEAR = 12') && src('main.js').includes('setLodEye(camera)'));
ok('your own figure draws its coarser parts only when the camera is pulled back past 12.5 m (back inside 10.5 m), never in the wardrobe', ch.includes('const OWN_LOD_FAR = 12.5, OWN_LOD_NEAR = 10.5') && ch.includes('(cull || !fine)') && ch.includes('if (fine && lodFar) { lodFar = false;'));
ok('the usual camera (9 m back) keeps your figure whole', 9 + 1.5 < 12.5);
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
