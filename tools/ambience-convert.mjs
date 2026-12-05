#!/usr/bin/env node
// Ambience converter: point it at a folder of long ambience recordings (forest, jungle, sea …) and every one
// comes out as a short, seamless, small loop ready for the game.
//
//   npm run ambience -- <folder> [options]
//   node tools/ambience-convert.mjs <folder> [options]
//
// For each audio file in the folder (and its sub-folders):
//   1. takes a stretch of it (default 30 s, skipping the first few seconds where recordings often fade in);
//   2. makes the stretch loop without a seam: its last seconds are cross-faded into its start;
//   3. mixes it down to mono at a lower sample rate, levels it to a quiet, even loudness;
//   4. encodes it small (MP3 by default; Opus/WebM optionally), into <folder>/converted/.
// It also writes converted/manifest.json (name, file, seconds, size) and prints a before/after table.
//
// Options
//   --out <dir>        where to write (default: <folder>/converted)
//   --length <s>       loop length in seconds (default 30)
//   --xfade <s>        cross-fade at the seam (default 2)
//   --start <s>        where in the file to start (default: auto, 8% in, at most 10 s)
//   --rate <hz>        sample rate (default 32000)
//   --kbps <n>         bitrate (default 64 for MP3, 48 for Opus)
//   --format <f>       mp3 | webm | both (default mp3)
//   --level <dB>       mean loudness to level to (default -28; the game's sounds sit at -21 … -30)
//   --stereo           keep two channels (doubles the size; ambience rarely needs it)
//   --whole            keep the whole file instead of cutting a loop (still made mono, levelled, small)
//
// ffmpeg: uses the ffmpeg-static package (installed with the project), or FFMPEG=/path/to/ffmpeg, or the
// ffmpeg on your PATH.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const AUDIO = new Set(['.wav', '.mp3', '.m4a', '.aac', '.ogg', '.oga', '.opus', '.flac', '.aif', '.aiff', '.webm', '.wma', '.caf']);

/* ---------------- options ---------------- */
const argv = process.argv.slice(2);
if (!argv.length || argv.includes('-h') || argv.includes('--help')) {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 40).filter((l) => l.startsWith('//')).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(argv.length ? 0 : 1);
}
const opt = { length: 30, xfade: 2, start: null, rate: 32000, kbps: null, format: 'mp3', level: -28, stereo: false, whole: false, out: null };
const dirs = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (!a.startsWith('--')) { dirs.push(a); continue; }
  const k = a.slice(2);
  if (k === 'stereo' || k === 'whole') { opt[k] = true; continue; }
  if (!(k in opt)) { console.error(`unknown option ${a}`); process.exit(1); }
  const v = argv[++i];
  opt[k] = k === 'format' || k === 'out' ? v : Number(v);
}
if (dirs.length !== 1 || !fs.existsSync(dirs[0]) || !fs.statSync(dirs[0]).isDirectory()) { console.error('give one folder to convert'); process.exit(1); }
if (!['mp3', 'webm', 'both'].includes(opt.format)) { console.error('--format is mp3, webm or both'); process.exit(1); }
const SRC = path.resolve(dirs[0]);
const OUT = path.resolve(opt.out || path.join(SRC, 'converted'));
const CH = opt.stereo ? 2 : 1;

/* ---------------- ffmpeg ---------------- */
function findFfmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  try { const p = createRequire(import.meta.url)('ffmpeg-static'); if (p && fs.existsSync(p)) return p; } catch { /* not installed */ }
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg'], { encoding: 'utf8' });
  if (r.status === 0) return r.stdout.split(/\r?\n/)[0].trim();
  console.error('ffmpeg not found: run "npm install" in the project (it brings ffmpeg-static), or install ffmpeg, or set FFMPEG=/path/to/ffmpeg');
  process.exit(1);
}
const FF = findFfmpeg();

/** the file's length in seconds (from ffmpeg's own report) */
function duration(file) {
  const r = spawnSync(FF, ['-hide_banner', '-i', file], { encoding: 'utf8' });
  const m = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(r.stderr || '');
  return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : null;
}

/** decode [start, start + secs) to interleaved float32 at the output rate and channel count */
function decode(file, start, secs) {
  return new Promise((resolve, reject) => {
    const args = ['-hide_banner', '-loglevel', 'error'];
    if (start > 0) args.push('-ss', String(start));
    args.push('-i', file);
    if (secs) args.push('-t', String(secs));
    args.push('-vn', '-ac', String(CH), '-ar', String(opt.rate), '-f', 'f32le', '-');
    const p = spawn(FF, args), chunks = [];
    let err = '';
    p.stdout.on('data', (c) => chunks.push(c));
    p.stderr.on('data', (c) => { err += c; });
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error(err.trim() || `ffmpeg exited ${code}`));
      const b = Buffer.concat(chunks);
      resolve(new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4)));
    });
  });
}

/** encode interleaved float32 to the target format */
function encode(pcm, file, fmt) {
  return new Promise((resolve, reject) => {
    const kbps = opt.kbps || (fmt === 'mp3' ? 64 : 48);
    const codec = fmt === 'mp3' ? ['-c:a', 'libmp3lame', '-b:a', `${kbps}k`] : ['-c:a', 'libopus', '-b:a', `${kbps}k`, '-application', 'audio'];
    const tmp = file + '.part';
    const p = spawn(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', String(opt.rate), '-ac', String(CH), '-i', '-', ...codec, '-f', fmt === 'mp3' ? 'mp3' : 'webm', tmp]);
    let err = '';
    p.stderr.on('data', (c) => { err += c; });
    p.on('close', (code) => {
      if (code !== 0) { fs.rmSync(tmp, { force: true }); return reject(new Error(err.trim() || `ffmpeg exited ${code}`)); }
      fs.renameSync(tmp, file); resolve();
    });
    p.stdin.end(Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));
  });
}

