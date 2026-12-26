// The wild animals' coats: hair you can see. Three things make it, none of them see-through (a see-through layer is
// drawn over and over on a phone, a solid one once):
//
//   · tufts: thousands of thin solid blades grown over the near body the way its hair lies (tools/animals gives every
//     spot its hair's direction and length), so a wolf's ruff or a boar's mane breaks the outline. They stand in the
//     index in a shuffled order, so drawing fewer of them as an animal gets further off thins the coat evenly;
//   · a small tiling picture of hair (its shading and its slope in one), laid along each part of the body, for the
//     hair between the tufts;
//   · light round the edge where the hair catches it, by day (none of its own at night).
// Colour comes from the corners (painted by the sculptor); the colour's fourth part is how glossy a spot is, so eyes,
// noses and hooves shine without a second material (one draw for the whole animal).
import * as THREE from 'three';

const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** the tiling picture of hair, N x N: rg = slope, b = how light. Made by hand (no canvas), so tests see the same */
export function furPixels(N = 256, seed = 7) {
  const h = new Float32Array(N * N), R = rng(seed);
  // locks: hairs lie in bunches, each bunch leaning its own way, thick at the root and tapering to a point
  const strand = (x0, y0, len, w, lean, lift, wave) => {
    for (let i = 0; i <= len; i++) {
      const u = i / len, x = x0 + lean * i + Math.sin(u * 3 + wave) * 1.6, r = w * (1 - u * 0.75), y = Math.round(y0 + i), a = lift * Math.sin(Math.min(1, u * 1.15 + 0.08) * Math.PI);
      for (let k = Math.floor(x - r - 1); k <= x + r + 1; k++) {
        const d = Math.abs(k - x) / (r + 0.5); if (d >= 1) continue;
        const j = (((y % N) + N) % N) * N + (((k % N) + N) % N), v = a * (1 - d * d) + u * 0.12;
        if (v > h[j]) h[j] = v;
      }
    }
  };
  for (let i = 0; i < N * 3.2; i++) { // bunches of hairs
    const bx = R() * N, by = R() * N, lean = (R() - 0.5) * 0.36, lift = 0.35 + R() * 0.5, n = 7 + R() * 6, wv = R() * 6;
    for (let k = 0; k < n; k++) strand(bx + (R() - 0.5) * 11, by + R() * 10, N * (0.09 + R() * 0.13), 0.55 + R() * 0.7, lean + (R() - 0.5) * 0.1, lift * (0.75 + R() * 0.4), wv);
  }
  const out = new Uint8Array(N * N * 4), at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  let mean = 0; for (const v of h) mean += v; mean /= N * N;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, dx = (at(x + 1, y) - at(x - 1, y)) * 0.8, dy = (at(x, y + 1) - at(x, y - 1)) * 0.8;
    out[i] = 127.5 - Math.max(-1, Math.min(1, dx)) * 127; out[i + 1] = 127.5 - Math.max(-1, Math.min(1, dy)) * 127;
    out[i + 2] = Math.max(0, Math.min(255, 128 + (at(x, y) - mean) * 210)); out[i + 3] = 255;
  }
  return { data: out, size: N };
}
export function furTexture() {
  const { data, size } = furPixels();
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** the file's colours (linear light) as the world wants them: written as they are seen, and its lights add up to some
 *  1.7 in the open (main.js, sky.js). In place; the fourth part, the gloss, is left alone */
export const LIT = 0.82;
export function litColours(geo) {
  const c = geo.attributes.color, n = c.count, out = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.pow(c.getComponent(i, k), 1 / 2.2) * LIT * 65535; out[i * 4 + 3] = c.getW(i) * 65535; }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 4, true));
  return geo;
}

/** The body with its tufts grown on. geo: the near level (litColours done, _hair); o: { tufts, wide (m), lift, tip
 *  (how much lighter the points are), grizzle (some hairs far darker or lighter), min (no tufts where hair is shorter, m) }.
 *  Returns a new geometry; userData.skin = how many of its indices are the body itself (the tufts come after). */
