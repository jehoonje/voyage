// Headless checks for the dust devils (dustDevils.js, dustDevilsView.js):
//   · born only on hot bare ground (the desert, the salt flats), only through a clear afternoon, never by night;
//   · the same devils for every player (from the shared clock and the world's hash), walking smoothly with the day's
//     wind, spinning up and dying away, and gone when they walk off onto cooler ground;
//   · a lens's hot spot throws up glittering glass whirls of its own, born where the spot burns;
//   · the air in them: a Rankine vortex (the fastest wind at the core's edge), an updraft strongest in the heart that a
//     paraglider rides up, a push round and in on foot;
//   · wired in: the glider's lift, the walk's push, the roar, the toasts in Korean.
//
//   node tools/dust-devil-test.mjs
import { readFileSync } from 'fs';
import { devilsNear, devilOf, devilAt, lensDevilOf, devilGround, afternoon, windOf, swirl, updraft, devilLift, devilPush, CELL, SLOT, DAY_SECS, MAX_LIFE } from '../src/dustDevils.js';
import { LENSES, lensSpot, lightDir } from '../src/lens.js';
import { sample, biome } from '../src/world.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const sky = readFileSync(new URL('../src/sky.js', import.meta.url), 'utf8');
ok('the shared day is as long as the sky has it', sky.includes(`export const DAY_LENGTH = ${DAY_SECS};`));
ok('a devil is always gone before the slot after next ends', 0.8 * SLOT + MAX_LIFE <= 3 * SLOT);
ok('afternoons only', afternoon(0.55) === 1 && afternoon(0.3) === 0 && afternoon(0.9) === 0 && afternoon(0.1) === 0);

// desert and other cells
const desert = [], green = [];
for (let i = -40; i < 40; i += 2) for (let j = -40; j < 40; j += 2) {
  const g = devilGround((i + 0.5) * CELL, (j + 0.5) * CELL);
  if (g === 1) desert.push([i, j]); else if (g === 0) green.push([i, j]);
}
ok('there is desert to look at, and other ground', desert.length > 20 && green.length > 200, `(${desert.length} desert cells, ${green.length} others)`);

const day0 = 1000;
let deserts = 0, greens = 0, nights = 0, mornings = 0;
for (let k = Math.floor(day0 * DAY_SECS / SLOT); k < Math.floor((day0 + 1) * DAY_SECS / SLOT); k++) {
  for (const [i, j] of desert.slice(0, 40)) {
    const dv = devilOf(i, j, k);
    if (!dv) continue;
    deserts++;
    const t = (dv.birth / DAY_SECS) % 1;
    if (t < 0.25 || t > 0.8) nights++;
    if (t < 0.4) mornings++;
  }
  for (const [i, j] of green.slice(0, 200)) if (devilOf(i, j, k)) greens++;
}
ok('the desert grows them, a few a day in each cell', deserts > 40, `(${deserts} in 40 cells over a day)`);
ok('never on green ground or the sea', greens === 0);
ok('never by night or in the morning', nights === 0 && mornings === 0);

// alive at once, near a desert spot at mid-afternoon
let alive = 0, spots = 0;
for (const [i, j] of desert.slice(0, 30)) { spots++; alive += devilsNear((i + 0.5) * CELL, (j + 0.5) * CELL, day0 + 0.55, 1600).length; }
ok('a mid-afternoon in the desert: a few in sight', alive / spots > 1, `(${(alive / spots).toFixed(1)} within 1.6 km on average)`);
const night = devilsNear((desert[0][0] + 0.5) * CELL, (desert[0][1] + 0.5) * CELL, day0 + 0.95, 1600);
ok('none at night', night.length === 0);

