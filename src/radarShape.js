// The corner map's outline (왼쪽 위 지도의 모양): a cut stone, of jehoon's choosing on Jan 1 (시안 4번 '각진 돌'). Its corners are here in hundredths
// of its width and height; index.html draws the rim by the same ones and style.css cuts the map out by them (tools/radar-shape-test.mjs holds the
// three to each other). Here is what the map draws by: what is inside, and where its rim is.
export const STONE = [[18, 3], [56, 0.5], [88, 8], [99.5, 40], [93, 75], [66, 99.5], [26, 96.5], [4, 75], [0.5, 33]];
/** how wide its black rim is drawn (hundredths), half of it over the map */
export const RIM = 5.4;
// each side as a line: nx·x + ny·y = most, from the middle, the map's half width being 1 (it has no hollow side, so inside is within them all)
const SIDES = STONE.map(([a, b], i) => { const [c, d] = STONE[(i + 1) % STONE.length], x = a / 50 - 1, y = b / 50 - 1, u = c / 50 - 1 - x, v = d / 50 - 1 - y, l = Math.hypot(u, v), nx = v / l, ny = -u / l; return [nx, ny, nx * x + ny * y - RIM / 100]; });
/** how far (px) a place dx, dy from the middle lies within the rim; below 0: under it or outside. R: half the map's width */
export function within(dx, dy, R) { let m = Infinity; for (const [nx, ny, most] of SIDES) m = Math.min(m, most * R - nx * dx - ny * dy); return m; }
/** the N at its top: a pin on the rim stands to one side of it (half widths) */
const N_W = 0.2, N_H = 0.4;
/** a place brought in along its way to the middle, till it lies pad px within the rim: [x, y], from the map's corner. It stays where it is if it does already */
export function toRim(x, y, R, pad) {
  const dx = x - R, dy = y - R; if (within(dx, dy, R) >= pad) return [x, y];
  let k = Infinity; for (const [nx, ny, most] of SIDES) { const s = nx * dx + ny * dy; if (s > 0) k = Math.min(k, (most * R - pad) / s); }
  let a = dx * k, b = dy * k; if (b < (N_H - 1) * R && Math.abs(a) < N_W * R) { a = (a < 0 ? -N_W : N_W) * R; while (within(a, b, R) < pad) b++; }
  return [R + a, R + b];
}
