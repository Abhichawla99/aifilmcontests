import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { getAllContests } from '@/lib/contests-db'
import { isMissingRelation } from '@/lib/db-health'
import { SITE_ROW } from '@/lib/stats'

// Counts two things per contest per day, in contest_stats_daily:
//   view   a person opened /contests/<id>
//   click  a person clicked through to the organizer's own page
// and one thing for the whole site, kept in the same table under a reserved id:
//   visit  a person came to the site today (the browser sends it once a day)
// These are the numbers an organizer is shown on /submit and /feature, so they
// have to be people: the events are fired from the browser (most crawlers never
// run it), obvious bots are dropped by user agent, and the id must be a contest
// we list. One small upsert per event, and nothing at all before the migration.

export const runtime = 'nodejs'

const BOT = /bot|crawl|spider|slurp|preview|scanner|monitor|headless|lighthouse|pingdom|curl|wget|python|httpclient|axios|node-fetch|go-http/i
const done = () => new NextResponse(null, { status: 204 })

// Remembered per warm function: once the table is known to be missing, stop asking.
let countersMissing = false

export async function POST(request: NextRequest) {
  try {
    if (countersMissing) return done()
    const ua = request.headers.get('user-agent') ?? ''
    if (!ua || BOT.test(ua)) return done()
    const site = request.headers.get('sec-fetch-site')
    if (site && site !== 'same-origin') return done()

    const b = (await request.json().catch(() => null)) as { id?: unknown; kind?: unknown } | null
    if (b?.kind === 'visit') {
      const { error } = await supabaseAdmin.rpc('bump_contest_stat', { p_contest: SITE_ROW, p_kind: 'view' })
      if (error) {
        if (isMissingRelation(error)) countersMissing = true
        else console.error('[track] visit count failed:', error.message)
      }
      return done()
    }
    const id = typeof b?.id === 'string' ? b.id : ''
    const kind = b?.kind === 'view' || b?.kind === 'click' ? b.kind : null
    if (!kind || !/^[A-Za-z0-9][A-Za-z0-9_-]{1,120}$/.test(id)) return done()

    // Served from the shared cache, so this check costs the database nothing.
    const contests = await getAllContests()
    if (!contests.some(c => c.id === id)) return done()

    const { error } = await supabaseAdmin.rpc('bump_contest_stat', { p_contest: id, p_kind: kind })
    if (error) {
      if (isMissingRelation(error)) countersMissing = true
      else console.error('[track] count failed:', error.message)
    }
  } catch (e) {
    console.error('[track] threw:', e)
  }
  return done()
}
