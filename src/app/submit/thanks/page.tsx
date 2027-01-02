import type { Metadata } from 'next'
import Link from 'next/link'
import InnerLayout from '@/components/InnerLayout'
import { getContestById } from '@/lib/contests-db'
import { getSubmission, readCheckout } from '@/lib/orders'
import { FEATURED_DAYS, LAST_CALL_DAYS, PLAN_NAME } from '@/lib/plans'

// Where Stripe sends an organizer after paying. Rendered per request because
// it reads ?session_id=, and it asks Stripe what was actually paid rather than
// trusting the address bar. The webhook does the real work; this page only
// says what was bought and what happens next.

export const metadata: Metadata = {
  title: 'Payment received — AI Film Contests',
  robots: { index: false, follow: false },
}

const money = (cents: number, currency: string) =>
  currency === 'USD' ? `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}` : `${(cents / 100).toFixed(2)} ${currency}`

type Step = [title: string, body: string]

export default async function ThanksPage({ searchParams }: { searchParams: Promise<{ session_id?: string; paid?: string }> }) {
  const { session_id, paid } = await searchParams
  const checkout = session_id ? await readCheckout(session_id) : null

  let name: string | null = null
  if (checkout?.orderId) name = (await getSubmission(checkout.orderId))?.details.name ?? null
  else if (checkout?.contestId) name = (await getContestById(checkout.contestId))?.name ?? null

  const confirmed = !!checkout?.paid && !!checkout.plan
  const plan = checkout?.plan ?? null
  const isUpgrade = checkout?.kind === 'upgrade'

  const steps: Step[] = !confirmed || !plan ? [] : isUpgrade
    ? [
        ['It is pinned now', `At the top of the directory, with a Featured badge, for ${FEATURED_DAYS} days.`],
        ['One email about it alone', 'Goes to every subscriber within a day.'],
        ['First in the last call', `It leads the last-call email ${LAST_CALL_DAYS} days before your deadline.`],
      ]
    : [
        ['We verify it', 'We check the contest against its official page. If we can’t verify it, we refund you in full.'],
        ['It goes live within 24 hours', 'You get an email with the link the day it is listed.'],
        plan === 'featured'
          ? [`Pinned for ${FEATURED_DAYS} days, with its own email`, `It sits at the top of the directory with a Featured badge, every subscriber gets one email about it alone, and it leads the last-call email ${LAST_CALL_DAYS} days before your deadline.`]
          : ['Subscribers hear about it twice', `It is named in the next alert email, and again in the last-call email ${LAST_CALL_DAYS} days before your deadline.`],
      ]

  return (
    <InnerLayout>
      <div className="max-w-5xl mx-auto px-5 ftp-wrap">
        {confirmed && plan ? (
          <>
            <p className="ftp-label">Payment received</p>
            <h1 className="ftp-title">{name ? `${name} is paid for.` : 'Your listing is paid for.'}</h1>
            <p className="ftp-standfirst">
              {money(checkout!.amount, checkout!.currency)} for the {PLAN_NAME[plan]} {isUpgrade ? 'placement' : 'listing'}.
              {checkout!.email ? ` Stripe has emailed the receipt to ${checkout!.email}.` : ' Stripe emails the receipt.'}
            </p>
            <div className="feat-cap">What happens next</div>
            <ol className="feat-steps">
              {steps.map(([title, body], i) => (
                <li key={title}>
                  <span className="feat-step-n">Step {i + 1}</span>
                  <span className="feat-step-t">{title}</span>
                  <span className="feat-step-b">{body}</span>
                </li>
              ))}
            </ol>
          </>
        ) : paid ? (
          <>
            <p className="ftp-label">Already paid</p>
            <h1 className="ftp-title">This submission is already paid for.</h1>
            <p className="ftp-standfirst">Nothing more to do. You get an email with the link the day it is listed.</p>
          </>
        ) : (
          <>
            <p className="ftp-label">Payment</p>
            <h1 className="ftp-title">We could not confirm that payment yet.</h1>
            <p className="ftp-standfirst">
              If you paid, Stripe has emailed you a receipt and we have your order. There is nothing more to do.
              If you closed the payment page, your contest is still saved and you can <Link href="/submit" style={{ color: '#4338CA' }}>pick a plan again</Link>.
            </p>
          </>
        )}
        <p style={{ fontSize: 13, color: '#8B867C', lineHeight: 1.7, marginTop: 28 }}>
          Questions or a correction: <a href="mailto:abhixchawla@gmail.com" style={{ color: '#7A7469' }}>abhixchawla@gmail.com</a>.{' '}
          <Link href="/" style={{ color: '#7A7469' }}>Back to the directory</Link>.
        </p>
      </div>
    </InnerLayout>
  )
}
