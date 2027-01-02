import type { Metadata } from 'next'
import Link from 'next/link'
import InnerLayout from '@/components/InnerLayout'
import ReachStats from '@/components/ReachStats'
import { paymentsEnabled } from '@/lib/orders'
import { PLAN_PRICE_USD, roundedDown } from '@/lib/plans'
import { getReachStats } from '@/lib/stats'
import SubmitForm from './SubmitForm'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://aifilmcontests.com'

// Static, refreshed every fifteen minutes: the numbers come from shared caches
// (src/lib/stats.ts), and the form reads ?plan= and ?canceled= in the browser.
export const revalidate = 900

export async function generateMetadata(): Promise<Metadata> {
  return paymentsEnabled()
    ? {
        title: 'List your AI film contest — AI Film Contests',
        description: `List your AI film festival, contest or challenge. Free, or from $${PLAN_PRICE_USD.standard} to go live within 24 hours and be emailed to every filmmaker on our list.`,
        alternates: { canonical: `${SITE_URL}/submit` },
      }
    : {
        title: 'Submit an AI film contest — AI Film Contests',
        description: 'List your AI film festival, contest or challenge for free. We verify every listing against its official page and alert filmmakers when it opens.',
        alternates: { canonical: `${SITE_URL}/submit` },
      }
}

export default async function SubmitPage() {
  // Stripe not connected yet: the page is the free form it has always been.
  if (!paymentsEnabled()) return <FreeSubmitPage />

  const stats = await getReachStats()
  const subscribers = stats.subscribers ? roundedDown(stats.subscribers) : null

  return (
    <InnerLayout>
      <div className="max-w-5xl mx-auto px-5 sbp-wrap">
        <p className="sbp-label">Submit a contest</p>
        <h1 className="sbp-title">List your AI film contest.</h1>
        <p className="sbp-body">
          Give us the official page. We check the contest against it and list it. On a paid plan it is live within 24 hours
          and goes to {subscribers ? `the ${subscribers} AI filmmakers` : 'every AI filmmaker'} on our alert list.
        </p>

        <ReachStats stats={stats} />
        <SubmitForm paid subscribers={subscribers} />

        <aside className="sbp-aside">
          <div className="sbp-aside-block">
            <p className="sbp-aside-caption">Already listed</p>
            <p>
              If your contest is on the site already, you can <Link href="/feature">feature it</Link> for ${PLAN_PRICE_USD.featured}: pinned at the top of the directory, and one email about it to every subscriber.
            </p>
          </div>
          <div className="sbp-aside-block">
            <p className="sbp-aside-caption">Contact</p>
            <p>
              Prefer a person? Email Abhi at <a href="mailto:abhixchawla@gmail.com">abhixchawla@gmail.com</a> or message him on <a href="https://www.linkedin.com/in/abhixchawla" target="_blank" rel="noopener noreferrer">LinkedIn</a>.
            </p>
          </div>
        </aside>
      </div>
    </InnerLayout>
  )
}

function FreeSubmitPage() {
  return (
    <InnerLayout>
      <div className="max-w-5xl mx-auto px-5 sbp-wrap">
        <p className="sbp-label">Submit a contest</p>
        <h1 className="sbp-title">List a contest. Free, always.</h1>
        <p className="sbp-body">
          Running an AI film festival, contest or challenge? Or found one we missed? Give us the official page and we will verify it, list it, and alert filmmakers when it opens and before it closes.
          Organizers can also <Link href="/feature">feature a listing</Link> once it is live.
        </p>
        <SubmitForm />

        {/* Two different offers were sharing one unlabelled block of fine print: the
            only human contact route on the page, and the paid placement. Each now
            carries the caption idiom the rest of the site uses, and sits in body ink
            at a reading size — an address a stranger is meant to write to should not
            be the palest thing on the page. Captions reuse the footer's own words. */}
        <aside className="sbp-aside">
          <div className="sbp-aside-block">
            <p className="sbp-aside-caption">Contact</p>
            <p>
              Prefer a person? Email Abhi at <a href="mailto:abhixchawla@gmail.com">abhixchawla@gmail.com</a> or message him on <a href="https://www.linkedin.com/in/abhixchawla" target="_blank" rel="noopener noreferrer">LinkedIn</a>.
            </p>
          </div>
          <div className="sbp-aside-block">
            <p className="sbp-aside-caption">Featured listings</p>
            <p>
              Running the contest and want more entries? <Link href="/feature">Feature it</Link>: pinned on the homepage, a Featured badge, and a slot in the next email to every subscriber.
            </p>
          </div>
        </aside>
      </div>
    </InnerLayout>
  )
}
