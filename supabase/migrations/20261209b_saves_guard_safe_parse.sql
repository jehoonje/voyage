-- (run on 9 December 2026 with 20261209_abuse_guards.sql, and put here later) a level that is not a whole number is read too,
-- and whatever goes wrong in reading a save, the save still lands
create or replace function public.saves_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare was int; now_ int; room int;
begin
  begin
    if jsonb_typeof(new.progress) <> 'object' then return new; end if;
    was := coalesce(nullif(old.progress->>'lvl', '')::numeric::int, 1);
    now_ := coalesce(nullif(new.progress->>'lvl', '')::numeric::int, 1);
    room := 5 + floor(extract(epoch from (now() - coalesce(old.updated_at, now()))) / 3600.0 * 4)::int;
    if now_ > least(999, was + room) then
      new.progress := jsonb_set(new.progress, '{lvl}', to_jsonb(least(999, was + room)));
    end if;
    if jsonb_typeof(new.progress->'xp') = 'number' and (new.progress->>'xp')::numeric < 0 then
      new.progress := jsonb_set(new.progress, '{xp}', '0'::jsonb);
    end if;
  exception when others then
    null; -- a save that doesn't parse as expected still goes through as it was
  end;
  return new;
end $$;
revoke execute on function public.saves_guard() from public, anon, authenticated;
