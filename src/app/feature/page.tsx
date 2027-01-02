import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { getContestsByStatus } from '@/lib/contests-db'
import { daysUntilDeadline, formatDeadline, timeLeftPhrase } from '@/lib/deadline'
import InnerLayout from '@/components/InnerLayout'
import { paymentsEnabled } from '@/lib/orders'
import { FEATURED_DAYS, LAST_CALL_DAYS, PLAN_PRICE_USD } from '@/lib/plans'
import { getContestTraffic, getReachStats } from '@/lib/stats'
import { siteUrl } from '@/lib/site-url'

// Rendered per request because it reads searchParams (?contest=); no
// `force-dynamic` needed for that. Its contests and subscriber count come
// from the shared caches in src/lib, so a view costs the database nothing.

// With Stripe connected (STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET) this page
// sells the Featured plan through our own checkout (/api/checkout). Before
// that it is the page it was: the old price, paid through a Payment Link if
// one is set, by email if not.
const NEW_PRICING = paymentsEnabled()
const PRICE_LABEL = NEW_PRICING ? `$${PLAN_PRICE_USD.featured} for ${FEATURED_DAYS} days` : process.env.FEATURED_PRICE_LABEL || '$49 for 30 days'
const PAY_LINK = process.env.STRIPE_PAYMENT_LINK || ''
const SITE_URL = siteUrl()

export const metadata: Metadata = {
  title: 'Feature your AI film contest — AI Film Contests',
  description: 'Put your AI film competition in front of the filmmakers who enter them. Pinned placement, a Featured badge, and a slot in the next subscriber email.',
  alternates: { canonical: `${SITE_URL}/feature` },
}

function payUrl(contestId: string) {
  if (NEW_PRICING) return `/api/checkout?contest=${encodeURIComponent(contestId)}`
  if (!PAY_LINK) return null
  const sep = PAY_LINK.includes('?') ? '&' : '?'
  return `${PAY_LINK}${sep}client_reference_id=${encodeURIComponent(contestId)}`
}

/* The picker speaks the same deadline language as every card on the site:
   the figure is what remains, the date beneath it is the proof — which is what
   the CSS for this column has always said it was. It used to say it with its
   own arithmetic, and that arithmetic was the one src/lib/deadline.ts exists to
   replace: `new Date('2026-12-05')` is midnight UTC, so flooring the difference
   lost a day on every row (Dec 5 read "1 day left" while the ticker at the top
   of the same site read "2d"), tomorrow read "17 hours left" out of a date that
   holds no hour, and today and last week both read "closing". It now asks the
   shared helper, like ContestCard and FeaturedSpotlight — including the sample
   card this page displays ten lines above the list. */
function deadlineLines(deadline: string) {
  const days = daysUntilDeadline(deadline)
  const left = timeLeftPhrase(days)
  const date = formatDeadline(deadline)
  // Past its day, a row stops counting down to nothing and leads with the date,
  // captioned, exactly as a card does.
  return left
    ? { figure: left, caption: date, urgent: days <= 7 }
    : { figure: date, caption: 'Deadline', urgent: false }
}

/* Contests arrive sorted by deadline. Month rules are the only wayfinding in a
   list this long, and they are what make the sort order visible at all. The
   label is read off the date string's own numerals, for the same reason
   formatDeadline is: parsed as an instant, a deadline of 2026-12-01 is midnight
   UTC, which is still November 30 west of Greenwich — and a row dated DEC 1 was
   filing itself under a NOVEMBER 2026 rule. */
function monthLabel(deadline: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(deadline.trim())
  const d = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12)) : new Date(deadline)
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

function byMonth<T extends { deadline: string }>(list: T[]) {
  const out: [string, T[]][] = []
  for (const c of list) {
    const label = monthLabel(c.deadline)
    const last = out[out.length - 1]
    if (last && last[0] === label) last[1].push(c)
    else out.push([label, [c]])
  }
  return out
}

