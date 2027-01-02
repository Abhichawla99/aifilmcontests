import { supabaseAdmin } from './supabase'
import { logAgentRun, withDbRetry } from './db-health'
import { sendPlainEmail, type SendResult } from './email'
import { activatePaidListings, ownerEmail, patchSubmission, type Submission, type SubmissionDetails } from './orders'
import { callOpenRouter, fetchPageText, sanitize } from './research'
import { SUBMISSION_PLATFORM_DOMAINS, domainOf, duplicateSignal, isResolvedDuplicate, normalizeName, significantTokens } from './duplicate-signal.mjs'
import { FEATURED_DAYS, FREE_LISTING_DAYS, LAST_CALL_DAYS, PLAN_NAME, PLAN_PRICE_USD, isPaidPlan, roundedDown, type PaidPlan } from './plans'

// The daily look at every contest a visitor submitted on /submit.
//
// A submission is an agent_runs row (task = submission). This goes through the
// recent ones and does the next thing each one needs:
//
//   PAID, not listed yet    check it on its official page and list it now, with
//                           its plan on the contest row. activatePaidListings
//                           then pins it, tells the organizer and marks the
//                           order done. A paid order we can't verify is emailed
//                           to Abhi, once, and left for the research robot.
//   Picked a paid plan,     one email, at least an hour after they left the
//   never paid              checkout, with the way back to it. Once only.
//   FREE (or never paid)    nothing for FREE_LISTING_DAYS days. Then it is
//                           checked and listed as a free listing (on the site,
//                           left out of subscriber emails) and the submitter is
//                           told it is live.
//
// Nothing is listed on the submitter's word. Every listing here is read from
// the contest's own page first: it has to be a contest for AI-made film with a
// concrete deadline still ahead, the same bar the research robot uses. A third
// of what arrives on /submit is a tool's landing page or somebody's own film.
// What this can't verify stays with the research robot (robots/research.md,
// step 1b), which tries the same rows with a real browser.
//
// Rows with no `plan` in their details were submitted before the plans existed.
// They are the research robot's, as they always were, and this leaves them
// alone. offerToExistingSubmitters() writes to those people, once, by hand.

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://aifilmcontests.com'
const SIGN_OFF = `Abhi\nAI Film Contests`
const DAY = 86_400_000

const LOOKBACK_DAYS = 45
/** Leave someone alone while they may still be at the Stripe checkout. */
const NUDGE_AFTER_MS = 60 * 60_000
/** After a week the moment has passed; the submission is a free listing by then. */
const NUDGE_WINDOW_DAYS = 7
/** Tries at verifying one submission here before it is left to the research robot. */
const MAX_TRIES = 3
/** Stop starting page checks after this long, so the run ends inside its 300 seconds. */
const VERIFY_BUDGET_MS = 200_000
/** Don't offer Featured to a contest that closes sooner than this. */
const OFFER_MIN_DAYS_LEFT = 5

type ContestRow = {
  id: string; name: string; url: string | null; deadline: string | null; status: string | null
  plan: string | null; submission_id: string | null; organizer: string | null; organizer_email: string | null
  event_date: string | null; description: string | null; featured: boolean | null; featured_until: string | null
}
const CONTEST_COLS = 'id,name,url,deadline,status,plan,submission_id,organizer,organizer_email,event_date,description,featured,featured_until'

const ymd = (d: Date) => d.toISOString().slice(0, 10)
const fold = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const dateLabel = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const sent = (r: SendResult | null | undefined) => !!r?.success && r.sent > 0

// ─── Is this submission a contest we already list? ────────────────────────────

function urlKey(u: string | null | undefined): string {
  try {
    const x = new URL(String(u))
    return `${x.hostname.replace(/^www\./, '')}${x.pathname.replace(/\/+$/, '')}`.toLowerCase()
  } catch { return '' }
}

// Hosts where unrelated contests sit side by side. Sharing one proves nothing.
const SHARED_HOST = /(^|\.)(instagram\.com|facebook\.com|youtube\.com|youtu\.be|x\.com|twitter\.com|linkedin\.com|tiktok\.com|linktr\.ee|google\.com|forms\.gle|lu\.ma|luma\.com|eventbrite\.com|notion\.site|notion\.so|canva\.com|wixsite\.com|medium\.com|substack\.com|discord\.gg|discord\.com|t\.me)$/
const sharedHost = (h: string) => !h || SUBMISSION_PLATFORM_DOMAINS.has(h) || SHARED_HOST.test(h)

