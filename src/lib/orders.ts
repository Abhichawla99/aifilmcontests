import { supabaseAdmin } from './supabase'
import { getSetting, isMissingRelation, logAgentRun, withDbRetry } from './db-health'
import { sendPlainEmail } from './email'
import { setPinnedContest } from './pack'
import { FEATURED_DAYS, LAST_CALL_DAYS, PLAN_NAME, PLAN_PRICE_USD, isPaidPlan, type PaidPlan, type Plan } from './plans'

// Paid listings, end to end. Server-only.
//
// An order is the visitor's submission itself: the agent_runs row
// (task = 'submission') the /submit form has always written. Its `details`
// gain the plan and, once Stripe confirms, the payment. No orders table, so
// taking money never depends on a migration having been pasted; Stripe stays
// the record of the money, this row is the record of what we owe for it.
//
// The flow:
//   /api/submit      saves the row, opens a Stripe Checkout for a paid plan
//   webhook          marks the row paid, tells Abhi and the organizer
//   research robot   lists paid rows first, copies plan + submission_id onto the contest
//   notify cron      activatePaidListings(): pins Featured, emails "you're live",
//                    then sends the Featured plan's dedicated email
//
// No Stripe SDK: two form-encoded calls to the REST API are all this needs.

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://aifilmcontests.com'
const CONTACT_EMAIL = 'abhixchawla@gmail.com'

/** Both keys or nothing: a payment with no webhook behind it would never be recorded. */
export function paymentsEnabled(): boolean {
  return !!process.env.STRIPE_SECRET_KEY && !!process.env.STRIPE_WEBHOOK_SECRET
}

export async function ownerEmail(): Promise<string> {
  return process.env.REPORT_TO_EMAIL || (await getSetting('report_to_email')) || CONTACT_EMAIL
}

// ─── Stripe ───────────────────────────────────────────────────────────────────

async function stripe(path: string, body?: URLSearchParams): Promise<Record<string, unknown>> {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
      ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    },
    body: body?.toString(),
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  })
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null
  if (!res.ok || !json) {
    const msg = (json?.error as { message?: string } | undefined)?.message
    // The status rides along so a caller can tell a refused request (400) from a bad key.
    throw Object.assign(new Error(msg ?? `Stripe answered ${res.status}`), { stripeStatus: res.status })
  }
  return json
}

export type CheckoutRequest = {
  plan: PaidPlan
  contestName: string
  /** Where Stripe sends the buyer back to. The request's own origin, so previews work. */
  origin: string
  email?: string
} & (
  | { kind: 'submission'; orderId: string }
  | { kind: 'upgrade'; contestId: string }
)

/** Opens a Stripe Checkout page for one plan and returns its URL. Throws on any Stripe error. */
export async function createCheckout(req: CheckoutRequest): Promise<{ id: string; url: string }> {
  const origin = req.origin.replace(/\/$/, '')
  const p = new URLSearchParams()
  p.set('mode', 'payment')
  p.set('line_items[0][quantity]', '1')
  p.set('line_items[0][price_data][currency]', 'usd')
  p.set('line_items[0][price_data][unit_amount]', String(PLAN_PRICE_USD[req.plan] * 100))
  p.set('line_items[0][price_data][product_data][name]', `${PLAN_NAME[req.plan]} listing: ${req.contestName}`.slice(0, 240))
  p.set('line_items[0][price_data][product_data][description]',
    req.plan === 'featured'
      ? `AI Film Contests. Listed, pinned for ${FEATURED_DAYS} days, a dedicated email to every subscriber, and the last-call email.`
      : 'AI Film Contests. Listed within 24 hours, named in the new-contest email and the last-call email.')
  p.set('success_url', `${origin}/submit/thanks?session_id={CHECKOUT_SESSION_ID}`)
  p.set('allow_promotion_codes', 'true')
  p.set('metadata[kind]', req.kind)
  p.set('metadata[plan]', req.plan)
  p.set('payment_intent_data[description]', `${PLAN_NAME[req.plan]} listing: ${req.contestName}`.slice(0, 240))
  if (req.email) p.set('customer_email', req.email)
  if (req.kind === 'submission') {
    p.set('client_reference_id', req.orderId)
    p.set('metadata[order_id]', req.orderId)
    p.set('cancel_url', `${origin}/submit?canceled=1&order=${encodeURIComponent(req.orderId)}&plan=${req.plan}`)
  } else {
    p.set('client_reference_id', req.contestId)
    p.set('metadata[contest_id]', req.contestId)
    p.set('cancel_url', `${origin}/feature?contest=${encodeURIComponent(req.contestId)}`)
  }
  // The Stripe account sells other products too, so left alone the checkout
  // page and the card statement carry the account's name, not ours. These two
  // put our name on both. A suffix this short is never refused; Stripe trims it
  // to fit. They are cosmetic, so if Stripe refuses the request with them on,
  // open the checkout without them rather than lose the sale.
  const named = new URLSearchParams(p)
  named.set('branding_settings[display_name]', 'AI Film Contests')
  named.set('payment_intent_data[statement_descriptor_suffix]', 'AIFILMCONTESTS')
  let s: Record<string, unknown>
  try {
    s = await stripe('checkout/sessions', named)
  } catch (e) {
    if ((e as { stripeStatus?: number }).stripeStatus !== 400) throw e
    s = await stripe('checkout/sessions', p)
  }
  if (typeof s.url !== 'string' || typeof s.id !== 'string') throw new Error('Stripe returned no checkout URL')
  return { id: s.id, url: s.url }
}

