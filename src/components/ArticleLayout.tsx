import React from 'react'
import Link from 'next/link'
import { tintForSlug } from '@/lib/theme'

/* The editorial shell shared by /guide and /topics.
   Two jobs: keep prose at a readable measure, and give a long article a spine
   you can navigate. Server components — no JS ships. */

export const MEASURE = 700

export function headingId(h: string) {
  return h.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
}

/** A standfirst is a sentence or two, not the whole abstract. Take whole
    sentences up to ~280 characters for the header; the remainder becomes the
    article's first paragraph, so nothing is lost. */
export function splitStandfirst(text: string, max = 280): { lead: string; rest?: string } {
  const t = (text ?? '').trim()
  if (t.length <= max) return { lead: t }
  const parts = t.match(/[^.!?]+[.!?]+(\s|$)/g)
  if (!parts) return { lead: t.slice(0, max).trim() + '…', rest: t }
  let lead = ''
  let i = 0
  while (i < parts.length && (lead + parts[i]).trim().length <= max) { lead += parts[i]; i++ }
  if (!lead) { lead = parts[0]; i = 1 }
  const rest = parts.slice(i).join('').trim()
  return { lead: lead.trim(), rest: rest || undefined }
}

/** The same idea one size down, for an index row rather than a page header.
    /guide lists 49 descriptions and /topics 108, and a row that prints the
    whole description buries the next title under up to thirteen lines of
    prose — more of the article than the article's own standfirst shows.
    Take whole sentences up to ~190 characters (about three lines at the
    13px/56ch measure .cr-one sets, four at 390px). The 190 is a ceiling as
    well as a target: some of these descriptions are a single 380-character
    sentence, so when one sentence is already over budget, end it on the last
    whole word that fits and drop any comma, dash or colon the cut leaves
    hanging — the rule ContestCard has used since 2026-10-08. The full text
    stays on the article itself and in the index's ItemList JSON-LD. */
export function indexLead(text: string, max = 190): string {
  const lead = splitStandfirst(text, max).lead
  if (lead.length <= max) return lead
  const cut = lead.slice(0, max + 1)
  const space = cut.lastIndexOf(' ')
  return cut.slice(0, space > 0 ? space : max).replace(/[\s,;:—–-]+$/, '') + '…'
}

export function readingMinutes(text: string) {
  return Math.max(1, Math.round(text.split(/\s+/).length / 220))
}

/** A craft guide or topic page is where the long tail actually lands, but
 *  the only way off it was the full directory the nav already offers. In the
 *  30 days to 2026-12-19 the homepage, /contests/new, /starter-pack and one
 *  guide page accounted for signups from 4 of 525 sitemap pages — the form
 *  (EmailSubscribe) is already on every one of these templates, so the gap
 *  is that a reader never sees the two pages that actually convert: the
 *  shortest path to an open deadline, and the free pack. Shared by
 *  /guide/[slug], CraftGuidePage and /topics/[slug] so it only needs writing
 *  once. Whether it moves the needle is unmeasured — Vercel Web Analytics is
 *  still off, so there is no page-traffic signal to check it against, only
 *  the signup-source counts this was built from. */
export function ConvertPair() {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 18px', marginBottom: 28 }}>
      <Link href="/contests/closing-soon" className="btn" style={{ padding: '8px 16px', fontSize: 13 }}>
        See what's closing soon →
      </Link>
      <Link href="/starter-pack" className="link-muted" style={{ fontSize: 13 }}>
        Get the free creator pack →
      </Link>
    </div>
  )
}

export function ArticleHeader({
  slug, kind, title, standfirst, updated, minutes, meta, children,
}: {
  slug: string
  kind: string
  title: string
  standfirst?: string
  updated?: string
  /** Reading time is only meaningful for prose. Omit on index pages. */
  minutes?: number
  /** Extra facts for the meta row, e.g. "26 open now". */
  meta?: string[]
  children?: React.ReactNode
}) {
  const tint = tintForSlug(slug)
  const facts = [
    ...(updated ? [`Updated ${updated}`] : []),
    ...(minutes ? [`${minutes} min read`] : []),
    ...(meta ?? []),
  ]
  return (
    <header style={{
      background: tint.bg,
      border: `1px solid ${tint.border}`,
      borderRadius: 16,
      padding: 'clamp(24px, 3.5vw, 40px)',
      marginBottom: 40,
    }}>
      {/* The band's kind line. On 2026-11-09 this lost its capsule and kept its
          glyph, on the reading that "the emoji are the site's private language
          and the Principles protect them". That was the wrong set. The private
          language the Principles name is the eight category emoji in
          `src/lib/theme.ts` — 🎞️ short film, 📽️ feature, 🎠 animation and the rest
          — each one standing for a fact on a row. These thirteen were a second,
          undeclared set that stood for a *page type*, which is a UI icon, and
          the same Principles say never an emoji standing in for a UI icon.
          Two of them were not even pictures: 🆓 and 🆕 are Unicode's squared
          badges, so /contests/free printed a blue-and-white FREE sticker in a
          cream band, the only blue on the page, a few inches under the real
          indigo FREE pill in the pack banner — one page, two different FREE
          chips, one of them a glyph. And the word was always right there: the
          sticker sat in front of ENTRY FEE above a headline reading "Free AI
          film contests".
          So the glyph goes and the label stands on its own, which is how every
          other label on the site is already set — FEATURED CONTEST, PRIZE POOL,
          CLOSING SOONEST, SUBMIT A CONTEST all carry type and nothing else.
          The eight in theme.ts are untouched, on the cards and in the category
          row where they were designed to live, and are now the only emoji in
          the interface. */}
      <p className="ah-kind" style={{ color: tint.text }}>
        {kind}
      </p>

      <h1 style={{
        fontFamily: 'Space Grotesk, sans-serif',
        fontSize: 'clamp(26px, 4.2vw, 44px)',
        fontWeight: 700, lineHeight: 1.08, letterSpacing: '-0.03em',
        color: '#1B1916', marginBottom: standfirst ? 18 : 14, maxWidth: 900,
      }}>
        {title}
      </h1>

      {standfirst && (
        <p style={{
          fontSize: 'clamp(16px, 1.6vw, 19px)', lineHeight: 1.6, color: tint.text,
          maxWidth: 760, marginBottom: 18,
        }}>
          {standfirst}
        </p>
      )}

      {/* The band's footer strip. The page's facts and the standing
          verification line used to share one dot-separated flex row, so at
          phone width the row wrapped and left a · hanging off the end of a
          line, and the sentence that says why these dates can be believed read
          as just one more item in the run. A hairline does the separating now:
          the facts sit on one ruled row, divided by vertical rules on desktop
          and stacked one per line below 640px — where a wrapping run is what
          strands a separator in the first place — and the verification line
          stands on its own underneath. */}
      <div className="ah-meta" style={{ color: tint.text, '--ah-rule': tint.border } as React.CSSProperties}>
        {facts.length > 0 && (
          <div className="ah-facts">
            {facts.map(bit => <span className="ah-fact" key={bit}>{bit}</span>)}
          </div>
        )}
        <p className="ah-trust">Contest facts checked against live sources daily</p>
      </div>
      {children}
    </header>
  )
}