const isRunning = (c: ContestRow, today: string) =>
  (c.status === 'open' || c.status === 'upcoming') && !!c.deadline && c.deadline.slice(0, 10) >= today && !isResolvedDuplicate(c)

/**
 * The listing a submission is about, when we have one that is still taking
 * entries. Works from the name and address alone, because a submitter often
 * leaves the deadline blank. Last year's closed edition never matches.
 */
export function findRunningListing(d: { name: string; url: string }, contests: ContestRow[], today: string): { contest: ContestRow; how: string } | null {
  const running = contests.filter(c => isRunning(c, today))
  const name = normalizeName(fold(d.name))
  const host = domainOf(d.url)
  if (name) {
    // A name made only of words every contest uses ("AI Film Festival") is not
    // proof by itself: it has to be on the same site as well.
    const distinctive = significantTokens(fold(d.name)).size > 0
    const c = running.find(x => normalizeName(fold(x.name)) === name && (distinctive || (!sharedHost(host) && domainOf(x.url ?? '') === host)))
    if (c) return { contest: c, how: 'same name' }
  }
  const key = urlKey(d.url)
  // The same page. On a shared host the bare domain is everyone's, so a path is required there.
  if (key && (key.indexOf('/') > 0 || !sharedHost(host))) {
    const c = running.find(x => urlKey(x.url) === key)
    if (c) return { contest: c, how: 'same page' }
  }
  // The organizer's own site, and a name that shares a real word with ours
  // ("Cinema Shift Festival" and "Cinema Shift Festival Toronto"). The site
  // alone is not enough: one organizer can run two different contests on it.
  if (!sharedHost(host)) {
    const mine: string[] = []
    significantTokens(fold(d.name)).forEach((t: string) => mine.push(t))
    const c = running.find(x => {
      if (domainOf(x.url ?? '') !== host) return false
      const theirs = significantTokens(fold(x.name))
      return mine.some(t => theirs.has(t))
    })
    if (c) return { contest: c, how: 'same site, similar name' }
  }
  return null
}

// ─── Reading the official page ────────────────────────────────────────────────

type Verdict =
  | { ok: true; row: Record<string, unknown>; via: 'page' | 'perplexity' }
  /** `definite` is a clear no from the page itself; otherwise we could not tell, and another try may. */
  | { ok: false; reason: string; definite: boolean }

function rules(today: string): string {
  return `You check one web page for aifilmcontests.com, a directory of contests for AI-made films. Today is ${today}.

Decide whether the page is the official page of a contest, festival, award or challenge that takes AI-made films or videos, and read its facts. Go by the page alone.

It qualifies only if ALL of these are true:
- It is a contest, festival, award or challenge: people enter work and there is a result. A product page, an AI tool, a video platform, a course, or one person's own film does not qualify.
- It is for AI-made film or video, or it has a named AI category with its own call for entries.
- The page states a concrete deadline date for entries, and that date is after ${today}. "Rolling", "ongoing", "TBA" and "coming soon" do not count.

Return ONLY one JSON object and nothing else:
{
  "qualifies": true or false,
  "reason": "one short sentence saying why",
  "contest": null when it does not qualify, otherwise {
    "name": "the contest's name as the page writes it",
    "organizer": "who runs it",
    "description": "1 to 2 plain sentences of fact: what is made, with what, and what winners get. No praise.",
    "deadline": "YYYY-MM-DD",
    "submission_open": "YYYY-MM-DD, or null if entries are already open",
    "prize": "the prize exactly as written, or null if none is stated",
    "prize_details": ["First place: ..."],
    "categories": ["short-film"],
    "ai_tools_allowed": ["tool names, or Any AI tools"],
    "eligibility": "who can enter, or null",
    "entry_fee": "Free, or the fee as written, or null if not stated",
    "tags": [],
    "location": "city and country for an in-person event, or null",
    "event_date": "YYYY-MM-DD of the screening or ceremony, or null"
  }
}
Never fill in a fact that is not on the page.`
}

function parseObject(text: string): Record<string, unknown> | null {
  const m = text.match(/\{[\s\S]*\}/)
  if (!m) return null
  try {
    const o = JSON.parse(m[0])
    return o && typeof o === 'object' && !Array.isArray(o) ? o as Record<string, unknown> : null
  } catch { return null }
}

function within<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error(`${what} took longer than ${Math.round(ms / 1000)}s`)), ms))])
}

