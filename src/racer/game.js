// ECHO RACER (에코 레이서), from the title to the last result: the screens, and what leads to what. It is brought in only when somebody takes the
// crew up on a race (door.js), and has the whole screen till it is left. It looks like nothing else here (racer.css), and speaks the game's language
// (i18n.js). A word is there only if one would not know what it says, or what to do, without it: no captions on what can be seen, no flavour.
// (The title's menu, the board's name and the rounds' are English in both: they belong to the look of it, as the mark does.)
//
//   the title → TOURNAMENT (eight, then four, then two), VERSUS (friends, by a code), TIME ATTACK (a map of one's choosing, alone, three laps; its board is a button away)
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
import { createRiders, RIDERS } from './riders.js';
import { createRace, clock } from './race.js';
import { ventIn } from './drive.js';
import { createRaceView } from './raceView.js';
import { createHud, nth, esc, css } from './hud.js';
import { createSound } from './sound.js';
import { LOUNGE, createShuffle } from './tracks.js';
const shuffle = createShuffle(); // (goes on where it was, when one comes back to race)
import { SHIPS, SHIP, STATS, CHIP, shipOf } from './ships.js';
import { rivals, skills, PACE, SOFT, LAPS, ghost as ghosts, crew, cleanRacer, cleanMaps, newCupMaps } from './save.js';
import { HOME, MAPS, mapOf, keptAs } from './maps.js';
import { createMapPick, whereCard } from './mapPick.js';
import { Q } from '../quality.js';
import { submit, top, board } from './ranks.js';
import { openRoom, newCode, isCode, SEATS, LETTERS } from './room.js';
import { newPilot } from './pilot.js';
import { compileFor } from '../warm.js';
import { t as tt, lang } from '../i18n.js';
import { BOT_NAMES } from '../botNames.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), A = '/assets/racer/';
const thumb = (id) => { const n = SHIP[id].n; return `background-position:${(n % 5) * 25}% ${Math.floor(n / 5) * 33.333}%`; };
const TIPS = ['Boost too long and the engine overheats and cuts out', 'Let go of a drift to burst forward: the longer, the stronger', 'Hit boost just as the lights turn green for a perfect start', 'Blue lights cool the engine and repair the hull', 'Tuck in close behind a rival to pick up speed'];
const BACK = `<button type="button" class="r-ib back" aria-label="${tt('Back')}"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" aria-hidden="true"><path d="M12.500 4l-6 6 6 6"/></svg></button>`;
const CHEV = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" aria-hidden="true"><path d="M12.500 4l-6 6 6 6"/></svg>';
const CHIPSVG = `<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="#ffd9a8" stroke-width="3" stroke-linecap="round">${[18, 27, 37, 46].map((p) => `<path d="M${p} 4v9M${p} 51v9M4 ${p}h9M51 ${p}h9"/>`).join('')}</g><rect x="12" y="12" width="40" height="40" rx="6" fill="#3a1030" stroke="#ffb35c" stroke-width="2.5"/><path d="M36 17 23 35h8l-4 13 15-20h-9z" fill="#ffe08a"/></svg>`;
const CUP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 5.500H3.500c0 3 1.300 5 3.900 5.300M17 5.500h3.500c0 3-1.300 5-3.900 5.300M12 14v3.500M8 20.500h8M9.500 20.500c0-2 1-3 2.500-3s2.500 1 2.500 3"/></svg>';
const MINI = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 2 5 14h5l-2 8 11-13h-6z"/></svg>';
/** the mark of it: two words, and the first one echoing away */
const LOGO = `<svg class="r-logo" viewBox="0 0 640 214" role="img" aria-label="ECHO RACER"><defs>
<linearGradient id="rL1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".46" stop-color="#bff5ff"/><stop offset=".5" stop-color="#5b55c8"/><stop offset=".56" stop-color="#9a8cff"/><stop offset="1" stop-color="#f4d7ff"/></linearGradient>
<linearGradient id="rL2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d8"/><stop offset=".46" stop-color="#ffc98a"/><stop offset=".5" stop-color="#a83a78"/><stop offset=".58" stop-color="#ff7fae"/><stop offset="1" stop-color="#ffe6c4"/></linearGradient></defs>
<g transform="skewX(-14)" font-family="Michroma,Oxanium,sans-serif" stroke-linejoin="round">
<g font-size="92" fill="none" stroke="#8ff7e6">${[5, 4, 3, 2, 1].map((k) => `<text x="${92 + k * 19}" y="${92 - k * 2.5}" stroke-width="${(2.4 - k * 0.3).toFixed(1)}" opacity="${(0.62 - k * 0.1).toFixed(2)}" textLength="345" lengthAdjust="spacingAndGlyphs">ECHO</text>`).join('')}</g>
<text x="92" y="92" font-size="92" fill="#150a3c" stroke="#150a3c" stroke-width="15" textLength="345" lengthAdjust="spacingAndGlyphs">ECHO</text><text x="92" y="92" font-size="92" fill="url(#rL1)" stroke="url(#rL1)" stroke-width="5" textLength="345" lengthAdjust="spacingAndGlyphs">ECHO</text>
<text x="118" y="186" font-size="100" fill="#150a3c" stroke="#150a3c" stroke-width="17" textLength="490" lengthAdjust="spacingAndGlyphs">RACER</text><text x="118" y="186" font-size="100" fill="url(#rL2)" stroke="url(#rL2)" stroke-width="6" textLength="490" lengthAdjust="spacingAndGlyphs">RACER</text>
<path d="M60 104H470l-9 7H51z" fill="#8ff7e6"/><path d="M20 202H612l-7 5H13z" fill="#ffb35c"/><path d="M496 104h60l-9 7h-60zM572 104h26l-9 7h-26z" fill="#8ff7e6" opacity=".6"/></g></svg>`;
const POOL = BOT_NAMES.filter((b) => b.lang === 'en').flatMap((b) => b.names);

