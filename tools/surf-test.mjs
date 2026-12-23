// Headless checks for the surf (surf.js, ocean.js, terrainMaterial.js):
//   · each wave rushes up the sand quickly and slides back slowly; the sand it left dries back over half a minute;
//   · the moment the backwash leaves a spot is worked out right (so the wet band is where the water was);
//   · the wave breaking in the shallows is the one that runs up the beach (its crest reaches the waterline as the
//     run-up begins), heaping up as it comes in and running on lower once broken;
//   · the sea mask knows the beach beside the sea (spread ~18 m inland) and how deep the water is;
//   · drawn on both: the water (lifted, tilted, whitewater) and the sand (sheet, foam lace, bubbles, wet and drying);
//     a calm patch under your boat; and the sea's own glow kept apart from the sky's (it broke the sea on computers).
//
//   node tools/surf-test.mjs
import { readFileSync } from 'fs';
import { runUp, leaves, arrives, SURF_T, UP, DRY_S, SURF_HOLD, SURF_GLSL } from '../src/surf.js';
import { spreadShore, seaTexel, fineDepth } from '../src/ocean.js';
import { travelTime, coarseJob, fineJob, runJob, isSeaWater } from '../src/seaMap.js';
import { sample } from '../src/world.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
ok('a wave every 8 to 12 seconds', SURF_T >= 8 && SURF_T <= 12);
ok('the sheet rushes up fast and slides back slowly', runUp(0) === 0 && Math.abs(runUp(UP) - 1) < 1e-9 && runUp(1) < 1e-9 && UP < 0.4 && runUp(UP / 2) > runUp(UP + (1 - UP) / 2));
let mono = true; for (let ph = UP; ph < 1; ph += 0.01) if (runUp(ph + 0.01) > runUp(ph) + 1e-9) mono = false;
ok('the backwash only goes down', mono);
let match = 0; for (let q = 0; q <= 1; q += 0.05) match = Math.max(match, Math.abs(runUp(leaves(q)) - q));
ok('the moment the water leaves each height is right', match < 1e-6, `(off by ${match.toExponential(1)})`);
let arr = 0; for (let q = 0; q <= 1; q += 0.05) arr = Math.max(arr, Math.abs(runUp(arrives(q)) - q));
ok('the moment the water first reaches each height is right (the sand gets wet only then)', arr < 1e-6 && arrives(0.5) < UP && arrives(0.5) < leaves(0.5));
ok('it stays soaked while the foam it left melts, then dries', SURF_HOLD >= 2 && SURF_HOLD <= 6);
ok('wet sand dries back in half a minute or so', DRY_S >= 8 && DRY_S <= 25 && Math.exp(-30 / DRY_S) < 0.15);
ok('the breaking wave is the one that runs up the beach (its crest at the waterline as the run-up starts)', SURF_GLSL.includes('float c = fract(surfCycle(p) + t /'));
// the crests come from how long a wave takes to reach the shore, not from the depth where it is: across a sandbar
// (shallow, then deeper again behind it) the waves still run in all the way, with no flat patch lifting at once
{
  const n = 40, cell = 2, d = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * cell; // beach on the left (x < 8), then a bar at 30 m, a trough behind it, deeper out
    d[j * n + i] = x < 8 ? -0.5 : Math.min(1.2, (x - 8) * 0.1) - 0.5 * Math.exp(-(((x - 22) / 4) ** 2)) + Math.max(0, x - 40) * 0.08;
  }
  const t = travelTime(d, n, cell);
  const row = []; for (let i = 0; i < n; i++) row.push(t[20 * n + i]);
  let inward = true; for (let i = 5; i < n - 1; i++) if (row[i + 1] < row[i] - 1e-6) inward = false;
  const flat = Math.min(...row.slice(10, 30).map((v, k, a) => (k ? v - a[k - 1] : 1)));
  ok('the waves reach the shore last: the time to the shore only grows going out to sea, over the bar too', inward && row[4] === 0 && row[n - 1] > 5, `(${row.filter((_, i) => i % 6 === 0).map((v) => v.toFixed(1)).join(' ')})`);
  ok('no flat patch rising all at once (every bit of the sea is a little further out in time than the next)', flat > 0.2, `(${flat.toFixed(2)} s a texel at least)`);
  ok('the shallow-water speed: slower in shallow water, so the crests crowd in toward the beach', row[12] - row[11] > row[38] - row[37]);
}
ok('it rises out of the sea, heaps up and steepens at the front as it comes in, and runs on lower once broken', SURF_GLSL.includes('float fromSea = 1. - smoothstep(7., 11., dd);') && SURF_GLSL.includes('float crest = (x < 0. ? front : back) - mix(') && SURF_GLSL.includes('mix(.4, 1., broken)'));
ok('real height: up to half a metre or so in the shallows', SURF_GLSL.includes('(.16 + .3 * (1. - smoothstep(1., 7., dd))) * uSurfA'));
// the fine depth map: smooth (no steps), the beach beside the sea below 0, inland −2
const row = []; for (let x = -140; x <= 60; x += 5) row.push(fineDepth(x, 185, () => 1));
let jumps = 0; for (let i = 1; i < row.length; i++) if (Math.abs(row[i] - row[i - 1]) > 1.5) jumps++;
ok('the fine depth map: sea deep, the beach below 0, all else −2, no jumps', row.some((d) => d > 1) && row.some((d) => d < 0 && d > -2) && row.includes(-2) && jumps === 0, `(${row.filter((_, i) => i % 4 === 0).map((d) => d.toFixed(1)).join(' ')})`);
ok('high ground stays out of the depth map (−2)', fineDepth(-20, 185, () => 0) === -2 || sample(-20, 185).h < 3);
ok('sets: every few waves a bigger one', SURF_GLSL.includes('float big = smoothstep(.62, 1., sin(k * 2.1 + 1.) * .5 + .5);'));
// the shore spreads ~3 texels inland, falling off
const n = 16, g = new Float32Array(n * n);
for (let j = 0; j < n; j++) for (let i = 0; i < 4; i++) g[j * n + i] = 1; // sea on the left, land after
spreadShore(g, n);
ok('the beach beside the sea is known, ~3 texels inland, fading', g[8 * n + 4] > 0.6 && g[8 * n + 6] > 0.3 && g[8 * n + 7] === 0 && g[8 * n + 3] === 1, `(${[3, 4, 5, 6, 7].map((i) => g[8 * n + i].toFixed(2)).join(' ')})`);
// a texel of the sea mask
let seaT = null, landT = null;
for (let r = 0; r < 4000 && !(seaT && landT); r += 37) { const t = seaTexel(r, -r * 0.7); if (t[1] && t[2] > 1 && !seaT) seaT = t; if (!t[1] && !landT) landT = t; }
ok('the mask: the sea and how deep; nothing on land', seaT && seaT[1] === 1 && seaT[2] > 0 && landT && landT[1] === 0 && landT[2] === 0);
const ocean = readFileSync(new URL('../src/ocean.js', import.meta.url), 'utf8'), terr = readFileSync(new URL('../src/terrainMaterial.js', import.meta.url), 'utf8');
ok('the depth map carries that time beside the depth (two channels), worked out with it', SURF_GLSL.includes('vec2 seaDT(vec2 xz)') && ocean.includes('THREE.RGBAFormat') && ocean.includes('shoalWave(wp.xz, vSeaD, dt.y, e)') && ocean.includes('shoalWave(p, dF, dtF.y, e)'));
ok('the water does not flip from clear to mirror in a line on a wave\'s face, and the wet sand fades out at its top', ocean.includes('vec3 nA = normalize(vec3(n.x * .4, 1., n.z * .4));') && ocean.includes('mix(.4, .95, fresA)') && terr.includes('float skin = 1. - smoothstep(.45, 1., qq'));
ok('the water: lifted by the shallows\' waves, tilted (a lit back, a shaded front), the slope worked out at the corners', ocean.includes('wp.y += vShoal;') && ocean.includes('sl += vSl * 1.4;') && ocean.includes('vSl = vec2(shoalWave(q1, vSeaD, seaDT(q1).y, e1)'));
ok('foam grows out of the water: thin, the sea made milky; thick, white (on the water and on the sand)', ocean.includes('vec3 foamC = mix(c * 1.25 +') && terr.includes('vec3 foamC = mix(diffuseColor.rgb * 1.3 +'));
const seaMap = readFileSync(new URL('../src/seaMap.js', import.meta.url), 'utf8'), worker = readFileSync(new URL('../src/seaWorker.js', import.meta.url), 'utf8');
ok('the maps are worked out off the main thread (no stalls walking a coast), or a few rows a frame without a worker', ocean.includes("new Worker(new URL('./seaWorker.js', import.meta.url), { type: 'module' })") && worker.includes('runJob(fineJob(') && seaMap.includes('export function* fineJob(') && ocean.includes("stepJob('fine', FINE_ROWS);"));
ok('worked out per pixel from the smooth depth map (no grid steps), foam drawn as real froth that melts into the water', ocean.includes('float dF = dtF.x;') && ocean.includes('float sea = froth(p, clamp(lipF + trail + edge, 0., 1.));') && ocean.includes('gl_FragColor = vec4(c, mix(mix(.4, .95, fresA), .92, fo * .85) * smoothstep(-.02, .35, thick));'));
ok('it fades before the depth map ends', ocean.includes('near *= 1. - smoothstep(${SURF_FAR[0]}., ${SURF_FAR[1]}., distance(wp.xz, uEye.xz));') && terr.includes('(1. - smoothstep(${SURF_FAR[0]}., ${SURF_FAR[1]}., vDist))'));
ok('a calm patch under your boat keeps the shallows calm too', ocean.includes('float k = near * (1. - uCalm.w') && ocean.includes('vShoal = shoalWave(wp.xz, vSeaD, dt.y, e) * k;'));
ok('the sand: the sheet, its foam lace and bubbles, wet and drying', terr.includes('float film = base + surfR(k, p) * runUp(ph) - vWP.y;') && terr.includes('if (tIn >= arrive) {') && terr.includes('wetS = max(wetS, (since < ${SURF_HOLD}. ? 1. : exp(-(since - ${SURF_HOLD}.) /') && terr.includes('float left = froth(p * 1.3, residue * .8)') && terr.includes('tPud = max(tPud, fd * .9);') && terr.includes('float edgeF ='));
ok('only by the sea (not a swamp, not inland), smooth from the fine map', terr.includes('float shore = smoothstep(-1.97, -1.8, seaD(p)) * seaW(p) * (1. - vD) * (1. - vBog)'));
ok('the fine depth map reaches the sand and the water', terr.includes('tSea: ATMOS.seaDepth, uSea: ATMOS.seaDepthAt,') && ocean.includes('ATMOS.seaDepth.value = tSea;') && ocean.includes('tSea: ATMOS.seaDepth, uSea: ATMOS.seaDepthAt'));
ok("the sea's glow apart from the sky's (one name for both broke the sea on computers)", ocean.includes('uniform float uL, uSeaGlow;') && !/uniform float uL, uGlow/.test(ocean));
// the foam picture (tools/foam-texture.py): there, and it tiles (its opposite edges match)
const { readFileSync: rf } = await import('fs');
const png = rf(new URL('../public/assets/textures/sea/foam.png', import.meta.url));
ok('the foam picture is there (made in Python: lace, bubbles, thick patches)', png.length > 20000 && png.slice(1, 4).toString() === 'PNG' && SURF_GLSL.includes('uniform sampler2D tFoam;') && SURF_GLSL.includes('float froth(vec2 p, float amount)'));
ok('read bent and torn (a broad slow read bends the fine one, another scale tears it open): no regular net and no repeat, fading in from nothing, on the water and on the sand', SURF_GLSL.includes('texture2D(tFoam, p * .043') && SURF_GLSL.includes('texture2D(tFoam, p * .23 + w') && SURF_GLSL.includes('texture2D(tFoam, p * .37 - w') && terr.includes('float foam = froth(') && terr.includes('float left = froth(p * 1.3, residue * .8) * shore;') && ocean.includes("load('assets/textures/sea/foam.png')"));
ok('where water meets sand there is no line: thin water fades clear, a trough never bares the floor, and sand barely under looks like wet sand (the turquoise and the light lines come in with depth)', ocean.includes('float thick = mix(9., dF + vWorld.y, smoothstep(-1.95, -1.7, dF));') && ocean.includes('vShoal = max(vShoal, -max(vSeaD, 0.) * .5);') && terr.includes('float tq = mix(smoothstep(0., .6, dc), 1., uUnder);') && terr.includes('mix(smoothstep(.05, .6, d), 1., uUnder)'));
// 비밀의 물목 (the narrows by the secret cove, ~(-300, 120)): a wide flat a hand or two deep beside the sea. Every bit of
// standing water there must be on the surf's maps with its real depth (a flat left off them was drawn as dry land,
// with a line round it), and through a whole wave cycle the water stays over the sand wherever it has depth
{
  const cx = -300, cz = 120;
  const c0 = runJob(coarseJob(cx - 200, cz - 200, 400, 64));
  const r = runJob(fineJob(cx - 140, cz - 140, 280, 128, { x0: cx - 200, z0: cz - 200, span: 400, n: 64, shore: c0.shore }));
  let water = 0, off = 0, flats = 0, bare = 0;
  for (let q = 0; q < 128 * 128; q++) {
    const x = cx - 140 + ((q % 128) + 0.5) * 280 / 128, z = cz - 140 + (Math.floor(q / 128) + 0.5) * 280 / 128, sm = sample(x, z);
    if (!isSeaWater(sm)) continue;
    water++; if (r.depth[q] <= 0) off++;
    if (sm.h > -0.3) flats++;
    // the lowest the water gets over it in a cycle: the plane's bob (sky.js, 6 cm) and a trough, which never sinks below
    // half the depth (ocean.js); where that would still bare it (a few cm of water), the water has already faded clear
    const d = Math.max(r.depth[q], 0), low = -0.06 - 0.5 * d, thick = d + low;
    if (low < sm.h && thick > -0.02 + 0.05) bare++;
  }
  ok('the narrows\' shallow flat is on the surf maps, all of it, with its depth (no patch drawn as dry land)', water > 1000 && flats > 100 && off === 0, `(${water} texels of water, ${flats} of them under 30 cm, ${off} left off)`);
  ok('through a whole wave cycle the water stays over the sand wherever it has depth', bare === 0, `(${bare} bared)`);
  ok('the floor\'s colour goes by the depth round about, so a flat\'s edge shades into the blue over metres', SURF_GLSL.includes('float seaDSoft(vec2 xz)') && terr.includes('float dS = seaDSoft(p);') && terr.includes('smoothstep(.2, 7., dc)'));
}
// 비밀의 물목 again, where a river runs out into the sea: the map's sea used to end in the river's water (its depth
// dropping to −2 there), and the bed's wet darkening, its mirror and the water's clearness all stopped at that line.
// Worked out here as the shaders do, along lines across the mouth: in water deeper than half a metre (away from any
// waterline) nothing may step between points half a metre apart; and the surf stays out of the river.
{
  const cx = -270, cz = 130, N = 128, SPAN = 280, x0 = cx - 140, z0 = cz - 140, cell = SPAN / N;
  const c0 = runJob(coarseJob(cx - 200, cz - 200, 400, 64));
  const r = runJob(fineJob(x0, z0, SPAN, N, { x0: cx - 200, z0: cz - 200, span: 400, n: 64, shore: c0.shore }));
  const tex = (a, x, z) => { const u = (x - x0) / cell - 0.5, v = (z - z0) / cell - 0.5, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j; const g = (ii, jj) => a[Math.min(N - 1, Math.max(0, jj)) * N + Math.min(N - 1, Math.max(0, ii))]; return (g(i, j) * (1 - fu) + g(i + 1, j) * fu) * (1 - fv) + (g(i, j + 1) * (1 - fu) + g(i + 1, j + 1) * fu) * fv; };
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let worst = 0, river = 0, riverSurf = 0;
  for (const z of [80, 96, 110, 130, 140]) {
    let prev = null;
    for (let x = -230; x >= -330; x -= 0.5) {
      const sm = sample(x, z), y = sm.h, dF = tex(r.depth, x, z), w = tex(r.wave, x, z);
      const shore = ss(-1.97, -1.8, dF) * w, sub = ss(-0.4, -0.06, y);
      const t = [(1 - ss(-0.02, 0.1, y)) * shore * sub * 0.72, (y < 0 ? 0.9 : 0) * shore * sub, ss(-0.02, 0.35, 9 * (1 - ss(-1.95, -1.7, dF)) + dF * ss(-1.95, -1.7, dF))];
      const deep = y < -0.5;
      if (deep && prev) for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(t[k] - prev[k]));
      prev = deep ? t : null;
      if (sm.riv && y < -1) { river++; if (w > 0.5) riverSurf++; }
    }
  }
  ok('across the river mouth the water and the bed under it shade the same either side (no line in the water)', worst < 0.05, `(largest step ${worst.toFixed(3)})`);
  ok('the surf stays out of the river (easing out over its mouth)', river > 50 && riverSurf / river < 0.15 && SURF_GLSL.includes('* seaW(p);') && terr.includes('float sub = smoothstep(-.4, -.06, vWP.y);'), `(${riverSurf} of ${river} river points with surf)`);
}
ok('the foam a wave leaves on the sand lies in a ragged band at the top of its reach, not over all the wet sand', terr.includes('(.12 + .88 * exp(-pow((qq - .88) / .13, 2.)))'));
// the water's edge on the sand: each wave runs up unevenly (tongues a few metres apart, different every wave) and
// little waves wash in between, so the edge is never one straight or repeating line. Worked out with the shader's own
// noise (a mirror of sf_h / sf_n / surfR), along 60 m of beach.
{
  const fr = (x) => x - Math.floor(x);
  const sfh = (x, y) => { let px = fr(x * 234.34), py = fr(y * 435.345); const d = px * (px + 34.23) + py * (py + 34.23); px += d; py += d; return fr(px * py); };
  const sfn = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); return (sfh(ix, iy) * (1 - fx) + sfh(ix + 1, iy) * fx) * (1 - fy) + (sfh(ix, iy + 1) * (1 - fx) + sfh(ix + 1, iy + 1) * fx) * fy; };
  const reach = (k, x, z) => { const lobes = (sfn(x * .085 + k * 3.1, z * .085 - k * 2.3) - .5) * .95 + (sfn(x * .27 - k * 5.7, z * .27 + k * 4.1) - .5) * .5; return Math.max(.06, (.24 + .28 * sfn(x * .025 + k * 1.7, z * .025 - k * .9)) * (1 + lobes)); };
  const line = (k) => { const r = []; for (let x = 0; x <= 60; x += 0.5) r.push(reach(k, x, 0)); return r; };
  const a = line(10), b = line(11);
  const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length, sd = (v) => Math.sqrt(mean(v.map((x) => (x - mean(v)) ** 2)));
  // up a 1-in-14 beach, a reach of r m above the sea is r × 14 m up the sand
  const tongues = sd(a.map((r) => r * 14)), differ = mean(a.map((r, i) => Math.abs(r - b[i]) * 14));
  let turns = 0; for (let i = 2; i < a.length; i++) if ((a[i] - a[i - 1]) * (a[i - 1] - a[i - 2]) < 0) turns++;
  ok('each wave runs up unevenly: tongues of water and short falls along the beach (a metre or more either way)', tongues > 0.8 && turns >= 8, `(spread ${tongues.toFixed(2)} m, ${turns} turns in 60 m)`);
  ok('and every wave differently (the edge is never the same line twice)', differ > 0.8, `(${differ.toFixed(2)} m apart on average)`);
  ok('little waves wash in between the big ones, so the edge keeps moving', SURF_GLSL.includes('float surfR2(float k, vec2 p)') && SURF_GLSL.includes('float surfCycle2(vec2 p)') && terr.includes('surfR2(k2, p) * runUp(c2 - k2)'));
}
// the water's own surface along banks (a river's, a swamp's, the sea's): it may rise with a wave only over water;
// over the bank it must stay at the water's level, under the ground. (A trough's floor guard once lifted it by half
// the bank's height, and the surface's triangles stuck up out of every bank in a row of blue teeth.) Worked out with
// the vertex shader's own rule over the narrows' banks, a vertex every 0.8 m, the guard read from ocean.js itself.
{
  const cx = -270, cz = 130, N = 128, SPAN = 280, x0 = cx - 140, z0 = cz - 140, cell = SPAN / N;
  const c0 = runJob(coarseJob(cx - 200, cz - 200, 400, 64));
  const r = runJob(fineJob(x0, z0, SPAN, N, { x0: cx - 200, z0: cz - 200, span: 400, n: 64, shore: c0.shore }));
  const tex = (a, x, z) => { const u = (x - x0) / cell - 0.5, v = (z - z0) / cell - 0.5, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j; const g = (ii, jj) => a[Math.min(N - 1, Math.max(0, jj)) * N + Math.min(N - 1, Math.max(0, ii))]; return (g(i, j) * (1 - fu) + g(i + 1, j) * fu) * (1 - fv) + (g(i, j + 1) * (1 - fu) + g(i + 1, j + 1) * fu) * fv; };
  const guard = ocean.match(/vShoal = max\(vShoal, (.*?)\);/);
  const lift = (d) => Math.max(0, guard[1] === '-max(vSeaD, 0.) * .5' ? Math.max(d, 0) * -0.5 : -d * 0.5); // (a wave's own lift is ~0 off the water)
  let banks = 0, poke = 0;
  for (let z = z0 + 10; z < z0 + SPAN - 10; z += 0.8) for (let x = x0 + 10; x < x0 + SPAN - 10; x += 0.8) {
    const h = sample(x, z).h; if (h < 0.1 || h > 2.5) continue; // (bank: above the water and its 6 cm bob)
    const d = tex(r.depth, x, z); if (d < -1.5) continue;
    banks++; if (0.06 + lift(d) > h) poke++;
  }
  ok('the water\'s surface never sticks up out of a bank (river, swamp or sea)', !!guard && banks > 500 && poke === 0, `(${banks} bank points, ${poke} poking out)`);
}
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
