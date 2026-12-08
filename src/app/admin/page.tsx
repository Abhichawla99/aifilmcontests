import { Metadata } from 'next'
import { supabaseAdmin } from '@/lib/supabase'
import { duplicateSignal, completenessScore, isResolvedDuplicate } from '@/lib/duplicate-signal.mjs'
import AdminDashboard from './AdminDashboard'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Admin — AI Film Contests', robots: 'noindex' }

// Same pairwise signals scripts/find-duplicate-contests.mjs's full scan uses
// (imported from the one shared module, see duplicate-signal.mjs), just
// grouped with a lighter union-find since this only needs to run once per
// dashboard load, not print a report.
function findDuplicateGroups(rows: DuplicateCheckRow[]) {
  const idToGroup = new Map<string, number>()
  const groups: (Set<string> | null)[] = []
  function union(idA: string, idB: string) {
    const a = idToGroup.get(idA), b = idToGroup.get(idB)
    if (a === undefined && b === undefined) {
      const idx = groups.length
      groups.push(new Set([idA, idB]))
      idToGroup.set(idA, idx)
      idToGroup.set(idB, idx)
    } else if (a === undefined) {
      groups[b as number]!.add(idA); idToGroup.set(idA, b as number)
    } else if (b === undefined) {
      groups[a]!.add(idB); idToGroup.set(idB, a)
    } else if (a !== b) {
      Array.from(groups[b]!).forEach(id => { groups[a]!.add(id); idToGroup.set(id, a) })
      groups[b] = null
    }
  }

  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      if (duplicateSignal(rows[i], rows[j])) union(rows[i].id, rows[j].id)
    }
  }

  const rowById = new Map(rows.map(r => [r.id, r]))
  return groups
    .filter((g): g is Set<string> => !!g)
    .map(idSet => Array.from(idSet).map(id => rowById.get(id)!).filter(r => !isResolvedDuplicate(r)))
    .filter(activeRows => activeRows.length > 1)
    .map(activeRows => activeRows.slice().sort((a, b) => completenessScore(b) - completenessScore(a)))
}

type DuplicateCheckRow = {
  id: string
  name: string
  url: string
  deadline: string
  organizer: string | null
  event_date: string | null
  organizer_email: string | null
  created_at: string | null
  description: string | null
  prize: string | null
  prize_details: string[] | null
  categories: string[] | null
  ai_tools_allowed: string[] | null
  eligibility: string | null
  entry_fee: string | null
  tags: string[] | null
  location: string | null
}

export default async function AdminPage() {
  const [
    { data: contests },
    { count: totalSubs },
    { count: confirmedSubs },
  ] = await Promise.all([
    supabaseAdmin
      .from('contests')
      .select('id, name, organizer, status, deadline, submission_open, prize, prize_details, categories, ai_tools_allowed, description, eligibility, entry_fee, tags, location, featured, featured_until, url, created_at, event_date, organizer_email')
      .order('status')
      .order('deadline'),
    supabaseAdmin.from('subscribers').select('*', { count: 'exact', head: true }),
    supabaseAdmin.from('subscribers').select('*', { count: 'exact', head: true }).eq('confirmed', true),
  ])

  const open = (contests ?? []).filter(c => c.status === 'open').length
  const upcoming = (contests ?? []).filter(c => c.status === 'upcoming').length
  const closed = (contests ?? []).filter(c => c.status === 'closed').length

  const duplicateGroups = findDuplicateGroups((contests ?? []) as DuplicateCheckRow[]).map(group =>
    group.map(r => ({ id: r.id, name: r.name, url: r.url, createdAt: r.created_at, score: completenessScore(r) }))
  )

  return (
    <AdminDashboard
      contests={contests ?? []}
      stats={{ open, upcoming, closed, total: (contests ?? []).length, totalSubs: totalSubs ?? 0, confirmedSubs: confirmedSubs ?? 0 }}
      duplicateGroups={duplicateGroups}
    />
  )
}