export type CheckoutSummary = {
  paid: boolean
  plan: PaidPlan | null
  kind: 'submission' | 'upgrade' | null
  email: string | null
  amount: number
  currency: string
  orderId: string | null
  contestId: string | null
}

/** Reads a finished checkout back from Stripe. Null when the id is unknown or Stripe is unreachable. */
export async function readCheckout(sessionId: string): Promise<CheckoutSummary | null> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId) || !process.env.STRIPE_SECRET_KEY) return null
  try {
    return summarizeSession(await stripe(`checkout/sessions/${sessionId}`))
  } catch (e) {
    console.error('[orders] checkout read failed:', e instanceof Error ? e.message : e)
    return null
  }
}

export function summarizeSession(s: Record<string, unknown>): CheckoutSummary {
  const meta = (s.metadata ?? {}) as Record<string, string>
  return {
    paid: s.payment_status === 'paid' || s.payment_status === 'no_payment_required',
    plan: isPaidPlan(meta.plan) ? meta.plan : null,
    kind: meta.kind === 'submission' || meta.kind === 'upgrade' ? meta.kind : null,
    email: (s.customer_details as { email?: string } | undefined)?.email ?? (s.customer_email as string | null) ?? null,
    amount: Number(s.amount_total ?? 0),
    currency: String(s.currency ?? 'usd').toUpperCase(),
    orderId: meta.order_id ?? null,
    contestId: meta.contest_id ?? null,
  }
}

// ─── The order (a submission row) ─────────────────────────────────────────────

export type SubmissionDetails = {
  name: string
  url: string
  email: string
  organizer?: string
  deadline?: string
  prize?: string
  fee?: string
  notes?: string
  role?: string
  submittedAt?: string
  plan?: Plan
  /** ISO time Stripe confirmed the payment. Absent means unpaid. */
  paid_at?: string
  amount?: number
  currency?: string
  stripe_session?: string
  /** Set once the contest is live: by the notify cron for a paid plan, by the submissions check for a free one. */
  contest_id?: string
  listed_at?: string
  /** Marks left by the daily submissions check (lib/submissions.ts). */
  nudged_at?: string          // the one "your checkout isn't finished" email went out
  live_notice_at?: string     // a free submitter was told their contest is live
  offer_sent_at?: string      // the one-time note about paid plans, to people who submitted before them
  cloud_tries?: number        // times the check tried to verify the page itself
  cloud_note?: string         // why the last try didn't list it
  cloud_flagged_at?: string   // Abhi was emailed that a paid order needs a hand
}

export type Submission = { id: string; ran_at: string; summary: string | null; details: SubmissionDetails }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function getSubmission(id: string): Promise<Submission | null> {
  if (!UUID.test(id)) return null
  const { data, error } = await withDbRetry(signal => supabaseAdmin
    .from('agent_runs').select('id,ran_at,summary,details').eq('id', id).eq('task', 'submission').abortSignal(signal).maybeSingle())
  if (error || !data) return null
  return data as Submission
}

