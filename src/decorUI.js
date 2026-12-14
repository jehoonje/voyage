// The Interior mode's controls (furnishing your own room from above: cabin.js decor). main.js opens and closes it
// behind a moment of dark and puts the camera where decor.view says; this draws everything on top:
//
//   the top bar     Done · the count of pieces · undo, redo · Sets (the room's kept layouts, like the wardrobe's outfits)
//   the list        the pieces in tabs (seats, tables, storage, lights, decor): tap one to set it down in view
//   the chosen one  its name and Turn ⟲ ⟳ · Copy · Put away (drag it to move it; what stands on it goes along)
//   the view        one finger on a piece drags it; on the floor it turns the view round (a tap there lets go of the
//                   piece); two fingers pinch to zoom and slide the view; a mouse: drag, right-drag or Shift to slide,
//                   wheel to zoom; keys: R turn · D copy · Delete put away · Ctrl+Z / Ctrl+Shift+Z · Esc done
//
// Sets: up to SLOTS layouts kept in the save (progress.state.cabinSets: [{ name, shape } | null]); bring one in (in
// place of what the room has: one undo away) or keep the room in a slot (asked once before writing over another).
import * as THREE from 'three';
import { CATALOG, CATS, MAX_ITEMS, BY_KEY, decodeLayout } from './cabin.js';

export const SLOTS = 6;
const TABS = { seat: 'Seats', table: 'Tables', storage: 'Storage', light: 'Lights', decor: 'Decor' };
const ICON = {
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  redo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>',
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>',
  away: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
  sets: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 12l9 4 9-4M3 17l9 4 9-4"/></svg>',
  fold: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/></svg>',
};

/**
 * decor: cabin.decor;  camera: the game's camera;  canvas: the game's canvas (for where a finger is)
 * tt(words, vars): words in the player's language;  sets(): the kept list;  keep(list): write it into the save
 * onDone(): close the mode (main.js fades out of it)
 */