export function growTufts(geo, o, seed = 11) {
  const A = geo.attributes, idx = geo.index.array, nv = A.position.count, nt = idx.length / 3, R = rng(seed), min = o.min ?? 0.01;
  const pos = A.position.array, nor = A.normal.array, uv = A.uv.array, col = A.color.array, si = A.skinIndex.array, sw = bytes(A.skinWeight), hair = A._hair.array, HL = 0.15 / 127;
  // where: over the skin by area, more where the hair is long
  const cum = new Float32Array(nt); let sum = 0;
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2, l = (hair[a / 3 * 4 + 3] + hair[b / 3 * 4 + 3] + hair[c / 3 * 4 + 3]) * HL / 3;
    sum += l < min ? 0 : area * (0.5 + l / 0.05); cum[t] = sum;
  }
  const n = o.tufts, N = nv + n * 3;
  const P = new Float32Array(N * 3), Q = new Float32Array(N * 3), C = new Uint16Array(N * 4), U = new Float32Array(N * 2), J = new Uint8Array(N * 4), W = new Uint8Array(N * 4), I = new Uint16Array(idx.length + n * 3);
  P.set(pos); Q.set(nor); U.set(uv); C.set(col); J.set(si); W.set(sw); I.set(idx);
  const c16 = (v) => (v < 0 ? 0 : v > 65535 ? 65535 : v);
  let v = nv, q = idx.length;
  for (let k = 0; k < n; k++) {
    // (a low-discrepancy walk over the area: even at every count, so fewer of them is a thinner coat, not a patchy one)
    const s = ((k * 0.6180339887 + 0.37) % 1) * sum; let lo = 0, hi = nt - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m + 1; else hi = m; }
    let r1 = R(), r2 = R(); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; } const r0 = 1 - r1 - r2;
    const a = idx[lo * 3], b = idx[lo * 3 + 1], c = idx[lo * 3 + 2], big = r0 > r1 && r0 > r2 ? a : r1 > r2 ? b : c;
    const at = (z, m, e) => z[a * m + e] * r0 + z[b * m + e] * r1 + z[c * m + e] * r2;
    const px = at(pos, 3, 0), py = at(pos, 3, 1), pz = at(pos, 3, 2), cr = at(col, 4, 0), cg = at(col, 4, 1), cb = at(col, 4, 2);
    let mx = at(nor, 3, 0), my = at(nor, 3, 1), mz = at(nor, 3, 2), hx = at(hair, 4, 0), hy = at(hair, 4, 1), hz = at(hair, 4, 2);
    const l = at(hair, 4, 3) * HL * (0.7 + R() * 0.6), ml = Math.hypot(mx, my, mz) || 1, hl = Math.hypot(hx, hy, hz) || 1, lift = o.lift * (0.6 + R() * 0.8), sway = (R() - 0.5) * 0.5;
    mx /= ml; my /= ml; mz /= ml; hx /= hl; hy /= hl; hz /= hl;
    // across the hair, in the skin
    let sx = my * hz - mz * hy, sy = mz * hx - mx * hz, sz = mx * hy - my * hx; const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
    let dx = hx + mx * lift + sx * sway, dy = hy + my * lift + sy * sway, dz = hz + mz * lift + sz * sway; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
    const wd = o.wide * (0.6 + R() * 0.8) * Math.min(1, 0.45 + l / 0.05) * 0.5, tone = 0.92 + R() * 0.16, g = R(), gr = g < o.grizzle * 0.5 ? 0.66 : g > 1 - o.grizzle * 0.5 ? 1.24 : 1;
    for (let j = 0; j < 3; j++) {
      const i = v + j, side = j === 0 ? -wd : j === 1 ? wd : 0, along = j === 2 ? l : -0.15 * l, sink = j === 2 ? 0 : -0.002;
      P[i * 3] = px + sx * side + dx * along + mx * sink; P[i * 3 + 1] = py + sy * side + dy * along + my * sink; P[i * 3 + 2] = pz + sz * side + dz * along + mz * sink;
      // (lit like the coat under it, a little rounder across the blade)
      const e = Math.sign(side) * 0.35, d = j === 2 ? 0.15 : -0.1, nx = mx * 0.75 + sx * e + dx * d, ny = my * 0.75 + sy * e + dy * d, nz = mz * 0.75 + sz * e + dz * d, nl = Math.hypot(nx, ny, nz) || 1;
      Q[i * 3] = nx / nl; Q[i * 3 + 1] = ny / nl; Q[i * 3 + 2] = nz / nl;
      const f = j === 2 ? tone * o.tip * gr : tone * 0.9;
      C[i * 4] = c16(cr * f); C[i * 4 + 1] = c16(cg * f); C[i * 4 + 2] = c16(cb * f); C[i * 4 + 3] = 0;
      U[i * 2] = uv[big * 2] + side * 3; U[i * 2 + 1] = uv[big * 2 + 1] + along * 3;
      for (let z = 0; z < 4; z++) { J[i * 4 + z] = si[big * 4 + z]; W[i * 4 + z] = sw[big * 4 + z]; }
      I[q++] = i;
    }
    v += 3;
  }
  return { P, Q, U, C, J, W, I, skin: idx.length };
}
const bytes = (a) => (a.array instanceof Uint8Array ? a.array : Uint8Array.from({ length: a.count * 4 }, (_, i) => Math.round(a.getComponent(i >> 2, i & 3) * 255)));

/** One geometry holding every level of an animal, drawn a stretch at a time: levels = the file's three meshes'
 *  geometries (near to far), o = its coat. Returns it with userData: { skin, tufts (indices), levels: [[start, count] of the middle and the far one] } */
