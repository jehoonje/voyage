// The treasures (보물) the Book of the Listeners leads to: twelve small creatures the ones who lived here could not take
// along, and hid. Only the list of them: where each is (src/treasures.js builds and hides them), what it is called, and
// the riddle that leads to it (a page of the book, saga.js), in the book's order. The same for everyone, always.
//
//   x, z       where its hiding place stands; face: which way that looks (rad: 0 +z, south; +x is east)
//   hide       what it is hidden in (treasures.glb hide_<id>), its real size
//   at, turn   where in it the treasure sits (m, in the hiding place's own frame) and how it is turned there
//   size       how tall it stands there (m); clear: how far round nothing grows (m)
//   sink       m the hiding place is let into the ground
//
// The riddle's {place} is the name of that stretch of country as the map has it (regionNames.js).
export const TREASURES = {
  pearl: { name: 'Yawning pearl', blurb: 'Sit next to it and you\'ll yawn too', hide: 'clam', x: 419, z: 364, face: 2.6, at: [0, 0.27, 0], turn: 0, size: 0.4, clear: 2.4, sink: 0.05,
    title: 'Something With Its Mouth Open', riddle: 'It sits all day with its mouth open, and shuts it when somebody comes. It has no teeth, but it goes through the motions.\n\nFrom the square with the museum, the sea to the north-east, some four hundred steps out. Look for the biggest mouth among the corals. There is a yawn in it.' },
  hedgehog: { name: 'Hedgehog in a mushroom cap', blurb: 'It only takes the cap off to say hello', hide: 'stump', x: -264, z: 361, face: 1.2, at: [0, 0.02, 0.44], turn: 0, size: 0.38, clear: 2.6, sink: 0.04,
    title: 'The Tree That Became a Chair', riddle: 'It used to hold up the sky. Now it is somewhere to sit. Little roofs have gathered round it in a ring, waiting for a story.\n\nNorth-west of the square, in {place}. Whoever lives there is all prickles, but knows when to take off a hat.' },
  bunny: { name: 'Snow bunny in mittens', blurb: 'Its paws were never cold. It just liked the mittens', hide: 'snowman', x: -416, z: -405, face: 2.4, at: [0, 0.03, -0.86], turn: Math.PI, size: 0.46, clear: 2.2, sink: 0.06,
    title: 'He Lost His Nose', riddle: 'He was born in winter and winter is all he knows. He has lost his nose, and since there is nothing here to smell he hasn\'t gone looking.\n\nNorth-west of the square, where the snow never goes: {place}. Look at what he is hiding behind his back.' },
  octopus: { name: 'Captain Octopus, aged three', blurb: 'Can row with four oars at once', hide: 'wreck', x: -996, z: -340, face: -1.9, at: [-0.35, 0.27, 0], turn: 0.4, size: 0.5, clear: 3.2, sink: 0.12,
    title: 'The Boat That Liked It Down There', riddle: 'It was built to go on top of the water. It seems to have liked it better underneath. The captain is three years old and has eight arms.\n\nOff to the north-west there is a sea with a whale in its name. Down there, where the sand is flat.' },
  fennec: { name: 'Napping fennec', blurb: 'Only the ears are awake', hide: 'ribs', x: -1211, z: 39, face: 0.5, at: [-0.4, 0.04, 0], turn: 0.5, size: 0.42, clear: 7.5, sink: 0.05,
    title: 'What the Sea Left Behind', riddle: 'When the sea went away, one of them couldn\'t follow. Its ribs are pillars now and the wind is the roof. The lodger has very large ears and takes very long naps.\n\nWest of the square, in {place}. Look for a whale lying on its belly in the sand.' },
  lamb: { name: 'Lamb that grazed on cloud', blurb: 'Pick it up and you rise a little', hide: 'cairn', x: 1746, z: -517, face: 0.8, at: [0.78, 0.02, 0.42], turn: 0.3, size: 0.5, clear: 3, sink: 0.05,
    title: 'One Stone Each', riddle: 'Everybody who came by put a stone on it. Even the stones have forgotten who was first. Next to it somebody small is grazing on the clouds, and turning into what she eats.\n\nNorth-east of the square there is high country that sounds as if it would answer back. The very top of it.' },
  droplet: { name: 'Shy droplet', blurb: 'Look at it and it gets rounder', hide: 'shelf', x: -3511.2, z: 2138.7, face: 2.383, at: [0.05, 0.19, 0.3], turn: 0, size: 0.42, clear: 0, sink: 0, y: 0.02,
    title: 'A Door Made of Water', riddle: 'There is a house whose door is water. It has never once been shut, and never been open either. The only way in is to get wet.\n\nFour kilometres from the square, toward where the sun goes down. When you can hear water falling, look at the back of it. Someone is in there with both hands over her face.' },
  bell: { name: 'Hiccuping bell', blurb: 'Give it a fright and it stops', hide: 'seabell', x: 2112, z: 1687, face: 0.4, at: [0, 0.14, 0.42], turn: 0, size: 0.46, clear: 3, sink: 0.05,
    title: 'A Wood With No Trees', riddle: 'It is a wood, but not of trees. There is wind in it, but the wind is wet. On the floor of that wood lies a bell that has lost its tower. Whenever it means to ring, a hiccup comes out first.\n\nSouth-east of the square, down in {place}.' },
  frog: { name: 'Frog under an umbrella', blurb: 'Folds the umbrella when it rains', hide: 'log', x: 1256, z: 6624, face: 0.9, at: [1.28, 0.0, 0], turn: Math.PI / 2, size: 0.5, clear: 3, sink: 0.1,
    title: 'Hollow Things Last', riddle: 'There is a tree that lived long because it was hollow. The solid ones fell first. It has a lodger now, who puts up an umbrella on days without rain.\n\nSix kilometres the way the ring climbs, in {place}. Go slowly where the ground takes hold of your feet.' },
  crab: { name: 'Hermit crab in a teacup', blurb: 'Takes the teacup along when it moves', hide: 'head', x: 3736, z: 815, face: 2.2, at: [1.62, 0.1, 0.72], turn: 0.4, size: 0.5, clear: 4, sink: 0.1,
    title: 'The One Who Only Listens', riddle: 'A face nobody remembers carving is lying under the sea. Its eyes have been shut for a thousand years, but it isn\'t asleep. It is listening. By one ear somebody has moved in with a teacup, so speak up on that side.\n\nFrom the square toward where the sun comes up, on the floor of {place}.' },
  star: { name: 'Baby star in a blanket', blurb: 'Talks in its sleep when the light is out', hide: 'salt', x: 9160, z: -3800, face: 0.3, at: [0, 0.3, 0], turn: 0, size: 0.55, clear: 0, sink: 0.02,
    title: 'Up and Down Are the Same Here', riddle: 'A place where the floor is the sky and the sky is the floor. A star got them mixed up and came down on the wrong one. It doesn\'t know the way back, so it is waiting under a blanket.\n\nVery far to the east, the white ground the sea left last. Stand where every edge of it looks equally far off.' },
  whale: { name: 'Little whale who minds the house', blurb: 'Asks how your day was', hide: 'hut', x: 0, z: 0, face: 0, at: [0, 0.06, 0.34], turn: 0, size: 0.5, clear: 2, sink: 0.03, behindMuseum: true,
    title: 'Somebody Has to Leave a Light On', riddle: 'The ones who were going far worried about the house standing empty. Somebody ought to stay and keep a light on. The smallest of them put up a hand. Not having a hand, a fin.\n\nThe twelfth is not far. There is a big house where people keep what they have found. Nobody ever walks round the back of it.' },
};
export const TREASURE_IDS = Object.keys(TREASURES);
/** what you have found, from a save, cleaned (unknown ids dropped) */
export const sanitizeFinds = (...lists) => {
  const out = new Set();
  for (const l of lists) if (Array.isArray(l)) for (const k of l) { const id = String(k).replace(/^relic:/, ''); if (TREASURES[id]) out.add(id); }
  return out;
};
