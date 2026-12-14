-- Notices and the app's update rule, set from the dashboard with no new build and no App Review.
--
-- notices: a window shown as the game opens, between starts_at and ends_at. Korean players read title_ko/body_ko,
--   everyone else title_en/body_en (an empty one falls back to the other). `audience` picks who sees it: everyone,
--   only the iOS app, or only the web; `below_version` (optional, the app only) shows it just to app versions older
--   than that. `repeat` shows it every time the game opens in its days; without it, once per device. `action`
--   'update' gives the window an Update button to the App Store (in the app; on the web, no button).
--   Turn one off early with active = false.
--
-- app_config: one row a setting. 'ios' says what the app does when the App Store has a newer version:
--   { "mode": "force" | "suggest" | "off", "min": "1.1.1" }
--   force: a window that stays until the game is updated (the default, with no row too)
--   suggest: the same window with a Later button
--   off: nothing
--   min: versions below this always get the window that stays, whatever the mode (once the store has it)
create table if not exists public.notices (
  id bigint generated always as identity primary key,
  title_ko text not null default '' check (char_length(title_ko) <= 80),
  body_ko text not null default '' check (char_length(body_ko) <= 600),
  title_en text not null default '' check (char_length(title_en) <= 80),
  body_en text not null default '' check (char_length(body_en) <= 600),
  audience text not null default 'all' check (audience in ('all', 'app', 'web')),
  below_version text check (below_version is null or below_version ~ '^\d{1,6}(\.\d{1,6}){0,3}$'),
  action text check (action is null or action in ('update')),
  repeat boolean not null default false,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null default now() + interval '3 days',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint notices_says_something check (char_length(title_ko) + char_length(body_ko) + char_length(title_en) + char_length(body_en) > 0),
  constraint notices_ends_after check (ends_at > starts_at)
);
create index if not exists notices_live on public.notices (ends_at) where active;

alter table public.notices enable row level security;
create policy "anyone reads live notices" on public.notices for select to anon, authenticated
  using (active and starts_at <= now() and ends_at > now());

create table if not exists public.app_config (
  key text primary key check (key ~ '^[a-z0-9_]{1,32}$'),
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.app_config enable row level security;
create policy "anyone reads the app's settings" on public.app_config for select to anon, authenticated using (true);

insert into public.app_config (key, value) values ('ios', '{"mode": "force"}') on conflict (key) do nothing;

-- (only the dashboard, as the project's owner, writes either table: no insert, update or delete policy)
