-- A note is read by opening its bottle (claim_bottle, claim_bottle2) and no other way. Whoever asked the server directly could
-- read the words of every bottle still waiting. The game has only ever asked for the columns below, in every version of it.
revoke select on public.bottles from anon, authenticated;
grant select (id, created_at, owner, owner_name, x, z, opened_at) on public.bottles to anon, authenticated;
