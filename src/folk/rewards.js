// What the people of the land give (stories.js: give): things that change what you can do. They are kept in the
// save beside the gear (progress.state.craft.folk, which an app from before them passes on untouched), take no slot in
// the bag, and are worn, carried or used from it. One thing to a place: feet, body, charm.
import { t as tt } from '../i18n.js';

const I = (d) => `<svg viewBox="0 0 40 40" aria-hidden="true">${d}</svg>`;
/** at: where it is worn (one to a place) | 'use' (used from the bag) | 'on' (works by itself, may be put away) | 'home'
 *  (stands before your own house: gifts.js) | 'ever' (works by itself, always) */
export const REWARDS = {
  wind: { name: 'Wind Shoes', at: 'feet', pace: 1.2, desc: 'Run and walk 20% faster · in place of the Trail Boots’ 10%',
    icon: I('<path d="M8 22c5 0 8-3 10-8l5 2c0 5 4 8 11 9v5H8z" fill="#f4f1e8"/><path d="M8 30h26v3H8z" fill="#c8f040"/><path d="M3 15h9M2 20h6M5 10h9" stroke="#9fd8d0" stroke-width="2" stroke-linecap="round"/>') },
  bouncy: { name: 'Bouncy Shoes', at: 'feet', jump: 0.4, desc: 'Jump 40 cm higher',
    icon: I('<path d="M9 17c5 0 8-3 10-8l5 2c0 5 4 8 10 9v4H9z" fill="#c84a4a"/><path d="M12 24c0 3 4 3 4 5s-4 2-4 5M21 24c0 3 4 3 4 5s-4 2-4 5M30 24c0 3 4 3 4 5s-4 2-4 5" stroke="#e8c04a" stroke-width="2" fill="none" stroke-linecap="round"/>') },
  quilt: { name: 'Quilted Vest', at: 'body', hurt: 0.8, desc: 'In a hunting ground you are hurt 20% less',
    icon: I('<path d="M12 6l5 3h6l5-3 4 7-4 4v17H12V17l-4-4z" fill="#6c5a82"/><path d="M12 14l16 14M12 22l12 11M17 9l11 10M28 14L12 28M28 22L16 33M23 9L12 19" stroke="#a493bd" stroke-width="1.1"/><path d="M20 9v25" stroke="#e8dcc0" stroke-width="1.6"/>') },
  tank: { name: 'Small Air Tank', at: 'charm', breath: 30, desc: 'Your breath lasts 30 seconds longer under water',
    icon: I('<rect x="14" y="12" width="12" height="22" rx="6" fill="#2aa8c8"/><path d="M17 12V8h6v4M23 9h7" stroke="#d9dee2" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M14 20h12M14 26h12" stroke="#f2f6f7" stroke-width="1.6"/>') },
  glasses: { name: 'Far Glasses', at: 'charm', sight: 1, desc: 'Walking opens the map 16 m further out',
    icon: I('<circle cx="12" cy="21" r="7" fill="#cfe6ea" stroke="#2a2622" stroke-width="2.4"/><circle cx="28" cy="21" r="7" fill="#cfe6ea" stroke="#2a2622" stroke-width="2.4"/><path d="M19 20h2M5 19l-2-3M35 19l2-3" stroke="#2a2622" stroke-width="2.4" stroke-linecap="round"/><path d="M9 20l4-3" stroke="#fff" stroke-width="1.8"/>') },
  oil: { name: 'Lasting Oil', at: 'on', lamp: 3, desc: 'The Bright Lantern burns for 6 minutes, not 2',
    icon: I('<path d="M15 6h10v5l4 6v15a3 3 0 01-3 3H14a3 3 0 01-3-3V17l4-6z" fill="#c98f35"/><path d="M13 20h14v12H13z" fill="#e8c26a"/><path d="M20 22c3 3 3 7 0 7s-3-4 0-7z" fill="#fff1c2"/><path d="M15 6h10v3H15z" fill="#6a4a2c"/>') },
  log: { name: 'Great Log', at: 'on', fire: 15, desc: 'Your campfires burn twice as big, for 15 minutes, not 5',
    icon: I('<rect x="4" y="13" width="26" height="15" rx="4" fill="#6a4426"/><path d="M8 17h16M7 22h19" stroke="#4e3019" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="30" cy="20.5" rx="7" ry="7.5" fill="#e0b57c"/><circle cx="30" cy="20.5" r="4" fill="none" stroke="#b0824a" stroke-width="1.3"/><path d="M14 13c-2-4 2-5 1-9 4 2 6 5 4 9z" fill="#f08a2c"/>') },
  chair: { name: 'Folding Chair', at: 'use', desc: 'Open it anywhere and sit · after a minute you run 10% faster for 2 minutes',
    icon: I('<path d="M11 6l3 18M26 6l-2 18" stroke="#8a5a32" stroke-width="2.6" stroke-linecap="round"/><path d="M12 8h14l-1 7H13z" fill="#c4622c"/><path d="M11 22h18v3H11z" fill="#c4622c"/><path d="M13 25l13 11M27 25L14 36" stroke="#8a5a32" stroke-width="2.6" stroke-linecap="round"/>') },
  /* ---------- from 4 km out to 20 (cast.js) ---------- */
  musicbox: { name: 'Music Box', at: 'on', desc: 'Sit down anywhere and a quiet tune plays about you',
    icon: I('<path d="M6 18h28v15H6z" fill="#7a3a2a"/><path d="M6 18l4-9h26l-2 9z" fill="#a4553a"/><path d="M12 14h18" stroke="#d9c060" stroke-width="4" stroke-dasharray="1.5 2"/><path d="M34 26h4v-5" stroke="#d9c060" stroke-width="2" fill="none"/>') },
  chime: { name: 'Wind Chime', at: 'home', desc: 'Hangs before your house · the harder the wind, the more it rings',
    icon: I('<path d="M10 9h20l-3 4H13z" fill="#8a6432"/><path d="M20 4v5M14 13v14M18 13v18M22 13v16M26 13v12" stroke="#c9d2d8" stroke-width="2.4" stroke-linecap="round"/><path d="M20 31v3" stroke="#5c3f24"/><path d="M17 34h6v4h-6z" fill="#c84a4a"/>') },
  nameplate: { name: 'Name Plate', at: 'home', desc: 'Your own name on a board before your house',
    icon: I('<path d="M19 20h2v17h-2z" fill="#6a4426"/><rect x="4" y="8" width="32" height="14" rx="2" fill="#b98652"/><path d="M9 13h9M9 17h14M22 13h9" stroke="#5a3a1e" stroke-width="2" stroke-linecap="round"/>') },
  patchwork: { name: 'Patchwork Cloth', at: 'home', desc: 'Hangs before your house · by day it throws its colors on the ground',
    icon: I('<path d="M4 7h32v2H4z" fill="#6a4426"/><path d="M8 9h8v8H8z" fill="#d8487a"/><path d="M16 9h8v8h-8z" fill="#e8c04a"/><path d="M24 9h8v8h-8z" fill="#4a9ad0"/><path d="M8 17h8v8H8z" fill="#5fb48a"/><path d="M16 17h8v8h-8z" fill="#8a5ab0"/><path d="M24 17h8v8h-8z" fill="#e8762c"/><path d="M8 25h8v8H8z" fill="#4a9ad0"/><path d="M16 25h8v8h-8z" fill="#d8487a"/><path d="M24 25h8v8h-8z" fill="#e8c04a"/>') },
  foxmask: { name: 'Fox Mask', at: 'face', desc: 'Its eyes shine a little in the dark',
    icon: I('<path d="M6 5l8 7h12l8-7 1 15-9 12-6 4-6-4L5 20z" fill="#e0762c"/><path d="M20 22l8 6-8 8-8-8z" fill="#f4efe2"/><path d="M11 18l6 3M29 18l-6 3" stroke="#1c1612" stroke-width="2.6" stroke-linecap="round"/><circle cx="20" cy="30" r="1.8" fill="#1c1612"/>') },
  rabbitmask: { name: 'Hare Mask', at: 'face', beast: 'rabbit', desc: 'You turn into a hare · you jump 1.2 m higher and run 15% faster, and grazing animals do not fear you',
    icon: I('<path d="M13 16C8 8 9 1 12 1s5 7 4 14zM27 16c5-8 4-15 1-15s-5 7-4 14z" fill="#b89a78"/><path d="M20 12c9 0 13 6 13 13s-6 12-13 12S7 32 7 25s4-13 13-13z" fill="#c9ae8c"/><circle cx="14" cy="21" r="2" fill="#1c1612"/><circle cx="26" cy="21" r="2" fill="#1c1612"/><path d="M17 27h6l-3 3z" fill="#d88a8a"/>') },
  deermask: { name: 'Deer Mask', at: 'face', beast: 'deer', desc: 'You turn into a deer · you run 40% faster, and grazing animals do not fear you',
    icon: I('<path d="M14 13C7 11 4 7 5 2M8 8L4 9M26 13c7-2 10-6 9-11M32 8l4 1" stroke="#7a5a38" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M12 13h16l2 8-5 14c-2 4-8 4-10 0l-5-14z" fill="#a8703f"/><path d="M16 27h8l-1 8c-1 3-5 3-6 0z" fill="#e8d2b0"/><circle cx="14" cy="21" r="2" fill="#1c1612"/><circle cx="26" cy="21" r="2" fill="#1c1612"/><path d="M17 32h6l-3 3z" fill="#1c1612"/>') },
  boarmask: { name: 'Boar Mask', at: 'face', beast: 'boar', desc: 'You turn into a wild boar · you run 20% faster and are hurt 30% less',
    icon: I('<path d="M8 6l6 6h12l6-6 1 14-6 13H13L7 20z" fill="#5a4636"/><ellipse cx="20" cy="29" rx="7" ry="5" fill="#8a6a58"/><circle cx="17.500" cy="29" r="1.300" fill="#1c1612"/><circle cx="22.500" cy="29" r="1.300" fill="#1c1612"/><circle cx="14" cy="21" r="2" fill="#1c1612"/><circle cx="26" cy="21" r="2" fill="#1c1612"/><path d="M11 33c-2-2-2-5 0-7M29 33c2-2 2-5 0-7" stroke="#f4efe2" stroke-width="2.6" fill="none" stroke-linecap="round"/>') },
  wolfmask: { name: 'Wolf Mask', at: 'face', beast: 'wolf', desc: 'You turn into a wolf · you run 30% faster, and wolves leave you alone',
    icon: I('<path d="M6 3l8 9h12l8-9 1 17-8 12-7 5-7-5-8-12z" fill="#7c8288"/><path d="M20 20l7 8-7 9-7-9z" fill="#dfe2e4"/><path d="M11 18l6 3M29 18l-6 3" stroke="#e8c04a" stroke-width="2.800" stroke-linecap="round"/><path d="M17 31h6l-3 3z" fill="#1c1612"/>') },
  bearmask: { name: 'Bear Mask', at: 'face', beast: 'bear', desc: 'You turn into a bear · you are hurt half as much, and wolves and bears leave you alone',
    icon: I('<circle cx="9" cy="10" r="5" fill="#5a3a24"/><circle cx="31" cy="10" r="5" fill="#5a3a24"/><circle cx="20" cy="21" r="15" fill="#6a4730"/><ellipse cx="20" cy="27" rx="7" ry="5.500" fill="#b08a60"/><circle cx="14" cy="21" r="2" fill="#1c1612"/><circle cx="26" cy="21" r="2" fill="#1c1612"/><ellipse cx="20" cy="25" rx="3" ry="2" fill="#1c1612"/>') },
  flowerpouch: { name: 'Flower Pouch', at: 'on', desc: 'Flowers open where you walk, for 20 seconds',
    icon: I('<path d="M12 15h16l5 14a6 6 0 01-6 8H13a6 6 0 01-6-8z" fill="#8a6aa0"/><path d="M11 13h18v4H11z" fill="#e8dcc0"/><circle cx="14" cy="9" r="4" fill="#e8c04a"/><circle cx="21" cy="6" r="4" fill="#d878a8"/><circle cx="27" cy="10" r="4" fill="#f2f0e8"/>') },
  buoy: { name: 'Glass Buoy', at: 'use', desc: 'Leave it on the water: the map shows it, and it glows at night',
    icon: I('<circle cx="20" cy="20" r="12" fill="#7fc4c8"/><path d="M9 15c8 4 14 4 22 0M9 25c8-4 14-4 22 0M20 8v24" stroke="#c9a36a" stroke-width="1.8" fill="none"/><circle cx="16" cy="15" r="3" fill="#e8fbfa"/><path d="M4 34c4-3 7 3 11 0s7 3 11 0 7 3 10 0" stroke="#4a9ad0" stroke-width="2" fill="none"/>') },
  sail: { name: 'Sail', at: 'on', sail: 9, desc: 'Your raft goes 9 m a second, not 6.2',
    icon: I('<path d="M19 4h2v28h-2z" fill="#6a4426"/><path d="M22 6c9 5 12 13 12 20H22z" fill="#f4efe2"/><path d="M18 9C11 13 8 19 7 26h11z" fill="#2c6a8a"/><path d="M6 32h28l-4 5H10z" fill="#8a5a32"/>') },
  scooter: { name: 'Quick Scooter', at: 'on', call: 0.6, desc: 'Your scooter comes in 0.6 seconds, not 1.8',
    icon: I('<circle cx="10" cy="31" r="4.5" fill="#24262a"/><circle cx="31" cy="31" r="4.5" fill="#24262a"/><path d="M13 30h13L22 8h-6" stroke="#c84a4a" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M2 14h8M4 20h9" stroke="#9fd8d0" stroke-width="2" stroke-linecap="round"/>') },
  headlamp: { name: 'Headlamp', at: 'on', beam: 1.7, desc: 'Your ride lights the way much further at night',
    icon: I('<path d="M6 12h10a8 8 0 010 16H6z" fill="#c9a032"/><path d="M17 11a9 9 0 010 18z" fill="#fff6c8"/><path d="M26 13l9-5M27 20h10M26 27l9 5" stroke="#f2d06a" stroke-width="2.6" stroke-linecap="round"/>') },
  snowgrips: { name: 'Snow Grips', at: 'feet', desc: 'You do not slip on snowy slopes',
    icon: I('<path d="M9 8h12v14l12 4v6H9z" fill="#5a7a90"/><path d="M8 32h26" stroke="#c9d2d8" stroke-width="3"/><path d="M11 33l2 5 2-5M18 33l2 5 2-5M26 33l2 5 2-5" fill="#c9d2d8"/><path d="M9 14h12" stroke="#f4f8fc" stroke-width="2.4"/>') },
  bear: { name: 'Bear Doll', at: 'home', desc: 'It sits before your house and waves when you come home',
    icon: I('<circle cx="11" cy="9" r="4.5" fill="#a8733f"/><circle cx="29" cy="9" r="4.5" fill="#a8733f"/><circle cx="20" cy="15" r="10" fill="#b8834a"/><ellipse cx="20" cy="30" rx="10" ry="8" fill="#a8733f"/><ellipse cx="20" cy="18" rx="4.5" ry="3.5" fill="#e8d2a8"/><circle cx="16" cy="13" r="1.6" fill="#1c1612"/><circle cx="24" cy="13" r="1.6" fill="#1c1612"/><circle cx="20" cy="17" r="1.5" fill="#1c1612"/>') },
  keenaxe: { name: 'Keen Axe', at: 'on', chop: 1, desc: 'You fell a tree with one stroke',
    icon: I('<path d="M12 35L25 10" stroke="#8a5a32" stroke-width="3.6" stroke-linecap="round"/><path d="M20 6c7-3 13 0 15 7-4 3-9 4-13 2z" fill="#a8b2ba"/><path d="M35 13c-1-4-3-6-6-7" stroke="#eef4f7" stroke-width="2" fill="none"/>') },
  bench: { name: 'Log Bench', at: 'use', desc: 'A long seat to open anywhere · after half a minute you run 10% faster for 2 minutes',
    icon: I('<rect x="3" y="17" width="34" height="6" rx="3" fill="#d9b27e"/><path d="M8 23v11M32 23v11" stroke="#8a5a32" stroke-width="4"/><path d="M6 20h26" stroke="#b98652" stroke-width="1.6"/>') },
  ruincompass: { name: 'Ruin Compass', at: 'use', desc: 'It points to the nearest ruin',
    icon: I('<circle cx="20" cy="22" r="13" fill="#c9a032"/><circle cx="20" cy="22" r="10" fill="#f4efe2"/><path d="M20 13l3 9h-6z" fill="#c84a4a"/><path d="M20 31l3-9h-6z" fill="#2a2622"/><path d="M15 9V5h10v4" stroke="#c9a032" stroke-width="2.6" fill="none"/>') },
  pocket: { name: 'Side Pocket', at: 'ever', slots: 2, desc: 'Your bag holds two more kinds of things',
    icon: I('<path d="M7 9h26v22a5 5 0 01-5 5H12a5 5 0 01-5-5z" fill="#8a7a50"/><path d="M7 9h26v8c-8 5-18 5-26 0z" fill="#6f6340"/><circle cx="20" cy="20" r="2.4" fill="#e8c26a"/><path d="M10 33h20" stroke="#c9b98f" stroke-width="1.4" stroke-dasharray="2.5 2"/>') },
  spice: { name: 'Secret Spice', at: 'on', season: 2, desc: 'What a grilled fish does for you lasts twice as long',
    icon: I('<path d="M12 14h16l2 20a3 3 0 01-3 3H13a3 3 0 01-3-3z" fill="#e8dcc0"/><path d="M11 22h18l1 12a3 3 0 01-3 3H13a3 3 0 01-3-3z" fill="#c4402c"/><path d="M12 6h16v8H12z" fill="#8a939a"/><path d="M16 9h.1M20 9h.1M24 9h.1" stroke="#2a2622" stroke-width="2.4" stroke-linecap="round"/>') },
  pickgloves: { name: 'Picking Gloves', at: 'on', pick: 2, desc: 'You gather twice as many berries, fruits and glow caps',
    icon: I('<path d="M11 37V21L8 12c0-3 3-3 4-1l2 6V8c0-3 4-3 4 0v8-11c0-3 4-3 4 0v11-8c0-3 4-3 4 0v10l3-3c2-2 5 0 3 3l-7 11v8z" fill="#7a9a4a"/><path d="M11 31h14v6H11z" fill="#c8d890"/>') },
  fireworks: { name: 'Small Fireworks', at: 'use', desc: 'Send one up · anyone near you sees it too',
    icon: I('<path d="M20 17l0-12M20 17l9-8M20 17l12 1M20 17l8 9M20 17l-9-8M20 17L8 18M20 17l-8 9" stroke="#f2b53c" stroke-width="2.4" stroke-linecap="round"/><path d="M20 17l5-10M20 17l10-4M20 17L15 7M20 17L10 13" stroke="#e0508a" stroke-width="1.8" stroke-linecap="round"/><path d="M20 20c1 6-1 10 0 17" stroke="#8a8e96" stroke-width="1.6" fill="none"/>') },
  shelf: { name: 'Story Shelf', at: 'home', desc: 'Stands before your house · a book for every story you have seen to its end',
    icon: I('<path d="M5 5h30v31H5z" fill="#6a4426"/><path d="M8 8h24v11H8zM8 22h24v11H8z" fill="#3a2616"/><path d="M9 9h4v10H9z" fill="#c84a4a"/><path d="M13 10h3v9h-3z" fill="#2aa8c8"/><path d="M17 9h4v10h-4z" fill="#e8c04a"/><path d="M9 23h3v10H9z" fill="#5fb48a"/><path d="M13 24h4v9h-4z" fill="#8a5ab0"/>') },
  rivershoes: { name: 'River Shoes', at: 'feet', river: 1.3, desc: 'By rivers and ponds you run and walk 30% faster',
    icon: I('<path d="M7 12c5 0 8-2 10-6l5 2c0 4 4 7 11 8v5H7z" fill="#2aa8c8"/><path d="M7 21h26v3H7z" fill="#f4f1e8"/><path d="M4 30c4-3 7 3 11 0s7 3 11 0 7 3 10 0M4 36c4-3 7 3 11 0s7 3 11 0 7 3 10 0" stroke="#4a9ad0" stroke-width="2" fill="none"/>') },
  treats: { name: 'Animal Treats', at: 'on', lure: 1, desc: 'Rabbits and deer come up to you, as long as you do not run',
    icon: I('<ellipse cx="20" cy="27" rx="15" ry="8" fill="#8a6432"/><circle cx="12" cy="21" r="5" fill="#d9a860"/><circle cx="21" cy="18" r="5" fill="#e8c890"/><circle cx="29" cy="22" r="5" fill="#d9a860"/><path d="M7 27c4 6 22 6 26 0" stroke="#6a4a24" stroke-width="2" fill="none"/>') },
  glowfloat: { name: 'Glow Float', at: 'on', bite: 0.8, desc: 'Fish bite 20% sooner, and the float shines at night',
    icon: I('<circle cx="20" cy="22" r="13" fill="#b8f070" opacity=".35"/><path d="M19 4h2v10h-2z" fill="#f4efe2"/><circle cx="20" cy="21" r="8" fill="#b8f070"/><path d="M12 22a8 8 0 0016 0z" fill="#f4f1e8"/><path d="M20 29v8" stroke="#2a2622" stroke-width="1.4"/>') },
  toughline: { name: 'Tough Line', at: 'on', strain: 0.65, desc: 'The line takes a third more strain when you fight a big fish',
    icon: I('<path d="M12 8h16v24H12z" fill="#2c6a8a"/><path d="M9 5h22v4H9zM9 31h22v4H9z" fill="#8a5a32"/><path d="M12 13h16M12 17h16M12 21h16M12 25h16M12 29h16" stroke="#cfe6ea" stroke-width="1.6"/><path d="M28 27c6 0 6 6 9 9" stroke="#cfe6ea" stroke-width="1.6" fill="none"/>') },
  blueember: { name: 'Blue Ember', at: 'use', desc: 'Turns your campfires blue, then green, then violet',
    icon: I('<path d="M20 3c8 8 12 14 12 21a12 12 0 01-24 0c0-5 3-9 6-12 0 4 2 5 3 5 3-4 3-9 3-14z" fill="#3a7ae0"/><path d="M20 18c4 4 6 7 6 10a6 6 0 01-12 0c0-4 4-5 6-10z" fill="#bfe4ff"/>') },
  smoke: { name: 'Smoke Ribbon', at: 'on', desc: 'A long ribbon of colored smoke follows you through the air',
    icon: I('<path d="M3 31c6-9 9 2 15-6s8 1 15-9" stroke="#e8762c" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M4 36c7-7 10 1 16-6s8 0 14-7" stroke="#d8487a" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/><path d="M26 6l12 3-9 6z" fill="#4a9ad0"/>') },
  swing: { name: 'Porch Swing', at: 'use', desc: 'Open it anywhere and rock · after a minute you run 10% faster for 4 minutes',
    icon: I('<path d="M5 36L11 5h18l6 31" stroke="#8a5a32" stroke-width="3" fill="none"/><path d="M14 6v20M26 6v20" stroke="#c9b98f" stroke-width="1.8"/><rect x="11" y="25" width="18" height="4" rx="1.5" fill="#d9b27e"/>') },
  knife: { name: 'Hunter’s Knife', at: 'on', dress: 0.4, desc: 'You dress what you shot in 1 second, not 2.6, and get one more piece of meat',
    icon: I('<path d="M6 34L22 14c5-6 10-9 14-9-1 6-5 12-11 17l-4 3z" fill="#b9c4cc"/><path d="M36 5c-5 1-9 4-13 9" stroke="#eef4f7" stroke-width="1.6" fill="none"/><path d="M4 32l5-6 5 5-5 6z" fill="#6a4426"/>') },
  blanket: { name: 'Warm Blanket', at: 'on', warm: 2, desc: 'What a rest at home or in a tent does for you lasts twice as long',
    icon: I('<path d="M5 12h26a4 4 0 014 4v18H9a4 4 0 01-4-4z" fill="#9a5a4a"/><path d="M12 12v22M20 12v22M28 12v22" stroke="#e8dcc0" stroke-width="2.4"/><path d="M5 12a4 4 0 004 4h26" stroke="#7a4236" stroke-width="2" fill="none"/>') },
  lantern: { name: 'Home Lantern', at: 'home', desc: 'Hangs before your house · at night you see its light from 3 km away',
    icon: I('<path d="M20 2v5" stroke="#2a2622" stroke-width="2"/><path d="M14 7h12v3H14zM14 31h12v3H14z" fill="#7a2a22"/><ellipse cx="20" cy="20.5" rx="11" ry="11" fill="#ffc46a"/><path d="M14 11c-4 6-4 13 0 19M20 10v21M26 11c4 6 4 13 0 19" stroke="#e0903a" stroke-width="1.5" fill="none"/>') },
  flippers: { name: 'Flippers', at: 'on', swim: 1.3, desc: 'You swim 30% faster',
    icon: I('<path d="M9 5h7l2 9 1 21c-5 3-11 3-15 0L8 14z" fill="#2aa8c8"/><path d="M24 5h7l1 9 4 21c-4 3-10 3-15 0l1-21z" fill="#1e86a8"/><path d="M11 17l-2 17M14 17l1 17M26 17l-1 17M29 17l3 17" stroke="#bfeef8" stroke-width="1.4"/>') },
  sandshoes: { name: 'Sand Shoes', at: 'feet', sand: 1.3, desc: 'On beaches and in the desert you run and walk 30% faster',
    icon: I('<ellipse cx="20" cy="20" rx="10" ry="15" fill="#e0c078"/><path d="M12 13h16M11 19h18M12 25h16M16 6v28M24 6v28" stroke="#a8843c" stroke-width="1.5"/><path d="M12 18c4-5 12-5 16 0" stroke="#c84a4a" stroke-width="3" fill="none"/>') },
  bogboots: { name: 'Bog Boots', at: 'feet', bog: 1, desc: 'A swamp does not slow you down',
    icon: I('<path d="M11 4h12v20l10 4v7H11z" fill="#5a6a3a"/><path d="M11 4h12v4H11z" fill="#8a9a5a"/><path d="M9 34h26v3H9z" fill="#3a3a2a"/><path d="M5 38c5-3 8 2 13 0" stroke="#6a5a3a" stroke-width="2" fill="none"/>') },
  gramophone: { name: 'Gramophone', at: 'home', desc: 'Stands before your house · the radio plays when you come near',
    icon: I('<path d="M21 22L8 12c-3-5 4-11 11-7 5 3 6 8 4 17z" fill="#c9a032"/><ellipse cx="13" cy="9" rx="7" ry="5" transform="rotate(35 13 9)" fill="#7a5a20"/><path d="M9 25h24v10H9z" fill="#6a4426"/><ellipse cx="21" cy="25" rx="10" ry="2.6" fill="#1c1e20"/>') },
  goatshoes: { name: 'Goat Shoes', at: 'feet', goat: 1, desc: 'You walk up steeper rock without slipping',
    icon: I('<path d="M3 37L18 9l7 11 4-5 9 22z" fill="#8a8681"/><path d="M10 17h7v6l7 2v4H10z" fill="#6a4426"/><path d="M10 29h6v3h-6zM19 29h5v3h-5z" fill="#2a2622"/><path d="M12 13c-3-3-2-7 1-8M16 13c3-3 3-6 1-8" stroke="#d9c8a0" stroke-width="2" fill="none"/>') },
  feathershoes: { name: 'Feather Shoes', at: 'feet', soft: 1, desc: 'However far you fall, you land lightly and never have to slow down',
    icon: I('<path d="M8 24c5 0 8-3 10-8l5 2c0 5 4 8 11 9v5H8z" fill="#e8ecf2"/><path d="M9 20C3 15 3 9 5 4c5 3 9 7 9 13z" fill="#bcd4ea"/><path d="M12 19C10 13 8 9 5 4" stroke="#fff" stroke-width="1.3" fill="none"/><path d="M8 32h26" stroke="#9ab4cc" stroke-width="2"/>') },
  bearcoat: { name: 'Bearhide Coat', at: 'body', bear: 0.7, desc: 'Bears hurt you 30% less and cannot knock you back',
    icon: I('<path d="M12 6l5 3h6l5-3 6 9-5 4v17H11V19l-5-4z" fill="#5a3a24"/><path d="M12 6l8 9 8-9-5 3h-6z" fill="#8a6440"/><path d="M20 15v21" stroke="#2f1d10" stroke-width="1.8"/><path d="M14 22l1 3M26 24l-1 3M14 30l1 3M26 31l-1 2" stroke="#7a5538" stroke-width="1.6"/>') },
  bigpot: { name: 'Big Pot', at: 'on', share: 1, desc: 'What you cook feeds everyone near you too, and gives you 20 more health',
    icon: I('<path d="M6 15h28l-3 18a4 4 0 01-4 3H13a4 4 0 01-4-3z" fill="#3a3e42"/><ellipse cx="20" cy="15" rx="15" ry="4" fill="#f0e8d4"/><path d="M3 18h4M33 18h4" stroke="#3a3e42" stroke-width="3" stroke-linecap="round"/><path d="M14 10c-2-3 2-4 0-7M21 9c-2-3 2-4 0-7M27 10c-2-3 2-4 0-7" stroke="#c9d2d8" stroke-width="1.8" fill="none"/>') },
  lighttent: { name: 'Light Tent', at: 'on', tent: 1, desc: 'You pitch your tent without the 8 wood',
    icon: I('<path d="M20 6L37 34H3z" fill="#e8762c"/><path d="M20 6l6 28H14z" fill="#7a3a16"/><path d="M20 6L10 34H3z" fill="#f29a55"/><path d="M20 6V2" stroke="#2a2622" stroke-width="1.8"/>') },
  hammock: { name: 'Travel Hammock', at: 'use', desc: 'Open it anywhere and lie down · after half a minute you run 10% faster for 3 minutes',
    icon: I('<path d="M4 4v32M36 4v32" stroke="#6a4426" stroke-width="3.4" stroke-linecap="round"/><path d="M5 12c5 14 25 14 30 0-4 20-26 20-30 0z" fill="#4a9ad0"/><path d="M8 18c6 9 18 9 24 0" stroke="#f4f1e8" stroke-width="2" fill="none"/>') },
};
/** the animal masks, in the order they come: one for each of the first five stories you see to their end (folk.js) */
export const MASKS = Object.keys(REWARDS).filter((k) => REWARDS[k].beast);
export const WORN = new Set(['feet', 'body', 'charm', 'face']);
/** how long to rest on what you open out of the bag, and what it does: s sat, s of being 10% quicker */
export const RESTS = { chair: [60, 120], bench: [30, 120], swing: [60, 240], hammock: [30, 180] };
/** the campfire's colors a Blue Ember goes through */
export const HUES = ['', 'blue', 'green', 'violet'];

