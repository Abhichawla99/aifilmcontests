import { NextRequest, NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { supabaseAdmin } from '@/lib/supabase'
import { isMissingRelation, logAgentRun } from '@/lib/db-health'
import { getSubmission, notifyOwnerOfSale, patchSubmission, sendSubmissionReceipt, sendUpgradeReceipt, summarizeSession } from '@/lib/orders'
import { setPinnedContest } from '@/lib/pack'
import { FEATURED_DAYS, PLAN_NAME } from '@/lib/plans'

// Stripe → us, when a checkout is paid. Three kinds of payment arrive here:
//
//   metadata.kind = submission   a contest submitted on /submit with a paid plan.
//        The order is the submission row (metadata.order_id). Mark it paid; the
//        research robot lists paid rows first and the notify cron does the rest.
//   metadata.kind = upgrade      Featured, for a contest that is already listed
//        (metadata.contest_id). Pin it now; the dedicated email goes out on the
//        next notify run.
//   no metadata                  the old Payment Link from /feature, which sends
//        the contest id as client_reference_id. Still honoured.
//
// Setup: Stripe → Developers → Webhooks → add https://aifilmcontests.com/api/webhooks/stripe
// for checkout.session.completed and checkout.session.async_payment_succeeded,
// then put the signing secret in Vercel as STRIPE_WEBHOOK_SECRET.
// No Stripe SDK needed: the signature is HMAC-SHA256 over "t.body" (hex).

export const runtime = 'nodejs'
export const maxDuration = 30
const LEGACY_FEATURE_DAYS = Number(process.env.FEATURED_DAYS || FEATURED_DAYS)

function verifyStripe(secret: string, header: string, body: string): boolean {
  const parts = Object.fromEntries(header.split(',').map(kv => kv.split('=') as [string, string]))
  const t = parts.t
  if (!t) return false
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')
  const exp = Buffer.from(expected)
  return header.split(',').some(kv => {
    const [k, v] = kv.split('=')
    if (k !== 'v1' || !v) return false
    const got = Buffer.from(v)
    return got.length === exp.length && crypto.timingSafeEqual(got, exp)
  })
}

const dollars = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`

/** Pins a listed contest for `days` from now, or from the end of a run it already has. */
async function featureContest(contestId: string, days: number, extra: Record<string, unknown> = {}) {
  const now = new Date()
  const { data: existing, error: readError } = await supabaseAdmin.from('contests').select('name,url,featured_until').eq('id', contestId).maybeSingle()
  // No such contest: nothing to pin, so write nothing.
  if (!existing && !readError) return { name: contestId, url: undefined as string | undefined, found: false, until: now.toISOString(), error: null }
  const base = existing?.featured_until && new Date(existing.featured_until as string) > now ? new Date(existing.featured_until as string) : now
  const until = new Date(base.getTime() + days * 86_400_000).toISOString()
  const core = { featured: true, featured_until: until, featured_paid_at: now.toISOString() }

  let { error } = await supabaseAdmin.from('contests').update({ ...core, ...extra }).eq('id', contestId)
  // Plan columns arrive with the 2027-01-02 migration, featured_until with the
  // 2026-09-07 one. Whatever is missing, still honour the purchase.
  if (error && isMissingRelation(error) && Object.keys(extra).length) {
    ;({ error } = await supabaseAdmin.from('contests').update(core).eq('id', contestId))
  }
  if (error && isMissingRelation(error)) {
    ;({ error } = await supabaseAdmin.from('contests').update({ featured: true }).eq('id', contestId))
  }
  return { name: (existing?.name as string) ?? contestId, url: existing?.url as string | undefined, found: !!existing, until, error }
}

export async function POST(request: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  const body = await request.text()
  if (!secret) return NextResponse.json({ error: 'STRIPE_WEBHOOK_SECRET not set' }, { status: 503 })
  const sig = request.headers.get('stripe-signature') ?? ''
  if (!sig || !verifyStripe(secret, sig, body)) return NextResponse.json({ error: 'Bad signature' }, { status: 401 })

  let evt: { type?: string; data?: { object?: Record<string, unknown> } }
  try { evt = JSON.parse(body) } catch { return NextResponse.json({ error: 'Bad JSON' }, { status: 400 }) }
  if (evt.type !== 'checkout.session.completed' && evt.type !== 'checkout.session.async_payment_succeeded') {
    return NextResponse.json({ received: true, ignored: evt.type })
  }

  const s = evt.data?.object ?? {}
  const sum = summarizeSession(s)
  // A bank transfer or similar completes the checkout before the money lands.
  // Wait for async_payment_succeeded rather than fulfilling an unpaid order.
  if (!sum.paid) return NextResponse.json({ received: true, waiting: 'payment not settled yet' })
  const { amount, currency, email: payer } = sum
  const paidLabel = currency === 'USD' ? dollars(amount) : `${amount / 100} ${currency}`

  // ── A paid submission ──────────────────────────────────────────────────────
  if (sum.kind === 'submission' && sum.plan && sum.orderId) {
    const order = await getSubmission(sum.orderId)
    if (!order) {
      await logAgentRun('sale', 'failed', `Payment received (${paidLabel}) for a submission we can't find (${sum.orderId}). Payer: ${payer ?? 'unknown'}. Refund or list by hand.`, { session: s.id, orderId: sum.orderId })
      return NextResponse.json({ received: true, warning: 'submission not found' })
    }
    // Stripe retries a webhook it thinks we missed. One payment, one set of emails.
    if (order.details.paid_at) return NextResponse.json({ received: true, already: true })

    const d = order.details
    const saved = await patchSubmission(sum.orderId, {
      plan: sum.plan, paid_at: new Date().toISOString(), amount, currency, stripe_session: String(s.id ?? ''),
    }, `PAID ${paidLabel} (${sum.plan}): ${d.name} — ${d.url}. List it first, with plan and submission_id on the contest row.`)
    if (!saved) {
      await logAgentRun('sale', 'failed', `Paid ${paidLabel} for ${d.name} (${PLAN_NAME[sum.plan]}) but the order could not be marked paid. Payer: ${payer ?? d.email}`, { session: s.id, orderId: sum.orderId })
      // 500 so Stripe delivers it again; nothing has been emailed yet.
      return NextResponse.json({ received: true, error: 'could not mark paid' }, { status: 500 })
    }

    await logAgentRun('sale', 'ok', `💰 ${PLAN_NAME[sum.plan]} listing sold: ${d.name} — ${paidLabel} from ${payer ?? d.email}. Waiting to be listed.`, {
      orderId: sum.orderId, plan: sum.plan, payer: payer ?? d.email, amount, currency,
    })
    await Promise.all([
      sendSubmissionReceipt(d.email, { name: d.name, plan: sum.plan, amount, currency }),
      notifyOwnerOfSale({
        kind: 'submission', plan: sum.plan, name: d.name, url: d.url, payer: payer ?? d.email, amount, currency,
        next: `They were promised a listing within 24 hours. The research robot lists paid submissions first on its next run. If the contest can't be verified on its official page, refund it in Stripe.`,
      }),
    ])
    return NextResponse.json({ received: true, orderId: sum.orderId, plan: sum.plan })
  }

  // ── Featured, for a contest that is already listed ─────────────────────────
  if (sum.kind === 'upgrade' && sum.contestId) {
    const now = new Date().toISOString()
    const r = await featureContest(sum.contestId, FEATURED_DAYS, { plan: 'featured', plan_paid_at: now, plan_live_at: now, spotlight_sent_at: null })
    if (r.error || !r.found) {
      await logAgentRun('sale', 'failed', `Paid ${paidLabel} to feature ${r.name} but could not mark it featured: ${r.error?.message ?? 'no such contest'}. Payer: ${payer ?? 'unknown'}`, { contestId: sum.contestId, payer })
      return NextResponse.json({ received: true, error: r.error?.message ?? 'no such contest' }, { status: r.found ? 500 : 200 })
    }
    await setPinnedContest(sum.contestId)
    await logAgentRun('sale', 'ok', `💰 Featured listing sold: ${r.name} — ${paidLabel} from ${payer ?? 'unknown'} (featured until ${r.until.slice(0, 10)})`, {
      contestId: sum.contestId, plan: 'featured', payer, amount, currency, until: r.until,
    })
    await Promise.all([
      payer ? sendUpgradeReceipt(payer, { id: sum.contestId, name: r.name, amount, currency, until: r.until }) : null,
      notifyOwnerOfSale({
        kind: 'upgrade', plan: 'featured', name: r.name, url: r.url, payer, amount, currency,
        next: `It is pinned now, until ${r.until.slice(0, 10)}. The dedicated email to every subscriber goes out on the next notify run.`,
      }),
    ])
    return NextResponse.json({ received: true, contestId: sum.contestId, featuredUntil: r.until })
  }

  // ── The old Payment Link, or a payment that isn't ours ─────────────────────
  // The old link sends the contest id as client_reference_id. Stripe delivers
  // every checkout on the account to this URL, so when the account also sells
  // something else, those payments arrive here too. A checkout with no plan
  // metadata and no contest we know is one of those: acknowledge it, record
  // nothing, keep the payer out of our logs. Only a Payment Link sale that we
  // can't place is worth a warning.
  const meta = (s.metadata ?? {}) as Record<string, string>
  const contestId = (s.client_reference_id as string) || meta.contest_id || null
  const viaLink = !!s.payment_link
  if (!contestId) {
    if (!viaLink) return NextResponse.json({ received: true, ignored: 'not a contest payment' })
    await logAgentRun('sale', 'failed', `Payment received (${paidLabel}) but no contest id attached. Payer: ${payer ?? 'unknown'}`, { session: s.id })
    return NextResponse.json({ received: true, warning: 'no contest id' })
  }
  const r = await featureContest(contestId, LEGACY_FEATURE_DAYS)
  if (r.error) {
    await logAgentRun('sale', 'failed', `Paid ${paidLabel} for ${r.name} but could not mark featured: ${r.error.message}`, { contestId, payer })
    return NextResponse.json({ received: true, error: r.error.message }, { status: 500 })
  }
  if (!r.found) {
    if (viaLink) await logAgentRun('sale', 'failed', `Payment received (${paidLabel}) for a contest id we don't have (${contestId}). Payer: ${payer ?? 'unknown'}`, { session: s.id, contestId })
    return NextResponse.json({ received: true, ignored: 'not a contest payment' })
  }
  await logAgentRun('sale', 'ok', `💰 Featured listing sold: ${r.name} — ${paidLabel} from ${payer ?? 'unknown'} (featured until ${r.until.slice(0, 10)})`, { contestId, payer, amount, currency, until: r.until })
  return NextResponse.json({ received: true, contestId, featuredUntil: r.until })
}