/* ---------------- the loop ---------------- */
/** frames [0, L): its first X frames are the start cross-faded with frames [L, L + X), so the end runs into the start */
function seamless(pcm, L, X) {
  const out = pcm.slice(0, L * CH);
  for (let f = 0; f < X; f++) {
    const u = (f + 0.5) / X, a = Math.sin((u * Math.PI) / 2), b = Math.cos((u * Math.PI) / 2); // equal power
    for (let c = 0; c < CH; c++) out[f * CH + c] = pcm[f * CH + c] * a + pcm[(L + f) * CH + c] * b;
  }
  return out;
}
/** a whole file: just round off its ends */
function softEnds(pcm, X) {
  const F = pcm.length / CH;
  for (let f = 0; f < Math.min(X, F / 2); f++) {
    const g = f / X;
    for (let c = 0; c < CH; c++) { pcm[f * CH + c] *= g; pcm[(F - 1 - f) * CH + c] *= g; }
  }
  return pcm;
}
/** to an even, quiet loudness, without letting peaks clip */
function levelTo(pcm, db) {
  let s = 0, peak = 0;
  for (let i = 0; i < pcm.length; i++) { s += pcm[i] * pcm[i]; peak = Math.max(peak, Math.abs(pcm[i])); }
  const rms = Math.sqrt(s / pcm.length) || 1e-9;
  let g = 10 ** (db / 20) / rms;
  if (peak * g > 0.89) g = 0.89 / peak; // keep a little headroom
  for (let i = 0; i < pcm.length; i++) pcm[i] *= g;
  return { gain: 20 * Math.log10(g), peak: 20 * Math.log10(peak * g || 1e-9) };
}

/* ---------------- run ---------------- */
function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (p !== OUT) out.push(...walk(p)); }
    else if (AUDIO.has(path.extname(e.name).toLowerCase()) && !e.name.startsWith('.')) out.push(p);
  }
  return out.sort();
}
const kb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB');
const slug = (s) => s.normalize('NFC').replace(/[^\w\-가-힣]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase() || 'sound';

const files = walk(SRC);
if (!files.length) { console.error(`no audio files in ${SRC}`); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
console.log(`${files.length} file(s) → ${OUT}\n`);

const manifest = [], rows = [];
let before = 0, after = 0;
for (const file of files) {
  const rel = path.relative(SRC, file);
  const base = slug(path.relative(SRC, file).replace(/\.[^.]+$/, '').replace(/[\\/]/g, '_'));
  try {
    const dur = duration(file);
    if (!dur) throw new Error('could not read its length');
    let pcm, start = 0, seconds, looped = false;
    if (opt.whole) {
      pcm = softEnds(await decode(file, 0, 0), Math.round(0.05 * opt.rate));
      seconds = pcm.length / CH / opt.rate;
    } else {
      const want = opt.length + opt.xfade;
      start = opt.start !== null ? opt.start : Math.min(10, dur * 0.08);
      if (start + want > dur) start = Math.max(0, dur - want);
      pcm = await decode(file, start, Math.min(want, dur));
      const frames = pcm.length / CH, X = Math.round(Math.min(opt.xfade, (frames / opt.rate) / 4) * opt.rate);
      const L = frames - X;
      if (L < opt.rate) throw new Error('too short to loop (under a second)');
      pcm = seamless(pcm, L, X);
      seconds = L / opt.rate; looped = true;
    }
    const lv = levelTo(pcm, opt.level);
    const outs = [];
    for (const fmt of opt.format === 'both' ? ['mp3', 'webm'] : [opt.format]) {
      const name = `${base}.${fmt}`;
      await encode(pcm, path.join(OUT, name), fmt);
      outs.push(name);
    }
    const inSize = fs.statSync(file).size, outSize = fs.statSync(path.join(OUT, outs[0])).size;
    before += inSize; after += outSize;
    manifest.push({ name: base, files: outs, seconds: +seconds.toFixed(2), loop: looped, from: rel, start: +start.toFixed(2), bytes: outSize, levelDb: opt.level });
    rows.push([rel, `${dur.toFixed(0)} s`, kb(inSize), `${seconds.toFixed(1)} s`, kb(outSize), `${((1 - outSize / inSize) * 100).toFixed(0)}%`]);
    console.log(`✓ ${rel}  ${kb(inSize)} → ${outs.join(', ')} ${kb(outSize)}${lv.gain > 12 ? '  (was very quiet: raised ' + lv.gain.toFixed(0) + ' dB)' : ''}`);
  } catch (e) {
    rows.push([rel, '—', '—', '—', 'FAILED', '']);
    console.log(`✗ ${rel}: ${e.message.split('\n')[0]}`);
  }
}
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ made: new Date().toISOString(), options: { ...opt, out: undefined }, sounds: manifest }, null, 2));

const head = ['file', 'length', 'size', 'loop', 'new size', 'saved'];
// column widths as the terminal shows them (Hangul and other wide letters take two cells)
const cells = (t) => [...String(t)].reduce((n, ch) => n + (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60]/.test(ch) ? 2 : 1), 0);
const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => cells(r[i]))));
const line = (r) => r.map((c, i) => String(c) + ' '.repeat(Math.max(0, w[i] - cells(c)))).join('  ');
console.log('\n' + line(head) + '\n' + w.map((n) => '-'.repeat(n)).join('  ') + '\n' + rows.map(line).join('\n'));
console.log(`\ntotal ${kb(before)} → ${kb(after)}  (manifest.json written)`);
