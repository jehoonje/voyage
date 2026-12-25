// Shared weather values read by world shaders (terrain, water, foliage).
import { Color, Vector3, Vector4 } from 'three';
export const ATMOS = {
  wet: { value: 0 }, // 0..1 rain-darkened ground
  snow: { value: 0 }, // 0..1 fresh snow dusting
  under: { value: 0 }, // 0..1 the eye under the sea (underwater.js): the floor's light reaches deeper, its colour left to the water
  // the old sea's light on the ground, under a whale of the memory sea (whales.js): xz where, z how wide (m), w how bright
  memory: { value: { x: 0, y: 0, z: 1, w: 0 } },
  rain: { value: 0 }, // 0..1 rain falling now (the puddles ring)
  dew: { value: 0 }, frost: { value: 0 }, // 0..1 the night's dew on the grass, and how much of it froze to rime (dew.js)
  // the surf (surf.js): its clock (s), the sea's state, and the sea mask round the eye (ocean.js fills them)
  surfT: { value: 0 }, surfA: { value: 0.8 }, seaDepth: { value: null }, foamTex: { value: null }, seaDepthAt: { value: new Vector4(1e9, 1e9, 200, 0) },
  glow: { value: 0 }, // 0..1 the sea shining blue where it is stirred, by night (glowSea.js)
  day: { value: 1 }, // 0..1 the sun up (0 from just under the horizon through the night: sky.js); the water lilies open by it
  // the sky as the puddles mirror it (sky.js keeps these up to date): zenith, horizon, the way to the sun, its colour
  skyTop: { value: new Color() }, skyHor: { value: new Color() }, sunDir: { value: new Vector3(0, 1, 0) }, sunCol: { value: new Color() },
};
