-- "First found by": only well-formed region keys ("rx,rz,biome"), and at most 200 claims per player an hour,
-- so one account can't script its name onto every region of the map.
alter table public.region_firsts
  add constraint region_firsts_region_format check (region ~ '^-?[0-9]{1,5},-?[0-9]{1,5},[a-z]{2,12}$');

create index if not exists region_firsts_user_found on public.region_firsts (user_id, found_at desc);

create or replace function public.region_firsts_rate()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.region_firsts
      where user_id = new.user_id and found_at > now() - interval '1 hour') >= 200 then
    raise exception 'too many region claims, slow down' using errcode = 'P0001';
  end if;
  new.found_at := now();
  return new;
end $$;
revoke execute on function public.region_firsts_rate() from public, anon, authenticated;

create trigger region_firsts_rate before insert on public.region_firsts
  for each row execute function public.region_firsts_rate();
