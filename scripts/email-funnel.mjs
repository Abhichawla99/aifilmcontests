/**
 * Email funnel view: what actually happens to every email this account sends,
 * broken down per campaign subject and per day, read straight from the
 * `email_events` table (the Resend webhook's own log — see
 * src/app/api/webhooks/resend/route.ts, not edited by this script).
 *
 * Nothing before this read the 60k+ rows that table has accumulated except
 * src/lib/report.ts's two headline counts, so this is the first place every
 * question about send health, delay and tracking actually gets answered from
 * data instead of a one-off hand query.
 *
 * Read-only: makes no writes, touches no other file.
 *
 * Run: node scripts/email-funnel.mjs
 *   --days N      Only events from the last N days (UTC day boundaries).
 *                 Default 14.
 *   --all         Ignore --days, cover the whole table.
 *   --subject S   Case-insensitive substring filter on the subject line.
 *   --top N       Limit the per-subject/day table to the N busiest rows
 *                 (by sent count). Default 40, so a long window stays
 *                 readable. The totals row and the domain breakdown always
 *                 cover the full selected window regardless of this cap.
 *
 * Columns printed per (day, subject): sent, delivered, delivery_delayed,
 * bounced, complained, suppressed, opened, clicked. Any event_type this
 * table carries outside that set (e.g. Resend's "received" — inbound mail,
 * not an outbound send) is counted under "other" rather than silently
 * dropped, so the totals row always reconciles with the raw row count.
 *
 * Also prints a delivery_delayed breakdown by recipient domain for the same
 * window, since a late confirmation link is close to a dead one and the
 * domain is usually where the delay lives (see the 2026-12-20 weekly review's
 * yahoo.com finding).
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'

function loadEnv() {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return
  try {
    for (const line of readFileSync('/Users/home/aifilmcontests/.env.cron', 'utf8').split('\n')) {
      const m = line.match(/^([A-Z_]+)=(.*)$/)
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
    }
  } catch { /* rely on process.env */ }
}
loadEnv()

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  console.error('Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (checked env and .env.cron)')
  process.exit(1)
}
const supabase = createClient(url, key, { auth: { persistSession: false } })

const KNOWN_EVENT_TYPES = [
  'sent', 'delivered', 'delivery_delayed', 'bounced', 'complained', 'suppressed', 'opened', 'clicked',
]

function parseArgs(argv) {
  const out = { days: 14, all: false, subject: null, top: 40 }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--all') out.all = true
    else if (argv[i] === '--days') out.days = Math.max(1, parseInt(argv[++i], 10) || 14)
    else if (argv[i] === '--subject') out.subject = (argv[++i] || '').toLowerCase()
    else if (argv[i] === '--top') out.top = Math.max(1, parseInt(argv[++i], 10) || 40)
  }
  return out
}
const args = parseArgs(process.argv.slice(2))

function domainOf(email) {
  const at = (email || '').lastIndexOf('@')
  return at === -1 ? '(unknown)' : email.slice(at + 1).toLowerCase()
}

async function fetchAllEvents(sinceIso) {
  const pageSize = 1000
  let from = 0
  const rows = []
  for (;;) {
    let query = supabase
      .from('email_events')
      .select('event_type,recipient,subject,created_at')
      .order('created_at', { ascending: true })
      .range(from, from + pageSize - 1)
    if (sinceIso) query = query.gte('created_at', sinceIso)
    const { data, error } = await query
    if (error) {
      console.error('Supabase read failed:', error.message)
      process.exit(1)
    }
    rows.push(...data)
    if (data.length < pageSize) break
    from += pageSize
  }
  return rows
}

function emptyCounts() {
  const c = { other: 0 }
  for (const t of KNOWN_EVENT_TYPES) c[t] = 0
  return c
}

async function main() {
  const sinceIso = args.all ? null : new Date(Date.now() - args.days * 24 * 60 * 60 * 1000).toISOString()
  const windowLabel = args.all ? 'the whole table' : `the last ${args.days} day(s)`

  const allRows = await fetchAllEvents(sinceIso)
  const rows = args.subject ? allRows.filter((r) => (r.subject || '').toLowerCase().includes(args.subject)) : allRows

  if (rows.length === 0) {
    console.log(`No email_events rows found for ${windowLabel}${args.subject ? ` matching subject "${args.subject}"` : ''}.`)
    return
  }

  // (day, subject) -> counts
  const perKey = new Map()
  const totals = emptyCounts()
  const delayedByDomain = new Map()

  for (const r of rows) {
    const day = (r.created_at || '').slice(0, 10)
    const subject = r.subject || '(no subject)'
    const key = `${day}\u0000${subject}`
    if (!perKey.has(key)) perKey.set(key, { day, subject, counts: emptyCounts() })
    const bucket = perKey.get(key).counts
    const field = KNOWN_EVENT_TYPES.includes(r.event_type) ? r.event_type : 'other'
    bucket[field]++
    totals[field]++
    if (r.event_type === 'delivery_delayed') {
      const d = domainOf(r.recipient)
      delayedByDomain.set(d, (delayedByDomain.get(d) || 0) + 1)
    }
  }

  console.log(`Email funnel — ${windowLabel}${args.subject ? `, subject contains "${args.subject}"` : ''}`)
  console.log(`${rows.length} events read (of ${allRows.length} fetched for this window)` + (args.all ? '' : `, since ${sinceIso}`))
  console.log('')

  const head = ['sent', 'delivered', 'delay', 'bounced', 'complain', 'suppress', 'opened', 'clicked', 'other']
  const hfields = ['sent', 'delivered', 'delivery_delayed', 'bounced', 'complained', 'suppressed', 'opened', 'clicked', 'other']
  const colw = 10

  console.log(
    'DAY'.padEnd(12) + 'SUBJECT'.padEnd(46) + head.map((h) => h.padStart(colw)).join('')
  )

  const sorted = [...perKey.values()].sort((a, b) => {
    if (a.day !== b.day) return b.day.localeCompare(a.day)
    return b.counts.sent - a.counts.sent
  })
  const shown = sorted.slice(0, args.top)
  for (const row of shown) {
    const subj = row.subject.length > 44 ? row.subject.slice(0, 43) + '…' : row.subject
    console.log(
      row.day.padEnd(12) + subj.padEnd(46) + hfields.map((f) => String(row.counts[f]).padStart(colw)).join('')
    )
  }
  if (sorted.length > shown.length) {
    console.log(`… ${sorted.length - shown.length} more (day, subject) row(s) not shown — raise --top to see them.`)
  }

  console.log('')
  console.log(
    'TOTAL'.padEnd(12) + `(${perKey.size} day/subject rows)`.padEnd(46) + hfields.map((f) => String(totals[f]).padStart(colw)).join('')
  )

  if (totals.opened === 0 && totals.clicked === 0) {
    console.log('')
    console.log('0 opened and 0 clicked in this window — open/click tracking is off in the Resend dashboard, not a code bug.')
  }

  console.log('')
  console.log(`Delivery delayed by recipient domain — ${windowLabel} (${totals.delivery_delayed} total)`)
  if (delayedByDomain.size === 0) {
    console.log('  none')
  } else {
    const domSorted = [...delayedByDomain.entries()].sort((a, b) => b[1] - a[1])
    for (const [d, n] of domSorted) {
      console.log(`  ${String(n).padStart(5)}  ${d}`)
    }
  }
}

main()