/** what is in the save, cleaned: { done: { beat: 1 }, own: { id: 1 }, on: { id: 1 | 0 }, seen: { beat: 1 }, set: { hue, buoy: [x, z], now: the story under way (ladder.js) } } */
export function cleanFolk(v) {
  const o = { done: {}, own: {}, on: {}, seen: {} };
  if (!v || typeof v !== 'object') return o;
  for (const k of ['done', 'seen']) if (v[k] && typeof v[k] === 'object') for (const id of Object.keys(v[k]).slice(0, 900)) if (/^[a-z0-9]{2,12}$/.test(id) && v[k][id]) o[k][id] = 1;
  for (const id of Object.keys(REWARDS)) { if (v.own && v.own[id]) { o.own[id] = 1; o.on[id] = v.on && v.on[id] === 0 ? 0 : 1; } }
  const s = v.set, set = {}; // (what a thing of theirs is set to)
  if (s && typeof s === 'object') { if (HUES.indexOf(s.hue) > 0) set.hue = s.hue; if (Array.isArray(s.buoy) && s.buoy.length === 2 && s.buoy.every((n) => Number.isFinite(n) && Math.abs(n) < 1e6)) set.buoy = s.buoy.map((n) => Math.round(n * 10) / 10); if (Number.isInteger(s.now) && s.now > 0 && s.now < 1000) set.now = s.now; }
  if (Object.keys(set).length) o.set = set;
  return o;
}
/** two devices' of one account: what was heard and won on either; what is worn as the later one (b) has it */
export function joinFolk(a, b) {
  if (!a || !b) return a || b || undefined;
  const A = cleanFolk(a), B = cleanFolk(b);
  const set = { ...A.set, ...B.set };
  return { done: { ...A.done, ...B.done }, own: { ...A.own, ...B.own }, on: { ...A.on, ...B.on }, seen: { ...A.seen, ...B.seen }, ...(Object.keys(set).length ? { set } : {}) };
}

