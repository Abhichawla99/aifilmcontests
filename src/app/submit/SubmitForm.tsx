'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import snapshot from '@/data/contests-snapshot.json'
import { FEATURED_DAYS, FREE_LISTING_DAYS, LAST_CALL_DAYS, PLAN_NAME, PLAN_PRICE_USD, isPaidPlan, isPlan, type Plan } from '@/lib/plans'

type SnapshotContest = { id: string; name: string; url: string }

// Host + normalised path (query strings and trailing slashes stripped) so the
// three Migoo Video Challenge submissions this week -- same contest, three
// different `utm_source` values -- collapse to one key. A new edition can
// still share a landing page with an old one (waiff-la-2026 /
// waiff-la-usa-2026), so this only ever warns; it never blocks the submit.
function normalizeContestUrl(raw: string): string | null {
  try {
    const u = new URL(raw)
    const host = u.hostname.replace(/^www\./i, '').toLowerCase()
    const path = u.pathname.replace(/\/+$/, '') || '/'
    return `${host}${path}`
  } catch {
    return null
  }
}

const KNOWN_CONTESTS = new Map<string, { id: string; name: string }>(
  (snapshot.contests as SnapshotContest[]).reduce<Array<[string, { id: string; name: string }]>>(
    (acc, c) => {
      const key = normalizeContestUrl(c.url)
      if (key) acc.push([key, { id: c.id, name: c.name }])
      return acc
    },
    []
  )
)

function findExistingContest(raw: string) {
  const key = normalizeContestUrl(raw)
  return key ? KNOWN_CONTESTS.get(key) ?? null : null
}

const label: React.CSSProperties = {
  display: 'flex', alignItems: 'baseline', gap: 8, fontSize: 11, fontWeight: 600,
  letterSpacing: '0.08em', textTransform: 'uppercase', color: '#7A7469',
  marginBottom: 7, fontFamily: 'Space Grotesk, sans-serif',
}
const optionalMark: React.CSSProperties = {
  fontSize: 10, fontWeight: 500, letterSpacing: '0.04em', textTransform: 'none', color: '#A8A296',
}
const hint: React.CSSProperties = { fontSize: 12.5, lineHeight: 1.55, color: '#8B867C', margin: '7px 0 0' }
const legend: React.CSSProperties = {
  fontFamily: 'Space Grotesk, sans-serif', fontSize: 15, fontWeight: 700, color: '#1B1916',
  letterSpacing: '-0.01em', margin: 0,
}
const rule: React.CSSProperties = { border: 'none', borderTop: '1px solid #ECE9E2', margin: '30px 0 20px' }
const pair: React.CSSProperties = {
  display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 16,
}

function Optional() {
  return <span style={optionalMark}>optional</span>
}

/* What each plan is, in the words the emails and the Stripe receipt also use.
   Every line is something the code does: the research robot's queue order, the
   notify cron's two emails, the 30-day pin. Nothing here is a hope. */
const PLAN_CARDS: { id: Plan; price: string; unit: string; lines: string[] }[] = [
  {
    id: 'free', price: '$0', unit: '',
    lines: [`Listed in ${FREE_LISTING_DAYS} to ${FREE_LISTING_DAYS + 1} days, once we've checked it`, 'No emails to subscribers'],
  },
  {
    id: 'standard', price: `$${PLAN_PRICE_USD.standard}`, unit: 'one payment',
    lines: [
      'Listed within 24 hours',
      'Named in the new-contest email to every subscriber',
      `Named again in the last-call email, ${LAST_CALL_DAYS} days before your deadline`,
    ],
  },
  {
    id: 'featured', price: `$${PLAN_PRICE_USD.featured}`, unit: 'one payment',
    lines: [
      'Everything in Standard',
      `Pinned at the top of the directory for ${FEATURED_DAYS} days, with a Featured badge`,
      'One email about your contest alone, to every subscriber',
    ],
  },
]

const payLink = (order: string, plan: Plan) => `/api/checkout?order=${encodeURIComponent(order)}&plan=${plan}`