const strOrNull = (v: unknown, max: number): string | null => {
  const s = typeof v === 'string' ? v.trim() : ''
  return s && !/^(null|none|n\/a|unknown|not stated|not specified|tba|tbd)\.?$/i.test(s) ? s.slice(0, max) : null
}
const list = (v: unknown): string[] => Array.isArray(v) ? v.map(x => String(x).trim()).filter(Boolean).slice(0, 12) : []
const dateOrNull = (v: unknown): string | null => {
  const s = String(v ?? '').slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) ? s : null
}

/** "Dobogó AI Series Awards 2027" → dobogo-ai-series-awards-2027. A name with no year gets the deadline's. */
export function slugFor(name: string, deadline: string): string {
  const s = fold(name).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '')
  return /(^|-)(19|20)\d{2}$/.test(s) ? s : `${s}-${deadline.slice(0, 4)}`
}

/** Reads the submitted address and says whether it is a contest we would list, with its facts. */
export async function verifyOnOfficialPage(d: { name: string; url: string; organizer?: string }, today: string): Promise<Verdict> {
  if (!process.env.OPENROUTER_API_KEY) return { ok: false, reason: 'OPENROUTER_API_KEY is not set, so the page could not be read', definite: false }
  const page = await fetchPageText(d.url)
  const via: 'page' | 'perplexity' = page.method === 'direct' ? 'page' : 'perplexity'
  let raw: string
  try {
    raw = page.method === 'direct'
      ? await within(callOpenRouter([
          { role: 'system', content: rules(today) },
          { role: 'user', content: `Submitted as: ${d.name}\nAddress: ${d.url}\n\nPAGE TEXT:\n${page.text}` },
        ], 'openai/gpt-4o-mini', 1500), 45_000, 'Reading the page')
      // The site turned our fetch away. Perplexity has its own crawler and can usually read it.
      : await within(callOpenRouter([
          { role: 'system', content: rules(today) },
          { role: 'user', content: `Visit this page and read it, then answer for it: ${d.url}\nSubmitted as: ${d.name}` },
        ], 'perplexity/sonar-pro', 1500), 60_000, 'Reading the page through Perplexity')
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message.slice(0, 200) : 'the page could not be read', definite: false }
  }

  const o = parseObject(raw)
  if (!o) return { ok: false, reason: 'the page check gave no readable answer', definite: false }
  // A no from the page text is a no. A no from a crawler we can't see is worth a second look.
  const definite = via === 'page'
  const c = (o.contest && typeof o.contest === 'object' ? o.contest : null) as Record<string, unknown> | null
  if (o.qualifies !== true || !c) return { ok: false, reason: String(o.reason || 'the page is not a contest we list').slice(0, 300), definite }
  const deadline = dateOrNull(c.deadline)
  if (!deadline) return { ok: false, reason: 'the page gives no concrete deadline', definite }
  if (deadline <= today) return { ok: false, reason: `the deadline on the page (${deadline}) has passed`, definite }

  const name = (strOrNull(c.name, 200) ?? d.name).trim()
  const opens = dateOrNull(c.submission_open)
  return {
    ok: true, via,
    row: {
      id: slugFor(name, deadline),
      name,
      organizer: strOrNull(c.organizer, 200) ?? (d.organizer || '').trim(),
      description: strOrNull(c.description, 600) ?? '',
      deadline,
      submission_open: opens,
      prize: strOrNull(c.prize, 200),
      prize_details: list(c.prize_details),
      url: d.url,
      status: opens && opens > today ? 'upcoming' : 'open',
      categories: list(c.categories),
      ai_tools_allowed: list(c.ai_tools_allowed),
      eligibility: strOrNull(c.eligibility, 400),
      entry_fee: strOrNull(c.entry_fee, 100) ?? 'Not specified',
      featured: false,
      tags: list(c.tags),
      location: strOrNull(c.location, 120),
      event_date: dateOrNull(c.event_date),
    },
  }
}

/** The row we already have for this contest, running or closed, if there is one. */
function findDuplicate(row: Record<string, unknown>, contests: ContestRow[], submitterEmail: string): ContestRow | null {
  const a = { ...row, name: fold(row.name), organizer_email: submitterEmail }
  for (const c of contests) {
    if (isResolvedDuplicate(c)) continue
    if (c.id === row.id) return c
    if (duplicateSignal(a, { ...c, name: fold(c.name) })) return c
  }
  return null
}

// ─── The emails ───────────────────────────────────────────────────────────────
//
// Plain text, one link, signed by a person, replies go to Abhi. Each is sent
// once: the order row is stamped first, and the stamp comes off if the send
// fails, so a crash between the two can't send it twice.

const payPage = (orderId: string, plan: PaidPlan) => `${SITE_URL}/submit?canceled=1&order=${encodeURIComponent(orderId)}&plan=${plan}`

