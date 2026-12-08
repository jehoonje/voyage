// A question from another player, at the top of the screen with its two answers: "Mina wants to trade · Accept /
// No thanks", "Jun wants to be friends · Accept / Later". One at a time (a new one waits its turn); each one goes
// away by itself after a while, answered "no" (or nothing, for a friend request, which stays in Settings).
export function createAskBar({ tt = (s, p) => (p ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in p ? p[k] : m)) : s) } = {}) {
  if (typeof document === 'undefined') return { show() { return () => {}; }, clear() {} };
  const el = document.createElement('div');
  el.id = 'askBar'; el.hidden = true; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-live', 'assertive');
  el.innerHTML = '<div class="ab-txt"><b></b><small></small></div><div class="ab-acts"><button type="button" class="ab-yes"></button><button type="button" class="ab-no"></button></div><i class="ab-time"></i>';
  document.body.appendChild(el);
  const queue = [];
  let cur = null, timer = 0;

  function next() {
    clearTimeout(timer);
    cur = queue.shift() || null;
    if (!cur) { el.hidden = true; return; }
    el.querySelector('b').textContent = cur.text;
    el.querySelector('small').textContent = cur.sub || '';
    el.querySelector('.ab-yes').textContent = cur.yesLabel || tt('Accept');
    el.querySelector('.ab-no').textContent = cur.noLabel || tt('No thanks');
    const bar = el.querySelector('.ab-time');
    bar.style.transition = 'none'; bar.style.transform = 'scaleX(1)'; void bar.offsetWidth;
    bar.style.transition = `transform ${cur.secs}s linear`; bar.style.transform = 'scaleX(0)';
    el.hidden = false;
    timer = setTimeout(() => answer(false, true), cur.secs * 1000);
  }
  function answer(yes, timedOut = false) {
    if (!cur) return;
    const q = cur; cur = null;
    try { (yes ? q.yes : q.no || (() => {}))(timedOut); } catch { /* the asker's own problem */ }
    next();
  }
  el.querySelector('.ab-yes').addEventListener('click', (e) => { e.stopPropagation(); answer(true); });
  el.querySelector('.ab-no').addEventListener('click', (e) => { e.stopPropagation(); answer(false); });

  return {
    /** { key, text, sub, yesLabel, noLabel, yes(), no(timedOut), secs } → a function that withdraws it */
    show(q) {
      const item = { secs: 25, ...q };
      if (item.key) { // the same question again (asked twice): keep one
        if (cur && cur.key === item.key) return () => {};
        const i = queue.findIndex((x) => x.key === item.key); if (i >= 0) queue.splice(i, 1);
      }
      queue.push(item);
      if (!cur) next();
      return () => { // withdrawn by the asker (they walked off, or took it back)
        const i = queue.indexOf(item); if (i >= 0) queue.splice(i, 1);
        if (cur === item) { cur = null; next(); }
      };
    },
    clear() { queue.length = 0; cur = null; next(); },
    /** a question is up at the top of the screen right now */
    get busy() { return !!cur; },
  };
}
