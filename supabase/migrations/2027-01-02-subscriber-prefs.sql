-- 2027-01-02: what each subscriber wants to be sent.
--
-- prefs holds their choices from /preferences, for example
--   {"cadence":"weekly","kinds":["short-film","music-video"],"freeOnly":true}
-- Null means they never chose, and they get the site's default.
-- Safe to run twice.

alter table public.subscribers add column if not exists prefs jsonb;
alter table public.subscribers add column if not exists prefs_updated_at timestamptz;

insert into public.settings (key, value) values ('migration_2027_01_02_prefs', 'applied')
on conflict (key) do update set value = excluded.value, updated_at = now();
