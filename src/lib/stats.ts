import { unstable_cache } from 'next/cache'
import { getAllContests } from './contests-db'

// The numbers an organizer is shown before they pay: how many people visit the
// site, how many open contest pages, and how many click through to an
// organizer's own page. Every figure is read from our own tables, and a figure
// that cannot be read is left out of the page rather than printed as zero or
// guessed. The size of the email list is deliberately not one of them.
//
// Plain fetch with the service key, like getConfirmedSubscriberCount: an
// explicit `cache: 'no-store'` inside unstable_cache counts as dynamic usage
// while a page is being statically generated (see src/lib/supabase.ts).

const WINDOW_DAYS = 30
/** The row in contest_stats_daily that counts the whole site: one visit per browser per day (see /api/track). */
export const SITE_ROW = '_site'

function rest() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/$/, '')
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  return url && key ? { url, headers: { apikey: key, Authorization: `Bearer ${key}` } } : null
}

const ymd = (d: Date) => d.toISOString().slice(0, 10)
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000)

type Visits = { count: number; since: string; days: number }

/** Our own count of visits to the site over the window. Null until it has counted something. */
async function ownVisits(): Promise<Visits | null> {
  const r = rest()
  if (!r) return null
  try {
    const q = `select=day,views&contest_id=eq.${SITE_ROW}&day=gte.${ymd(daysAgo(WINDOW_DAYS - 1))}&order=day.asc`
    const res = await fetch(`${r.url}/rest/v1/contest_stats_daily?${q}`, { headers: r.headers, signal: AbortSignal.timeout(5_000) })
    if (!res.ok) return null
    const rows = (await res.json()) as Array<{ day: string; views: number }>
    if (!rows.length) return null
    const days = Math.round((Date.now() - new Date(`${rows[0].day}T00:00:00Z`).getTime()) / 86_400_000) + 1
    return { count: rows.reduce((t, x) => t + x.views, 0), since: rows[0].day, days }
  } catch {
    return null
  }
}

/**
 * The 30-day Visitors and Page Views figures from the Vercel Analytics
 * dashboard, typed into the settings table by hand (site_visitors_30d,
 * site_pageviews_30d, site_visitors_asof). They carry the page until our own
 * counter has a full window behind it.
 */
async function dashboardVisitors(): Promise<{ count: number; pageViews: number | null; asOf: string } | null> {
  const r = rest()
  if (!r) return null
  try {
    const res = await fetch(`${r.url}/rest/v1/settings?key=in.(site_visitors_30d,site_pageviews_30d,site_visitors_asof)&select=key,value`, { headers: r.headers, signal: AbortSignal.timeout(5_000) })
    if (!res.ok) return null
    const rows = (await res.json()) as Array<{ key: string; value: string }>
    const count = Number(String(rows.find(x => x.key === 'site_visitors_30d')?.value ?? '').replace(/[^0-9]/g, ''))
    const asOf = String(rows.find(x => x.key === 'site_visitors_asof')?.value ?? '').slice(0, 10)
    if (!count || !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) return null
    const pageViews = Number(String(rows.find(x => x.key === 'site_pageviews_30d')?.value ?? '').replace(/[^0-9]/g, '')) || null
    return { count, pageViews, asOf }
  } catch {
    return null
  }
}

export type Visitors = { count: number; caption: string; pageViews?: { count: number; caption: string } }

const monthDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })

/** Which visitor figure the page shows, and the words that say exactly what it counts. */
function pickVisitors(own: Visits | null, dash: { count: number; pageViews: number | null; asOf: string } | null): Visitors | null {
  if (own && own.days >= WINDOW_DAYS) return { count: own.count, caption: `visits to the site in the last ${WINDOW_DAYS} days` }
  const dashAge = dash ? (Date.now() - new Date(`${dash.asOf}T00:00:00Z`).getTime()) / 86_400_000 : Infinity
  if (dash && dashAge <= 45) {
    return {
      count: dash.count, caption: `visitors to the site in the 30 days to ${monthDay(dash.asOf)}`,
      ...(dash.pageViews ? { pageViews: { count: dash.pageViews, caption: `pages viewed in the same 30 days` } } : {}),
    }
  }
  if (own && own.days >= 7) return { count: own.count, caption: `visits to the site in the last ${own.days} days` }
  return null
}

type Traffic = { views: number; clicks: number; since: string }

/** Contest-page views and click-throughs across the site. Null until the counters exist and have counted something. */
async function siteTraffic(visits: Visits | null): Promise<Traffic | null> {
  const r = rest()
  if (!r) return null
  try {
    const res = await fetch(`${r.url}/rest/v1/rpc/contest_stats_totals`, {
      method: 'POST',
      headers: { ...r.headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_since: ymd(daysAgo(WINDOW_DAYS)) }),
      signal: AbortSignal.timeout(5_000),
    })
    if (!res.ok) return null
    const row = ((await res.json()) as Array<{ views: number; clicks: number; first_day: string | null }>)[0]
    if (!row?.first_day) return null
    // The totals include the site-wide visit row; take it back out so this stays contest pages only.
    return { views: Math.max(0, Number(row.views) - (visits?.count ?? 0)), clicks: Number(row.clicks), since: row.first_day }
  } catch {
    return null
  }
}

export type ReachStats = {
  /** Visits to the whole site: ours once it has 30 days, the Vercel dashboard's figure until then. */
  visitors: Visitors | null
  contestsTracked: number | null
  openNow: number | null
  /** Contest-page views and clicks to organizers' own pages, last 30 days or since counting began. */
  traffic: Traffic | null
  windowDays: number
}

export const getReachStats = unstable_cache(
  async (): Promise<ReachStats> => {
    const [visits, dash, contests] = await Promise.all([ownVisits(), dashboardVisitors(), getAllContests().catch(() => null)])
    const traffic = await siteTraffic(visits)
    return {
      visitors: pickVisitors(visits, dash),
      traffic,
      contestsTracked: contests?.length ?? null,
      openNow: contests ? contests.filter(c => c.status === 'open').length : null,
      windowDays: WINDOW_DAYS,
    }
  },
  ['reach-stats', 'v2'],
  { revalidate: 900 },
)

export type ContestTraffic = { views: number; clicks: number; days: number }

/** One listing's own views and click-throughs over the last 30 days. Null when there is nothing counted yet. */
export const getContestTraffic = unstable_cache(
  async (contestId: string): Promise<ContestTraffic | null> => {
    const r = rest()
    if (!r) return null
    try {
      const q = `select=day,views,clicks&contest_id=eq.${encodeURIComponent(contestId)}&day=gte.${ymd(daysAgo(WINDOW_DAYS))}`
      const res = await fetch(`${r.url}/rest/v1/contest_stats_daily?${q}`, { headers: r.headers, signal: AbortSignal.timeout(5_000) })
      if (!res.ok) return null
      const rows = (await res.json()) as Array<{ day: string; views: number; clicks: number }>
      if (!rows.length) return null
      return {
        views: rows.reduce((s, x) => s + x.views, 0),
        clicks: rows.reduce((s, x) => s + x.clicks, 0),
        days: rows.length,
      }
    } catch {
      return null
    }
  },
  ['contest-traffic', 'v1'],
  { revalidate: 900 },
)
