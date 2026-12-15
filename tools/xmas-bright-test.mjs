// The plaza's Christmas pieces are brighter (src/xmasParty.js LIFT): each material painted lighter and given a little
// light of its own (its own picture, or its colour), once; a lamp's glass keeps the glow it has; the same material
// shared by many copies is lifted once and shared still.
//   node tools/xmas-bright-test.mjs
import * as THREE from 'three';
const { liftMaterial, LIFT } = await import('../src/xmasParty.js');
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const near = (a, b) => Math.abs(a - b) < 1e-6;

const tex = new THREE.Texture();
const painted = new THREE.MeshLambertMaterial({ map: tex, color: 0x806040 });
const a = liftMaterial(painted);
ok('a painted piece is painted lighter', a !== painted && near(a.color.r, painted.color.r * LIFT.color) && near(a.color.b, painted.color.b * LIFT.color));
ok('…and lit from within by its own picture', a.emissiveMap === tex && near(a.emissive.r, LIFT.glow) && near(a.emissive.g, LIFT.glow), `glow ${a.emissive.r.toFixed(2)}`);
ok('…while the file\'s own material is left as it was (other copies elsewhere)', painted.emissive.getHex() === 0 && !painted.emissiveMap && painted.color.getHex() === 0x806040);
ok('the same material is lifted once and shared', liftMaterial(painted) === a);
ok('a lifted one is not lifted again', liftMaterial(a) === a);

const plain = new THREE.MeshLambertMaterial({ color: 0xc03020 });
const b = liftMaterial(plain);
ok('a plain-coloured piece glows in its own colour', near(b.emissive.r, plain.color.r * LIFT.glow) && near(b.emissive.g, plain.color.g * LIFT.glow));

const glass = new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: 0xffe2b0, emissiveIntensity: 2.2 });
const c = liftMaterial(glass);
ok('a lamp\'s glass keeps its own glow', c.emissive.getHex() === 0xffe2b0 && c.emissiveIntensity === 2.2);

const vc = new THREE.MeshLambertMaterial({ vertexColors: true });
const d = liftMaterial(vc);
ok('a piece coloured by vertex (the wreaths) is lighter too', d.color.r > 1 && d.emissive.r > 0 && d.emissive.r < LIFT.glow);

ok('lighter, not blown out: under 1.5× its colour, under 0.6 of its own light', LIFT.color > 1.1 && LIFT.color < 1.5 && LIFT.glow > 0.2 && LIFT.glow < 0.6);
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
