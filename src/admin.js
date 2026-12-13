// Who runs the game: the accounts that see what only the team should see (for now, how many explorers are online,
// on the map). An account id is its Supabase user id. Guests and every other account see none of it.
// This only decides what the screen shows: it is not a lock on any data.
export const ADMIN_UIDS = Object.freeze(['2da9dde7-24d6-4c1e-b9a2-3aeafdeb5d66']);

/** is this signed-in account one of the team? (null / a guest: no) */
export function isAdmin(uid) {
  return typeof uid === 'string' && ADMIN_UIDS.includes(uid.toLowerCase());
}
