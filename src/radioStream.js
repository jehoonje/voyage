// The radio on an iPhone or iPad. Safari there won't let a page turn an <audio> element's volume down, and a
// stream wired from the element into Web Audio often comes out silent. So on those devices the radio plays the
// stream itself: it reads the station's MP3 (or AAC) frames as they arrive, decodes about a second of them at a
// time and plays the pieces back to back through a gain — the radio's own volume.
//
// Each piece is decoded with a few frames of the one before it in front (an MP3 frame can lean on the bytes of the
// frames before it, and every decoder needs a frame to warm up), and a couple after; only its own frames are
// played, from the same place in each piece, so the joins line up to the sample whatever delay the decoder adds.
// The station has to allow it (CORS): one that doesn't fails here, and the radio plays it the plain way.

const MP3_BR = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
const MP3_SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
const AAC_SR = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
const BEFORE = 4, AFTER = 2, PIECE_S = 1.0, LEAD = 0.6, FIND_WITHIN = 256 * 1024;

/** the frame starting at byte i: { kind: 'mp3' | 'aac', len (bytes), rate (Hz), samples } or null */
export function frameAt(b, i) {
  if (i + 7 > b.length || b[i] !== 0xff) return null;
  const b1 = b[i + 1], b2 = b[i + 2];
  if ((b1 & 0xf6) === 0xf0) { // ADTS (AAC): 12 sync bits, layer 00
    const sri = (b2 >> 2) & 0xf, len = ((b[i + 3] & 3) << 11) | (b[i + 4] << 3) | (b[i + 5] >> 5);
    if (sri > 12 || len < 8) return null;
    return { kind: 'aac', len, rate: AAC_SR[sri], samples: 1024 * ((b[i + 6] & 3) + 1) };
  }
  if ((b1 & 0xe0) !== 0xe0) return null;
  const ver = (b1 >> 3) & 3, layer = (b1 >> 1) & 3;
  if (ver === 1 || layer !== 1) return null; // MPEG audio layer III only
  const bri = b2 >> 4, sri = (b2 >> 2) & 3, pad = (b2 >> 1) & 1;
  if (bri === 0 || bri === 15 || sri === 3) return null;
  const v1 = ver === 3, rate = MP3_SR[ver][sri], br = MP3_BR[v1 ? 1 : 2][bri] * 1000;
  return { kind: 'mp3', len: Math.floor(((v1 ? 144 : 72) * br) / rate) + pad, rate, samples: v1 ? 1152 : 576 };
}

/** cuts a byte stream into whole frames: push(bytes) → [{ bytes, kind, rate, samples }] */
export function createFramer() {
  let buf = new Uint8Array(0), pos = 0, locked = null, seen = 0;
  const same = (a, b) => b && a.kind === b.kind && a.rate === b.rate;
  return {
    get locked() { return locked; },
    get seen() { return seen; },
    push(chunk) {
      seen += chunk.length;
      const rest = buf.length - pos, nb = new Uint8Array(rest + chunk.length);
      nb.set(buf.subarray(pos)); nb.set(chunk, rest); buf = nb; pos = 0;
      const out = [];
      while (pos + 7 <= buf.length) {
        const f = frameAt(buf, pos);
        if (f && (!locked ? true : same(f, locked))) {
          if (pos + f.len > buf.length) break; // the rest of it hasn't come yet
          if (!locked) { // lock on only where the next frame follows on exactly
            if (pos + f.len + 7 > buf.length) break;
            if (!same(f, frameAt(buf, pos + f.len))) { pos++; continue; }
            locked = { kind: f.kind, rate: f.rate, samples: f.samples };
          }
          out.push({ bytes: buf.slice(pos, pos + f.len), kind: f.kind, rate: f.rate, samples: f.samples });
          pos += f.len;
        } else pos++; // not a frame here (a tag, a glitch): look a byte further on
      }
      return out;
    },
  };
}

