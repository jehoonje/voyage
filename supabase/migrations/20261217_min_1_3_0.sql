-- ECHO 1.3.0: every app older than 1.3.0 must update before playing on.
-- The apps (1.1.1 and 1.2.0 too: src/update.js is in both) read app_config 'ios' as they open and each time they
-- come back to the front. `min` forces versions below it — but only once the App Store itself has 1.3.0 out (its
-- public lookup), so nobody is shut out before the update can be had.
-- To ease off later: set "mode" to "suggest" (a Later button) or "off", or drop "min".
insert into public.app_config (key, value) values ('ios', '{"mode": "force", "min": "1.3.0"}')
on conflict (key) do update set value = excluded.value;
