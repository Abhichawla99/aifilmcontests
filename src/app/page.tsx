import { getAllContests, getSnapshotStatus } from '@/lib/contests-db'
import { Contest } from '@/data/contests'
import { isFree, isRecent, duplicateKeeperId } from '@/lib/contest-filters'
import { formatDeadlineShort } from '@/lib/deadline'
import ContestBrowser from '@/components/ContestBrowser'
import { ClapperDrawing, CalendarDrawing, EnvelopeDrawing, FilmmakerDoodle } from '@/components/Illustrations'
import EmailSubscribe from '@/components/EmailSubscribe'
import BackgroundFX from '@/components/BackgroundFX'
import MouseOrbs from '@/components/MouseOrbs'
import FeaturedSpotlight from '@/components/FeaturedSpotlight'
import LogoMark from '@/components/LogoMark'
import NavRow from '@/components/NavRow'
import SiteFooter from '@/components/SiteFooter'
import StudioPick from '@/components/StudioPick'
import CreatorPackSection from '@/components/CreatorPackSection'
import Link from 'next/link'
import { PACK_PATH } from '@/lib/creator-pack'

export const revalidate = 900

function daysLeft(deadline: string) {
  return Math.ceil((new Date(deadline).getTime() - Date.now()) / 86_400_000)
}
const fmtShort = formatDeadlineShort
export default async function Home() {
  const allContests: Contest[] = await getAllContests()
  const open     = allContests.filter(c => c.status === 'open')
  const upcoming = allContests.filter(c => c.status === 'upcoming')
  // Merged-duplicate rows are closed pointer rows (see duplicateKeeperId) kept
  // in the table but noindexed and left out of the sitemap — don't count them
  // as part of the public listing total either.
  const trackedCount = allContests.filter(c => !duplicateKeeperId(c.description)).length

  /* A read that comes back with nothing is a failed read, not an empty directory.
     The table has never held fewer than 200 rows and nothing on this site deletes
     one, so zero means the data did not arrive. Every figure below is computed
     from this request, which is how an outage turned the homepage into a tracker
     claiming it tracks nothing. When there is no data, print no numbers. */
  const noListings = allContests.length === 0

  // Live Supabase read failed and this page is serving the build-time
  // snapshot instead (see src/lib/contests-db.ts) — real data, just up to a
  // day stale. Only set when there IS data to show; an outage with no
  // snapshot still falls through to noListings above.
  const { stale, generatedAt } = getSnapshotStatus()
  const staleAsOf = stale && generatedAt
    ? new Date(generatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : null

  const totalPrize = [...open, ...upcoming].reduce((sum, c) => {
    const m = c.prize.match(/\$([0-9,]+)/)
    return m ? sum + parseInt(m[1].replace(/,/g, '')) : sum
  }, 0)

  // Pick featured: a PAID, unexpired featured listing wins the spotlight
  // (most recent purchase first). Otherwise the highest-prize open contest;
  // fallback to first upcoming. The plain `featured` flag is editorial only.
  const nowMs = Date.now()
  const paidFeatured = open
    .filter(c => c.featuredUntil && new Date(c.featuredUntil).getTime() > nowMs)
    .sort((a, b) => new Date(b.featuredPaidAt ?? 0).getTime() - new Date(a.featuredPaidAt ?? 0).getTime())[0] ?? null
  const featured: Contest | null = paidFeatured ?? open.concat().sort((a, b) => {
    const pa = parseInt(a.prize.match(/\$([0-9,]+)/)?.[1].replace(/,/g,'') || '0')
    const pb = parseInt(b.prize.match(/\$([0-9,]+)/)?.[1].replace(/,/g,'') || '0')
    return pb - pa
  })[0] ?? upcoming[0] ?? null

  const ticker = [...open].sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
  const tickerItems = [...ticker, ...ticker]

  const freeOpenCount = open.filter(c => isFree(c.entryFee)).length

  // Same predicate /contests/new uses, imported rather than re-guessed — see
  // that page and src/lib/contest-filters.ts. Newest first, capped so the
  // strip stays one row; the full set is still one click away at /contests/new.
  const justAdded = open
    .filter(c => isRecent(c.createdAt))
    .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime())
    .slice(0, 8)

  const homeFaqs = [
    {
      q: 'What counts as an AI film contest on this site?',
      a: 'Any competition, festival, grant or challenge built around AI-made or AI-assisted film, video or animation. Eligibility is set by each organizer, not by us — some require the entry to be generated entirely by AI, others only require AI to be part of the process. Check each contest’s own rules page for what qualifies.',
    },
    {
      q: 'Are there free contests to enter?',
      a: noListings
        ? 'Yes. The ones with no entry fee are collected, always current, on the Free to Enter page.'
        : `Yes — ${freeOpenCount} of the ${open.length} contests open right now have no entry fee. See the full, always-current list on the Free to Enter page.`,
      // The answer text stays one plain string for the FAQPage JSON-LD; the
      // visible copy links the page it names. Same words either way.
      link: { text: 'Free to Enter page', href: '/contests/free' },
    },
    {
      q: 'How do the deadline alerts work?',
      a: 'They’re free. Subscribe once with your email and we’ll notify you when a new contest opens and again with a last call three days before any deadline closes — no account or payment needed.',
    },
  ]

  // JSON-LD: ItemList of open contests for rich results
  const jsonLdItemList = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Open AI Film Contests',
    description: 'Currently open AI film competitions, festivals, and grants.',
    numberOfItems: open.length,
    itemListElement: open.slice(0, 20).map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': 'Event',
        name: c.name,
        url: `https://aifilmcontests.com/contests/${c.id}`,
        description: c.description,
        organizer: { '@type': 'Organization', name: c.organizer },
        eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
        eventStatus: 'https://schema.org/EventScheduled',
        ...(c.eventDate ? { startDate: c.eventDate } : {}),
        ...(c.location ? { location: { '@type': 'Place', name: c.location } } : {}),
        offers: {
          '@type': 'Offer',
          price: isFree(c.entryFee) ? '0' : c.entryFee,
          priceCurrency: 'USD',
          availability: 'https://schema.org/InStock',
          validThrough: c.deadline,
          url: c.url,
        },
      },
    })),
  }

  const jsonLdFaq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: homeFaqs.map(f => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  }

  return (
    <div style={{ background: '#FBFAF8', minHeight: '100vh', position: 'relative' }}>

      {/* An ItemList with numberOfItems: 0 tells Google this page lists nothing.
          Same lie as the zeros, in machine-readable form — so it is simply not
          emitted when the read came back empty. */}
      {!noListings && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdItemList) }}
        />
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdFaq) }}
      />

      {/* ── Animated WebGL shader + film grain ── */}
      <BackgroundFX />

      {/* ── Parallax background orbs (client — react to mouse) ── */}
      <MouseOrbs />

      {/* ── Content (above shader + orbs + grain) ── */}
      <div style={{ position: 'relative', zIndex: 10 }}>

        {/* ── Nav ──
             Same object as the inner-page header (.inav-*): flat paper, a
             hairline, the shared flat mark. Below 760px the links move to
             their own swipeable line instead of disappearing entirely, which
             is what they used to do below 640px. ── */}
        <header className="inav-header">
          <div className="max-w-6xl mx-auto px-5 inav-row hnav-row">
            <div className="inav-brand">
              <LogoMark />
              <span>AI Film Contests</span>
            </div>

            <NavRow aria-label="Site">
              {([['Browse', '#contests'], ['Free Pack', '/starter-pack'], ['Subscribe', '#subscribe'], ['Submit a Contest', '/submit']] as [string, string][]).map(([label, href]) => (
                <a key={label} href={href} className={href === '/starter-pack' ? 'inav-link inav-link-pack' : 'inav-link'}>{label}</a>
              ))}
            </NavRow>

            <a href="#subscribe" className="btn hnav-cta">
              Get Alerts
            </a>
          </div>
        </header>

        {/* ── Ticker ── */}
        {ticker.length > 0 && (
          <div className="ticker-wrap">
            <div className="ticker-track">
              {tickerItems.map((c, i) => {
                const d = daysLeft(c.deadline)
                /* ── The row still filed as open whose day has already gone ──
                   `d <= 0` folded two different facts into one word. A row
                   whose deadline is today and a row whose deadline went by
                   last night both printed `today`, in the burnt orange this
                   site reserves for a deadline inside seven days, behind the
                   same orange dot — and six of the seven cells saying `today`
                   on the morning this was written were dated DEC 15, with
                   only one of them actually due. The cards further down the
                   same page have printed `Deadline passed` in muted ink since
                   2026-12-11, so one contest was asserting two opposite
                   things on one screen, and the ticker was the louder of the
                   two. It gets that run's fourth state in its own telegraphic
                   register — `passed` where a live row says `4d` — and the
                   status green behind it is left alone, because `Open` is the
                   database's claim and the organizer's, not a date's. */
                const past   = d < 0
                const urgent = d >= 0 && d <= 7
                // The second copy only exists to make the loop seamless: keep it out of
                // the tab order and away from screen readers.
                const dup = i >= ticker.length
                return (
                  <a
                    key={`${c.id}-${i}`}
                    href={c.url}
                    data-contest={c.id}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`tick-item${urgent ? ' tick-urgent' : ''}${past ? ' tick-past' : ''}${dup ? ' tick-dup' : ''}`}
                    aria-hidden={dup || undefined}
                    tabIndex={dup ? -1 : undefined}
                  >
                    <span className="dot" />
                    <span className="tick-name">{c.name}</span>
                    <span className="tick-days">{past ? 'passed' : d === 0 ? 'today' : `${d}d`}</span>
                    <span className="tick-date">{fmtShort(c.deadline)}</span>
                  </a>
                )
              })}
            </div>
          </div>
        )}

        {/* ── Hero ── */}
        <section style={{ padding: 'clamp(56px, 8vw, 96px) 0 clamp(48px, 6vw, 80px)', position: 'relative' }}>

          {/* Subtle dot grid */}
          <div className="dot-grid" style={{ position: 'absolute', inset: 0, opacity: 0.4, pointerEvents: 'none' }} />

          <div className="max-w-6xl mx-auto px-5" style={{ position: 'relative' }}>

            {/* Two-column grid: text left, featured contest right */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0,1fr) minmax(0,420px)',
              gap: 'clamp(32px, 5vw, 64px)',
              alignItems: 'center',
            }}
              className="hero-grid"
            >

              {/* ── LEFT COLUMN ── */}
              <div>
                {/* Status claim + presenter credit, as one meta line of type above
                    the headline. Both were 100px-radius capsules with their own
                    border and fill until 2026-10-26; see DESIGN_LOG.md. */}
                <div className="hero-meta">
                  <span className={`hero-meta-status${noListings ? ' is-down' : staleAsOf ? ' is-stale' : ''}`}>
                    <span
                      className={noListings ? 'dot dot-closed' : staleAsOf ? 'dot dot-upcoming' : 'dot dot-open live'}
                      style={{ width: 5, height: 5 }}
                    />
                    {noListings
                      ? 'Listings unavailable · reload to retry'
                      : staleAsOf
                        ? `Listings as of ${staleAsOf} · live data unavailable`
                        : `${open.length} contests open · updated daily`}
                  </span>

                  {/* Presented by Ruminate X */}
                  <a
                    href="https://www.ruminatex.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hero-meta-credit"
                  >
                    <span className="hero-meta-credit-label">Presented by</span>
                    <span className="hero-meta-credit-name">Ruminate X</span>
                    <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                    </svg>
                  </a>
                </div>

                {/* Headline */}
                <h1 style={{
                  fontFamily: 'Space Grotesk, sans-serif',
                  fontSize: 'clamp(40px, 6vw, 72px)',
                  fontWeight: 700,
                  lineHeight: 1.0,
                  letterSpacing: '-0.04em',
                  color: '#1B1916',
                  marginBottom: 22,
                  maxWidth: 680,
                }}>
                  Every AI film<br />contest.{' '}
                  <span className="g">One place.</span>
                </h1>

                <p style={{
                  fontSize: 'clamp(14px, 1.8vw, 17px)',
                  color: '#7A7469',
                  lineHeight: 1.8,
                  marginBottom: 40,
                  maxWidth: 500,
                }}>
                  The only tracker for creative AI film competitions, festivals, grants, and challenges.
                  Deadline-verified daily by an agent that actually reads each page.
                </p>

                {/* Figures row: ruled, not boxed. Three across on desktop, one ruled row
                    each on a phone (see .hero-stats in globals.css). Three, not four:
                    a contest is open, upcoming or closed and nothing else, so an
                    "Active" figure was always Open now + Coming soon added up, set the
                    same size as its own two parts. The browse masthead further down
                    still prints it, over the list it actually counts.
                    With no data this row is replaced, in the same ruled slot and at the
                    same height, by a sentence — zeros under OPEN NOW / IN PRIZES is the
                    one claim this site cannot survive making. */}
                {noListings ? (
                  <div style={{
                    maxWidth: 480,
                    marginBottom: 44,
                    borderTop: '1px solid rgba(27,25,22,0.16)',
                    borderBottom: '1px solid rgba(27,25,22,0.08)',
                    padding: '15px 0 16px',
                  }}>
                    <p style={{
                      fontFamily: 'Space Grotesk, sans-serif', fontSize: 15, fontWeight: 700,
                      color: '#1B1916', letterSpacing: '-0.02em', marginBottom: 6,
                    }}>
                      The listings didn’t load
                    </p>
                    <p style={{ fontSize: 13.5, color: '#6F6A61', lineHeight: 1.7, margin: 0 }}>
                      Nothing has been taken down — this page could not reach the contest
                      data just now. Reload in a minute and the full directory should be back.
                    </p>
                  </div>
                ) : (
                  <div className="hero-stats">
                    {[
                      { n: open.length,     label: 'Open now',    color: '#15803D' },
                      { n: upcoming.length, label: 'Coming soon', color: '#B45309' },
                      { n: totalPrize >= 1_000_000 ? `$${(totalPrize / 1_000_000).toFixed(1)}M+` : `$${Math.round(totalPrize / 1000)}K+`, label: 'In prizes', color: '#4338CA' },
                    ].map(s => (
                      <div key={s.label} className="hero-stat">
                        <span className="hero-stat-n" style={{ color: s.color }}>{s.n}</span>
                        <span className="hero-stat-label">{s.label}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Subscribe card */}
                <div id="subscribe" style={{ maxWidth: 420 }}>
                  <div style={{
                    border: '1px solid #E3DED3',
                    borderRadius: 16,
                    padding: '24px 24px',
                    background: '#FFFFFF',
                  }}>
                    <div style={{ fontSize: 10, color: '#4f46e5', fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 8 }}>
                      Free alerts + creator pack
                    </div>
                    <h2 style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 17, fontWeight: 700, color: '#1B1916', marginBottom: 5, letterSpacing: '-0.02em' }}>
                      Never miss a deadline
                    </h2>
                    <p style={{ fontSize: 13, color: '#6F6A61', marginBottom: 14, lineHeight: 1.7 }}>
                      New contests within a day of opening, a last call before deadlines close, and
                      what&apos;s closing each week — a few emails a month, never daily.
                      {!noListings && ` ${open.length} contests are open right now.`}
                      {' '}Signing up also sends you the <Link href={PACK_PATH} style={{ color: '#4338CA', fontWeight: 600 }}>free creator pack</Link>.
                    </p>

                    {/* Soonest-closing contests, named — a signup here should see
                        exactly what it will get alerted about, the way a contest
                        page's spec rail does, not a generic promise. */}
                    {ticker.length > 0 && (
                      <div style={{ marginBottom: 18 }}>
                        <div style={{
                          fontSize: 10, color: '#8B867C', textTransform: 'uppercase',
                          letterSpacing: '0.1em', fontFamily: 'Space Grotesk, sans-serif',
                          fontWeight: 600, marginBottom: 7,
                        }}>
                          Closing soonest
                        </div>
                        <div style={{ borderTop: '1px solid #ECE9E2' }}>
                          {ticker.slice(0, 3).map(c => {
                            // Prize text is free-form prose on most rows ("Official
                            // selection + screening..."); only show it here when it
                            // reduces to a short cash figure, same regex the hero
                            // stats already use, so the line never overflows.
                            const cash = c.prize.match(/\$[0-9,]+(?:\.[0-9]+)?[KkMm]?\+?/)?.[0]
                            return (
                              <div key={c.id} style={{
                                display: 'flex', justifyContent: 'space-between', gap: 10,
                                padding: '7px 0', borderBottom: '1px solid #ECE9E2',
                              }}>
                                <span style={{ fontSize: 12.5, color: '#3E3A33', lineHeight: 1.4, flex: 1, minWidth: 0 }}>
                                  {c.name}
                                </span>
                                {/* The deadline last, hard against the right edge, so
                                    it forms a column in a list that is sorted by it and
                                    named after it. It used to lead the cell and the cash
                                    figure trailed it, which pushed the date 78px left of
                                    the rows above it on any row that had a prize to show
                                    — the one fact being scanned was the one with no
                                    column. The prize keeps its place and drops one step
                                    of ink so the two read as different things. */}
                                <span style={{
                                  display: 'flex', alignItems: 'baseline', gap: 8,
                                  fontSize: 12, whiteSpace: 'nowrap',
                                  fontVariantNumeric: 'tabular-nums', flexShrink: 0,
                                }}>
                                  {cash && <span style={{ color: '#8B867C' }}>{cash}</span>}
                                  <span style={{ color: '#6F6A61' }}>{fmtShort(c.deadline)}</span>
                                </span>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    <EmailSubscribe />
                  </div>
                </div>
              </div>

              {/* ── RIGHT COLUMN: featured spotlight ── */}
              {featured && (
                <div className="hero-spotlight">
                  <FeaturedSpotlight contest={featured} />
                </div>
              )}
            </div>

          </div>
        </section>

        {/* ── Divider ── */}
        <div style={{ borderTop: '1px solid rgba(27,25,22,0.06)', margin: '0 auto', maxWidth: 1152 }} />

        {/* ── What this is: three drawings, three true statements ── */}
        <section className="max-w-6xl mx-auto px-5 pt-14 pb-2">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 18 }}>
            {[
              {
                art: <ClapperDrawing />, bg: '#E7F1F8', border: '#CFE2EF', ink: '#31536B',
                title: 'Every contest, one place',
                body: noListings
                  ? 'Festivals, studio challenges, grants and brand briefs, not just the famous ones.'
                  : `${trackedCount} tracked and ${open.length} open right now — festivals, studio challenges, grants and brand briefs, not just the famous ones.`,
              },
              {
                art: <CalendarDrawing />, bg: '#FBF4DE', border: '#F0E3BC', ink: '#6B5A22',
                title: 'Deadlines you can trust',
                body: 'An agent re-reads the official page every morning. When a festival extends or quietly closes, the date here changes that day.',
              },
              {
                art: <EnvelopeDrawing />, bg: '#FDEEEC', border: '#F5D9D5', ink: '#7C3A31',
                title: 'Told before it closes',
                body: 'One email when new contests open, one last call three days before a deadline. Never more than that.',
              },
            ].map(c => (
              <div key={c.title} style={{
                background: c.bg, border: `1px solid ${c.border}`, borderRadius: 14,
                padding: 20, display: 'flex', flexDirection: 'column', gap: 14,
              }}>
                <div style={{
                  background: 'rgba(255,255,255,0.72)', border: `1px solid ${c.border}`,
                  borderRadius: 10, height: 132, padding: 8,
                }}>
                  {c.art}
                </div>
                <div>
                  <h3 style={{
                    fontFamily: 'Space Grotesk, sans-serif', fontSize: 17, fontWeight: 700,
                    color: '#1B1916', letterSpacing: '-0.02em', marginBottom: 6,
                  }}>{c.title}</h3>
                  <p style={{ fontSize: 13.5, lineHeight: 1.65, color: c.ink, margin: 0 }}>{c.body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Free creator pack ── */}
        <CreatorPackSection />

        {/* ── Just added: evidence this week (see OPTIMIZER_BACKLOG.md) is that
             /contests/new is the fastest-growing signup source on the site,
             while the homepage — the biggest single source of signups — had no
             "just added" surface at all; a visitor had to already know that
             page existed. One row, scrollable rather than wrapped, so it never
             pushes the Browse section down; hidden entirely when nothing has
             been added in the last two weeks, same window /contests/new uses. ── */}
        {justAdded.length > 0 && (
          <section className="max-w-6xl mx-auto px-5 pt-2 pb-10">
            <h2 className="cbg">
              <span className="cbg-label">Just added</span>
              <span className="cbg-rule" aria-hidden="true" />
              <Link href="/contests/new" className="link-muted" style={{ fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap' }}>
                See all new →
              </Link>
            </h2>
            <div style={{
              display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4,
              scrollbarWidth: 'thin',
            }}>
              {justAdded.map(c => {
                /* ── The rail's one time-critical fact, told apart from the rest ──
                   Every other deadline on this site changes register once it is
                   inside seven days: the ticker directly above turns burnt orange
                   and prints `3d`, a card prints "3 days left" in #C2410C, the
                   contest page's rail leads on the count. This line was the one
                   holdout — a contest closing in three days and one closing in
                   six weeks both printed "Closes <date>" in the same #8B867C,
                   the quietest tone on the card, under a NEW mark in indigo that
                   is louder than either. The rail exists to send someone to a
                   contest they have not seen yet; the fact that decides whether
                   they can still enter was the only one set to be skimmed past.

                   `daysLeft` is the page's own helper, deliberately the same one
                   the ticker uses a few hundred lines up — a contest added this
                   week and closing this week shows in both, and two different
                   counts for one row on one screen is worse than either being
                   off. It is a server-side count in UTC, like the ticker's.

                   Colour only where the clock matters, so the row still reads as
                   one quiet set with one exception, not as eight alarms. */
                const d      = daysLeft(c.deadline)
                const past   = d < 0
                const urgent = d >= 0 && d <= 7
                const line   = past   ? 'Deadline passed'
                             : d === 0 ? 'Closes today'
                             : urgent ? `Closes ${fmtShort(c.deadline)} · ${d} ${d === 1 ? 'day' : 'days'} left`
                             : `Closes ${fmtShort(c.deadline)}`
                return (
                <Link
                  key={c.id}
                  href={`/contests/${c.id}`}
                  className="link-muted"
                  title={c.name}
                  style={{
                    /* Fixed, not `0 0 auto` with a max: a short name used to make
                       a narrower card, so the row's dates sat at eight different
                       left edges. One width means one column of "Closes". */
                    flex: '0 0 240px',
                    border: '1px solid #E3DED3', borderRadius: 12,
                    background: '#FFFFFF', padding: '10px 14px',
                    display: 'flex', flexDirection: 'column', gap: 4,
                  }}
                >
                  <span style={{
                    fontSize: 9.5, color: '#4f46e5', fontFamily: 'Space Grotesk, sans-serif',
                    fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase',
                  }}>
                    New
                  </span>
                  {/* The name is the only thing this rail exists to carry, and a
                      single nowrap line held about 27 characters — six of today's
                      eight were cut mid-word ("+RAIN Film Festival 2027 — Bar…").
                      Two lines take it to ~54. minHeight pins both lines whether
                      the name uses them or not, so "Closes" keeps one baseline
                      across the row. */}
                  <span style={{
                    fontSize: 13, color: '#1B1916', fontWeight: 600, lineHeight: 1.3,
                    display: '-webkit-box', WebkitBoxOrient: 'vertical',
                    WebkitLineClamp: 2, overflow: 'hidden',
                    minHeight: '33.8px',
                  }}>
                    {c.name}
                  </span>
                  <span style={{
                    fontSize: 11.5,
                    color: urgent ? '#C2410C' : '#8B867C',
                    fontWeight: urgent ? 600 : 400,
                  }}>
                    {line}
                  </span>
                </Link>
                )
              })}
            </div>
          </section>
        )}

        {/* ── Browse ── */}
        <section id="contests" className="max-w-6xl mx-auto px-5 py-14">
          <div className="bmast">
            <h2 className="bmast-title">Browse Competitions</h2>
            <div className="bmast-meta">
              <p className="bmast-count">
                {noListings
                  ? 'Verified against live sources daily'
                  : `${open.length + upcoming.length} active · verified against live sources daily`}
              </p>
              {/* A live green dot beside a notice that the list did not load is the
                  page disagreeing with itself. The agent still runs; it just has
                  nothing to say here until there is something to show. */}
              {!noListings && (
                <p className="bmast-agent">
                  <span className="dot dot-open live" />
                  <span className="bmast-agent-name">Research agent running daily</span>{' '}
                  <span className="bmast-agent-note">{'· fresh contests added\u00A024/7'}</span>
                </p>
              )}
            </div>
          </div>

          <ContestBrowser contests={allContests} />
        </section>

        {/* ── Studio pick: the brand reader's way to Ruminate X ──
             Was a question ("Looking to create cinematic AI content for your
             brand?") over a link to /cinematic-ads. It now says who the site
             recommends and links the page with the reasons; /cinematic-ads
             stays in the footer's Read column. Same .rcal aside, now shared
             with the inner pages (src/components/StudioPick.tsx). */}
        <section className="max-w-6xl mx-auto px-5 pb-12">
          <StudioPick />
        </section>

        {/* ── Bottom CTA ──
             The last borrowed tint on the site. This block was a 16px-radius
             panel filled #F3F0F9 behind an #E1DAF0 hairline with its caption in
             #4C3F72 — the Feature row out of src/lib/theme.ts, where purple
             means feature film and means it in every card tint and category
             chip above. The page's main subscribe pitch was wearing one
             category's colour. The contest page's deadline block lost the same
             three values on 2026-10-21; this is the other half of that run.
             Now it is what the FAQ below it and the figures above it already
             are: a rule, air, and type on paper.

             The panel was also costing the thing it contained. Its padding is
             clamp(28px, 4vw, 44px) on each side, taken off the email field at
             exactly the width where the field is tightest — 292px at 390px,
             against EmailSubscribe's own note that a 21-character address sets
             at 176px. Without it the field gets the whole 350px column.

             And the flex row left roughly 290px of dead air between a 460px
             text column and a 360px form at 1440px, with the drawing absolutely
             positioned into the corner behind them — where its box overlapped
             the consent sentence by 98px, legible only because the filmmaker's
             ink happens to sit low and right inside it. Three grid columns that
             meet: what we say, the thing you fill in, and the filmmaker, who
             now has her own column and cannot collide with anything. ── */}
        <section className="max-w-6xl mx-auto px-5 pb-24">
          <div className="hcta">
            <div className="hcta-say">
              <div className="hcta-cap">Always current</div>
              <h2 className="hcta-h">Know before the deadline.</h2>
              <p className="hcta-p">
                An AI agent searches the web daily, visits each contest URL, and verifies every deadline against the live page — so you never act on stale information.
              </p>
            </div>
            <div className="hcta-form">
              <EmailSubscribe compact />
            </div>
            {/* the filmmaker, watching for the next one */}
            <div aria-hidden className="hcta-draw">
              <FilmmakerDoodle />
            </div>
          </div>
        </section>

        {/* ── FAQ (mirrors the FAQPage JSON-LD above) ── */}
        <section className="max-w-6xl mx-auto px-5" style={{ padding: '56px 20px' }}>
          <h2 style={{
            fontFamily: 'Space Grotesk, sans-serif',
            fontSize: 'clamp(22px, 3.5vw, 30px)',
            fontWeight: 700,
            color: '#1B1916',
            marginBottom: 22,
            letterSpacing: '-0.03em',
          }}>
            Frequently asked
          </h2>
          <dl className="hfaq">
            {homeFaqs.map((f, i) => {
              const link = 'link' in f ? f.link : null
              const [before, after] = link && f.a.includes(link.text)
                ? [f.a.slice(0, f.a.indexOf(link.text)), f.a.slice(f.a.indexOf(link.text) + link.text.length)]
                : [f.a, null]
              return (
                <div className="hfaq-row" key={i}>
                  <dt className="hfaq-q">{f.q}</dt>
                  <dd className="hfaq-a">
                    {before}
                    {after !== null && link && (
                      <>
                        <a href={link.href}>{link.text}</a>
                        {after}
                      </>
                    )}
                  </dd>
                </div>
              )
            })}
          </dl>
        </section>

        {/* ── Footer ── */}
        <SiteFooter container="max-w-6xl" atHome />

      </div>
    </div>
  )
}
