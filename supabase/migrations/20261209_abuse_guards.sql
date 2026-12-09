-- Guards the database keeps itself, whatever a client sends:
--  * words nobody may write where others read them (signs, bottle notes, names), new rows only
--  * slow-downs: feedback, signs, friend requests
--  * a save can't jump many levels at once (the level a player has comes from playing, not from a request)

-- the words: matched with spaces, punctuation and digits taken out ("ㅅ1ㅂ", "f.u.c.k"); 시발점 (a starting point) is fine
create or replace function public.text_is_clean(t text)
returns boolean language sql immutable set search_path = '' as $$
  select t is null or lower(regexp_replace(t, '[[:space:][:punct:]0-9]', '', 'g'))
    !~ '(씨발|씨빨|시발(?!점)|ㅅㅂ|ㅆㅂ|병신|ㅂㅅ|좆|개새끼|니미|느금|fuck|shit|bitch|cunt|nigger|faggot)';
$$;

alter table public.signposts add constraint signposts_text_clean check (public.text_is_clean(text) and public.text_is_clean(owner_name)) not valid;
alter table public.bottles add constraint bottles_message_clean check (public.text_is_clean(message) and public.text_is_clean(owner_name)) not valid;
alter table public.profiles add constraint profiles_name_clean check (public.text_is_clean(name)) not valid;
alter table public.campfires add constraint campfires_name_clean check (public.text_is_clean(owner_name)) not valid;
alter table public.region_firsts add constraint region_firsts_name_clean check (public.text_is_clean(name)) not valid;

-- feedback: a signed-in player 8 an hour; everyone without an account together 20 in ten minutes
create index if not exists feedback_user_created on public.feedback (user_id, created_at desc);
create or replace function public.feedback_rate()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is not null then
    if (select count(*) from public.feedback where user_id = new.user_id and created_at > now() - interval '1 hour') >= 8 then
      raise exception 'too much feedback, slow down' using errcode = 'P0001';
    end if;
  elsif (select count(*) from public.feedback where user_id is null and created_at > now() - interval '10 minutes') >= 20 then
    raise exception 'too much feedback, slow down' using errcode = 'P0001';
  end if;
  new.created_at := now();
  return new;
end $$;
revoke execute on function public.feedback_rate() from public, anon, authenticated;
create trigger feedback_rate before insert on public.feedback for each row execute function public.feedback_rate();

-- signs: 6 in ten minutes (the cap already keeps 10 a player; this stops churning them)
create index if not exists signposts_owner_created on public.signposts (owner, created_at desc);
create or replace function public.signposts_rate()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.signposts where owner = new.owner and created_at > now() - interval '10 minutes') >= 6 then
    raise exception 'too many signs, slow down' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.signposts_rate() from public, anon, authenticated;
create trigger signposts_rate before insert on public.signposts for each row execute function public.signposts_rate();

-- friend requests: 30 an hour
create index if not exists friendships_requester_created on public.friendships (requester, created_at desc);
create or replace function public.friendships_rate()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.friendships where requester = new.requester and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'too many friend requests, slow down' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.friendships_rate() from public, anon, authenticated;
create trigger friendships_rate before insert on public.friendships for each row execute function public.friendships_rate();

-- saves: the level may rise by at most 5, plus 4 for every hour since the last save (far more than play gives),
-- and never past 999; experience is never negative. Kept to that rather than refused, so a save always lands.
create or replace function public.saves_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  was int := coalesce(nullif(old.progress->>'lvl', '')::int, 1);
  now_ int := coalesce(nullif(new.progress->>'lvl', '')::int, 1);
  room int := 5 + floor(extract(epoch from (now() - coalesce(old.updated_at, now()))) / 3600.0 * 4)::int;
begin
  if jsonb_typeof(new.progress) <> 'object' then return new; end if;
  if now_ > least(999, was + room) then
    new.progress := jsonb_set(new.progress, '{lvl}', to_jsonb(least(999, was + room)));
  end if;
  if (new.progress ? 'xp') and jsonb_typeof(new.progress->'xp') = 'number' and (new.progress->>'xp')::numeric < 0 then
    new.progress := jsonb_set(new.progress, '{xp}', '0'::jsonb);
  end if;
  return new;
exception when others then
  return new; -- a save that doesn't parse as expected still goes through as it was
end $$;
revoke execute on function public.saves_guard() from public, anon, authenticated;
create trigger saves_guard before update on public.saves for each row execute function public.saves_guard();
