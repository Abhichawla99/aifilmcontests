import { ImageResponse } from 'next/og'
import { GUIDES } from '@/lib/content/guides'
import { formatDeadline } from '@/lib/deadline'

export const alt = 'AI Film Contests'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const revalidate = 900

// Mirrors contests/[id]/opengraph-image.tsx (same paper background, indigo
// logo mark, text colors, long-name budget/ellipsis so a title never wraps
// to a 3rd line) but swapped for the one guide this page is about instead
// of the site's own tagline, since a shared card tells a reader nothing
// about which guide they're clicking into.
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const guide = GUIDES[slug]

  // Same 2-line budget/ellipsis approach as contests/[id]/opengraph-image.tsx
  // (a 3-line box was tried first and found, by actually rendering it, to
  // clip mid-word before the ellipsis — Satori's real line height runs
  // taller than font-size*1.2, so 3 lines never fully fit in that box).
  // Guide titles run longer than contest names, so they get one more length
  // tier and a longer character budget, but the same proven 2-line cap.
  const rawTitle = guide?.title ?? 'AI Film Contests'
  let titleFontSize = 58
  let title = rawTitle
  if (rawTitle.length > 95) {
    titleFontSize = 36
    title = `${rawTitle.slice(0, 94).trimEnd()}...`
  } else if (rawTitle.length > 70) {
    titleFontSize = 44
  } else if (rawTitle.length > 45) {
    titleFontSize = 50
  }

  const dateLine = guide?.datePublished ? `Guide · Updated ${formatDeadline(guide.datePublished)}` : 'Guide'

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '80px',
          background: '#FBFAF8',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'linear-gradient(135deg, #3730a3 0%, #5b21b6 100%)',
            }}
          >
            <svg width="22" height="22" viewBox="0 0 12 12">
              <path d="M2.5 1.2L10 6L2.5 10.8V1.2Z" fill="white" />
            </svg>
          </div>
          <div style={{ fontSize: 26, fontWeight: 600, color: '#3E3A33', display: 'flex' }}>
            AI Film Contests
          </div>
        </div>

        <div
          style={{
            marginTop: 48,
            fontSize: titleFontSize,
            fontWeight: 700,
            lineHeight: 1.2,
            color: '#3E3A33',
            maxWidth: 1020,
            maxHeight: titleFontSize * 1.2 * 2 + 20,
            overflow: 'hidden',
            display: 'flex',
          }}
        >
          {title}
        </div>

        <div
          style={{
            marginTop: 32,
            fontSize: 28,
            color: '#4F46E5',
            fontWeight: 600,
            display: 'flex',
          }}
        >
          {dateLine}
        </div>
      </div>
    ),
    { ...size }
  )
}
