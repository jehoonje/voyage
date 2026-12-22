// Headless checks for the sky lenses (lens.js, lensView.js) and the light in the air (post.js):
//   · where they hang: open dry land, clear of the salt flats, the great falls, the blossom hills, the plazas and the
//     meeting camps, each over its dry bed (a bowl holding exactly the drop's water), nothing growing on it;
//   · the optics: a ball lens of water focuses two radii from its middle; the spot it throws keeps the light it
//     gathers (radius² × gain = what goes through × R²); the focus passes over the ground during the day, so a line
//     of glass is burned across the bed, unbroken, inside it, sharpest where the focus touched;
//   · the drizzle's rainbow: 42° from the point opposite the sun, red outside; the second bow at 51°, the other way
//     round; dark between (Alexander's band);
//   · the light: on but for Low; the map marks the lenses; the words are in Korean; every new shader compiles
//     (when glslangValidator is on this machine).
//
//   node tools/lens-test.mjs
import { readFileSync } from 'fs';
import { execSync } from 'child_process';
import { sample, biome, seasonPlace } from '../src/world.js';
import {
  LENSES, LENS_R, LENS_N, LENS_F, LENS_DEEP, BED_R, BED_EDGE, focalLength, lensSpot, glassTrack, lightDir, bedAt, bedFloor,
  lensClear, lensNear, spotHeat, bowColour, GLASS_CONC, dewRise, DEW, lensStones, glassGlow, PRINT_SECS, lensFish,
} from '../src/lens.js';
import { SALTS, FALLSES, wonderClear } from '../src/wonders.js';
import { meetingCamps } from '../src/hubs.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const BLOSSOM = { x: -22380, z: -2350, r: 2500 }; // (the spring hills on claude/blossom-land)

/* ---------------- where they hang ---------------- */
{
  ok('five lenses', LENSES.length === 5);
  const hubs = meetingCamps();
  for (const L of LENSES) {
    const d0 = Math.hypot(L.x, L.z);
    const dSalt = Math.min(...SALTS.map((s) => Math.hypot(s.x - L.x, s.z - L.z) - s.r));
    const dFalls = Math.min(...FALLSES.map((g) => Math.hypot(g.x - L.x, g.z - L.z)));
    const dHub = Math.min(...hubs.map((h) => Math.hypot(h.x - L.x, h.z - L.z)));
    const dBloom = Math.hypot(BLOSSOM.x - L.x, BLOSSOM.z - L.z) - BLOSSOM.r;
    ok(`${L.id}: clear of the other wonders and the plazas`, d0 > 2000 && dSalt > 1500 && dFalls > 2000 && dHub > 800 && dBloom > 3000,
      `(${Math.round(d0)} m out · salt ${Math.round(dSalt)} · falls ${Math.round(dFalls)} · camp ${Math.round(dHub)} · blossom ${Math.round(dBloom)})`);
    const c = sample(L.x, L.z);
    ok(`${L.id}: the bed's middle is the bowl's bottom`, Math.abs(c.h - (L.h - LENS_DEEP)) < 0.5 && c.bed > 0.99, `(h ${c.h.toFixed(2)}, want ${(L.h - LENS_DEEP).toFixed(2)})`);
    const b = biome(c);
    ok(`${L.id}: dry land, not beach or water`, !['sea', 'river', 'beach', 'swamp'].includes(b), `(${b})`);
    // the whole bed and its bank: dry, no river through it
    let wet = 0, steep = 0;
    for (let r = 0; r <= BED_R + BED_EDGE; r += 6) for (let a = 0; a < 6.283; a += 0.25) {
      const x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r, s = sample(x, z);
      if (s.h < 2.4 || s.riv) wet++;
      const e = 1.5, g = Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);
      if (r < BED_R && g > 0.3) steep++;
    }
    ok(`${L.id}: the bed and its bank are dry, its floor walkable`, wet === 0 && steep === 0, `(${wet} wet, ${steep} steep)`);
    ok(`${L.id}: kept open (no trees, no tall grass) and named`, wonderClear(L.x, L.z) > 0.99 && wonderClear(L.x + BED_R * 0.8, L.z) > 0.9 && seasonPlace(L.x + 10, L.z) === 'Sky lens');
    ok(`${L.id}: beyond its bank the land is as it was`, lensClear(L.x + BED_R + BED_EDGE + 20, L.z) === 0 && bedAt(L.x + BED_R + 40, L.z) === 0);
    ok(`${L.id}: the drop hangs clear of its bed`, L.cy - LENS_R - (L.h - LENS_DEEP) > 14, `(${(L.cy - LENS_R - (L.h - LENS_DEEP)).toFixed(1)} m under it)`);
  }
  ok('near a lens it says so (lensNear)', lensNear(LENSES[0].x + 30, LENSES[0].z) === 1 && lensNear(LENSES[0].x + 900, LENSES[0].z) === 0);
}