/** Prose left at a fixed measure, a sticky contents rail right. */
export function ArticleGrid({ children, headings }: { children: React.ReactNode; headings: string[] }) {
  return (
    <div className="article-grid" style={{
      display: 'grid', gridTemplateColumns: `minmax(0, ${MEASURE}px) 220px`,
      gap: 'clamp(28px, 5vw, 64px)', alignItems: 'start', justifyContent: 'space-between',
    }}>
      <div style={{ minWidth: 0 }}>{children}</div>
      {headings.length > 2 && (
        <nav className="article-toc" aria-label="On this page">
          <div style={{
            fontSize: 10, color: '#8B867C', textTransform: 'uppercase', letterSpacing: '0.11em',
            fontFamily: 'Space Grotesk, sans-serif', fontWeight: 600, marginBottom: 12,
          }}>
            On this page
          </div>
          <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column' }}>
            {headings.map(h => (
              <li key={h} style={{ borderTop: '1px solid #ECE9E2' }}>
                <a href={`#${headingId(h)}`} style={{
                  display: 'block', padding: '8px 0', fontSize: 12.5, lineHeight: 1.45,
                  color: '#7A7469', textDecoration: 'none',
                }}>
                  {h}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  )
}

/** One section heading. Anchored, so the contents rail can reach it.
 *
 *  The size ramp is `0.27vw + 21.9px` rather than a bare `vw` term because the
 *  range it has to cover is only two points wide. `clamp(20px, 2.2vw, 25px)`
 *  held 25px from 1136px up and 20px from 909px DOWN — which is every phone and
 *  every portrait tablet — so the step that tells a reader a new section has
 *  started was 20px against 17px body copy, a ratio of 1.18. Desktop's 25px is
 *  a 1.47 step and reads correctly; the floor was the broken end, and it left
 *  the mobile scale lopsided: 26px title, 20px section, 17px body, with the
 *  smallest step in the document sitting at the join a reader actually uses.
 *  The floor is now 23px (1.35), and the ramp reaches the same 25px at the same
 *  width, so desktop is unchanged to the pixel and a portrait tablet gets the
 *  interpolation it never had. Nothing else about the heading moves: the 46/14
 *  margins already bind it to the body below rather than floating it between
 *  two sections. */
export function H2({ children }: { children: string }) {
  return (
    <h2
      id={headingId(children)}
      style={{
        fontFamily: 'Space Grotesk, sans-serif',
        fontSize: 'clamp(23px, 0.27vw + 21.9px, 25px)', fontWeight: 700,
        letterSpacing: '-0.02em', color: '#1B1916',
        marginTop: 46, marginBottom: 14, scrollMarginTop: 90, maxWidth: MEASURE,
      }}
    >
      {children}
    </h2>
  )
}

/** Body copy. Darker and more generous than UI text: this is for reading. */
export function P({ children }: { children: React.ReactNode }) {
  return (
    <p style={{ fontSize: 17, lineHeight: 1.75, color: '#3E3A33', marginBottom: 18, maxWidth: MEASURE }}>
      {children}
    </p>
  )
}

/** The question list that sits under "Frequently Asked Questions" on the guide,
 *  topic and craft-guide pages. All three hand-rolled the same block and all
 *  three set the answer below the page's body size in a lighter grey — caption
 *  treatment on prose that is reading matter. This is the `.hfaq` ruled
 *  definition list the homepage got on 09-29 and /creators on 09-26: question
 *  in its own column, answer stepped across the rule in body ink, a hairline
 *  between. Answers take a ReactNode so the craft guides can keep their inline
 *  links; the strings themselves are untouched, which is what the FAQPage
 *  JSON-LD on every one of these pages reads. */
export function FaqList({ items }: { items: { q: string; a: React.ReactNode }[] }) {
  return (
    <dl className="hfaq">
      {items.map((f, i) => (
        <div className="hfaq-row" key={i}>
          <dt className="hfaq-q">{f.q}</dt>
          <dd className="hfaq-a">{f.a}</dd>
        </div>
      ))}
    </dl>
  )
}
