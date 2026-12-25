import type { Metadata } from 'next'
import { ArticleHeader, P, splitStandfirst } from '@/components/ArticleLayout'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import InnerLayout from '@/components/InnerLayout'
import EmailSubscribe from '@/components/EmailSubscribe'
import BadgeEmbed from '@/components/BadgeEmbed'
import { creators, getCreator } from '@/data/creators'
import { getAllContests, getContestById } from '@/lib/contests-db'

const BASE = 'https://aifilmcontests.com'

export const revalidate = 900

export async function generateStaticParams() {
  return creators.map(c => ({ slug: c.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const c = getCreator(slug)
  if (!c) return { title: 'Not Found' }

  const title = `${c.name} — ${c.type === 'studio' ? 'AI film studio' : 'AI filmmaker'} in ${c.location} | AI Film Contests`
  const description = `${c.oneLiner} Work, links and where to find ${c.name}.`

  return {
    title,
    description,
    openGraph: { title, description, url: `${BASE}/creators/${c.slug}`, siteName: 'AI Film Contests', images: [`${BASE}/opengraph-image`] },
    twitter: { card: 'summary_large_image', images: [`${BASE}/opengraph-image`], title, description },
    alternates: { canonical: `${BASE}/creators/${c.slug}` },
  }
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
  return new Date(d).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

export default async function CreatorProfile({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const c = getCreator(slug)
  if (!c) notFound()

  // Only contests that actually exist in the directory get linked.
  const entered = (
    await Promise.all((c.contests ?? []).map(id => getContestById(id)))
  ).filter((x): x is NonNullable<typeof x> => Boolean(x))

  const openCount = (await getAllContests()).filter(x => x.status === 'open').length

  /* The band holds a standfirst: the two or three sentences that say who this
     person is. Every creator bio here runs 430 to 805 characters — the whole
     biography, awards and all — and all of it was being set as that standfirst:
     19px display prose in the tint's own colour, ten lines deep inside a
     coloured box. The split helper the guide and topic pages have used since
     they were built keeps the identifying sentences in the band and hands the
     rest back as body prose. Nothing is dropped; the evidence just moves to
     reading size and reading ink. */
  const bio = splitStandfirst(c.bio)

  const mailto =
    'mailto:abhixchawla@gmail.com?subject=' +
    encodeURIComponent('Feature me on AI Film Contests')

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': c.type === 'studio' ? 'Organization' : 'Person',
    name: c.name,
    url: c.website,
    description: c.bio,
    ...(c.type === 'studio'
      ? { address: { '@type': 'PostalAddress', addressLocality: c.location } }
      : { homeLocation: { '@type': 'Place', name: c.location } }),
    sameAs: [`${BASE}/creators/${c.slug}`],
    subjectOf: c.workLinks.map(w => ({ '@type': 'VideoObject', name: w.title, url: w.url })),
  }

  return (
    <InnerLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <div className="max-w-5xl mx-auto px-5 py-12">

        {/* Breadcrumb */}
        <p style={{ fontSize: 12, color: '#A8A296', marginBottom: 28 }}>
          <Link href="/" className="link-muted">AI Film Contests</Link>
          <span style={{ margin: '0 6px' }}>›</span>
          <Link href="/creators" className="link-muted">Featured Creators</Link>
          <span style={{ margin: '0 6px' }}>›</span>
          <span style={{ color: '#8B867C' }}>{c.name}</span>
        </p>

        <ArticleHeader
          slug={c.slug}
          kind="Creator"
          title={c.name}
          standfirst={bio.lead}
          meta={[c.type === 'studio' ? 'Studio' : 'Filmmaker', c.location, `Featured since ${fmt(c.featuredSince)}`]}
        >
          <a
            href={c.website}
            target="_blank"
            rel="noopener"
            className="btn"
            style={{ marginTop: 20, padding: '11px 20px', fontSize: 14 }}
          >
            Visit {c.website.replace(/^https?:\/\//, '').replace(/\/$/, '')} →
          </a>
        </ArticleHeader>

        {/* The rest of the biography, at the site's reading size and measure.
            This is where the awards and the client work actually live, so it is
            the half of the text a reader came to check. */}
        {bio.rest && (
          <section style={{ marginBottom: 22 }}>
            <P>{bio.rest}</P>
          </section>
        )}

        {/* Tags — a fact line under a caption, not a row of chips. See .ctags. */}
        {c.tags.length > 0 && (
          <section style={{ marginBottom: 40 }}>
            <h2 style={{ ...sectionLabel, marginBottom: 10 }}>Tagged</h2>
            <p className="ctags">
              {c.tags.map(t => t.replace(/-/g, ' ')).join(', ')}
            </p>
          </section>
        )}

        {/* Work */}
        {c.workLinks.length > 0 && (
          <section style={{ marginBottom: 40 }}>
            <h2 style={sectionLabel}>Selected work</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {c.workLinks.map(w => (
                <a key={w.url} href={w.url} target="_blank" rel="noopener" style={{ textDecoration: 'none' }}>
                  <div className="card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0 }}>
                      <div className="card-title" style={{ fontFamily: 'Space Grotesk, sans-serif', fontWeight: 600, fontSize: 15, color: '#1B1916' }}>
                        {w.title}
                      </div>
                      {w.client && <div style={{ fontSize: 12, color: '#8B867C', marginTop: 2 }}>{w.client}</div>}
                    </div>
                    <span className="card-cta" style={{ fontSize: 13, fontWeight: 600, color: '#4F46E5', whiteSpace: 'nowrap' }}>
                      Watch <span className="card-arrow" style={{ display: 'inline-block' }}>→</span>
                    </span>
                  </div>
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Contests entered */}
        {entered.length > 0 && (
          <section style={{ marginBottom: 40 }}>
            <h2 style={sectionLabel}>Contests in this directory</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {entered.map(ct => (
                <Link key={ct.id} href={`/contests/${ct.id}`} style={{ textDecoration: 'none' }}>
                  <div className="card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0 }}>
                      <div className="card-title" style={{ fontFamily: 'Space Grotesk, sans-serif', fontWeight: 600, fontSize: 15, color: '#1B1916' }}>{ct.name}</div>
                      <div style={{ fontSize: 12, color: '#8B867C', marginTop: 2 }}>{ct.organizer}</div>
                    </div>
                    <span className="card-cta" style={{ fontSize: 13, fontWeight: 600, color: '#4F46E5', whiteSpace: 'nowrap' }}>
                      View contest <span className="card-arrow" style={{ display: 'inline-block' }}>→</span>
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Badge + embed snippet */}
        <BadgeEmbed slug={c.slug} name={c.name} />

        {/* Get featured */}
        <section className="card" style={{ padding: '24px 26px', marginBottom: 40 }}>
          <h2 style={{ ...sectionLabel, marginBottom: 10 }}>Get featured</h2>
          <p style={{ fontSize: 14, color: '#6F6A61', lineHeight: 1.7, margin: '0 0 16px', maxWidth: 620 }}>
            Want a profile like this one? Send your site and two or three links to finished
            pieces. Profiles are free and written from your own site.
          </p>
          <a href={mailto} style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '12px 22px',
            borderRadius: 10,
            background: 'rgba(27,25,22,0.06)',
            border: '1px solid rgba(27,25,22,0.09)',
            color: '#3E3A33',
            fontWeight: 600,
            fontSize: 14,
            textDecoration: 'none',
            fontFamily: 'Space Grotesk, sans-serif',
          }}>
            Email us to get featured →
          </a>
        </section>

        {/* Subscribe */}
        <section style={{ borderTop: '1px solid rgba(27,25,22,0.05)', paddingTop: 32, marginBottom: 32 }}>
          <h2 style={sectionLabel}>Never miss a deadline</h2>
          <EmailSubscribe compact openCount={openCount} />
        </section>

        <Link href="/creators" className="link-muted" style={{ fontSize: 13 }}>← All featured creators</Link>

      </div>
    </InnerLayout>
  )
}
