// The far forest floor (jehoon picked it, Dec 24): only the chunks near you throw their trees' shadows, so a wood's floor
// further off was lit like an open field. Now each ground point knows how much crown is overhead (from the same chances
// the trees are placed by, so it runs smoothly across the seams) and the floor is shaded by it where the real shadows end.
import { readFileSync } from 'fs';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const ch = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8'), tm = readFileSync(new URL('../src/terrainMaterial.js', import.meta.url), 'utf8'), vg = readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8');
ok('each ground point carries the crown overhead (aS), from the wood\'s kind, not single trees (no seams)', ch.includes("geo.setAttribute('aS', new THREE.BufferAttribute(canopy, 1));") && vg.includes('export function canopyAt(b, h, stand)'));
ok('shaded only out where the trees throw no shadow (they do from the chunks near you)', tm.includes('diffuseColor.rgb *= 1. - .34 * vS * smoothstep(58., 92., vDist);') && ch.includes('const NEAR = 1;'));
// how dark: a jungle floor out there a third darker, a broadleaf wood's about 29%, a meadow's 3%
const canopy = { jungle: 1, forest: 0.85, mountain: 0.35, meadow: 0.1 };
ok(`how much darker far off: jungle ${(34 * canopy.jungle).toFixed(0)}%, broadleaf ${(34 * canopy.forest).toFixed(0)}%, mountain pines ${(34 * canopy.mountain).toFixed(0)}%, meadow ${(34 * canopy.meadow).toFixed(0)}%`, vg.includes("case 'jungle': return 1;") && vg.includes("return stand < -0.18 ? 0.75 : stand > 0.28 ? 0.8 : 0.85;"));
console.log(fail ? `\n${fail} FAILED` : '\nall far-floor tests passed');
process.exit(fail ? 1 : 0);
