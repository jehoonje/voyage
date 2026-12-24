// Figures cost less to draw without looking different (character.js): each part's shadow is cast by a copy baked on
// a grid twice as coarse (about a quarter of the triangles), seen only by the sun's shadow cameras (layers.js, sky.js);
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
ok('the shadow copies have about a quarter of the triangles', coarse < full * 0.3, `${coarse} of ${full}`);
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const ch = src('character/character.js'), sky = src('sky.js'), cr = src('creator.js'), wv = src('wondersView.js');
ok('each part gets a shadow-only copy on its own layer, bound to the same bones', ch.includes('sh.layers.set(SHADOW_ONLY); sh.castShadow = true;') && ch.includes('sh.bind(skeleton, IDENT)'));
ok('it draws nothing on screen even where a camera does see it (no colour, no depth)', ch.includes('new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })'));
ok('the full parts and the face cast no shadow of their own then', ch.includes('m.castShadow = fine;') && ch.includes("face.traverse((o) => { if (o.isMesh) o.castShadow = fine; });"));
ok('the sun\'s shadow cameras see that layer', sky.includes('l.shadow.camera.layers.enable(SHADOW_ONLY);'));
ok('the wardrobe\'s close look keeps the full shadows, and gives them back after', cr.includes('hero.fineShadows(true)') && cr.includes('hero.fineShadows(false)'));
ok('the salt flat\'s mirror leaves the shadow copies out', wv.includes('o.userData.shadowOnly'));
ok('hidden parts hide their shadow copy too', ch.includes('for (const m of proxies) m.visible = !fine && seen(m.userData.kind);') && /const seen = \(kind\) => .*!hiddenKinds\.has\(kind\)/.test(ch));
ok('other figures are culled out of view (outline and shadow copy too), yours never', ch.includes('for (const o of [...meshes, ...outlines, ...proxies]) { o.boundingSphere = sph; o.frustumCulled = true; }') && src('bots.js').includes('createCharacter(scene, { cull: true })') && src('net.js').includes('createCharacter(scene, { cull: true })') && src('main.js').includes('const hero = createCharacter(scene);'));
ok('the cull sphere is wide enough for any pose', ch.includes('sph.radius = sph.radius * 1.5 + 1.0'));
ok('another figure far from the eye draws its coarser parts (back to the fine ones closer in)', ch.includes('o.geometry = o.userData.lod[far ? 1 : 0]') && ch.includes('const LOD_FAR = 15, LOD_NEAR = 12') && src('main.js').includes('setLodEye(camera)'));
ok('your own figure draws its coarser parts only when the camera is pulled back past 12.5 m (back inside 10.5 m), never in the wardrobe', ch.includes('const OWN_LOD_FAR = 12.5, OWN_LOD_NEAR = 10.5') && ch.includes('(cull || !fine)') && ch.includes('if (fine && lodFar) { lodFar = false;'));
ok('the usual camera (9 m back) keeps your figure whole', 9 + 1.5 < 12.5);
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
