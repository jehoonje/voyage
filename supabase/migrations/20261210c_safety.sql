-- Keeping it kind (App Store guideline 1.2), and leaving whenever you like (5.1.1(v)):
--  * the word list grows (the same list as src/clean.js)
--  * reports: anyone can send one, nobody can read them back but the team (the dashboard); a sign three different
--    signed-in players report comes down by itself
--  * delete_my_account(): a signed-in player removes their account and everything kept with it

create or replace function public.text_is_clean(t text)
returns boolean language sql immutable set search_path = '' as $$
  select t is null or lower(regexp_replace(t, '[[:space:][:punct:]0-9]', '', 'g'))
    !~ '(씨발|씨빨|씨벌|시발(?!점)|ㅅㅂ|ㅆㅂ|ㅆㅃ|병신|븅신|빙신|ㅂㅅ|좆|좃|존나|졸라|ㅈㄴ|개새끼|개새기|개색기|개색끼|개쌔끼|니미|느금|니애미|느개비|엠창|섹스|자위|강간|창녀|야동|fuck|fuk|shit|bitch|cunt|nigger|nigga|faggot|whore|slut|asshole|dick|pussy|porn|rape)';
$$;

-- names on homes are read by others too
alter table public.homes add constraint homes_name_clean check (public.text_is_clean(owner_name)) not valid;

create table if not exists public.reports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  reporter uuid default auth.uid() references auth.users (id) on delete set null,
  kind text not null check (kind in ('sign', 'bottle', 'player', 'home')),
  target_id text check (char_length(target_id) <= 80),
  target_owner uuid,
  target_name text check (char_length(target_name) <= 40),
  body text check (char_length(body) <= 400),
  reason text not null check (reason in ('abuse', 'sexual', 'spam', 'other')),
  handled boolean not null default false
);
alter table public.reports enable row level security;
create policy reports_send on public.reports for insert to anon, authenticated
  with check (reporter is null or reporter = (select auth.uid()));
create index if not exists reports_target on public.reports (kind, target_id);
create index if not exists reports_reporter_created on public.reports (reporter, created_at desc);

-- slow-downs, and the sign that comes down
create or replace function public.reports_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.created_at := now(); new.handled := false;
  if new.reporter is not null then
    if (select count(*) from public.reports where reporter = new.reporter and created_at > now() - interval '1 hour') >= 20 then
      raise exception 'too many reports, slow down' using errcode = 'P0001';
    end if;
  elsif (select count(*) from public.reports where reporter is null and created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'too many reports, slow down' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.reports_guard() from public, anon, authenticated;
create trigger reports_guard before insert on public.reports for each row execute function public.reports_guard();

create or replace function public.reports_act()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'sign' and new.target_id ~ '^[0-9a-f-]{36}$'
     and (select count(distinct reporter) from public.reports where kind = 'sign' and target_id = new.target_id and reporter is not null) >= 3 then
    delete from public.signposts where id = new.target_id::uuid;
  end if;
  return null;
end $$;
revoke execute on function public.reports_act() from public, anon, authenticated;
create trigger reports_act after insert on public.reports for each row execute function public.reports_act();

-- leaving: the account and what it kept (saves, profile, friends, fires, signs and homes go with it by cascade;
-- their bottles are taken out of the sea; letters to the team and reports keep no name)
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  delete from public.bottles where owner = uid;
  update public.feedback set user_id = null, name = null where user_id = uid;
  update public.reports set reporter = null where reporter = uid;
  delete from auth.users where id = uid;
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
