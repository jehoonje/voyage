// Headless checks for grass seen from above (grass.js): a tuft's crossed cards read as a '*' looking down.
//   · each card knows its face (the flat normal across it) and which card it is;
//   · each card is set a little off the tuft's middle and leans its own way, never quite upright, so looking down
//     you see some of its face, and no two tufts splay alike;
//   · a card seen edge-on (a hard line) thins away, tips first; other plants (models, flat leaves) are left alone.
//
//   node tools/grass-topdown-test.mjs
import { readFileSync } from 'fs';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const src = readFileSync(new URL('../src/grass.js', import.meta.url), 'utf8');
// rebuild crossedCards' numbers the way grass.js does
const planes = 3, w = 1.15, cards = [];
for (let k = 0; k < planes; k++) {
  const a = (k / planes) * Math.PI + 0.3, c = Math.cos(a) * w / 2, s = Math.sin(a) * w / 2;
  cards.push({ along: [2 * c, 2 * s], n: [-Math.sin(a), Math.cos(a)] });
}
ok('each card\'s face is square across it', cards.every((cd) => Math.abs(cd.along[0] * cd.n[0] + cd.along[1] * cd.n[1]) < 1e-9 && Math.abs(Math.hypot(...cd.n) - 1) < 1e-9));
ok('the cards carry their faces to the shader', src.includes("g.setAttribute('aCard', new THREE.Float32BufferAttribute(card, 3));") && src.includes('for (let v = 0; v < 4; v++) card.push(nx, nz, (k + 0.5) / planes);'));
// the lean, as the shader has it, for many tufts and cards
const fract = (x) => x - Math.floor(x);
let minLean = 9, maxLean = 0, topKept = 0, topThin = 0, n = 0;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
for (let i = 0; i < 2000; i++) {
  const rnd = fract(Math.sin(i * 12.9898 + 3.1) * 43758.5453);
  for (let k = 0; k < planes; k++) {
    const z = (k + 0.5) / planes, r3 = fract(rnd * 7.77 + z * 9.13);
    const lean = (r3 - 0.5) * 0.9 + (r3 > 0.5 ? 0.18 : -0.18);
    minLean = Math.min(minLean, Math.abs(lean)); maxLean = Math.max(maxLean, Math.abs(lean));
    const edge = Math.abs(lean) / Math.hypot(1, lean); // straight from above: how much face shows
    const cut = 0.4 + 0.5 * (1 - ss(0.1, 0.42, edge)) * 1; // (at the tip)
    if (cut < 0.75) topKept++; else topThin++;
    n++;
  }
}
const deg = (x) => Math.atan(x) * 180 / Math.PI;
ok('every card leans, 10 to 32 degrees', deg(minLean) >= 10 && deg(maxLean) <= 33, `(${deg(minLean).toFixed(0)}° to ${deg(maxLean).toFixed(0)}°)`);
ok('from straight above: the steep ones thin away, the leaning ones show their face', topKept > n * 0.3 && topThin > n * 0.05, `(${topKept} shown, ${topThin} thinned of ${n})`);
ok('each card off the middle, splayed its own way', src.includes('p.xz += (n * (r1 - .5) * .5 + tg * (r2 - .5) * .35) * sc;') && src.includes('p.xz += n * lean * h * sc;'));
ok('edge-on cards thin away, tips first', src.includes('if (t.a < .4 + .5 * uEdge * (1. - smoothstep(.1, .42, vEdge)) * (.4 + .6 * vH) + .62 * vThin + .7 * foot) discard;'));
ok('other plants untouched (no card face: left whole)', src.includes('vEdge = 1.; vCard = 0.;') && src.includes('if (dot(aCard.xy, aCard.xy) > .25) {') && src.includes('float foot = vCard > .5 ?'));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
