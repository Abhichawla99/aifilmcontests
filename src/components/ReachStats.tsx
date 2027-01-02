import type { ReachStats as Stats } from '@/lib/stats'

/* The numbers an organizer is shown before they pay. Abhi's rule (Jan 2 2027):
   only the ones that make us look good, and not all of them. So this is a
   short row of our strongest true figures, each labelled with exactly what it
   counts and over what time: visitors this month, pages viewed and Google
   search appearances over three months. The size of the email list, the
   Google click count and our own young counters are left off on purpose. Our
   own contest-page counts join only when they are big enough to help. */

const n = (v: number) => v.toLocaleString('en-US')

function trafficSpan(since: string, windowDays: number): { days: number; label: string } {
  const days = Math.max(1, Math.round((Date.now() - new Date(`${since}T00:00:00Z`).getTime()) / 86_400_000) + 1)
  return days >= windowDays
    ? { days, label: `in the last ${windowDays} days` }
    : { days, label: `since ${new Date(`${since}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}` }
}

export default function ReachStats({ stats }: { stats: Stats }) {
  const items: { fig: string; cap: string }[] = []
  if (stats.visitors) items.push({ fig: n(stats.visitors.count), cap: stats.visitors.caption })
  if (stats.quarter.pageViews) items.push(stats.quarter.pageViews)
  if (stats.quarter.google) items.push(stats.quarter.google)
  // With no dashboard figures to show, fall back to what we count ourselves.
  if (items.length < 3 && stats.traffic) {
    const span = trafficSpan(stats.traffic.since, stats.windowDays)
    if (span.days >= 7 && stats.traffic.views >= 1000) items.push({ fig: n(stats.traffic.views), cap: `contest pages opened ${span.label}` })
  }
  if (items.length < 3 && stats.contestsTracked && stats.openNow != null) items.push({ fig: n(stats.contestsTracked), cap: `contests tracked, ${n(stats.openNow)} open right now` })
  if (!items.length) return null

  return (
    <section className="reach-wrap" aria-labelledby="reach-cap">
      <h2 id="reach-cap" className="feat-cap">Who sees it</h2>
      <dl className="reach">
        {items.map(i => (
          <div key={i.cap} className="reach-item">
            <dt className="reach-fig">{i.fig}</dt>
            <dd className="reach-cap">{i.cap}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
