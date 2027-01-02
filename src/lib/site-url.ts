// The site's own address, always with its scheme.
//
// NEXT_PUBLIC_SITE_URL is typed into Vercel by hand, and in production it was
// saved as "aifilmcontests.com" with no "https://". Every link built from it
// (email links, payment links, the canonical tag) then came out as
// "aifilmcontests.com/…", which a browser reads as a path on the current page
// and some mail apps do not link at all. Read it through here and the form it
// was typed in stops mattering.

export function siteUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL || 'https://aifilmcontests.com').trim().replace(/\/+$/, '')
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
}