const USE = { chair: 'Double-tap to sit down on it', bench: 'Double-tap to sit down on it', swing: 'Double-tap to sit down on it', hammock: 'Double-tap to lie down in it', fireworks: 'Double-tap to send one up', buoy: 'Double-tap to leave it on the water', ruincompass: 'Double-tap to take it out', blueember: 'Double-tap to change the color' };

export function createRewards(progress, { onChange = () => {}, onUse = () => {} } = {}) {
  /** the folk's page of the save (made when it is first written to) */
  const read = () => (progress.state.craft && progress.state.craft.folk) || null;
  const write = () => { if (!progress.state.craft) progress.state.craft = {}; const c = progress.state.craft; if (!c.folk || !c.folk.done || !c.folk.own || !c.folk.on || !c.folk.seen) c.folk = cleanFolk(c.folk); return c.folk; };
  const own = (id) => !!(read() && read().own && read().own[id]);
  const on = (id) => own(id) && read().on[id] !== 0;
  const best = (k, none) => { let v = none; for (const id in REWARDS) if (REWARDS[id][k] !== undefined && on(id)) v = REWARDS[id][k]; return v; };
  function wear(id, yes) {
    const f = write(), R = REWARDS[id]; if (!R || !f.own[id]) return;
    if (yes && WORN.has(R.at)) for (const o in REWARDS) if (o !== id && REWARDS[o].at === R.at && f.own[o]) f.on[o] = 0; // (one to a place)
    f.on[id] = yes ? 1 : 0; progress.touch(); onChange(id);
  }
  return {
    own, on, wear,
    get done() { const f = read(); return (f && f.done) || {}; }, get seen() { const f = read(); return (f && f.seen) || {}; },
    mark(id) { write().done[id] = 1; progress.touch(); }, unmark(id) { delete write().done[id]; progress.touch(); }, get now() { const f = read(); return (f && f.set && f.set.now) || 0; }, see(id) { if (!(read() && read().seen && read().seen[id])) { write().seen[id] = 1; progress.touch(); } },
    /** yours now, and on at once */
    give(id) { const f = write(); if (!REWARDS[id] || f.own[id]) return false; f.own[id] = 1; wear(id, true); return true; },
    /** yours now, but left in the bag */
    keep(id) { const f = write(); if (!REWARDS[id] || f.own[id]) return false; f.own[id] = 1; f.on[id] = 0; progress.touch(); onChange(id); return true; },
    /** the numbers the game asks for (each what it is with nothing owned) */
    /** pace: at: { river, sand }: by a river or a lake, on sand (each only where its shoes are worn) */
    pace: (boots, at = {}) => Math.max(boots, best('pace', 1), at.river ? best('river', 1) : 1, at.sand ? best('sand', 1) : 1), jump: () => best('jump', 0), hurt: () => best('hurt', 1), breath: () => best('breath', 0), sight: () => best('sight', 0), lamp: () => best('lamp', 1),
    burn: (mins) => best('fire', mins), bigFire: () => on('log'),
    /** any of the others, by its name: what it is worth now, or `none` */
    value: best,
    get hue() { const f = read(); return (own('blueember') && f.set && f.set.hue) || ''; },
    get buoy() { const f = read(); return (own('buoy') && f.set && f.set.buoy) || null; },
    set(k, v) { const f = write(); f.set = { ...f.set, [k]: v }; if (!v) delete f.set[k]; progress.touch(); onChange(k); },
    /** a thing whose giver has been heard out but that is not here (an older version of the game lost it): yours again */
    heal(gives) { let n = 0; const d = (read() && read().done) || {}; for (const [beat, id] of gives) if (d[beat] && REWARDS[id] && !own(id)) { const f = write(); f.own[id] = 1; f.on[id] = WORN.has(REWARDS[id].at) ? 0 : 1; n++; } if (n) progress.touch(); return n; },
    /** its rows for the bag (inventory.js gear) */
    list() {
      return Object.keys(REWARDS).filter(own).map((id) => { const R = REWARDS[id];
        return { id: 'folk:' + id, on: R.at === 'ever' || (R.at !== 'use' && on(id)), name: R.name, desc: R.desc, icon: R.icon, use: R.at === 'ever' ? '' : R.at === 'use' ? (USE[id] || 'Double-tap to use it') : R.at === 'home' ? (on(id) ? 'Out by your house · double-tap to put it away' : 'Double-tap to put it out by your house') : on(id) ? (WORN.has(R.at) ? 'Worn · double-tap to take it off' : 'In use · double-tap to put it away') : WORN.has(R.at) ? 'Double-tap to put it on' : 'Double-tap to use it' }; });
    },
    /** a double tap on its row */
    tap(id) {
      id = id.slice(5); const R = REWARDS[id]; if (!R || !own(id)) return;
      if (R.at === 'ever') return; if (R.at === 'use') { onUse(id); return; }
      const yes = !on(id); wear(id, yes);
      progress.toast('Gear', tt(R.name), tt(yes ? R.desc : WORN.has(R.at) ? 'Taken off' : 'Stowed in your bag'));
    },
  };
}
