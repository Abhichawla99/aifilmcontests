import type { Metadata } from 'next'
import Link from 'next/link'
import InnerLayout from '@/components/InnerLayout'
import EmailSubscribe from '@/components/EmailSubscribe'
import { getAllContests } from '@/lib/contests-db'
import { LOCATIONS } from '@/lib/content/locations'

const BASE = 'https://aifilmcontests.com'

export const revalidate = 900

export const metadata: Metadata = {
  title: 'AI Film Contests by Location | AI Film Contests',
  description:
    'AI film contests for filmmakers in the USA, Europe, the UK, online/remote, and worldwide — with how many are open right now.',
  openGraph: {
    title: 'AI Film Contests by Location',
    description: 'AI film contests for filmmakers in the USA, Europe, the UK, online/remote, and worldwide.',
    url: `${BASE}/location`,
    siteName: 'AI Film Contests',
    images: [`${BASE}/opengraph-image`],
  },
  twitter: {
    card: 'summary_large_image',
    images: [`${BASE}/opengraph-image`],
    title: 'AI Film Contests by Location',
    description: 'AI film contests for filmmakers in the USA, Europe, the UK, online/remote, and worldwide.',
  },
  alternates: { canonical: `${BASE}/location` },
}

const sectionLabel: React.CSSProperties = {
  fontFamily: 'Space Grotesk, sans-serif',
  fontSize: 13,
  fontWeight: 600,
  color: '#8B867C',
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  marginBottom: 16,
}

export default async function LocationIndexPage() {
  const all = await getAllContests()
  // Each location page shows the same "all open" set today (see the comment
  // in location/[slug]/page.tsx -- most AI film contests are globally open,
  // so there's no real per-location filter to count against).
  const openCount = all.filter(c => c.status === 'open').length

  const rows = Object.entries(LOCATIONS)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'AI film contests by location',
    url: `${BASE}/location`,
    numberOfItems: rows.length,
    itemListElement: rows.map(([slug, loc], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: loc.label,
      url: `${BASE}/location/${slug}`,
      description: loc.description,
    })),
  }

  return (
    <InnerLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <div className="max-w-4xl mx-auto px-5 py-12">

        {/* Breadcrumb */}
        <p style={{ fontSize: 12, color: '#A8A296', marginBottom: 28 }}>
          <Link href="/" className="link-muted">AI Film Contests</Link>
          <span style={{ margin: '0 6px' }}>›</span>
          <span style={{ color: '#8B867C' }}>By Location</span>
        </p>

        {/* Header */}
        <div style={{ marginBottom: 40 }}>
          <h1 style={{
            fontFamily: 'Space Grotesk, sans-serif',
            fontSize: 'clamp(24px, 4vw, 38px)',
            fontWeight: 700,
            lineHeight: 1.1,
            letterSpacing: '-0.02em',
            color: '#1B1916',
            marginBottom: 16,
          }}>
            AI film contests by location
          </h1>
          <p style={{ fontSize: 16, color: '#7A7469', lineHeight: 1.7, maxWidth: 680 }}>
            Most AI film contests are online-first and open to entrants worldwide — these pages group
            them by the region filmmakers most often search for.
          </p>
          {/* The one figure this roster has, said once, where it is true.
              See the comment on the roster below. */}
          <p style={{
            fontSize: 14, color: '#8B867C', lineHeight: 1.65, maxWidth: 680,
            marginTop: 12, fontVariantNumeric: 'tabular-nums',
          }}>
            All {openCount} contests open today take entries from every one of these {rows.length} regions.
            The pages differ in what they explain, not in what they list.
          </p>
        </div>

        {/* Roster */}
        <section style={{ marginBottom: 44 }}>
          {/* No count column. Every one of the eight ruled indexes carries a
              right-hand figure, and on seven of them it varies down the list:
              /prize reads 21, 5, 41, 12; /categories and /tools the same. This
              one printed the same number five times — 68, 68, 68, 68, 68 —
              under the caption "Open now", because there is no per-location
              filter behind these pages (see the note in location/[slug]) and
              every region genuinely gets the whole open programme. True, and it
              reads as a bug: five identical figures in a column is the shape of
              a query that failed, and it is the only number on the page a
              reader is invited to compare. MUBI's awards-and-festivals roster
              prints no count beside Cannes, Venice or Sundance at all — a mark
              and a name — and gives a figure only where it varies. So the
              figure moves to the standfirst above, where one number is a fact
              about the set rather than a failed comparison, and the rows keep
              name, note and arrow. .cr-row-nocount already exists for exactly
              this (/topics, 2026-11-10); no new class, no new rule. */}
          <div className="cr-head">
            <h2 style={{ ...sectionLabel, marginBottom: 0 }}>{rows.length} Locations</h2>
          </div>
          <div className="cr-list">
            {rows.map(([slug, loc]) => (
              <Link key={slug} href={`/location/${slug}`} className="cr-row cr-row-nocount">
                <div>
                  <div className="cr-name">{loc.label}</div>
                  <p className="cr-one">{loc.filterNote}</p>
                </div>
                <span className="cr-go" aria-hidden="true">&rarr;</span>
              </Link>
            ))}
          </div>
        </section>

        {/* Subscribe */}
        <section style={{ borderTop: '1px solid rgba(27,25,22,0.05)', paddingTop: 32, marginBottom: 32 }}>
          <h2 style={sectionLabel}>Never miss a deadline</h2>
          <EmailSubscribe compact openCount={openCount} />
        </section>

        <Link href="/" className="link-muted" style={{ fontSize: 13 }}>← Back to all AI film contests</Link>

      </div>
    </InnerLayout>
  )
}
