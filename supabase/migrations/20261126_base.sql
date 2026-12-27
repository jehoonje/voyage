-- What the database held before the files after this one: these tables were first made in the dashboard, so the repository
-- alone could not build it again. Written down on 27 December 2026 from the live database and its history.
--
-- ONLY FOR A NEW, EMPTY DATABASE. The live one has all of this; do not run it there.

/* ---------------------------------------------------------------- saves: one an account */
create table public.saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  progress jsonb,
  look jsonb,
  time_of_day real,
  updated_at timestamptz not null default now(),
  constraint saves_size check (pg_column_size(progress) < 2000000)
);
alter table public.saves enable row level security;
create policy "read own save" on public.saves for select to authenticated using ((select auth.uid()) = user_id);
create policy "create own save" on public.saves for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own save" on public.saves for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "delete own save" on public.saves for delete to authenticated using ((select auth.uid()) = user_id);
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger saves_touch before update on public.saves for each row execute function public.touch_updated_at();

/* ---------------------------------------------------------------- the clock everyone shares (src/clock.js) */
create or replace function public.server_now() returns double precision
language sql stable set search_path = '' as $$ select extract(epoch from now()) * 1000 $$;

/* ---------------------------------------------------------------- fires, signs, who was first (src/worlddb.js) */
/** the newest so many of an owner's stay (the trigger's argument), the older ones go */
create or replace function public.keep_newest() returns trigger
language plpgsql security definer set search_path = '' as $$
declare lim int := tg_argv[0]::int;
begin
  execute format(
    'delete from public.%I where id in (select id from public.%I where owner = $1 order by created_at desc offset %s)',
    tg_table_name, tg_table_name, lim) using new.owner;
  return null;
end $$;
revoke execute on function public.keep_newest() from public, anon, authenticated;

create table public.campfires (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  owner_name text not null check (char_length(owner_name) between 1 and 16),
  x real not null,
  y real not null,
  z real not null,
  lit_until timestamptz not null default (now() + interval '15 minutes'),
  created_at timestamptz not null default now(),
  constraint campfires_lit_cap check (lit_until <= created_at + interval '1 day')
);
create index campfires_xz on public.campfires (x, z);
create index campfires_owner on public.campfires (owner, created_at);
alter table public.campfires enable row level security;
create policy "anyone sees fires" on public.campfires for select to anon, authenticated using (true);
create policy "make own fire" on public.campfires for insert to authenticated with check ((select auth.uid()) = owner);
create policy "tend own fire" on public.campfires for update to authenticated using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
create policy "remove own fire" on public.campfires for delete to authenticated using ((select auth.uid()) = owner);
create trigger campfires_cap after insert on public.campfires for each row execute function public.keep_newest('5');

create table public.signposts (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  owner_name text not null check (char_length(owner_name) between 1 and 16),
  x real not null,
  y real not null,
  z real not null,
  face real not null default 0,
  text text not null check (char_length(text) between 1 and 40 and text !~ '[[:cntrl:]]'),
  created_at timestamptz not null default now()
);
create index signposts_xz on public.signposts (x, z);
create index signposts_owner on public.signposts (owner, created_at);
alter table public.signposts enable row level security;
create policy "anyone reads signs" on public.signposts for select to anon, authenticated using (true);
create policy "put up own sign" on public.signposts for insert to authenticated with check ((select auth.uid()) = owner);
create policy "take down own sign" on public.signposts for delete to authenticated using ((select auth.uid()) = owner);
create trigger signposts_cap after insert on public.signposts for each row execute function public.keep_newest('10');

create table public.region_firsts (
  region text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 16),
  found_at timestamptz not null default now(),
  constraint region_firsts_region_check check (char_length(region) <= 24)
);
alter table public.region_firsts enable row level security;
create policy "anyone reads firsts" on public.region_firsts for select to anon, authenticated using (true);
create policy "claim a first" on public.region_firsts for insert to authenticated with check ((select auth.uid()) = user_id);

/* ---------------------------------------------------------------- players and their friends (src/friends.js) */
create or replace function public.gen_friend_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text;
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles p where p.code = c);
  end loop;
  return c;
end $$;

create table public.profiles (
  id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 16 and name !~ '[[:cntrl:]<>]'),
  code text not null unique default public.gen_friend_code(),
  lvl int not null default 1 check (lvl between 1 and 999),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "profiles are readable by players" on public.profiles for select to authenticated using (true);
create policy "you write your own profile" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "you update your own profile" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, name, lvl, updated_at), update (name, lvl, updated_at) on public.profiles to authenticated;

