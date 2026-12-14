import type { Metadata } from 'next'
import Link from 'next/link'
import InnerLayout from '@/components/InnerLayout'
import EmailSubscribe from '@/components/EmailSubscribe'
import ContestCard from '@/components/ContestCard'
import { ArticleHeader } from '@/components/ArticleLayout'
import { getAllContests } from '@/lib/contests-db'
import { isForStudents } from '@/lib/contest-filters'

const BASE = 'https://aifilmcontests.com'

export const revalidate = 900

export const metadata: Metadata = {
  title: 'AI Film Contests for Students | AI Film Contests',
  description:
    'Open AI film competitions whose eligibility welcomes students. Verified daily.',
  openGraph: {
    title: 'AI Film Contests for Students',
    description: 'Open AI film competitions whose eligibility welcomes students.',
    url: `${BASE}/contests/student`,
    siteName: 'AI Film Contests',
    images: [`${BASE}/opengraph-image`],
  },
  twitter: {
    card: 'summary_large_image',
    images: [`${BASE}/opengraph-image`],
    title: 'AI Film Contests for Students',
    description: 'Open AI film competitions whose eligibility welcomes students.',
  },
  alternates: { canonical: `${BASE}/contests/student` },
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

export default async function StudentContestsPage() {
  const all = await getAllContests()

  const contests = all
    .filter(c => c.status === 'open')
    .filter(c => isForStudents(c.eligibility))
    .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'AI film contests for students',
    url: `${BASE}/contests/student`,
    numberOfItems: contests.length,
    itemListElement: contests.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      url: `${BASE}/contests/${c.id}`,
      description: c.description,
    })),
  }

  return (
    <InnerLayout studioPick>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <div className="max-w-5xl mx-auto px-5 py-12">

        {/* Breadcrumb */}
        <p style={{ fontSize: 12, color: '#A8A296', marginBottom: 28 }}>
          <Link href="/" className="link-muted">AI Film Contests</Link>
          <span style={{ margin: '0 6px' }}>›</span>
          <span style={{ color: '#8B867C' }}>Student</span>
        </p>

        <ArticleHeader
          slug="student"
          kind="Category"
          emoji="🎓"
          title="AI film contests for students"
          standfirst="Open competitions whose eligibility explicitly welcomes students, from film-school assignments to open calls with a student division."
          meta={[contests.length === 1 ? '1 student-eligible contest open now' : `${contests.length} student-eligible contests open now`]}
        />

        {contests.length > 0 ? (
          <section style={{ marginBottom: 40 }}>
            {/* The list's order, not its size. Every one of these five hubs already
                prints its count in the band above ("19 free contests open now"),
                so a bare "19 Contests" 40px under it restated the one figure the
                reader had just read and left unsaid the thing that is nowhere on
                the page: what the order is. Four of the five sort by deadline
                ascending, /new sorts by newest first, and nothing told you which
                you were looking at. Set in the grouped-list head the browse list
                has used since the grid was written — label, hairline to the right
                edge — so the hubs stop being the only lists on the site with a
                head of their own. The count stays for a screen reader. */}
            <h2 className="cbg">
              <span className="cbg-label">Closing soonest</span>
              <span className="sr-only">, {contests.length} contest{contests.length === 1 ? '' : 's'}</span>
              <span className="cbg-rule" aria-hidden="true" />
            </h2>
            <div className="card-grid" style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: 16,
            }}>
              {contests.map(c => <ContestCard key={c.id} contest={c} />)}
            </div>
          </section>
        ) : (
          <div style={{ textAlign: 'center', padding: '60px 0', color: '#8B867C' }}>
            <p style={{ fontSize: 15, marginBottom: 16 }}>No student-eligible contests open right now.</p>
            <Link href="/" className="link-muted" style={{ fontSize: 13 }}>Browse all contests →</Link>
          </div>
        )}

        {/* Subscribe */}
        <section style={{ borderTop: '1px solid rgba(27,25,22,0.05)', paddingTop: 32, marginBottom: 32 }}>
          <h2 style={sectionLabel}>Never miss a deadline</h2>
          <EmailSubscribe compact openCount={all.filter(c => c.status === 'open').length} />
        </section>

        <p style={{ fontSize: 13 }}>
          <Link href="/" className="link-muted">← Back to all AI film contests</Link>
          <span style={{ margin: '0 8px', color: '#D8D4C8' }} aria-hidden="true">·</span>
          <Link href="/submit" className="link-muted">Know a contest we&apos;re missing?</Link>
        </p>

      </div>
    </InnerLayout>
  )
}
