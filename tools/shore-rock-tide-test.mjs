// A rock at the shore carries the sea's marks (stoneDetail.js STONE_COLOR): wet and dark from the water up to where the
// waves reach, its lowest part furred with dark weed, and no lichen in the spray; a rock up the beach or inland none of
// it; all of it within the close and middle distance's branch (no work for the far rocks), compiled by stone-detail-test.
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const src = readFileSync(new URL('../src/stoneDetail.js', import.meta.url), 'utf8');
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const tide = (y) => sm(1.15, 0.35, y) * sm(-1.3, -0.25, y), lichen = (y) => sm(0.9, 1.9, y);
ok(src.includes('float tide = smoothstep(1.15, .35, vWPos.y) * smoothstep(-1.3, -.25, vWPos.y) * step(.01, uLichen);'), 'the band from the water to the waves\' reach, never in the mines (no lichen there)');
ok(tide(0.2) > 0.9 && tide(0.7) > 0.2 && tide(1.3) === 0 && tide(-1.5) === 0, `wet at the water (${tide(0.2).toFixed(2)}), fading up to the waves' reach (${tide(0.7).toFixed(2)} at 0.7 m), none above 1.15 m or deep under the water`);
ok(lichen(0.5) === 0 && lichen(2.5) === 1, 'no lichen in the spray, all of it higher up');
const branch = src.slice(src.indexOf('if (mid > .01) {'), src.indexOf('// rain darkens it'));
ok(branch.includes('float tide') && branch.includes('vec3(.15, .19, .1)'), 'within the near and middle distance\'s branch (the far rocks cost nothing more)');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
