-- The sea and the diary (supabase/functions/muse, Gemini): a bottle's note in both languages, the sea's reply to
-- your own bottle, and how many times a day each explorer may ask.

-- a note as the sea carries it: as written, and in Korean and English (whichever it wasn't written in, translated)
alter table public.bottles add column if not exists message_ko text, add column if not exists message_en text;

-- opening a bottle, with its note in both languages (claim_bottle stays as it was for older apps)
create or replace function public.claim_bottle2(bid uuid)
returns table(owner_name text, message text, message_ko text, message_en text)
language plpgsql security definer set search_path to 'public' as $$
begin
  return query
    update public.bottles b set opened_at = now(), opened_by = auth.uid()
    where b.id = bid and b.opened_at is null and (auth.uid() is null or b.owner is distinct from auth.uid())
    returning b.owner_name, b.message, b.message_ko, b.message_en;
end $$;
grant execute on function public.claim_bottle2(uuid) to anon, authenticated;

-- the sea's answer to a bottle you set afloat: written when you toss it, washing up for you a while later
create table if not exists public.sea_replies (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users on delete cascade,
  message text,
  reply text not null,
  created_at timestamptz not null default now(),
  ready_at timestamptz not null,
  read_at timestamptz
);
create index if not exists sea_replies_owner on public.sea_replies (owner) where read_at is null;
alter table public.sea_replies enable row level security;
drop policy if exists "your own sea replies" on public.sea_replies;
create policy "your own sea replies" on public.sea_replies for select using (owner = (select auth.uid()));
-- (written only by the muse function, with the service key; read off with read_sea_reply)
create or replace function public.read_sea_reply(rid uuid) returns text
language plpgsql security definer set search_path to 'public' as $$
declare r text;
begin
  update public.sea_replies s set read_at = now()
  where s.id = rid and s.owner = auth.uid() and s.read_at is null and s.ready_at <= now()
  returning s.reply into r;
  return r;
end $$;
revoke all on function public.read_sea_reply(uuid) from public, anon;
grant execute on function public.read_sea_reply(uuid) to authenticated;

-- asks of the muse, per explorer per day (Korean date): the function takes one before it calls Gemini
create table if not exists public.ai_usage (
  owner uuid not null references auth.users on delete cascade,
  day date not null,
  kind text not null,
  n int not null default 0,
  primary key (owner, day, kind)
);
alter table public.ai_usage enable row level security; -- (no policies: only the service key)
create or replace function public.ai_take(uid uuid, what text, cap int) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare d date := (now() at time zone 'Asia/Seoul')::date; got int;
begin
  insert into public.ai_usage as u (owner, day, kind, n) values (uid, d, what, 1)
  on conflict (owner, day, kind) do update set n = u.n + 1 where u.n < cap
  returning n into got;
  return got is not null;
end $$;
revoke all on function public.ai_take(uuid, text, int) from public, anon, authenticated;