export function createGame(d) {
  const root = document.createElement('div'); root.id = 'racer'; root.lang = lang; root.setAttribute('role', 'application'); root.setAttribute('aria-label', 'ECHO RACER'); document.body.append(root); document.body.classList.add('racing');
  const touch = matchMedia('(pointer: coarse)').matches, sound = createSound(d.sfx), $ = (s, o = root) => o.querySelector(s), $$ = (s, o = root) => [...o.querySelectorAll(s)], el = (cls, html, host = root, tag = 'section') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; host.append(e); return e; };
  const keep = () => cleanRacer(d.racer.get()), put = (o) => { d.racer.set(cleanRacer({ ...keep(), ...o })); };
  const riders = createRiders(d.hero, d.w.scene);
  let state = '', mode = '', kit = null, hangar = null, race = null, view = null, pick = Math.max(0, SHIPS.findIndex((s) => s.id === keep().ship)), chips = 0, cup = null, asked = 0, room = null, halted = false, gone = false, menuAt = 0, job = null, after = null, told = false, endT = 0, rec = null, shade = null, map = HOME, place = null, sideways = true, wipeT = 0, fadeIn = null, gridW = 0;

  root.innerHTML = `<video class="r-film" muted playsinline loop preload="auto" disablepictureinpicture poster="${A}film.jpg" style="background-image:url(${A}film.jpg)" hidden><source src="${A}film.mp4" type="video/mp4"></video>`;
  const film = $('.r-film'); film.muted = true; film.defaultMuted = true;
  const btn = (cls, text, more = '') => `<button type="button" class="r-btn ${cls}" ${more}><span>${text}</span></button>`;
  const title = el('r-s r-title', `<div class="r-shade"></div><div class="r-lines"></div>${LOGO}<div class="r-menu" role="menu">${[['cup', 'Tournament'], ['versus', 'Versus'], ['attack', 'Time attack'], ['exit', 'Exit']].map(([k, t], i) => `<button type="button" role="menuitem" data-k="${k}" lang="en" style="--i:${i}">${t}</button>`).join('')}</div><p class="r-wins"></p>`);
  const pickS = el('r-s r-pick', `<div class="r-drag"></div><div class="r-name"><h1 class="r-w"></h1><p></p></div>
    <div class="r-stats r-p">${STATS.map((s) => `<div class="row"><span>${tt(s)}</span><div class="r-bar">${Array.from({ length: 10 }, (_, n) => `<u style="--n:${n}"></u>`).join('')}</div></div>`).join('')}</div>
    <div class="r-grid">${SHIPS.map((s, i) => `<button type="button" class="r-cell" data-i="${i}" aria-label="${s.name}"><i style="${thumb(s.id)}"></i></button>`).join('')}</div>
    <div class="r-bt">${BACK}<div class="r-chip"><span></span>${[0, 1, 2].map((i) => `<button type="button" class="r-slot" data-c="${i}" aria-label="${CHIP.name}">${MINI}</button>`).join('')}</div>${btn('r-look', 'Rankings', 'lang="en"')}${btn('gg', '')}</div>`);
  const mapsS = el('r-s r-maps', `<div class="r-bt">${BACK}${btn('gg', tt('Select'))}</div>`), brief = el('r-s r-brief', ''), roomS = el('r-s r-room', ''), boardS = el('r-s r-board', `<div class="r-top">${BACK}<h1 class="r-w" lang="en">Rankings</h1><div class="r-bm"><button type="button" data-n="-1" aria-label="${tt('Previous')}">${CHEV}</button><b class="r-w" lang="en"></b><button type="button" data-n="1" aria-label="${tt('Next')}">${CHEV}</button></div><p></p></div><div class="r-all"></div>`), hud = createHud(root, { onPause: () => halt(true), touch }), end = el('r-s r-end', ''), won = el('r-won', ''), haltS = el('r-s r-halt', `<p>${tt('The race goes on without you')}</p>${btn('gg', tt('Resume'), 'data-h="on"')}${btn('', tt('Restart'), 'data-h="again"')}${btn('', '', 'data-h="quit"')}`);
  const load = el('r-s r-load', '<p></p><div class="lb"><u></u></div>'), wipe = el('r-wipe', '', root, 'div');
  const turn = el('r-s r-turn', `<svg viewBox="0 0 100 100" fill="none" stroke="#8ff7e6" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="ph"><rect x="32" y="16" width="36" height="68" rx="7" fill="#1d1450"/><path d="M45 23h10"/><path d="M44 52l6-9 6 9" stroke="#ffb35c"/></g><path d="M13 52a40 40 0 0 1 11-27M14.5 24.5l10-.5 1 10" stroke="#b08cff"/></svg><h2 class="r-w">${tt('Turn your phone sideways')}</h2><p>${tt('Not turning? Switch off the rotation lock')}</p>${btn('back', tt('Back'))}`);
  for (const s of [title, pickS, mapsS, brief, roomS, boardS, end, won, haltS, load, turn]) s.hidden = true;

  const tap = (k = 'move') => { sound.play(k); d.buzz('light'); };
  const wiped = (fn) => { wipe.classList.remove('run'); void wipe.offsetWidth; wipe.classList.add('run'); sound.play('swap'); after = fn; wipeT = 0.34; };
  /** which screen */
  function show(s) { if (state === 'pick' && s !== 'pick' && hangar) hangar.rest(); state = s; title.hidden = s !== 'title'; film.hidden = s !== 'title'; pickS.hidden = s !== 'pick'; mapsS.hidden = s !== 'maps'; brief.hidden = s !== 'brief'; roomS.hidden = s !== 'room'; boardS.hidden = s !== 'board'; end.hidden = s !== 'end'; load.hidden = s !== 'load'; won.hidden = true; if (s === 'title') { film.play?.().catch?.(() => {}); } else film.pause(); if (s !== 'race') hud.root.hidden = true; tune(); }
  let song = null, songWas = null, nextSong = shuffle(); // (the race's piece; what was last asked for; the one after, on its way beforehand)
  const tune = () => { const radio = d.radioOn(); sound.loud = d.sfx.bgEnabled ? Math.min(1.1, 0.25 + 0.85 * d.sfx.bgVolume) : 0; const quiet = radio || !d.sfx.bgEnabled || !sideways && state !== 'race'; // the title and the board: the band; from the hangar to the grid the lounge; a race and its end: a piece for each
    const at = state === 'race' || state === 'end' ? 'race' : state === 'title' || state === 'board' ? 'title' : 'lounge'; sound.music(!quiet && at === 'title'); if (at === 'race') { if (!song) { song = nextSong; nextSong = shuffle(); } } else { song = null; d.sfx.cue(nextSong); if (at === 'title') d.sfx.cue(LOUNGE); }
    const name = quiet || at === 'title' ? null : at === 'race' ? song : LOUNGE; if (name !== songWas) { songWas = name; d.sfx.music(name, 0.85, at === 'race' ? 0.35 : 0.8); } };

  /* ---------- the title ---------- */
  const items = $$('.r-menu button'); const aim = (i, quiet) => { const n = (i + items.length) % items.length; if (n !== menuAt && !quiet) sound.play('move'); menuAt = n; items.forEach((b, k) => b.classList.toggle('on', k === n)); };
  items.forEach((b, i) => { b.addEventListener('pointerenter', () => aim(i)); b.addEventListener('click', () => { aim(i, true); choose(b.dataset.k); }); });
  function home() { leaveRoom(); cup = null; map = HOME; drop(); show('title'); $('.r-wins').innerHTML = `${CUP}<span>${tt('Won {n} times', { n: keep().wins })}</span>`; aim(menuAt, true); }
  function choose(k) { if (wipeT > 0) return; if (k === 'exit') { tap('back'); leave(); return; } tap('pick'); mode = k; wiped(() => (k === 'attack' ? toMaps() : toPick())); }

  /* ---------- the maps ---------- */
  /** one's best on a map: { best (ms, 0: none), with (the craft of it) } */
  const bestOn = (id) => { if (id === HOME) return { best: keep().best, with: keep().with }; const v = cleanMaps(d.racer.maps?.())[keptAs(id)]; return { best: v ? v.best : 0, with: v && Object.hasOwn(SHIP, v.with) ? v.with : 'echo1' }; }, setBest = (id, best, ship) => { if (id === HOME) put({ best, with: ship }); else d.racer.setMaps?.({ ...cleanMaps(d.racer.maps?.()), [keptAs(id)]: { best, with: ship } }); };
  const maps = createMapPick(mapsS, { tt, best: (id) => bestOn(id).best, on() { sound.play('move'); d.buzz('light'); }, go: () => picked() }); let lastMap = null;
  /** before the hangar for a run against the clock; from the room, by whoever made it, for everybody there */
  function toMaps() { drop(); show('maps'); maps.fresh(); maps.aim((room && room.map) || lastMap || maps.at, true); }
  function picked() { if (wipeT > 0) return; tap('pick'); lastMap = maps.at; if (room) { room.setMap(lastMap); wiped(toRoom); return; } map = lastMap; wiped(toPick); ready(map); }
  /** the place of a map, made ready beforehand, a little every frame (the first one's is the other world, which is there) */
  function ready(id) { if (place && place.id !== id) { place.P?.dispose(); place = null; } if (id === HOME || place) return; const q = (place = { id, P: null, err: false }); PLACES[id]().then((make) => { if (place === q && !gone) q.P = make({ renderer: d.renderer, C: course(id), Q }); }).catch(() => { q.err = true; }); }
  $('.back', mapsS).addEventListener('click', () => { tap('back'); wiped(room ? toRoom : home); }); $('.gg', mapsS).addEventListener('click', picked);

  /* ---------- the hangar ---------- */
  const cells = $$('.r-cell'), slots = $$('.r-slot');
  /** still: in a room already, and only after another craft */
  function toPick(still = false) { if (still === true && (state === 'load' || state === 'race')) return; if (still !== true) leaveRoom(); drop(); if (!kit) kit = createKit(d.renderer); if (!hangar) { hangar = createHangar(kit, riders); } show('pick'); $('.gg span', pickS).textContent = tt(mode === 'attack' ? 'Race' : 'Select'); chips = 0; $('.r-chip').hidden = mode !== 'cup' || !keep().chips; $('.r-look').hidden = mode !== 'attack'; select(pick, 1, true); }
  function select(i, dir = 1, quiet) { i = (i + SHIPS.length) % SHIPS.length; if (!quiet && i !== pick) sound.play('swap'); pick = i; const s = SHIPS[i]; root.style.setProperty('--hue', css(s.hue[0])); root.style.setProperty('--hue2', css(s.hue[1])); hangar.show(i, dir); $('.r-name h1').textContent = s.name; $('.r-name p').textContent = tt(s.trait[1]); $$('.r-stats .row').forEach((r, k) => $$('u', r).forEach((u, n) => u.classList.toggle('on', n < s.stats[k]))); cells.forEach((c, k) => c.classList.toggle('on', k === i)); chipRow(); }
  /** as many places for a chip as there are chips to put in, and what they come to */
  function chipRow() { const have = keep().chips; $('.r-chip span').textContent = chips ? tt('Top speed +{n}%', { n: chips * 10 }) : tt('Top speed +10% each · single use'); slots.forEach((s, i) => { s.hidden = i >= have; s.classList.toggle('in', i < chips); }); }
  cells.forEach((c, i) => c.addEventListener('click', () => { if (i !== pick) { d.buzz('light'); select(i, i > pick ? 1 : -1); } }));
  slots.forEach((s, i) => s.addEventListener('click', () => { const have = keep().chips; chips = i < chips ? i : Math.min(i + 1, have, CHIP.most); sound.play(i < chips ? 'chip' : 'back'); d.buzz('medium'); chipRow(); }));
  $('.back', pickS).addEventListener('click', () => { tap('back'); wiped(room ? toRoom : mode === 'attack' ? toMaps : home); }); $('.gg', pickS).addEventListener('click', off); $('.r-look').addEventListener('click', () => { if (wipeT > 0) return; tap(); wiped(toBoard); }); $('.back', boardS).addEventListener('click', () => { tap('back'); wiped(toPick); });
  { const g = $('.r-drag'); let x = null, x0 = 0, t0 = 0; g.addEventListener('pointerdown', (e) => { x = x0 = e.clientX; t0 = performance.now(); g.setPointerCapture?.(e.pointerId); }); g.addEventListener('pointermove', (e) => { if (x === null) return; hangar.push((e.clientX - x) * 0.012); x = e.clientX; }); const u = (e) => { if (x === null) return; const dx = e.clientX - x0; if (performance.now() - t0 < 260 && Math.abs(dx) > 46) select(pick + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); x = null; }; g.addEventListener('pointerup', u); g.addEventListener('pointercancel', u); }
  /** chosen */
  function off() { if (wipeT > 0) return; tap('pick'); const id = SHIPS[pick].id; put({ ship: id }); if (mode === 'cup') { newCup(id, chips); wiped(toBrief); } else if (mode === 'attack') wiped(() => attack(id)); else { if (room) room.setShip(id); wiped(toRoom); } }

  /* ---------- the tournament ---------- */
  function newCup(ship, chipsIn) { const was = crew.get(), who = rivals(7, { pool: POOL, last: was.last, recent: was.recent, ships: SHIPS.map((s) => s.id).filter((s) => s !== ship) }); crew.set(who); const sk = skills(7, 8); cup = { size: 8, rounds: [], left: [{ id: 'me', name: d.name(), ship, chips: chipsIn, you: true }, ...who.map((q, i) => ({ id: 'bot' + i, ...q, form: sk[i] }))], over: false, maps: newCupMaps() }; cup.rounds[0] = cup.left.slice(); }
  const seat = (q, cls = '') => (q ? `<div class="r-seat ${q.you ? 'you' : ''} ${cls}"><i style="${thumb(q.ship)}"></i><span>${esc(q.name)}</span>${q.busy ? `<small>${tt('Racing')}</small>` : ''}</div>` : '<div class="r-seat empty"></div>');
  function toBrief() {
    drop(); show('brief'); ready(cup.maps[cup.size]); const n = cup.size, name = { 8: 'Round of 8', 4: 'Semifinal', 2: 'Final' }[n], col = (size, i) => { const l = cup.rounds[i], next = cup.rounds[i + 1]; return `<div class="r-col">${Array.from({ length: size }, (_, j) => seat(l && l[j], next && l && !next.some((q) => q.id === l[j].id) ? 'out' : '')).join('')}</div>`; };
    brief.innerHTML = `<div class="r-top"><h1 class="r-w" lang="en">${name}</h1>${whereCard(cup.maps[n], tt)}<p>${n > 2 ? tt('Top {n} advance · {l} laps', { n: n / 2, l: LAPS[n] }) : tt('{l} laps', { l: LAPS[n] })}</p></div><div class="r-tree">${col(8, 0)}${col(4, 1)}${col(2, 2)}<div class="r-cup">${CHIPSVG}<span>${tt('Top speed +10%')}</span></div></div><div class="r-bt">${n === 8 ? BACK : btn('back', tt('Forfeit'))}${btn('gg', tt('Race'))}</div>`;
    $('.back', brief).addEventListener('click', () => { tap('back'); wiped(n === 8 ? toPick : home); }); // (nothing is spent till the first race is on)
    $('.gg', brief).addEventListener('click', () => { if (wipeT > 0) return; tap('pick'); const me = cup.left.find((q) => q.you); if (n === 8 && me.chips) { put({ chips: keep().chips - me.chips }); d.save(); } wiped(() => { const sk = skills(n - 1, n); let i = 0; const field = cup.left.map((q) => ({ ...q, skill: q.you ? undefined : clamp((q.form + sk[i++]) / 2 + 0.06, 0.2, 0.98) })); const mine = field.findIndex((q) => q.you); if (n === 8) { field.push(field.splice(mine, 1)[0]); } start({ map: cup.maps[n], field, laps: LAPS[n], pace: PACE[n], soft: SOFT[n], cut: n / 2 }); }); });
  }
  function cupOver() { const n = cup.size, place = race.you.place, next = n / 2, list = race.order.map((c) => cup.left.find((q) => q.id === c.id)); put({ races: keep().races + 1 }); if (n === 2) { cup.over = true; return place === 1 ? 'won' : 'lost'; } cup.left = list.slice(0, next); cup.rounds.push(cup.left.slice()); cup.size = next; return place <= next ? 'through' : 'lost'; }

  /* ---------- against the clock ---------- */
  function attack(ship) { const g = ghosts.get(map); start({ map, field: [{ id: 'me', name: d.name(), ship, you: true }], laps: LAPS.attack, solo: true, ghost: g }); rec = { ship, t: 0, p: [] }; }

  /** what one cannot see from the board itself: that the others are not on it, or that one's own time will not go up */
  const said = (got) => (!got.online ? tt('Other players’ times couldn’t be loaded') : !got.signed ? tt('Sign in to put your time on the board') : '');
  /** the quickest of everyone, and where one is among them */
  async function toBoard() {
    drop(); show('board'); const on = mapOf(map), all = $('.r-all', boardS), note = $('.r-top p', boardS), n = ++asked, k = bestOn(on.id); $('.r-bm b', boardS).textContent = on.name; note.textContent = ''; all.classList.add('mid'); all.innerHTML = '<i class="r-spin"></i>';
    const got = await top(100, on.id); if (gone || state !== 'board' || n !== asked) return;
    note.textContent = said(got); all.classList.remove('mid'); all.innerHTML = lines(board(got.rows, k.best ? { name: d.name(), ms: k.best, ship: k.with } : null, 100, on.id), 100); all.scrollTop = 0;
  }
  /** the next map's board, or the one before it: and that is the map one goes on to race on */
  function turnBoard(k) { const i = MAPS.findIndex((m) => m.id === mapOf(map).id); map = lastMap = MAPS[(i + k + MAPS.length) % MAPS.length].id; tap(); ready(map); toBoard(); }
  $$('.r-bm button', boardS).forEach((b) => b.addEventListener('click', () => turnBoard(Number(b.dataset.n))));

  /* ---------- friends ---------- */
  let typed = '', joinMsg = '';
  function leaveRoom() { if (room) { room.leave(); room = null; } typed = ''; }
  const roomOn = { change() { if (state === 'room') paintRoom(); }, lost() { if (state === 'room') { joinMsg = tt('Connection lost. Try again'); leaveRoom(); paintRoom(); } }, start({ grid, laps, map: at }) { const field = grid.map((q) => ({ id: q.id, name: q.name, ship: q.ship, you: q.id === room.id, far: q.id !== room.id && !(room.host && q.id.startsWith('bot')), skill: 0.45 + 0.45 * Math.random() })); start({ map: at, field, laps, friends: true, cut: 1 }); } };
  function toRoom() { if (state === 'load' || state === 'race') return; const after_ = state === 'end'; drop(); show('room'); if (room && after_) room.rest(); paintRoom(); } // (the race may have been called while one was in the hangar)
  function enter(code, host) { joinMsg = ''; room = openRoom(code, { me: { name: d.name(), ship: SHIPS[pick].id }, host, map: lastMap || HOME, local: d.local, on: roomOn }); room.t = performance.now(); paintRoom(); }
  function paintRoom() {
    if (!room) { roomS.innerHTML = `<div class="r-side">${btn('gg mk', tt('Create a room'))}</div><div class="r-in"><h2 class="r-w">${tt('Join with a code')}</h2><div class="r-code r-n">${[0, 1, 2, 3].map((i) => `<b>${typed[i] || ''}</b>`).join('')}</div><div class="r-keys">${[...LETTERS].map((l) => `<button type="button" data-l="${l}">${l}</button>`).join('')}<button type="button" class="del" aria-label="${tt('Delete')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" aria-hidden="true"><path d="M8 5h13v14H8l-6-7zM11.500 9.500l5 5M16.500 9.500l-5 5"/></svg></button></div><p>${esc(joinMsg)}</p></div><div class="r-bt">${BACK}</div>`;
      $('.mk', roomS).addEventListener('click', () => { tap('pick'); enter(newCode(), true); }); $$('[data-l]', roomS).forEach((b) => b.addEventListener('click', () => type(b.dataset.l))); $('.del', roomS).addEventListener('click', () => type(''));
    } else { const l = room.folk, ok = room.hosted, late = room.behind, mine = room.host && !late; if (ok && room.live) ready(room.map); roomS.innerHTML = `<div class="r-side"><div class="r-code r-n">${[...room.code].map((c) => `<b>${c}</b>`).join('')}</div><p>${tt(!room.live || !ok ? 'Connecting…' : room.host ? 'Give this code to your friends' : 'The host starts the race')}</p>${ok ? whereCard(room.map, tt, mine) : ''}${ok && late && room.host ? `<p class="late">${tt('Someone here needs to update before you can race elsewhere')}</p>` : ''}</div><div class="r-list">${l.map((q) => seat(q)).join('')}${Array.from({ length: Math.max(0, SEATS - l.length) }, () => '<div class="r-seat empty"><i style="visibility:hidden"></i><span>AI</span></div>').join('')}</div><div class="r-bt">${BACK}${btn('sh', tt('Change craft'))}${room.host ? btn('gg st', tt('Race'), room.live ? '' : 'disabled') : '<span></span>'}</div>`;
      if (room.host) $('.st', roomS).addEventListener('click', () => { if (wipeT > 0) return; tap('pick'); const folk = room.folk.filter((q) => !q.busy), ships = SHIPS.map((s) => s.id).filter((s) => !folk.some((q) => q.ship === s)), was = crew.get(), who = rivals(SEATS - folk.length, { pool: POOL, last: [], recent: was.recent, ships }); room.start([...who.map((q, i) => ({ id: 'bot' + i, ...q })), ...folk.sort(() => Math.random() - 0.5)], LAPS.versus); });
      $('.r-btn.sh', roomS).addEventListener('click', () => { tap(); wiped(() => toPick(true)); }); if (mine) $('.r-where', roomS).addEventListener('click', () => { if (wipeT > 0) return; tap(); wiped(toMaps); });
    }
    $('.back', roomS).addEventListener('click', () => { tap('back'); if (room) { leaveRoom(); paintRoom(); } else wiped(toPick); });
  }
  const type = (l) => { sound.play(l ? 'move' : 'back'); typed = l ? (typed + l).slice(0, 4) : typed.slice(0, -1); joinMsg = ''; if (isCode(typed)) { tap('pick'); enter(typed, false); } else paintRoom(); }; // (the fourth letter is the last: in one goes)

  /* ---------- a race ---------- */
  let last = null;
  function drop() { if (view) { view.dispose(); view = null; } if (shade) { shade.dispose(); shade = null; } if (place && place.P) place.P.leave(); race = null; rec = null; hud.end(); sound.hush(); halted = false; haltS.hidden = true; told = false; }
  /** the land there made ready and the craft brought out, a little every frame, behind a screen that says so */
  function start(o) { drop(); last = o; show('load'); $('p', load).textContent = tt(TIPS[Math.floor(Math.random() * TIPS.length)]); job = { o, at: 0, t: 0, made: false }; if (!kit) kit = createKit(d.renderer); }
  function loading() {
    if (!job) return;
    const id = mapOf(job.o.map).id, C = course(id), q = C.place(-20, 0), bar = (k) => { $('.lb u', load).style.transform = `scaleX(${k})`; }; job.t++;
    if (id !== HOME) { ready(id); if (place.err) { place = null; job = null; wiped(home); return; } } const w = id === HOME ? d.w : place.P; // (without the place, no race there)
    if (job.at === 0) { const ok = !!w && w.prepare(q.x, q.z, 26, 1); bar(id === HOME ? Math.min(0.6, job.t / 60) : 0.7 * (w ? w.ready : 0)); riders.prepare(); job.from = job.from || performance.now(); if ((ok || id === HOME && job.t > 420) && (job.o.solo || riders.ready(RIDERS) || performance.now() - job.from > 12000)) job.at = 1; return; } // (and everybody dressed)
    if (job.at === 1) { const o = job.o; race = createRace({ map: id, field: o.field, laps: o.laps, solo: !!o.solo, pace: o.pace || 1, soft: o.soft ?? 0.05, linger: o.friends ? 40 : 6 }); view = createRaceView({ w, renderer: d.renderer, camera: d.camera, kit, hero: d.hero, riders }, race); if (o.ghost) shade = createGhost(o.ghost, w.scene); if (w.race) w.race(race); view.update(0.001, performance.now()); job.at = 2; bar(0.75); const g = [w.scene]; job.ready = false; job.since = performance.now(); Promise.all(g.map((s) => compileFor(d.renderer, s, d.camera, w.scene, d.post.target))).catch(() => {}).then(() => { if (job) job.ready = true; }); return; }
    if (!job.ready && performance.now() - job.since < 9000) { bar(Math.min(0.97, 0.75 + (performance.now() - job.since) / 9000 * 0.22)); return; }
    bar(1); if (room) { if (!job.askAt || performance.now() - job.askAt > 500) { job.askAt = performance.now(); $('p', load).textContent = tt('Waiting for everyone…'); if (!room.ready()) return; } else return; }
    const o = job.o; job = null; wiped(() => { show('race'); hud.begin(race, { best: bestOn(id).best, cut: o.cut || 0, fresh: !keep().races }); told = false; endT = 0; skipIt = false; if (o.solo) rec = { ship: o.field[0].ship, t: 0, p: [] }; });
  }
  /** the run to beat, drawn as a shape of light */
  function createGhost(g, scene) { const s = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.75, 0.95), transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }), c = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.6, 7).rotateX(Math.PI / 2).scale(1.25, 0.5, 1), m), e = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.04, 6, 30).rotateX(Math.PI / 2), m); s.add(c, e); s.rotation.order = 'YXZ'; scene.add(s); const P = g.p; return { at(t) { const u = Math.max(0, t) * 10, i = Math.min(Math.floor(u), P.length / 4 - 2), f = clamp(u - i, 0, 1), a = i * 4, L = (k, q) => (P[a + k] + (P[a + 4 + k] - P[a + k]) * f) / q; s.position.set(L(0, 10), L(1, 10), L(2, 10)); const y0 = P[a + 3] / 100, y1 = P[a + 7] / 100; s.rotation.y = y0 + wrap(y1 - y0) * f; s.visible = t > 0 && i < P.length / 4 - 2; }, dispose() { scene.remove(s); c.geometry.dispose(); e.geometry.dispose(); m.dispose(); } }; }
  /** said out loud only when the picture does not say it: why it will not boost, a good start or a bad one, the last lap */
  function hear(e) {
    const mine = e.c === race.you; if (e.what === 'finish') { if (mine) { const p = race.solo ? 0 : e.k; if (race.solo) hud.say(clock(e.c.time)); else hud.say(nth(p), clock(e.c.time)); sound.play(race.solo || p <= race.all.length / 2 ? 'win' : 'lose'); d.buzz('heavy'); } return; }
    if (e.what === 'go') { hud.say('GO!'); sound.play('go'); d.buzz('heavy'); return; } if (e.what === 'start') { if (e.k) { hud.say(tt('Perfect start')); sound.play('boost'); d.buzz('medium'); } else { hud.say(tt('Too early'), '', true); sound.play('deny'); } return; }
    if (e.what === 'over') return; view.event(e); if (e.what === 'wreck' && !mine) { const q = view.all[e.c.k].c; if (Math.hypot(q.x - race.you.x, q.z - race.you.z) < 160) sound.play('wreck'); return; } if (!mine && e.what !== 'knock') return;
    if (e.what === 'lap') { const l = race.you.lapT[e.k - 1] ?? 0; if (e.k < race.laps) { const fin = e.k === race.laps - 1; if (fin) hud.say(tt('Final lap'), clock(l)); else hud.say(clock(l)); sound.play(fin ? 'final' : 'lap'); } return; }
    if (e.what === 'mire') hud.say(tt('Too slow'), '', true);
    if (e.what === 'overheat') hud.say(tt('Overheated'), '', true);
    sound.play({ spring: 'spring', rock: 'rock', stem: 'stem', wall: 'wall' }[e.what] || e.what, e.k); if (['wall', 'knock', 'land'].includes(e.what)) d.buzz(e.k > 40 ? 'medium' : 'light'); else if (['rock', 'stem', 'wreck', 'overheat', 'jet', 'struck', 'mire'].includes(e.what)) d.buzz('heavy'); else if (e.what === 'pad' || e.what === 'turbo') d.buzz('light');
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
    for (const j of race.C.jets) { const on = ventIn(j, race.t) < 0, g = Math.hypot(j.x - c.x, j.z - c.z); if (on && !near.get(j) && g < 240) sound.play('blow', 1 - g / 260); near.set(j, on); }
    for (const o of race.all) { if (o === c) continue; const q = Math.hypot(o.x - c.x, o.z - c.z), was = near.get(o.id) || 999, rel = Math.hypot(o.vx - c.vx, o.vz - c.vz); if (q < 11 && was >= 11 && rel > 14) sound.play('pass', Math.min(1, rel / 60)); near.set(o.id, q); }
    if (rec && race.phase !== 'grid' && !c.done) { while (rec.t <= race.t && rec.p.length < 23000) { rec.p.push(Math.round(c.x * 10), Math.round(c.y * 10), Math.round(c.z * 10), Math.round(c.yaw * 100)); rec.t += 0.1; } } if (shade) shade.at(race.t);
    if (room) { const mine = race.all.filter((q) => !q.remote); room.tick(dt, mine); }
    sound.engine(c.v, c.boosting || c.kick > 0 || c.pad > 0 ? 1 : 0, Math.min(1, c.drift), c.hot > 0, c.air, c.wreck <= 0 && !document.hidden);
    view.update(dt, now); hud.update(dt, view, root.clientWidth, root.clientHeight);
    if (c.done && !told) { endT += dt; if (endT > 2.6 && (race.solo || race.over || skipIt || endT > (room ? 41 : 7))) { skipIt = false; told = true; if (!race.over) race.finish(); finish(); } }
  }
  function halt(on) { if (state !== 'race' || race.you.done) return; if (halted !== on) tap(on ? 'back' : 'pick'); halted = on; haltS.hidden = !on; $('[data-h="again"]', haltS).hidden = !!room || mode !== 'attack'; $('p', haltS).hidden = !room; $('[data-h="quit"] span', haltS).textContent = tt(mode === 'cup' ? 'Forfeit' : 'Leave'); hud.letGo(); sound.hush(); }
  haltS.addEventListener('click', (e) => { const b = e.target.closest('[data-h]'); if (!b) return; if (b.dataset.h === 'on') halt(false); else { tap('back'); const a = b.dataset.h; haltS.hidden = true; halted = false; wiped(() => (a === 'again' ? attack(last.field[0].ship) : home())); } });

  /* ---------- how it came out ---------- */
  const row = (rank, q, time, cls = '') => `<div class="r-row r-px ${rank < 4 ? 'top' : ''} ${cls}" style="--k:${css(shipOf(q.ship).hue[0])}"><b class="r-n">${rank}</b><i style="${thumb(q.ship)}"></i><span>${esc(q.name)}${q.crew ? '<i class="r-ai">AI</i>' : ''}</span><em class="r-n">${time}</em></div>`;
  /** the board, as rows; n: how many of it are shown before one's own, further down, is put under them */
  const lines = (list, n) => list.map((q) => row(q.rank, q, clock(q.ms / 1000), `${q.me ? 'you' : ''} ${q.rank > n ? 'cut' : ''}`)).join('');
  /** the rows land one on another from the top down */
  function stack() { const rows = $$('.r-row', end), step = rows.length > 9 ? 0.15 : 0.24; rows.forEach((r, i) => { fall.push({ t: 0.35 + i * step, fn() { r.classList.add('in'); sound.play('stack', rows.length - i - 1); d.buzz('light'); } }); }); return 0.35 + rows.length * step; }
  let fall = [];
  function bottom(l) { const b = document.createElement('div'); b.className = 'r-bt'; b.innerHTML = l.map(([k, t, c]) => `<button type="button" class="r-btn ${c || ''}" data-b="${k}"><span>${tt(t)}</span></button>`).join(''); end.append(b); $$('button', b).forEach((x, i) => x.addEventListener('click', () => { if (wipeT > 0) return; tap(l[i][2] ? 'pick' : 'back'); l[i][3](); })); }
  function finish() {
    hud.root.hidden = true; haltS.hidden = true; fall = []; const c = race.you; state = 'end'; end.hidden = false; won.hidden = true;
    if (race.solo) { clocked(c); return; }
    const how = cup && mode === 'cup' ? cupOver() : '', n = race.all.length, cut = mode === 'cup' ? (n === 8 ? 4 : n === 4 ? 2 : 1) : 0, xp = mode === 'cup' ? { 8: [10, 8, 6, 5, 3, 3, 2, 2], 4: [16, 12, 6, 4], 2: [60, 20] }[n][c.place - 1] : Math.max(3, 14 - c.place * 2); d.gain(xp);
    const head = mode !== 'cup' ? nth(c.place) : tt(how === 'won' ? 'Champion' : how === 'through' ? 'You advance' : n === 2 ? 'Runner-up' : 'Eliminated');
    end.innerHTML = `<h1 class="r-w">${head}</h1><div class="r-rows">${race.order.map((q, i) => row(i + 1, { name: q.name, ship: q.ship.id }, i === 0 ? clock(q.time) : '+' + (q.time - race.order[0].time).toFixed(3), `${q.you ? 'you' : ''} ${cut > 1 && i === cut ? 'cut' : ''}`)).join('')}</div>`; const t = stack();
    if (mode === 'cup') { if (how === 'won') { put({ chips: keep().chips + 1, wins: keep().wins + 1 }); d.save(); fall.push({ t: t + 1.1, fn: prize }); } else if (how === 'through') bottom([['q', 'Forfeit', '', () => wiped(home)], ['n', 'Next round', 'gg', () => wiped(toBrief)]]); else bottom([['m', 'Menu', '', () => wiped(home)], ['a', 'Try again', 'gg', () => { wiped(toPick); }]]); }
    else bottom([['m', 'Leave', '', () => wiped(home)], ['r', 'Back to the room', 'gg', () => wiped(toRoom)]]);
  }
  function prize() { won.hidden = false; end.append(won); won.innerHTML = `${CHIPSVG}<h1 class="r-w">${CHIP.name}</h1><p>${tt('Top speed +10% in your next tournament · single use')}</p>${btn('gg', tt('Claim'))}`; sound.play('win'); d.buzz('heavy'); $('button', won).addEventListener('click', () => { sound.play('chip'); d.buzz('medium'); wiped(home); }); }
  async function clocked(c) {
    const on = mapOf(race.map).id, ms = Math.round(c.time * 1000), k = bestOn(on), better = !k.best || ms < k.best, races = keep().races + 1; d.gain(better ? 14 : 5); put({ races }); if (better) { setBest(on, ms, c.ship.id); if (rec) { ghosts.set({ ship: c.ship.id, ms, p: rec.p }, on); } d.save(); }
    const mine = { name: d.name(), ms: better ? ms : k.best, ship: better ? c.ship.id : k.with }; end.innerHTML = `<h1 class="r-n">${clock(c.time)}${better ? `<small>${tt('New record')}</small>` : ''}</h1><div class="r-rows"><i class="r-spin"></i></div>`;
    const r = race; bottom([['m', 'Menu', '', () => wiped(home)], ['a', 'Try again', 'gg', () => wiped(() => attack(c.ship.id))]]);
    if (better) await submit(mine, on); const got = await top(100, on); if (gone || state !== 'end' || race !== r) return;
    const note = said(got); $('.r-rows').innerHTML = lines(board(got.rows, mine, 7, on), 7) + (note ? `<p class="r-note">${note}</p>` : ''); stack();
  }

  /* ---------- hands, and the way the phone is held ---------- */
  const isUp = () => innerHeight > innerWidth * 1.02;
  function hold() { const up = isUp(); if (sideways === !up) return; sideways = !up; turn.hidden = !up; if (up) { hud.letGo(); if (state === 'race' && !room) { sound.hush(); halt(true); } } else if (state === '') home(); tune(); }
  $('.back', turn).addEventListener('click', () => { tap('back'); if (state === 'race' || state === 'end' || state === 'brief' || state === 'load') { job = null; } leave(); });
  const stop = (e) => { if (e.target && e.target.closest && e.target.closest('.mustUpdate')) return; e.stopImmediatePropagation(); };
  const onKey = (e) => {
    if (e.metaKey || e.ctrlKey && e.code !== 'ControlLeft') return; stop(e); const down = e.type === 'keydown'; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); hud.key(e.code, down); if (!down || e.repeat || !sideways || wipeT > 0) return; const ok = e.code === 'Enter' || e.code === 'Space';
    if (state === 'title') { if (e.code === 'ArrowDown') aim(menuAt + 1); else if (e.code === 'ArrowUp') aim(menuAt - 1); else if (ok) { e.preventDefault(); choose(items[menuAt].dataset.k); } else if (e.code === 'Escape') choose('exit'); }
    else if (state === 'maps') { if (e.code === 'ArrowRight') maps.step(1); else if (e.code === 'ArrowLeft') maps.step(-1); else if (ok) { e.preventDefault(); picked(); } else if (e.code === 'Escape') $('.back', mapsS).click(); }
    else if (state === 'pick') { if (e.code === 'ArrowRight') select(pick + 1, 1); else if (e.code === 'ArrowLeft') select(pick - 1, -1); else if (e.code === 'ArrowDown') select(pick + 5, 1); else if (e.code === 'ArrowUp') select(pick - 5, -1); else if (ok) { e.preventDefault(); off(); } else if (e.code === 'Escape') $('.back', pickS).click(); }
    else if (state === 'board' && /^Arrow(Left|Right)$/.test(e.code)) turnBoard(e.code === 'ArrowLeft' ? -1 : 1);
    else if (state === 'brief' || state === 'end' || state === 'room' || state === 'board') { if (state === 'room' && !room && /^Key[A-Z]$/.test(e.code) && LETTERS.includes(e.code[3])) { if (typed.length < 4) type(e.code[3]); } else if (state === 'room' && e.code === 'Backspace') type(''); else if (ok) { e.preventDefault(); const b = $$('.r-btn.gg', state === 'brief' ? brief : state === 'end' ? (won.hidden ? end : won) : state === 'board' ? boardS : roomS).pop(); if (b && !b.disabled) b.click(); } else if (e.code === 'Escape') { const b = $('.back, .r-end .r-btn:not(.gg)', state === 'brief' ? brief : state === 'end' ? end : state === 'board' ? boardS : roomS); if (b) b.click(); } }
    else if (state === 'race' && (e.code === 'Escape' || e.code === 'KeyP')) halt(!halted);
  };
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true); const still = (e) => e.stopPropagation(); for (const k of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'wheel', 'click']) root.addEventListener(k, still); root.addEventListener('contextmenu', (e) => e.preventDefault());
  const onHide = () => { if (document.hidden) { sound.hush(); hud.letGo(); if (state === 'race' && !room) halt(true); } else if (state === 'title') film.play?.().catch?.(() => {}); }; document.addEventListener('visibilitychange', onHide);
  film.addEventListener('error', () => { film.removeAttribute('src'); }, true);

  function leave() { if (gone) return; gone = true; const fin = () => { leaveRoom(); drop(); sound.stop(); d.sfx.music(null, 0, 0.8); if (hangar) { hangar.dispose(); hangar = null; } riders.dispose(); if (place && place.P) place.P.dispose(); place = null; removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true); document.removeEventListener('visibilitychange', onHide); film.pause(); film.removeAttribute('src'); film.load?.(); root.remove(); document.body.classList.remove('racing'); d.leave(); }; fadeIn = null; fin(); }
  const api = {
    get state() { return state; }, get race() { return race; }, get view() { return view; }, get hangar() { return hangar; }, get gone() { return gone; }, get room() { return room; }, hud, home, select, start, choose, off, leave, halt, toPick, toBoard, newCup, toBrief, finish, get cup() { return cup; }, draw: d.draw,
    step(dt, now) {
      if (gone) return; hold(); d.idle(dt); if (wipeT > 0 && (wipeT -= dt) <= 0 && after) { const f = after; after = null; f(); if (gone) return; } for (let i = fall.length - 1; i >= 0; i--) { const f = fall[i]; if ((f.t -= dt) <= 0) { fall.splice(i, 1); if (state === 'end') f.fn(); } }
      if (room && state !== 'race') room.tick(dt); if (room && !room.host && state === 'room' && room.live && !room.hosted && performance.now() - room.t > 9000) { joinMsg = tt('No room {code}', { code: room.code }); leaveRoom(); paintRoom(); }
      if (!sideways && !(room && state === 'race')) return; // (held upright: everything waits)
      if (state === 'load') { loading(); return; } if (place && place.P && !race) place.P.prepare(0, 0, 4); // (beforehand, while one chooses a craft)
      if (state === 'pick') { if (hangar) { hangar.update(dt, d.camera.aspect); const post = d.post; post.setSun(UP, NIGHT, 0, 1, 4000, 0); post.render(hangar.scene, hangar.cam, now / 1000, 0, 0.3, 0, null); } return; }
      if (race && view) { if (!halted || room) racing(dt, now); if (race.map === HOME) d.draw(now); else place.P.draw(now, d.camera, d.post); }
    },
  };
  sideways = null; riders.prepare(); void gridW; void newPilot; const first = isUp(); sideways = !first; turn.hidden = !first; if (!first) home(); else tune(); return api;
}
/** the places of the maps that have one of their own: each is fetched when it is first chosen */
const PLACES = {
  meadow: () => import('./meadowPlace.js').then((m) => m.createMeadowPlace), tide: () => import('./tidePlace.js').then((m) => m.createTidePlace), red: () => import('./redPlace.js').then((m) => m.createRedPlace),
  swell: () => import('./swellPlace.js').then((m) => m.createSwellPlace), canopy: () => import('./canopyPlace.js').then((m) => m.createCanopyPlace), cinder: () => import('./cinderPlace.js').then((m) => m.createCinderPlace),
};
const UP = new THREE.Vector3(0, 1, 0), NIGHT = new THREE.Color(0, 0, 0);
