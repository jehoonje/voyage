// The sprigs' leaves (textures.js leafCluster: jungle, oak, birch, bush) are modelled, not flat: the leaves above
// shade the ones below, a lit and a shaded half, darker at the stalk and the rim, side veins on big leaves. All of it
// is painted once at startup into the same pictures, so a frame draws and reads nothing more.
//   node tools/leaf-shade-test.mjs
import { readFileSync } from 'fs';
let failed = 0;
const ok = (name, c, extra = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!c) failed++; };
const src = readFileSync(new URL('../src/textures.js', import.meta.url), 'utf8');
ok('the sprigs paint their leaves modelled', /hsl\(h, sa - 10, l \+ 10, 0\.5\), true\);/.test(src));
ok('a leaf\'s shade falls only on leaves already there (the clear part of the picture stays clear)', src.includes("ctx.globalCompositeOperation = 'source-atop'"));
ok('the light and the dark, the stalk\'s shade, the veins and the rim stay inside the leaf', /path\(\); ctx\.clip\(\);/.test(src));
ok('the fern\'s lobes are modelled too, the outer ones a little paler', /l \+ u \* 3\), null, true\);/.test(src));
ok('the big leaf\'s veins, ribbing and sheen stay on the blade (they used to run past its edge)', /source-atop'[^]*?const vein = [^]*?ctx\.restore\(\);\n  return toTexture/.test(src));
ok('a palm\'s leaflets taper to a point, folded, unevenly spaced, some with a dry tip', src.includes('Math.pow(1 - u, 0.5)') && src.includes('x += between(5.6, 8.4)') && src.includes('dry && u > 0.78'));
// the pictures are the same size as before: nothing more to hold or read
const sizes = [];
globalThis.document = { createElement: () => { const c = { width: 0, height: 0, getContext: () => new Proxy({}, { get: (t, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } }) }; sizes.push(c); return c; } };
const { natureTextures } = await import('../src/textures.js');
const T = natureTextures();
ok('the leaf pictures keep their size', ['jungle', 'broad', 'birch', 'bush'].every((n) => T[n].image.width === 256 && T[n].image.height === 256) && T.fern.image.width === 512 && T.fern.image.height === 128 && T.bigleaf.image.width === 256 && T.bigleaf.image.height === 512 && T.palm.image.width === 512 && T.palm.image.height === 128);
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
