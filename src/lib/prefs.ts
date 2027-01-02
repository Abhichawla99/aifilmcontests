import { categoryStyles, normalizeCategory } from './theme'

// What a subscriber has asked to be sent. Safe to import from client
// components: no env, no database. The reading and writing is in prefs-db.ts,
// the page is /preferences, and the notify cron is what obeys it.
//
// Two choices and one switch:
//   cadence   weekly = one email a week; often = as contests open and close,
//             at most every second day
//   kinds     the kinds of contest they want. Empty means all of them.
//   freeOnly  only contests that cost nothing to enter

export type Cadence = 'weekly' | 'often'

export const KINDS = [
  { id: 'short-film', label: 'Short films' },
  { id: 'feature', label: 'Features' },
  { id: 'animation', label: 'Animation' },
  { id: 'music-video', label: 'Music videos' },
  { id: 'documentary', label: 'Documentary' },
  { id: 'experimental', label: 'Experimental and art' },
  { id: 'ads', label: 'Ads and commercials' },
] as const
export type KindId = (typeof KINDS)[number]['id']
const KIND_IDS: string[] = KINDS.map(k => k.id)

export type Prefs = { cadence: Cadence; kinds: KindId[]; freeOnly: boolean }

/** Turns whatever is stored (or posted) into valid choices. Anything unknown is dropped. */
export function readPrefs(raw: unknown, fallbackCadence: Cadence): Prefs {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const cadence: Cadence = o.cadence === 'weekly' || o.cadence === 'often' ? o.cadence : fallbackCadence
  const kinds = Array.isArray(o.kinds) ? (o.kinds.filter(k => typeof k === 'string' && KIND_IDS.indexOf(k) >= 0) as KindId[]) : []
  return { cadence, kinds: kinds.filter((k, i) => kinds.indexOf(k) === i), freeOnly: o.freeOnly === true }
}

/** The kinds a contest belongs to, from the freeform categories the robots write. */
export function kindsOf(categories: string[] | null | undefined): KindId[] {
  const out: KindId[] = []
  for (const raw of categories ?? []) {
    const style = normalizeCategory(String(raw))
    const key = Object.keys(categoryStyles).filter(k => categoryStyles[k] === style)[0]
    if (!key) continue
    const id = (key === 'commercial' || key === 'advertising' ? 'ads' : key) as KindId
    if (KIND_IDS.indexOf(id) >= 0 && out.indexOf(id) < 0) out.push(id)
  }
  return out
}

/** "Free", "Free entry", "No fee". A fee we don't know is not counted as free. */
export function isFreeToEnter(entryFee: string | null | undefined): boolean {
  const f = String(entryFee ?? '').trim()
  return (/^free\b/i.test(f) || /^no (entry )?fee/i.test(f)) && !/[$€£¥₹]\s?\d/.test(f)
}

/** Whether this person asked for contests like this one. A contest we can't classify goes to everyone. */
export function wantsContest(p: Prefs, c: { categories?: string[] | null; entry_fee?: string | null }): boolean {
  if (p.freeOnly && !isFreeToEnter(c.entry_fee)) return false
  if (!p.kinds.length) return true
  const kinds = kindsOf(c.categories)
  return !kinds.length || kinds.some(k => p.kinds.indexOf(k) >= 0)
}

/** True when the choices narrow nothing: every kind, any fee. */
export const wantsEverything = (p: Prefs) => !p.kinds.length && !p.freeOnly
