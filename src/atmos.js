// Shared weather values read by world shaders (terrain, water, foliage).
export const ATMOS = {
  wet: { value: 0 }, // 0..1 rain-darkened ground
  snow: { value: 0 }, // 0..1 fresh snow dusting
  under: { value: 0 }, // 0..1 the eye under the sea (underwater.js): the floor's light reaches deeper, its colour left to the water
};
