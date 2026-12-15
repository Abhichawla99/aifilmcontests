import type { Metadata } from 'next'
import Link from 'next/link'
import InnerLayout from '@/components/InnerLayout'
import EmailSubscribe from '@/components/EmailSubscribe'
import { getAllContests } from '@/lib/contests-db'
import { formatDeadline } from '@/lib/deadline'
import { GUIDES } from '@/lib/content/guides'
import { CRAFT_GUIDES, CRAFT_GUIDE_ORDER } from '@/data/craft-guides'
import { BRAND_GUIDE_ORDER } from '@/data/brand-guides'
import { indexLead } from '@/components/ArticleLayout'

const BASE = 'https://aifilmcontests.com'

export const revalidate = 900

export const metadata: Metadata = {
  title: 'Guides | AI Film Contests',
  description:
    'Every AI film contest guide in one place: monthly deadline round-ups, how to submit to and win specific festivals, and craft guides for AI brand and commercial work.',
  openGraph: {
    title: 'Guides',
    description: 'Monthly deadline round-ups, festival-specific how-tos, and craft guides for AI brand and commercial work.',
    url: `${BASE}/guide`,
    siteName: 'AI Film Contests',
    images: [`${BASE}/opengraph-image`],
  },
  twitter: {
    card: 'summary_large_image',
    images: [`${BASE}/opengraph-image`],
    title: 'Guides',
    description: 'Monthly deadline round-ups, festival-specific how-tos, and craft guides for AI brand and commercial work.',
  },
  alternates: { canonical: `${BASE}/guide` },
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

function fmt(d: string) {
  const date = new Date(d)
  if (isNaN(date.getTime())) return null
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/* `shownAt` is the time of the date this row's own column prints -- the last
   cited deadline on a closed round-up, the published date on a live one --
   so the list can be ordered by what a reader can actually see. Before
   2026-12-15 the round-ups sorted on `date` while printing `closedDate` on
   six of their seven rows, and the column ran Sep 17 / Oct 20 / Nov 30 /
   Sep 7 / Jul 6 / Jul 20 / May 23. */
type Row = {
  slug: string
  title: string
  description: string
  date: string | null
  closedDate?: string | null
  shownAt: number
}

function GuideSection({ heading, rows }: { heading: string; rows: Row[] }) {
  if (rows.length === 0) return null
  return (
    <section style={{ marginBottom: 44 }}>
      <h2 style={sectionLabel}>{heading}</h2>
      {/* cr-list-meta-inline: below 620px the Updated/Closed column leaves the
          grid and sets as one line under the blurb, giving every title the full
          350px track instead of 253-260px. Guide titles are the longest strings
          on the site, and 10 of these 40 rows have no date at all yet still held
          that column's 72px open. The rule lives in globals.css's 620px block,
          shared with /topics. */}
      <div className="cr-list cr-list-meta-inline">
        {rows.map(row => {
          const since = row.closedDate
            ? { label: 'Closed', value: row.closedDate }
            : row.date ? { label: 'Updated', value: row.date } : null
          return (
          <Link key={row.slug} href={`/guide/${row.slug}`} className="cr-row">
            <div>
              <div className="cr-name">{row.title}</div>
              {/* The lead, not the whole description. These 49 descriptions
                  run to 960 characters — thirteen lines under one title at
                  1440px, twenty-one at 390px — so the index printed more of
                  an article than the article's own standfirst does. Same
                  helper, same sentence-first rule, as /topics. The ItemList
                  JSON-LD above still carries each description in full. */}
              <p className="cr-one">{indexLead(row.description)}</p>
            </div>
            {/* Always rendered, so the arrow keeps its own 18px track and the
                right edge still lines up down the desktop list. On a phone an
                empty one is hidden by `.cr-list-meta-inline .cr-since:empty`,
                since once the column is inline an empty div is an empty grid
                row and would open 9px of gap under the blurb on the 10 rows
                that carry no date. */}
            <div className={`cr-since${row.closedDate ? ' cr-since-past' : ''}`}>
              {since && (
                <>
                  <span className="cr-since-label">{since.label}</span>
                  <span className="cr-since-date">{since.value}</span>
                </>
              )}
            </div>
            <span className="cr-go" aria-hidden="true">&rarr;</span>
          </Link>
          )
        })}
      </div>
    </section>
  )
}

export default async function GuideIndexPage() {
  const all = await getAllContests()
  const openCount = all.filter(c => c.status === 'open').length

  // GUIDES (src/lib/content/guides.ts) covers two shapes: monthly/weekly
  // deadline round-ups (slug contains "deadlines-" or "closing") and
  // everything else -- general how-to-enter/win pieces and per-festival
  // submission guides. Split on that instead of hardcoding two lists so a
  // new guide of either shape shows up here without touching this file.
  // A guide's own cited contests say whether it's still live, the same
  // lookup sitemap.ts already does for lastModified -- see the 2026-11-01
  // OPTIMIZER_BACKLOG.md finding. Only flag a guide "Closed" when every
  // contest it cites has actually closed, so one still citing an open or
  // upcoming contest keeps its normal "Updated" date.
  const deadlineGuides: Row[] = []
  const howToGuides: Row[] = []
  for (const [slug, guide] of Object.entries(GUIDES)) {
    const cited = guide.featuredContestIds?.length
      ? all.filter(c => guide.featuredContestIds!.includes(c.id))
      : []
    const allCitedClosed = cited.length > 0 && cited.every(c => c.status === 'closed')
    const lastDeadline = cited.reduce((latest, c) => (!latest || c.deadline > latest) ? c.deadline : latest, '')
    const closedDate = allCitedClosed ? formatDeadline(lastDeadline) : null
    const shownOn = allCitedClosed ? lastDeadline : guide.datePublished
    const row: Row = {
      slug,
      title: guide.title,
      description: guide.description,
      date: guide.datePublished ? fmt(guide.datePublished) : null,
      closedDate,
      shownAt: shownOn ? new Date(shownOn).getTime() || 0 : 0,
    }
    if (/deadlines-|closing/.test(slug)) deadlineGuides.push(row)
    else howToGuides.push(row)
  }
  /* A round-up is a dated list, so it is ordered by its own dates: the ones
     still citing something a reader can enter first, the archive under them,
     each group newest down to oldest on the date its column actually prints. */
  deadlineGuides.sort((a, b) =>
    Number(!!a.closedDate) - Number(!!b.closedDate) || b.shownAt - a.shownAt)
  howToGuides.sort((a, b) => a.title.localeCompare(b.title))

  // Craft guides (src/data/craft-guides.ts) are a curated ten-part series
  // for brand/commercial work -- keep their own authored order, not alpha.
  const craftRow = (slug: string): Row => {
    const g = CRAFT_GUIDES[slug]
    const on = g.dateModified ?? g.datePublished
    return { slug, title: g.title, description: g.description, date: fmt(on), shownAt: new Date(on).getTime() || 0 }
  }
  const craftGuides: Row[] = CRAFT_GUIDE_ORDER
    .filter(slug => CRAFT_GUIDES[slug] && !BRAND_GUIDE_ORDER.includes(slug))
    .map(craftRow)

  // The brand series (src/data/brand-guides.ts) is for the other reader: a
  // brand choosing who makes its film. Same page shape, its own heading.
  const brandGuides: Row[] = BRAND_GUIDE_ORDER
    .filter(slug => CRAFT_GUIDES[slug])
    .map(craftRow)

  const allRows = [...deadlineGuides, ...howToGuides, ...craftGuides, ...brandGuides]

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'AI film contest guides',
    url: `${BASE}/guide`,
    numberOfItems: allRows.length,
    itemListElement: allRows.map((r, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: r.title,
      url: `${BASE}/guide/${r.slug}`,
      description: r.description,
    })),
  }

  return (
    <InnerLayout studioPick>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <div className="max-w-4xl mx-auto px-5 py-12">

        {/* Breadcrumb */}
        <p style={{ fontSize: 12, color: '#A8A296', marginBottom: 28 }}>
          <Link href="/" className="link-muted">AI Film Contests</Link>
          <span style={{ margin: '0 6px' }}>›</span>
          <span style={{ color: '#8B867C' }}>Guides</span>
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
            Guides
          </h1>
          <p style={{ fontSize: 16, color: '#7A7469', lineHeight: 1.7, maxWidth: 680 }}>
            {allRows.length} guides: monthly deadline round-ups, how to submit to and win specific
            festivals, a craft series for AI brand and commercial work, and answers for brands
            hiring an AI film studio.
          </p>
        </div>

        <GuideSection heading={`${deadlineGuides.length} Deadline round-ups`} rows={deadlineGuides} />
        <GuideSection heading={`${howToGuides.length} How to enter & win`} rows={howToGuides} />
        <GuideSection heading={`${craftGuides.length} Craft guides for brand work`} rows={craftGuides} />
        <GuideSection heading={`${brandGuides.length} For brands hiring a studio`} rows={brandGuides} />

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
