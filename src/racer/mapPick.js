// The maps to choose from (맵 고르기): of each its shape, its name, how hard it is, and one's own best on it. Nothing else is said.
import { MAPS, mapOf } from './maps.js';
import { outline, course } from './course.js';
import { clock } from './race.js';

const W = 300, H = 190, STAR = 'M10 1.600l2.600 5.500 6 .8-4.400 4.200 1.100 6L10 15.200l-5.300 2.900 1.100-6L1.400 7.900l6-.8z';
const shapes = new Map();
/** a map's course as a line in a box of W × H: { d (the path), x, y, a: where it starts, and which way (°) } */
export function shapeOf(id) {
  if (shapes.has(id)) return shapes.get(id); const { n, x: X, z: Z } = outline(id), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z), k = Math.min((W - 30) / (x1 - x0), (H - 30) / (z1 - z0)), ax = (W - (x1 - x0) * k) / 2 - x0 * k, az = (H - (z1 - z0) * k) / 2 - z0 * k, p = []; for (let i = 0; i < n; i += 5) p.push(`${(X[i] * k + ax).toFixed(1)} ${(Z[i] * k + az).toFixed(1)}`);
  const s = { d: `M${p.join('L')}Z`, x: X[0] * k + ax, y: Z[0] * k + az, a: (Math.atan2(Z[2] - Z[n - 2], X[2] - X[n - 2]) * 180) / Math.PI }; shapes.set(id, s); return s;
}
const hex = (id) => { const t = course(id).sectors[0].tint; return typeof t === 'number' ? '#' + t.toString(16).padStart(6, '0') : '#b08cff'; };
const stars = (m, tt) => `<span class="st" role="img" aria-label="${tt('Difficulty {n} of 5', { n: m.stars })}">${[1, 2, 3, 4, 5].map((i) => `<svg viewBox="0 0 20 20" class="${i <= m.stars ? 'on' : ''}" aria-hidden="true"><path d="${STAR}"/></svg>`).join('')}</span>`;
const shape = (m) => { const s = shapeOf(m.id); return `<svg class="sh" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path class="u" d="${s.d}"/><path class="o" d="${s.d}"/><path class="i" d="${s.d}"/><rect x="-3" y="-11" width="6" height="22" transform="translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${s.a.toFixed(0)})"/></svg>`; };
/** where a race is to be, small: its shape, its name, how hard; as a thing to press, if there is another to be chosen */
export function whereCard(id, tt, press = false) { const m = mapOf(id), t = press ? 'button' : 'div'; return `<${t} class="r-where" ${press ? 'type="button"' : ''} style="--k:${hex(m.id)}">${shape(m)}<b class="r-w" lang="en">${m.name}</b>${stars(m, tt)}</${t}>`; }
/** host: the screen; best(id): ms, 0: none; on(id): another is aimed at; go(): this one */
export function createMapPick(host, { best, on, go, tt }) {
  let at = MAPS[0].id; const list = document.createElement('div'); list.className = `r-mlist${MAPS.length > 3 ? ' many' : ''}`; list.style.setProperty('--n', MAPS.length > 3 ? Math.ceil(MAPS.length / 2) : MAPS.length); host.prepend(list);
  list.innerHTML = MAPS.map((m) => `<button type="button" class="r-map" data-m="${m.id}" style="--k:${hex(m.id)}">${shape(m)}<b class="r-w" lang="en">${m.name}</b>${stars(m, tt)}<em class="r-n"></em></button>`).join('');
  const cards = [...list.children], aim = (id, quiet) => { const was = at; at = mapOf(id).id; cards.forEach((c) => { c.classList.toggle('on', c.dataset.m === at); c.setAttribute('aria-pressed', c.dataset.m === at); }); if (!quiet && was !== at) on(at); };
  cards.forEach((c) => c.addEventListener('click', () => { if (c.dataset.m === at) go(); else aim(c.dataset.m); }));
  return { aim, get at() { return at; }, step(n) { const i = MAPS.findIndex((m) => m.id === at); aim(MAPS[(i + n + MAPS.length) % MAPS.length].id); }, /** the times on them, as they are now */ fresh() { cards.forEach((c) => { const ms = best(c.dataset.m); c.querySelector('em').innerHTML = `<i>${tt('Best')}</i> ${ms ? clock(ms / 1000) : '–:––.–––'}`; }); } };
}
