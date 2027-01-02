'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Contest } from '@/data/contests'
import { categoryStyle, closedStyle, normalizeCategory } from '@/lib/theme'
import { daysUntilDeadline, formatDeadline, timeLeftPhrase } from '@/lib/deadline'
import { isFree } from '@/lib/contest-filters'
import { organizerCredit } from '@/lib/organizer'
import { verifiedAgeInDays, verifiedPhrase, verifiedDateTime } from '@/lib/verified'
import { CardPrize } from '@/components/PrizeValue'

/* The deadline is a calendar day, not an instant — see src/lib/deadline.ts for
   why that distinction was printing yesterday's date on every card west of
   UTC. The count re-reads on an interval so a card left open overnight rolls
   to "Closes today" on its own.
   The initial value is always null, never the server/client's own "today" —
   that read is in the *reader's* timezone (deadline.ts's own comment), so a
   server in UTC and a browser anywhere else land on different calendar days
   near midnight and disagree on day one, before any interval has a chance to
   run: a real, every-pageload React hydration error for any reader not on
   UTC. null renders the same fallback (the plain date) on the server and on
   the client's first paint, then the effect below fills in the live count a
   beat later — a state update, not a hydration mismatch. */
function useDaysLeft(deadline: string, status: string) {
  const calc = () => (status === 'open' ? daysUntilDeadline(deadline) : null)
  const [d, setD] = useState<number | null>(null)
  useEffect(() => {
    setD(calc())
    const id = setInterval(() => setD(calc()), 60_000)
    return () => clearInterval(id)
  }, [deadline, status])
  return d
}

