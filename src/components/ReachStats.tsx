import type { ReachStats as Stats } from '@/lib/stats'

/* The numbers an organizer is shown before they pay. Each one is read from our
   own tables by src/lib/stats.ts, and one that could not be read is left out:
   a missing figure is better than a made-up one. The traffic pair only appears
   once the counters have a week behind them, and says how long it covers. */

const n = (v: number) => v.toLocaleString('en-US')

function trafficSpan(since: string, windowDays: number): { days: number; label: string } {
  const days = Math.max(1, Math.round((Date.now() - new Date(`${since}T00:00:00Z`).getTime()) / 86_400_000) + 1)
  return days >= windowDays
    ? { days, label: `in the last ${windowDays} days` }
    : { days, label: `since ${new Date(`${since}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}` }
}

export default function ReachStats({ stats }: { stats: Stats }) {
  const items: { fig: string; cap: string }[] = []
  if (stats.subscribers) items.push({ fig: n(stats.subscribers), cap: 'AI filmmakers on the alert list, each confirmed by email' })
  if (stats.emails30) items.push({ fig: n(stats.emails30), cap: `contest alerts emailed to them in the last ${stats.windowDays} days` })
  if (stats.traffic) {
    const span = trafficSpan(stats.traffic.since, stats.windowDays)
    if (span.days >= 7 && stats.traffic.views > 0) {
      items.push({ fig: n(stats.traffic.views), cap: `contest pages opened ${span.label}` })
      if (stats.traffic.clicks > 0) items.push({ fig: n(stats.traffic.clicks), cap: `clicks through to organizers’ own pages ${span.label}` })
    }
  }
  if (stats.contestsTracked && stats.openNow != null) items.push({ fig: n(stats.contestsTracked), cap: `contests tracked, ${n(stats.openNow)} open right now` })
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