/** To someone who picked a paid plan and left the checkout. */
export function buildCheckoutReminder(o: { orderId: string; name: string; plan: PaidPlan }) {
  return {
    subject: `Your ${PLAN_NAME[o.plan]} listing for ${o.name} isn't paid yet`,
    text: [
      `Hi,`, ``,
      `You chose the ${PLAN_NAME[o.plan]} plan ($${PLAN_PRICE_USD[o.plan]}) for ${o.name} on AI Film Contests, but the payment wasn't completed, so you haven't been charged.`, ``,
      `Your submission is saved. You can finish here: ${payPage(o.orderId, o.plan)}`, ``,
      `If you'd rather not pay, there's nothing to do. It stays in the free queue, and we list it ${FREE_LISTING_DAYS} to ${FREE_LISTING_DAYS + 1} days after you submitted it, once we've checked it against your official page. Free listings aren't emailed to our subscribers.`, ``,
      `If you have a question, reply to this email.`, ``,
      SIGN_OFF,
    ].join('\n'),
  }
}

/** To a submitter whose contest went live without a paid plan. `free` is false when we already listed it ourselves. */
export function buildLiveNotice(o: { contestId: string; name: string; deadline: string | null; free: boolean }) {
  const link = `${SITE_URL}/contests/${o.contestId}`
  return {
    subject: `${o.name} is live on AI Film Contests`,
    text: [
      `Hi,`, ``,
      o.free ? `${o.name} is live: ${link}` : `${o.name} is on AI Film Contests: ${link}`, ``,
      ...(o.free ? [
        `It's a free listing, so it's on the site but we don't email it to our subscribers. If you want it in front of them${o.deadline ? ` before ${dateLabel(o.deadline)}` : ''}, reply and I'll send you the two paid options.`, ``,
      ] : []),
      `If anything in the listing is wrong, reply and we fix it the same day.`, ``,
      SIGN_OFF,
    ].join('\n'),
  }
}

/** To an organizer who submitted before the plans existed and whose contest is still taking entries. */
export function buildFeaturedOffer(o: { contestId: string; name: string; deadline: string; daysLeft: number; subscribers: number | null }) {
  const readers = o.subscribers ? `Our alerts go to ${roundedDown(o.subscribers)} AI filmmakers, and each of them gets` : `Every subscriber to our alerts gets`
  const pinned = o.daysLeft >= FEATURED_DAYS ? `for ${FEATURED_DAYS} days` : `until it closes`
  return {
    subject: `A new option for ${o.name} on AI Film Contests`,
    text: [
      `Hi,`, ``,
      `You submitted ${o.name} to AI Film Contests and it's listed. Entries close ${dateLabel(o.deadline)}.`, ``,
      `We've added a paid option for organizers who want more entries before the deadline. Featured is $${PLAN_PRICE_USD.featured}, one payment. ${readers} one email about your contest alone. The listing is also pinned at the top of the directory ${pinned}, and it leads the last-call email ${LAST_CALL_DAYS} days before you close.`, ``,
      `The details and the checkout are here: ${SITE_URL}/feature?contest=${encodeURIComponent(o.contestId)}`, ``,
      `Your free listing stays as it is either way. If anything on it is wrong, reply and I'll fix it the same day.`, ``,
      SIGN_OFF,
    ].join('\n'),
  }
}

async function sendOnce(
  orderId: string, stamp: 'nudged_at' | 'live_notice_at' | 'offer_sent_at', at: string,
  to: string, mail: { subject: string; text: string }, alsoSet: Partial<SubmissionDetails> = {},
): Promise<boolean> {
  const claimed = await patchSubmission(orderId, { ...alsoSet, [stamp]: at })
  if (!claimed) return false
  const replyTo = await ownerEmail()
  const r = await sendPlainEmail({ to, replyTo, kind: 'custom', subject: mail.subject, text: mail.text }).catch(e => {
    console.error('[submissions] email threw:', e)
    return null
  })
  if (sent(r)) return true
  await patchSubmission(orderId, { [stamp]: undefined })
  return false
}

// ─── The daily run ────────────────────────────────────────────────────────────

export type SubmissionRunReport = {
  ok: boolean
  dry: boolean
  /** Submissions that came through the plan picker in the last 45 days. */
  looked: number
  listed: string[]
  alreadyListed: string[]
  told: string[]
  nudged: string[]
  notYet: string[]
  couldNotVerify: string[]
  needsAbhi: string[]
  activated: string[]
  errors: string[]
}