function fmt(d: string) {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/* How old the robot's last read of this contest's page is — see
   src/lib/verified.ts for why the line says that instead of a date.
   Null first, then filled in by the effect, for the same reason useDaysLeft
   above does it: the server and the reader's browser must paint the same
   first frame, and the fallback they agree on is the plain date the line
   printed before. Re-read hourly, which is as fine as a figure in days gets. */
function useVerifiedAge(updatedAt?: string) {
  const [d, setD] = useState<number | null>(null)
  useEffect(() => {
    if (!updatedAt) return
    const calc = () => setD(verifiedAgeInDays(updatedAt))
    calc()
    const id = setInterval(calc, 3_600_000)
    return () => clearInterval(id)
  }, [updatedAt])
  return d
}

/* ── The blurb, cut on a whole word ──────────────────────────────────────────
   `-webkit-line-clamp` ends the paragraph wherever the third line happens to run
   out of room, which is almost never the end of a word: measured against the
   live grid, 11 of the 12 cards the homepage opens with were cut inside one
   ("…and one evening t…", "…films are capped at 3 minut…"), and a blurb whose
   third line ended on a full stop got four dots ("…up to two minutes.…").
   A programme listing does not do that. So the paragraph is wrapped here, in the
   font it is actually painted in and at its own measured width, and ends on the
   last whole word that fits. The CSS clamp stays on underneath as the backstop:
   if a measurement is ever off, the worst case is what the card did before. */

const ELLIPSIS = '\u2026'

let measureCtx: CanvasRenderingContext2D | null = null
function measurer() {
  if (!measureCtx && typeof document !== 'undefined') {
    measureCtx = document.createElement('canvas').getContext('2d')
  }
  return measureCtx
}

/* A comma or a dash before an ellipsis reads as a typo; a full stop reads as
   four dots. Drop whatever trailing punctuation the cut leaves behind. */
function trimTail(s: string) {
  return s.replace(/[\s,;:.\u2013\u2014-]+$/, '')
}

function cutToLines(text: string, width: number, font: string, spacing: string, lines: number) {
  const m = measurer()
  if (!m || !text || !(width > 0)) return text
  m.font = font
  try { (m as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = spacing } catch { /* older engines */ }
  const w = (s: string) => m.measureText(s).width
  if (w(text) <= width) return text

  const words = text.split(/\s+/).filter(Boolean)
  const laid: string[] = []
  let line = ''
  let i = 0
  for (; i < words.length; i++) {
    const next = line ? line + ' ' + words[i] : words[i]
    if (!line || w(next) <= width) { line = next; continue }
    laid.push(line)
    if (laid.length === lines) break      // words[i] onwards has nowhere to go
    line = words[i]
  }
  if (laid.length < lines) { laid.push(line); i = words.length }
  if (i >= words.length) return text      // all of it fit, nothing to cut

  let last = laid[lines - 1]
  while (w(trimTail(last) + ELLIPSIS) > width) {
    const back = last.lastIndexOf(' ')
    if (back < 0) break
    last = last.slice(0, back)
  }
  laid[lines - 1] = trimTail(last) + ELLIPSIS
  return laid.join(' ')
}

/* Renders the full text on the server and on first paint, then cuts it once the
   paragraph has a width and the webfont has landed. Re-cuts on resize, so the
   one-, two- and three-column layouts each get the length they can hold. */
function useBlurb(text: string, lines = 3) {
  const ref = useRef<HTMLParagraphElement>(null)
  const [shown, setShown] = useState(text)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      const cs = getComputedStyle(el)
      /* A pixel of slack, so a rounding difference can never push a line over. */
      setShown(cutToLines(
        text, el.clientWidth - 1,
        `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,
        cs.letterSpacing, lines,
      ))
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    document.fonts?.ready.then(fit).catch(() => { /* measured against the fallback */ })
    return () => ro.disconnect()
  }, [text, lines])
  return { ref, shown }
}

export default function ContestCard({ contest }: { contest: Contest }) {
  const daysLeft = useDaysLeft(contest.deadline, contest.status)
  const left     = daysLeft === null ? null : timeLeftPhrase(daysLeft)
  const blurb    = useBlurb(contest.description)
  const verified = useVerifiedAge(contest.updatedAt)
  const isOpen   = contest.status === 'open'
  const isClosed = contest.status === 'closed'
  const isUrgent = isOpen && daysLeft !== null && daysLeft >= 0 && daysLeft <= 7
  const isFeatured = !!contest.featuredUntil && new Date(contest.featuredUntil).getTime() > Date.now()

  /* ── The row still filed as open, whose day has already gone ───────────────
     A deadline passes at midnight in the reader's timezone; the row is closed
     by the research robot the next time it reads the official page. Between
     those two moments — and that gap is a whole night for anyone east of the
     agent — the card was saying nothing about it: `timeLeftPhrase` returns
     null once the day is past (by design, deadline.ts), so the figure fell
     back to the plain date in full-strength ink with the generic "Deadline"
     caption, the exact rendering an upcoming contest gets, while the dot beside
     it kept its green `live` pulse. The one date on the grid whose meaning had
     changed was the only one printed with no word at all.
     So it gets the fourth state it always needed, in the shape the other three
     already use — a phrase about time over the date it refers to, the way
     "3 days left" sits over "DEC 14, 2026" — in the muted ink closed rows use,
     with the pulse stopped. The status word itself is left alone: "Open" is the
     organizer's claim and the database's, not ours to overwrite from a date. */
  const isPast = isOpen && daysLeft !== null && daysLeft < 0

  /* The notes that sit after the status on the card's meta line. Same two
     conditions, same labels and same inks as the contest page's header band —
     the card and the page it opens now say these two facts the same way. */
  const notes: { label: string; color: string }[] = [
    ...(isFree(contest.entryFee) && !isClosed ? [{ label: 'Free entry', color: '#15803D' }] : []),
    ...(isFeatured ? [{ label: 'Featured', color: '#4338CA' }] : []),
  ]

  /* The first category gives the card its identity: emoji + pastel tint. */
  const tint = isClosed ? closedStyle : contest.categories?.[0] ? normalizeCategory(contest.categories[0]) : categoryStyle()

  /* The robots write 140+ freeform category strings, so normalize, dedupe on the
     canonical label and cap at four — the same list the chips used to render. */
  const categories = Array.from(
    new Set((contest.categories ?? []).map(cat => normalizeCategory(cat).label)),
  ).slice(0, 4)

  return (
    <Link
      href={`/contests/${contest.id}`}
      className={`card card-v card-sub group ${isUrgent ? 'urgent-card' : ''}`}
      style={{ background: tint.bg, borderColor: tint.border }}
    >
      {/* Two blocks, not one. The grid of cards sizes both — see .card-sub in
          globals.css for why the prize's own line count must not be allowed to
          set where this card's hairline falls. */}
      <div className={`card-body ${isClosed ? 'opacity-70' : ''}`}>

        {/* Row 1: emoji identity + status | deadline figure.
             The status line's two notes used to be bordered capsules; they are
             type now, after a hairline, in the grammar the contest page's own
             header band uses for exactly these three facts. The labels and the
             colours are that band's — see `bandNotes` in contests/[id]/page.tsx
             and `.card-meta` in globals.css. */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span aria-hidden style={{ fontSize: 26, lineHeight: 1 }}>{tint.emoji}</span>
            <div className="card-meta">
              <span className="card-meta-status" style={{
                color: isOpen ? '#15803D' : isClosed ? '#8B867C' : '#B45309',
              }}>
                <span className={`dot ${isOpen ? 'dot-open' : isClosed ? 'dot-closed' : 'dot-upcoming'} ${isOpen && !isUrgent && !isPast ? 'live' : ''}`} />
                {isOpen ? 'Open' : isClosed ? 'Closed' : 'Coming Soon'}
              </span>
              {notes.length > 0 && (
                <span className="card-meta-notes" style={{ borderLeftColor: tint.border }}>
                  {notes.map((note, i) => (
                    <span key={note.label}>
                      {i > 0 && <span className="card-meta-sep" aria-hidden>·</span>}
                      <span style={{ color: note.color }}>{note.label}</span>
                    </span>
                  ))}
                </span>
              )}
            </div>
          </div>

          <div className="text-right flex-shrink-0">
            <div style={{
              fontSize: 13, fontWeight: 700,
              fontFamily: 'Space Grotesk, sans-serif',
              /* Proportional, unlike the date beneath it: see "Counting down"
                 in globals.css. "11 days left" is a sentence, and Space
                 Grotesk's tabular 1 fuses with the 1 next to it. */
              fontVariantNumeric: 'proportional-nums',
              letterSpacing: '-0.01em',
              lineHeight: 1.15,
              color: isClosed || isPast ? '#8B867C' : isUrgent ? '#C2410C' : '#1B1916',
            }} suppressHydrationWarning>
              {isPast ? 'Deadline passed' : isOpen && left ? left : formatDeadline(contest.deadline)}
            </div>
            <div style={{
              fontSize: 9.5, color: '#8B867C',
              fontFamily: 'Space Grotesk, sans-serif', fontWeight: 500,
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '0.07em', textTransform: 'uppercase',
              marginTop: 3,
            }} suppressHydrationWarning>
              {isPast || (isOpen && left) ? formatDeadline(contest.deadline) : 'Deadline'}
            </div>
          </div>
        </div>

        {/* Row 2: name + organizer */}
        <div>
          <h3 className="card-title" style={{
            fontSize: 15, fontWeight: 600,
            fontFamily: 'Space Grotesk, sans-serif',
            color: '#1B1916',
            lineHeight: 1.3, marginBottom: 4,
            letterSpacing: '-0.01em',
            transition: 'color 0.15s',
          }}>
            {contest.name}
          </h3>
          {/* The credit runs only where it credits somebody other than the
               title above it — see src/lib/organizer.ts. */}
          {organizerCredit(contest.name, contest.organizer) && (
            <p style={{
              fontSize: 11, color: '#7A7469',
              fontFamily: 'Space Grotesk, sans-serif',
              fontWeight: 500, letterSpacing: '0.05em',
              textTransform: 'uppercase',
            }}>
              {organizerCredit(contest.name, contest.organizer)}
            </p>
          )}
        </div>

        {/* Row 3: description. The wrapper exists because flex:1 on the clamped
             paragraph itself lets it stretch past its line limit, which clipped text
             mid-word instead of ellipsing. It no longer carries the grow at all —
             that moved to the rule below, so the genre line stays with this blurb. */}
        <div>
          <p ref={blurb.ref} style={{
            fontSize: 13, color: '#57524A',
            lineHeight: 1.7,
            display: '-webkit-box',
            WebkitLineClamp: 3,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}>
            {blurb.shown}
          </p>
        </div>

        {/* Row 4: the categories, as the card's filing line.
             They were four bordered boxes, each in its own category ink. Nothing on a
             card is pressable except the card, so the boxes promised a press that was
             not there — the same rule the 10-05 run applied to the contest page's tags.
             Worse, only the FIRST category tints the card, so a card with four chips
             wore three inks belonging to colours it is not: 68 of the 82 open rows,
             28 of them with four. And chip one always restated the 26px emoji above it.
             Now it is one run of commas in the organizer's own muted ink — a programme's
             genre line, which the emoji at the top of the card opens. */}
        {categories.length > 0 && (
          <div style={{
            fontSize: 11.5, color: '#7A7469',
            fontFamily: 'Space Grotesk, sans-serif',
            fontWeight: 500, lineHeight: 1.55,
            textTransform: 'lowercase',
          }}>
            {categories.join(', ')}
          </div>
        )}

      </div>

      {/* ── The foot: the rule and the prize ──────────────────────────────
           The slack a stretched row hands the card lands inside .card-body
           (flex:1), never above this rule — the 2026-11-07 reasoning for
           moving it off the blurb wrapper, which still holds: the body
           (title, organizer, blurb, genre) sets as one block and the prize
           stays at the bottom edge. What is new is that the foot is its own
           grid track, shared by every card in the row, so the rule opening it
           starts at one height across the row instead of floating up a line
           for each line this card's own prize happens to wrap to. */}
      <div className={`card-foot ${isClosed ? 'opacity-70' : ''}`}>
        <hr style={{ border: 'none', borderTop: `1px solid ${tint.border}`, marginBottom: 12 }} />
        {/* Row 5: the prize, at the card's full measure.
             Most prizes are sentences, not figures — 56 of 89 open ones run past 45
             characters — so they were wrapping four and five times inside the ~170px
             left of the row. The caption line carries the two 10px meta items instead,
             and the value gets the whole width underneath. */}
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <span style={{
              fontSize: 10, color: '#8B867C',
              textTransform: 'uppercase', letterSpacing: '0.08em',
              fontFamily: 'Space Grotesk, sans-serif', fontWeight: 600,
            }}>Prize</span>
            {contest.updatedAt && (
              /* The age of the check, not its date — src/lib/verified.ts. The
                 exact date stays on the element, for a machine reading the
                 page and for a pointer resting on it. */
              <time
                dateTime={verifiedDateTime(contest.updatedAt)}
                title={`Last read ${fmt(contest.updatedAt)}`}
                style={{
                  fontSize: 10, color: '#8B867C',
                  fontFamily: 'Space Grotesk, sans-serif', fontWeight: 500,
                  fontVariantNumeric: 'tabular-nums',
                  letterSpacing: '0.01em',
                  flexShrink: 0,
                }}
                suppressHydrationWarning
              >
                {verified === null ? `Verified ${fmt(contest.updatedAt)}` : verifiedPhrase(verified)}
              </time>
            )}
          </div>
          {/* The value, set as what it actually is — see CardPrize. A figure
               keeps the tinted display face it has always had; a sentence is
               set to be read instead of shouted, which is 50 of the 61 open
               rows. Same component, same money rule, as the contest page. */}
          <CardPrize text={contest.prize} color={tint.text} />
        </div>

      </div>
    </Link>
  )
}
