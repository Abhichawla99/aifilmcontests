import { unstable_cache } from 'next/cache'
import { getAllContests } from './contests-db'
import { getConfirmedSubscriberCount } from './subscribers'

// The numbers an organizer is shown before they pay: who is on the list, how
// much we email them, and how many people open contest pages and click
// through. Every figure is read from our own tables, and a figure that cannot
// be read is left out of the page rather than printed as zero or guessed.
//
// Plain fetch with the service key, like getConfirmedSubscriberCount: an
// explicit `cache: 'no-store'` inside unstable_cache counts as dynamic usage
// while a page is being statically generated (see src/lib/supabase.ts).

const WINDOW_DAYS = 30
// Emails that go to subscribers. Confirm links, the daily report to Abhi and
// one-off admin sends are not reach, so they are not counted.
const ALERT_TYPES = ['pulse', 'weekly_digest', 'new_contest', 'closing_soon', 'reminder_7day', 'pack', 'spotlight']

function rest() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/$/, '')
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  return url && key ? { url, headers: { apikey: key, Authorization: `Bearer ${key}` } } : null
}

const ymd = (d: Date) => d.toISOString().slice(0, 10)
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000)

async function alertEmailsSent(): Promise<number | null> {
  const r = rest()
  if (!r) return null
  try {
    const q = `select=id&email_type=in.(${ALERT_TYPES.join(',')})&sent_at=gte.${daysAgo(WINDOW_DAYS).toISOString()}`
    const res = await fetch(`${r.url}/rest/v1/email_sends?${q}`, {
      method: 'HEAD', headers: { ...r.headers, Prefer: 'count=exact' }, signal: AbortSignal.timeout(5_000),
    })
    const total = Number(res.headers.get('content-range')?.split('/')[1])
    return res.ok && Number.isFinite(total) ? total : null
  } catch {
    return null
  }
}

type Traffic = { views: number; clicks: number; since: string }

/** Site-wide contest-page views and click-throughs. Null until the counters exist and have counted something. */
async function siteTraffic(): Promise<Traffic | null> {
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
    return { views: Number(row.views), clicks: Number(row.clicks), since: row.first_day }
  } catch {
    return null
  }
}

export type ReachStats = {
  /** Confirmed subscribers. */
  subscribers: number | null
  /** Alert emails sent to subscribers in the last 30 days. */
  emails30: number | null
  contestsTracked: number | null
  openNow: number | null
  /** Contest-page views and clicks to organizers' own pages, last 30 days or since counting began. */
  traffic: Traffic | null
  windowDays: number
}

export const getReachStats = unstable_cache(
  async (): Promise<ReachStats> => {
    const [subscribers, emails30, traffic, contests] = await Promise.all([
      getConfirmedSubscriberCount(),
      alertEmailsSent(),
      siteTraffic(),
      getAllContests().catch(() => null),
    ])
    return {
      subscribers,
      emails30,
      traffic,
      contestsTracked: contests?.length ?? null,
      openNow: contests ? contests.filter(c => c.status === 'open').length : null,
      windowDays: WINDOW_DAYS,
    }
  },
  ['reach-stats', 'v1'],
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