/* ---------------- the bowl holds exactly the drop ---------------- */
{
  const L = LENSES[0], drop = (4 / 3) * Math.PI * LENS_R ** 3;
  let vol = 0; const st = 1;
  for (let x = -BED_R; x <= BED_R; x += st) for (let z = -BED_R; z <= BED_R; z += st) {
    if (x * x + z * z > BED_R * BED_R) continue;
    vol += (L.h - bedFloor(L.x + x, L.z + z, L)) * st * st;
  }
  ok("the dry bed holds the drop's water", Math.abs(vol / drop - 1) < 0.02, `(${Math.round(vol)} m³ vs ${Math.round(drop)} m³)`);
}

/* ---------------- the optics ---------------- */
{
  ok('a ball lens of water focuses two radii from its middle', Math.abs(LENS_F - (LENS_N * LENS_R) / (2 * (LENS_N - 1))) < 1e-9 && Math.abs(focalLength(1, 1.333) - 2.0015) < 0.01, `(f = ${LENS_F.toFixed(2)} m)`);
  ok('glass would focus closer (n 1.5: 1.5 R)', Math.abs(focalLength(1, 1.5) - 1.5) < 1e-9);
  // the sun's way, as sky.js has it
  for (const t of [0.3, 0.5, 0.7, 0.9]) {
    const a = (t - 0.25) * Math.PI * 2, el = Math.sin(a) * 0.9 + 0.18, v = el >= 0 ? [Math.cos(a), el, 0.4] : [-Math.cos(a), -el, -0.4], n = Math.hypot(...v);
    const { d, moon } = lightDir(t);
    ok(`the light's way at ${t} is the sky's`, Math.abs(d[0] - v[0] / n) + Math.abs(d[1] - v[1] / n) + Math.abs(d[2] - v[2] / n) < 1e-9 && moon === el < 0);
  }
  const L = LENSES[0];
  const noon = lensSpot(L, lightDir(0.5).d);
  ok('at noon a spot lies on the bed under the drop', noon && Math.hypot(noon.x - L.x, noon.z - L.z) < BED_R && noon.conc > GLASS_CONC, noon ? `(${noon.r.toFixed(2)} m across, ×${noon.conc.toFixed(0)})` : '');
  let kept = true;
  for (let t = 0.3; t <= 0.7; t += 0.01) {
    const s = lensSpot(L, lightDir(t).d);
    if (!s) continue;
    if (s.r > LENS_R * 0.0601 && Math.abs(s.conc * s.r * s.r - 0.72 * LENS_R * LENS_R) > 1e-6) kept = false;
    // the spot lies on the ground under it, along the light from the middle
    const gy = Math.hypot(s.x - L.x, s.z - L.z) < BED_R ? bedFloor(s.x, s.z, L) : L.h;
    if (Math.abs(s.y - gy) > 0.3) kept = false;
  }
  ok('the spot keeps the light it gathers (r² × gain constant) and lies on the ground', kept);
  ok('no spot from a sun near the horizon', lensSpot(L, [0.99, 0.05, 0.1]) === null);
  // you in it
  const heat = spotHeat(L, noon.x, noon.z, lightDir(0.5).d), cold = spotHeat(L, noon.x + 25, noon.z, lightDir(0.5).d);
  ok('standing in the spot is hot; a few steps off, not', heat > 0.9 && cold === 0, `(${heat.toFixed(2)} / ${cold})`);
}

