// The three ways a contest gets onto the site from /submit. Safe to import
// from client components: no env, no server code. Change a price here and
// every page, email and Stripe checkout follows.

export type PaidPlan = 'standard' | 'featured'
export type Plan = 'free' | PaidPlan

export const PLAN_PRICE_USD: Record<PaidPlan, number> = { standard: 99, featured: 299 }
export const PLAN_NAME: Record<Plan, string> = { free: 'Free', standard: 'Standard', featured: 'Featured' }

/** How long a Featured listing stays pinned. */
export const FEATURED_DAYS = 30
/** A free submission is checked and listed once it is this many days old (see lib/submissions.ts). */
export const FREE_LISTING_DAYS = 3
/** The last-call email goes out this many days before the deadline (see the notify cron). */
export const LAST_CALL_DAYS = 3

export const isPaidPlan = (p: unknown): p is PaidPlan => p === 'standard' || p === 'featured'
export const isPlan = (p: unknown): p is Plan => p === 'free' || isPaidPlan(p)

export const priceLabel = (p: PaidPlan) => `$${PLAN_PRICE_USD[p]}`

/** 593 → "590+", 1,240 → "1,200+". Never rounds up, so the figure is always true. */
export function roundedDown(n: number): string {
  if (n >= 1000) return `${(Math.floor(n / 100) * 100).toLocaleString('en-US')}+`
  if (n >= 100) return `${Math.floor(n / 10) * 10}+`
  return String(n)
}
