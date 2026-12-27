-- How far apart homes stand, as the game has it (src/homes.js HOUSE_R, IGLOO_R): igloos grew to 240 blocks and their plot to
-- 5.8 m, but the server still kept 3.6 m round one, so two big ones could be built into each other. Homes already standing
-- stay where they are: only a new one, or one moved, is looked at.
create or replace function public.homes_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r real := case new.kind when 'house' then 7.2 else 5.8 end;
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
      and sqrt((h.x - new.x) ^ 2 + (h.z - new.z) ^ 2) < r + (case h.kind when 'house' then 7.2 else 5.8 end) + 0.5
  ) then
    raise exception 'another home is too close' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.homes_guard() from public, anon, authenticated;