export async function runSubmissionCheck(opts: { dry?: boolean; now?: Date; /** Rows to use instead of reading them, for tests. */ subs?: Submission[] } = {}): Promise<SubmissionRunReport> {
  const now = opts.now ?? new Date()
  const dry = !!opts.dry
  const today = ymd(now)
  const at = now.toISOString()
  const started = Date.now()
  const rep: SubmissionRunReport = { ok: true, dry, looked: 0, listed: [], alreadyListed: [], told: [], nudged: [], notYet: [], couldNotVerify: [], needsAbhi: [], activated: [], errors: [] }

  const since = new Date(now.getTime() - LOOKBACK_DAYS * DAY).toISOString()
  const [subsRes, contestsRes] = await Promise.all([
    opts.subs
      ? Promise.resolve({ data: opts.subs, error: null })
      : withDbRetry(signal => supabaseAdmin.from('agent_runs').select('id,ran_at,summary,details')
          .eq('task', 'submission').gte('ran_at', since).order('ran_at', { ascending: true }).limit(500).abortSignal(signal)),
    withDbRetry(signal => supabaseAdmin.from('contests').select(CONTEST_COLS).limit(5000).abortSignal(signal)),
  ])
  if (subsRes.error || contestsRes.error) {
    const msg = (subsRes.error ?? contestsRes.error)?.message ?? 'database read failed'
    return { ...rep, ok: false, errors: [msg] }
  }
  const contests = (contestsRes.data ?? []) as ContestRow[]
  // Paid orders first: they were promised 24 hours, and page checks stop when the time runs out.
  const subs = ((subsRes.data ?? []) as Submission[])
    .filter(s => s.details && s.details.plan && s.details.email && s.details.name && s.details.url)
    .sort((a, b) => Number(!!b.details.paid_at) - Number(!!a.details.paid_at))
  rep.looked = subs.length

  const flagged: { s: Submission; why: string }[] = []
  const outOfTime = () => Date.now() - started > VERIFY_BUDGET_MS

  /** Puts a paid plan on a contest we already list. activatePaidListings does the rest. */
  const putPlanOn = async (s: Submission, c: ContestRow, label: string) => {
    const d = s.details
    if (!isRunning(c, today)) { flagged.push({ s, why: `it matches ${c.id}, which is closed` }); return }
    if (isPaidPlan(c.plan) && c.submission_id !== s.id) {
      flagged.push({ s, why: `${c.id} already carries a paid plan from another payment, so this looks like a second payment for the same contest` })
      return
    }
    if (dry) { rep.alreadyListed.push(`${label} → would put ${d.plan} on ${c.id}`); return }
    const { error } = await supabaseAdmin.from('contests').update({
      plan: d.plan, plan_paid_at: d.paid_at, submission_id: s.id, plan_live_at: null, spotlight_sent_at: null,
      ...(c.organizer_email ? {} : { organizer_email: d.email }),
    }).eq('id', c.id)
    if (error) { rep.errors.push(`${label}: could not put the plan on ${c.id}: ${error.message}`); return }
    c.plan = d.plan ?? null; c.submission_id = s.id
    rep.alreadyListed.push(`${label} → ${d.plan} on ${c.id}`)
  }

  /** Marks a free submission live and tells its submitter. */
  const tellLive = async (s: Submission, c: ContestRow, label: string) => {
    const free = c.plan === 'free' && c.submission_id === s.id
    if (dry) { rep.told.push(`${label} → would be told ${c.id} is live`); return }
    const ok = await sendOnce(s.id, 'live_notice_at', at, s.details.email,
      buildLiveNotice({ contestId: c.id, name: c.name, deadline: c.deadline, free }),
      { contest_id: c.id, listed_at: s.details.listed_at ?? at })
    if (ok) rep.told.push(`${label} → ${c.id}`)
    else rep.errors.push(`${label}: listed as ${c.id} but the "it's live" email did not go out; tomorrow's run retries`)
  }

  for (const s of subs) {
    const d = s.details
    const label = `${d.name} [${s.id.slice(0, 8)}]`
    const age = now.getTime() - new Date(s.ran_at).getTime()
    const paid = !!d.paid_at && isPaidPlan(d.plan)
    const linked = contests.find(c => c.submission_id === s.id) ?? (d.contest_id ? contests.find(c => c.id === d.contest_id) : undefined)

    try {
      if (paid) {
        // Listed and on its plan: done, or activatePaidListings is about to finish it.
        if (linked && isPaidPlan(linked.plan)) continue
        // Listed free first, paid afterwards.
        if (linked) { await putPlanOn(s, linked, label); continue }
      } else {
        if (d.contest_id) {
          // Live, but the email telling them failed last time. Try for a few days, then let it go.
          const c = contests.find(x => x.id === d.contest_id)
          if (c && !d.live_notice_at && d.listed_at && now.getTime() - new Date(d.listed_at).getTime() < 3 * DAY) await tellLive(s, c, label)
          continue
        }
        // The research robot listed it. Tell them.
        if (linked) { await tellLive(s, linked, label); continue }

        // Picked a paid plan and never paid: one email with the way back.
        if (isPaidPlan(d.plan) && !d.nudged_at && age >= NUDGE_AFTER_MS && age <= NUDGE_WINDOW_DAYS * DAY) {
          if (dry) rep.nudged.push(`${label} → would be reminded about ${d.plan}`)
          else if (await sendOnce(s.id, 'nudged_at', at, d.email, buildCheckoutReminder({ orderId: s.id, name: d.name, plan: d.plan }))) rep.nudged.push(`${label} (${d.plan})`)
          else rep.errors.push(`${label}: the checkout reminder did not go out; the next run retries`)
        }
        if (age < FREE_LISTING_DAYS * DAY) { rep.notYet.push(`${label} (free, listed from day ${FREE_LISTING_DAYS})`); continue }
      }

      // From here on the submission needs a listing: a paid order now, a free one that has waited its days.
      const known = findRunningListing(d, contests, today)
      if (known) {
        if (paid) await putPlanOn(s, known.contest, label)
        else await tellLive(s, known.contest, label)
        continue
      }

      const tries = d.cloud_tries ?? 0
      if (tries >= MAX_TRIES) { rep.couldNotVerify.push(`${label}: ${d.cloud_note ?? 'not verified'} (left to the research robot)`); continue }
      if (dry) { rep.notYet.push(`${label} → would check ${d.url}`); continue }
      if (outOfTime()) { rep.notYet.push(`${label} (out of time this run)`); continue }

      const v = await verifyOnOfficialPage(d, today)
      if (!v.ok) {
        await patchSubmission(s.id, { cloud_tries: v.definite ? MAX_TRIES : tries + 1, cloud_note: v.reason })
        rep.couldNotVerify.push(`${label}: ${v.reason}`)
        if (paid && !d.cloud_flagged_at) flagged.push({ s, why: v.reason })
        continue
      }

      const dupe = findDuplicate(v.row, contests, d.email)
      if (dupe) {
        if (!isRunning(dupe, today)) {
          await patchSubmission(s.id, { cloud_tries: MAX_TRIES, cloud_note: `matches ${dupe.id}, which is closed` })
          rep.couldNotVerify.push(`${label}: matches ${dupe.id}, which is closed`)
          if (paid && !d.cloud_flagged_at) flagged.push({ s, why: `it matches ${dupe.id}, which is closed` })
        } else if (paid) await putPlanOn(s, dupe, label)
        else await tellLive(s, dupe, label)
        continue
      }

      const row = {
        ...sanitize(v.row),
        submission_id: s.id,
        ...(paid ? { plan: d.plan, plan_paid_at: d.paid_at, organizer_email: d.email } : { plan: 'free' }),
      }
      const { error } = await supabaseAdmin.from('contests').insert(row)
      if (error) {
        await patchSubmission(s.id, { cloud_tries: tries + 1, cloud_note: `could not save the listing: ${error.message}`.slice(0, 300) })
        rep.errors.push(`${label}: could not save the listing: ${error.message}`)
        continue
      }
      const added: ContestRow = {
        id: String(v.row.id), name: String(v.row.name), url: d.url, deadline: String(v.row.deadline), status: String(v.row.status),
        plan: paid ? (d.plan ?? null) : 'free', submission_id: s.id, organizer: String(v.row.organizer ?? ''), organizer_email: paid ? d.email : null,
        event_date: (v.row.event_date as string | null) ?? null, description: String(v.row.description ?? ''), featured: false, featured_until: null,
      }
      contests.push(added)
      rep.listed.push(`${label} → ${added.id} (${paid ? d.plan : 'free'}, read ${v.via === 'page' ? 'from the page' : 'through Perplexity'}, deadline ${added.deadline})`)
      if (!paid) await tellLive(s, added, label)
    } catch (e) {
      rep.errors.push(`${label}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300))
    }
  }

  // A paid order this couldn't place. One email to Abhi per order, ever.
  if (flagged.length && !dry) {
    const to = await ownerEmail()
    const r = await sendPlainEmail({
      to, kind: 'custom',
      subject: flagged.length === 1 ? `Paid listing needs a hand: ${flagged[0].s.details.name}` : `${flagged.length} paid listings need a hand`,
      text: [
        `The daily submissions check could not list ${flagged.length === 1 ? 'this paid order' : 'these paid orders'} by itself.`, ``,
        ...flagged.map(f => [
          `${f.s.details.name} (${PLAN_NAME[f.s.details.plan ?? 'free']}, paid by ${f.s.details.email})`,
          `${f.s.details.url}`,
          `Why: ${f.why}.`, ``,
        ].join('\n')),
        `The research robot tries the same orders on its next run with a real browser. If it can't verify one either, refund it in Stripe. They were promised a listing within 24 hours or their money back.`,
      ].join('\n'),
    }).catch(() => null)
    if (sent(r)) for (const f of flagged) await patchSubmission(f.s.id, { cloud_flagged_at: at })
  }
  for (const f of flagged) rep.needsAbhi.push(`${f.s.details.name} [${f.s.id.slice(0, 8)}]: ${f.why}`)

  // Pin, tell the organizer, close the order: for anything paid that is now listed.
  if (!dry) {
    const a = await activatePaidListings(now)
    rep.activated = a.activated
    if (a.error) rep.errors.push(`activating paid listings: ${a.error}`)
  }

  rep.ok = rep.errors.length === 0
  const did = rep.listed.length + rep.alreadyListed.length + rep.told.length + rep.nudged.length + rep.couldNotVerify.length + rep.needsAbhi.length + rep.activated.length + rep.errors.length
  if (!dry && did) {
    const bits = [
      rep.listed.length ? `listed ${rep.listed.length}` : '',
      rep.alreadyListed.length ? `put a plan on ${rep.alreadyListed.length} already listed` : '',
      rep.activated.length ? `${rep.activated.length} paid now live` : '',
      rep.told.length ? `told ${rep.told.length} free submitters they are live` : '',
      rep.nudged.length ? `${rep.nudged.length} checkout reminders` : '',
      rep.couldNotVerify.length ? `${rep.couldNotVerify.length} could not be verified` : '',
      rep.needsAbhi.length ? `${rep.needsAbhi.length} PAID NEED A HAND` : '',
      rep.errors.length ? `${rep.errors.length} errors` : '',
    ].filter(Boolean).join(', ')
    await logAgentRun('submission-check', rep.ok ? 'ok' : 'failed', `Submissions: ${bits}`, rep as unknown as Record<string, unknown>)
  }
  return rep
}

