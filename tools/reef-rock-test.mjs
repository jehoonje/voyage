// The ground's rock and the reefs' shape: the sea floor no longer swells smooth as clay — a reef's heart heaves up
// into a lumpy mass of old coral rock (ridged knobs a few metres across) and shows rock, not sand; rocky ground is
// ridged; past 12 m the floor and its walls step down in ledges (terraced). The beaches and the shallows, and the
// whole of the land, keep the height they had (the 1.1.1 apps and the homes stand on it). The land's cliffs and
// steep banks wear a rock texture (from three sides, with its relief) and rock ledges are set into them, on steep
// ground only, the same for everyone, the big ones solid. On the reefs: anemone beds (carpet anemones crowded
// together, cream and gold and coral), no kelp in among the coral; kelp with real blades; the water bluer, paler
// toward the light.
//   node tools/reef-rock-test.mjs
import { readFileSync, statSync } from 'fs';
const noop = () => {};
globalThis.document = { createElement: () => ({ getContext: () => null, style: {} }), getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });

const THREE = await import('three');
const { sample, biome, splat, winterAt } = await import('../src/world.js');
const { reefField, kelpField, anemoneField, REEF_AT, reefDepth } = await import('../src/seaFields.js');
const SF = await import('../src/seaFlora.js');
const { cliffRockSpots, cliffRockGeometry, CLIFF_GRID } = await import('../src/cliffRocks.js');
const S = await import('../src/seaShapes.js');
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const std = (a) => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length); };

// 1. the fields: one place for the ground and the flora both
ok('seaFlora reads the same fields as the ground', SF.reefField === reefField && SF.REEF_AT === REEF_AT && SF.reefDepth === reefDepth);

// 2. the reefs' rock: heaved up, lumpy, showing rock; sand channels smoother
{
  const reefs = [], sands = [];
  for (let r = 60; r < 2400 && (reefs.length < 40 || sands.length < 40); r += 11) for (let a = 0; a < 6.28; a += 0.23) {
    const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r), s = sample(x, z), d = -s.h;
    if (d < 8 || d > 22 || biome(s) !== 'sea') continue;
    const f = reefField(x, z);
    if (f > REEF_AT + 0.16 && reefs.length < 40) reefs.push(s);
    else if (f < REEF_AT - 0.12 && SF.boulderField(x, z) < 0.5 && sands.length < 40) sands.push(s); // (a sand channel, not a boulder field)
  }
  // roughness: the spread of the floor's height over a 12 m patch, after the patch's own slope is taken out
  const rough = (s) => {
    const hs = [], c = s.h, gx = (sample(s.x + 6, s.z).h - sample(s.x - 6, s.z).h) / 12, gz = (sample(s.x, s.z + 6).h - sample(s.x, s.z - 6).h) / 12;
    for (let j = -6; j <= 6; j += 1.5) for (let i = -6; i <= 6; i += 1.5) hs.push(sample(s.x + i, s.z + j).h - c - gx * i - gz * j);
    return std(hs);
  };
  const rr = reefs.map(rough).sort((a, b) => a - b), sr = sands.map(rough).sort((a, b) => a - b);
  const med = (a) => a[a.length >> 1];
  ok('found reef hearts and sand channels to compare', reefs.length >= 20 && sands.length >= 20, `${reefs.length} / ${sands.length}`);
  ok("a reef's heart is lumpy rock: knobs and ridges", med(rr) > 0.45, `median roughness ${med(rr).toFixed(2)} m`);
  ok('...rougher than the sand channels between', med(rr) > med(sr) * 1.6, `${med(rr).toFixed(2)} vs ${med(sr).toFixed(2)} m`);
  const heave = reefs.filter((s) => s.deepen < 0 || true).map((s) => s.seaRock);
  ok("...and shows rock (the ground's rock layer)", heave.filter((v) => v > 0.8).length > reefs.length * 0.8, `${heave.filter((v) => v > 0.8).length} of ${reefs.length}`);
  const o = new Float32Array(4); splat(reefs[0], o, 0);
  ok('the splat weights give it rock', o[2] > 0.8, o.join(' '));
  ok('sand channels stay sand', sands.filter((s) => s.seaRock < 0.3).length > sands.length * 0.6, `${sands.filter((s) => s.seaRock < 0.3).length} of ${sands.length}`);
}