export function createDecorUI({ decor, camera, canvas, tt, sets, keep, onDone = () => {} }) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = (tag, id, cls = '') => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; e.hidden = true; document.body.appendChild(e); return e; };
  const pad = el('div', 'decorPad'), top = el('div', 'decorTop', 'dc-bar'), selBar = el('div', 'decorSel', 'dc-bar'), drawer = el('div', 'decorDrawer', 'dc-bar'), note = el('div', 'decorNote');
  const sheet = el('div', 'decorSets');
  let tab = 'seat', folded = false, open = false, sig = '', noteT = 0, confirm = null;

  /* ---------- drawing ---------- */
  function counts() {
    const shape = decor.shape, items = decodeLayout(shape), n = {};
    for (const it of items) n[it.key] = (n[it.key] || 0) + 1;
    return { all: items.length, n };
  }
  function render() {
    const { all, n } = counts(), s = decor.sel;
    top.innerHTML = `<button type="button" class="dc-done" data-do="done">${esc(tt('Finish'))}</button>`
      + `<div class="dc-title"><b>${esc(tt('Interior'))}</b><small>${esc(tt('{n} of {max} pieces', { n: all, max: MAX_ITEMS }))}</small></div>`
      + `<button type="button" class="dc-ico" data-do="undo" aria-label="${esc(tt('Undo'))}"${decor.canUndo ? '' : ' disabled'}>${ICON.undo}</button>`
      + `<button type="button" class="dc-ico" data-do="redo" aria-label="${esc(tt('Redo'))}"${decor.canRedo ? '' : ' disabled'}>${ICON.redo}</button>`
      + `<button type="button" class="dc-sets" data-do="sets">${ICON.sets}<span>${esc(tt('Sets'))}</span></button>`;
    selBar.hidden = !s || decor.dragging;
    if (s) {
      const wall = s.place === 'wall' || s.place === 'hang';
      selBar.innerHTML = `<b>${esc(tt(s.name))}</b>`
        + (wall ? '' : `<button type="button" class="dc-ico" data-do="turnL" aria-label="${esc(tt('Turn left'))}">${ICON.left}</button><button type="button" class="dc-ico" data-do="turnR" aria-label="${esc(tt('Turn right'))}">${ICON.right}</button>`)
        + `<button type="button" class="dc-ico" data-do="copy" aria-label="${esc(tt('Duplicate'))}"${(n[s.key] || 0) >= s.max || all >= MAX_ITEMS ? ' disabled' : ''}>${ICON.copy}</button>`
        + `<button type="button" class="dc-ico warn" data-do="away" aria-label="${esc(tt('Put away'))}">${ICON.away}</button>`;
    }
    drawer.classList.toggle('folded', folded);
    drawer.innerHTML = `<div class="dc-tabs" role="tablist">${CATS.map((k) => {
      const c = CATALOG.filter((p) => p.cat === k).reduce((a, p) => a + (n[p.key] || 0), 0);
      return `<button type="button" role="tab" data-tab="${k}"${k === tab ? ' class="on" aria-selected="true"' : ''}>${esc(tt(TABS[k]))}${c ? ` <i>${c}</i>` : ''}</button>`;
    }).join('')}<button type="button" class="dc-fold" data-do="fold" aria-label="${esc(tt(folded ? 'Show the list' : 'Hide the list'))}">${ICON.fold}</button></div>`
      + `<div class="dc-cards">${CATALOG.filter((p) => p.cat === tab).map((p) => {
        const k = n[p.key] || 0, full = k >= p.max || all >= MAX_ITEMS;
        return `<button type="button" class="dc-card${full ? ' full' : ''}" data-add="${p.key}"${full ? ' aria-disabled="true"' : ''}><b>${esc(tt(p.name))}</b><small>${esc(k ? tt('{n} of {max}', { n: k, max: p.max }) : tt(p.place === 'hang' || p.place === 'wall' ? 'On a wall' : p.place === 'rug' ? 'On the floor' : p.place === 'small' ? 'On a table or the floor' : 'Place one'))}</small></button>`;
      }).join('')}</div>`;
    if (!sheet.hidden) renderSets();
  }
  function renderSets() {
    const list = sets(), { all } = counts();
    sheet.innerHTML = `<div class="ds-card" role="dialog" aria-modal="true" aria-labelledby="dsTitle"><div class="ds-head"><div><b id="dsTitle">${esc(tt('Room sets'))}</b><small>${esc(tt('Keep this room as a set, or bring one back'))}</small></div><button type="button" class="close-x" data-do="setsClose" aria-label="${esc(tt('Close'))}">✕</button></div>`
      + `<ol class="ds-list">${Array.from({ length: SLOTS }, (_, i) => {
        const s = list[i], k = s ? decodeLayout(s.shape).length : 0;
        const ask = confirm && confirm.slot === i ? confirm.what : '';
        return `<li class="ds-slot${s ? '' : ' empty'}"><div class="ds-name"><b>${esc(s ? s.name : tt('Empty slot'))}</b><small>${esc(s ? tt('{n} pieces', { n: k }) : tt('Nothing kept here yet'))}</small></div>`
          + (s ? `<button type="button" data-set="load" data-i="${i}" class="ds-go">${esc(tt('Bring in'))}</button>` : '')
          + `<button type="button" data-set="save" data-i="${i}"${all ? '' : ' disabled'}${ask === 'save' ? ' class="ask"' : ''}>${esc(ask === 'save' ? tt('Write over it?') : s ? tt('Keep here') : tt('Keep this room'))}</button>`
          + (s ? `<button type="button" data-set="name" data-i="${i}" aria-label="${esc(tt('Rename'))}">${esc(tt('Rename'))}</button><button type="button" data-set="drop" data-i="${i}"${ask === 'drop' ? ' class="ask"' : ''}>${esc(ask === 'drop' ? tt('Delete it?') : tt('Delete'))}</button>` : '')
          + '</li>';
      }).join('')}</ol>`
      + `<div class="ds-foot"><button type="button" data-set="clear" data-i="-1"${all ? '' : ' disabled'}${confirm && confirm.slot === -1 ? ' class="ask"' : ''}>${esc(confirm && confirm.slot === -1 ? tt('Put everything away?') : tt('Empty the room'))}</button></div></div>`;
  }
  function say(words, sub = '') {
    note.innerHTML = `<b>${esc(words)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`;
    note.hidden = false; note.classList.add('on'); noteT = 2.6;
  }
  /** something changed: draw the bars again (only when what they show changed) */
  function refresh(force = false) {
    if (!open) return;
    const s = decor.sel, now = [decor.shape, s && s.i, decor.canUndo, decor.canRedo, decor.dragging, tab, folded, sheet.hidden].join('|');
    if (now === sig && !force) return;
    sig = now; render();
  }

  /* ---------- buttons ---------- */
  function act(what) {
    if (what === 'done') { onDone(); return; }
    if (what === 'undo') { if (decor.undo()) say(tt('Undone')); }
    if (what === 'redo') { if (decor.redo()) say(tt('Redone')); }
    if (what === 'sets') { confirm = null; sheet.hidden = false; renderSets(); }
    if (what === 'setsClose') { sheet.hidden = true; confirm = null; }
    if (what === 'turnL') decor.turn(1);
    if (what === 'turnR') decor.turn(-1);
    if (what === 'copy') decor.copy();
    if (what === 'away') decor.remove();
    if (what === 'fold') folded = !folded;
    refresh(true);
  }
  function setAction(what, i) {
    const list = sets().slice(0, SLOTS);
    while (list.length < SLOTS) list.push(null);
    const s = list[i];
    const ask = (w) => { if (confirm && confirm.slot === i && confirm.what === w && performance.now() - confirm.t < 4000) { confirm = null; return true; } confirm = { slot: i, what: w, t: performance.now() }; renderSets(); return false; };
    if (what === 'load' && s) { if (decor.load(s.shape)) say(tt('{name} is in', { name: s.name })); else say(tt('The room is already like this')); sheet.hidden = true; }
    if (what === 'save') {
      if (s && !ask('save')) return;
      list[i] = { name: s ? s.name : tt('Room {n}', { n: i + 1 }), shape: decor.shape };
      keep(list); say(tt('Kept as {name}', { name: list[i].name }));
    }
    if (what === 'name' && s) {
      const name = (prompt(tt('A name for this set'), s.name) || '').trim().slice(0, 24);
      if (name) { list[i] = { ...s, name }; keep(list); }
    }
    if (what === 'drop' && s) { if (!ask('drop')) return; list[i] = null; keep(list); say(tt('Set deleted')); }
    if (what === 'clear') { if (!ask('clear')) return; decor.clear(); say(tt('The room is empty'), tt('Undo brings it all back')); sheet.hidden = true; }
    confirm = null;
    refresh(true);
  }
  for (const bar of [top, selBar, drawer]) {
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      e.stopPropagation();
      if (b.dataset.do) act(b.dataset.do);
      else if (b.dataset.tab) { tab = b.dataset.tab; folded = false; refresh(true); }
      else if (b.dataset.add) {
        if (b.getAttribute('aria-disabled')) { const why = decor.roomFor(b.dataset.add); say(tt(why || 'No more of these')); return; }
        if (decor.add(b.dataset.add)) say(tt('{thing} is in the room', { thing: tt(BY_KEY[b.dataset.add].name) }), tt('Drag it where you want it'));
        refresh(true);
      }
    });
  }
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) { sheet.hidden = true; confirm = null; refresh(true); return; }
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.do) act(b.dataset.do); else if (b.dataset.set) setAction(b.dataset.set, +b.dataset.i);
  });

  /* ---------- the view: fingers and a mouse ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const rayFrom = (x, y) => { const r = canvas.getBoundingClientRect(); ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); return ray; };
  const fingers = new Map(); // id → { x, y, x0, y0 }
  let one = null; // one finger: { id, piece (index or -1), dragging, panning, moved }
  let two = null; // two fingers: { d, mx, my }
  const MOVE = 7; // pixels before a touch counts as a drag
  pad.addEventListener('contextmenu', (e) => e.preventDefault());
  pad.addEventListener('pointerdown', (e) => {
    if (!open) return;
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
    if (fingers.size === 1) {
      const piece = e.button === 0 && !e.shiftKey ? decor.pick(rayFrom(e.clientX, e.clientY)) : -1;
      one = { id: e.pointerId, piece, dragging: false, panning: e.button === 2 || e.shiftKey, moved: false };
      if (piece >= 0) { decor.select(piece); refresh(); }
    } else if (fingers.size === 2) { // a second finger: whatever the first was doing stops (a drag goes back)
      if (one && one.dragging) decor.dragEnd(false);
      one = null;
      const [a, b] = [...fingers.values()];
      two = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    }
  });
  pad.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    f.x = e.clientX; f.y = e.clientY;
    if (two && fingers.size >= 2) {
      const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (two.d > 10 && d > 10) decor.zoom(two.d / d);
      decor.pan(mx - two.mx, my - two.my, innerHeight);
      Object.assign(two, { d, mx, my });
      return;
    }
    if (!one || e.pointerId !== one.id) return;
    if (!one.moved && Math.hypot(e.clientX - f.x0, e.clientY - f.y0) < MOVE) return;
    if (!one.moved) {
      one.moved = true;
      if (one.piece >= 0) { one.dragging = decor.dragStart(one.piece, rayFrom(f.x0, f.y0)); refresh(true); }
    }
    if (one.dragging) decor.dragMove(rayFrom(e.clientX, e.clientY));
    else if (one.panning) decor.pan(dx, dy, innerHeight);
    else decor.orbit(dx, dy);
  });
  const up = (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.delete(e.pointerId);
    if (one && e.pointerId === one.id) {
      if (one.dragging) decor.dragEnd(true);
      else if (!one.moved && one.piece < 0 && !one.panning) decor.select(-1); // a tap on the floor lets go of the piece
      one = null; refresh(true);
    }
    if (fingers.size < 2) two = null;
    if (fingers.size === 1 && !one) { const [id, f] = [...fingers.entries()][0]; one = { id, piece: -1, dragging: false, panning: false, moved: true }; f.x0 = f.x; f.y0 = f.y; }
  };
  pad.addEventListener('pointerup', up);
  pad.addEventListener('pointercancel', (e) => { if (one && one.dragging && e.pointerId === one.id) { decor.dragEnd(false); one.dragging = false; } up(e); });
  pad.addEventListener('wheel', (e) => { e.preventDefault(); decor.zoom(Math.exp(e.deltaY * (e.deltaMode === 1 ? 30 : 1) * 0.0012)); }, { passive: false });
  addEventListener('keydown', (e) => {
    if (!open || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') { if (!sheet.hidden) { sheet.hidden = true; refresh(true); } else onDone(); e.preventDefault(); return; }
    if (mod && e.code === 'KeyZ') { act(e.shiftKey ? 'redo' : 'undo'); e.preventDefault(); return; }
    if (mod && e.code === 'KeyY') { act('redo'); e.preventDefault(); return; }
    if (mod || e.repeat) return;
    if (e.code === 'KeyR') act(e.shiftKey ? 'turnR' : 'turnL');
    else if (e.code === 'KeyD') act('copy');
    else if (e.key === 'Delete' || e.key === 'Backspace') act('away');
    else return;
    e.preventDefault();
  }, true);

  return {
    get open() { return open; },
    show() {
      open = true; sig = ''; confirm = null; folded = false;
      for (const e of [pad, top, drawer]) e.hidden = false;
      sheet.hidden = true; render(); refresh(true);
      say(tt('Drag a piece to move it'), tt('Drag the floor to look round · pinch to zoom'));
    },
    hide() {
      open = false; fingers.clear(); one = null; two = null;
      for (const e of [pad, top, selBar, drawer, sheet, note]) e.hidden = true;
    },
    /** each frame (the note fades; the bars follow what changed) */
    tick(dt) {
      if (!open) return;
      if (noteT > 0 && (noteT -= dt) <= 0) note.classList.remove('on');
      refresh();
    },
    say,
  };
}

/** a kept list from a save, made safe: SLOTS places, each null or { name (up to 24 characters), shape (a room code) } */
export function cleanSets(list) {
  const out = [];
  for (let i = 0; i < SLOTS; i++) {
    const s = Array.isArray(list) ? list[i] : null;
    out.push(s && typeof s.name === 'string' && typeof s.shape === 'string' && /^(0|w_?[A-Za-z0-9_-]{0,400})$/.test(s.shape) ? { name: s.name.slice(0, 24), shape: s.shape } : null);
  }
  return out;
}
