// Where the desert keeps its few living things (jehoon, Dec 24: "사막에 연한톤식물다빼고, 선인장개채줄이고 군락위주로
// 존재하게끔하고, 사구를 더 높게 추가해. 사하라사막처럼. 덤불도 줄여. 바위근처만군락으로"). A desert like the Sahara is
// mostly bare sand: the saguaros grow in a few groves with open sand between, and the scrub keeps to the rocky patches
// where a little water gathers among the stones; the great dunes carry nothing. Both chunks.js (the saguaros, rocks
// and dry shrubs) and wonderFloraPlan.js (the barrel cacti and creosote) read the same fields, so the shrubs stand
// by the rocks and the small cacti by the saguaros.
import { vnoise, sstep } from './noise.js';

/** 0..1: a cactus grove here (groves some 20-40 m across, a few in every square kilometre) */
export const cactusGrove = (x, z) => sstep(0.66, 0.76, vnoise(x * 0.03 + 13, z * 0.03 - 7));
/** 0..1: a rocky patch here (stones and the scrub that shelters by them) */
export const rockyPatch = (x, z) => sstep(0.62, 0.74, vnoise(x * 0.018 + 71, z * 0.018 - 29));
/** the great dunes carry nothing: true where they raise the sand more than this */
export const BARE_DUNE = 2.5;
