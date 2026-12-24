import { ImageResponse } from 'next/og'
import { formatDeadline } from '@/lib/deadline'
import type { CraftGuide } from '@/data/craft-guides'

export const craftGuideOgImageSize = { width: 1200, height: 630 }

/* Shared renderer for the 20 craft guides' per-guide Open Graph image.
   Each craft guide is its own static route (src/app/guide/<slug>/), not a
   [slug] page, so there is no single file Next will call once for all of
   them the way guide/[slug]/opengraph-image.tsx is — every route folder
   needs its own opengraph-image.tsx, and this is the one function all 20
   of them call so the card (and any future fix to it) lives in one place.
   Same visual language, title-length tiers and 2-line clip budget as
   contests/[id]/opengraph-image.tsx and guide/[slug]/opengraph-image.tsx
   (a 3-line box was tried there first and found, by actually rendering it,
   to silently clip mid-word — Satori's real line height runs taller than
   font-size*1.2 — so this reuses the proven 2-line cap rather than
   re-discovering the same bug a third time). */
export function craftGuideOgImage(guide: CraftGuide | undefined) {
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

  const dateSource = guide?.dateModified ?? guide?.datePublished
  const dateLine = dateSource ? `Guide · Updated ${formatDeadline(dateSource)}` : 'Guide'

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
    { ...craftGuideOgImageSize }
  )
}
