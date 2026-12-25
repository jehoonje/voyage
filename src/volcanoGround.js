// What the burning ring's ground looks like (volcano.js has its shape): put into the land's own material (terrainMaterial.js
// createTerrainMaterial({ fire: true })), which only the squares that reach into the ring wear (chunks.js), so the rest of
// the world is drawn exactly as it was.
//
//   ash        fine and black, wind-laid, a scatter of cinders on it; old lava showing through in ropes and slabs
//   rock       the land's rock texture dyed dark, rust in its hollows
//   dead sea   mud dried into plates that curl at their rims, plates within plates; salt drawn up along the cracks, and lying
//              white where the last water went
//   lava       a skin of black slag over it that tears along the way it runs; hottest where it is torn, at its banks and in
//              the thick of the stream; its light on the ground beside it, and embers in the cracks there
//
// aV: x how much of the ring this is, y metres in from the lava's edge (< 0 off it), z the dead sea's floor, w salt.
export const FIRE_HEAD = /* glsl */ `
varying vec4 vV; vec3 fGlow = vec3(0.);
/** cells of a plane: x how far to the nearest crack between two, y which one */
vec2 plates(vec2 p){
  vec2 n = floor(p), f = fract(p); float a = 9., b = 9., id = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)), r = g + vec2(h21(n + g), h21(n + g + 17.)) * .86 + .07 - f; float d = dot(r, r);
    if (d < a) { b = a; a = d; id = h21(n + g + 5.); } else b = min(b, d);
  }
  return vec2(sqrt(b) - sqrt(a), id);
}
float rdg(vec2 p){ return 1. - abs(vn(p) * 2. - 1.); }
/** the slag on the lava at q: how hot it shows, 0 (black) … 1 */
float slag(vec2 q, float fine){
  vec2 w = q + vec2(vn(q * .45), vn(q * .45 + 9.)) * 2.2; float a = rdg(w * .42), b = rdg(w * 1.15 + 4.), c = rdg(w * 3.3 - 7.);
  return a * a * a * a * .8 + b * b * b * b * b * .5 + c * c * c * c * c * .22 * fine + (vn(q * .2 + 3.) - .5) * .35;
}
vec3 heatC(float h){ vec3 c = mix(vec3(.012, .009, .01), vec3(.3, .024, .004), smoothstep(.16, .44, h)); c = mix(c, vec3(.98, .23, .018), smoothstep(.4, .7, h)); return mix(c, vec3(1.28, .7, .16), smoothstep(.72, 1.1, h)); } // (kept from blazing: what is much over 1 post.js burns out to white)
`;
export const FIRE_FRAG = /* glsl */ `
if (vV.x > .002) {
  vec2 p = vWP.xz; float near = 1. - smoothstep(10., 42., vDist), mid = 1. - smoothstep(50., 190., vDist), k = vV.x, n1 = fb(p * .13), n2 = fb(p * .9 + 3.), n3 = vn(p * 6.3), up = vNy;
  float lv = vV.y + (n2 - .5) * 2.1 + (n3 - .5) * .5 * near - 9. * smoothstep(.975, .84, up) * smoothstep(60., 32., vWP.y), // (out on the plain it lies level between its banks: none of it stands up their sides)
    dead = smoothstep(.25, .7, vV.z + (n2 - .5) * .3);
  float steep = 1. - smoothstep(.62, .86, up), rock = clamp(max(steep, smoothstep(.35, .75, vW.z + (n2 - .5) * .6)) * (1. - dead * .8), 0., 1.);
  float bump = 0.; tRockW *= 1. - k;
  // ash
  float grain = h21(floor(p * 34.)), cg = h21(floor(p * 5.)); vec2 cf = fract(p * 5.) - .5; float cinder = step(.8, cg) * smoothstep(.34, .18, length(cf - (vec2(h21(floor(p * 5.) + 3.), cg) - .5) * .3)) * near;
  float drift = sin(dot(p, vec2(.83, .56)) * 2.4 + n1 * 11. + n2 * 3.) * .5 + .5;
  vec3 col = diffuseColor.rgb * (.72 + .5 * n1 + .22 * n2) * (1. + (grain - .5) * .3 * near) * mix(1., .84 + .32 * drift, mid * .7);
  col = mix(col, col * mix(vec3(.55), vec3(1.9, 1.55, 1.5), h21(floor(p * 5.) + 8.)), cinder); bump += cinder * .035 + drift * .025 * near + (n2 - .5) * .16;
  // old lava under it: slag, broken small, black
  float slab = smoothstep(.38, .5, fb(p * .052 + 31.) + (n2 - .5) * .22) * (1. - dead); vec3 rn = vec3(0., 1., 0.), tx = vec3(1.); float tl = 1.;
  if (max(slab, rock) > .02) { tx = cliffTriplanar(vWP * 1.6, vWN, rn) / .072; tl = dot(tx, vec3(.33)); }
  if (slab > .01) {
    vec2 w = p + (vec2(vn(p * .8), vn(p * .8 + 7.)) - .5) * 1.2, pl = plates(w * .55), ps = plates(w * 2.1 + 3.); float seam = 1. - smoothstep(.02, .12, pl.x), chip = (1. - smoothstep(.02, .16, ps.x)) * near;
    vec3 sc = vec3(.068, .064, .068) * (.55 + .6 * pl.y + .4 * n2) * mix(1., tl * 1.15, .9 * (1. - smoothstep(120., 420., vDist))) * (1. - .6 * seam) * (1. - .4 * chip); sc = mix(sc, sc * vec3(1.7, 1., .82), smoothstep(.55, .8, n1) * .5);
    float e = smoothstep(.2, .7, slab + (tl - 1.) * .2 + (pl.y - .5) * .25); col = mix(col, sc, e); tRockW = max(tRockW, e * k * .9 * (1. - smoothstep(90., 200., vDist))); tRockN = rn; bump = mix(bump, pl.y * .22 + ps.y * .07 - seam * .2 - chip * .07 + (n3 - .5) * .05, e);
  }
  // the dead sea's floor
  if (dead > .01) {
    vec2 w = p + (vec2(vn(p * .7), vn(p * .7 + 5.)) - .5) * 1.1; vec2 a = plates(w * .74), b = plates(w * 2.6 + 4.); float cw = .025 + .15 * n2 * n2 + .05 * n3, ca = 1. - smoothstep(cw * .3, cw, a.x), cb = (1. - smoothstep(.02, .06 + .14 * n3, b.x)) * near * step(.22, a.y), curl = smoothstep(.34, .1, a.x) * (1. - ca);
    vec3 mud = mix(diffuseColor.rgb, vec3(.27, .175, .13), .55) * (.5 + .6 * a.y + .5 * (n2 - .5) + .25 * (n1 - .5)) * (1. + .75 * curl) * (1. + (grain - .5) * .16 * near); mud = mix(mud, mud * vec3(.16, .13, .13), max(ca, cb * .7) * (1. - smoothstep(60., 220., vDist)));
    float s0 = vV.w + (n1 - .5) * .9 + (n2 - .5) * .5, lie = smoothstep(.62, .86, s0 + (n3 - .5) * .3 * near), vein = smoothstep(.16, .6, s0) * smoothstep(.34, .05, a.x) * smoothstep(.35, .6, vn(p * 1.7 + 8.));
    vec3 salt = vec3(.56, .5, .47) * (.55 + .6 * n2 + .25 * n3); mud = mix(mud, salt * (1. - .42 * ca), clamp(lie * (.55 + .45 * smoothstep(.02, .2, a.x)) + vein * .55, 0., 1.));
    mud *= 1. - .5 * (1. - smoothstep(-.1, .45, vWP.y)); // (wet, by the pools)
    col = mix(col, mud, dead); bump = mix(bump, curl * .07 - ca * .12 - cb * .05 + lie * n3 * .03, dead); rock *= 1. - dead * .6;
  }
  // bare rock
  if (rock > .02) {
    float bd = vn(vec2(vWP.y * .55, (p.x + p.y) * .012));
    vec3 rc = mix(vec3(.05, .043, .046), vec3(.125, .092, .082), bd * .7 + n2 * .3) * mix(1., tl, .9 * (1. - smoothstep(120., 420., vDist))); rc = mix(rc, rc * vec3(2.2, .85, .6), smoothstep(.55, .8, n1) * .5);
    rc = mix(rc, col, smoothstep(.72, .95, up) * smoothstep(.4, .62, n2) * .7); // (ash lying on its ledges)
    float e = smoothstep(.25, .7, rock + (tl - 1.) * .14); col = mix(col, rc, e); tRockW = max(tRockW, e * k * (1. - smoothstep(90., 200., vDist))); tRockN = rn; bump *= 1. - e;
  }
  // the lava's light on what lies beside it, and embers in the cracks there
  float L = smoothstep(-.12, .3, lv), by = min(lv, 0.), flick = .86 + .14 * sin(uTime * 1.7 + n1 * 20.);
  fGlow += (col * 7. + .02) * vec3(1., .24, .045) * (exp(by / 2.2) * .85 + exp(by / 9.) * .3) * flick * (1. - L);
  if (lv > -13. && vDist < 130.) { float e = pow(rdg(p * 1.3 + n2 * .7), 26.) * .8 + pow(rdg(p * 3.4 - n2), 30.) * .7; e *= smoothstep(.42, .62, vn(p * .8 - 5.)) * smoothstep(-11., -.5, lv) * smoothstep(.35, .6, vn(p * .23 + 11.) + .35 * smoothstep(-5., 0., lv)) * (1. - smoothstep(70., 130., vDist)); fGlow += vec3(1.05, .24, .02) * e * (.6 + .4 * sin(uTime * 2.3 + n3 * 9.)) * (1. - L); }
  // the lava
  if (L > .001) {
    // (it goes the way the ground falls; where that is hardly at all, a way of its own that wanders slowly from place to place)
    float wa = vn(p * .009 + 60.) * 12.6, sl = length(vWN.xz); vec2 dn = normalize(mix(vec2(cos(wa), sin(wa)), vWN.xz / max(sl, 1e-3), smoothstep(.1, .3, sl))); float v = .3 + min(sl, .6) * 1.1, t0 = uTime * .21, a0 = fract(t0), a1 = fract(t0 + .5), wt = abs(a0 * 2. - 1.);
    float h = mix(slag(p - dn * v * a0 * 2.4 + floor(t0) * 3.7, near), slag(p - dn * v * a1 * 2.4 + floor(t0 + .5) * 5.3 + 11., near), wt);
    float deep = smoothstep(1., 9., lv), rim = exp(-max(lv, 0.) * 1.5);
    h = h * 1.05 - .05 + deep * .5 * (vn(p * .11 - dn * uTime * .03) - .42) + rim * .32 + min(sl, .5) * .35; h = mix(h, slag((p - dn * v * uTime * .1) * .28, 1.) * 1.08 + rim * .2, smoothstep(60., 200., vDist) * .8); // (from further off, by its larger rafts: never a smooth band) h += .04 * sin(uTime * .9 + n1 * 14.);
    col = mix(col, vec3(.022, .018, .02) * (.7 + .7 * n3), L); fGlow += heatC(h) * L; bump = mix(bump, -h * .16, L); tRockW *= 1. - L * k; tWet *= 1. - L;
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, col, k); fGlow *= k; tBump = mix(tBump, bump * (1. - smoothstep(25., 95., vDist)), k); tPud *= 1. - k;
}
`;