/** `paid` is true once Stripe is connected. Until then this is the free form it always was. */
export default function SubmitForm({ paid = false, subscribers = null }: { paid?: boolean; subscribers?: string | null }) {
  const [f, setF] = useState({ name: '', url: '', organizer: '', deadline: '', prize: '', fee: '', email: '', role: 'organizer', notes: '', website: '' })
  const [plan, setPlan] = useState<Plan>(paid ? 'standard' : 'free')
  const [planPicked, setPlanPicked] = useState(false)
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const [orderId, setOrderId] = useState<string | null>(null)
  const [paymentFailed, setPaymentFailed] = useState(false)
  // Back from a Stripe checkout that was closed without paying: /submit?canceled=1&order=…&plan=…
  const [unfinished, setUnfinished] = useState<{ order: string; plan: Plan } | null>(null)
  // Back from a payment link that Stripe would not open: /submit?error=1
  const [linkFailed, setLinkFailed] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF(p => ({ ...p, [k]: e.target.value }))
  const matchedContest = f.url.trim() ? findExistingContest(f.url.trim()) : null

  // Read the query string after mount, so the page itself stays static.
  useEffect(() => {
    if (!paid) return
    const q = new URLSearchParams(window.location.search)
    const want = q.get('plan')
    if (isPlan(want)) { setPlan(want); setPlanPicked(true) }
    const order = q.get('order')
    if (q.get('canceled') && order && isPaidPlan(want)) setUnfinished({ order, plan: want })
    if (q.get('error')) setLinkFailed(true)
  }, [paid])

  // Someone passing on a contest they found is not the buyer. Start them on
  // Free unless they have already chosen a plan themselves.
  const setRole = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const role = e.target.value
    setF(p => ({ ...p, role }))
    if (paid && !planPicked) setPlan(role === 'organizer' ? 'standard' : 'free')
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setStatus('loading'); setMessage('')
    try {
      const res = await fetch('/api/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, plan }) })
      const data = await res.json()
      if (!res.ok) { setStatus('error'); setMessage(data.error || 'Something went wrong.'); return }
      // A paid plan: the submission is saved, now go and pay for it.
      if (data.checkoutUrl) { window.location.href = data.checkoutUrl; return }
      setOrderId(data.orderId ?? null)
      setPaymentFailed(!!data.paymentFailed)
      setStatus('done')
    } catch { setStatus('error'); setMessage('Network error. Please try again.') }
  }

  // The success state is now the same object as the error state 70 lines below:
  // a 2px rule, a small-caps label, body text. It was the one filled, bordered,
  // 12px-radius box on the page — the shape the 2026-09-22 run took off the
  // subscribe form's success state — so it reuses that run's .sok-* classes
  // rather than growing a second grammar for the same outcome. Same words, same
  // order, split at the sentence break that was already there, and role="status"
  // so a success is announced the way the failure already is.
  if (status === 'done' && !paid) {
    return (
      <div className="sok sbok" role="status">
        <p className="sok-head">Got it. Thank you.</p>
        <div className="sok-step">
          <p className="sok-step-label">What happens next</p>
          <p className="sok-step-do">We check every contest against its official page before it goes live, usually within a day.</p>
          <p className="sok-step-why">If anything is unclear we will reply to the email you gave.</p>
        </div>
        <p className="sbok-more">
          Running it yourself? Once it is live you can <a href="/feature">feature it</a> to reach every subscriber.
        </p>
      </div>
    )
  }

  if (status === 'done') {
    const chosen = isPaidPlan(plan) ? plan : null
    return (
      <div className="sok sbok" role="status">
        <p className="sok-head">{paymentFailed ? 'Saved, but the payment page did not open.' : 'Got it. Thank you.'}</p>
        <div className="sok-step">
          <p className="sok-step-label">What happens next</p>
          {paymentFailed && chosen && orderId ? (
            <>
              <p className="sok-step-do">
                Your contest is saved. <a href={payLink(orderId, chosen)} data-track="submit_pay_retry">Open the payment page again</a> to finish the {PLAN_NAME[chosen]} listing.
              </p>
              <p className="sok-step-why">Until it is paid it sits in the free queue.</p>
            </>
          ) : (
            <>
              <p className="sok-step-do">It is in the free queue. We check it against its official page and list it in {FREE_LISTING_DAYS} to {FREE_LISTING_DAYS + 1} days, and email you when it is live.</p>
              <p className="sok-step-why">If anything is unclear we will reply to the email you gave.</p>
            </>
          )}
        </div>
        {orderId && !paymentFailed && (
          <p className="sbok-more">
            Want it live within 24 hours and in {subscribers ? `${subscribers} inboxes` : 'every subscriber’s inbox'}? Move this submission to{' '}
            <a href={payLink(orderId, 'standard')} data-track="submit_upgrade_standard">Standard (${PLAN_PRICE_USD.standard})</a> or{' '}
            <a href={payLink(orderId, 'featured')} data-track="submit_upgrade_featured">Featured (${PLAN_PRICE_USD.featured})</a>.
          </p>
        )}
      </div>
    )
  }

  return (
    <form onSubmit={submit} className={paid ? 'sbp-form' : undefined}>
      {unfinished && (
        <div className="sbp-note" role="status">
          <p className="sbp-note-head">Payment not finished</p>
          <p>
            Your contest is saved in the free queue. <a href={payLink(unfinished.order, unfinished.plan)} data-track="submit_pay_resume">Finish paying for {PLAN_NAME[unfinished.plan]} (${isPaidPlan(unfinished.plan) ? PLAN_PRICE_USD[unfinished.plan] : 0})</a>, or leave it there.
          </p>
        </div>
      )}

      {linkFailed && !unfinished && (
        <div className="sbp-note" role="alert">
          <p className="sbp-note-head">The payment page did not open</p>
          <p>
            Nothing was charged. Try the link again in a minute, or email <a href="mailto:abhixchawla@gmail.com">abhixchawla@gmail.com</a> and we will sort it out.
          </p>
        </div>
      )}

      {paid && (
        <>
          <h2 style={legend}>Pick a plan</h2>
          <div className="plans" role="radiogroup" aria-label="Plan">
            {PLAN_CARDS.map(c => (
              <label key={c.id} className={`plan${plan === c.id ? ' is-on' : ''}`}>
                <input type="radio" name="plan" value={c.id} checked={plan === c.id} onChange={() => { setPlan(c.id); setPlanPicked(true) }} />
                <span className="plan-name">{PLAN_NAME[c.id]}</span>
                <span className="plan-price">{c.price}{c.unit && <small>{c.unit}</small>}</span>
                <ul className="plan-list">
                  {c.lines.map(l => <li key={l}>{l}</li>)}
                </ul>
              </label>
            ))}
          </div>
          <p className="plans-note">
            Every listing is checked against its official page before it goes live and again each morning. If we can&rsquo;t verify a paid contest, we refund it in full.
          </p>
          <hr style={rule} />
        </>
      )}

      <div className={paid ? 'sbp-fields' : undefined}>
      {/* honeypot: hidden from people, filled by bots */}
      <input type="text" name="website" value={f.website} onChange={set('website')} tabIndex={-1} autoComplete="off" style={{ position: 'absolute', left: -9999, opacity: 0, height: 0 }} aria-hidden="true" />

      <h2 style={legend}>The two things we verify</h2>
      <div style={{ display: 'grid', gap: 18, marginTop: 16 }}>
        <div>
          <label style={label} htmlFor="name">Contest name</label>
          <input id="name" required className="input" value={f.name} onChange={set('name')} placeholder="e.g. Busan International AI Film Festival" />
        </div>
        <div>
          <label style={label} htmlFor="url">Official page</label>
          <input id="url" required type="url" className="input" value={f.url} onChange={set('url')} placeholder="https://" />
          <p style={hint}>We read this page before the listing goes live, and again every morning after that. A festival&rsquo;s own site or its FilmFreeway page both work.</p>
          {matchedContest && (
            <p style={{ ...hint, color: '#4338CA' }} role="status">
              We already list <Link href={`/contests/${matchedContest.id}`} style={{ color: '#4338CA', fontWeight: 600 }}>{matchedContest.name}</Link> from this page. Submit anyway if this is a different edition.
            </p>
          )}
        </div>
      </div>

      <hr style={rule} />

      <h2 style={legend}>Details, if you have them</h2>
      <p style={{ ...hint, marginTop: 6, marginBottom: 16 }}>Leave anything blank and we will read it off the official page ourselves.</p>
      <div style={{ display: 'grid', gap: 16 }}>
        <div style={pair}>
          <div>
            <label style={label} htmlFor="organizer">Organizer <Optional /></label>
            <input id="organizer" className="input" value={f.organizer} onChange={set('organizer')} placeholder="Who runs it" />
          </div>
          <div>
            <label style={label} htmlFor="deadline">Submission deadline <Optional /></label>
            <input id="deadline" type="date" className="input" style={{ color: f.deadline ? '#1B1916' : '#A8A296' }} value={f.deadline} onChange={set('deadline')} />
          </div>
        </div>
        <div style={pair}>
          <div>
            <label style={label} htmlFor="prize">Prize <Optional /></label>
            <input id="prize" className="input" value={f.prize} onChange={set('prize')} placeholder="e.g. $10,000 + screening" />
          </div>
          <div>
            <label style={label} htmlFor="fee">Entry fee <Optional /></label>
            <input id="fee" className="input" value={f.fee} onChange={set('fee')} placeholder="Free, $25, …" />
          </div>
        </div>
      </div>

      <hr style={rule} />

      <h2 style={legend}>So we can reply</h2>
      <div style={{ display: 'grid', gap: 16, marginTop: 16 }}>
        <div style={pair}>
          <div>
            <label style={label} htmlFor="email">Your email</label>
            <input id="email" required type="email" className="input" value={f.email} onChange={set('email')} placeholder="you@example.com" />
          </div>
          <div>
            <label style={label} htmlFor="role">You are</label>
            <div style={{ position: 'relative' }}>
              <select id="role" className="input" style={{ appearance: 'none', paddingRight: 34 }} value={f.role} onChange={setRole}>
                <option value="organizer">The organizer</option>
                <option value="filmmaker">A filmmaker who found it</option>
                <option value="other">Someone else</option>
              </select>
              <span aria-hidden="true" style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', color: '#8B867C', fontSize: 11, pointerEvents: 'none' }}>▾</span>
            </div>
          </div>
        </div>
        <div>
          <label style={label} htmlFor="notes">Anything else <Optional /></label>
          <textarea id="notes" rows={3} className="input" style={{ resize: 'vertical' }} value={f.notes} onChange={set('notes')} placeholder="Eligibility, categories, tools allowed, a correction to an existing listing…" />
        </div>
      </div>

      <button type="submit" disabled={status === 'loading'} className="btn w-full justify-center" style={{ padding: '13px 18px', marginTop: 26 }}>
        {status === 'loading'
          ? (isPaidPlan(plan) ? 'Opening the payment page…' : 'Sending…')
          : !paid ? 'Submit contest'
          : isPaidPlan(plan) ? `Continue to payment · $${PLAN_PRICE_USD[plan]}`
          : 'Submit to the free queue'}
      </button>

      {status === 'error' && (
        <div role="alert" style={{ marginTop: 14, borderLeft: '2px solid #C2410C', padding: '2px 0 2px 14px' }}>
          <div style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#C2410C', marginBottom: 4 }}>
            Not sent
          </div>
          <p style={{ fontSize: 13.5, lineHeight: 1.55, color: '#3E3A33', margin: 0 }}>{message}</p>
          <p style={{ fontSize: 12.5, lineHeight: 1.55, color: '#8B867C', margin: '6px 0 0' }}>
            Stuck? Email the details to <a href="mailto:abhixchawla@gmail.com" style={{ color: '#4338CA' }}>abhixchawla@gmail.com</a>.
          </p>
        </div>
      )}

      <p style={{ fontSize: 12.5, color: '#8B867C', lineHeight: 1.6, margin: '16px 0 0' }}>
        {paid
          ? 'We only list contests we can verify on an official page. Card payments go through Stripe.'
          : 'Listing is free and stays free. We only list contests we can verify on an official page.'}
      </p>
      </div>
    </form>
  )
}