/* ---------------- the glass ---------------- */
for (const L of LENSES) {
  const pts = glassTrack(L, 600);
  let gaps = 0, out = 0, sharp = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i && Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z) > 3) gaps++;
    if (Math.hypot(pts[i].x - L.x, pts[i].z - L.z) > BED_R - 5) out++;
    if (pts[i].k > 0.99) sharp++;
  }
  ok(`${L.id}: a line of glass across the bed, unbroken, inside it`, pts.length > 40 && gaps === 0 && out === 0, `(${pts.length} pts, ${gaps} gaps, ${out} out)`);
  ok(`${L.id}: the focus touched the ground somewhere along it (sharpest there)`, sharp > 0 && Math.min(...pts.map((p) => p.w)) < LENS_R * 0.06);
  const len = pts.reduce((a, p, i) => a + (i ? Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) : 0), 0);
  ok(`${L.id}: it runs a fair way (the sun's path)`, len > 25 && len < 2 * BED_R, `(${len.toFixed(1)} m)`);
}

/* ---------------- the rainbow in the drizzle ---------------- */
{
  const deg = (d) => (d * Math.PI) / 180;
  const at = (d) => bowColour(deg(d));
  const outer = at(42.2), inner = at(40.8), mid = at(41.5), sec = at(50.5), secOut = at(53.4), between = at(46), wide = at(30);
  ok('the first bow: red outside, violet inside, at about 42°', outer[3] === 1 && outer[0] > outer[2] && inner[2] > inner[0] && mid[1] > 0.4);
  ok('the second bow at about 51°, fainter and turned round (red inside)', sec[3] > 0 && sec[3] < 1 && sec[0] > sec[2] && secOut[2] > secOut[0]);
  ok("no colour between (Alexander's band) or inside the bow", between[3] === 0 && wide[3] === 0);
  // the drizzle's shader carries the same angles
  const src = readFileSync(new URL('../src/lensView.js', import.meta.url), 'utf8');
  ok('the drizzle shader colours at 40.6–42.4° and 50.3–53.6°', src.includes('(ang - 40.6) / 1.8') && src.includes('(ang - 50.3) / 3.3'));
}

/* ---------------- the stones that followed the lake up ---------------- */
for (const L of LENSES) {
  const S = lensStones(L);
  const inBed = S.every((s) => Math.hypot(s.x - L.x, s.z - L.z) < BED_R - 4);
  const clear = S.every((s) => s.y - s.r * 1.1 > bedFloor(s.x, s.z, L) + 2 && Math.hypot(s.x - L.x, s.y - L.cy, s.z - L.z) > LENS_R + s.r + 1.5);
  ok(`${L.id}: ${S.length} stones hang over the bed, clear of the clay and of the drop`, S.length >= 9 && S.length <= 14 && inBed && clear);
  ok(`${L.id}: the same for everyone`, JSON.stringify(S) === JSON.stringify(lensStones(L)));
}

/* ---------------- the glass glows after dark; footsteps flash on the bed ---------------- */
{
  ok('the glass gives back the sun after dark: brightest at dusk, fading through the night, none by day', glassGlow(0.5) === 0 && glassGlow(0.3) === 0 && glassGlow(0.78) > 0.8 && glassGlow(0.9) < glassGlow(0.8) && glassGlow(0.2) < glassGlow(0.95) && glassGlow(0.2) > 0);
  const src = readFileSync(new URL('../src/lensView.js', import.meta.url), 'utf8');
  ok('footsteps on the dry bed light up by night, one a stride, each fading in a few seconds', src.includes('bedAt(px, pz) > 0.5') && src.includes('> 0.62') && PRINT_SECS > 3 && PRINT_SECS < 15 && src.includes('* uNight * fz'));
}

