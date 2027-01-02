import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { buildBundleEmail, buildSpotlightEmail, recordSends, sendConfirmReminders, sendToRecipients, type Recipient, type ContestEmailItem } from '@/lib/email'
import { activatePaidListings, spotlightDue } from '@/lib/orders'
import { markReminded, pendingForReminder } from '@/lib/subscribers'
import { isMissingRelation, logAgentRun, withDbRetry } from '@/lib/db-health'
import { readPrefs, wantsContest, wantsEverything } from '@/lib/prefs'
import { defaultCadence } from '@/lib/prefs-db'

// Vercel Cron — the ONLY thing that emails subscribers. Runs once a day.
//
// Per-person bundling. We're on Resend Pro (no daily limit, 50,000/month);
// EMAIL_DAILY_BUDGET can still throttle it, e.g. 80 to fit the Free plan's 100/day:
//   • Each subscriber gets ONE email only when there is something new FOR THEM:
//       - contests added since their last email (or since they joined)
//       - contests closing within 3 days they haven't been warned about
//       - once a week: what closes in 4–7 days
//   • At most one email per person every ~2 days (EMAIL_MIN_GAP_HOURS).
//   • Longest-waiting people go first. We stop at the daily budget
//     (EMAIL_DAILY_BUDGET, default 0 = no cap)
//     and the moment Resend refuses a batch. Whoever didn't get it today is
//     first in line tomorrow, with anything new folded in. Nobody gets a
//     duplicate: every send is logged per person in email_sends.
//   ?dry=1 shows the plan without sending. ?dry=1&cadence=weekly shows it as if
//   everyone who hasn't chosen were on one email a week.
//
// Paid listings (src/lib/orders.ts) ride on the same run:
//   • A contest the research robot listed from a paid submission has its plan
//     switched on first: Featured gets pinned, the organizer is told it is live.
//   • A Featured listing is owed one email of its own to every subscriber. On
//     the day one is due, that is the only email this run sends; the bundles
//     pick up again tomorrow, so nobody gets two emails in one day.
//   • Standard and Featured lead their section of the bundle and are named in
//     its subject. A free-lane listing (plan = 'free') is never emailed.
//
// Each person's choices (/preferences, src/lib/prefs.ts) decide their email:
//   • cadence weekly: one email a week, with new contests and everything that
//     closes in the next 7 days. cadence often: the rules above.
//   • kinds and freeOnly: contests they didn't ask for are left out, and if
//     nothing is left there is no email.
//   • Someone who never chose gets EMAIL_DEFAULT_CADENCE (often, unless set to
//     weekly in Vercel) and every contest.
//   • A paid listing was sold as going to every subscriber, so a Standard or
//     Featured contest is not filtered out of anyone's email.

export const maxDuration = 300

const DAILY_BUDGET = Math.max(0, Number(process.env.EMAIL_DAILY_BUDGET ?? 0))
const MIN_GAP_HOURS = Math.max(0, Number(process.env.EMAIL_MIN_GAP_HOURS ?? 40))
/** A weekly person is due again after six and a half days, so they keep the same weekday whatever minute the cron runs. */
const WEEKLY_GAP_HOURS = 156
const NEW_WINDOW_DAYS = 10
const BATCH = DAILY_BUDGET > 0 ? 20 : 100

const SELECT = 'id,name,organizer,prize,deadline,url,description,created_at,categories,entry_fee'
type Row = { id: string; name: string; organizer: string; prize: string; deadline: string; url: string; description: string; created_at: string | null; categories?: string[] | null; entry_fee?: string | null; plan?: string | null; plan_live_at?: string | null }
type SubRow = { email: string; name: string | null; unsubscribe_token: string | null; created_at: string; prefs?: unknown }
type SendRow = { recipient: string; sent_at: string; contest_ids: string[] | null; email_type: string }

