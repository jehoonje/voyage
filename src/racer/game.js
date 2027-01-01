// ECHO RACER (에코 레이서), from the title to the last result: the screens, and what leads to what. It is brought in only when somebody takes the
// crew up on a race (door.js), and has the whole screen till it is left. Its words are English, whatever the game's are.
//
//   the title → TOURNAMENT (eight, then four, then two), VERSUS (friends, by a code), TIME ATTACK (alone, three laps), EXIT
//   each of them → the hangar, to choose one of twenty craft (ships.js) → the race → the result, one row landing on the next
//
// d: { w: the other world, renderer, camera, post, hero, sfx, buzz, draw(now), idle(dt), name(), racer: { get, set(v) }, gain(xp), local, radioOn(), leave() }
import '@fontsource/michroma/latin-400.css';
import '@fontsource/press-start-2p/latin-400.css';
import '@fontsource/oxanium/latin-500.css';
import '@fontsource/oxanium/latin-700.css';
import './racer.css';
import * as THREE from 'three';
import { course } from './course.js';
import { createKit } from './craft.js';
import { createHangar } from './hangar.js';
import { createRace, clock } from './race.js';
import { createRaceView } from './raceView.js';
import { createHud, nth, esc, css } from './hud.js';
import { createSound } from './sound.js';
import { SHIPS, SHIP, STATS, CHIP, shipOf } from './ships.js';
import { rivals, skills, PACE, SOFT, LAPS, ghost as ghosts, crew, cleanRacer } from './save.js';
import { submit, top, board } from './ranks.js';
import { openRoom, newCode, isCode, SEATS, LETTERS } from './room.js';
import { newPilot } from './pilot.js';
import { compileFor } from '../warm.js';
import { BOT_NAMES } from '../botNames.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), A = '/assets/racer/';
const thumb = (id) => { const n = SHIP[id].n; return `background-position:${(n % 5) * 25}% ${Math.floor(n / 5) * 33.333}%`; };
const TIPS = ['Hold BOOST for speed. Let it get too hot and the engine cuts out.', 'Hold DRIFT through a bend, then let go: the longer the slide, the bigger the push.', 'Press BOOST just as the last lamp goes: a perfect start.', 'Cells of blue light cool your engine and mend your hull.', 'Follow somebody close: their slipstream pulls you along.', 'The Knuckle is the slowest bend there is. Brake before it, not in it.', 'Mushrooms give way a little. Rocks do not.'];
/** the mark of it: two words, and the first one echoing away */
export const LOGO = `<svg class="r-logo" viewBox="0 0 640 214" role="img" aria-label="ECHO RACER"><defs>
<linearGradient id="rL1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".46" stop-color="#bff5ff"/><stop offset=".5" stop-color="#5b55c8"/><stop offset=".56" stop-color="#9a8cff"/><stop offset="1" stop-color="#f4d7ff"/></linearGradient>
<linearGradient id="rL2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d8"/><stop offset=".46" stop-color="#ffc98a"/><stop offset=".5" stop-color="#a83a78"/><stop offset=".58" stop-color="#ff7fae"/><stop offset="1" stop-color="#ffe6c4"/></linearGradient></defs>
<g transform="skewX(-14)" font-family="Michroma,Oxanium,sans-serif" stroke-linejoin="round">
<g font-size="92" fill="none" stroke="#8ff7e6">${[5, 4, 3, 2, 1].map((k) => `<text x="${92 + k * 19}" y="${92 - k * 2.5}" stroke-width="${(2.4 - k * 0.3).toFixed(1)}" opacity="${(0.62 - k * 0.1).toFixed(2)}" textLength="345" lengthAdjust="spacingAndGlyphs">ECHO</text>`).join('')}</g>
<text x="92" y="92" font-size="92" fill="#150a3c" stroke="#150a3c" stroke-width="15" textLength="345" lengthAdjust="spacingAndGlyphs">ECHO</text><text x="92" y="92" font-size="92" fill="url(#rL1)" stroke="url(#rL1)" stroke-width="5" textLength="345" lengthAdjust="spacingAndGlyphs">ECHO</text>
<text x="118" y="186" font-size="100" fill="#150a3c" stroke="#150a3c" stroke-width="17" textLength="490" lengthAdjust="spacingAndGlyphs">RACER</text><text x="118" y="186" font-size="100" fill="url(#rL2)" stroke="url(#rL2)" stroke-width="6" textLength="490" lengthAdjust="spacingAndGlyphs">RACER</text>
<path d="M60 104H470l-9 7H51z" fill="#8ff7e6"/><path d="M20 202H612l-7 5H13z" fill="#ffb35c"/><path d="M496 104h60l-9 7h-60zM572 104h26l-9 7h-26z" fill="#8ff7e6" opacity=".6"/></g></svg>`;
const CHIPSVG = (cls = '') => `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#ffd9a8" stroke-width="3" stroke-linecap="round">${[18, 27, 37, 46].map((p) => `<path d="M${p} 4v9M${p} 51v9M4 ${p}h9M51 ${p}h9"/>`).join('')}</g><rect x="12" y="12" width="40" height="40" rx="6" fill="#3a1030" stroke="#ffb35c" stroke-width="2.5"/><path d="M36 17 23 35h8l-4 13 15-20h-9z" fill="#ffe08a"/></svg>`;
const MINI = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 2 5 14h5l-2 8 11-13h-6z"/></svg>';
const ARROW = (l) => `<svg viewBox="0 0 20 32" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${l ? 'M15 3 4 16l11 13' : 'M5 3l11 13L5 29'}"/></svg>`;
const POOL = BOT_NAMES.filter((b) => b.lang === 'en').flatMap((b) => b.names);

