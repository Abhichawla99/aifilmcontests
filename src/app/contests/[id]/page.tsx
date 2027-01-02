import { notFound } from 'next/navigation'
import { Metadata } from 'next'
import Link from 'next/link'
import { getContestById, getAllContests } from '@/lib/contests-db'
import { normalizeCategory, closedStyle } from '@/lib/theme'
import { isFree, duplicateKeeperId } from '@/lib/contest-filters'
import { formatDeadline } from '@/lib/deadline'
import { verifiedLabel, verifiedDateTime } from '@/lib/verified'
import { organizerCredit } from '@/lib/organizer'
import ContestCard from '@/components/ContestCard'
import EmailSubscribe from '@/components/EmailSubscribe'
import DeadlineReminder from '@/components/DeadlineReminder'
import SiteFooter from '@/components/SiteFooter'
import StudioPick from '@/components/StudioPick'
import PrizeValue from '@/components/PrizeValue'
import ContestView from '@/components/ContestView'
import { OVERS_OFF_PERCENT, PACK_PATH } from '@/lib/creator-pack'

export const revalidate = 300

// ── Helpers ────────────────────────────────────────────────────────────────
// `deadline`, `submissionOpen` and `eventDate` are bare `date` columns (see
// src/lib/deadline.ts) and must go through formatDeadline(), which reads the
// string's own numerals in UTC. `fmt()` is left only for `updatedAt`, a real
// `timestamptz` instant where the reader's own local time is the right read.
//
// The month is abbreviated (2026-11-23), and that is the only thing changed
// here: which zone the instant is read in is a separate question from how long
// the month's name is, and this one call was quietly answering both. Every
// other date the site prints reads "Sep 20, 2026" — the rail's own deadline,
// Submissions open and Festival date (all via formatDeadline), ContestCard's
// own "Verified <date>" line, and /creators' since(), whose comment already
// says it is matching the card. This line printed "September 20, 2026", so the
// sentence that vouches for the deadline was the one fact in the rail written
// in another register, and it changed shape in the single click between a card
// and the page that card opens.
function fmt(d: string) {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// The organizer's domain, whole. This line's job is to show whose page the
// deadline was checked against, and a domain is what carries that — the path
// does not. It used to print the first 28 characters of the full URL, which cut
// 92 of 195 contests mid-word ("app.pixverse.ai/challenge/pi").
function host(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0]
  }
}

function daysLeft(deadline: string) {
  return Math.ceil((new Date(deadline).getTime() - Date.now()) / 86_400_000)
}

// Named AI tools a contest allows, lowercased. Generic entries ("Any AI tools",
// "Hybrid welcome") name no tool, so they never count as a match.
const KNOWN_TOOLS = ['runway', 'sora', 'kling', 'veo', 'midjourney', 'pika', 'luma', 'elevenlabs', 'higgsfield', 'suno', 'leonardo']
function toolKeys(tools?: string[]): string[] {
  const text = (tools ?? []).join(' | ').toLowerCase()
  return KNOWN_TOOLS.filter(t => text.includes(t))
}

// ── generateStaticParams ────────────────────────────────────────────────────
// Pre-rendering every id here is purely a build-time optimization — this
// route is ISR (`revalidate` above), so any id Next doesn't pre-render still
// renders correctly on request and the page itself refreshes on that same
// schedule. A failed read at build time (the DB having a bad moment during a
// Vercel build, say) should therefore fall back to "pre-render nothing" rather
// than fail the whole build: that's a different problem from
// getAllContests()/getContestById() throwing on a *request-time* read, which
// is what makes a real outage come back as a 5xx instead of a false 404.
export async function generateStaticParams() {
  try {
    const contests = await getAllContests()
    return contests.map(c => ({ id: c.id }))
  } catch (err) {
    console.error('[generateStaticParams] Failed to list contests, pre-rendering none:', err)
    return []
  }
}

