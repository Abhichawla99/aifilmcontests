import type { Metadata } from 'next'
import Link from 'next/link'
import { getAllContests } from '@/lib/contests-db'
import BackgroundFX from '@/components/BackgroundFX'
import SiteFooter from '@/components/SiteFooter'

export const metadata: Metadata = {
  title: 'Cinematic AI Advertising — How AI is Transforming Brand Filmmaking',
  description: 'From generative visuals to AI-directed narratives, discover how cinematic AI is changing the way brands tell stories. Tools, competitions, and studios leading the way.',
  keywords: ['cinematic AI advertising', 'AI brand films', 'generative AI commercial', 'AI video production', 'AI advertising agency', 'Ruminate X', 'brand filmmaking AI'],
  openGraph: {
    title: 'Cinematic AI Advertising — Brand Storytelling Reimagined',
    description: 'How generative AI is reshaping commercial filmmaking and brand storytelling. Competitions, tools, and the agencies leading the charge.',
    type: 'article',
    url: 'https://aifilmcontests.com/cinematic-ads',
    siteName: 'AI Film Contests',
    images: ['https://aifilmcontests.com/opengraph-image'],
  },
  twitter: {
    card: 'summary_large_image',
    images: ['https://aifilmcontests.com/opengraph-image'],
    title: 'Cinematic AI Advertising — Brand Storytelling Reimagined',
    description: 'How generative AI is reshaping commercial filmmaking and brand storytelling. Competitions, tools, and the agencies leading the charge.',
  },
  alternates: { canonical: 'https://aifilmcontests.com/cinematic-ads' },
}

export const revalidate = 900

const TOOLS = [
  { name: 'Runway Gen-3', desc: 'Text-to-video & video-to-video generation. The industry standard for cinematic AI production.' },
  { name: 'Sora',          desc: "OpenAI's physically accurate video model. Long clips with coherent motion and cinematic depth." },
  { name: 'Kling AI',      desc: 'High-fidelity motion, complex camera paths, and photorealistic output built for brand work.' },
  { name: 'Luma Dream Machine', desc: 'Smooth, dreamy video generation great for product films and brand identity pieces.' },
  { name: 'MidJourney',    desc: 'Best-in-class still image generation for storyboarding, key art, and concept development.' },
  { name: 'ElevenLabs',    desc: 'Hyper-realistic AI voice and sound design — critical for brand narrative and VO.' },
]

// Four reasons in the order the argument runs: speed, what the speed is worth,
// what you do with it, what it costs. Each one used to carry an emoji above the
// title. Neither 🛫 nor 🧾 is in src/lib/theme.ts, which is the whole of this
// site's emoji vocabulary, and the Principles rule them out twice over: never an
// emoji outside that file, and never one standing in for a UI icon. At the 24px
// they rendered at, the receipt was a grey smudge you could not read anyway.
const WHY = [
  {
    title: 'Speed to market',
    body: 'What once took weeks of production can go from brief to final film in days. AI removes friction at every stage — from concept to delivery.',
  },
  {
    title: 'Cinematic quality',
    body: 'Modern AI video models produce footage that rivals traditional production — with full control over lighting, mood, and motion.',
  },
  {
    title: 'Infinite iteration',
    body: "Brands can A/B test 10 versions of a spot instead of one, tuning creative in real time based on what's actually resonating.",
  },
  {
    title: 'Cost efficiency',
    body: 'AI-assisted production slashes the cost of high-end commercial content by 60–80%, opening cinematic storytelling to more brands.',
  },
]