// 3. ledges: out past 12 m the floor steps down (shelves and short falls), not one smooth slope
{
  let shelf = 0, fall = 0, tot = 0;
  for (let x = -3000; x <= 3000; x += 37) for (let z = -3000; z <= 3000; z += 41) {
    const s = sample(x, z), d = -s.h;
    if (d < 16 || d > 60 || biome(s) !== 'sea') continue;
    const g = Math.hypot(sample(x + 1, z).h - sample(x - 1, z).h, sample(x, z + 1).h - sample(x, z - 1).h) / 2;
    tot++; if (g < 0.12) shelf++; else if (g > 0.6) fall++;
  }
  ok('past 12 m: ledges — flat shelves and short steep falls', shelf > tot * 0.15 && fall > tot * 0.1, `${shelf} shelves, ${fall} falls of ${tot}`);
}

// 4. the land and the shallows keep their height
{
  let land = 0, landBad = 0, shallow = 0, shallowBad = 0;
  for (let x = -4000; x <= 4000; x += 61) for (let z = -4000; z <= 4000; z += 59) {
    const s = sample(x, z), old = s.h + s.deepen;
    if (old > -1) { land++; if (s.deepen !== 0 || s.seaRock !== 0) landBad++; }
    else if (old > -2.4) { shallow++; if (Math.abs(s.deepen) > 1e-9) shallowBad++; }
  }
  ok('the land: not one height changed (the 1.1.1 apps, the homes)', landBad === 0 && land > 1000, `${landBad} of ${land}`);
  ok('the shallows as they were', shallowBad === 0 && shallow > 50, `${shallowBad} of ${shallow}`);
  ok('the land\'s height code is untouched by the sea\'s (seaDeepen only where it was under a metre of water)', /const deepen = h < -1 \? seaDeepen\(x, z, h\) : 0;/.test(src('world.js')));
}

