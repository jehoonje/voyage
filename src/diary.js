// Today's journal. The game keeps a small log of the day as you play (how far you walked, the land you mapped, the
// places and lands you passed through, what you caught, the bottles you found), and after a rest — at home or in
// your tent — the muse (supabase/functions/muse, Gemini) writes it up in a few lines, once a day. It comes as a
// card: a picture of where you are, the entry, the day's numbers, ready to keep or share. Only with their yes to
// Gemini (aiConsent.js): the first time a day is ready to be written, they are asked.
import { sample, biome } from './world.js';
import { lang } from './i18n.js';

const KEY = 'echo-diary-day', LOG = 'echo-diary-log';
// (a Seoul date as text is slow to work out, about half a millisecond, and update() asks every frame: worked out
// again only once a minute or so, which is soon enough for the day to turn)
let dayText = '', dayAt = -1e9;
const today = () => { const t = Date.now(); if (t - dayAt > 30e3 || t < dayAt) { dayAt = t; dayText = new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' }); } return dayText; };

export function createDiary({ P, progress, db, tt, canAsk = () => false, consent = null, weather = () => '', placeName = () => '' }) {
  // the day's log (kept through a reload on the same day)
  let log = null;
  try { const s = JSON.parse(localStorage.getItem(LOG) || 'null'); if (s && s.day === today()) log = s; } catch { /* fresh */ }
  if (!log) log = { day: today(), m: 0, km0: progress.areaKm2(), lands: [], places: [], fish: [], bottles: 0, rides: [] };
  let last = { x: P.x, z: P.z }, sampleT = 0, saveT = 0, restSeen = null, asking = false, shotWanted = null;
  const add = (arr, v, n = 8) => { if (v && !arr.includes(v)) { arr.push(v); if (arr.length > n) arr.shift(); } };
  const save = () => { try { localStorage.setItem(LOG, JSON.stringify(log)); } catch { /* not kept */ } };
  const rested = () => Math.max(progress.state.restAt || 0, progress.state.homeRestAt || 0);

  function facts() {
    const km2 = Math.max(0, progress.areaKm2() - log.km0);
    const hour = new Date().getHours();
    return {
      walked_km: +(log.m / 1000).toFixed(1), newly_mapped_km2: +km2.toFixed(2), lands: log.lands.map((b) => tt(b)), places: log.places,
      fish_caught: log.fish, bottles_found: log.bottles, rode: log.rides, weather_now: weather(),
      time_now: hour < 6 ? 'night' : hour < 11 ? 'morning' : hour < 17 ? 'afternoon' : hour < 21 ? 'evening' : 'night', level: progress.state.lvl,
    };
  }

  /* ---- the card ---- */
  const doc = typeof document !== 'undefined' ? document : null;
  let dlg = null;
  function wrap(ctx, text, w) {
    const out = []; let line = '';
    for (const word of text.split(/(\s+)/)) {
      if (ctx.measureText(line + word).width > w && line.trim()) { out.push(line.trim()); line = word.trimStart(); } else line += word;
      while (ctx.measureText(line).width > w) { let i = line.length - 1; while (i > 1 && ctx.measureText(line.slice(0, i)).width > w) i--; out.push(line.slice(0, i)); line = line.slice(i); } // (Korean: no spaces to break at)
    }
    if (line.trim()) out.push(line.trim());
    return out;
  }
  function card(shot, text, f) {
    const W = 1080, H = 1350, c = doc.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = '#f4ecdc'; x.fillRect(0, 0, W, H);
    const IH = 720;
    if (shot) { const s = Math.max(W / shot.width, IH / shot.height), sw = W / s, sh = IH / s; x.drawImage(shot, (shot.width - sw) / 2, (shot.height - sh) / 2, sw, sh, 0, 0, W, IH); }
    else { x.fillStyle = '#2f4a3a'; x.fillRect(0, 0, W, IH); }
    const g = x.createLinearGradient(0, IH - 160, 0, IH); g.addColorStop(0, 'rgba(244,236,220,0)'); g.addColorStop(1, 'rgba(244,236,220,1)'); x.fillStyle = g; x.fillRect(0, IH - 160, W, 160);
    const ui = getComputedStyle(doc.documentElement).getPropertyValue('--ui').trim() || 'system-ui, sans-serif';
    x.fillStyle = '#8a6a3e'; x.font = `600 30px ${ui}`;
    x.fillText(`${new Date().toLocaleDateString(lang === 'ko' ? 'ko-KR' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}`, 80, IH + 40);
    x.fillStyle = '#2b1d10'; x.font = `500 40px ${ui}`;
    let y = IH + 120;
    for (const l of wrap(x, text, W - 160).slice(0, 7)) { x.fillText(l, 80, y); y += 62; }
    x.fillStyle = '#7a6247'; x.font = `500 28px ${ui}`;
    const nums = [f.walked_km ? `${f.walked_km} km` : '', f.newly_mapped_km2 ? `${f.newly_mapped_km2} km²` : '', f.fish_caught.length ? tt('{n} fish', { n: f.fish_caught.length }) : ''].filter(Boolean).join('   ');
    x.fillText(nums, 80, H - 70);
    x.fillStyle = '#2b1d10'; x.font = `900 44px ${ui}`; x.textAlign = 'right'; x.fillText('ECHO', W - 80, H - 66);
    return c;
  }
  function show(c) {
    if (!dlg) {
      dlg = doc.createElement('div'); dlg.id = 'diaryDlg'; dlg.className = 'hud dlg'; dlg.hidden = true;
      dlg.innerHTML = '<b class="fb-h"></b><img class="dy-card" alt=""><div class="dlg-row"><button type="button" class="fb-cancel"></button><button type="button" class="ok dy-share"></button></div>';
      doc.body.appendChild(dlg);
      dlg.querySelector('.fb-cancel').addEventListener('click', () => { dlg.hidden = true; });
    }
    dlg.querySelector('.fb-h').textContent = tt("Today's journal");
    dlg.querySelector('.fb-cancel').textContent = tt('Close');
    const share = dlg.querySelector('.dy-share');
    share.textContent = tt('Share');
    const url = c.toDataURL('image/jpeg', 0.9);
    dlg.querySelector('.dy-card').src = url;
    share.onclick = async () => {
      try {
        const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
        const file = new File([blob], `echo-${log.day}.jpg`, { type: 'image/jpeg' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: 'ECHO' }); return; }
      } catch { /* not shared */ }
      const a = doc.createElement('a'); a.href = url; a.download = `echo-${log.day}.jpg`; doc.body.appendChild(a); a.click(); a.remove(); // (or keep it: press and hold the picture)
    };
    dlg.hidden = false;
  }

  async function write() {
    if (asking) return;
    asking = true;
    try {
      if (!consent || !(await consent.ask())) return; // (asked once; after a no, no journal)
      const f = facts();
      const text = await db.diary(f, lang);
      if (!text) return;
      try { localStorage.setItem(KEY, log.day); } catch { /* asked again next rest */ }
      shotWanted = (shot) => show(card(shot, text, f));
    } finally { asking = false; }
  }

  return {
    /** something worth a line: ('fish', species) · ('bottle') · ('ride', kind) */
    note(kind, what) {
      if (kind === 'fish') add(log.fish, String(what || 'fish'), 12);
      else if (kind === 'bottle') log.bottles++;
      else if (kind === 'ride') add(log.rides, String(what || ''), 4);
      save();
    },
    update(dt) {
      if (log.day !== today()) { log = { day: today(), m: 0, km0: progress.areaKm2(), lands: [], places: [], fish: [], bottles: 0, rides: [] }; restSeen = null; }
      const d = Math.hypot(P.x - last.x, P.z - last.z); if (d < 40) log.m += d; last = { x: P.x, z: P.z }; // (not a jump across the map)
      if ((sampleT -= dt) <= 0) { sampleT = 3; add(log.lands, biome(sample(P.x, P.z))); add(log.places, placeName()); }
      if ((saveT -= dt) <= 0) { saveT = 20; save(); }
      // a rest just finished: the day's entry (once a day, for an explorer signed in)
      const r = rested();
      if (restSeen === null) restSeen = r;
      else if (r > restSeen) {
        restSeen = r;
        let done = ''; try { done = localStorage.getItem(KEY) || ''; } catch { /* none */ }
        if (done !== log.day && canAsk() && log.m > 150) setTimeout(write, 2500); // (after the rest's own fade)
      }
    },
    /** called right after the frame is drawn: the picture for the card, if one is waiting */
    afterDraw(canvas) {
      if (!shotWanted) return;
      const f = shotWanted; shotWanted = null;
      const img = new Image();
      try { img.onload = () => f(img); img.onerror = () => f(null); img.src = canvas.toDataURL('image/jpeg', 0.92); } catch { f(null); }
    },
    get facts() { return facts(); },
    /** testing aid: write today's entry now (or show a card with the given words) */
    writeNow: write,
    preview(text) { const f = facts(); shotWanted = (shot) => show(card(shot, text, f)); },
  };
}
