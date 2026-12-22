-- The treasures of the Book of the Listeners (src/treasureList.js) can be given to the museum.
-- Only adds to what the museum takes; running it again is harmless, and the apps before go on as they were.
-- the biggest each kind can be (fishing.js SPECIES cm, seaLife.js SEA_SPECIES len): nothing past it is taken
create or replace function public.museum_most(k text)
returns real language sql immutable set search_path = '' as $$
  select case k
    when 'fish:minnow' then 22 when 'fish:clown' then 14 when 'fish:tang' then 30 when 'fish:snapper' then 70
    when 'fish:sunfish' then 45 when 'fish:piranha' then 30 when 'fish:frostchar' then 60 when 'fish:goldcarp' then 90
    when 'fish:moonfin' then 80 when 'fish:stormeel' then 120
    when 'sea:shark' then 3.3 when 'sea:ray' then 2.3 when 'sea:octopus' then 1.1 when 'sea:squid' then 0.65
    when 'sea:moray' then 1.6 when 'sea:lobster' then 0.75 when 'sea:hermitcrab' then 0.6 when 'sea:anglerfish' then 1.0
    when 'relic:mug' then 0 when 'relic:sock' then 0 when 'relic:spork' then 0 when 'relic:smile' then 0
    when 'relic:dice' then 0 when 'relic:paw' then 0 when 'relic:penguin' then 0 when 'relic:snail' then 0
    when 'relic:duck' then 0 when 'relic:cat' then 0 when 'relic:acorn' then 0 when 'relic:carrot' then 0
    when 'relic:pearl' then 0 when 'relic:hedgehog' then 0 when 'relic:bunny' then 0 when 'relic:octopus' then 0
    when 'relic:fennec' then 0 when 'relic:lamb' then 0 when 'relic:droplet' then 0 when 'relic:bell' then 0
    when 'relic:frog' then 0 when 'relic:crab' then 0 when 'relic:star' then 0 when 'relic:whale' then 0
    else -1 end::real
$$;