// ── Metadata ────────────────────────────────────────────────────────────────
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const contest = await getContestById(id)
  if (!contest) return { title: 'Contest Not Found' }

  // A row the weekly review has already merged into a keeper: point every
  // crawler signal at the keeper's own page instead of this one, so the two
  // stop competing for the same query. The visible body also shrinks to a
  // short "this listing moved" card -- see the page component below.
  const keeperId = duplicateKeeperId(contest.description)
  if (keeperId) {
    const keeperUrl = `https://aifilmcontests.com/contests/${keeperId}`
    return {
      title: `${contest.name} | AI Film Contests`,
      description: `This listing has moved. See ${keeperId.replace(/-/g, ' ')} on AI Film Contests.`,
      robots: { index: false, follow: true },
      alternates: { canonical: keeperUrl },
    }
  }

  const dl = daysLeft(contest.deadline)
  const deadlineStr = formatDeadline(contest.deadline)
  const desc = contest.status === 'open'
    ? `${contest.name} — Deadline ${deadlineStr}${dl > 0 ? ` (${dl} days left)` : ' (today)'}. Prize: ${contest.prize}. ${contest.description.slice(0, 120)}`
    // "X by X" is not a credit — see src/lib/organizer.ts. Where the organizer
    // is the contest, the sentence drops the clause instead of repeating itself.
    : `${contest.name}${organizerCredit(contest.name, contest.organizer) ? ` by ${contest.organizer}` : ''}. ${contest.description.slice(0, 140)}`

  return {
    title: `${contest.name} | AI Film Contests`,
    description: desc,
    openGraph: {
      title: `${contest.name} | AI Film Contests`,
      description: desc,
      url: `https://aifilmcontests.com/contests/${id}`,
      siteName: 'AI Film Contests',
      type: 'website',
      images: [`https://aifilmcontests.com/contests/${id}/opengraph-image`],
    },
    twitter: {
      card: 'summary_large_image',
      images: [`https://aifilmcontests.com/contests/${id}/opengraph-image`],
      title: `${contest.name} | AI Film Contests`,
      description: desc,
    },
    alternates: {
      canonical: `https://aifilmcontests.com/contests/${id}`,
    },
  }
}