const ymd = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000)

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const dry = request.nextUrl.searchParams.get('dry') === '1'
  if (!process.env.RESEND_API_KEY && !dry) {
    await logAgentRun('notify', 'failed', 'RESEND_API_KEY not set — no emails can go out')
    return NextResponse.json({ ok: false, error: 'RESEND_API_KEY not set' }, { status: 500 })
  }

  const now = new Date()
  const today = ymd(now)
  const in3 = ymd(addDays(now, 3))
  const in7 = ymd(addDays(now, 7))
  const newWindowStart = addDays(now, -NEW_WINDOW_DAYS)
  const dayStartUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const isMonday = now.getUTCDay() === 1

  // Signups who never clicked the confirm link get one reminder a day later.
  // They aren't on the list yet, so nothing below emails them.
  const pendingConfirm = await pendingForReminder(now)
  let reminded = 0
  if (pendingConfirm.length && !dry) {
    const r = await sendConfirmReminders(pendingConfirm)
    await markReminded(r.sent)
    reminded = r.sent.length
    if (r.error) console.error('[notify] confirm reminders:', r.error)
  }

  // Switch on any paid plan whose contest went live since yesterday.
  const activation = dry ? { activated: [] as string[] } : await activatePaidListings(now)
  if (activation.error) console.error('[notify] paid listings:', activation.error)

  const read = { attempts: 3, timeoutMs: 15_000, backoffMs: [2_000, 5_000] }
  // `plan` arrives with the 2027-01-02 migration. Until then every contest is emailed as before.
  const openContests = (cols: string) =>
    withDbRetry(s => supabaseAdmin.from('contests').select(cols).eq('status', 'open').gte('deadline', today).order('deadline').abortSignal(s), read)
  // `prefs` arrives with the 2027-01-02 prefs migration. Until then everyone gets the default.
  const confirmedSubs = (cols: string) =>
    withDbRetry(s => supabaseAdmin.from('subscribers').select(cols).eq('confirmed', true).abortSignal(s), read)
  const SUB_COLS = 'email,name,unsubscribe_token,created_at'
  const [subsRes, openRes, sendsRes] = await Promise.all([
    confirmedSubs(`${SUB_COLS},prefs`).then(r => (r.error && isMissingRelation(r.error) ? confirmedSubs(SUB_COLS) : r)),
    openContests(`${SELECT},plan,plan_live_at`).then(r => (r.error && isMissingRelation(r.error) ? openContests(SELECT) : r)),
    withDbRetry(s => supabaseAdmin.from('email_sends').select('recipient,sent_at,contest_ids,email_type')
      .gte('sent_at', addDays(now, -45).toISOString()).order('sent_at', { ascending: false }).limit(20000).abortSignal(s), read),
  ])

  // A failed read is not an empty list (on Sep 12 a timeout got logged as
  // "No confirmed subscribers"). And without the send history we can't tell who
  // already got what, so sending anyway would mean duplicates. Stop and say why.
  const unreadable = subsRes.error ? `subscribers (${subsRes.error.message})`
    : openRes.error ? `contests (${openRes.error.message})`
    : sendsRes.error && !isMissingRelation(sendsRes.error) ? `send history (${sendsRes.error.message})`
    : null
  if (unreadable) {
    const why = `Couldn't read the ${unreadable} from Supabase, so nobody was emailed. Tomorrow's run tries again.`
    await logAgentRun('notify', 'failed', why)
    return NextResponse.json({ ok: false, error: why }, { status: 500 })
  }

  const subs = (subsRes.data ?? []) as unknown as SubRow[]
  // A free-lane listing is on the site but not in anyone's inbox: that is the plan.
  const open = ((openRes.data ?? []) as unknown as Row[]).filter(c => c.plan !== 'free')
  if (!subs.length) {
    await logAgentRun('notify', 'skipped', 'No confirmed subscribers')
    return NextResponse.json({ ok: true, skipped: true, reason: 'No subscribers' })
  }

  // ── A Featured listing's own email, if one is owed today ────────────────────
  const due = await spotlightDue(today)
  if (due && dry) {
    return NextResponse.json({ ok: true, dry: true, spotlight: due.id, subscribers: subs.length, activated: activation.activated })
  }
  if (due) {
    const { data: c } = await supabaseAdmin
      .from('contests')
      .select('id,name,organizer,prize,prize_details,deadline,url,description,entry_fee,ai_tools_allowed')
      .eq('id', due.id).maybeSingle()
    // Stamp it before sending. If the stamp fails we send nothing; a stamp with
    // no send behind it is cleared below. Either way nobody gets it twice.
    const { error: claimErr } = c
      ? await supabaseAdmin.from('contests').update({ spotlight_sent_at: now.toISOString() }).eq('id', due.id).is('spotlight_sent_at', null)
      : { error: { message: 'contest not found' } }
    if (c && !claimErr) {
      const email = buildSpotlightEmail({
        id: c.id, name: c.name, organizer: c.organizer, prize: c.prize, deadline: c.deadline, url: c.url,
        description: c.description, prizeDetails: c.prize_details, entryFee: c.entry_fee, aiToolsAllowed: c.ai_tools_allowed,
      }, { paid: true })
      const result = await sendToRecipients({
        kind: 'spotlight',
        subject: email.subject,
        recipients: subs.map(s => ({ email: s.email, name: s.name, token: s.unsubscribe_token })),
        contestIds: email.contestIds,
        html: (_r, unsub) => email.html(unsub),
        text: (_r, unsub) => email.text(unsub),
      })
      if (result.sent === 0) {
        await supabaseAdmin.from('contests').update({ spotlight_sent_at: null }).eq('id', due.id)
        await logAgentRun('notify', 'failed', `The Featured email for ${c.name} did not go out to anyone: ${JSON.stringify(result.error ?? '').slice(0, 200)}. It is tried again tomorrow.`, { contestId: c.id })
        return NextResponse.json({ ok: false, spotlight: c.id, sent: 0 }, { status: 500 })
      }
      const summary = `sent the Featured email for ${c.name} to ${result.sent} people${result.failed ? ` (${result.failed} failed)` : ''}. Contest alerts resume tomorrow.`
      await logAgentRun('notify', 'ok', summary, { spotlight: c.id, sent: result.sent, failed: result.failed, reminded, activated: activation.activated })
      console.log(`[Cron] notify — ${summary}`)
      return NextResponse.json({ ok: true, spotlight: c.id, sent: result.sent, failed: result.failed, activated: activation.activated })
    }
    console.error('[notify] Featured email skipped:', claimErr?.message)
  }
  const sends = (sendsRes.data ?? []) as SendRow[]

  // What each person has already been told, and when we last wrote to them
  const history = new Map<string, { lastAt: Date | null; told: Set<string> }>()
  let sentToday = 0
  for (const r of sends) {
    if (new Date(r.sent_at) >= dayStartUtc) sentToday++
    const h = history.get(r.recipient) ?? { lastAt: null, told: new Set<string>() }
    if (['pulse', 'weekly_digest', 'new_contest', 'closing_soon', 'reminder_7day', 'pack'].includes(r.email_type)) {
      const at = new Date(r.sent_at)
      if (!h.lastAt || at > h.lastAt) h.lastAt = at
    }
    for (const id of r.contest_ids ?? []) h.told.add(id.includes(':') ? id : `new:${id}`)
    history.set(r.recipient, h)
  }

  const daysLeft = (d: string) => Math.max(0, Math.ceil((new Date(d).getTime() - now.getTime()) / 86_400_000))
  // When a contest became news. Normally the day we listed it. A paid listing
  // is news from the day its plan went live, so one that sat in the free lane
  // for a month and was then paid for still gets the announcement it bought.
  const newAt = (c: Row) => ((c.plan === 'standard' || c.plan === 'featured') && c.plan_live_at ? c.plan_live_at : c.created_at)
  const toItem = (c: Row): ContestEmailItem => ({
    id: c.id, name: c.name, organizer: c.organizer, prize: c.prize, deadline: c.deadline, url: c.url, description: c.description, plan: c.plan,
  })

  // Build every person's pending bundle
  type Plan = { sub: SubRow; waitingSince: Date; bundle: ReturnType<typeof buildBundleEmail>; counts: [number, number, number] }
  const plans: Plan[] = []
  let waitingOnGap = 0
  // ?dry=1&cadence=weekly previews the switch to one email a week without changing anything.
  const fallbackCadence = dry && request.nextUrl.searchParams.get('cadence') === 'weekly' ? 'weekly' as const : defaultCadence()
  const tally = { chose: 0, weekly: 0, narrowed: 0, nothingMatched: 0 }
  for (const sub of subs) {
    const h = history.get(sub.email) ?? { lastAt: null, told: new Set<string>() }
    const prefs = readPrefs(sub.prefs, fallbackCadence)
    const oncePerWeek = prefs.cadence === 'weekly'
    if (sub.prefs) tally.chose++
    if (oncePerWeek) tally.weekly++
    if (!wantsEverything(prefs)) tally.narrowed++
    const gapHours = oncePerWeek ? Math.max(WEEKLY_GAP_HOURS, MIN_GAP_HOURS) : MIN_GAP_HOURS
    if (h.lastAt && now.getTime() - h.lastAt.getTime() < gapHours * 3_600_000) { waitingOnGap++; continue }
    const joined = new Date(sub.created_at)
    const since = h.lastAt ?? (joined > newWindowStart ? joined : newWindowStart)

    // Only what they asked for. A paid listing goes to everyone, as it was sold.
    const mine = wantsEverything(prefs) ? open : open.filter(c => c.plan === 'standard' || c.plan === 'featured' || wantsContest(prefs, c))
    const fresh = mine.filter(c => {
      const at = newAt(c)
      return !!at && new Date(at) >= since && new Date(at) >= newWindowStart && !h.told.has(`new:${c.id}`)
    })
    // Once a week, the last call has to cover the whole week ahead.
    const soon = oncePerWeek
      ? mine.filter(c => c.deadline <= in7 && !h.told.has(`soon:${c.id}`) && !h.told.has(`week:${c.id}`))
      : mine.filter(c => c.deadline <= in3 && !h.told.has(`soon:${c.id}`))
    const weekly = !oncePerWeek && (isMonday || !h.lastAt || now.getTime() - h.lastAt.getTime() > 6 * 86_400_000)
      ? mine.filter(c => c.deadline > in3 && c.deadline <= in7 && !h.told.has(`week:${c.id}`) && !h.told.has(`soon:${c.id}`))
      : []
    if (!fresh.length && !soon.length && !weekly.length) {
      if (mine.length < open.length) tally.nothingMatched++
      continue
    }

    const bundle = buildBundleEmail({
      newContests: fresh.map(toItem),
      closingSoon: soon.map(c => ({ ...toItem(c), daysLeft: daysLeft(c.deadline) })),
      closingThisWeek: weekly.map(c => ({ ...toItem(c), daysLeft: daysLeft(c.deadline) })),
    })
    plans.push({ sub, waitingSince: h.lastAt ?? joined, bundle, counts: [fresh.length, soon.length, weekly.length] })
  }
  plans.sort((a, b) => a.waitingSince.getTime() - b.waitingSince.getTime())

  const allowance = DAILY_BUDGET > 0 ? Math.max(0, DAILY_BUDGET - sentToday) : plans.length
  const toSend = plans.slice(0, allowance)
  const waiting = plans.length - toSend.length
  const uniq = (i: 0 | 1 | 2) => new Set(toSend.flatMap(p => p.bundle.contestIds.filter(x => x.startsWith(['new:', 'soon:', 'week:'][i])))).size

  if (dry) {
    return NextResponse.json({
      ok: true, dry: true, confirmRemindersDue: pendingConfirm.length, subscribers: subs.length, pending: plans.length, sendingToday: toSend.length, waitingForBudget: waiting,
      waitingOnGap, dailyBudget: DAILY_BUDGET, sentTodayAlready: sentToday, batchSize: BATCH,
      preferences: { defaultCadence: fallbackCadence, ...tally },
      sample: toSend.slice(0, 3).map(p => ({ email: p.sub.email.replace(/^(.).*(@.*)$/, '$1***$2'), subject: p.bundle.subject, new: p.counts[0], closingSoon: p.counts[1], closingThisWeek: p.counts[2] })),
    })
  }

  if (!toSend.length) {
    const why = plans.length ? `Daily budget used up (${sentToday}/${DAILY_BUDGET} sent today); ${plans.length} people wait for tomorrow` : `Nothing new for anyone (${open.length} open, ${subs.length} subscribers, ${waitingOnGap} recently emailed)`
    await logAgentRun('notify', 'skipped', why, { pending: plans.length, waiting: plans.length, sentToday })
    return NextResponse.json({ ok: true, skipped: true, reason: why })
  }

  const byEmail = new Map(toSend.map(p => [p.sub.email, p.bundle]))
  const recipients: Recipient[] = toSend.map(p => ({ email: p.sub.email, name: p.sub.name, token: p.sub.unsubscribe_token }))
  const result = await sendToRecipients({
    kind: 'pulse',
    recipients,
    batchSize: BATCH,
    subject: r => byEmail.get(r.email)!.subject,
    html: (r, unsub) => byEmail.get(r.email)!.html(unsub),
    text: (r, unsub) => byEmail.get(r.email)!.text(unsub),
    contestIds: r => byEmail.get(r.email)!.contestIds,
  })

  // Sent but not on record (Sep 13: 80 of them). Give Supabase another minute.
  // If it still won't take them, print the rows so they can be added by hand
  // before tomorrow's run emails these people a second time.
  let unrecorded = result.unrecorded ?? []
  if (unrecorded.length && await recordSends(unrecorded, { attempts: 3, timeoutMs: 10_000, backoffMs: [20_000, 40_000] })) unrecorded = []
  if (unrecorded.length) console.error(`[notify] UNRECORDED_SENDS ${JSON.stringify(unrecorded)}`)

  const stillWaiting = waiting + result.failed
  const backlogDays = DAILY_BUDGET > 0 ? Math.ceil(stillWaiting / DAILY_BUDGET) : 0
  const details = { reminded, sent: result.sent, failed: result.failed, waiting: stillWaiting, backlogDays, dailyBudget: DAILY_BUDGET, sentTodayBefore: sentToday, new: uniq(0), soon: uniq(1), week: uniq(2), quota: !!result.quotaExceeded, unrecorded: unrecorded.length }

  if (result.recordFailed) {
    const why = unrecorded.length
      ? `Emailed ${result.sent} people, then Supabase wouldn't save the send log, so sending paused and ${stillWaiting} people wait for tomorrow. ${unrecorded.length} of those sends are still unsaved: add them to email_sends from the Vercel log line [notify] UNRECORDED_SENDS or those people get the same email again tomorrow.`
      : `Emailed ${result.sent} people, then paused because Supabase was slow to save the send log (it saved on a retry). ${stillWaiting} people wait for tomorrow.`
    await logAgentRun('notify', unrecorded.length ? 'failed' : 'ok', why, details)
    return NextResponse.json({ ok: !unrecorded.length, ...details, reason: why }, { status: unrecorded.length ? 500 : 200 })
  }

  if (result.quotaExceeded) {
    const why = result.sent > 0
      ? `Resend stopped us mid-way: ${result.sent} people got today's email, ${stillWaiting} are first in line tomorrow. Check resend.com → Usage.`
      : `Resend refused to send (quota). ${stillWaiting} people are waiting. Check resend.com → Usage.`
    await logAgentRun('notify', 'failed', why, details)
    return NextResponse.json({ ok: false, ...details, error: why }, { status: 500 })
  }
  if (!result.success) {
    await logAgentRun('notify', 'failed', `Send failed for ${result.failed} people: ${JSON.stringify(result.error ?? '').slice(0, 200)}`, details)
    return NextResponse.json({ ok: false, ...details }, { status: 500 })
  }

  const summary = `emailed ${result.sent} people (${uniq(0)} new contests, ${uniq(1)} last-calls${uniq(2) ? `, ${uniq(2)} closing this week` : ''})` +
    (stillWaiting ? ` · ${stillWaiting} people wait for tomorrow's budget (~${backlogDays} day${backlogDays === 1 ? '' : 's'})` : '')
  await logAgentRun('notify', 'ok', summary, details)
  console.log(`[Cron] notify — ${summary}`)
  return NextResponse.json({ ok: true, ...details })
}
