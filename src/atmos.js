// Shared weather values read by world shaders (terrain, water, foliage).
export const ATMOS = {
  wet: { value: 0 }, // 0..1 rain-darkened ground
  snow: { value: 0 }, // 0..1 fresh snow dusting
  under: { value: 0 }, // 0..1 the eye under the sea (underwater.js): the floor's light reaches deeper, its colour left to the water
  // the sky a wet surface mirrors (sky.js sets them): overhead, at the horizon, and the way to the sun or the moon
  top: { value: null }, hor: { value: null }, dir: { value: null },
  // the old sea's light on the ground, under a whale of the memory sea (whales.js): xz where, z how wide (m), w how bright
  memory: { value: { x: 0, y: 0, z: 1, w: 0 } },
};
