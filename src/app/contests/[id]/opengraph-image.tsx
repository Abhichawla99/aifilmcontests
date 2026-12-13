import { ImageResponse } from 'next/og'
import { getContestById } from '@/lib/contests-db'
import { formatDeadline } from '@/lib/deadline'

export const alt = 'AI Film Contests'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const revalidate = 900

function daysLeft(deadline: string) {
  return Math.ceil((new Date(deadline).getTime() - Date.now()) / 86_400_000)
}

// Mirrors the generic app/opengraph-image.tsx (same paper background, indigo
// logo mark, text colors) but swapped for the one contest this page is about
// — its name, deadline and prize — instead of the site's own tagline, since a
// shared card tells a reader nothing about what they're clicking into.
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const contest = await getContestById(id).catch(() => null)

  // Satori (next/og's renderer) has no real text-overflow: ellipsis, so a
  // long name is capped by character budget *and* font size together — short
  // names stay large and single-line, long ones shrink and get a hard
  // ellipsis rather than wrapping to a 3rd line that collides with the
  // deadline below it (what a flat slice(0, 80) with one font size did:
  // JCIAFF 2026's 104-char name wrapped to 3 lines and clipped mid-word).
  const rawName = contest?.name ?? 'AI Film Contests'
  let nameFontSize = 64
  let name = rawName
  if (rawName.length > 70) {
    nameFontSize = 42
    name = rawName.length > 95 ? `${rawName.slice(0, 94).trimEnd()}…` : rawName
  } else if (rawName.length > 40) {
    nameFontSize = 52
  }
  const deadlineLine = (() => {
    if (!contest) return ''
    if (contest.status !== 'open') return `Deadline ${formatDeadline(contest.deadline)}`
    const dl = daysLeft(contest.deadline)
    return dl > 0
      ? `Deadline ${formatDeadline(contest.deadline)} · ${dl} day${dl !== 1 ? 's' : ''} left`
      : `Closes today · ${formatDeadline(contest.deadline)}`
  })()
  // Satori's dynamic Google Font fallback 400s on a few currency symbols
  // (confirmed live: ₩ and ₹, both outside the default font's Latin-1
  // range), which fails the whole image render for any open contest whose
  // prize uses one — swap in the plain currency code first so no glyph here
  // ever needs a font Satori can't already render.
  const prizeLine = (contest?.prize ?? '')
    .replace(/₩/g, 'KRW ')
    .replace(/₹/g, 'INR ')
    .slice(0, 70)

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
            fontSize: nameFontSize,
            fontWeight: 700,
            lineHeight: 1.15,
            color: '#3E3A33',
            maxWidth: 1000,
            maxHeight: nameFontSize * 1.15 * 2,
            overflow: 'hidden',
            display: 'flex',
          }}
        >
          {name}
        </div>

        {deadlineLine && (
          <div
            style={{
              marginTop: 32,
              fontSize: 30,
              color: '#4F46E5',
              fontWeight: 600,
              display: 'flex',
            }}
          >
            {deadlineLine}
          </div>
        )}

        {prizeLine && (
          <div
            style={{
              marginTop: 14,
              fontSize: 26,
              color: '#3E3A33',
              opacity: 0.75,
              display: 'flex',
            }}
          >
            {prizeLine}
          </div>
        )}
      </div>
    ),
    { ...size }
  )
}