/**
 * play(url, { ctx, out, onPlaying(), onFail(why, left) }) — why: 'cors' (fetch refused), 'format' (no frames found),
 * 'decode' (pieces won't decode), 'ended' (the station hung up; left: seconds of it still to play). stop() ends it.
 */
export function createStreamPlayer() {
  let run = 0, abort = null, live = new Set();
  function stop() {
    run++;
    if (abort) { try { abort.abort(); } catch { /* gone */ } abort = null; }
    for (const s of live) { try { s.stop(); } catch { /* not started */ } }
    live.clear();
  }
  async function play(url, { ctx, out, onPlaying = () => {}, onFail = () => {} }) {
    stop();
    const me = ++run, alive = () => me === run;
    const ac = new AbortController(); abort = ac;
    let res;
    try {
      res = await fetch(url, { signal: ac.signal, cache: 'no-store', mode: 'cors', credentials: 'omit' });
      if (!res.ok || !res.body) throw new Error('status ' + res.status);
    } catch { if (alive()) onFail('cors'); return; }
    if (/^(text|application\/(json|xml))/i.test(res.headers.get('content-type') || '')) { try { ac.abort(); } catch { /* gone */ } onFail('format'); return; } // a page or a playlist, not sound
    const reader = res.body.getReader(), framer = createFramer();
    const frames = [];   // whole frames, oldest first; frames[0] is frame number `base`
    let base = 0, next = 0, at = 0, playing = false, badDecodes = 0, chain = Promise.resolve();
    const decode = (bytes) => new Promise((ok, no) => { try { const p = ctx.decodeAudioData(bytes.buffer, ok, no); if (p && p.catch) p.catch(no); } catch (e) { no(e); } });
    function piece(per) { // cut the next piece: frames [next − BEFORE, next + n + AFTER)
      const n = Math.max(8, Math.round((PIECE_S * per.rate) / per.samples));
      if (next + n + AFTER > base + frames.length) return false;
      const from = Math.max(base, next - BEFORE), lead = next - from, to = next + n + AFTER;
      const list = frames.slice(from - base, to - base);
      const total = list.reduce((s, f) => s + f.bytes.length, 0), bytes = new Uint8Array(total);
      let o = 0; for (const f of list) { bytes.set(f.bytes, o); o += f.bytes.length; }
      const off = (lead * per.samples) / per.rate, dur = (n * per.samples) / per.rate;
      next += n;
      const drop = next - BEFORE - base; // frames no piece will need again
      if (drop > 0) { frames.splice(0, drop); base += drop; }
      chain = chain.then(() => decode(bytes)).then((buf) => {
        if (!alive()) return;
        badDecodes = 0;
        const now = ctx.currentTime;
        if (at < now + 0.05) at = now + LEAD; // first piece, or the stream fell behind: a moment's lead again
        const src = ctx.createBufferSource(); src.buffer = buf; src.connect(out);
        src.start(at, off, Math.max(0, Math.min(dur, buf.duration - off)));
        at += dur;
        live.add(src); src.onended = () => live.delete(src);
        if (!playing) { playing = true; onPlaying(); }
      }, () => { if (alive() && ++badDecodes >= 3) { stop(); onFail('decode'); } });
      return true;
    }
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (!alive()) { try { reader.cancel(); } catch { /* gone */ } return; }
        if (done) { onFail(framer.locked ? 'ended' : 'format', Math.max(0, at - ctx.currentTime)); return; } // (what is still to play)
        for (const f of framer.push(value)) frames.push(f);
        if (!framer.locked) { if (framer.seen > FIND_WITHIN) { stop(); onFail('format'); return; } continue; }
        const per = framer.locked;
        while (piece(per)) { /* every whole piece that has come in */ }
        // don't let a slow decoder pile up a backlog: keep the schedule no more than a few seconds ahead
        if (at - ctx.currentTime > 6) await new Promise((r) => setTimeout(r, 400));
      }
    } catch { if (alive()) onFail('ended'); }
  }
  return { play, stop };
}
