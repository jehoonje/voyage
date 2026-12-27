-- "First found by" on the ground that has a name of its own: the autumn walks, the blossom hills, the great falls, the
-- sky lenses. There the game's region key carries that name as a fourth part ("rx,rz,biome,Maple forest"), which the
-- format check and the 24 letters allowed both turned away, so nobody was ever noted as the first there. The key may end
-- in such a name now: letters, spaces and hyphens, 40 at most. Every key already kept passes as it did, and the apps
-- already out send this very key, so they are put right too.
alter table public.region_firsts
  drop constraint if exists region_firsts_region_check,
  drop constraint if exists region_firsts_region_format,
  add constraint region_firsts_region_check check (char_length(region) <= 72),
  add constraint region_firsts_region_format check (region ~ '^-?[0-9]{1,5},-?[0-9]{1,5},[a-z]{2,12}(,[A-Z][A-Za-z -]{1,39})?$');