export default async function FeaturePage({ searchParams }: { searchParams: Promise<{ contest?: string; error?: string }> }) {
  const { contest: contestId, error: payError } = await searchParams
  const open = await getContestsByStatus('open')
  const picked = contestId ? open.find(c => c.id === contestId) ?? null : null
  // Every read here is served from a shared cache (src/lib/contests-db.ts,
  // src/lib/stats.ts), so this page costs the database nothing between
  // refreshes. A number that could not be read is left out of the copy.
  const [reach, traffic] = await Promise.all([getReachStats(), picked ? getContestTraffic(picked.id) : null])

  const includes: React.ReactNode[] = NEW_PRICING
    ? [
        <>Pinned at the top of the directory for {FEATURED_DAYS} days</>,
        <>A <strong style={{ color: '#4338CA' }}>Featured</strong> badge on your listing and in search</>,
        <>One email about your contest alone, to every subscriber</>,
        <>First place in the last-call email, {LAST_CALL_DAYS} days before your deadline</>,
      ]
    : [
        <>Pinned in the homepage spotlight for 30 days</>,
        <>A <strong style={{ color: '#4338CA' }}>Featured</strong> badge on your listing and in search</>,
        <>A dedicated slot in the next email to every subscriber</>,
        <>Deadline verified daily and a last-call reminder sent 3 days before close</>,
      ]
  const steps: [string, string][] = NEW_PRICING
    ? [
        ['Pick your contest and pay', `${PRICE_LABEL}, one payment, no subscription.`],
        ['We pin it', 'Automatically, within minutes of payment.'],
        [`It runs for ${FEATURED_DAYS} days`, 'Pinned at the top of the directory with a Featured badge. The email to every subscriber goes out within a day.'],
      ]
    : [
        ['Pick your contest and pay', `${PRICE_LABEL}, one payment, no subscription.`],
        ['We pin it', 'Automatically, usually within minutes of payment — allow up to a day if anything needs a manual check.'],
        ['It runs for 30 days', 'Spotlighted on the homepage, a Featured badge on the listing, and a slot in the next subscriber email.'],
      ]

  const mailto = (name?: string) =>
    `mailto:abhixchawla@gmail.com?subject=${encodeURIComponent(`Feature ${name ?? 'my contest'} on AI Film Contests`)}`

  return (
    <InnerLayout>
      <div className="max-w-5xl mx-auto px-5 ftp-wrap">
        <p className="ftp-label">Feature a contest</p>

        <h1 className="ftp-title">
          Get more entries for {picked ? picked.name : 'your AI film contest'}.
        </h1>
        <p className="ftp-standfirst">
          {reach.visitors
            ? reach.quarter.visitors
              // "42,344 visitors in the 3 months to January 2, 20,389 of them in the last 30 days."
              ? `The site had ${reach.quarter.visitors.fig} ${reach.quarter.visitors.cap}, ${reach.visitors.count.toLocaleString('en-US')} of them in the last 30 days. `
              : `The site had ${reach.visitors.count.toLocaleString('en-US')} ${reach.visitors.caption.replace(/^(visits|visitors) to the site /, '$1 ')}. `
            : ''}
          AI filmmakers come here to find contests to enter, and featuring puts yours where they look first.
        </p>

        {picked && traffic && traffic.views >= 100 && (
          <>
            <div className="feat-cap">Your listing, last {reach.windowDays} days</div>
            <ul className="feat-inc">
              <li><strong>{traffic.views.toLocaleString('en-US')}</strong> {traffic.views === 1 ? 'person' : 'people'} opened its page on this site</li>
              <li><strong>{traffic.clicks.toLocaleString('en-US')}</strong> clicked through to your own page</li>
            </ul>
          </>
        )}

        <div className="feat-cap">What featuring includes</div>
        <ul className="feat-inc">
          {includes.map((item, i) => <li key={i}>{item}</li>)}
        </ul>

        <div style={{ marginBottom: 28 }}>
          <div className="feat-cap">How it works</div>
          <ol className="feat-steps">
            {steps.map(([title, body], i) => (
              <li key={title}>
                <span className="feat-step-n">Step {i + 1}</span>
                <span className="feat-step-t">{title}</span>
                <span className="feat-step-b">{body}</span>
              </li>
            ))}
          </ol>
          <Image
            src="/feature-spotlight-example.png"
            alt="The homepage spotlight card as it appears live on aifilmcontests.com"
            width={420}
            height={506}
            sizes="320px"
            style={{ width: '100%', maxWidth: 320, height: 'auto', borderRadius: 16, border: '1px solid rgba(27,25,22,0.07)', boxShadow: '0 1px 2px rgba(27,25,22,0.04), 0 18px 40px -22px rgba(27,25,22,0.16)', display: 'block' }}
          />
          <div style={{ fontSize: 12, color: '#8B867C', marginTop: 8 }}>
            {NEW_PRICING
              ? 'The homepage spotlight, live right now. It shows the most recently featured contest.'
              : 'The homepage spotlight, live right now — this is exactly what a featured contest gets.'}
          </div>
        </div>

        {payError && (
          <div className="sbp-note" role="alert">
            <p className="sbp-note-head">The payment page did not open</p>
            <p>Nothing was charged. Try again in a minute, or email <a href="mailto:abhixchawla@gmail.com">abhixchawla@gmail.com</a> and we will sort it out.</p>
          </div>
        )}

        <div className="feat-cap" style={{ marginBottom: 0 }}>Price</div>
        <div className="feat-price">
          <div>
            <div className="feat-price-fig">{PRICE_LABEL}</div>
            <div className="feat-price-note">{NEW_PRICING ? `One payment. No subscription. The listing stays up after the ${FEATURED_DAYS} days.` : 'One payment. No subscription. Listing stays free forever.'}</div>
          </div>
          <div className="feat-price-cta">
            {picked ? (
              payUrl(picked.id)
                ? <a href={payUrl(picked.id)!} data-track="feature_pay" rel="nofollow" className="feat-btn">Feature {picked.name.length > 28 ? 'this contest' : picked.name} →</a>
                : <a href={mailto(picked.name)} data-track="feature_email" className="feat-btn">Email us to feature it →</a>
            ) : (
              <a href="/submit" className="feat-btn is-quiet">{NEW_PRICING ? 'Not listed yet? Submit it →' : 'Not listed yet? Submit it (free) →'}</a>
            )}
          </div>
        </div>

        {!picked && (
          <>
            <h2 style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 19, fontWeight: 700, color: '#1B1916', margin: '4px 0 6px', letterSpacing: '-0.015em' }}>
              Pick your contest
            </h2>
            {open.length > 0 && (
              <p style={{ fontSize: 13.5, lineHeight: 1.6, color: '#7A7469', margin: '0 0 22px' }}>
                All {open.length} contest{open.length === 1 ? '' : 's'} open right now, closing soonest first.
              </p>
            )}

            {open.length === 0 ? (
              <div className="feat-empty">
                <p style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 16, fontWeight: 600, color: '#1B1916', marginBottom: 6 }}>
                  No contest is open right now
                </p>
                <p style={{ fontSize: 14, color: '#7A7469', marginBottom: 16, lineHeight: 1.6 }}>
                  {NEW_PRICING
                    ? 'New ones go up most mornings. Send yours over and you can feature it from here once it is listed.'
                    : 'New ones go up most mornings. Send yours over and it gets listed free, then you can feature it from here.'}
                </p>
                <Link href="/submit" className="btn">Submit a contest</Link>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 30 }}>
                {byMonth(open).map(([label, list]) => {
                  const id = 'feat-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-')
                  return (
                    <section key={label} aria-labelledby={id}>
                      <h3 id={id} className="cbg">
                        <span className="cbg-label">{label}</span>
                        <span className="cbg-count" aria-hidden="true">{list.length}</span>
                        <span className="sr-only">, {list.length} contest{list.length === 1 ? '' : 's'}</span>
                        <span className="cbg-rule" aria-hidden="true" />
                      </h3>
                      <div className="feat-list">
                        {list.map(c => {
                          const d = deadlineLines(c.deadline)
                          return (
                            <Link
                              key={c.id}
                              href={`/feature?contest=${encodeURIComponent(c.id)}`}
                              className={`feat-row${d.urgent ? ' feat-urgent' : ''}`}
                            >
                              <span className="feat-name">{c.name}</span>
                              <span className="feat-org">{c.organizer}</span>
                              <span className="feat-when">
                                <span className="feat-left">{d.figure}</span>
                                <span className="feat-date">{d.caption}</span>
                              </span>
                              <span className="feat-go" aria-hidden="true">→</span>
                              <span className="sr-only">Feature this contest</span>
                            </Link>
                          )
                        })}
                      </div>
                    </section>
                  )
                })}
              </div>
            )}
          </>
        )}

        <p style={{ fontSize: 13, color: '#8B867C', lineHeight: 1.7, marginTop: 36 }}>
          Every contest on this site is verified daily. Featuring is optional and never affects whether a contest is listed.
          Questions or corrections: <a href="mailto:abhixchawla@gmail.com" style={{ color: '#7A7469' }}>abhixchawla@gmail.com</a>.
        </p>
      </div>
    </InnerLayout>
  )
}
