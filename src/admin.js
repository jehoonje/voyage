// Who runs the game: the accounts that get what only the team should have (for now, running twice as fast on
// foot). An account id is its Supabase user id. Guests and every other account play as usual.
// This only changes this player's own game: it is not a lock on any data.
export const ADMIN_UIDS = Object.freeze(['2da9dde7-24d6-4c1e-b9a2-3aeafdeb5d66']);
/** how much faster the team runs on foot (walking, swimming and riding stay as they are) */
export const ADMIN_RUN = 2;

/** is this signed-in account one of the team? (null / a guest: no) */
export function isAdmin(uid) {
  return typeof uid === 'string' && ADMIN_UIDS.includes(uid.toLowerCase());
}

/** P.runPace: the run perks from the land you've found, doubled for the team while on foot (not in the water) */
export function runPaceFor(uid, perkRun = 1, swimming = false) {
  return perkRun * (isAdmin(uid) && !swimming ? ADMIN_RUN : 1);
}
