-- Homes: a log house and an igloo, one of each a player at most, where they were built. Everyone sees every home (so
-- a plot can't be built on twice, and a home stays there when its owner is away); only the owner builds, changes or
-- takes down their own. The house rises in tiers (1–3) of steps (0–5); an igloo's blocks are a few hex digits (one bit
-- a block, iglooShape.js), and done once its builder calls it finished.
create table if not exists public.homes (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('house', 'igloo')),
  owner_name text not null check (char_length(owner_name) between 1 and 24),
  x real not null check (abs(x) < 1e6),
  z real not null check (abs(z) < 1e6),
  face real not null default 0 check (abs(face) < 100),
  tier smallint not null default 1 check (tier between 1 and 3),
  stage smallint not null default 0 check (stage between 0 and 5),
  shape text not null default '0' check (shape ~ '^[0-9a-f]{1,32}$'),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint homes_one_each unique (owner, kind),
  constraint homes_name_clean check (public.text_is_clean(owner_name))
);
create index if not exists homes_xz on public.homes (x, z);

alter table public.homes enable row level security;
create policy "anyone sees homes" on public.homes for select to anon, authenticated using (true);
create policy "build your own home" on public.homes for insert to authenticated with check ((select auth.uid()) = owner);
create policy "work on your own home" on public.homes for update to authenticated
  using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
create policy "take down your own home" on public.homes for delete to authenticated using ((select auth.uid()) = owner);

-- a plot may not overlap another home (a house keeps 7.2 m round it, an igloo 3.6 m, and half a metre between two);
-- whose it is and what it is never change; moving it (a home built again somewhere else) is checked as a new one
create or replace function public.homes_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r real := case new.kind when 'house' then 7.2 else 3.6 end;
begin
  if tg_op = 'UPDATE' then
    new.owner := old.owner; new.kind := old.kind; new.created_at := old.created_at;
    new.updated_at := now();
    if new.x = old.x and new.z = old.z then return new; end if;
  else
    new.created_at := now(); new.updated_at := now();
  end if;
  if exists (
    select 1 from public.homes h
    where h.x between new.x - 15 and new.x + 15 and h.z between new.z - 15 and new.z + 15
      and not (h.owner = new.owner and h.kind = new.kind)  -- (this one itself, as it was)
      and sqrt((h.x - new.x) ^ 2 + (h.z - new.z) ^ 2) < r + (case h.kind when 'house' then 7.2 else 3.6 end) + 0.5
  ) then
    raise exception 'another home is too close' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.homes_guard() from public, anon, authenticated;
create trigger homes_guard before insert or update on public.homes for each row execute function public.homes_guard();
