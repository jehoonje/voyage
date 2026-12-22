// Thunder (천둥), made on the spot: no recording, since every one is different. Sound travels at ~343 m/s, so the
// thunder of a strike d metres off comes d / 343 s after its flash (count the seconds, divide by three: that many
// kilometres). A near one opens with a sharp tearing crack; the further it is, the more the air has taken its high
// notes away, leaving a low rumble, and the longer it rolls on (the bolt is kilometres long, so its parts are heard one
// after another, echoing off the hills). No three.js here.

export const SOUND_SPEED = 343; // m/s
/** when the thunder of a strike d m off is heard, s after its flash */
export const thunderDelay = (d) => d / SOUND_SPEED;
/** its character: { len (s it rolls on), cut (Hz: the air's lowpass), crack (0..1 a sharp tear at its start), vol } */
export function thunderOf(d) {
  return {
    len: Math.min(11, 2.2 + d / 900),
    cut: Math.max(140, 3600 / (1 + d / 350)),
    crack: Math.max(0, 1 - d / 1400),
    vol: Math.min(1, Math.max(0.12, 1.3 / Math.sqrt(d / 350))),
  };
}

/** play it on sfx.synth's (ctx, out) */
export function playThunder(ctx, out, d, rnd = Math.random) {
  const T = thunderOf(d), t0 = ctx.currentTime + 0.02, len = T.len;
  // brown noise: a low, rolling roar
  const n = Math.floor(ctx.sampleRate * (len + 0.5)), buf = ctx.createBuffer(1, n, ctx.sampleRate), ch = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n; i++) { last = (last + 0.02 * (rnd() * 2 - 1)) / 1.02; ch[i] = last * 3.5; }
  const src = ctx.createBufferSource(); src.buffer = buf;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = T.cut; lp.Q.value = 0.5;
  const g = ctx.createGain(); g.gain.value = 0;
  // it rolls: a few swells one after another, each dying away
  g.gain.setValueAtTime(0, t0);
  let at = t0;
  const swells = 3 + Math.floor(rnd() * 4);
  for (let k = 0; k < swells; k++) {
    const peak = T.vol * (k === 0 ? 1 : 0.35 + rnd() * 0.6);
    g.gain.linearRampToValueAtTime(peak, at + 0.08 + rnd() * 0.25);
    at += (len / swells) * (0.6 + rnd() * 0.8);
    g.gain.setTargetAtTime(peak * 0.25, at - (len / swells) * 0.5, (len / swells) * 0.3);
  }
  g.gain.setTargetAtTime(0, Math.min(t0 + len, at), 0.6);
  src.connect(lp).connect(g).connect(out);
  src.start(t0); src.stop(t0 + len + 0.5);
  // a near one tears first: a short burst of bright noise
  if (T.crack > 0.05) {
    const cn = Math.floor(ctx.sampleRate * 0.35), cb = ctx.createBuffer(1, cn, ctx.sampleRate), cc = cb.getChannelData(0);
    for (let i = 0; i < cn; i++) cc[i] = (rnd() * 2 - 1) * Math.pow(1 - i / cn, 3);
    const cs = ctx.createBufferSource(); cs.buffer = cb;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    const cg = ctx.createGain(); cg.gain.value = T.crack * T.vol * 0.9;
    cs.connect(hp).connect(cg).connect(out);
    cs.start(t0);
  }
}
