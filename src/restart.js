// Starting the page over (다시 시작): the language, the graphics, leaving for the title screen.
//
// location.replace() to the address one is at already does NOT load the page again if that address ends in a "#" (a
// sign-in can leave one there): it only jumps to an anchor, and whatever dark was drawn for the change stays for good.
// So the address is cleaned in place, and the page is then really reloaded. What the graphics chip holds is let go
// first: a phone builds the new page while the old one's memory is still there, and can run out.
const before = new Set();
let going = false;
/** the page is on its way out: what breaks now is no news */
export const restarting = () => going;
/** fn runs just before the page goes (let go of what is heavy) */
export const onRestart = (fn) => before.add(fn);
/** the address to load again: no "#…", and without the search words in drop */
export function cleanHref(href, drop = []) {
  const at = href.indexOf('#'), u = at < 0 ? href : href.slice(0, at);
  if (!drop.length || !u.includes('?')) return u;
  const x = new URL(u); if (!drop.some((k) => x.searchParams.has(k))) return u;
  for (const k of drop) x.searchParams.delete(k); return x.toString();
}
export function restart(drop = []) {
  const to = cleanHref(location.href, drop); going = true;
  if (to !== location.href) try { history.replaceState(null, '', to); } catch { /* reloaded as it is */ }
  for (const fn of before) try { fn(); } catch { /* it goes with the page */ }
  location.reload();
}
