import { NextRequest, NextResponse } from 'next/server'
import { track } from '@vercel/analytics/server'
import { supabaseAdmin } from '@/lib/supabase'
import { getSetting, logAgentRun, withDbRetry } from '@/lib/db-health'
import { sendPlainEmail } from '@/lib/email'
import { createCheckout, paymentsEnabled } from '@/lib/orders'
import { FREE_LISTING_DAYS, PLAN_NAME, PLAN_PRICE_USD, isPaidPlan, type Plan } from '@/lib/plans'

// Visitor submits a contest. We never publish it directly: the research robot
// verifies it against the official page first (it reads agent_runs task=submission).
// Abhi gets one email per submission (reply-to = the submitter).
//
// The form also carries a plan. Free waits a few days, then the daily
// submissions check (lib/submissions.ts) verifies and lists it.
// Standard and Featured save the same row, then open a Stripe Checkout for it
// and send the visitor there; the row is the order, and the Stripe webhook
// marks it paid. A visitor who abandons the checkout is still in the free
// queue, and Abhi's email says which plan they were about to buy.
//
// Both legs are awaited on purpose. Vercel freezes the function the moment the
// response goes out, so a fire-and-forget send never reached Resend: five real
// submissions in Sep 2026 landed in the database with no email behind them.

export const runtime = 'nodejs'
export const maxDuration = 30

const CONTACT_EMAIL = 'abhixchawla@gmail.com'
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://aifilmcontests.com'

const clean = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)

export async function POST(request: NextRequest) {
  try {
    const b = await request.json()
    if (b.website) return NextResponse.json({ ok: true }) // honeypot field: bots fill it, people don't

    const name = clean(b.name, 200)
    const url = clean(b.url, 500)
    const email = clean(b.email, 200).toLowerCase()
    const organizer = clean(b.organizer, 200)
    const deadline = clean(b.deadline, 20)
    const prize = clean(b.prize, 200)
    const fee = clean(b.fee, 100)
    const notes = clean(b.notes, 2000)
    const role = clean(b.role, 40)
    // A paid plan only exists while Stripe is connected; otherwise everything is free.
    const plan: Plan = isPaidPlan(b.plan) && paymentsEnabled() ? b.plan : 'free'

    if (!name || !/^https?:\/\/\S+\.\S+/.test(url)) {
      return NextResponse.json({ error: 'Please give the contest name and its official web address.' }, { status: 400 })
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid email so we can tell you when it is live.' }, { status: 400 })
    }

    // `plan` is only written once the plans exist. The research robot reads its
    // presence as "this came through the plan picker": no plan field means a
    // submission from before, handled the way it always was.
    const details = { name, url, organizer, deadline, prize, fee, notes, role, email, ...(paymentsEnabled() ? { plan } : {}), submittedAt: new Date().toISOString() }
    const summary = `Contest submitted by a visitor: ${name} — ${url}${organizer ? ` (${organizer})` : ''}${deadline ? `, deadline ${deadline}` : ''}${role ? ` [${role}]` : ''}${plan !== 'free' ? ` [picked ${plan}, not paid yet]` : ''}`

    // 1. Save it. The research robot reads this row on its next run.
    let saved = false
    let orderId: string | null = null
    try {
      const { data, error } = await withDbRetry(signal => supabaseAdmin.from('agent_runs').insert({
        task: 'submission',
        status: 'ok',
        summary: summary.slice(0, 2000),
        details,
      }).select('id').abortSignal(signal).single())
      if (error) console.error('[submit] save failed:', error.message)
      saved = !error
      orderId = (data as { id?: string } | null)?.id ?? null
    } catch (e) {
      console.error('[submit] save threw:', e)
    }

    // 1b. A paid plan: open the checkout for this row. Only with a saved row,
    // because the row is what the payment gets attached to.
    let checkoutUrl: string | null = null
    if (isPaidPlan(plan) && orderId) {
      try {
        checkoutUrl = (await createCheckout({
          kind: 'submission', orderId, plan, contestName: name, email, origin: request.nextUrl.origin,
        })).url
      } catch (e) {
        console.error('[submit] checkout failed:', e instanceof Error ? e.message : e)
      }
    }
    const paymentFailed = isPaidPlan(plan) && !checkoutUrl

    // 2. Tell Abhi. Awaited, so the function stays alive until Resend answers.
    const to = process.env.REPORT_TO_EMAIL || (await getSetting('report_to_email')) || CONTACT_EMAIL
    const result = await sendPlainEmail({
      to,
      replyTo: email,
      kind: 'custom',
      subject: `New contest submission: ${name}`,
      text: [
        `Someone submitted a contest on ${SITE_URL}/submit.`, ``,
        `Contest:   ${name}`,
        `URL:       ${url}`,
        `Organizer: ${organizer || '-'}`,
        `Deadline:  ${deadline || '-'}`,
        `Prize:     ${prize || '-'}`,
        `Fee:       ${fee || '-'}`,
        `From:      ${email} (${role || 'not stated'})`,
        isPaidPlan(plan)
          ? `Plan:      ${PLAN_NAME[plan]} ($${PLAN_PRICE_USD[plan]}). ${checkoutUrl ? 'They are at the Stripe checkout now. You get a second email if they pay.' : 'The Stripe checkout failed to open, so they could not pay. Send them a payment link.'}`
          : `Plan:      Free`,
        ``,
        `Notes:`, notes || '-', ``,
        !saved
          ? `WARNING: the database save failed, so this email is the only copy. Add it by hand.`
          : isPaidPlan(plan)
            ? `Saved. Once paid, the submissions check lists it on its next run (twice a day). If they don't pay, they get one reminder, and it is listed as a free listing after ${FREE_LISTING_DAYS} days.`
            : `Saved to the free queue. It is checked against its official page and listed after ${FREE_LISTING_DAYS} days if it is a real contest, with no emails to subscribers. The submitter is told when it is live.`,
        ...(orderId && paymentsEnabled() ? [
          ``,
          `Payment links for this submission, if you want to send one:`,
          `Standard $${PLAN_PRICE_USD.standard}: ${SITE_URL}/api/checkout?order=${orderId}&plan=standard`,
          `Featured $${PLAN_PRICE_USD.featured}: ${SITE_URL}/api/checkout?order=${orderId}&plan=featured`,
        ] : []),
        ``,
        `Reply to this email to answer the submitter.`,
      ].join('\n'),
    }).catch(err => {
      console.error('[submit] notify email threw:', err)
      return null
    })
    const emailed = !!result?.success && result.sent > 0
    if (!emailed) {
      console.error('[submit] notify email failed:', result?.error ?? 'no result')
      await logAgentRun('notify', 'failed', `Submission email to ${to} did not go out: ${name}`, {
        name, url, email, saved, error: String(result?.error ?? 'unknown'),
      })
    }

    if (!saved && !emailed) {
      return NextResponse.json(
        { error: `We could not record that just now. Please try again in a minute, or email the details to ${CONTACT_EMAIL}.` },
        { status: 500 },
      )
    }
    await track('submit_contest', { role: role || 'not stated', saved, emailed, plan }).catch(() => {})
    // The id lets the success screen offer a payment link for this same submission.
    return NextResponse.json({ ok: true, plan, checkoutUrl, paymentFailed, orderId: paymentsEnabled() ? orderId : null })
  } catch (error) {
    console.error('[submit] error:', error)
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
  }
}
