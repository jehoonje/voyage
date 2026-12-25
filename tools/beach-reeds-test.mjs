// The tall dark grass in jehoon's picture by the nikau beach (Dec 25): a sea beach's odd clump of reeds (grass.js), its
// riverbank rushes' dark olive on the bright sand (and in a palm's shade, near black), and seen side-on its thin stems
// breaking into rows of dots, because a card seen edge-on was thinned away (meant for grass seen from above). Now a
// beach clump is pale dune grass, the reeds are hardly thinned edge-on (uEdge), and their stems a little stouter; the
// meadow's grass thins as before. No more drawn: a uniform, a tint, a picture.
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const g = readFileSync(new URL('../src/grass.js', import.meta.url), 'utf8'), tx = readFileSync(new URL('../src/textures.js', import.meta.url), 'utf8');
const reeds = g.slice(g.indexOf('const reeds = nearAndFar('), g.indexOf("/** the short straw of autumn ground"));
ok(reeds.includes("edge: 0.25") && g.includes('uniforms.uEdge = { value: edge };') && g.includes('bladeGrid = grid, edge = 1 })'), 'the reeds hardly thinned edge-on, every other field as before');
ok(g.includes('.5 * uEdge * (1. - smoothstep(.1, .42, vEdge))'), 'in the cards\' own discard (a uniform: nothing more to work out)');
const m = reeds.match(/if \(b === 'beach'\) \{ out\[0\] = ([\d.]+); out\[1\] = ([\d.]+); out\[2\] = ([\d.]+); \}/);
const olive = [0.3, 0.35, 0.2], shade = 0.55 * 0.65 * 1.24; // (the reed picture's colour; lit in shade by the grass's ambient alone)
const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
const before = olive.map((v) => v * 0.95 * shade), after = m ? olive.map((v, i) => v * Number(m[i + 1]) * shade) : [0, 0, 0];
ok(m && lum(after) > lum(before) * 1.6 && after[0] > after[2], `a beach clump pale dune grass: in shade ${lum(after).toFixed(2)} bright (it was ${lum(before).toFixed(2)})`);
ok(/light: \[22, 38\], w: 2\.9, minH: 0\.7/.test(tx), 'the reed stems a little stouter (2.9 px of 256, from 2.2)');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
