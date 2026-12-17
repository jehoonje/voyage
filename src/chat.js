// Chat with the players around you: a line typed, sent to those near (the same 512 m cells the game already
// shares where everyone stands, net.js), shown over the speaker's head as a bubble and in a short list on the
// screen that fades. Nothing is kept: no server copy, no history past the last few lines.
//
//   · words from the list (clean.js) are not sent (you're told kindly) and not shown if someone sends them anyway
//   · someone you blocked is not heard; tap a line to open that player's card (report, block)
//   · a line at most every CHAT_GAP s, and not the same line twice in a row within CHAT_SAME s
//   · old apps (1.1.1 and before) don't know the 'chat' event and simply pass it by
import { isClean } from './clean.js';

export const CHAT_MAX = 60;     // characters in a line
export const CHAT_GAP = 1.2;    // s between your lines
export const CHAT_SAME = 6;     // s before the same line again
export const CHAT_KEEP = 12;    // s a line stays in the list
export const CHAT_LINES = 5;    // lines in the list at most

/** a line as it may be sent or shown: one line, no control characters, trimmed, CHAT_MAX at most ('' if nothing) */
export function cleanChat(t) {
  if (typeof t !== 'string') return '';
  return Array.from(t.replace(/[\u0000-\u001f\u007f\u2028\u2029\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, CHAT_MAX).join('');
}

/** may this line go now? → null, or why not ('empty' | 'words' | 'fast' | 'same') */
export function chatRefusal(text, last, now) {
  const tx = cleanChat(text);
  if (!tx) return 'empty';
  if (!isClean(tx)) return 'words';
  if (last && now - last.at < CHAT_GAP) return 'fast';
  if (last && last.text === tx && now - last.at < CHAT_SAME) return 'same';
  return null;
}

/** how long a line hangs over its speaker's head (s) */
export const bubbleSecs = (tx) => Math.min(9, 3 + Array.from(tx).length * 0.12);

/**
 * createChat({ send, tt, isBlocked(peerId), openCard(peerId), onOpen(open) })
 *   open() / close()      the input bar
 *   hear({ from, name, text })   a line from someone near
 *   say(text) → null | why       send a line (as the Send button does)
 *   tick()                fade the list (each frame; by the wall clock)
 */
export function createChat({ send, tt = (s) => s, isBlocked = () => false, openCard = () => {}, onOpen = () => {} }) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const log = document.createElement('div'); log.id = 'chatLog'; log.className = 'hud'; log.setAttribute('aria-live', 'polite');
  const bar = document.createElement('form'); bar.id = 'chatBar'; bar.className = 'hud'; bar.hidden = true; bar.autocomplete = 'off';
  bar.innerHTML = `<input id="chatIn" type="text" enterkeyhint="send" maxlength="${CHAT_MAX * 2}" placeholder="${esc(tt('Say something to the people near you'))}" aria-label="${esc(tt('Chat'))}">`
    + `<button type="submit" class="ch-send">${esc(tt('Send'))}</button><button type="button" class="ch-x" aria-label="${esc(tt('Close'))}">×</button><p class="ch-why" hidden></p>`;
  document.body.append(log, bar);
  const input = bar.querySelector('input'), why = bar.querySelector('.ch-why');
  const lines = []; // { el, t }
  let last = null, isOpen = false, wallAt = performance.now();
  const clock = () => performance.now() / 1000; // (the wall clock: a slow frame doesn't stretch the gap or the fade)

  function add(name, text, peer, mine) {
    const el = document.createElement(peer ? 'button' : 'div');
    el.className = 'ch-line' + (mine ? ' mine' : '');
    if (peer) { el.type = 'button'; el.dataset.peer = peer; }
    el.innerHTML = `<b>${esc(name)}</b> ${esc(text)}`;
    log.appendChild(el);
    lines.push({ el, t: 0 });
    while (lines.length > CHAT_LINES) lines.shift().el.remove();
  }
  log.addEventListener('click', (e) => { const b = e.target.closest('[data-peer]'); if (b) { e.stopPropagation(); openCard(b.dataset.peer); } });

  const WHY = { words: 'Please keep it kind', fast: 'A moment before the next one', same: 'You just said that' };
  function say(text) {
    const no = chatRefusal(text, last, clock());
    if (no) { if (WHY[no]) { why.textContent = tt(WHY[no]); why.hidden = false; } return no; }
    const tx = cleanChat(text);
    last = { text: tx, at: clock() };
    send(tx);
    add(tt('Me'), tx, null, true);
    why.hidden = true;
    return null;
  }
  bar.addEventListener('submit', (e) => { e.preventDefault(); if (!say(input.value)) input.value = ''; });
  bar.querySelector('.ch-x').addEventListener('click', () => close());
  // typing here is typing, not walking or opening menus
  for (const k of ['keydown', 'keyup', 'keypress']) input.addEventListener(k, (e) => { e.stopPropagation(); if (k === 'keydown' && e.key === 'Escape') close(); });
  input.addEventListener('input', () => { why.hidden = true; });
  for (const k of ['pointerdown', 'touchstart']) bar.addEventListener(k, (e) => e.stopPropagation(), { passive: true });
  // over the on-screen keyboard
  const vv = window.visualViewport;
  const lift = () => { bar.style.bottom = vv ? `${Math.max(0, innerHeight - vv.height - vv.offsetTop)}px` : ''; };
  if (vv) { vv.addEventListener('resize', lift); vv.addEventListener('scroll', lift); }

  // (focus at once, inside the tap: iOS raises its keyboard only then)
  function open() { if (isOpen) return; isOpen = true; bar.hidden = false; document.body.classList.add('chatting'); lift(); input.focus({ preventScroll: true }); onOpen(true); }
  function close() { if (!isOpen) return; isOpen = false; bar.hidden = true; why.hidden = true; input.blur(); document.body.classList.remove('chatting'); onOpen(false); }

  return {
    open, close, say,
    get isOpen() { return isOpen; },
    hear(m) {
      if (!m || typeof m.from !== 'string' || isBlocked(m.from)) return false;
      const tx = cleanChat(m.text);
      if (!tx || !isClean(tx)) return false;
      add(m.name || '···', tx, m.from, false);
      return true;
    },
    tick() {
      const now = performance.now(), dt = Math.min(1, (now - wallAt) / 1000); wallAt = now;
      for (let i = lines.length - 1; i >= 0; i--) {
        const l = lines[i]; l.t += dt;
        const keep = isOpen ? CHAT_KEEP * 3 : CHAT_KEEP; // (while you're writing, the talk stays up)
        if (l.t > keep) { l.el.remove(); lines.splice(i, 1); } else l.el.classList.toggle('old', l.t > keep - 2);
      }
    },
    /** testing aid */
    get lines() { return lines.map((l) => l.el.textContent); },
  };
}