export default async function CinematicAdsPage() {
  const allContests = await getAllContests()
  const relevant = allContests.filter(c =>
    (c.status === 'open' || c.status === 'upcoming') &&
    c.categories.some(cat => ['advertising', 'commercial', 'short-film'].includes(cat))
  ).slice(0, 4)

  return (
    <div style={{ background: '#FBFAF8', minHeight: '100vh', position: 'relative' }}>
      <BackgroundFX />

      {/* ── Dimmed orb for this page ── */}
      <div aria-hidden style={{ position: 'fixed', inset: 0, zIndex: 1, pointerEvents: 'none', overflow: 'hidden' }}>
        <div style={{
          position: 'absolute', width: 700, height: 700, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(99,102,241,0.1) 0%, transparent 70%)',
          top: -200, right: -200,
          animation: 'orb2 30s ease-in-out infinite',
        }} />
      </div>

      <div style={{ position: 'relative', zIndex: 10 }}>

        {/* ── Nav ──
            The site's inner-page header language (.inav-header, 2026-09-14):
            flat paper, one #E3DED3 hairline, sticky where there is room and
            static on a phone. This page had kept the pre-paper version — a
            translucent ground under backdropFilter: blur(16px), a 5%-ink rule
            and an indigo glow on the mark — all three on the never-reintroduce
            list, and it is the only header on the site still carrying them.
            See the .cad-head block in globals.css for the row geometry. */}
        <header className="cad-head">
          <div className="max-w-5xl mx-auto px-5 cad-row">
            <Link href="/" className="cad-brand">
              <span className="cad-mark" aria-hidden="true">AI</span>
              <span>AI Film Contests</span>
            </Link>
            <nav className="cad-nav">
              <Link href="/#contests" className="cad-link">Browse Contests</Link>
            </nav>
            <a
              href="https://www.ruminatex.com/ai-commercial-production"
              target="_blank"
              rel="noopener noreferrer"
              className="btn cad-cta"
            >
              Ruminate X ↗
            </a>
          </div>
        </header>

        {/* ── Hero ── */}
        <section style={{ padding: 'clamp(64px, 9vw, 110px) 0 clamp(48px, 6vw, 72px)' }}>
          <div className="max-w-5xl mx-auto px-5">

            {/* The hero's kind line. Set exactly like the four section labels
                further down this same page -- Why it matters, The stack,
                Compete, and the Ruminate X block -- which are all 11px Space
                Grotesk 700 at 0.1em in flat indigo, as type and nothing else.
                This one was the odd one out: the same words in a 100px-radius
                capsule with an indigo hairline, a 6% indigo fill and an 8px
                heroicons "sparkles" glyph. Three separate runs had already
                ruled that shape out for a label -- 2026-10-27 took the capsule
                off the featured-contest label, 2026-11-09 took it off the
                article band's kind line, and 2026-12-21 took the glyph off
                that line too, on the rule that an emoji or icon standing for a
                page type is a UI icon and the label should be read, not
                pointed at. The 2026-12-24 run flagged this one and left it for
                its own day; this is that day.

                The capsule also broke the page's left margin, which is the
                part a visitor sees without knowing why. Measured at 1440px:
                the h1, the standfirst, the CTA and all four section labels
                start at the container's own edge; the capsule's border starts
                there but its text starts 15px further in, so the first line of
                the page was the one line not on the page's left edge.

                22px below it is `.ah-kind`'s own margin -- the kind-line-to-
                headline gap the band already uses on roughly 190 pages --
                rather than the 12px the section labels use, because this
                headline runs to 64px where theirs run to 38px. The words are
                unchanged. */}
            <div style={{
              fontSize: 11, color: '#4F46E5',
              fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700,
              letterSpacing: '0.1em', textTransform: 'uppercase',
              lineHeight: 1.2, marginBottom: 22,
            }}>
              Cinematic AI · Brand Filmmaking
            </div>

            <h1 style={{
              fontFamily: 'Space Grotesk, sans-serif',
              fontSize: 'clamp(36px, 5.5vw, 64px)',
              fontWeight: 700,
              lineHeight: 1.05,
              letterSpacing: '-0.04em',
              color: '#1B1916',
              marginBottom: 24,
              maxWidth: 820,
            }}>
              AI is rewriting how brands<br />
              <span className="g">tell cinematic stories.</span>
            </h1>

            <p style={{
              fontSize: 'clamp(15px, 1.8vw, 18px)',
              color: '#8B867C',
              lineHeight: 1.8,
              maxWidth: 620,
              marginBottom: 40,
            }}>
              Generative video, AI-directed narratives, photorealistic brand worlds built overnight.
              This is the era of cinematic AI advertising — and it&apos;s only getting started.
            </p>

            {/* CTA pair */}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <a
                href="https://www.ruminatex.com/ai-commercial-production"
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
              >
                Work with Ruminate X
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
              </a>
              <Link
                href="/#contests"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  fontSize: 13, color: '#8B867C', textDecoration: 'none',
                  fontFamily: 'Space Grotesk, sans-serif', fontWeight: 500,
                  transition: 'color 0.15s',
                }}
              >
                Browse AI film competitions →
              </Link>
            </div>
          </div>
        </section>

        {/* ── Why AI advertising ── */}
        <section style={{ padding: 'clamp(40px, 6vw, 80px) 0' }}>
          <div className="max-w-5xl mx-auto px-5">
            <div style={{ marginBottom: 48 }}>
              <div style={{ fontSize: 11, color: '#4f46e5', fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 12 }}>
                Why it matters
              </div>
              <h2 style={{
                fontFamily: 'Space Grotesk, sans-serif',
                fontSize: 'clamp(24px, 3.5vw, 38px)',
                fontWeight: 700, letterSpacing: '-0.03em',
                color: '#1B1916', marginBottom: 12,
              }}>
                The case for cinematic AI
              </h2>
              <p style={{ fontSize: 15, color: '#8B867C', maxWidth: 520, lineHeight: 1.75 }}>
                Not cheaper content. Better content — at a pace and scale traditional production simply can&apos;t match.
              </p>
            </div>

            {/* A ruled definition list, not a four-up grid of identical boxes.
                src/app/creators/page.tsx holds an array under this same name,
                of this same shape — a short title, one sentence — and was moved
                onto .cr-why for exactly this reason; that rule's own comment in
                globals.css says "rather than a three-up grid of identical
                boxes". This page was the one that still had the grid.

                The boxes were also drawn at a weight nobody can see: a
                rgba(27,25,22,0.06) border around a 0.02 fill, plus a blur(8px)
                of paper against paper — the "component that failed to load"
                look the 2026-09-21 run stripped off this page's callout and the
                09-30 run off its footer. And the grid had arithmetic a list
                does not. Three 240px tracks and two 16px gaps need 752px of
                the 984px measure; a fourth would need 1008px, which a 1024px
                container never offers. So it was three across and never four
                at every width at or above 792px, and "Cost efficiency" sat
                alone on a second row with two thirds of it empty.

                Reuses .cr-why verbatim — no new CSS, no new idea, and the two
                pages now set the same kind of content the same way. */}
            <div className="cr-why">
              {WHY.map(item => (
                <div key={item.title} className="cr-why-row">
                  <div className="cr-why-t">{item.title}</div>
                  <p className="cr-why-b">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Ruminate X feature section ── */}
        <section style={{ padding: 'clamp(40px, 6vw, 80px) 0' }}>
          <div className="max-w-5xl mx-auto px-5">
            {/* A hairline and the page's own section grammar, not a gradient
                card. What stood here was the last of the dark theme's
                furniture on this page: a 20px-radius box on a 135° indigo →
                violet → white gradient, behind blur(16px), with a gradient
                hairline faded across its top and a 300px radial violet blob
                bleeding out of the bottom-right corner. The taste rules name
                the purple-to-blue gradient card outright, and it was carried
                as a job for a later run on 2026-09-21, 09-30, 10-21 and 10-24.

                Three things it cost, beyond the gradient itself:

                The block did not line up with the page. Every other section
                here — Why it matters, The stack, Compete — starts its caption
                at the container's left edge. The card's clamp(32px, 5vw, 56px)
                of padding pushed this one 56px in at 1440px, so the studio
                credit was the only block on the page whose first word sat off
                the page's own left margin.

                It invented a second caption style for itself. The page labels
                a section with 11px Space Grotesk 700 in #4f46e5 at 0.1em,
                uppercase, no container — three times. This one put 10px at
                600 and 0.08em in #4338CA inside a 100px-radius pill, so the
                only labelled thing wearing a chip was the one the page is
                being paid to feature.

                Both paragraphs were set in caption ink: #7A7469 and #8B867C,
                the greys this site uses for a byline or a count, not for the
                body of an argument. The Principles put body at #3E3A33, and
                the 10-23 run moved the homepage's subscribe sentence off the
                pale value for exactly this reason.

                Same words, same order, same URL. The button is untouched —
                it is flat indigo .btn, a real control, and it is now the only
                filled shape in the block. */}
            <div style={{ borderTop: '1px solid #E3DED3', paddingTop: 'clamp(26px, 3.4vw, 40px)' }}>
              <div style={{ fontSize: 11, color: '#4f46e5', fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 12 }}>
                Featured studio
              </div>

              <h2 style={{
                fontFamily: 'Space Grotesk, sans-serif',
                fontSize: 'clamp(24px, 3.5vw, 38px)',
                fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.1,
                color: '#1B1916', marginBottom: 14,
              }}>
                Ruminate X
              </h2>

              <p style={{ fontSize: 15, color: '#3E3A33', lineHeight: 1.75, maxWidth: 600, marginBottom: 12 }}>
                Ruminate X is an AI film studio that makes brand films and AI commercials for brands across the
                United States, its main market, and Canada, from consumer brands to pharma, labs and medical
                companies. It is based in Calgary. Every frame is
                made with generative AI; people write, board, edit, mix and grade every film. Brand films and
                commercials start at US$5,000 and are quoted from the brief.
              </p>
              <p style={{ fontSize: 14, color: '#6F6A61', lineHeight: 1.75, maxWidth: 600, marginBottom: 26 }}>
                Ruminate X is run by the same creative group as AI Film Contests. If your brand wants an AI
                commercial or brand film, from a social spot to a long-form brand story, start with its brief form.
              </p>

              <a
                href="https://www.ruminatex.com/ai-commercial-production"
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
                style={{ display: 'inline-flex' }}
              >
                Visit Ruminate X
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              </a>
            </div>
          </div>
        </section>

        {/* ── Tools / Ecosystem ── */}
        <section style={{ padding: 'clamp(40px, 6vw, 72px) 0' }}>
          <div className="max-w-5xl mx-auto px-5">
            <div style={{ marginBottom: 40 }}>
              <div style={{ fontSize: 11, color: '#4f46e5', fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 12 }}>
                The stack
              </div>
              <h2 style={{
                fontFamily: 'Space Grotesk, sans-serif',
                fontSize: 'clamp(22px, 3vw, 34px)',
                fontWeight: 700, letterSpacing: '-0.03em',
                color: '#1B1916', marginBottom: 10,
              }}>
                Tools powering cinematic AI
              </h2>
              <p style={{ fontSize: 14, color: '#8B867C', lineHeight: 1.7 }}>
                The professional toolkit used for high-end AI brand and commercial content.
              </p>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 12,
            }}>
              {TOOLS.map(t => (
                <div key={t.name} style={{
                  border: '1px solid rgba(27,25,22,0.05)',
                  borderRadius: 12,
                  padding: '18px 20px',
                  background: 'rgba(27,25,22,0.015)',
                }}>
                  <div style={{
                    fontFamily: 'Space Grotesk, sans-serif',
                    fontSize: 13, fontWeight: 700,
                    color: '#6D28D9', marginBottom: 7,
                  }}>
                    {t.name}
                  </div>
                  <p style={{ fontSize: 12, color: '#8B867C', lineHeight: 1.65 }}>{t.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Relevant contests ── */}
        {relevant.length > 0 && (
          <section style={{ padding: 'clamp(40px, 6vw, 72px) 0' }}>
            <div className="max-w-5xl mx-auto px-5">
              <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 28, gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: 11, color: '#4f46e5', fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 10 }}>
                    Compete
                  </div>
                  <h2 style={{
                    fontFamily: 'Space Grotesk, sans-serif',
                    fontSize: 'clamp(20px, 2.8vw, 30px)',
                    fontWeight: 700, letterSpacing: '-0.03em', color: '#1B1916',
                  }}>
                    Open competitions in commercial AI
                  </h2>
                </div>
                <Link href="/#contests" style={{
                  fontSize: 13, color: '#8B867C', textDecoration: 'none',
                  fontFamily: 'Space Grotesk, sans-serif', fontWeight: 500,
                  border: '1px solid rgba(27,25,22,0.06)',
                  borderRadius: 8, padding: '6px 14px',
                  transition: 'color 0.15s',
                  whiteSpace: 'nowrap',
                }}>
                  View all →
                </Link>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
                {relevant.map(c => {
                  const dl = new Date(c.deadline)
                  const days = Math.ceil((dl.getTime() - Date.now()) / 86_400_000)
                  return (
                    <Link key={c.id} href={`/contests/${c.id}`} style={{
                      display: 'block', textDecoration: 'none',
                      border: '1px solid rgba(27,25,22,0.06)',
                      borderRadius: 12, padding: '20px',
                      background: 'rgba(27,25,22,0.02)',
                      transition: 'border-color 0.2s, transform 0.18s',
                    }}
                      onMouseEnter={undefined}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                        <span style={{
                          fontSize: 10, fontFamily: 'Space Grotesk, sans-serif', fontWeight: 600,
                          color: c.status === 'open' ? '#15803D' : '#B45309',
                          background: c.status === 'open' ? 'rgba(34,197,94,0.08)' : 'rgba(245,158,11,0.08)',
                          border: `1px solid ${c.status === 'open' ? 'rgba(34,197,94,0.2)' : 'rgba(245,158,11,0.2)'}`,
                          borderRadius: 6, padding: '2px 8px',
                          textTransform: 'uppercase', letterSpacing: '0.05em',
                        }}>
                          {c.status === 'open' ? 'Open' : 'Coming Soon'}
                        </span>
                        <span style={{ fontSize: 11, color: days <= 7 ? '#C2410C' : '#8B867C', fontFamily: 'Space Grotesk, sans-serif' }}>
                          {days > 0 ? `${days}d left` : 'Closes today'}
                        </span>
                      </div>
                      <h3 style={{
                        fontFamily: 'Space Grotesk, sans-serif',
                        fontSize: 14, fontWeight: 700, color: '#26231E',
                        marginBottom: 4, letterSpacing: '-0.01em', lineHeight: 1.3,
                      }}>
                        {c.name}
                      </h3>
                      <p style={{ fontSize: 11, color: '#A8A296', fontFamily: 'Space Grotesk, sans-serif', marginBottom: 12 }}>{c.organizer}</p>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#4338CA', fontFamily: 'Space Grotesk, sans-serif' }}>{c.prize}</div>
                    </Link>
                  )
                })}
              </div>
            </div>
          </section>
        )}

        {/* ── Footer ── */}
        <SiteFooter />

      </div>
    </div>
  )
}