// ── Page ────────────────────────────────────────────────────────────────────
export default async function ContestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const contest = await getContestById(id)
  if (!contest) notFound()

  // A row the weekly review has already merged into a keeper: no event
  // details, no related contests, no full body -- just a short pointer to
  // where the listing actually lives now. generateMetadata above already
  // sent the canonical and noindex signals; this is the visible half of
  // that same fix.
  const keeperId = duplicateKeeperId(contest.description)
  if (keeperId) {
    const keeper = await getContestById(keeperId)
    return (
      <div style={{ background: '#FBFAF8', minHeight: '100vh' }}>
        <header style={{ borderBottom: '1px solid rgba(27,25,22,0.06)' }}>
          <div className="max-w-5xl mx-auto px-5 py-4 flex items-center justify-between">
            <Link href="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{
                width: 30, height: 30, borderRadius: 7,
                background: '#4f46e5',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 12, fontWeight: 700, fontFamily: 'Space Grotesk, sans-serif', color: '#fff',
              }}>
                AI
              </div>
              <span style={{ fontFamily: 'Space Grotesk, sans-serif', fontWeight: 600, fontSize: 15, color: '#26231E' }}>
                AI Film Contests
              </span>
            </Link>
            <Link href="/" className="link-muted" style={{ fontSize: 13 }}>
              ← All contests
            </Link>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-5 py-12">
          <p style={{ fontSize: 12, color: '#A8A296', marginBottom: 24 }}>
            <Link href="/" className="link-muted">AI Film Contests</Link>
            <span style={{ margin: '0 6px' }}>›</span>
            <span style={{ color: '#8B867C' }}>{contest.name}</span>
          </p>

          <div style={{
            background: '#F4F2EE',
            border: '1px solid rgba(27,25,22,0.08)',
            borderRadius: 16,
            padding: 'clamp(22px, 3vw, 32px)',
            maxWidth: 560,
          }}>
            <h1 style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 20, fontWeight: 600, color: '#26231E', marginBottom: 10 }}>
              This listing has moved
            </h1>
            <p style={{ color: '#5B574F', fontSize: 14, lineHeight: 1.6, marginBottom: 18 }}>
              {contest.name} is tracked as one listing with {keeper ? keeper.name : 'its other edition'} on AI Film Contests.
            </p>
            <Link href={`/contests/${keeperId}`} className="btn" style={{ display: 'inline-block' }}>
              View the current listing →
            </Link>
          </div>
        </main>

        <SiteFooter container="max-w-4xl" />
      </div>
    )
  }

  const isOpen     = contest.status === 'open'
  const isClosed   = contest.status === 'closed'
  const isUpcoming = contest.status === 'upcoming'
  const dl         = daysLeft(contest.deadline)
  const isUrgent   = isOpen && dl <= 7
  /* Open, and the deadline is already inside the three-day reminder lead
     time -- so no email promising to arrive three days ahead of it can. */
  const tooLateToRemind = isOpen && dl <= 3
  const isFeatured = !!contest.featuredUntil && new Date(contest.featuredUntil).getTime() > Date.now()

  // The notes that sit after the status in the header band. Same two
  // conditions as before, in the same order; only the shape changed.
  const bandNotes: { label: string; color: string }[] = [
    ...(isFree(contest.entryFee) && !isClosed ? [{ label: 'Free entry', color: '#15803D' }] : []),
    ...(isFeatured ? [{ label: 'Featured', color: '#4338CA' }] : []),
  ]

  // Category identity: the same tint and emoji the card used, so the page and the
  // card that led here are visibly the same object. Freeform strings are normalized
  // and deduplicated (the research robot has written 140+ distinct values).
  const allCats = Array.from(
    new Map((contest.categories ?? []).map(c => { const n = normalizeCategory(c); return [n.label, n] as const })).values()
  )
  // "any genre", "open", "hybrid" and friends fall back to a generic style. Show it
  // only when nothing real matched, so a chip never reads just "Contest" beside a
  // real one.
  const realCats = allCats.filter(c => c.label !== 'Contest')
  const cats = realCats.length ? realCats : allCats
  const tint = isClosed ? closedStyle : (cats[0] ?? normalizeCategory('film'))

  // Related: still open and sharing a category or a named AI tool with this contest.
  // Best match first (categories weigh more than tools), then closing soonest.
  const all = await getAllContests()
  const myCats = new Set(cats.map(c => c.label))
  const myTools = toolKeys(contest.aiToolsAllowed)
  const related = all
    .filter(c => c.id !== contest.id && c.status === 'open')
    .map(c => {
      const theirCats = new Set((c.categories ?? []).map(x => normalizeCategory(x).label))
      const sharedCats = Array.from(myCats).filter(l => theirCats.has(l)).length
      const sharedTools = toolKeys(c.aiToolsAllowed).filter(t => myTools.includes(t)).length
      return { c, score: sharedCats * 2 + sharedTools }
    })
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || new Date(a.c.deadline).getTime() - new Date(b.c.deadline).getTime())
    .slice(0, 3)
    .map(x => x.c)

  // JSON-LD Event schema
  const jsonLdEvent = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: contest.name,
    description: contest.description,
    organizer: { '@type': 'Organization', name: contest.organizer, url: contest.url },
    url: contest.url,
    eventStatus: isClosed
      ? 'https://schema.org/EventCancelled'
      : 'https://schema.org/EventScheduled',
    eventAttendanceMode: contest.location
      ? 'https://schema.org/MixedEventAttendanceMode'
      : 'https://schema.org/OnlineEventAttendanceMode',
    // Event's startDate is a required field for Google's rich-result
    // validation. Most rows have no separate event_date (judging happens
    // online, there's no venue date to cite) — fall back to the deadline,
    // which every row has and which the page already shows as the contest's
    // one firm date, rather than omitting startDate and shipping invalid
    // structured data.
    startDate: contest.eventDate || contest.deadline,
    endDate: contest.eventDate || contest.deadline,
    ...(contest.location ? {
      location: {
        '@type': 'Place',
        name: contest.location,
      },
    } : {
      location: {
        '@type': 'VirtualLocation',
        url: contest.url,
      },
    }),
    offers: {
      '@type': 'Offer',
      price: isFree(contest.entryFee) ? '0' : contest.entryFee,
      priceCurrency: 'USD',
      availability: isClosed ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
      validThrough: contest.deadline,
      url: contest.url,
    },
  }

  const jsonLdBreadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'AI Film Contests', item: 'https://aifilmcontests.com' },
      { '@type': 'ListItem', position: 2, name: contest.name, item: `https://aifilmcontests.com/contests/${contest.id}` },
    ],
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([jsonLdEvent, jsonLdBreadcrumb]) }}
      />
      <ContestView id={contest.id} />

      <div style={{ background: '#FBFAF8', minHeight: '100vh' }}>

        {/* ── Nav ── */}
        <header style={{ borderBottom: '1px solid rgba(27,25,22,0.06)' }}>
          <div className="max-w-5xl mx-auto px-5 py-4 flex items-center justify-between">
            <Link href="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{
                width: 30, height: 30, borderRadius: 7,
                background: '#4f46e5',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 12, fontWeight: 700, fontFamily: 'Space Grotesk, sans-serif', color: '#fff',
              }}>
                AI
              </div>
              <span style={{ fontFamily: 'Space Grotesk, sans-serif', fontWeight: 600, fontSize: 15, color: '#26231E' }}>
                AI Film Contests
              </span>
            </Link>
            <Link href="/" className="link-muted" style={{ fontSize: 13 }}>
              ← All contests
            </Link>
          </div>
        </header>

        {/* ── Main ── */}
        <main className="max-w-5xl mx-auto px-5 py-12">

          {/* Breadcrumb */}
          <p style={{ fontSize: 12, color: '#A8A296', marginBottom: 24 }}>
            <Link href="/" className="link-muted">AI Film Contests</Link>
            <span style={{ margin: '0 6px' }}>›</span>
            <span style={{ color: '#8B867C' }}>{contest.name}</span>
          </p>

          {/* ── Header band: the category's colour and emoji, so this page is
               visibly the same thing as the card that was clicked ── */}
          <div style={{
            background: tint.bg,
            border: `1px solid ${tint.border}`,
            borderRadius: 16,
            padding: 'clamp(22px, 3vw, 32px)',
            marginBottom: 32,
          }}>
            {/* The mark sits in its own column beside the title at reading
                widths, and comes off that column on a phone. See .band-row. */}
            <div className="band-row">
              <span aria-hidden className="band-mark">{tint.emoji}</span>
              <div className="band-body">
                {/* The status, and the notes on it, as one meta line. Both
                    notes used to be bordered capsules sitting beside `Open
                    now`, which was already plain type in the same family,
                    size and weight — two grammars for three facts, 8px
                    apart. The capsules are gone; the words, the inks and the
                    conditions that show them are unchanged. See .band-meta. */}
                <p className="band-meta">
                  <span className="band-meta-status" style={{
                    color: isOpen ? '#15803D' : isClosed ? '#8B867C' : '#B45309',
                  }}>
                    <span className={`dot ${isOpen ? 'dot-open' : isClosed ? 'dot-closed' : 'dot-upcoming'} ${isOpen && !isUrgent ? 'live' : ''}`} />
                    {isOpen ? 'Open now' : isClosed ? 'Closed' : 'Coming soon'}
                  </span>
                  {bandNotes.length > 0 && (
                    <span className="band-meta-notes">
                      {bandNotes.map((note, i) => (
                        <span key={note.label}>
                          {i > 0 && <span className="band-meta-sep" aria-hidden>·</span>}
                          <span style={{ color: note.color }}>{note.label}</span>
                        </span>
                      ))}
                    </span>
                  )}
                </p>
                <h1 style={{
                  fontFamily: 'Space Grotesk, sans-serif',
                  fontSize: 'clamp(24px, 4vw, 40px)', fontWeight: 700,
                  lineHeight: 1.1, letterSpacing: '-0.025em', color: '#1B1916', marginBottom: 10,
                }}>
                  {contest.name}
                </h1>
                {/* The organizer credit, set the way the organizer writes it.
                    Caps-and-tracking is this site's label idiom — SUBMISSION
                    DEADLINE, ENTRY FEE, PRIZE — and this line is a value, not a
                    label. It is also the only place a person's name appears on
                    the page: 96 of 243 organizers run past 24 characters, and
                    many of them are sentences ("AI Filmfest Athens — Festival
                    Director Christina Duxa"), partner lists, or names with
                    casing of their own ("I'Mpossible", "AI FILM JAPAN inc.")
                    that uppercasing flattens. Sentence case at 15px, weight
                    500, keeps it quieter than the h1 above it while making it
                    readable at the length it actually arrives in.
                    It runs only where it credits somebody other than the h1
                    above it: 17 of 344 organizers are the contest's own name
                    back again, and those printed the title twice, 10px apart,
                    at 40px and 15px. See src/lib/organizer.ts. */}
                {organizerCredit(contest.name, contest.organizer) && (
                  <p style={{
                    fontFamily: 'Space Grotesk, sans-serif',
                    fontSize: 15, color: tint.text, fontWeight: 500,
                    lineHeight: 1.45, letterSpacing: '-0.005em',
                  }}>
                    {organizerCredit(contest.name, contest.organizer)}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* ── Body: prose left, spec rail right ── */}
          <div className="contest-grid" style={{
            display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 320px',
            gap: 'clamp(28px, 4vw, 48px)', alignItems: 'start', marginBottom: 56,
          }}>

            {/* ── Left: what this contest actually is ── */}
            <div style={{ minWidth: 0 }}>
              <p style={{ fontSize: 17, color: '#3E3A33', lineHeight: 1.72, marginBottom: 34 }}>
                {contest.description}
              </p>

              <Section label="Prize">
                <PrizeValue
                  text={contest.prize}
                  color={tint.text}
                  gap={contest.prizeDetails?.length ? 10 : 0}
                />
                {/* The prize breakdown, set as a breakdown of the prize.
                    288 of 309 contests carry one, so this list is on nearly
                    every contest page. It was set at 14px in body ink with a
                    full-measure `1px solid #ECE9E2` between items — the exact
                    hairline Section draws above PRIZE, WHO CAN ENTER and AI
                    TOOLS ALLOWED. Four rules of the same weight, colour and
                    length ran down the column, and the only thing saying which
                    of them opened a new section was a 10px caption. "Audience
                    Award" and "Best Use of AI Award" read as two more unlabelled
                    sections rather than as the two awards the €10,000 above them
                    is split into.

                    Two things carry the nesting now. The rules are inset 16px
                    and a step lighter than Section's, so they are visibly
                    contained by the full-measure rule above; and the type drops
                    to 13.5px in the quieter ink, which is the move ToolsAllowed
                    below already makes for instances of a rule. Mubi sets a
                    film's award breakdown exactly this way — "Cannes Film
                    Festival" in body ink, "2021 | 3 wins including: Best
                    Screenplay" one size and one ink-step under it, no rule
                    between them at all.

                    Tabular figures go. They are for columns of numbers that
                    stack; these are sentences with money inside them at a
                    different position on every line ("Jury Award: €3,000",
                    "All selected filmmakers: €250 + travel"), so the monospaced
                    slots bought nothing and cost the prose its fit. Held to a
                    measure for the same reason the prize sentence above it is:
                    the Screenvision breakdown is 103 characters and would
                    otherwise run the full column at 13.5px. No item is
                    reordered, shortened or dropped. */}
                {contest.prizeDetails && contest.prizeDetails.length > 0 && (
                  <ul style={{
                    listStyle: 'none', display: 'flex', flexDirection: 'column',
                    marginLeft: 16, maxWidth: '56ch',
                  }}>
                    {contest.prizeDetails.map((detail, i) => (
                      <li key={i} style={{
                        fontSize: 13.5, color: '#5B574F', lineHeight: 1.6,
                        padding: '7px 0',
                        borderTop: i === 0 ? 'none' : '1px solid #EFECE5',
                      }}>
                        {detail}
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              <Section label="Who can enter">
                <p style={{ fontSize: 15, color: '#3E3A33', lineHeight: 1.7 }}>
                  {contest.eligibility || 'Open worldwide.'}
                </p>
              </Section>

              <Section label="AI tools allowed">
                <ToolsAllowed items={contest.aiToolsAllowed} />
              </Section>

              {contest.tags && contest.tags.length > 0 && (
                <Section label="Tagged">
                  <p className="ctags">
                    {contest.tags.map(tag => tag.replace(/-/g, ' ')).join(', ')}
                  </p>
                </Section>
              )}
            </div>

            {/* ── Right: the spec card. Everything you decide with, in one place,
                 and it follows you down the page. ── */}
            <aside className="contest-rail">
              <div style={{
                background: '#fff', border: `1px solid ${isUrgent ? '#F2CFCB' : '#E7E4DC'}`,
                borderRadius: 14, overflow: 'hidden',
              }}>
                <div style={{ padding: '20px 20px 18px' }}>
                  <div style={{
                    fontSize: 10, color: '#8B867C', textTransform: 'uppercase',
                    letterSpacing: '0.1em', fontFamily: 'Space Grotesk, sans-serif',
                    fontWeight: 600, marginBottom: 8,
                  }}>
                    {isClosed ? 'Closed on' : isOpen ? 'Submission deadline' : 'Expected deadline'}
                  </div>
                  <div style={{
                    fontFamily: 'Space Grotesk, sans-serif',
                    fontSize: 26, fontWeight: 700, lineHeight: 1.1,
                    /* Proportional, unlike the two dates beneath it: see
                       "Counting down" in globals.css. */
                    letterSpacing: '-0.02em', fontVariantNumeric: 'proportional-nums',
                    color: isClosed ? '#8B867C' : isUrgent ? '#C2410C' : '#1B1916',
                  }}>
                    {isOpen && dl > 0 ? `${dl} day${dl !== 1 ? 's' : ''} left` : isOpen && dl <= 0 ? 'Closes today' : formatDeadline(contest.deadline)}
                  </div>
                  {isOpen && (
                    <div style={{ fontSize: 13, color: '#7A7469', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
                      {formatDeadline(contest.deadline)}
                    </div>
                  )}
                  {contest.updatedAt && (
                    /* Tabular, like the two lines above it. This is the third
                       date in a stack of three and was the only one whose
                       figures did not column with the rest.
                       It now gives its age rather than its date, the same way
                       the line above gives "2 days left" rather than Jan 4 —
                       see src/lib/verified.ts. The date stays on the element
                       for a machine reading the page and on hover. */
                    <time
                      dateTime={verifiedDateTime(contest.updatedAt)}
                      title={`Last read ${fmt(contest.updatedAt)}`}
                      style={{
                        display: 'block',
                        fontSize: 11, color: '#A8A296', marginTop: 6,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {verifiedLabel(contest.updatedAt, fmt(contest.updatedAt))}
                    </time>
                  )}
                  {!isClosed && (
                    <a
                      href={contest.url}
                      data-contest={contest.id}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn w-full justify-center"
                      style={{ marginTop: 16, padding: '11px 18px', fontSize: 14 }}
                    >
                      Apply on official site →
                    </a>
                  )}
                  {isOpen && <DeadlineReminder contestName={contest.name} daysLeft={dl} />}
                  {isOpen && (
                    <p className="rail-pack">
                      Making your entry? <Link href={PACK_PATH}>Get the free creator pack</Link>: Overs at {OVERS_OFF_PERCENT}% off,
                      a step-by-step film guide and a free community.
                    </p>
                  )}
                </div>

                {/* The affirmative green is an invitation, so it only belongs on a
                     contest a reader can still enter. The band eight lines above
                     already drops its "Free entry" note on a closed row
                     (`isFree(...) && !isClosed`); the rail below it did not, so on
                     a closed page the brightest, boldest thing in the rail was
                     "Free" -- louder than the grey "Closed on" date directly over
                     it, selling an entry that shut weeks ago. 94 of today's 245
                     closed rows carry a fee short enough to have gone green. Same
                     condition as the band, so the two agree: the fee is still
                     printed, as a fact of record in body ink, and the green is
                     kept for a contest that is open. */}
                <SpecRow label="Entry fee" value={contest.entryFee || 'See official site'} highlight={isFree(contest.entryFee) && !isClosed} />
                {contest.submissionOpen && <SpecRow label="Submissions open" value={formatDeadline(contest.submissionOpen)} />}
                {contest.eventDate && <SpecRow label="Festival date" value={formatDeadline(contest.eventDate)} />}
                {contest.location && <SpecRow label="Location" value={contest.location} />}

                {/* Categories, as the rail's own spec row.
                     They were up to five chips — 11px caps, a 5px radius, a hairline
                     border, each category's own emoji and each category's own ink —
                     stacked directly under three SpecRows that are plain ruled text.
                     Two faults, the same two the 10-19 run took off the card.
                     A border on this rail is a promise: the only other bordered thing
                     in it is Apply on official site. These were spans, not links.
                     And the emoji restated the header band, which is already drawing
                     categories[0] at 34px two hundred pixels above. On a phone the
                     rail sets BEFORE the description, so five boxes in five inks over
                     three wrapped lines were spending ~200px of the first screen on
                     filing data, between Location and the verification note.
                     Now one SpecRow like the three above it, which stacks on its own
                     (56 chars at five categories, past the 28-char threshold) and sets
                     the run at full measure under the caption. Title case, not the
                     card's lowercase: in here it is a value among "Berlin, Germany"
                     and "February 15, 2027", not furniture under a blurb. */}
                {cats.length > 0 && (
                  <SpecRow label="Categories" value={cats.map(c => c.label).join(', ')} />
                )}

                <div style={{ borderTop: '1px solid #ECE9E2', padding: '12px 20px', background: '#FBFAF8' }}>
                  <p style={{ fontSize: 11.5, color: '#8B867C', lineHeight: 1.55, margin: 0 }}>
                    Checked against the organizer&apos;s official page every morning.
                    {' '}<a href={contest.url} data-contest={contest.id} target="_blank" rel="noopener noreferrer" className="link-muted" style={{ textDecoration: 'underline' }}>
                      {host(contest.url)}
                    </a>
                  </p>
                </div>
              </div>
            </aside>
          </div>

          {/* ── Don't lose the deadline ──
               This was the one panel left on the page: a 14px radius filled
               #F3F0F9 behind an #E1DAF0 hairline, its sentence set in #4C3F72.
               Those three values are not a CTA palette — they are the Feature
               tint out of src/lib/theme.ts, where purple means feature film.
               So on every contest that is not one, the page's most important
               control arrived wearing another category's colour, sitting a
               screen below a header band tinted in the contest's own: blue on
               a short film, sand on a documentary, purple down here regardless.
               Every other block on this page is a hairline and a label on
               paper. This one now is too, and the fill stays where it means
               something — on the Get Alerts button, the thing you press. */}
          {!isClosed && (
            <section style={{
              borderTop: '1px solid #ECE9E2', paddingTop: 26, marginBottom: 48,
              display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: 'clamp(18px, 3vw, 32px)', alignItems: 'start',
            }}>
              <div>
                <h2 style={{
                  fontFamily: 'Space Grotesk, sans-serif', fontSize: 18, fontWeight: 700,
                  color: '#1B1916', letterSpacing: '-0.02em', marginBottom: 6,
                }}>
                  {/* Same argument as DeadlineReminder's, in the band that
                      repeats its promise a screen further down: "three days
                      before <name> closes" is a span this page cannot still
                      offer once the deadline is inside it. Within the window
                      the band names what it is actually for -- the contests
                      after this one -- and says, in the deadline's own words,
                      why. Upcoming contests keep the original line: their
                      expected deadline is still ahead of the lead time. */}
                  {tooLateToRemind ? 'Don\u2019t miss the next one' : 'Don\u2019t miss this deadline'}
                </h2>
                <p style={{ fontSize: 14, color: '#3E3A33', lineHeight: 1.6, margin: 0 }}>
                  {tooLateToRemind
                    ? `This one ${dl > 0 ? `closes in ${dl} day${dl !== 1 ? 's' : ''}` : 'closes today'} \u2014 too soon for a three-day reminder. We'll email you when contests like it open, and before their deadlines close.`
                    : <>We&apos;ll email you three days before {contest.name} closes, and when contests like it open.</>}
                </p>
              </div>
              <EmailSubscribe compact />
            </section>
          )}

          {/* ── Related ── */}
          {related.length > 0 && (
            <div style={{ marginBottom: 48 }}>
              <h2 style={{
                fontFamily: 'Space Grotesk, sans-serif', fontSize: 20, fontWeight: 700,
                color: '#1B1916', letterSpacing: '-0.02em', marginBottom: 4,
              }}>
                More open contests like this
              </h2>
              <p style={{ fontSize: 13, color: '#7A7469', marginBottom: 18 }}>
                Same category or AI tool, closest match first.
              </p>
              <div className="card-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
                {related.map(c => <ContestCard key={c.id} contest={c} />)}
              </div>
            </div>
          )}

          {/* Back link */}
          <p style={{ fontSize: 13 }}>
            <Link href="/" className="link-muted">← Back to all AI film contests</Link>
            <span style={{ margin: '0 8px', color: '#D8D4C8' }} aria-hidden="true">·</span>
            <Link href="/submit" className="link-muted">Know a contest we&apos;re missing?</Link>
          </p>

          {/* The studio pick, for the brand reader who landed on a contest. */}
          <div style={{ marginTop: 40 }}>
            <StudioPick />
          </div>

        </main>

        {/* ── Footer ── */}
        <SiteFooter container="max-w-4xl" featureContestId={contest.id} />

      </div>
    </>
  )
}

// ── Sub-components ──────────────────────────────────────────────────────────
function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section style={{ borderTop: '1px solid #ECE9E2', paddingTop: 18, marginTop: 30 }}>
      <h2 style={{
        fontSize: 10, color: '#8B867C', textTransform: 'uppercase', letterSpacing: '0.11em',
        marginBottom: 12, fontFamily: 'Space Grotesk, sans-serif', fontWeight: 600,
      }}>
        {label}
      </h2>
      {children}
    </section>
  )
}

// ── AI tools allowed ───────────────────────────────────────────────────────
// Two different kinds of fact arrive in one array. "Any AI tool" is the rule;
// "Runway" is an example of a tool that satisfies it; "Seedance (required, at
// least 70% of final film)" is a rule too, and the single most load-bearing
// line on that contest's page. The old row set all three identically — a 13px
// chip, white fill, 1px border, 6px radius — so a reader could not tell which
// of eight chips was the one they had to obey, and 43 of 81 open contests
// printed a whole section whose only content was a box saying `any`.
//
// A box on this site is a promise that pressing it does something (2026-10-19).
// Nothing here is pressable. So the rule is set as a line of body text, the way
// WHO CAN ENTER directly above it already is, and the named tools follow as one
// quiet comma run beneath — subordinate by size and ink, which is the whole
// statement: these are instances of the rule, not more rules.
const BLANKET_PERMISSION = /^(any|all)\b/i

// The field is hand-entered, so the blanket entry arrives as `any`, `Any AI
// tool`, `any AI tool` and nine other spellings. Only the bare token is
// rewritten — a bare `any` under a caption reading AI TOOLS ALLOWED says
// nothing a reader can act on. Everything else keeps the organizer's own
// wording, including the clauses that matter ("with disclosure", "Production
// Journal of AI tools required"); only a lowercase first letter is lifted.
function toolRule(raw: string) {
  const t = raw.replace(/\s+/g, ' ').trim()
  const s = /^any$/i.test(t) ? 'Any AI tool' : t
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function ToolsAllowed({ items }: { items?: string[] }) {
  const all = (items ?? []).map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const blanket = all.filter(t => BLANKET_PERMISSION.test(t))
  // No blanket permission means the named tools are themselves the restriction,
  // so they lead instead of trailing. With one, they are examples under it.
  const named = all.filter(t => !BLANKET_PERMISSION.test(t))
  const rules = (blanket.length ? blanket : named).map(toolRule)
  const examples = blanket.length ? named : []

  if (rules.length === 0) return <p style={{ fontSize: 15, color: '#3E3A33', lineHeight: 1.7 }}>Any AI tool.</p>

  return (
    <>
      <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column' }}>
        {rules.map((rule, i) => (
          <li key={i} style={{
            fontSize: 15, color: '#3E3A33', lineHeight: 1.7,
            padding: i === 0 ? 0 : '9px 0 0',
            marginTop: i === 0 ? 0 : 9,
            borderTop: i === 0 ? 'none' : '1px solid #ECE9E2',
            maxWidth: '56ch',
          }}>
            {rule}
          </li>
        ))}
      </ul>
      {examples.length > 0 && (
        <p className="ctools">{examples.join(', ')}</p>
      )}
    </>
  )
}

// A spec value stops being a figure somewhere around here. The rail's value
// column is about 160px once the caption and the padding have taken their
// share, so anything longer than this wraps two or three times and has to be
// read ragged-left — which is how "Tiered: Earlybird $25 (May 14) through
// Final $55 (Jan 21, 2027)" ends up harder to read than the sentence it is.
// 22 of 195 entry fees and 4 locations are over 40 characters today.
const SPEC_VALUE_IS_A_SENTENCE = 28

function SpecRow({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  // Short facts keep the label-left / figure-right row that makes the rail
  // scannable. A long one drops under its caption and sets at full measure,
  // left-aligned, the way a programme sets a note under a screening.
  const stacked = value.length > SPEC_VALUE_IS_A_SENTENCE
  // The affirmative green is a verdict, and a verdict is short. `highlight` is
  // set from isFree(), a word-boundary match -- right for a filter, but it
  // fires on any sentence carrying the word somewhere inside it. So the rail
  // was printing "Free to enter (requires a paid ZenCreator subscription)" and
  // "No entry fee stated on the official page" in the same green bold it gives
  // the bare word "Free": announcing free entry over a sentence that says the
  // opposite, or over an admission that we never found out. A value long
  // enough to stack is a sentence by this component's own test, so it sets in
  // body ink at the rail's normal weight and lets its own words carry the
  // conditions. 116 of today's 310 fees are short enough to stay green; the 16
  // that are not stop over-claiming, and the green only ever sits on a fact
  // with no conditions attached -- "Free", "$0", "None".
  const affirm = highlight && !stacked
  return (
    <div style={{
      borderTop: '1px solid #ECE9E2', padding: '11px 20px',
      display: 'flex',
      flexDirection: stacked ? 'column' : 'row',
      alignItems: stacked ? 'stretch' : 'baseline',
      justifyContent: stacked ? 'flex-start' : 'space-between',
      gap: stacked ? 5 : 14,
    }}>
      <span style={{
        fontSize: 10, color: '#8B867C', textTransform: 'uppercase', letterSpacing: '0.1em',
        fontFamily: 'Space Grotesk, sans-serif', fontWeight: 600, flexShrink: 0,
      }}>
        {label}
      </span>
      <span style={{
        fontSize: stacked ? 14 : 13.5, color: affirm ? '#15803D' : '#26231E',
        textAlign: stacked ? 'left' : 'right',
        fontFamily: 'Space Grotesk, sans-serif', fontWeight: affirm ? 700 : 500,
        fontVariantNumeric: 'tabular-nums', lineHeight: stacked ? 1.5 : 1.4,
      }}>
        {value}
      </span>
    </div>
  )
}
