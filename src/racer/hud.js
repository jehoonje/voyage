// What one reads while racing, and what one's thumbs hold on to (경기 중 화면): the place, the time, the map, how fast, how hot, how whole;
// a bar for the left thumb to steer by, wherever it comes down; BOOST and DRIFT for the right.
import { SECTORS, sectorAt } from './course.js';
import { clock } from './race.js';

const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }, TH = ['', 'ST', 'ND', 'RD'];
export const nth = (n) => n + (TH[n] || 'TH');
/** a colour as ships.js has it → as CSS does */
export const css = (hex) => '#' + hex.toString(16).padStart(6, '0');
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const RING = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/><circle class="arc" cx="50" cy="50" r="46" pathLength="100"/></svg>';

export function createHud(host, { onPause, touch }) {
  const root = h('section', 'r-s r-hud'); root.hidden = true; host.append(root);
  root.innerHTML = `<div class="pad"></div><div class="r-edge"></div><div class="tags"></div>
  <div class="r-pos r-w"><b>1<sup>ST</sup></b><span>/ 8</span></div><ol class="r-order"></ol>
  <div class="r-time"><div><span class="r-k">Lap</span><b class="lap">1 / 2</b></div><div><span class="r-k">Time</span><b class="tm">0:00.000</b></div><div><span class="r-k">Best lap</span><b class="bl">-:--.---</b></div></div>
  <div class="r-mapw"><canvas width="300" height="192"></canvas><span class="r-sec r-w"></span></div><button type="button" class="r-pause" aria-label="Pause"><svg viewBox="0 0 20 20" fill="currentColor"><path d="M4 2h4v16H4zM12 2h4v16h-4z"/></svg></button>
  <div class="r-speed"><div class="num"><b class="r-w">0</b><span>KM/H</span></div><div class="r-meter v"><u></u></div><div class="r-meter hull"><u></u></div></div>
  <div class="r-stick"><u></u></div><div class="r-hint"><svg viewBox="0 0 120 28" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6 4 14l8 8M108 6l8 8-8 8M22 14h22M76 14h22"/><circle cx="60" cy="14" r="9"/></svg><span></span></div>
  <div class="r-act drift" role="button" aria-label="Drift">${RING}<span>DRIFT</span></div><div class="r-act boost" role="button" aria-label="Boost">${RING}<span>BOOST</span></div>
  <div class="r-say r-w" aria-live="polite"></div><div class="r-count r-w"></div><div class="r-wrong r-w" hidden>WRONG WAY</div>`;
  const $ = (s) => root.querySelector(s), E = { pos: $('.r-pos'), posB: $('.r-pos b'), posN: $('.r-pos span'), order: $('.r-order'), lap: $('.lap'), tm: $('.tm'), bl: $('.bl'), cv: $('canvas'), num: $('.num b'), v: $('.r-meter.v u'), hull: $('.r-meter.hull u'), hullB: $('.r-meter.hull'), stick: $('.r-stick'), knob: $('.r-stick u'), boost: $('.boost'), drift: $('.drift'), bRing: $('.boost .arc'), dRing: $('.drift .arc'), say: $('.r-say'), count: $('.r-count'), wrong: $('.r-wrong'), edge: $('.r-edge'), sec: $('.r-sec'), tags: $('.tags'), hint: $('.r-hint'), hintT: $('.r-hint span') };
  E.hintT.textContent = touch ? 'Slide to steer' : '← → steer · Shift boost · Space drift';
  const inp = { steer: 0, boost: false, brake: false, go: 1 }, keys = new Set(), was = {}; let pid = null, ox = 0, drag = 0, held = { boost: false, drift: false }, race = null, base = null, rows = [], tags = [], sayT = 0, acc = 0, used = 0, last = 5, scale = null;
  const set = (k, el, v, f) => { if (was[k] === v) return false; was[k] = v; f ? f(v) : (el.textContent = v); return true; };

  /* ---------- hands ---------- */
  const pad = $('.pad'), em = () => parseFloat(getComputedStyle(root).fontSize) || 15;
  pad.addEventListener('pointerdown', (e) => { if (pid !== null) return; pid = e.pointerId; ox = e.clientX; drag = 0; try { pad.setPointerCapture(pid); } catch { /* an old browser */ } E.stick.style.left = e.clientX + 'px'; E.stick.style.top = e.clientY + 'px'; E.stick.classList.add('on'); E.knob.style.transform = ''; used++; e.preventDefault(); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId !== pid) return; const r = em() * 3.9, d = e.clientX - ox; if (Math.abs(d) > r * 1.25) ox += d - Math.sign(d) * r * 1.25; drag = Math.max(-1, Math.min(1, (e.clientX - ox) / r)); E.knob.style.transform = `translateX(${(drag * r).toFixed(1)}px)`; });
  const up = (e) => { if (e.pointerId !== pid) return; pid = null; drag = 0; E.stick.classList.remove('on'); }; pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  for (const k of ['boost', 'drift']) { const el = E[k], off = () => { held[k] = false; el.classList.remove('hold'); }; el.addEventListener('pointerdown', (e) => { held[k] = true; el.classList.add('hold'); try { el.setPointerCapture(e.pointerId); } catch { /* an old browser */ } e.preventDefault(); }); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off); }
  $('.r-pause').addEventListener('click', onPause);
  function read() {
    const L = keys.has('ArrowLeft') || keys.has('KeyA'), R = keys.has('ArrowRight') || keys.has('KeyD'); let s = drag ? -Math.sign(drag) * Math.abs(drag) ** 1.3 : 0; if (L || R) s = (L ? 1 : 0) - (R ? 1 : 0); inp.steer = s;
    inp.boost = held.boost || keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('ArrowUp') || keys.has('KeyW'); inp.brake = held.drift || keys.has('Space') || keys.has('ArrowDown') || keys.has('KeyS'); return inp;
  }

  /* ---------- the map ---------- */
  function chart(C) { const W = E.cv.width, H = E.cv.height; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < C.n; i++) { x0 = Math.min(x0, C.x[i]); x1 = Math.max(x1, C.x[i]); z0 = Math.min(z0, C.z[i]); z1 = Math.max(z1, C.z[i]); } const k = Math.min((W - 24) / (x1 - x0), (H - 24) / (z1 - z0)), ax = (W - (x1 - x0) * k) / 2 - x0 * k, az = (H - (z1 - z0) * k) / 2 - z0 * k; scale = (x, z) => [x * k + ax, z * k + az];
    base = document.createElement('canvas'); base.width = W; base.height = H; const c = base.getContext('2d'); c.lineJoin = c.lineCap = 'round'; const path = () => { c.beginPath(); for (let i = 0; i <= C.n; i += 2) { const [x, y] = scale(C.x[i % C.n], C.z[i % C.n]); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); }; path(); c.strokeStyle = 'rgba(14,8,44,.7)'; c.lineWidth = 11; c.stroke(); path(); c.strokeStyle = 'rgba(190,200,255,.85)'; c.lineWidth = 5; c.stroke(); const [sx, sy] = scale(C.x[0], C.z[0]); c.fillStyle = '#8ff7e6'; c.fillRect(sx - 7, sy - 2, 14, 4); }
  function dots() { const c = E.cv.getContext('2d'); c.clearRect(0, 0, E.cv.width, E.cv.height); c.drawImage(base, 0, 0); const l = race.list; for (let i = l.length - 1; i >= 0; i--) { const q = l[i]; if (q.you) continue; const [x, y] = scale(q.x, q.z); c.beginPath(); c.arc(x, y, 5.5, 0, 6.3); c.fillStyle = css(q.ship.hue[0]); c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#140a34'; c.stroke(); } const m = race.you, [x, y] = scale(m.x, m.z); c.save(); c.translate(x, y); c.rotate(Math.PI - m.yaw); c.beginPath(); c.moveTo(0, -12); c.lineTo(8, 8); c.lineTo(0, 4); c.lineTo(-8, 8); c.closePath(); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#1b0f4a'; c.stroke(); c.restore(); }

  const say = (text, small = '', warm = false) => { E.say.innerHTML = esc(text) + (small ? `<small>${esc(small)}</small>` : ''); E.say.classList.toggle('warm', warm); E.say.classList.remove('pop'); void E.say.offsetWidth; E.say.classList.add('pop'); sayT = 1.15; };
  const P = { x: 0, y: 0, show: false, d: 0 };
  return {
    root, inp, read, say, esc,
    key(code, down) { if (down) keys.add(code); else keys.delete(code); if (down && /Arrow|Key[AD]/.test(code)) used++; },
    letGo() { keys.clear(); held.boost = held.drift = false; drag = 0; pid = null; E.stick.classList.remove('on'); E.boost.classList.remove('hold'); E.drift.classList.remove('hold'); },
    begin(r, { best = 0, ghost = null } = {}) { race = r; for (const k of Object.keys(was)) delete was[k]; root.hidden = false; last = 5; chart(r.C); E.hint.hidden = false; used = 0; E.order.innerHTML = ''; E.tags.innerHTML = ''; rows = []; tags = []; E.pos.hidden = r.solo; E.order.hidden = r.solo; void ghost;
      if (!r.solo) { rows = r.all.map(() => { const li = h('li', '', '<em></em><i></i><span></span>'); E.order.append(li); return li; }); tags = r.all.filter((c) => !c.you).map((c) => { const t = h('div', 'r-tag', esc(c.name)); t.style.setProperty('--k', css(c.ship.hue[0])); t.hidden = true; E.tags.append(t); return { t, c, on: false }; }); E.posN.textContent = '/ ' + r.all.length; }
      E.bl.parentNode.querySelector('.r-k').textContent = r.solo ? 'Record' : 'Best lap'; E.bl.textContent = r.solo && best ? clock(best / 1000) : '-:--.---'; root.style.setProperty('--hue', css(r.you.ship.hue[0])); },
    end() { root.hidden = true; race = null; this.letGo(); },
    count(n) { E.count.textContent = n; E.count.classList.remove('pop'); void E.count.offsetWidth; E.count.classList.add('pop'); },
    update(dt, view, W, H) {
      if (!race) return; const c = race.you, run = race.phase !== 'grid'; acc += dt; sayT -= dt;
      set('num', E.num, Math.round(c.v * 3.6)); E.v.style.transform = `scaleX(${Math.min(1, c.v / 245).toFixed(3)})`; E.hull.style.transform = `scaleX(${(c.hull / c.g.hull).toFixed(3)})`; set('low', null, c.hull < c.g.hull * 0.3, (v) => E.hullB.classList.toggle('low', v));
      E.bRing.style.strokeDashoffset = (100 - Math.min(100, c.heat)).toFixed(1); set('hot', null, c.hot > 0, (v) => E.boost.classList.toggle('hot', v)); E.dRing.style.strokeDashoffset = (100 - Math.min(1, c.drift / 2) * 100).toFixed(1); set('dk', null, c.drift > 2 ? '#ff8fd0' : c.drift > 1.2 ? '#ffb35c' : '#8ff7e6', (v) => { E.dRing.style.stroke = v; });
      set('edge', null, c.hull < c.g.hull * 0.3 ? 1 : c.hot > 0 ? 0.55 : 0, (v) => { E.edge.style.opacity = v; });
      if (run) set('tm', E.tm, clock(c.done ? c.time : race.t)); else set('tm', E.tm, clock(0)); set('lap', E.lap, `${Math.max(1, Math.min(race.laps, c.laps + 1))} / ${race.laps}`);
      if (!race.solo) { if (set('place', null, c.place, (v) => { E.posB.innerHTML = `${v}<sup>${nth(v).replace(/\d+/, '')}</sup>`; }) && run) { E.pos.classList.remove('bump'); void E.pos.offsetWidth; E.pos.classList.add('bump'); } if (c.lapT.length) set('bl', E.bl, clock(Math.min(...c.lapT))); }
      if (set('sec', null, run ? sectorAt(c.s) : -1, (v) => { E.sec.textContent = v < 0 ? '' : SECTORS[v].name; }) && run) { E.sec.classList.remove('in'); void E.sec.offsetWidth; E.sec.classList.add('in'); }
      set('wrong', null, c.wrong > 1.1, (v) => { E.wrong.hidden = !v; }); if (used > 2 && race.t > 6) set('hint', null, true, () => { E.hint.hidden = true; });
      if (!run) { const n = Math.ceil(-race.t); if (n !== last && n > 0 && n <= 3) { last = n; this.count(n); } }
      if (acc > 0.09) { acc = 0; dots(); if (rows.length) race.list.forEach((q, i) => { const li = rows[i], k = q.id + (q.done ? '*' : ''); if (li.dataset.k === k) return; li.dataset.k = k; li.className = q.you ? 'you' : ''; li.children[0].textContent = i + 1; li.children[1].style.background = css(q.ship.hue[0]); li.children[2].textContent = q.name; }); }
      for (const o of tags) { const q = Math.hypot(o.c.x - c.x, o.c.z - c.z); o.q = q; } const lim = tags.length > 3 ? tags.map((o) => o.q).sort((a, b) => a - b)[2] : 1e9; // (the three nearest: more of them lie on top of one another)
      for (const o of tags) { view.tag(o.c, P, W, H); const on = P.show && P.d > 7 && P.d < 150 && o.q <= lim && !c.done; if (on !== o.on) { o.on = on; o.t.hidden = !on; } if (on) { o.t.style.transform = `translate(${Math.round(P.x)}px,${Math.round(P.y)}px) translate(-50%,-130%)`; o.t.style.opacity = Math.min(1, 1.25 - P.d / 150).toFixed(2); } }
    },
  };
}
