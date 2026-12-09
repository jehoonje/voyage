// The enamel camp mug the hiker drinks coffee from by the fire. character.js draws it; tools/drink-clip.mjs fits
// the hands round it. Model units (the character's own, ×1.35 in the world: about 9 cm across and 10.5 cm tall).
// Its origin is the middle of its base, up is +y, and the handle stands out on its +x side.
export const MUG = {
  r: 0.034,         // outside radius
  h: 0.078,         // height
  wall: 0.0032,
  base: 0.005,      // the bottom's thickness
  fill: 0.82,       // how full it is poured (of the inside's height)
  handle: { y0: 0.016, y1: 0.062, out: 0.026, thick: 0.0052 },
  yaw: 0.85,        // held turned this way about its axis (rad): the handle out to the back and the right, clear of the hands
};
/** the inside: from the top of the base to the brim */
export const MUG_IN = { r: MUG.r - MUG.wall, y0: MUG.base, y1: MUG.h - 0.002 };
