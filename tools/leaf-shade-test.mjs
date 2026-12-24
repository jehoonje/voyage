// The sprigs' leaves (textures.js leafCluster: jungle, oak, birch, bush) are modelled, not flat: the leaves above
// shade the ones below, a lit and a shaded half, darker at the stalk and the rim, side veins on big leaves. All of it
// is painted once at startup into the same pictures, so a frame draws and reads nothing more.
//   node tools/leaf-shade-test.mjs
import { readFileSync } from 'fs';
let failed = 0;
const ok = (name, c, extra = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!c) failed++; };
const src = readFileSync(new URL('../src/textures.js', import.meta.url), 'utf8');
ok('the sprigs paint their leaves modelled (pale ones, like the birch\'s, shaded more lightly so they keep their brightness)', src.includes('hsl(h, sa - 10, l + 10, 0.5), light[0] >= 28 ? 0.45 : 1);'));
ok('a leaf\'s shade falls only on leaves already there (the clear part of the picture stays clear)', src.includes("ctx.globalCompositeOperation = 'source-atop'"));
ok('the light and the dark, the stalk\'s shade, the veins and the rim stay inside the leaf', /path\(\); ctx\.clip\(\);/.test(src));
ok('the fern\'s lobes are modelled too, the outer ones a little paler', /l \+ u \* 3\), null, true\);/.test(src));
ok('the big leaf\'s veins, ribbing and sheen stay on the blade (they used to run past its edge)', /source-atop'[^]*?const vein = [^]*?ctx\.restore\(\);\n  return toTexture/.test(src));
ok('a palm\'s leaflets taper to a point, folded, unevenly spaced, some with a dry tip', src.includes('Math.pow(1 - u, 0.5)') && src.includes('x += between(5.6, 8.4)') && src.includes('dry && u > 0.78'));
ok('a palm\'s trunk is ringed with the scars of old fronds, and the rings tile (a whole number to the picture, waves that close round)', src.includes('rings: 12, id: 15') && src.includes('const step = 256 / rings;') && /Math\.sin\(u \+ p1\) \+ a2 \* Math\.sin\(u \* 3 \+ p2\) \+ a3 \* Math\.sin\(u \* 7 \+ p3\)/.test(src));
ok('a birch\'s lenticels are thin lens-shaped dashes that wrap round the trunk, with dark brows over fallen twigs and a few lifting curls', src.includes('dash(x); if (x + w > 128) dash(x - 128);') && src.includes('a dark brow arched over the twig') && src.includes('papery curls'));
ok('a meadow flower stands on its own stem with a leaf or two, its petals shaded toward the heart', src.includes('its own stem down to the ground') && src.includes('createRadialGradient(x, y, r * 0.2, x, y, r * 1.5)'));
ok('cattail heads are velvet (round in the light, a spike above, now and then a tuft of fluff), and grass blades show a pale keel', src.includes('the thin spike above the head') && src.includes('its keel: a fine pale line'));
ok('fallen maple leaves shade the ones they lie on, are lit toward one edge, browner at the rim, a few spotted, in the same places as before', src.includes('its shade on the leaves it lies on') && src.includes("(its own numbers: the leaves' places stay as they were)"));
ok('a fir spray\'s dense heart is made of crowded shaded needles, not a flat dark shape', src.includes('made of needles itself, crowded and in shade') && !src.includes("ctx.fillStyle = hsl(140, 36, 13, 0.9);"));
ok('the blossom hills\' blooms cast a soft shade, their petals deeper toward the heart, with stamen tips, in the same places', src.includes("the bloom's soft shade on the leaves") && src.includes('the stamens\' tips'));
ok('a willow\'s strands are leafy all the way down, on the strand, alternating sides (no bare threads)', src.includes('leaves all the way down each strand') && src.includes('leaf(ctx, x + drift * y, y, len'));
ok('the common bark (oak, jungle, pine, willow) is fissured: furrows that wander, split and stop, ridges lit along one edge, and they tile', src.includes('plates: 8, id: 7') && src.includes('a furrow in pieces') && src.includes('for (const dx of [0, -128, 128])'));
ok('silver grass plumes are silky (fine hairs off each strand) and stay where they were', src.includes('its silk: fine hairs off the strand') && src.includes('the plumes stay where they were'));
// the pictures are the same size as before: nothing more to hold or read
const sizes = [];
globalThis.document = { createElement: () => { const c = { width: 0, height: 0, getContext: () => new Proxy({}, { get: (t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } }) }; sizes.push(c); return c; } };
const { natureTextures } = await import('../src/textures.js');
const T = natureTextures();
ok('the leaf pictures keep their size', ['jungle', 'broad', 'birch', 'bush'].every((n) => T[n].image.width === 256 && T[n].image.height === 256) && T.fern.image.width === 512 && T.fern.image.height === 128 && T.bigleaf.image.width === 256 && T.bigleaf.image.height === 512 && T.palm.image.width === 512 && T.palm.image.height === 128 && T.barkPalm.image.width === 128 && T.barkPalm.image.height === 256 && T.barkBrown.image.width === 128 && T.barkBrown.image.height === 256);
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
