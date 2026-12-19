-- Beacons (src/beacons.js): stone braziers on the high ground. One lit burns a day for everyone, with the name of
-- whoever lit it; once it has gone out, anyone may light it again. A beacon's place comes from the terrain alone
-- (its grid cell is its key), so the row is only who lit it and when. The apps before this one never read it.
create table if not exists public.beacons (
  key text primary key check (key ~ '^-?[0-9]{1,4},-?[0-9]{1,4}$'),
  x real not null check (abs(x) < 1e6),
  z real not null check (abs(z) < 1e6),
  lit_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lit_name text not null check (char_length(lit_name) between 1 and 24),
  lit_at timestamptz not null default now(),
  constraint beacons_name_clean check (public.text_is_clean(lit_name))
);
create index if not exists beacons_lit_at on public.beacons (lit_at desc);

alter table public.beacons enable row level security;
create policy "anyone sees the beacons" on public.beacons for select to anon, authenticated using (true);
create policy "light a beacon" on public.beacons for insert to authenticated with check ((select auth.uid()) = lit_by);
-- (lighting one again: only once its fire has gone out)
create policy "light it again once it is out" on public.beacons for update to authenticated
  using (lit_at < now() - interval '24 hours') with check ((select auth.uid()) = lit_by);

-- who lit it and when are the server's to say; at most 30 beacons a player an hour
create or replace function public.beacons_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.lit_by := auth.uid();
  new.lit_at := now();
  if tg_op = 'UPDATE' then new.key := old.key; new.x := old.x; new.z := old.z; end if;
  if (select count(*) from public.beacons where lit_by = new.lit_by and lit_at > now() - interval '1 hour') >= 30 then
    raise exception 'too many beacons, slow down' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.beacons_guard() from public, anon, authenticated;
create trigger beacons_guard before insert or update on public.beacons for each row execute function public.beacons_guard();