// the same for everyone, and smooth
const busy = desert.find(([i, j]) => devilsNear((i + 0.5) * CELL, (j + 0.5) * CELL, day0 + 0.55, 1600).length > 0);
const a = devilsNear((busy[0] + 0.5) * CELL, (busy[1] + 0.5) * CELL, day0 + 0.55, 1600), b = devilsNear((busy[0] + 0.5) * CELL, (busy[1] + 0.5) * CELL, day0 + 0.55, 1600);
ok('the same devils for every player', JSON.stringify(a) === JSON.stringify(b) && a.length > 0);
let maxStep = 0, grows = false, dies = false, sizesOk = true, spins = new Set();
for (const [i, j] of desert.slice(0, 40)) for (let k = Math.floor((day0 + 0.5) * DAY_SECS / SLOT); k < Math.floor((day0 + 0.6) * DAY_SECS / SLOT); k++) {
  const dv = devilOf(i, j, k);
  if (!dv) continue;
  spins.add(Math.sign(dv.V));
  if (dv.R < 2 || dv.R > 7.5 || dv.H < 50 || dv.H > 300 || dv.life > MAX_LIFE) sizesOk = false;
  let last = null;
  for (let s = dv.birth; s < dv.birth + dv.life; s += 1) {
    const at = devilAt(dv, s);
    if (at && last) maxStep = Math.max(maxStep, Math.hypot(at.x - last.x, at.z - last.z));
    if (at && at.age < dv.life * 0.1 && at.k < 0.9) grows = true;
    if (at && at.age > dv.life * 0.85 && at.k < 0.6) dies = true;
    last = at;
  }
}
ok('it walks smoothly (a few metres a second)', maxStep > 0.5 && maxStep < 9, `(${maxStep.toFixed(1)} m in a second at most)`);
ok('it spins up and dies away', grows && dies);
ok('a real size: a few metres across, a hundred or so tall', sizesOk);
ok('they turn either way round', spins.has(1) && spins.has(-1));
const w = windOf(day0 + 0.5);
ok("the day's wind: a breeze", w.v >= 2.2 && w.v <= 4.6);
// it dies on cooler ground
let offGround = 0, onGreen = 0;
for (const [i, j] of desert.slice(0, 40)) for (let k = Math.floor((day0 + 0.45) * DAY_SECS / SLOT); k < Math.floor((day0 + 0.65) * DAY_SECS / SLOT); k++) {
  const dv = devilOf(i, j, k);
  if (!dv) continue;
  for (let s = dv.birth; s < dv.birth + dv.life; s += 7) { const at = devilAt(dv, s); if (!at) continue; if (devilGround(at.x, at.z) === 0) onGreen++; } offGround++;
}
ok('never alive over cooler ground', onGreen === 0, `(${offGround} devils followed)`);

// lens devils
let lensBorn = 0, atSpot = true, glints = true;
for (let n = 0; n < LENSES.length; n++) for (let k = Math.floor(day0 * DAY_SECS / SLOT); k < Math.floor((day0 + 3) * DAY_SECS / SLOT); k++) {
  const dv = lensDevilOf(n, k);
  if (!dv) continue;
  lensBorn++;
  const s = lensSpot(LENSES[n], lightDir((dv.birth / DAY_SECS) % 1).d);
  if (!s || Math.hypot(s.x - dv.x0, s.z - dv.z0) > 0.01 || s.conc < 40) atSpot = false;
  if (dv.glint !== 1) glints = false;
}
ok("a lens's hot spot throws up glass whirls, a few a day", lensBorn >= LENSES.length * 3 && lensBorn < LENSES.length * 3 * 12, `(${lensBorn} over three days at ${LENSES.length} lenses)`);
ok('born in the spot while it burns hot, full of glass grit', atSpot && glints);
let lensLive = 0;
for (let n = 0; n < LENSES.length; n++) for (let f = 0.4; f < 0.62; f += 0.01) for (const d of devilsNear(LENSES[n].x, LENSES[n].z, day0 + f, 300)) if (d.glint) { lensLive++; if (Math.hypot(d.x - LENSES[n].x, d.z - LENSES[n].z) > 110) atSpot = false; }
ok('seen over the bed, and gone off it', lensLive > 0 && atSpot, `(${lensLive} sightings)`);