create table public.friendships (
  requester uuid not null default auth.uid() references auth.users (id) on delete cascade,
  addressee uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
create unique index friendships_pair on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index friendships_addressee on public.friendships (addressee);
alter table public.friendships enable row level security;
create policy "you see your own friendships" on public.friendships for select to authenticated
  using ((select auth.uid()) in (requester, addressee));
create policy "either side can end a friendship" on public.friendships for delete to authenticated
  using ((select auth.uid()) in (requester, addressee));
revoke all on public.friendships from anon, authenticated;
grant select, delete on public.friendships to authenticated;

-- ask someone (by their friend code or their account id) to be friends; if they had already asked you, you are
-- friends at once. Returns: sent | accepted | pending | already | self | not_found | full | no_profile
create or replace function public.friend_request(target_code text default null, target_id uuid default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  other uuid;
  row_ public.friendships;
begin
  if me is null then return 'not_found'; end if;
  if not exists (select 1 from public.profiles where id = me) then return 'no_profile'; end if;
  if target_code is not null then
    select id into other from public.profiles where code = upper(trim(target_code));
  else
    select id into other from public.profiles where id = target_id;
  end if;
  if other is null then return 'not_found'; end if;
  if other = me then return 'self'; end if;
  select * into row_ from public.friendships
    where (requester = me and addressee = other) or (requester = other and addressee = me);
  if found then
    if row_.status = 'accepted' then return 'already'; end if;
    if row_.requester = other then
      update public.friendships set status = 'accepted' where requester = other and addressee = me;
      return 'accepted';
    end if;
    return 'pending';
  end if;
  if (select count(*) from public.friendships where requester = me or addressee = me) >= 200 then return 'full'; end if;
  insert into public.friendships (requester, addressee) values (me, other);
  return 'sent';
end $$;

create or replace function public.friend_accept(other uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.friendships set status = 'accepted'
    where requester = other and addressee = auth.uid() and status = 'pending';
  return found;
end $$;

-- your friends and requests, with their names: one row per other player
create or replace function public.friend_list()
returns table (id uuid, name text, lvl int, status text, incoming boolean)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.name, p.lvl, f.status, (f.addressee = (select auth.uid())) as incoming
  from public.friendships f
  join public.profiles p on p.id = case when f.requester = (select auth.uid()) then f.addressee else f.requester end
  where (select auth.uid()) in (f.requester, f.addressee)
  order by f.status, p.name;
$$;

-- write your own profile (created the first time) and get your friend code back
create or replace function public.profile_save(p_name text, p_lvl int) returns text
language plpgsql security invoker set search_path = '' as $$
declare c text;
begin
  insert into public.profiles (id, name, lvl) values (auth.uid(), p_name, greatest(1, least(999, p_lvl)))
  on conflict (id) do update set name = excluded.name, lvl = excluded.lvl, updated_at = now()
  returning code into c;
  return c;
end $$;
revoke execute on function public.friend_request(text, uuid), public.friend_accept(uuid), public.friend_list(), public.gen_friend_code(), public.profile_save(text, int) from public, anon;
grant execute on function public.friend_request(text, uuid), public.friend_accept(uuid), public.friend_list(), public.profile_save(text, int) to authenticated;

/* ---------------------------------------------------------------- message bottles (src/bottles.js) */
create table public.bottles (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  owner uuid default auth.uid() references auth.users (id) on delete set null,
  owner_name text check (char_length(owner_name) <= 32),
  x double precision not null check (abs(x) < 1000000),
  z double precision not null check (abs(z) < 1000000),
  opened_at timestamptz,
  opened_by uuid,
  message text check (char_length(message) <= 160)
);
create index bottles_waiting_xz on public.bottles (x, z) where opened_at is null;
alter table public.bottles enable row level security;
create policy "anyone sees bottles still waiting" on public.bottles for select to anon, authenticated using (opened_at is null);
create policy "set your own bottle afloat" on public.bottles for insert to authenticated
  with check (
    owner = (select auth.uid()) and opened_at is null and opened_by is null
    and (select count(*) from public.bottles b where b.owner = (select auth.uid()) and b.created_at > now() - interval '1 hour') < 6
  );
-- open a bottle: only one person ever does (and not the one who set it afloat); returns who sent it and the note
create or replace function public.claim_bottle(bid uuid)
returns table (owner_name text, message text)
language plpgsql security definer set search_path = public as $$
begin
  return query
    update public.bottles b set opened_at = now(), opened_by = auth.uid()
    where b.id = bid and b.opened_at is null and (auth.uid() is null or b.owner is distinct from auth.uid())
    returning b.owner_name, b.message;
end $$;
revoke all on function public.claim_bottle(uuid) from public;
grant execute on function public.claim_bottle(uuid) to anon, authenticated;

/* ---------------------------------------------------------------- letters to the team: anyone writes, only the dashboard reads */
create table public.feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  name text check (char_length(name) <= 32),
  kind text not null default 'request' check (kind in ('request', 'review', 'bug')),
  body text not null check (char_length(body) between 2 and 1000),
  lvl int check (lvl between 0 and 1000),
  read boolean not null default false
);
alter table public.feedback enable row level security;
create policy "anyone sends feedback" on public.feedback for insert to anon, authenticated
  with check (read = false and (user_id is null or user_id = (select auth.uid())));

/* ---------------------------------------------------------------- how many times the game was started each day, Korean time */
create table public.daily_visits (day date primary key, count integer not null default 0 check (count >= 0));
alter table public.daily_visits enable row level security;
create policy "anyone reads the visits" on public.daily_visits for select to anon, authenticated using (true);
create or replace function public.count_visit()
returns integer
language sql security definer set search_path = public as $$
  insert into public.daily_visits (day, count) values ((now() at time zone 'Asia/Seoul')::date, 1)
  on conflict (day) do update set count = public.daily_visits.count + 1
  returning count;
$$;
revoke all on function public.count_visit() from public;
grant execute on function public.count_visit() to anon, authenticated;
