// A bed of noise that goes round without a seam (끊김 없는 바탕 소리). A stretch of noise looped as it is clicks where its end meets
// its beginning; faded out and in there, it dips, once each time round, which is heard as a beat. So its last moments are laid
// under its first, one going as the other comes (at equal power, noise being noise), and the end runs straight on into the start.
/** fill out with n samples that loop. low (0..1): how much of each step is kept from the last, for a duller noise */
export function loopNoise(n, lap, low = 0, rnd = Math.random) {
  const raw = new Float32Array(n + lap), out = new Float32Array(n), k = 1 - low, up = low ? 1 / Math.sqrt(k / (2 - k)) : 1; let q = 0;
  for (let i = -Math.min(4000, n); i < raw.length; i++) { q += (rnd() * 2 - 1 - q) * k; if (i >= 0) raw[i] = q * up; } // (run in first, so it starts as loud as it goes on)
  for (let i = 0; i < n; i++) { if (i >= lap) { out[i] = raw[i]; continue; } const a = (i / lap) * Math.PI / 2; out[i] = raw[i] * Math.sin(a) + raw[n + i] * Math.cos(a); }
  return out;
}
/** a source that plays it for ever: { node } ready to connect and start */
export function noiseSource(ctx, secs = 4, low = 0) {
  const n = Math.round(ctx.sampleRate * secs), b = ctx.createBuffer(1, n, ctx.sampleRate); b.getChannelData(0).set(loopNoise(n, Math.round(n * 0.2), low));
  const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; return s;
}