/* ---------------- the lake's fish inside the drop ---------------- */
{
  let inside = true, moving = true, unit = true;
  for (const L of LENSES) for (let j = 0; j < 11; j++) for (let t = 0; t < 600; t += 7) {
    const f = lensFish(L, j, t), g = lensFish(L, j, t + 5);
    if (Math.hypot(f.x, f.y, f.z) + f.len / 2 > LENS_R - 0.5) inside = false;
    if (Math.hypot(g.x - f.x, g.y - f.y, g.z - f.z) < 0.05) moving = false;
    if (Math.abs(Math.hypot(f.dx, f.dy, f.dz) - 1) > 1e-9) unit = false;
  }
  ok('the fish keep inside the drop, clear of its skin, always swimming', inside && moving && unit);
  ok('in each drop one old big one', lensFish(LENSES[0], 0, 0).len > 5 && lensFish(LENSES[0], 3, 0).len < 3);
  const src = readFileSync(new URL('../src/lensView.js', import.meta.url), 'utf8');
  ok('traced through the bent ray inside the drop', src.includes('the lake\'s fish, still circling inside') && src.includes('if (fishAt < Lm)'));
}

/* ---------------- the dew goes home ---------------- */
{
  ok('the dew rises at first light, and only then', dewRise(0.27) === 1 && dewRise(0.5) === 0 && dewRise(0.1) === 0 && dewRise(0.9) === 0 && dewRise(1.27) === 1);
  ok('it starts and stops slowly', dewRise(0.22) > 0 && dewRise(0.22) < 1 && dewRise(0.33) > 0 && dewRise(0.33) < 1);
  const src = readFileSync(new URL('../src/lensView.js', import.meta.url), 'utf8');
  ok('the drizzle shader lifts the dew from the bed to the drop', src.includes('R.uRise.value = dewRise(env.time)') && src.includes('mix(base, top, e)'));
}

/* ---------------- the air: contact shade, fogbow, glory ---------------- */
{
  const post = readFileSync(new URL('../src/post.js', import.meta.url), 'utf8');
  ok('contact shade from the depth, near at hand only, on its own quarter-size pass', post.includes('AO_FRAG') && post.includes('passes.ao') && post.includes('smoothstep(35., 80., -p.z)'));
  ok('the fogbow at ~31–42° round the point opposite the light, the glory inside ~9°', post.includes('smoothstep(31., 35.5, th)') && post.includes('step(th, 9.)'));
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  ok('the mist the fogbow needs comes from the fog drawn in close', main.includes('(scene.fog.far - 60) / 80'));
}

/* ---------------- wiring ---------------- */
{
  const q = readFileSync(new URL('../src/quality.js', import.meta.url), 'utf8');
  ok('the light: off for Low, on for Auto and High', /low:[^\n]*light: 0/.test(q) && /auto:[^\n]*light: 1/.test(q) && /high:[^\n]*light: 1/.test(q));
  const map = readFileSync(new URL('../src/map.js', import.meta.url), 'utf8'), main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  ok('the map marks the lenses within 20 km', map.includes('extra.getLenses') && main.includes('getLenses: () => LENSES.filter'));
  ok('the lenses are drawn and the light follows the sun', main.includes('lenses.update(') && main.includes('post.setSun(') && main.includes('post.setGlare('));
  const ko = readFileSync(new URL('../src/i18n/ko.js', import.meta.url), 'utf8');
  ok('Korean words', ko.includes("'Sky lens': '하늘 렌즈'") && ko.includes("'The light gathers here'"));
  const lic = readFileSync(new URL('../public/assets/LICENSES.md', import.meta.url), 'utf8');
  ok('the techniques are credited', lic.includes('Henyey') && lic.includes('GPU Gems 3'));
}

/* ---------------- the shaders compile ---------------- */
{
  let have = false;
  try { execSync('glslangValidator --version', { stdio: 'pipe' }); have = true; } catch { /* not on this machine */ }
  if (have) {
    let res = '';
    try { res = execSync('node ' + new URL('./lens-glsl-check.mjs', import.meta.url).pathname, { stdio: 'pipe' }).toString(); ok('every new shader compiles (GLSL ES 3.0)', true); }
    catch (e) { console.log(e.stdout.toString()); ok('every new shader compiles (GLSL ES 3.0)', false); }
  } else console.log('SKIP  shader compile (no glslangValidator here)');
}

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
