import { NextRequest, NextResponse } from 'next/server'
import { getContestById } from '@/lib/contests-db'
import { createCheckout, getSubmission, paymentsEnabled } from '@/lib/orders'
import { isPaidPlan } from '@/lib/plans'

// A link that opens a Stripe Checkout, for the two cases that do not start on
// the /submit form:
//   ?order=<submission id>&plan=standard|featured
//        pay for a submission already in the queue. /submit links here after a
//        cancelled checkout, and Abhi's notification email carries the same
//        links to forward to an organizer.
//   ?contest=<contest id>
//        feature a contest that is already listed (/feature).
// Anything that cannot be paid for lands back on the page it came from.

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin
  const go = (path: string) => NextResponse.redirect(new URL(path, origin), 303)
  const q = request.nextUrl.searchParams
  const orderId = q.get('order')
  const contestId = q.get('contest')

  if (!paymentsEnabled()) return go(contestId ? `/feature?contest=${encodeURIComponent(contestId)}` : '/submit')

  try {
    if (orderId) {
      const plan = q.get('plan')
      const order = await getSubmission(orderId)
      if (!order || !isPaidPlan(plan)) return go('/submit')
      if (order.details.paid_at) return go('/submit/thanks?paid=1')
      const { url } = await createCheckout({
        kind: 'submission', orderId, plan, contestName: order.details.name, email: order.details.email, origin,
      })
      return NextResponse.redirect(url, 303)
    }
    if (contestId) {
      const contest = await getContestById(contestId)
      if (!contest || contest.status === 'closed') return go('/feature')
      const { url } = await createCheckout({ kind: 'upgrade', contestId, plan: 'featured', contestName: contest.name, origin })
      return NextResponse.redirect(url, 303)
    }
  } catch (e) {
    console.error('[checkout] failed:', e instanceof Error ? e.message : e)
    return go(contestId ? `/feature?contest=${encodeURIComponent(contestId)}&error=1` : '/submit?error=1')
  }
  return go('/submit')
}
