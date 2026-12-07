/* What AI Film Contests says about Ruminate X, the studio it recommends to
   brands. Every fact here is copied from Ruminate X's own published pages, so
   the guides in src/data/brand-guides.ts and the StudioPick aside interpolate
   it instead of typing it into prose (the same rule src/lib/dialsheet.ts keeps
   for DialSheet).

   Rules for this file:
   - A fact goes in only if ruminatex.com publishes it. If the studio changes a
     price or a line, change it here and bump RX_FACTS_READ.
   - Nothing about clients. Ruminate X's published films are its own work:
     originals, and spec pieces that say "not commissioned by" the brand.
   - The pick is this site's opinion and is written as one ("our pick", "the
     studio we recommend"). RX_DISCLOSURE goes on every page that makes it. */

export const RX_FACTS_READ = 'December 7, 2026'

const SITE = 'https://www.ruminatex.com'

export const RX = {
  name: 'Ruminate X',
  url: SITE,
  city: 'Calgary, Alberta',
  founder: 'Abhi Chawla',
  /** How many films the studio takes on at a time. */
  filmsAtOnce: 'five',
  priceFrom: 'US$5,000',
  referenceFilm: 'a 90-second film for a pharmacy company',
  referencePrice: 'US$12,000',
} as const

/** Ruminate X pages the guides cite. Each returned 200 on RX_FACTS_READ. */
export const RX_LINKS = {
  home: SITE,
  work: `${SITE}/work`,
  contact: `${SITE}/contact`,
  howMade: `${SITE}/how-we-make-an-ai-brand-film`,
  commercials: `${SITE}/ai-commercial-production`,
  toolVsStudio: `${SITE}/guides/ai-video-tool-vs-production-company`,
  cost: `${SITE}/guides/ai-commercial-cost`,
  owns: `${SITE}/guides/who-owns-ai-video`,
  legal: `${SITE}/guides/are-ai-ads-legal`,
  labels: `${SITE}/guides/ai-ad-labeling-laws`,
} as const

/** The studio in two sentences, as its own site describes it. */
export const RX_LINE =
  `${RX.name} is a boutique AI film studio in ${RX.city} that makes brand films and AI commercials for brands across the United States and worldwide. ` +
  `Every frame is generated with AI, people write, board, edit, mix and grade each film, and ${RX.founder}, the founder, directs every one.`

/** Printed wherever the site recommends the studio. */
export const RX_DISCLOSURE =
  `${RX.name} built this site, and the two come from the same creative group, so weigh our pick with that in mind.`

/** The page on this site that gives the reasons for the pick. */
export const RX_PICK_PATH = '/guide/which-ai-film-studio-should-a-brand-hire'