// ─── "Would this page be listed?" ─────────────────────────────────────────────

/** Runs the same checks a submission gets, for any address, and writes nothing. For testing the page reader. */
export async function checkPage(d: { name: string; url: string }, now = new Date()) {
  const today = ymd(now)
  const { data, error } = await withDbRetry(signal => supabaseAdmin.from('contests').select(CONTEST_COLS).limit(5000).abortSignal(signal))
  if (error) return { ok: false, error: error.message }
  const contests = (data ?? []) as ContestRow[]
  const known = findRunningListing(d, contests, today)
  const verdict = await verifyOnOfficialPage(d, today)
  const dupe = verdict.ok ? findDuplicate(verdict.row, contests, '') : null
  return {
    ok: true,
    alreadyListedAs: known ? `${known.contest.id} (${known.how})` : null,
    verdict,
    duplicateOf: dupe ? `${dupe.id} (${isRunning(dupe, today) ? 'running' : 'closed'})` : null,
  }
}

// ─── One-time: tell people who submitted before the plans about Featured ──────

const FREE_MAIL = /@(gmail|googlemail|yahoo|hotmail|outlook|live|icloud|me|proton|protonmail|aol|gmx|naver|qq|163|126|yandex|mail)\./i

export type OfferRecipient = {
  contestId: string; name: string; to: string; deadline: string; daysLeft: number; matchedBy: string
  orderIds: string[]; subject: string; text: string
}
export type OfferReport = { ok: boolean; sentMode: boolean; recipients: OfferRecipient[]; skipped: string[]; sent: string[]; errors: string[] }

