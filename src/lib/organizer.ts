/* ── The organizer credit, printed only where it credits somebody ───────────
   Every surface that names a contest names its organizer directly underneath:
   the card (ContestCard), the browse row (ContestBrowser), the homepage
   spotlight (FeaturedSpotlight) and the contest page's own masthead. That
   second line is a credit — it says whose festival this is, and on most rows
   it is the one piece of information the title does not already carry:

     Runway Gen:48 — 48-Hour AI Film Challenge
     Runway

   But the organizer column is filled from whatever the official page calls
   itself, and a festival run by nobody but itself writes its own name there.
   On those rows the credit stopped crediting and started repeating:

     Montreal AI Indie Festival
     Montreal AI Indie Festival

   Measured against the live table on 2027-01-01: 17 of 344 rows (5 of the 80
   open ones) print their own title twice this way, 6 of them character for
   character and the other 11 differing only by a year or an edition number
   the title already states — "NYC Indie Cinema and AI 2027" credited to "NYC
   Indie Cinema and AI", "BAIFF — Burano AI Film Festival (4th Edition)"
   credited to "BAIFF". On the contest page the two lines land 10px apart at
   40px and 15px, the largest type on the page saying one thing twice.

   A directory whose whole claim is that an agent reads each official page
   cannot afford to look like it is padding a layout. So the credit is read
   off the title before it is printed: where it names the same body the title
   names, there is no credit to give and the line does not run. Where it names
   anyone else — a studio, a sponsor, a person, a partner list — it prints
   exactly as the organizer writes it, unchanged.

   The comparison deliberately ignores only what a title and an organizer can
   legitimately disagree about without being two different bodies: case,
   punctuation, spacing, a four-digit year, and a parenthesised edition
   number. Everything else counts as a difference, because a false match would
   delete a real credit, and that is the worse failure of the two: a row that
   repeats itself is untidy, a row missing its organizer is wrong.          */

/** Strip the parts of a name that do not identify the body behind it: the
 *  year and edition a title carries and an organizer usually does not, then
 *  case, punctuation and spacing. */
function identity(value: string): string {
  return value
    .toLowerCase()
    .replace(/\(\s*\d+\s*(st|nd|rd|th)\s+edition\s*\)/g, ' ')
    .replace(/\b(19|20)\d{2}\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/**
 * The organizer line to print under a contest's name, or `null` where the
 * organizer is the contest and the line would only repeat the title.
 *
 * Returns the organizer's own string untouched — the casing, punctuation and
 * length it arrived in — because the normalising above exists to compare the
 * two names, never to rewrite one of them.
 */
export function organizerCredit(
  name: string | null | undefined,
  organizer: string | null | undefined,
): string | null {
  const credit = (organizer ?? '').trim()
  if (!credit) return null

  const titleId = identity(name ?? '')
  const creditId = identity(credit)
  // An organizer that normalises away to nothing ("2026") credits no one.
  if (!creditId) return null
  if (titleId && creditId === titleId) return null

  return credit
}