/** Merges `patch` into the row's details. jsonb has no partial update over REST, so read, merge, write. */
export async function patchSubmission(id: string, patch: Partial<SubmissionDetails>, summary?: string): Promise<Submission | null> {
  const row = await getSubmission(id)
  if (!row) return null
  const details = { ...row.details, ...patch }
  const { error } = await withDbRetry(signal => supabaseAdmin
    .from('agent_runs').update({ details, ...(summary ? { summary: summary.slice(0, 2000) } : {}) }).eq('id', id).abortSignal(signal))
  if (error) {
    console.error('[orders] submission update failed:', error.message)
    return null
  }
  return { ...row, details, summary: summary ?? row.summary }
}

// ─── Emails to the organizer and to Abhi ──────────────────────────────────────
//
// Plain text, one link at most, signed by a person. These go to a paying
// customer about their own order, so they are sent straight away from the
// webhook and the notify cron rather than held as drafts like the outreach.

const money = (cents: number, currency = 'USD') =>
  currency === 'USD' ? `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}` : `${(cents / 100).toFixed(2)} ${currency}`

const SIGN_OFF = `Abhi\nAI Film Contests`

function afterListing(plan: PaidPlan): string {
  return plan === 'featured'
    ? `After that it is pinned at the top of the directory for ${FEATURED_DAYS} days, every subscriber gets a dedicated email about it, and it leads the last-call email ${LAST_CALL_DAYS} days before your deadline.`
    : `After that, every subscriber is told about it in the next alert email, and again ${LAST_CALL_DAYS} days before your deadline.`
}

/** To the organizer, the moment Stripe confirms a payment for a contest we have not listed yet. */
export async function sendSubmissionReceipt(to: string, o: { name: string; plan: PaidPlan; amount: number; currency: string }) {
  const replyTo = await ownerEmail()
  return sendPlainEmail({
    to, replyTo, kind: 'custom',
    subject: `Payment received for ${o.name}`,
    text: [
      `Hi,`, ``,
      `Your ${money(o.amount, o.currency)} payment for the ${PLAN_NAME[o.plan]} listing of ${o.name} came through. Stripe emails the receipt separately.`, ``,
      `Next, we check the contest against its official page and list it within 24 hours. You get the link by email the day it goes live.`, ``,
      afterListing(o.plan), ``,
      `If we can't verify the contest on its official page, we refund the full amount.`, ``,
      `To fix or add anything, reply to this email.`, ``,
      SIGN_OFF,
    ].join('\n'),
  }).catch(e => { console.error('[orders] receipt email threw:', e); return null })
}

/** To the organizer, when they pay to feature a contest that is already listed. */
export async function sendUpgradeReceipt(to: string, o: { id: string; name: string; amount: number; currency: string; until: string }) {
  const replyTo = await ownerEmail()
  const untilLabel = new Date(o.until).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
  return sendPlainEmail({
    to, replyTo, kind: 'custom',
    subject: `${o.name} is featured on AI Film Contests`,
    text: [
      `Hi,`, ``,
      `Your ${money(o.amount, o.currency)} payment to feature ${o.name} came through. Stripe emails the receipt separately.`, ``,
      `The listing is pinned at the top of the directory now and stays there until ${untilLabel}: ${SITE_URL}/contests/${o.id}`, ``,
      `A dedicated email about it goes to every subscriber within a day, and it leads the last-call email ${LAST_CALL_DAYS} days before your deadline.`, ``,
      `To fix or add anything, reply to this email.`, ``,
      SIGN_OFF,
    ].join('\n'),
  }).catch(e => { console.error('[orders] upgrade receipt threw:', e); return null })
}

/** To the organizer, the day a paid submission goes live. */
async function sendLiveNotice(to: string, c: { id: string; name: string; plan: PaidPlan; deadline: string }) {
  const replyTo = await ownerEmail()
  const what = c.plan === 'featured'
    ? `It is pinned at the top of the directory for ${FEATURED_DAYS} days. A dedicated email about it goes to every subscriber within a day, and it leads the last-call email ${LAST_CALL_DAYS} days before your deadline (${c.deadline}).`
    : `Every subscriber is told about it in the next alert email, and again ${LAST_CALL_DAYS} days before your deadline (${c.deadline}).`
  return sendPlainEmail({
    to, replyTo, kind: 'custom',
    subject: `${c.name} is live on AI Film Contests`,
    text: [
      `Hi,`, ``,
      `${c.name} is live: ${SITE_URL}/contests/${c.id}`, ``,
      what, ``,
      `If anything in the listing is wrong, reply and we fix it the same day.`, ``,
      SIGN_OFF,
    ].join('\n'),
  }).catch(e => { console.error('[orders] live notice threw:', e); return null })
}