/**
 * Works out who gets the Featured note: one email per contest that a visitor
 * submitted, that we list, and that is still taking entries. Dry unless `send`
 * is set, and a send must repeat the number of recipients the dry run showed,
 * so a list that changed in between is never mailed unseen.
 */
export async function offerToExistingSubmitters(opts: { send?: boolean; confirm?: number; subscribers: number | null; now?: Date }): Promise<OfferReport> {
  const now = opts.now ?? new Date()
  const today = ymd(now)
  const rep: OfferReport = { ok: true, sentMode: !!opts.send, recipients: [], skipped: [], sent: [], errors: [] }

  const [subsRes, contestsRes] = await Promise.all([
    withDbRetry(signal => supabaseAdmin.from('agent_runs').select('id,ran_at,summary,details')
      .eq('task', 'submission').order('ran_at', { ascending: true }).limit(1000).abortSignal(signal)),
    withDbRetry(signal => supabaseAdmin.from('contests').select(CONTEST_COLS).limit(5000).abortSignal(signal)),
  ])
  if (subsRes.error || contestsRes.error) {
    return { ...rep, ok: false, errors: [(subsRes.error ?? contestsRes.error)?.message ?? 'database read failed'] }
  }
  const contests = (contestsRes.data ?? []) as ContestRow[]
  const byContest: Record<string, OfferRecipient> = {}

  for (const s of (subsRes.data ?? []) as Submission[]) {
    const d = s.details
    if (!d || !d.name || !d.url || !d.email) continue
    const label = `${d.name} <${d.email}>`
    if (d.paid_at) { rep.skipped.push(`${label}: already paid`); continue }
    if (d.offer_sent_at) { rep.skipped.push(`${label}: already sent on ${d.offer_sent_at.slice(0, 10)}`); continue }
    if (/@example\.(com|org|net)$/i.test(d.email)) { rep.skipped.push(`${label}: a test address`); continue }

    const linked = contests.find(c => c.submission_id === s.id && isRunning(c, today))
    const found = linked ? { contest: linked, how: 'listed from this submission' } : findRunningListing(d, contests, today)
    if (!found) { rep.skipped.push(`${label}: not listed, or the contest has closed`); continue }
    const c = found.contest
    if (isPaidPlan(c.plan) || (c.featured && c.featured_until && new Date(c.featured_until) > now)) { rep.skipped.push(`${label}: ${c.id} is already on a paid plan`); continue }
    const daysLeft = Math.floor((new Date(`${c.deadline!.slice(0, 10)}T23:59:59Z`).getTime() - now.getTime()) / DAY)
    if (daysLeft < OFFER_MIN_DAYS_LEFT) { rep.skipped.push(`${label}: ${c.id} closes in ${daysLeft} days, too close to its deadline to offer it`); continue }
    // Only the people who run the contest: they said so, or they write from its own domain.
    const fromItsDomain = !FREE_MAIL.test(d.email) && !!domainOf(c.url ?? '') && d.email.toLowerCase().endsWith(`@${domainOf(c.url ?? '')}`)
    if (d.role !== 'organizer' && !fromItsDomain) { rep.skipped.push(`${label}: submitted as "${d.role || 'not stated'}", not the organizer`); continue }

    const prev = byContest[c.id]
    const mail = buildFeaturedOffer({ contestId: c.id, name: c.name, deadline: c.deadline!, daysLeft, subscribers: opts.subscribers })
    // Several submissions for one contest: one email, to whoever wrote last.
    byContest[c.id] = {
      contestId: c.id, name: c.name, to: d.email, deadline: c.deadline!.slice(0, 10), daysLeft, matchedBy: found.how,
      orderIds: [...(prev?.orderIds ?? []), s.id], subject: mail.subject, text: mail.text,
    }
  }
  rep.recipients = Object.keys(byContest).map(k => byContest[k]).sort((a, b) => a.deadline.localeCompare(b.deadline))

  if (!opts.send) return rep
  if (opts.confirm !== rep.recipients.length) {
    return { ...rep, ok: false, errors: [`Not sent. The list has ${rep.recipients.length} recipients and the request confirmed ${opts.confirm ?? 'none'}. Run it dry again and confirm that number.`] }
  }
  const at = now.toISOString()
  for (const r of rep.recipients) {
    // Stamp every order for this contest, so none of them brings the email back.
    const [first, ...rest] = r.orderIds.slice().reverse()
    for (const id of rest) await patchSubmission(id, { offer_sent_at: at })
    const ok = await sendOnce(first, 'offer_sent_at', at, r.to, { subject: r.subject, text: r.text })
    if (ok) rep.sent.push(`${r.name} → ${r.to}`)
    else {
      for (const id of rest) await patchSubmission(id, { offer_sent_at: undefined })
      rep.errors.push(`${r.name} → ${r.to}: did not go out`)
    }
  }
  rep.ok = rep.errors.length === 0
  await logAgentRun('submission-check', rep.ok ? 'ok' : 'failed', `Featured note to earlier submitters: sent ${rep.sent.length} of ${rep.recipients.length}`, { sent: rep.sent, errors: rep.errors })
  return rep
}
