-- A save may come to 4 MB (it was 2). The map of someone who has walked a very long way fills 2 MB by itself, and then the
-- whole save is turned away: level, things and all. The game packs such a map now (src/cellPack.js), but only the apps built
-- since then do; an older one writes it in full. Raising the limit lets those in too, and touches nothing already saved.
alter table public.saves
  drop constraint if exists saves_size,
  add constraint saves_size check (pg_column_size(progress) < 4000000);
