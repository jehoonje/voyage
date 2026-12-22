// Shared weather values read by world shaders (terrain, water, foliage).
import { Color, Vector3 } from 'three';
export const ATMOS = {
  wet: { value: 0 }, // 0..1 rain-darkened ground
  snow: { value: 0 }, // 0..1 fresh snow dusting
  under: { value: 0 }, // 0..1 the eye under the sea (underwater.js): the floor's light reaches deeper, its colour left to the water
  // the old sea's light on the ground, under a whale of the memory sea (whales.js): xz where, z how wide (m), w how bright
  memory: { value: { x: 0, y: 0, z: 1, w: 0 } },
  rain: { value: 0 }, // 0..1 rain falling now (the puddles ring)
  cloudCover: { value: 0 }, cloudT: { value: 0 }, cloudDay: { value: 0 }, // the clouds' shadows on the land (cloudShadow.js)
  dew: { value: 0 }, frost: { value: 0 }, // 0..1 the night's dew on the grass, and how much of it froze to rime (dew.js)
  glow: { value: 0 }, // 0..1 the sea shining blue where it is stirred, by night (glowSea.js)
  // the sky as the puddles mirror it (sky.js keeps these up to date): zenith, horizon, the way to the sun, its colour
  skyTop: { value: new Color() }, skyHor: { value: new Color() }, sunDir: { value: new Vector3(0, 1, 0) }, sunCol: { value: new Color() },
};