export function coatGeometry(levels, o) {
  for (const g of levels) litColours(g);
  const near = growTufts(levels[0], o), parts = [near, ...levels.slice(1).map((g) => { const A = g.attributes; return { P: A.position.array, Q: A.normal.array, U: A.uv.array, C: A.color.array, J: A.skinIndex.array, W: bytes(A.skinWeight), I: g.index.array }; })];
  const join = (k, T) => { const out = new T(parts.reduce((n, p) => n + p[k].length, 0)); let at = 0; for (const p of parts) { out.set(p[k], at); at += p[k].length; } return out; };
  const I = join('I', Uint16Array), ranges = []; let first = near.P.length / 3, at = near.I.length;
  for (const p of parts.slice(1)) { for (let i = 0; i < p.I.length; i++) I[at + i] += first; ranges.push([at, p.I.length]); at += p.I.length; first += p.P.length / 3; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(join('P', Float32Array), 3)); g.setAttribute('normal', new THREE.BufferAttribute(join('Q', Float32Array), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(join('U', Float32Array), 2)); g.setAttribute('color', new THREE.BufferAttribute(join('C', Uint16Array), 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(join('J', Uint8Array), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(join('W', Uint8Array), 4, true));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  g.userData = { skin: near.skin, tufts: near.I.length - near.skin, levels: ranges };
  return g;
}
/** the same corners with a stretch of its own (each animal draws its own level) */
export function ownStretch(g) {
  const c = new THREE.BufferGeometry();
  for (const k in g.attributes) c.setAttribute(k, g.attributes[k]);
  c.setIndex(g.index); c.userData = g.userData; c.boundingSphere = g.boundingSphere;
  return c;
}
/** how much to draw at this distance (m, as an ordinary lens sees it): all its hair close by, thinner, then the plainer
 *  bodies. Sets the geometry's stretch; returns the level (0 near .. 2 far) */
export const NEAR_M = 24, MID_M = 62;
export function stretchFor(g, d) {
  const u = g.userData;
  if (d < NEAR_M) { const k = Math.max(0, Math.min(1, (d - 7) / (NEAR_M - 7))); g.setDrawRange(0, u.skin + Math.round(u.tufts / 3 * (1 - 0.72 * k)) * 3); return 0; }
  const l = d < MID_M ? 0 : 1; g.setDrawRange(...u.levels[l]); return l + 1;
}

const FUR = { value: null };
/** the one material of every coat: diffuse light, the hair's picture, light caught round the edge, a shine where the
 *  colour's fourth part says so */
export function coatMaterial() {
  FUR.value ??= furTexture();
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  m.name = 'coat';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFur = FUR;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFur;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFur = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uFur; varying vec2 vFur;')
      .replace('#include <color_fragment>', `float gloss = vColor.a; vec4 hairs = texture2D( uFur, vFur );
	diffuseColor.rgb *= vColor.rgb * mix( .5 + hairs.b, 1., gloss );`)
      .replace('#include <normal_fragment_maps>', `
	normal *= faceDirection; // (a tuft is lit as the coat it grows from, seen from either side)
	{ vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ); vec2 s0 = dFdx( vFur ), s1 = dFdy( vFur ); vec3 a = cross( q1, normal ), b = cross( normal, q0 );
	  vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float l = max( dot( T, T ), dot( B, B ) ); vec2 n = ( hairs.xy * 2. - 1. ) * ( 1. - gloss );
	  if ( l > 0. ) normal = normalize( normal + ( T * n.x + B * n.y ) * inversesqrt( l ) ); }`)
      .replace('#include <opaque_fragment>', `
	{ vec3 V = normalize( vViewPosition ); float rim = 1. - clamp( dot( normal, V ), 0., 1. ); rim *= rim * rim;
	  outgoingLight += reflectedLight.indirectDiffuse * rim * .55;
	  if ( gloss > .02 ) { vec3 S = reflectedLight.indirectDiffuse / max( diffuseColor.rgb, vec3( .02 ) ) * ( .05 + .5 * rim );
	  #if NUM_DIR_LIGHTS > 0
	    vec3 H = normalize( directionalLights[ 0 ].direction + V ); S += directionalLights[ 0 ].color * pow( max( dot( normal, H ), 0. ), 40. + 200. * gloss ) * .5;
	  #endif
	  #if NUM_DIR_LIGHTS > 1 // (the sun is two lights that take turns: sky.js)
	    vec3 H1 = normalize( directionalLights[ 1 ].direction + V ); S += directionalLights[ 1 ].color * pow( max( dot( normal, H1 ), 0. ), 40. + 200. * gloss ) * .5;
	  #endif
	  outgoingLight += S * gloss * gloss; } }
	#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'animal-coat';
  return m;
}

/** what each coat is like (growTufts' options) */
export const COATS = {
  deer: { tufts: 4200, wide: 0.012, lift: 0.22, tip: 1.1, grizzle: 0.1, min: 0.012 },
  wolf: { tufts: 6500, wide: 0.014, lift: 0.38, tip: 1.1, grizzle: 0.45, min: 0.012 },
  bear: { tufts: 7000, wide: 0.017, lift: 0.36, tip: 1.16, grizzle: 0.16, min: 0.012 },
  boar: { tufts: 6000, wide: 0.009, lift: 0.42, tip: 1.22, grizzle: 0.4, min: 0.01 },
  rabbit: { tufts: 3600, wide: 0.005, lift: 0.3, tip: 1.08, grizzle: 0.3, min: 0.004 },
};
