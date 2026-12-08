/**
 * Shared duplicate-detection logic for contest rows.
 *
 * Used by scripts/find-duplicate-contests.mjs (the weekly-review tool, run by
 * hand or by a cron) and by the admin dashboard's "Possible duplicates" panel
 * (src/app/admin/page.tsx), so the two can never drift apart the way
 * sitemap.ts's old hand-kept guide list once did. Plain JS (not .ts) on
 * purpose: scripts/find-duplicate-contests.mjs is a standalone Node script
 * with no TypeScript loader, and this file has to run unmodified in both
 * places.
 *
 * See scripts/find-duplicate-contests.mjs's own file header for the full
 * rationale behind each signal and the data this was tuned against.
 */

// Multi-tenant submission platforms: dozens of unrelated festivals share
// these domains, so "same domain" there means nothing on its own.
export const SUBMISSION_PLATFORM_DOMAINS = new Set([
  'filmfreeway.com',
  'festhome.com',
  'filmmakers.festhome.com',
  'clickforentry.com',
  'withoutabox.com',
  'movibeta.com',
  'eventival.com',
])

// Generic words that appear in almost every contest name and carry no
// distinguishing signal on their own (every row here is an "AI film festival").
const NAME_STOPWORDS = new Set([
  'ai', 'film', 'films', 'festival', 'international', 'the', 'and', 'of',
  'for', 'awards', 'award', 'contest', 'competition', 'challenge', 'short',
  'shorts', 'movie', 'cinema', 'a', 'in',
])

const DOMAIN_MATCH_MIN_NAME_OVERLAP = 0.5
const NAME_MATCH_MAX_DEADLINE_GAP_DAYS = 60
const URL_MATCH_MAX_DEADLINE_GAP_DAYS = 14
const EMAIL_MATCH_MAX_EVENT_DATE_GAP_DAYS = 5

