'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Contest } from '@/data/contests'
import { daysUntilDeadline, formatDeadline, timeLeftPhrase } from '@/lib/deadline'
import { organizerCredit } from '@/lib/organizer'

/* Same words, and now the same arithmetic, as ContestCard — so the featured
   contest and the grid under it agree. See src/lib/deadline.ts.
   Starts at null, same reason as ContestCard's own useDaysLeft: the count is
   the reader's own calendar day, which a UTC server and a browser elsewhere
   can disagree on, so computing it on the very first render (server and
   client both) was a real, every-pageload hydration mismatch for anyone not
   on UTC. null matches on both, and the effect fills in the live count right
   after mount. */
function useDaysLeft(deadline: string) {
  const calc = () => daysUntilDeadline(deadline)
  const [d, setD] = useState<number | null>(null)
  useEffect(() => {
    setD(calc())
    const id = setInterval(() => setD(calc()), 30_000)
    return () => clearInterval(id)
  }, [deadline])
  return d
}

export default function FeaturedSpotlight({ contest }: { contest: Contest }) {
  const daysLeft = useDaysLeft(contest.deadline)
  const left = daysLeft === null ? null : timeLeftPhrase(daysLeft)
  const isUrgent = daysLeft !== null && daysLeft >= 0 && daysLeft <= 7
  /* The fourth deadline state ContestCard grew on 2026-12-11, carried to the
     slot that needs it most. The spotlight is the paid position: a listing can
     be pinned here for 30 days, so its deadline can go past while it is still
     on the hero. Until now that printed as a plain date in full-strength ink
     under the word "Deadline" — the same shape a live one wears — because
     timeLeftPhrase() returns null once the day has gone and the fallback below
     it was the bare date. The row said nothing about the one fact that had
     changed. */
  const isPast = daysLeft !== null && daysLeft < 0

  return (
    <div style={{
      position: 'relative',
      border: '1px solid rgba(99,102,241,0.18)',
      borderRadius: 20,
      background: '#FFFFFF',
      boxShadow: '0 1px 2px rgba(27,25,22,0.04), 0 18px 40px -22px rgba(27,25,22,0.16)',
      overflow: 'hidden',
      padding: '32px',
      display: 'flex',
      flexDirection: 'column',
      gap: 20,
    }}>
      {/* Masthead, then the contest name.
          The label was an indigo capsule with a four-point star glyph — the
          only chip on a card whose own grammar is a caption over a hairline
          (see .spot-label and the prize and deadline rows below), and the one
          shape the paid slot wore that nothing else on the page did. That is
          the fault taken off the Ruminate X credit on 2026-10-25 and off the
          hero's two pills on 2026-10-26. Mubi and Criterion both label their
          lead item with this same word and set it as type over a rule. The
          claim and the indigo stay; the container goes. */}
      <div>
        <div className="spot-masthead">Featured contest</div>
        <h3 style={{
          fontFamily: 'Space Grotesk, sans-serif',
          fontSize: 'clamp(18px, 2.5vw, 24px)',
          fontWeight: 700,
          color: '#1B1916',
          letterSpacing: '-0.02em',
          lineHeight: 1.2,
          marginBottom: 6,
        }}>
          {contest.name}
        </h3>
        {/* Only where it names somebody the title does not — see src/lib/organizer.ts. */}
        {organizerCredit(contest.name, contest.organizer) && (
          <p style={{ fontSize: 12, color: '#8B867C', fontFamily: 'Space Grotesk, sans-serif', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            {organizerCredit(contest.name, contest.organizer)}
          </p>
        )}
      </div>

      {/* The two facts you decide with, set as ruled rows before the prose, the way a
          programme puts the showtime under the title. The deadline speaks the same
          language as every ContestCard: time left as the figure, the date as its caption. */}
      <div style={{ borderTop: '1px solid #D9D4C9', borderBottom: '1px solid #E7E4DC' }}>
        <div style={{ padding: '14px 0 16px' }}>
          <div className="spot-label">Prize pool</div>
          <div style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 'clamp(18px, 2.2vw, 22px)', fontWeight: 700, color: '#4338CA', lineHeight: 1.2, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
            {contest.prize}
          </div>
        </div>
        <div style={{ padding: '14px 0 16px', borderTop: '1px solid #E7E4DC' }}>
          <div className="spot-label">Deadline</div>
          {/* The phrase takes the line; the date takes the line under it. That is
              the grammar the grid below has used since 2026-11-22 and the one the
              contest page's own rail uses, and it was the one shape this card did
              not share: the date sat beside the phrase, tracked out in 11px caps,
              as a trailing annotation. Three places quote the same deadline; now
              all three set it the same way. Stacking is also what the "Deadline
              passed" state needs — a word about the date, over the date. */}
          <div style={{
            fontFamily: 'Space Grotesk, sans-serif', fontSize: 'clamp(18px, 2.2vw, 22px)', fontWeight: 700,
            color: isPast ? '#8B867C' : isUrgent ? '#C2410C' : '#1B1916',
            /* Proportional: see "Counting down" in globals.css. */
            letterSpacing: '-0.02em', lineHeight: 1.2, fontVariantNumeric: 'proportional-nums',
          }} suppressHydrationWarning>
            {isPast ? 'Deadline passed' : left ?? formatDeadline(contest.deadline)}
          </div>
          {(isPast || left) && (
            /* Tabular, like the rail's second line: these figures column with
               the prize above them. */
            <div style={{
              fontSize: 13, color: '#7A7469', marginTop: 4, fontVariantNumeric: 'tabular-nums',
            }} suppressHydrationWarning>
              {formatDeadline(contest.deadline)}
            </div>
          )}
        </div>
      </div>

      {/* Description */}
      <p style={{ fontSize: 13.5, color: '#6F6A61', lineHeight: 1.7, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
        {contest.description}
      </p>

      {/* CTA */}
      <div style={{ display: 'flex', gap: 10 }}>
        <a
          href={contest.url}
          data-contest={contest.id}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            flex: 1,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            padding: '11px 18px',
            borderRadius: 10,
            background: '#4F46E5',
            color: '#fff',
            fontFamily: 'Space Grotesk, sans-serif',
            fontSize: 13,
            fontWeight: 600,
            textDecoration: 'none',
            boxShadow: 'none',
            transition: 'opacity 0.15s, transform 0.12s',
          }}
          onMouseEnter={e => { e.currentTarget.style.opacity = '0.88'; e.currentTarget.style.transform = 'translateY(-1px)' }}
          onMouseLeave={e => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.transform = 'translateY(0)' }}
        >
          Enter Now
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
          </svg>
        </a>
        <Link
          href={`/contests/${contest.id}`}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '11px 14px',
            borderRadius: 10,
            border: '1px solid rgba(27,25,22,0.07)',
            background: 'rgba(27,25,22,0.03)',
            color: '#7A7469',
            fontSize: 12,
            fontFamily: 'Space Grotesk, sans-serif',
            textDecoration: 'none',
            transition: 'color 0.15s, border-color 0.15s',
            whiteSpace: 'nowrap',
          }}
          onMouseEnter={e => { e.currentTarget.style.color = '#6F6A61'; e.currentTarget.style.borderColor = 'rgba(27,25,22,0.12)' }}
          onMouseLeave={e => { e.currentTarget.style.color = '#7A7469'; e.currentTarget.style.borderColor = 'rgba(27,25,22,0.07)' }}
        >
          Details
        </Link>
      </div>
    </div>
  )
}