export function createGame(d) {
  const root = document.createElement('div'); root.id = 'racer'; root.lang = 'en'; root.setAttribute('role', 'application'); root.setAttribute('aria-label', 'ECHO RACER'); document.body.append(root); document.body.classList.add('racing');
  const touch = matchMedia('(pointer: coarse)').matches, sound = createSound(d.sfx), $ = (s, o = root) => o.querySelector(s), $$ = (s, o = root) => [...o.querySelectorAll(s)], el = (cls, html, host = root, tag = 'section') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; host.append(e); return e; };
  const keep = () => cleanRacer(d.racer.get()), put = (o) => { d.racer.set(cleanRacer({ ...keep(), ...o })); };
  let state = '', mode = '', kit = null, hangar = null, race = null, view = null, pick = Math.max(0, SHIPS.findIndex((s) => s.id === keep().ship)), chips = 0, cup = null, room = null, halted = false, gone = false, menuAt = 0, job = null, after = null, told = false, endT = 0, rec = null, shade = null, sideways = true, wipeT = 0, fadeIn = null, gridW = 0;

  root.innerHTML = `<video class="r-film" muted playsinline loop preload="auto" disablepictureinpicture poster="${A}film.jpg" style="background-image:url(${A}film.jpg)" hidden><source src="${A}film.mp4" type="video/mp4"></video>`;
  const film = $('.r-film'); film.muted = true; film.defaultMuted = true;
  const title = el('r-s r-title', `<div class="r-shade" style="z-index:-1"></div><div class="r-lines" style="z-index:-1"></div>${LOGO}<div class="r-menu" role="menu">${[['cup', 'Tournament'], ['versus', 'Versus'], ['attack', 'Time Attack'], ['exit', 'Exit']].map(([k, t], i) => `<button type="button" role="menuitem" data-k="${k}" style="--i:${i}">${t}</button>`).join('')}</div><div class="r-foot"><span class="me"></span><span class="what"></span></div>`);
  const WHAT = { cup: 'Eight craft, then four, then two. The winner takes a chip.', versus: 'Race your friends: one code, up to eight craft.', attack: 'You, the clock, three laps. Make the board.', exit: 'Back to the grove.' };
  const pickS = el('r-s r-pick', `<div class="r-drag"></div><div class="hd"><span class="r-k mode"></span><h2 class="r-w">Choose your craft</h2></div><div class="r-name"><h1 class="r-w"></h1><p></p><i class="r-w"></i></div>
    <div class="r-stats r-p">${STATS.map((s) => `<div class="row"><span>${s}</span><div class="r-bar">${Array.from({ length: 10 }, (_, n) => `<u style="--n:${n}"></u>`).join('')}</div></div>`).join('')}</div><div class="r-trait r-p"><span class="r-k">Special</span><b class="r-w"></b><p></p></div>
    <div class="r-grid">${SHIPS.map((s, i) => `<button type="button" class="r-cell" data-i="${i}" aria-label="${s.name}"><i style="${thumb(s.id)}"></i></button>`).join('')}</div>
    <div class="bt"><button type="button" class="r-btn back"><span>Back</span></button><div class="r-chip"><div class="lab"><b>${CHIP.name}</b><br><span class="n"></span></div>${[0, 1, 2].map((i) => `<button type="button" class="r-slot" data-c="${i}" aria-label="Chip ${i + 1}">${MINI}</button>`).join('')}</div><button type="button" class="r-btn gg"><span>Take off</span></button></div>`);
  const brief = el('r-s r-brief', ''), roomS = el('r-s r-room', ''), hud = createHud(root, { onPause: () => halt(true), touch }), end = el('r-s r-end', ''), won = el('r-won', ''), haltS = el('r-s r-halt', `<h1 class="r-w">Paused</h1><button type="button" class="r-btn gg" data-h="on"><span>Carry on</span></button><button type="button" class="r-btn" data-h="again"><span>Start over</span></button><button type="button" class="r-btn warm" data-h="quit"><span>Quit</span></button>`);
  const load = el('r-s r-load', '<h2 class="r-w" style="margin:0">Setting up the course</h2><div class="lb"><u></u></div><p></p>'), wipe = el('r-wipe', '', root, 'div');
  const turn = el('r-s r-turn', `<svg viewBox="0 0 100 100" fill="none" stroke="#8ff7e6" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="ph"><rect x="32" y="16" width="36" height="68" rx="7" fill="#1d1450"/><path d="M45 23h10"/><path d="M44 52l6-9 6 9" stroke="#ffb35c"/></g><path d="M12 50a38 38 0 0 1 13-28M25 12v11H14" stroke="#b08cff"/></svg><h2 class="r-w">Turn your phone<br>sideways</h2><p>ECHO RACER is flown lying down. If it will not turn, switch off the rotation lock.</p><button type="button" class="r-btn back"><span>Back</span></button>`);
  for (const s of [title, pickS, brief, roomS, end, won, haltS, load, turn]) s.hidden = true;

  const tap = (k = 'move') => { sound.play(k); d.buzz('light'); };
  const wiped = (fn) => { wipe.classList.remove('run'); void wipe.offsetWidth; wipe.classList.add('run'); sound.play('swap'); after = fn; wipeT = 0.34; };
  /** which screen */
  function show(s) { state = s; title.hidden = s !== 'title'; film.hidden = s !== 'title'; pickS.hidden = s !== 'pick'; brief.hidden = s !== 'brief'; roomS.hidden = s !== 'room'; end.hidden = s !== 'end'; load.hidden = s !== 'load'; won.hidden = true; if (s === 'title') { film.play?.().catch?.(() => {}); } else film.pause(); if (s !== 'race') hud.root.hidden = true; tune(); }
  const tune = () => { const radio = d.radioOn(); sound.loud = d.sfx.bgEnabled ? Math.min(1.1, 0.25 + 0.85 * d.sfx.bgVolume) : 0; sound.music(radio || !d.sfx.bgEnabled || !sideways && state !== 'race' ? null : state === 'race' || state === 'end' ? 'race' : 'menu'); };

  /* ---------- the title ---------- */
  const items = $$('.r-menu button'); const aim = (i, quiet) => { const n = (i + items.length) % items.length; if (n !== menuAt && !quiet) sound.play('move'); menuAt = n; items.forEach((b, k) => b.classList.toggle('on', k === n)); $('.r-foot .what').textContent = WHAT[items[n].dataset.k]; };
  items.forEach((b, i) => { b.addEventListener('pointerenter', () => aim(i)); b.addEventListener('click', () => { aim(i, true); choose(b.dataset.k); }); });
  function home() { leaveRoom(); cup = null; drop(); show('title'); const k = keep(); $('.r-foot .me').innerHTML = `<b>${esc(d.name())}</b> · chips <b>${k.chips}</b> · wins <b>${k.wins}</b>${k.best ? ` · best <b>${clock(k.best / 1000)}</b>` : ''}`; aim(menuAt, true); }
  function choose(k) { if (wipeT > 0) return; if (k === 'exit') { tap('back'); leave(); return; } tap('pick'); mode = k; wiped(() => toPick()); }

  /* ---------- the hangar ---------- */
  const cells = $$('.r-cell'), slots = $$('.r-slot');
  /** still: in a room already, and only after another craft */
  function toPick(still = false) { if (still === true && (state === 'load' || state === 'race')) return; if (still !== true) leaveRoom(); drop(); if (!kit) kit = createKit(d.renderer); if (!hangar) { hangar = createHangar(kit); } show('pick'); $('.mode', pickS).textContent = { cup: 'Tournament', versus: 'Versus', attack: 'Time attack' }[mode]; chips = 0; $('.r-chip').hidden = mode !== 'cup'; select(pick, 1, true); }
  function select(i, dir = 1, quiet) { i = (i + SHIPS.length) % SHIPS.length; if (!quiet && i !== pick) sound.play('swap'); pick = i; const s = SHIPS[i]; root.style.setProperty('--hue', css(s.hue[0])); root.style.setProperty('--hue2', css(s.hue[1])); hangar.show(i, dir); $('.r-name h1').textContent = s.name; $('.r-name p').textContent = s.make; $('.r-name i').textContent = s.kind; $$('.r-stats .row').forEach((r, k) => $$('u', r).forEach((u, n) => u.classList.toggle('on', n < s.stats[k]))); $('.r-trait b').textContent = s.trait[1]; $('.r-trait p').textContent = s.trait[2]; cells.forEach((c, k) => c.classList.toggle('on', k === i)); chipRow(); }
  function chipRow() { const have = keep().chips; $('.r-chip .n').textContent = have ? `${have - chips} left · +${chips * 10}% speed` : 'Win the tournament to earn one'; slots.forEach((s, i) => { s.classList.toggle('in', i < chips); s.disabled = i >= chips && i >= have; s.style.opacity = s.disabled ? 0.35 : 1; }); }
  cells.forEach((c, i) => c.addEventListener('click', () => { if (i !== pick) { d.buzz('light'); select(i, i > pick ? 1 : -1); } }));
  slots.forEach((s, i) => s.addEventListener('click', () => { const have = keep().chips; chips = i < chips ? i : Math.min(i + 1, have, CHIP.most); sound.play(i < chips ? 'chip' : 'back'); d.buzz('medium'); chipRow(); }));
  $('.back', pickS).addEventListener('click', () => { tap('back'); wiped(room ? toRoom : home); }); $('.gg', pickS).addEventListener('click', off);
  { const g = $('.r-drag'); let x = null, x0 = 0, t0 = 0; g.addEventListener('pointerdown', (e) => { x = x0 = e.clientX; t0 = performance.now(); g.setPointerCapture?.(e.pointerId); }); g.addEventListener('pointermove', (e) => { if (x === null) return; hangar.push((e.clientX - x) * 0.012); x = e.clientX; }); const u = (e) => { if (x === null) return; const dx = e.clientX - x0; if (performance.now() - t0 < 260 && Math.abs(dx) > 46) select(pick + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); x = null; }; g.addEventListener('pointerup', u); g.addEventListener('pointercancel', u); }
  /** chosen */
  function off() { if (wipeT > 0) return; tap('pick'); const id = SHIPS[pick].id; put({ ship: id }); if (mode === 'cup') { if (chips) { put({ chips: keep().chips - chips }); d.save(); } newCup(id, chips); wiped(toBrief); } else if (mode === 'attack') wiped(() => attack(id)); else { if (room) room.setShip(id); wiped(toRoom); } }

  /* ---------- the tournament ---------- */
  function newCup(ship, chipsIn) { const was = crew.get(), who = rivals(7, { pool: POOL, last: was.last, recent: was.recent, ships: SHIPS.map((s) => s.id).filter((s) => s !== ship) }); crew.set(who); const sk = skills(7, 8); cup = { size: 8, rounds: [], left: [{ id: 'me', name: d.name(), ship, chips: chipsIn, you: true }, ...who.map((q, i) => ({ id: 'bot' + i, ...q, form: sk[i] }))], over: false }; cup.rounds[0] = cup.left.slice(); }
  const seat = (q, i, cls = '') => (q ? `<div class="r-seat ${q.you ? 'you' : ''} ${cls}"><i style="${thumb(q.ship)}"></i><span>${esc(q.name)}</span><small>${q.you ? 'YOU' : q.busy ? 'STILL RACING' : q.again ? 'RIVAL' : SHIP[q.ship].name}</small></div>` : `<div class="r-seat empty"><i style="visibility:hidden"></i><span>·</span></div>`);
  function toBrief() {
    drop(); show('brief'); const n = cup.size, k = { 8: ['Round one', 'First four go through', 0], 4: ['Semifinal', 'First two go through', 1], 2: ['The duel', 'Winner takes the chip', 2] }[n], col = (size, i) => { const l = cup.rounds[i], next = cup.rounds[i + 1]; return `<div class="r-col">${Array.from({ length: size }, (_, j) => seat(l && l[j], j, next && l && !next.some((q) => q.id === l[j].id) ? 'out' : '')).join('')}</div>`; };
    brief.innerHTML = `<div class="top"><div><span class="r-k">Echo Racer Tournament</span><h1 class="r-w">${k[0]}</h1></div><p>${k[1]}<br>${LAPS[n]} laps</p></div><div class="r-tree">${col(8, 0)}${col(4, 1)}${col(2, 2)}<div class="r-cup">${CHIPSVG()}<span class="r-w" style="font-size:.7em">${CHIP.name}</span></div></div><div class="r-bt"><button type="button" class="r-btn back"><span>Give up</span></button><button type="button" class="r-btn gg"><span>To the grid</span></button></div>`;
    $('.back', brief).addEventListener('click', () => { tap('back'); wiped(home); }); $('.gg', brief).addEventListener('click', () => { if (wipeT > 0) return; tap('pick'); wiped(() => { const sk = skills(n - 1, n); let i = 0; const field = cup.left.map((q) => ({ ...q, skill: q.you ? undefined : clamp((q.form + sk[i++]) / 2 + 0.06, 0.2, 0.98) })); const mine = field.findIndex((q) => q.you); if (n === 8) { field.push(field.splice(mine, 1)[0]); } start({ field, laps: LAPS[n], pace: PACE[n], soft: SOFT[n] }); }); });
  }
  function cupOver() { const n = cup.size, place = race.you.place, next = n / 2, list = race.order.map((c) => cup.left.find((q) => q.id === c.id)); put({ races: keep().races + 1 }); if (n === 2) { cup.over = true; return place === 1 ? 'won' : 'lost'; } cup.left = list.slice(0, next); cup.rounds.push(cup.left.slice()); cup.size = next; return place <= next ? 'through' : 'lost'; }

  /* ---------- against the clock ---------- */
  function attack(ship) { const g = ghosts.get(); start({ field: [{ id: 'me', name: d.name(), ship, you: true }], laps: LAPS.attack, solo: true, ghost: g }); rec = { ship, t: 0, p: [] }; }

  /* ---------- friends ---------- */
  let typed = '', joinMsg = '';
  function leaveRoom() { if (room) { room.leave(); room = null; } typed = ''; }
  const roomOn = { change() { if (state === 'room') paintRoom(); }, lost() { if (state === 'room') { joinMsg = 'No connection. Try again.'; leaveRoom(); paintRoom(); } }, start({ grid, laps }) { const field = grid.map((q) => ({ id: q.id, name: q.name, ship: q.ship, you: q.id === room.id, far: q.id !== room.id && !(room.host && q.id.startsWith('bot')), skill: 0.45 + 0.45 * Math.random() })); start({ field, laps, friends: true }); } };
  function toRoom() { if (state === 'load' || state === 'race') return; const after_ = state === 'end'; drop(); show('room'); if (room && after_) room.rest(); paintRoom(); } // (the race may have been called while one was in the hangar)
  function enter(code, host) { joinMsg = ''; room = openRoom(code, { me: { name: d.name(), ship: SHIPS[pick].id }, host, local: d.local, on: roomOn }); room.t = performance.now(); paintRoom(); }
  function paintRoom() {
    const back = '<div class="r-bt"><button type="button" class="r-btn back"><span>Back</span></button>';
    if (!room) { roomS.innerHTML = `<h1 class="r-w">Versus</h1><div class="r-p" style="align-self:start"><span class="r-k">Start one</span><p style="margin:.3em 0 .9em">Open a room and read your friends the code.</p><button type="button" class="r-btn gg mk"><span>Open a room</span></button></div><div><span class="r-k">Have a code?</span><div class="r-code r-w">${[0, 1, 2, 3].map((i) => `<b>${typed[i] || ''}</b>`).join('')}</div><div class="r-keys">${[...LETTERS].map((l) => `<button type="button" data-l="${l}">${l}</button>`).join('')}</div><p style="margin:.5em 0 0;color:#ffb35c;min-height:1.3em">${esc(joinMsg)}</p></div>${back}<button type="button" class="r-btn del" ${typed ? '' : 'disabled'}><span>Delete</span></button><button type="button" class="r-btn gg jn" ${typed.length === 4 ? '' : 'disabled'}><span>Join</span></button></div>`;
      $('.mk', roomS).addEventListener('click', () => { tap('pick'); enter(newCode(), true); }); $$('[data-l]', roomS).forEach((b) => b.addEventListener('click', () => type(b.dataset.l))); $('.del', roomS).addEventListener('click', () => type('')); $('.jn', roomS).addEventListener('click', () => { if (isCode(typed)) { tap('pick'); enter(typed, false); } });
    } else { const l = room.folk, me = l.find((q) => q.you), ok = room.hosted; roomS.innerHTML = `<h1 class="r-w">Versus</h1><div><span class="r-k">Room code</span><div class="r-code r-w">${[...room.code].map((c) => `<b>${c}</b>`).join('')}</div><p style="margin:.4em 0;color:#c6caf7">${!room.live ? 'Opening…' : room.host ? 'Friends join with VERSUS, then this code. Empty places are flown by the crew.' : ok ? 'Waiting for the host to start.' : 'Looking for the room…'}</p></div><div class="r-list">${l.map((q, i) => seat(q, i)).join('')}${Array.from({ length: Math.max(0, SEATS - l.length) }, () => '<div class="r-seat empty"><i style="visibility:hidden"></i><span>crew</span></div>').join('')}</div>${back}<button type="button" class="r-btn sh"><span>Change craft</span></button>${room.host ? `<button type="button" class="r-btn gg st" ${room.live ? '' : 'disabled'}><span>Start the race</span></button>` : ''}</div>`; void me;
      if (room.host) $('.st', roomS).addEventListener('click', () => { if (wipeT > 0) return; tap('pick'); const folk = room.folk.filter((q) => !q.busy), ships = SHIPS.map((s) => s.id).filter((s) => !folk.some((q) => q.ship === s)), was = crew.get(), who = rivals(SEATS - folk.length, { pool: POOL, last: [], recent: was.recent, ships }); room.start([...who.map((q, i) => ({ id: 'bot' + i, ...q })), ...folk.sort(() => Math.random() - 0.5)], LAPS.versus); });
      $('.sh', roomS).addEventListener('click', () => { tap(); wiped(() => toPick(true)); });
    }
    $('.back', roomS).addEventListener('click', () => { tap('back'); if (room) { leaveRoom(); paintRoom(); } else wiped(toPick); });
  }
  const type = (l) => { sound.play(l ? 'move' : 'back'); typed = l ? (typed + l).slice(0, 4) : typed.slice(0, -1); joinMsg = ''; paintRoom(); };

  /* ---------- a race ---------- */
  let last = null;
  function drop() { if (view) { view.dispose(); view = null; } if (shade) { shade.dispose(); shade = null; } race = null; rec = null; hud.end(); sound.hush(); halted = false; haltS.hidden = true; told = false; }
  /** the land there made ready and the craft brought out, a little every frame, behind a screen that says so */
  function start(o) { drop(); last = o; show('load'); $('p', load).textContent = TIPS[Math.floor(Math.random() * TIPS.length)]; job = { o, at: 0, t: 0, made: false }; if (!kit) kit = createKit(d.renderer); }
  function loading() {
    if (!job) return;
    const C = course(), q = C.place(-20, 0), bar = (k) => { $('.lb u', load).style.transform = `scaleX(${k})`; }; job.t++;
    if (job.at === 0) { const ok = d.w.prepare(q.x, q.z, 26, 1); bar(Math.min(0.6, job.t / 60)); if (ok || job.t > 420) job.at = 1; return; }
    if (job.at === 1) { const o = job.o; race = createRace({ field: o.field, laps: o.laps, solo: !!o.solo, pace: o.pace || 1, soft: o.soft ?? 0.05, linger: o.friends ? 40 : 6 }); view = createRaceView({ w: d.w, renderer: d.renderer, camera: d.camera, kit, hero: d.hero }, race); if (o.ghost) shade = createGhost(o.ghost); view.update(0.001, performance.now()); job.at = 2; bar(0.75); const g = [d.w.scene]; job.ready = false; job.since = performance.now(); Promise.all(g.map((s) => compileFor(d.renderer, s, d.camera, d.w.scene, d.post.target))).catch(() => {}).then(() => { if (job) job.ready = true; }); return; }
    if (!job.ready && performance.now() - job.since < 9000) { bar(Math.min(0.97, 0.75 + (performance.now() - job.since) / 9000 * 0.22)); return; }
    bar(1); if (room) { if (!job.askAt || performance.now() - job.askAt > 500) { job.askAt = performance.now(); $('p', load).textContent = 'Waiting for everybody to be there…'; if (!room.ready()) return; } else return; }
    const o = job.o; job = null; wiped(() => { show('race'); hud.begin(race, { best: keep().best }); told = false; endT = 0; skipIt = false; if (o.solo) rec = { ship: o.field[0].ship, t: 0, p: [] }; });
  }
  /** the run to beat, drawn as a shape of light */
  function createGhost(g) { const s = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.75, 0.95), transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }), c = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.6, 7).rotateX(Math.PI / 2).scale(1.25, 0.5, 1), m), e = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.04, 6, 30).rotateX(Math.PI / 2), m); s.add(c, e); s.rotation.order = 'YXZ'; d.w.scene.add(s); const P = g.p; return { at(t) { const u = Math.max(0, t) * 10, i = Math.min(Math.floor(u), P.length / 4 - 2), f = clamp(u - i, 0, 1), a = i * 4, L = (k, q) => (P[a + k] + (P[a + 4 + k] - P[a + k]) * f) / q; s.position.set(L(0, 10), L(1, 10), L(2, 10)); const y0 = P[a + 3] / 100, y1 = P[a + 7] / 100; s.rotation.y = y0 + wrap(y1 - y0) * f; s.visible = t > 0 && i < P.length / 4 - 2; }, dispose() { d.w.scene.remove(s); c.geometry.dispose(); e.geometry.dispose(); m.dispose(); } }; }
  const SAYS = { go: ['GO!'], overheat: ['OVERHEATED', 'Let it cool', true], wreck: ['WRECKED', '', true], spring: ['SPRING CAP!'], pulse: null };
  function hear(e) {
    const mine = e.c === race.you; if (e.what === 'finish') { if (mine) { const p = race.solo ? 0 : e.k; hud.say(race.solo ? 'FINISH!' : p === 1 ? 'WINNER!' : 'FINISH · ' + nth(p), clock(e.c.time)); sound.play(race.solo || p <= race.all.length / 2 ? 'win' : 'lose'); d.buzz('heavy'); } return; }
    if (e.what === 'go') { hud.say('GO!'); sound.play('go'); d.buzz('heavy'); return; } if (e.what === 'start') { if (e.k) { hud.say('PERFECT START'); sound.play('boost'); d.buzz('medium'); } else { hud.say('ENGINE FLOODED', 'Too soon', true); sound.play('deny'); } return; }
    if (e.what === 'over') return; view.event(e); if (e.what === 'wreck' && !mine) { const q = view.all[e.c.k].c; if (Math.hypot(q.x - race.you.x, q.z - race.you.z) < 160) sound.play('wreck'); return; } if (!mine && e.what !== 'knock') return;
    if (e.what === 'lap') { const l = race.you.lapT[e.k - 1] ?? 0; if (e.k < race.laps) { const fin = e.k === race.laps - 1; hud.say(fin ? 'FINAL LAP' : 'LAP ' + (e.k + 1), clock(l)); sound.play(fin ? 'final' : 'lap'); } return; }
    if (SAYS[e.what]) hud.say(...SAYS[e.what]); if (e.what === 'turbo' && e.k > 1) hud.say(e.k > 2 ? 'SUPER TURBO' : 'TURBO', '', e.k > 2); if (e.what === 'up' && e.k === 1) hud.say('IN THE LEAD');
    sound.play({ spring: 'spring', rock: 'rock', stem: 'stem', wall: 'wall' }[e.what] || e.what, e.k); if (['wall', 'knock', 'land'].includes(e.what)) d.buzz(e.k > 40 ? 'medium' : 'light'); else if (['rock', 'stem', 'wreck', 'overheat'].includes(e.what)) d.buzz('heavy'); else if (e.what === 'pad' || e.what === 'turbo') d.buzz('light');
  }
  let skipIt = false; root.addEventListener('pointerdown', () => { if (state === 'race' && race && race.you.done && endT > 2.6) skipIt = true; }, true); // (home already: a tap, and on to the result)
  let boostWas = false, near = new Map(), lampWas = 9;
  function racing(dt, now) {
    const c = race.you, inp = hud.read(), me = c.inp; me.boost = inp.boost; me.brake = inp.brake; me.go = 1;
    { const s = inp.steer, lost = 1 - Math.min(1, Math.abs(s) * 1.4), C = race.C, i = C.at(c.i + Math.round((c.v * 0.22) / C.step)), a = clamp(wrap(c.way - c.yaw) * 1.5 + (C.k[i] * c.v) / c.g.turn * 0.55 - clamp(c.w / 34, -1, 1) * 0.12, -0.5, 0.5) * lost; me.steer = clamp(s + (c.v > 20 ? a : 0), -1, 1); } // (hands off, it keeps more or less to the way: a little of the steering is the craft's own)
    if (race.phase === 'grid') { const n = Math.ceil(-race.t); if (n !== lampWas && n <= 3 && n > 0) { sound.play('lamp'); d.buzz('light'); } lampWas = n; }
    if (room) room.net.forEach((q, id) => { const o = race.all.find((k) => k.id === id); if (o && o.remote) { if (!o.net || q.heard !== o.net.heard) o.net = { ...q }; } });
    race.step(dt); if (c.boosting && !boostWas) sound.play('boost'); boostWas = c.boosting;
    for (const e of race.events.splice(0)) hear(e);
    for (const o of race.all) { if (o === c) continue; const q = Math.hypot(o.x - c.x, o.z - c.z), was = near.get(o.id) || 999, rel = Math.hypot(o.vx - c.vx, o.vz - c.vz); if (q < 11 && was >= 11 && rel > 14) sound.play('pass', Math.min(1, rel / 60)); near.set(o.id, q); }
    if (rec && race.phase !== 'grid' && !c.done) { while (rec.t <= race.t && rec.p.length < 23000) { rec.p.push(Math.round(c.x * 10), Math.round(c.y * 10), Math.round(c.z * 10), Math.round(c.yaw * 100)); rec.t += 0.1; } } if (shade) shade.at(race.t);
    if (room) { const mine = race.all.filter((q) => !q.remote); room.tick(dt, mine); }
    sound.engine(c.v, c.boosting || c.kick > 0 || c.pad > 0 ? 1 : 0, Math.min(1, c.drift), c.hot > 0, c.air, c.wreck <= 0 && !document.hidden);
    view.update(dt, now); hud.update(dt, view, root.clientWidth, root.clientHeight);
    if (c.done && !told) { endT += dt; if (endT > 2.6 && (race.solo || race.over || skipIt || endT > (room ? 41 : 7))) { skipIt = false; told = true; if (!race.over) race.finish(); finish(); } }
  }
  function halt(on) { if (state !== 'race' || race.you.done) return; if (halted !== on) tap(on ? 'back' : 'pick'); halted = on; haltS.hidden = !on; $('[data-h="again"]', haltS).hidden = !!room || mode !== 'attack'; $('h1', haltS).textContent = room ? 'The race goes on' : 'Paused'; hud.letGo(); sound.hush(); }
  haltS.addEventListener('click', (e) => { const b = e.target.closest('[data-h]'); if (!b) return; if (b.dataset.h === 'on') halt(false); else { tap('back'); const a = b.dataset.h; haltS.hidden = true; halted = false; wiped(() => (a === 'again' ? attack(last.field[0].ship) : home())); } });

  /* ---------- how it came out ---------- */
  const row = (rank, q, time, small = '', cls = '') => `<div class="r-row r-px ${cls}" style="--k:${css(shipOf(q.ship).hue[0])}"><b>${rank}</b><i style="${thumb(q.ship)}"></i><span>${esc(q.name)}${small ? `<small>${small}</small>` : ''}</span><em>${time}</em></div>`;
  /** the rows land one on another from the top down */
  function stack() { const rows = $$('.r-row', end), step = rows.length > 9 ? 0.15 : 0.24; rows.forEach((r, i) => { fall.push({ t: 0.35 + i * step, fn() { r.classList.add('in'); sound.play('stack', rows.length - i - 1); d.buzz('light'); } }); }); return 0.35 + rows.length * step; }
  let fall = [];
  function bottom(l) { const b = document.createElement('div'); b.className = 'r-bt'; b.innerHTML = l.map(([k, t, c]) => `<button type="button" class="r-btn ${c || ''}" data-b="${k}"><span>${t}</span></button>`).join(''); end.append(b); $$('button', b).forEach((x, i) => x.addEventListener('click', () => { if (wipeT > 0) return; tap(l[i][2] ? 'pick' : 'back'); l[i][3](); })); }
  function finish() {
    hud.root.hidden = true; haltS.hidden = true; fall = []; const c = race.you; state = 'end'; end.hidden = false; won.hidden = true;
    if (race.solo) { clocked(c); return; }
    const how = cup && mode === 'cup' ? cupOver() : '', n = race.all.length, cut = mode === 'cup' ? (n === 8 ? 4 : n === 4 ? 2 : 1) : 0, xp = mode === 'cup' ? { 8: [10, 8, 6, 5, 3, 3, 2, 2], 4: [16, 12, 6, 4], 2: [60, 20] }[n][c.place - 1] : Math.max(3, 14 - c.place * 2); d.gain(xp);
    const head = mode !== 'cup' ? ['Result', nth(c.place)] : how === 'won' ? ['Champion', 'The tournament is yours'] : how === 'through' ? [nth(c.place) + ' place', 'You are through'] : [nth(c.place) + ' place', n === 2 ? 'So close' : 'Out of the tournament'];
    end.innerHTML = `<h1 class="r-w">${head[0]}<small>${head[1]}</small></h1><div class="r-rows">${race.order.map((q, i) => row(nth(i + 1), { name: q.name, ship: q.ship.id }, i === 0 ? clock(q.time) : '+' + (q.time - race.order[0].time).toFixed(3), q === race.fast?.c ? 'FASTEST LAP' : '', `${q.you ? 'you' : ''} ${cut && i === cut ? 'cut' : ''}`)).join('')}</div>`; const t = stack();
    if (mode === 'cup') { if (how === 'won') { put({ chips: keep().chips + 1, wins: keep().wins + 1 }); d.save(); fall.push({ t: t + 1.1, fn: prize }); } else if (how === 'through') bottom([['q', 'Give up', '', () => wiped(home)], ['n', 'Next round', 'gg', () => wiped(toBrief)]]); else bottom([['m', 'Menu', '', () => wiped(home)], ['a', 'Try again', 'gg', () => { wiped(toPick); }]]); }
    else bottom([['m', 'Leave', '', () => wiped(home)], ['r', 'Back to the room', 'gg', () => wiped(toRoom)]]);
  }
  function prize() { won.hidden = false; end.append(won); won.innerHTML = `<span class="r-k">First place takes</span>${CHIPSVG('chip')}<h1 class="r-w">${CHIP.name}</h1><p>+10% top speed. Put it in before your next tournament.<br>It burns out with use. You have ${keep().chips}.</p><button type="button" class="r-btn gg"><span>Claim it</span></button>`; sound.play('win'); d.buzz('heavy'); $('button', won).addEventListener('click', () => { sound.play('chip'); d.buzz('medium'); wiped(home); }); }
  async function clocked(c) {
    const ms = Math.round(c.time * 1000), k = keep(), better = !k.best || ms < k.best; d.gain(better ? 14 : 5); if (better) { put({ best: ms, with: c.ship.id, races: k.races + 1 }); if (rec) { ghosts.set({ ship: c.ship.id, ms, p: rec.p }); } d.save(); } else put({ races: k.races + 1 });
    const mine = { name: d.name(), ms: better ? ms : k.best, ship: better ? c.ship.id : k.with }; end.innerHTML = `<h1 class="r-w">${better ? 'New record' : 'Time attack'}<small>${clock(c.time)} · laps ${c.lapT.map((t) => clock(t)).join(' · ')}</small></h1><div class="r-rows"><p class="r-px" style="text-align:center;font-size:.7em;margin:3em 0">READING THE BOARD…</p></div>`;
    const r = race; bottom([['m', 'Menu', '', () => wiped(home)], ['a', 'Again', 'gg', () => wiped(() => attack(c.ship.id))]]); if (better) await submit(mine); const got = await top(50); if (gone || state !== 'end' || race !== r) return;
    const list = board(got.rows, mine, 8); $('.r-rows').innerHTML = list.map((q) => row(nth(q.rank), q, clock(q.ms / 1000), q.crew ? 'CREW' : q.me ? 'YOU' : '', `${q.me ? 'you' : ''} ${q.rank > 8 ? 'cut' : ''}`)).join(''); if (!got.online) { const s = $('h1 small', end); s.innerHTML += '<br>This device only: sign in and be online for the world board'; } stack();
  }

  /* ---------- hands, and the way the phone is held ---------- */
  const isUp = () => innerHeight > innerWidth * 1.02;
  function hold() { const up = isUp(); if (sideways === !up) return; sideways = !up; turn.hidden = !up; if (up) { hud.letGo(); if (state === 'race' && !room) { sound.hush(); halt(true); } } else if (state === '') home(); tune(); }
  $('.back', turn).addEventListener('click', () => { tap('back'); if (state === 'race' || state === 'end' || state === 'brief' || state === 'load') { job = null; } leave(); });
  const stop = (e) => { if (e.target && e.target.closest && e.target.closest('.mustUpdate')) return; e.stopImmediatePropagation(); };
  const onKey = (e) => {
    if (e.metaKey || e.ctrlKey && e.code !== 'ControlLeft') return; stop(e); const down = e.type === 'keydown'; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); hud.key(e.code, down); if (!down || e.repeat || !sideways || wipeT > 0) return; const ok = e.code === 'Enter' || e.code === 'Space';
    if (state === 'title') { if (e.code === 'ArrowDown') aim(menuAt + 1); else if (e.code === 'ArrowUp') aim(menuAt - 1); else if (ok) { e.preventDefault(); choose(items[menuAt].dataset.k); } else if (e.code === 'Escape') choose('exit'); }
    else if (state === 'pick') { if (e.code === 'ArrowRight') select(pick + 1, 1); else if (e.code === 'ArrowLeft') select(pick - 1, -1); else if (e.code === 'ArrowDown') select(pick + 5, 1); else if (e.code === 'ArrowUp') select(pick - 5, -1); else if (ok) { e.preventDefault(); off(); } else if (e.code === 'Escape') $('.back', pickS).click(); }
    else if (state === 'brief' || state === 'end' || state === 'room') { if (state === 'room' && !room && /^Key[A-Z]$/.test(e.code) && LETTERS.includes(e.code[3])) { if (typed.length < 4) type(e.code[3]); } else if (state === 'room' && e.code === 'Backspace') type(''); else if (ok) { e.preventDefault(); const b = $$('.r-btn.gg', state === 'brief' ? brief : state === 'end' ? (won.hidden ? end : won) : roomS).pop(); if (b && !b.disabled) b.click(); } else if (e.code === 'Escape') { const b = $('.r-btn:not(.gg)', state === 'brief' ? brief : state === 'end' ? end : roomS); if (b) b.click(); } }
    else if (state === 'race' && (e.code === 'Escape' || e.code === 'KeyP')) halt(!halted);
  };
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true); const still = (e) => e.stopPropagation(); for (const k of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'wheel', 'click']) root.addEventListener(k, still); root.addEventListener('contextmenu', (e) => e.preventDefault());
  const onHide = () => { if (document.hidden) { sound.hush(); hud.letGo(); if (state === 'race' && !room) halt(true); } else if (state === 'title') film.play?.().catch?.(() => {}); }; document.addEventListener('visibilitychange', onHide);
  film.addEventListener('error', () => { film.removeAttribute('src'); }, true);

  function leave() { if (gone) return; gone = true; const fin = () => { leaveRoom(); drop(); sound.stop(); if (hangar) { hangar.dispose(); hangar = null; } removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true); document.removeEventListener('visibilitychange', onHide); film.pause(); film.removeAttribute('src'); film.load?.(); root.remove(); document.body.classList.remove('racing'); d.leave(); }; fadeIn = null; fin(); }
  const api = {
    get state() { return state; }, get race() { return race; }, get view() { return view; }, get hangar() { return hangar; }, get gone() { return gone; }, get room() { return room; }, hud, home, select, start, choose, off, leave, halt, toPick, newCup, toBrief, finish, get cup() { return cup; }, draw: d.draw,
    step(dt, now) {
      if (gone) return; hold(); d.idle(dt); if (wipeT > 0 && (wipeT -= dt) <= 0 && after) { const f = after; after = null; f(); if (gone) return; } for (let i = fall.length - 1; i >= 0; i--) { const f = fall[i]; if ((f.t -= dt) <= 0) { fall.splice(i, 1); if (state === 'end') f.fn(); } }
      if (room && state !== 'race') room.tick(dt); if (room && !room.host && state === 'room' && room.live && !room.hosted && performance.now() - room.t > 9000) { joinMsg = `No room called ${room.code}.`; leaveRoom(); paintRoom(); }
      if (!sideways && !(room && state === 'race')) return; // (held upright: everything waits)
      if (state === 'load') { loading(); return; }
      if (state === 'pick') { if (hangar) { hangar.update(dt, d.camera.aspect); const post = d.post; post.setSun(UP, NIGHT, 0, 1, 4000, 0); post.render(hangar.scene, hangar.cam, now / 1000, 0, 0.3, 0, null); } return; }
      if (race && view) { if (!halted || room) racing(dt, now); d.draw(now); }
    },
  };
  sideways = null; void gridW; void newPilot; const first = isUp(); sideways = !first; turn.hidden = !first; if (!first) home(); else tune(); return api;
}
const UP = new THREE.Vector3(0, 1, 0), NIGHT = new THREE.Color(0, 0, 0);