// Strip year/edition numbers and punctuation so "AI Film Fest 2026" and
// "AI Film Fest — 3rd Edition" both normalize to "ai film fest".
export function normalizeName(name) {
  return String(name)
    .toLowerCase()
    .replace(/\b(19|20)\d{2}\b/g, '')
    .replace(/\b\d+(st|nd|rd|th)\b/g, '')
    .replace(/\bedition\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

export function domainOf(u) {
  try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' }
}

export function significantTokens(name) {
  return new Set(normalizeName(name).split(' ').filter(t => t && !NAME_STOPWORDS.has(t)))
}

// True Jaccard overlap (intersection / union) of the distinguishing words in
// two names. Requires at least 2 significant tokens per side; union (not the
// smaller side) in the denominator avoids letting a short, mostly-generic
// name inflate the score against a longer, specific one.
function nameTokenOverlap(nameA, nameB) {
  const a = significantTokens(nameA), b = significantTokens(nameB)
  if (a.size < 2 || b.size < 2) return 0
  let shared = 0
  for (const t of a) if (b.has(t)) shared++
  const union = new Set([...a, ...b]).size
  return shared / union
}

// For names that reduce to exactly one significant token each (e.g. "Dubai
// AI Film Award — 2nd Edition" and "Dubai AI Film Award" both -> "dubai"),
// nameTokenOverlap()'s >=2-token guard always returns 0. Both sides must
// reduce to the identical single word, with nothing else left to tell them
// apart.
function singleTokenNameMatches(nameA, nameB) {
  const a = significantTokens(nameA), b = significantTokens(nameB)
  if (a.size !== 1 || b.size !== 1) return false
  return [...a][0] === [...b][0]
}

function daysBetween(a, b) {
  const da = new Date(a), db = new Date(b)
  if (isNaN(da) || isNaN(db)) return Infinity
  return Math.abs(da - db) / 86400000
}

function normalizedUrlKey(u) {
  try {
    const parsed = new URL(u)
    const host = parsed.hostname.replace(/^www\./, '')
    const path = parsed.pathname.replace(/\/+$/, '').toLowerCase()
    return `${host}${path}`
  } catch { return '' }
}

function normalizedOrganizer(o) {
  return String(o || '').trim().toLowerCase()
}

function normalizedDate(d) {
  // Compare calendar dates only (same deadline/event_date string or
  // timestamp), not exact time-of-day.
  const dt = new Date(d)
  return isNaN(dt) ? '' : dt.toISOString().slice(0, 10)
}

/**
 * Decide whether two contest rows are the same contest. Returns the matching
 * signal's name, or null. Each row needs at minimum: name, url, deadline,
 * organizer, event_date, organizer_email.
 */
export function duplicateSignal(a, b) {
  const nameKey = normalizeName(a.name)
  if (nameKey && nameKey === normalizeName(b.name) &&
      daysBetween(a.deadline, b.deadline) <= NAME_MATCH_MAX_DEADLINE_GAP_DAYS) {
    return 'name+deadline'
  }

  const urlKeyA = normalizedUrlKey(a.url), urlKeyB = normalizedUrlKey(b.url)
  if (urlKeyA && urlKeyA === urlKeyB &&
      daysBetween(a.deadline, b.deadline) <= URL_MATCH_MAX_DEADLINE_GAP_DAYS) {
    return 'same url'
  }

  const domainA = domainOf(a.url), domainB = domainOf(b.url)
  if (domainA && domainA === domainB && !SUBMISSION_PLATFORM_DOMAINS.has(domainA) &&
      a.deadline && a.deadline === b.deadline) {
    // Same host + same deadline can still be two unrelated programs, so also
    // require their names to actually overlap.
    if (nameTokenOverlap(a.name, b.name) >= DOMAIN_MATCH_MIN_NAME_OVERLAP ||
        singleTokenNameMatches(a.name, b.name)) return 'same domain+deadline'
  }

  // Same organizer + same exact deadline + same exact event date, regardless
  // of host — catches one festival listed twice under entirely different
  // domains.
  const orgA = normalizedOrganizer(a.organizer), orgB = normalizedOrganizer(b.organizer)
  if (orgA && orgA.length >= 3 && orgA === orgB &&
      a.deadline && a.deadline === b.deadline &&
      a.event_date && b.event_date && normalizedDate(a.event_date) === normalizedDate(b.event_date)) {
    return 'same organizer+deadline+event date'
  }

  // Same organizer_email + same exact deadline, regardless of host or how
  // the free-text organizer name was written each time.
  const emailA = normalizedOrganizer(a.organizer_email), emailB = normalizedOrganizer(b.organizer_email)
  if (emailA && emailA.includes('@') && emailA === emailB &&
      a.deadline && a.deadline === b.deadline) {
    let eventDatesCorroborate
    if (a.event_date && b.event_date) {
      eventDatesCorroborate = daysBetween(a.event_date, b.event_date) <= EMAIL_MATCH_MAX_EVENT_DATE_GAP_DAYS
    } else if (a.event_date || b.event_date) {
      eventDatesCorroborate = true
    } else {
      eventDatesCorroborate = nameTokenOverlap(a.name, b.name) >= DOMAIN_MATCH_MIN_NAME_OVERLAP
    }
    if (eventDatesCorroborate) return 'same organizer_email+deadline'
  }

  return null
}

const FIELDS_FOR_COMPLETENESS = [
  'description', 'prize', 'prize_details', 'categories', 'ai_tools_allowed',
  'eligibility', 'entry_fee', 'tags', 'location', 'event_date', 'organizer',
]

export function completenessScore(row) {
  let score = 0
  for (const f of FIELDS_FOR_COMPLETENESS) {
    const v = row[f]
    if (v == null) continue
    if (Array.isArray(v)) { if (v.length > 0) score++ }
    else if (String(v).trim().length > 0) score++
  }
  return score
}

// The weekly review merges a duplicate by closing the extra row and
// prepending this marker to its description (see weekly-review.md). Once a
// row carries it, it's already been decided — it must never count as an
// active side of a duplicate match again.
export const RESOLVED_DUPLICATE_MARKER = 'Duplicate listing — see '
export function isResolvedDuplicate(row) {
  return String(row.description || '').startsWith(RESOLVED_DUPLICATE_MARKER)
}