/** To Abhi, for every payment. */
export async function notifyOwnerOfSale(o: {
  kind: 'submission' | 'upgrade'; plan: PaidPlan; name: string; url?: string; payer: string | null; amount: number; currency: string; next: string
}) {
  const to = await ownerEmail()
  return sendPlainEmail({
    to, replyTo: o.payer ?? undefined, kind: 'custom',
    subject: `Paid ${money(o.amount, o.currency)}: ${o.name} (${PLAN_NAME[o.plan]})`,
    text: [
      `${o.payer ?? 'Someone'} paid ${money(o.amount, o.currency)} for the ${PLAN_NAME[o.plan]} plan.`, ``,
      `Contest: ${o.name}`,
      ...(o.url ? [`URL:     ${o.url}`] : []),
      `Type:    ${o.kind === 'upgrade' ? 'Featuring a contest that is already listed' : 'New submission'}`, ``,
      o.next,
    ].join('\n'),
  }).catch(e => { console.error('[orders] owner sale email threw:', e); return null })
}

// ─── Fulfilment: switch paid plans on once the contest is live ────────────────
//
// The research robot lists the contest and copies `plan`, `plan_paid_at` and
// `submission_id` onto its row. Everything after that happens here, on the
// next notify run, so the robot has three fields to get right and no emails
// to send: pin a Featured listing for its 30 days, put it in the welcome pack,
// tell the organizer it is live, and note the contest on the order.

type PaidRow = {
  id: string; name: string; plan: string | null; plan_paid_at: string | null; submission_id: string | null
  featured_until: string | null; organizer_email: string | null; deadline: string
}

export async function activatePaidListings(now = new Date()): Promise<{ activated: string[]; error?: string }> {
  const { data, error } = await withDbRetry(signal => supabaseAdmin
    .from('contests')
    .select('id,name,plan,plan_paid_at,submission_id,featured_until,organizer_email,deadline')
    .in('plan', ['standard', 'featured']).is('plan_live_at', null).in('status', ['open', 'upcoming'])
    .abortSignal(signal))
  if (error) return isMissingRelation(error) ? { activated: [] } : { activated: [], error: error.message }

  const activated: string[] = []
  for (const c of (data ?? []) as PaidRow[]) {
    if (!isPaidPlan(c.plan)) continue
    const update: Record<string, unknown> = { plan_live_at: now.toISOString() }
    if (c.plan === 'featured' && !(c.featured_until && new Date(c.featured_until) > now)) {
      update.featured = true
      update.featured_until = new Date(now.getTime() + FEATURED_DAYS * 86_400_000).toISOString()
      update.featured_paid_at = c.plan_paid_at ?? now.toISOString()
    }
    // Claim the row first: if this write fails, nothing below runs twice tomorrow.
    const { error: upErr } = await supabaseAdmin.from('contests').update(update).eq('id', c.id).is('plan_live_at', null)
    if (upErr) { console.error(`[orders] could not activate ${c.id}:`, upErr.message); continue }

    if (c.plan === 'featured') await setPinnedContest(c.id)
    const order = c.submission_id
      ? await patchSubmission(c.submission_id, { contest_id: c.id, listed_at: now.toISOString() })
      : null
    const to = order?.details.email || c.organizer_email
    if (to) await sendLiveNotice(to, { id: c.id, name: c.name, plan: c.plan, deadline: c.deadline })
    await logAgentRun('sale', 'ok', `${PLAN_NAME[c.plan]} listing is live: ${c.name}${to ? `, organizer told (${to})` : ', no organizer email on file'}`, { contestId: c.id, plan: c.plan })
    activated.push(c.id)
  }
  return { activated }
}

/** The Featured listing whose dedicated email is still owed, oldest first. Null when none, or before the migration. */
export async function spotlightDue(today: string): Promise<{ id: string } | null> {
  const { data, error } = await supabaseAdmin
    .from('contests').select('id')
    .eq('plan', 'featured').not('plan_live_at', 'is', null).is('spotlight_sent_at', null)
    .eq('status', 'open').gte('deadline', today)
    .order('plan_live_at', { ascending: true }).limit(1)
  if (error || !data?.length) return null
  return data[0] as { id: string }
}