// 5. rock ledges on the land's cliffs
{
  const H = (x, z) => sample(x, z).h;
  let all = [], chunks = 0, inWater = 0, flat = 0, winter = 0, snowyBad = 0;
  for (let cx = -14; cx < 14; cx++) for (let cz = -14; cz < 14; cz++) {
    const r = cliffRockSpots(cx, cz, 48, H, sample);
    if (r.length) chunks++;
    for (const o of r) {
      if (o.x < cx * 48 || o.x >= cx * 48 + 48 || o.z < cz * 48 || o.z >= cz * 48 + 48) snowyBad++;
      const h = H(o.x, o.z), g = Math.hypot(H(o.x + 1.5, o.z) - H(o.x - 1.5, o.z), H(o.x, o.z + 1.5) - H(o.x, o.z - 1.5)) / 3;
      if (h < 1.5) inWater++;
      if (g < 0.55) flat++;
      if (winterAt(o.x, o.z) > 0.3) winter++;
    }
    all = all.concat(r);
  }
  ok('rock ledges stand on the land\'s steep ground', all.length > 300 && chunks > 60, `${all.length} in ${chunks} of 784 chunks`);
  ok('...never in the water or on the beach', inWater === 0, `${inWater}`);
  ok('...only where it is steep', flat === 0, `${flat} on gentle ground`);
  ok('...not under winter\'s snow', winter === 0);
  ok('...each inside its own chunk', snowyBad === 0);
  ok('...set into the slope, not standing on it', all.every((o) => o.y < H(o.x, o.z)));
  ok('...a few metres across, the big ones solid', all.every((o) => o.s >= 1.3 && o.s <= 4.6) && all.some((o) => o.solid) && all.every((o) => o.solid === o.s > 1.9));
  const again = cliffRockSpots(3, -4, 48, H, sample), first = cliffRockSpots(3, -4, 48, H, sample);
  ok('...the same for everyone', JSON.stringify(again) === JSON.stringify(first));
  const desert = all.filter((o) => o.tint[0] > o.tint[2] * 1.6);
  ok('...red sandstone in the desert, grey elsewhere', desert.length > 0 && desert.length < all.length, `${desert.length} red of ${all.length}`);
  const g = cliffRockGeometry(0); g.computeBoundingBox();
  const sz = g.boundingBox.getSize(new THREE.Vector3());
  ok('a ledge is a slab: long across the slope, low', sz.x > sz.z && sz.x > sz.y * 1.5 && g.index.count / 3 < 2600, `${sz.x.toFixed(2)}×${sz.y.toFixed(2)}×${sz.z.toFixed(2)}, ${g.index.count / 3} tris`);
  const ch = src('chunks.js');
  ok('the chunks set them in, solid ones among the solids, let go with the plants', /cliffRockSpots\(cx, cz, CHUNK, H, sample\)/.test(ch) && /if \(r\.solid\) solids\.push/.test(ch) && /aFade/.test(ch.slice(ch.indexOf('cliffRockSpots(cx'))));
  ok('...and their program is built ahead (warm)', /the cliff rocks' program too/.test(ch));
  ok('CLIFF_GRID is a whole number of tries to a chunk', 48 % CLIFF_GRID === 0);
}

// 6. the rock texture
{
  const tm = src('terrainMaterial.js');
  const a = statSync(new URL('../public/assets/textures/rock/cliff.jpg', import.meta.url)).size, b = statSync(new URL('../public/assets/textures/rock/cliff_n.jpg', import.meta.url)).size;
  ok('the rock texture and its relief are there (and not heavy)', a > 50e3 && b > 50e3 && a + b < 700e3, `${(a / 1e3).toFixed(0)} + ${(b / 1e3).toFixed(0)} kB`);
  ok('the ground\'s rock wears it from three sides, near by only', /cliffTriplanar\(vWP, vWN, tRockN\)/.test(tm) && /smoothstep\(90\., 200\., vDist\)/.test(tm));
  ok('...its relief bends the light', /normal = normalize\(mix\(normal, normalize\(\(viewMatrix \* vec4\(tRockN, 0\.\)\)\.xyz\), tRockW\)\)/.test(tm));
  ok('...the desert\'s rock keeps its banded colours', /sandstone \* mix\(1\., pl, \.7\)/.test(tm));
  ok('...the sea\'s rock keeps its own colour, crusted lilac and rose', /lilac crust/.test(tm) && /rose/.test(tm));
  ok('the ledge-step artifact is gone (the step eased, not cut)', /\(1\. - smoothstep\(\.93, 1\., ledgeS\)\)/.test(tm));
  ok('how the texture was made is kept (tools/rock-texture.c)', statSync(new URL('./rock-texture.c', import.meta.url)).size > 1000);
}

// 7. on the reef: anemone beds, no kelp among the coral, kelp with blades
{
  const box = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
  const models = { want: noop, ready: true, has: () => true, get: () => ({ parts: [{ geometry: new THREE.BoxGeometry(1, 1, 1), material: new THREE.MeshLambertMaterial() }], box }) };
  const flora = SF.createSeaFlora(new THREE.Scene(), models);
  // a bed: high in both fields, in reef depth
  let bed = null;
  for (let r = 60; r < 2000 && !bed; r += 7) for (let a = 0; a < 6.28 && !bed; a += 0.17) {
    const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r), d = -sample(x, z).h;
    if (d > 4 && d < 14 && anemoneField(x, z) > 0.74 && reefField(x, z) > REEF_AT + 0.08) bed = { x, z };
  }
  const i = Math.floor(bed.x / SF.FLORA_CELL), j = Math.floor(bed.z / SF.FLORA_CELL);
  let mops = 0, kelpIn = 0, mopOut = 0;
  const v = new THREE.Vector3();
  for (let b = j - 2; b <= j + 2; b++) for (let a = i - 2; a <= i + 2; a++) for (const [k, m] of flora.cellItems(a, b)) {
    v.setFromMatrixPosition(m);
    const p = reefField(v.x, v.z);
    if (k === 'mop') { mops++; if (p < REEF_AT - 0.04) mopOut++; }
    if (k === 'kelp' && p > REEF_AT) kelpIn++;
  }
  ok('anemone beds: carpet anemones crowd the reef there', mops > 60, `${mops} round (${bed.x}, ${bed.z})`);
  ok('...only on the reef', mopOut === 0);
  ok('...cream, gold and coral', SF.PALETTES.mop.length >= 5);
  ok('no kelp in among the coral', kelpIn === 0);
  const mop = S.anemoneMop();
  ok('a carpet anemone: a mop of tentacles, light enough to crowd', mop.index.count / 3 < 900 && mop.index.count / 3 > 500, `${mop.index.count / 3} tris`);
  const kelp = S.kelpGeometry();
  const kp = kelp.getAttribute('position');
  let maxOut = 0;
  for (let q = 0; q < kp.count; q++) maxOut = Math.max(maxOut, Math.hypot(kp.getX(q), kp.getZ(q)));
  ok('kelp: a crossed stipe and tapering blades (not flat cards)', kelp.index.count / 3 > 150 && kelp.index.count / 3 < 400 && maxOut < 0.2, `${kelp.index.count / 3} tris, blades out ${maxOut.toFixed(2)}`);
}

// 8. the water's colour
{
  const { waterColor } = await import('../src/underwater.js');
  const c5 = waterColor(5, 1), c30 = waterColor(30, 1);
  ok('the water is blue, not grey-green: blue over green over red, near the top and deep down', c5.b > c5.g && c5.g > c5.r * 3 && c30.b > c30.g && c30.b < c5.b);
  ok('...paler toward the light, a deeper blue looking down (post.js haze)', /vec3\(1\.25, 1\.62, 1\.58\)/.test(src('post.js')));
}

console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
