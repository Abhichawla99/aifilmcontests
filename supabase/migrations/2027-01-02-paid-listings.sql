-- ============================================================
-- AI Film Contests — paid listings + traffic counters (2027-01-02)
-- Paste this ONCE into: Supabase Dashboard → SQL Editor → Run
-- Safe to re-run: every statement is IF NOT EXISTS / idempotent.
-- The site works without it; with it, plans are honoured in the
-- emails and every contest page starts counting views and clicks.
-- ============================================================

-- ── Contests: which plan a listing is on ─────────────────────
--   null       found by our own research (the directory as it always was)
--   'free'     an organizer submitted it and did not pay: listed, never emailed
--   'standard' $99: listed within 24h, named in the new-contest and last-call emails
--   'featured' $299: all of that, pinned for 30 days, plus one dedicated email
alter table contests add column if not exists plan              text;
alter table contests add column if not exists plan_paid_at      timestamptz;
alter table contests add column if not exists plan_live_at      timestamptz;  -- the notify cron switched the plan on
alter table contests add column if not exists submission_id     uuid;         -- agent_runs row (task = submission) it came from
alter table contests add column if not exists spotlight_sent_at timestamptz;  -- the Featured plan's dedicated email went out

create index if not exists contests_plan_idx on contests (plan) where plan is not null;

-- ── Traffic: one row per contest per day ─────────────────────
-- views  = a person opened the contest's page on our site
-- clicks = a person clicked through to the organizer's own page
create table if not exists contest_stats_daily (
  contest_id text    not null,
  day        date    not null,
  views      integer not null default 0,
  clicks     integer not null default 0,
  primary key (contest_id, day)
);
create index if not exists contest_stats_daily_day_idx on contest_stats_daily (day);

-- One cheap upsert per event, so a page view never costs more than this.
create or replace function bump_contest_stat(p_contest text, p_kind text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into contest_stats_daily (contest_id, day, views, clicks)
  values (
    p_contest,
    (now() at time zone 'utc')::date,
    case when p_kind = 'view'  then 1 else 0 end,
    case when p_kind = 'click' then 1 else 0 end
  )
  on conflict (contest_id, day) do update set
    views  = contest_stats_daily.views  + excluded.views,
    clicks = contest_stats_daily.clicks + excluded.clicks;
$$;

-- Site-wide totals since a date, for the numbers on /submit and /feature.
create or replace function contest_stats_totals(p_since date)
returns table (views bigint, clicks bigint, first_day date)
language sql
security definer
set search_path = public
as $$
  select
    coalesce(sum(views)  filter (where day >= p_since), 0)::bigint,
    coalesce(sum(clicks) filter (where day >= p_since), 0)::bigint,
    min(day)
  from contest_stats_daily;
$$;

revoke all on function bump_contest_stat(text, text)  from public, anon, authenticated;
revoke all on function contest_stats_totals(date)     from public, anon, authenticated;
grant execute on function bump_contest_stat(text, text) to service_role;
grant execute on function contest_stats_totals(date)    to service_role;

-- ── Row Level Security: service_role only ────────────────────
alter table contest_stats_daily enable row level security;
drop policy if exists "contest_stats_daily_service_only" on contest_stats_daily;
create policy "contest_stats_daily_service_only" on contest_stats_daily for all using (auth.role() = 'service_role');
grant all on table contest_stats_daily to service_role;

-- Marker row so the app and the robots can tell this has been applied
insert into settings (key, value) values ('migration_2027_01_02', 'applied')
  on conflict (key) do update set value = 'applied', updated_at = now();
