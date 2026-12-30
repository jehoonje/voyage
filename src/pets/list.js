// The treasures one can take along (데리고 다니는 보물 친구): of the twelve hidden ones (treasureList.js), those that have been
// sculpted to move (tools/pets.blend.py). A key here is a treasure's id; adding one takes its body (a file, a way of moving) and its two lines.
//
//   file    its model, fetched only once it is wanted
//   how     'walk' (walker.js), 'hop' (hopper.js) or 'swim' (swimmer.js: it stays in the water, and comes to whoever is at the water's edge: shore.js)
//   size    how many times as big as it was sculpted (1)
//   tall    m, for the camera and the shadow; nap: s of standing still after which it lies down (0: never)
//   desc    what it is like to have along; use: said on its row in the bag when it is left at home
const I = (d) => `<svg viewBox="0 0 40 40" aria-hidden="true">${d}</svg>`;
export const PETS = {
  fennec: { file: 'assets/models/pet-fennec.glb', how: 'walk', tall: 0.68, nap: 4.5, desc: 'Trots after you · stand still and it curls up for a nap',
    icon: I('<path d="M11 21L6 3c5 1 9 5 11 11zM29 21l5-18c-5 1-9 5-11 11z" fill="#e3b37a"/><path d="M11.500 18L8.500 7c2.500 1.500 4.500 4 5.500 7.500zM28.500 18l3-11c-2.500 1.500-4.500 4-5.500 7.500z" fill="#f2c9b4"/><path d="M20 12c8 0 12 5 12 11 0 7-6 12-12 13-6-1-12-6-12-13 0-6 4-11 12-11z" fill="#e3b37a"/><path d="M9 26c4-1 8 0 11 3 3-3 7-4 11-3-1 6-6 9-11 10-5-1-10-4-11-10z" fill="#f8ecd6"/><circle cx="14" cy="23" r="2" fill="#2b2430"/><circle cx="26" cy="23" r="2" fill="#2b2430"/><path d="M18 29h4l-2 2.500z" fill="#2b2430"/>') },
  frog: { file: 'assets/models/pet-frog.glb', how: 'hop', tall: 0.6, nap: 0, desc: 'Hops after you · folds its umbrella when it rains',
    icon: I('<path d="M3 13C6 4 13 2 20 2s14 2 17 11c-3-2-5-2-8 0-3-2-6-2-9 0-3-2-6-2-9 0-3-2-5-2-8 0z" fill="#4f8a4a"/><path d="M29 12v19" stroke="#6d8f45" stroke-width="2"/><circle cx="12" cy="19" r="4" fill="#86b45a"/><circle cx="24" cy="19" r="4" fill="#86b45a"/><path d="M18 19c8 0 12 4 12 9s-5 9-12 9-12-4-12-9 4-9 12-9z" fill="#86b45a"/><path d="M10 31c5 3 11 3 16 0-1 4-4 6-8 6s-7-2-8-6z" fill="#e9ecc2"/><circle cx="12" cy="19" r="2" fill="#2b2430"/><circle cx="24" cy="19" r="2" fill="#2b2430"/><path d="M12 28c4 3 8 3 12 0" stroke="#2b2430" stroke-width="1.4" fill="none" stroke-linecap="round"/>') },
  whale: { file: 'assets/models/pet-whale.glb', how: 'swim', tall: 1, size: 1.25, nap: 0, desc: 'Lives in the water · go to the water\'s edge and it swims in from far off',
    icon: I('<path d="M17 4h8v3h-8z" fill="#8a5a3a"/><path d="M18 7h6v6h-6z" fill="#ffe7a0"/><path d="M4 23c0-7 7-11 16-11 8 0 12 4 13 9 2 0 3-2 3-5 2 1 3 4 2 7-1 6-7 11-17 11C10 34 4 30 4 23z" fill="#5f86ae"/><path d="M5 26c6 3 15 3 24-1-1 6-5 9-11 9-7 0-12-3-13-8z" fill="#f0ece2"/><circle cx="12" cy="22" r="1.800" fill="#2b2430"/><path d="M3 38c4-3 7 2 11 0s7 2 11 0 7 2 11 0" stroke="#4a9ad0" stroke-width="2" fill="none"/>') },
};
export const PET_IDS = Object.keys(PETS);
/** the one chosen, out of a save: only one that can be taken along, and that has been found */
export const chosenPet = (v, found) => (typeof v === 'string' && Object.hasOwn(PETS, v) && found.has(v) ? v : null);
