// The corner map's outline (왼쪽 위 지도의 모양), after jehoon's drawing of Jan 1: a square with its lower right corner cut off on the slant, where the
// button that folds it sits. style.css #radar has the same corners; here is what the map draws by: what is inside, and where its rim is.
/** its corners, as shares of its width and height: where the slant leaves the right side, and where it meets the foot */
export const CUT = { right: 0.69, foot: 0.77 };
// (the slant as a line: nx·x + ny·y = most, from the middle, the map's half width being 1)
const ax = 1, ay = CUT.right * 2 - 1, bx = CUT.foot * 2 - 1, by = 1, L = Math.hypot(bx - ax, by - ay), nx = (by - ay) / L, ny = (ax - bx) / L, most = nx * ax + ny * ay;
/** how far (px) a place dx, dy from the middle lies within the rim; below 0: outside. R: half the map's width */
export const within = (dx, dy, R) => Math.min(R - Math.abs(dx), R - Math.abs(dy), most * R - nx * dx - ny * dy);
/** a place brought in along its way to the middle, till it lies pad px within the rim: [x, y], from the map's corner. It stays where it is if it does already */
export function toRim(x, y, R, pad) {
  const dx = x - R, dy = y - R; if (within(dx, dy, R) >= pad) return [x, y];
  const r = R - pad, side = r / Math.max(Math.abs(dx), Math.abs(dy), 1e-6), s = nx * dx + ny * dy, k = Math.min(side, s > 0 ? (most * R - pad) / s : Infinity); return [R + dx * k, R + dy * k];
}
