/* ── How old the check on this row is ───────────────────────────────────────
   Every surface that names a contest also prints the morning the research
   robot last read its official page, and it printed that as a bare calendar
   date: "Verified Nov 3, 2026". It sits inches from a deadline the same row
   gives in days — "2 days left" — so it is the one figure on the row the
   reader has to work out for themselves, and the answer to it is the thing
   the homepage's whole promise rests on: *deadline-verified daily by an agent
   that actually reads each page*.

   Measured against the live table this morning, across the 81 open rows:
   28 were read inside the last week, 21 inside the month, 23 inside three
   months — and 9 are older than three months, the oldest of them
   `expo-ai-film-festival-dubai-2027` at 223 days, last read on 24 May 2026.
   All 81 print that line in the same 10px grey at the same weight, so a check
   made this morning and a check made seven months ago are indistinguishable
   until the reader subtracts two dates.

   So the line says its age instead, in the unit the rest of the row already
   speaks. The date is not lost: it goes on the <time> element's `dateTime`,
   which is what a machine reading the page gets, and on its `title`.

   Months rather than "223 days ago" past the first month, because nobody
   holds a three-digit day count, and because the precision was never real at
   that distance — the figure's job there is only to say *that is old*. */

/** Whole days between the check and now. `null` for a missing or unparseable
 *  timestamp, so the caller can fall back to what it printed before. */
export function verifiedAgeInDays(updatedAt: string | undefined, now: Date = new Date()): number | null {
  if (!updatedAt) return null
  const t = new Date(updatedAt).getTime()
  if (!Number.isFinite(t)) return null
  /* An elapsed span between two instants, not a calendar difference: unlike
     `deadline`, which is a calendar day and so has to be read in the reader's
     own timezone, `updatedAt` is a real timestamp and this subtraction gives
     the same answer everywhere. */
  return Math.floor((now.getTime() - t) / 86_400_000)
}

/** "Verified today" · "Verified yesterday" · "Verified 9 days ago" ·
 *  "Verified 5 months ago" · "Verified over 1 year ago" */
export function verifiedPhrase(days: number): string {
  if (days <= 0) return 'Verified today'
  if (days === 1) return 'Verified yesterday'
  if (days < 30) return `Verified ${days} days ago`
  const years = Math.floor(days / 365)
  if (years >= 1) return `Verified over ${years} year${years === 1 ? '' : 's'} ago`
  /* Capped at 11 so the last month of the year does not round up to "12
     months ago", a phrase nobody says when they mean a year. */
  const months = Math.min(11, Math.max(1, Math.round(days / 30.44)))
  return `Verified ${months} month${months === 1 ? '' : 's'} ago`
}

/** The whole line, with the old bare date kept as the fallback. */
export function verifiedLabel(updatedAt: string | undefined, fallbackDate: string): string {
  const days = verifiedAgeInDays(updatedAt)
  return days === null ? `Verified ${fallbackDate}` : verifiedPhrase(days)
}

/** The machine-readable value for <time dateTime>. Undefined, not a guess,
 *  when the timestamp will not parse. */
export function verifiedDateTime(updatedAt: string | undefined): string | undefined {
  if (!updatedAt) return undefined
  const d = new Date(updatedAt)
  return Number.isFinite(d.getTime()) ? d.toISOString() : undefined
}
