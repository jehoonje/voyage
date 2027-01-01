-- ECHO RACER's time attack board (src/racer/ranks.js): each player's best three laps of the course on the other side. Only ever
-- added to: nothing that is there is touched, and the apps before this one never read it.
create table if not exists public.racer_times (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course smallint not null default 1 check (course between 1 and 99),
  name text not null check (char_length(name) between 1 and 24),
  ms integer not null check (ms between 105000 and 3600000),
  ship text not null check (ship ~ '^[a-z0-9]{2,12}$'),
  set_at timestamptz not null default now(),
  primary key (user_id, course),
  constraint racer_times_name_clean check (public.text_is_clean(name))
);
create index if not exists racer_times_quickest on public.racer_times (course, ms);

alter table public.racer_times enable row level security;
drop policy if exists "anyone sees the board" on public.racer_times;
create policy "anyone sees the board" on public.racer_times for select to anon, authenticated using (true);
drop policy if exists "set your own time" on public.racer_times;
create policy "set your own time" on public.racer_times for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "better your own time" on public.racer_times;
create policy "better your own time" on public.racer_times for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- whose it is and when are the server's to say; a slower run never takes the place of a quicker one; at most one a minute
create or replace function public.racer_times_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.user_id := auth.uid();
  if tg_op = 'UPDATE' then
    if new.ms >= old.ms then return null; end if;
    if old.set_at > now() - interval '60 seconds' then
      raise exception 'too many times, slow down' using errcode = 'P0001';
    end if;
  end if;
  new.set_at := now();
  return new;
end $$;
revoke execute on function public.racer_times_guard() from public, anon, authenticated;
drop trigger if exists racer_times_guard on public.racer_times;
create trigger racer_times_guard before insert or update on public.racer_times for each row execute function public.racer_times_guard();
