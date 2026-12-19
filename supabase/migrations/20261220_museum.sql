-- The museum by the first meeting camp (src/museum.js). Two things are kept for everyone:
--   museum_records  the biggest fish of each kind and the biggest of each sea creature dressed after the harpoon
--                   (whoever brings a bigger one takes its place), and the first of each relic out of the ruins
--                   (the first to give it keeps the place); each with the giver's name
--   museum_letters  letters out of message bottles, given to be hung on the back wall (the newest are shown)
-- The apps before this one never read them.
create table if not exists public.museum_records (
  key text primary key check (key ~ '^(fish|sea|relic):[a-z]{2,16}$'),
  kind text not null check (kind in ('fish', 'sea', 'relic')),
  size real not null default 0 check (size >= 0 and size < 200),
  given_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  given_name text not null check (char_length(given_name) between 1 and 24),
  given_at timestamptz not null default now(),
  constraint museum_records_kind check (split_part(key, ':', 1) = kind),
  constraint museum_records_name_clean check (public.text_is_clean(given_name))
);

alter table public.museum_records enable row level security;
create policy "anyone sees the museum" on public.museum_records for select to anon, authenticated using (true);
create policy "give to the museum" on public.museum_records for insert to authenticated with check ((select auth.uid()) = given_by);
-- (a bigger one takes a record's place; the trigger below turns down anything else)
create policy "beat a record" on public.museum_records for update to authenticated using (kind <> 'relic') with check ((select auth.uid()) = given_by);

-- the biggest each kind can be (fishing.js SPECIES cm, seaLife.js SEA_SPECIES len): nothing past it is taken
create or replace function public.museum_most(k text)
returns real language sql immutable set search_path = '' as $$
  select case k
    when 'fish:minnow' then 22 when 'fish:clown' then 14 when 'fish:tang' then 30 when 'fish:snapper' then 70
    when 'fish:sunfish' then 45 when 'fish:piranha' then 30 when 'fish:frostchar' then 60 when 'fish:goldcarp' then 90
    when 'fish:moonfin' then 80 when 'fish:stormeel' then 120
    when 'sea:shark' then 3.3 when 'sea:ray' then 2.3 when 'sea:octopus' then 1.1 when 'sea:squid' then 0.65
    when 'sea:moray' then 1.6 when 'sea:lobster' then 0.75 when 'sea:hermitcrab' then 0.6 when 'sea:anglerfish' then 1.0
    when 'relic:amphora' then 0 when 'relic:coins' then 0 when 'relic:tablet' then 0 when 'relic:flute' then 0
    when 'relic:mirror' then 0 when 'relic:dagger' then 0 when 'relic:jade' then 0 when 'relic:idol' then 0
    when 'relic:chalice' then 0 when 'relic:astrolabe' then 0 when 'relic:mask' then 0 when 'relic:crown' then 0
    else -1 end::real
$$;

-- who gave it and when are the server's to say; a record only for something bigger; a relic's place is the first
-- giver's for good; at most 40 gifts a player an hour
create or replace function public.museum_records_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare most real := public.museum_most(new.key);
begin
  if most < 0 then raise exception 'not something the museum shows' using errcode = 'P0001'; end if;
  if new.kind = 'relic' then new.size := 0;
  elsif new.size <= 0 or new.size > most + 0.001 then raise exception 'not a size this can be' using errcode = 'P0001';
  end if;
  new.given_by := auth.uid();
  new.given_at := now();
  if tg_op = 'UPDATE' then
    new.key := old.key; new.kind := old.kind;
    if old.kind = 'relic' then raise exception 'the museum has this one already' using errcode = 'P0001'; end if;
    if new.size <= old.size then raise exception 'not bigger than the record' using errcode = 'P0001'; end if;
  end if;
  if (select count(*) from public.museum_records where given_by = new.given_by and given_at > now() - interval '1 hour') >= 40 then
    raise exception 'too many gifts, slow down' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.museum_records_guard() from public, anon, authenticated;
create trigger museum_records_guard before insert or update on public.museum_records for each row execute function public.museum_records_guard();

create table if not exists public.museum_letters (
  id bigint generated always as identity primary key,
  given_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  given_name text not null check (char_length(given_name) between 1 and 24),
  from_name text not null check (char_length(from_name) between 1 and 24),
  note text not null check (char_length(note) between 1 and 400),
  given_at timestamptz not null default now(),
  constraint museum_letters_clean check (public.text_is_clean(given_name) and public.text_is_clean(from_name) and public.text_is_clean(note))
);
create index if not exists museum_letters_at on public.museum_letters (given_at desc);

alter table public.museum_letters enable row level security;
create policy "anyone reads the museum's letters" on public.museum_letters for select to anon, authenticated using (true);
create policy "give a letter" on public.museum_letters for insert to authenticated with check ((select auth.uid()) = given_by);
create policy "take your letter back" on public.museum_letters for delete to authenticated using ((select auth.uid()) = given_by);

create or replace function public.museum_letters_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.given_by := auth.uid();
  new.given_at := now();
  if (select count(*) from public.museum_letters where given_by = new.given_by and given_at > now() - interval '1 hour') >= 6 then
    raise exception 'too many letters, slow down' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.museum_letters_guard() from public, anon, authenticated;
create trigger museum_letters_guard before insert on public.museum_letters for each row execute function public.museum_letters_guard();