// the air
ok('Rankine: the fastest wind at the core edge', swirl(3, 3, 10) === 10 && swirl(1.5, 3, 10) === 5 && swirl(6, 3, 10) === 5 && swirl(30, 3, 10) === 1);
const dv = { R: 4, H: 120, w: 5, V: 12, k: 1 };
ok('the updraft: strongest in the heart, nothing far off', updraft(0, 10, dv) > 4.5 && updraft(8, 10, dv) < updraft(0, 10, dv) && Math.abs(updraft(200, 10, dv)) < 0.01);
ok('a ring of sinking air round it', updraft(3 * dv.R * 1.75, 10, dv) < 0);
ok('the thermal goes on above the dust, then fades', updraft(0, dv.H * 2, dv) > 2 && updraft(0, dv.H * 6, dv) < 0.5);
const [i0, j0] = desert[0], gx = (i0 + 0.5) * CELL, gz = (j0 + 0.5) * CELL, g = sample(gx, gz).h;
const one = [{ ...dv, x: gx, z: gz }];
ok('a paraglider over it is carried up', devilLift(one, gx + 2, g + 60, gz) > 3);
ok('away from it, no lift', devilLift(one, gx + 400, g + 60, gz) === 0);
const push = devilPush(one, gx + 4, gz);
ok('on foot it shoves you round it (and a little in)', Math.abs(push.z) > 8 && push.x < 0, `(${push.x.toFixed(1)}, ${push.z.toFixed(1)} m/s)`);
ok('far off, no push', (() => { const p = devilPush(one, gx + 100, gz); return p.x === 0 && p.z === 0; })());

// wired in
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), glider = readFileSync(new URL('../src/glider.js', import.meta.url), 'utf8');
const physics = readFileSync(new URL('../src/physics.js', import.meta.url), 'utf8'), ko = readFileSync(new URL('../src/i18n/ko.js', import.meta.url), 'utf8');
const view = readFileSync(new URL('../src/dustDevilsView.js', import.meta.url), 'utf8'), snd = readFileSync(new URL('../src/soundscape.js', import.meta.url), 'utf8');
ok('the glider rides their lift', glider.includes('const target = -sink + lift + therm;') && main.includes('thermal: (x, y, z) => devilLift(devils.list, x, y, z)'));
ok('the walk feels their push', physics.includes('if (P.wind && P.grounded && !P.swim && !P.hooked) { tx += P.wind.x; tz += P.wind.z; }') && main.includes('P.wind = devilWind.x || devilWind.z ? devilWind : null;'));
ok('rain and cloud lay the dust', main.includes("clear * (1 - Math.min(1, (sky.rain || 0) * 2))"));
ok('the grains spin as the vortex does', view.includes('float om = V * (r < Rh ? 1. / Rh : Rh / (r * r));'));
ok('a roar close by', snd.includes('const roar = Math.max(storm, whirl * 0.55);'));
ok('said in Korean', ["'Dust devil': '모래 회오리'", "'A whirl of sand walks across the hot ground':", "'Open your wing over it and the hot air carries you up':", "\"The lens's hot spot spun up a whirlwind\":", "'Glass grit from the bed glitters in it':"].every((k) => ko.includes(k)));
// every uniform the grains' shader reads holds what WebGL can take (a number, a vector or colour, or a list of them):
// a uniform holding another uniform froze the game on an iPhone (uniform3fv got an object)
globalThis.matchMedia = globalThis.matchMedia || (() => ({ matches: false }));
const THREE = await import('three');
const { createDustDevils } = await import('../src/dustDevilsView.js');
const sc = new THREE.Scene();
createDustDevils(sc);
const mat = sc.children[sc.children.length - 1].material;
const good = (v) => typeof v === 'number' || (v && (v.isVector2 || v.isVector3 || v.isVector4 || v.isColor)) || (Array.isArray(v) && v.every(good));
const bad = Object.entries(mat.uniforms).filter(([, u]) => !good(u.value)).map(([k]) => k);
ok('every uniform of the grains holds a value WebGL takes', bad.length === 0, bad.join(', '));
void biome;
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
