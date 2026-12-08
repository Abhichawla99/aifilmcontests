/**
 * Find likely duplicate contest rows in Supabase and print which one to keep.
 * Read-only: makes no writes. The weekly review robot merges based on this output.
 *
 * Run: node scripts/find-duplicate-contests.mjs
 *
 * Also supports screening a single new row before it is inserted:
 *   node scripts/find-duplicate-contests.mjs --check "<name>|<url>|<deadline>"
 * Prints any matching existing id(s) and exits 1 if a likely duplicate is
 * found, exits 0 ("No match found.") otherwise. deadline is YYYY-MM-DD.
 *
 * Also supports sweeping recently-added rows (e.g. from a daily cron, to
 * catch robot-made duplicates the morning after instead of the next weekly
 * review):
 *   node scripts/find-duplicate-contests.mjs --sweep [days]
 * Compares every row whose created_at falls within the last `days` days
 * (default 30 — a duplicate's partner row can land well over a week after
 * the first one, see the 2026-11-22 Pippit pair, which the 7-day default
 * missed entirely) against the whole table using the same signals, skips rows
 * already carrying a duplicate pointer, and prints the same `DUPLICATE: keep
 * <id> — extras <ids>` lines as the full scan. Always exits 0, so a cron can
 * call it unconditionally and just read the output.
 *
 * Also supports flagging rows whose own `url` is an aggregator/listicle page
 * rather than the organizer's own site — the facts a scraper reads off one of
 * those (prize, deadline, organizer) can actually belong to a neighbouring
 * listing on the same page. See the 2026-11-22 weekly review's
 * `jingrui-ai-creation-contest-2026` finding (url pointed at
 * gasptv.com/ai-film-festivals/, a GASP listicle, and the row had taken
 * GASP's own prize/deadline instead of the real organizer's):
 *   node scripts/find-duplicate-contests.mjs --sources
 * Flags a row's url host if it is a known aggregator (gasptv.com,
 * skillboxes.com) or if that host hosts 3+ contests whose names share no
 * real relation with the host's own name — a real organizer's own domain
 * almost always shares its brand with what it hosts there (higgsfield.ai
 * hosting "Higgsfield Adathon"), while a true aggregator/listicle host
 * shares no such relation with the unrelated festivals it merely writes
 * about. Submission platforms (filmfreeway.com etc.) are excluded from that
 * auto-detection — they're already known to host many unrelated festivals'
 * own, per-festival submission pages, not aggregator prose. Prints one line
 * per flagged row (id, host, updated_at), oldest `updated_at` first, so
 * research has a re-verify queue instead of waiting for a review to notice.
 * Read-only, always exits 0.
 *
 * Both modes run the same pairwise signals:
 *   1. Name match (after stripping year/edition numbers and punctuation),
 *      gated to a close deadline so next year's edition isn't flagged.
 *   2. Same normalized URL (domain + path), corroborated by a close,
 *      non-null deadline on both sides — name overlap alone used to also
 *      qualify, but a shared hub page (e.g. one FilmFreeway listing reused
 *      for an organizer's separate seasonal activations) can carry near-
 *      identical names months apart, so it's no longer enough on its own.
 *   3. Same URL domain + exact deadline, corroborated by real name overlap.
 *   4. Same organizer + exact deadline + exact event date, across any hosts
 *      (catches one festival listed twice under different domains/names —
 *      e.g. a festival's own domain and a country-specific subdomain).
 *   5. Same organizer_email + exact deadline, across any hosts/names,
 *      corroborated by event dates within a few days of each other (a null
 *      event date on just one side does not disqualify a match, but if
 *      neither side has one, real name overlap is required instead) —
 *      catches the case signal 4 misses: three rows for one contest with the
 *      organizer's name written three different ways but the same contact
 *      email (see the 2026-11-29 weekly review's Dubai AI Film Award
 *      finding), without also matching two unrelated regional editions one
 *      umbrella brand runs from the same inbox.
 * For a full scan, each group picks the "most complete" row to keep — the
 * one with the most non-empty fields — and prints the rest as extras.
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'
import {
  SUBMISSION_PLATFORM_DOMAINS,
  domainOf,
  significantTokens,
  normalizeName,
  duplicateSignal,
  completenessScore,
  isResolvedDuplicate,
} from '../src/lib/duplicate-signal.mjs'

function loadEnv() {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return
  try {
    for (const line of readFileSync('/Users/home/aifilmcontests/.env.cron', 'utf8').split('\n')) {
      const m = line.match(/^([A-Z_]+)=(.*)$/)
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
    }
  } catch { /* rely on process.env */ }
}
loadEnv()

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  console.error('Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (checked env and .env.cron)')
  process.exit(1)
}

const supabase = createClient(url, key, { auth: { persistSession: false } })

// normalizeName, domainOf, significantTokens, duplicateSignal,
// completenessScore and isResolvedDuplicate all live in
// src/lib/duplicate-signal.mjs now, shared with the admin dashboard's
// "Possible duplicates" panel — see that file for each signal's rationale.

// Seed list: aggregator/listicle hosts already caught carrying another
// contest's facts (see the 2026-11-22 weekly review). Any host added here
// is flagged regardless of how many contests it carries.
const KNOWN_AGGREGATOR_HOSTS = new Set(['gasptv.com', 'skillboxes.com'])

// A host is also treated as an aggregator if it carries 3+ contests and
// *none* of their names actually relate to the host's own name — a real
// organizer's own domain almost always shares its brand with the contests
// it runs there (e.g. higgsfield.ai hosting "Higgsfield Adathon", or
// showrunnerstudio.com hosting a contest whose name includes "Showrunner");
// a true aggregator/listicle host (gasptv.com, skillboxes.com) shares no
// such relation with the unrelated festivals it merely writes about.
// Tested against live data: this correctly leaves curiousrefuge.com,
// higgsfield.ai, worldaifilmfestival.com, wearehuman.foundation and
// showrunnerstudio.com unflagged (each hosts several of its own,
// differently-named programs) while still catching skillboxes.com.
const AGGREGATOR_HOST_MIN_ROWS = 3

function hostBrandToken(host) {
  // "higgsfield.ai" -> "higgsfield", "worldaifilmfestival.com" -> "worldaifilmfestival"
  return host.replace(/\.[a-z]{2,}$/, '').replace(/[^a-z0-9]+/g, '')
}

function nameRelatesToHostBrand(name, brand) {
  if (!brand || brand.length < 4) return false
  const condensedName = normalizeName(name).replace(/\s+/g, '')
  if (condensedName.includes(brand) || brand.includes(condensedName)) return true
  for (const tok of significantTokens(name)) {
    if (tok.length >= 5 && brand.includes(tok)) return true
  }
  return false
}

function findAggregatorHosts(allRows) {
  const byHost = new Map()
  for (const r of allRows) {
    const host = domainOf(r.url)
    if (!host || SUBMISSION_PLATFORM_DOMAINS.has(host)) continue
    if (!byHost.has(host)) byHost.set(host, [])
    byHost.get(host).push(r)
  }

  const aggregatorHosts = new Set(KNOWN_AGGREGATOR_HOSTS)
  for (const [host, hostRows] of byHost) {
    if (hostRows.length < AGGREGATOR_HOST_MIN_ROWS) continue
    const brand = hostBrandToken(host)
    const anyRelated = hostRows.some(r => nameRelatesToHostBrand(r.name, brand))
    if (!anyRelated) aggregatorHosts.add(host)
  }
  return aggregatorHosts
}

// Shared by --sweep and the full scan: print one resolved group in the
// playbook's `DUPLICATE: keep <id> — extras <ids>` format, picking the most
// complete row to keep.
function printDuplicateGroup(rowsInGroup) {
  const sorted = [...rowsInGroup].sort((a, b) => completenessScore(b) - completenessScore(a))
  const keep = sorted[0]
  const extras = sorted.slice(1)
  console.log(`DUPLICATE: keep ${keep.id} — extras ${extras.map(r => r.id).join(', ')}`)
  console.log(`  keep:   "${keep.name}" (${keep.url}, deadline ${keep.deadline}, score ${completenessScore(keep)})`)
  for (const e of extras) {
    console.log(`  extra:  "${e.name}" (${e.url}, deadline ${e.deadline}, score ${completenessScore(e)})`)
  }
  console.log('')
}

const { data: rows, error } = await supabase
  .from('contests')
  .select('*')
  .order('id', { ascending: true })

if (error) {
  console.error(`Failed to read contests: ${error.message}`)
  process.exit(1)
}

const rowById = new Map(rows.map(r => [r.id, r]))

const checkFlagIdx = process.argv.indexOf('--check')
if (checkFlagIdx !== -1) {
  const arg = process.argv[checkFlagIdx + 1]
  if (!arg) {
    console.error('Usage: node scripts/find-duplicate-contests.mjs --check "<name>|<url>|<deadline>"')
    process.exit(2)
  }
  const [name, candidateUrl, deadline] = arg.split('|').map(s => (s ?? '').trim())
  if (!name || !deadline) {
    console.error('Usage: node scripts/find-duplicate-contests.mjs --check "<name>|<url>|<deadline>" (deadline as YYYY-MM-DD)')
    process.exit(2)
  }
  const candidate = { id: '<new>', name, url: candidateUrl, deadline, organizer: '', event_date: null }
  const matches = []
  for (const row of rows) {
    if (isResolvedDuplicate(row)) continue // already-closed stub; match its keeper instead
    const signal = duplicateSignal(candidate, row)
    if (signal) matches.push({ row, signal })
  }
  if (matches.length === 0) {
    console.log('No match found.')
    process.exit(0)
  }
  console.log(`DUPLICATE CHECK: matches ${matches.map(m => m.row.id).join(', ')}`)
  for (const { row, signal } of matches) {
    console.log(`  matches: "${row.name}" (${row.id}, ${row.url}, deadline ${row.deadline}) — signal: ${signal}`)
  }
  process.exit(1)
}

const sourcesFlagIdx = process.argv.indexOf('--sources')
if (sourcesFlagIdx !== -1) {
  const aggregatorHosts = findAggregatorHosts(rows)
  const flagged = rows
    .filter(r => aggregatorHosts.has(domainOf(r.url)))
    .sort((a, b) => new Date(a.updated_at) - new Date(b.updated_at))

  if (flagged.length === 0) {
    console.log('No rows found whose url host looks like an aggregator page.')
    process.exit(0)
  }

  console.log(`Found ${flagged.length} row(s) whose url host is a known or likely aggregator page (re-verify against the organizer's own site), oldest updated_at first:\n`)
  for (const r of flagged) {
    console.log(`  ${r.id}  host: ${domainOf(r.url)}  updated_at: ${r.updated_at}`)
  }
  process.exit(0)
}

const sweepFlagIdx = process.argv.indexOf('--sweep')
if (sweepFlagIdx !== -1) {
  const daysArg = process.argv[sweepFlagIdx + 1]
  const days = daysArg && !daysArg.startsWith('--') && !isNaN(Number(daysArg)) && Number(daysArg) > 0
    ? Number(daysArg)
    : 30
  const cutoffMs = Date.now() - days * 86400000

  // Candidates to compare against: every row not already a resolved
  // duplicate stub (a resolved row's keeper is still a valid match target).
  const candidates = rows.filter(r => !isResolvedDuplicate(r))
  const recentRows = candidates.filter(r => {
    const createdAt = new Date(r.created_at)
    return !isNaN(createdAt) && createdAt.getTime() >= cutoffMs
  })

  if (recentRows.length === 0) {
    console.log(`No rows created in the last ${days} day(s).`)
    process.exit(0)
  }

  const sweepIdToGroupIdx = new Map()
  const sweepGroupsRaw = []
  function sweepUnion(idA, idB) {
    const a = sweepIdToGroupIdx.get(idA), b = sweepIdToGroupIdx.get(idB)
    if (a === undefined && b === undefined) {
      const idx = sweepGroupsRaw.length
      sweepGroupsRaw.push(new Set([idA, idB]))
      sweepIdToGroupIdx.set(idA, idx)
      sweepIdToGroupIdx.set(idB, idx)
    } else if (a === undefined) {
      sweepGroupsRaw[b].add(idA); sweepIdToGroupIdx.set(idA, b)
    } else if (b === undefined) {
      sweepGroupsRaw[a].add(idB); sweepIdToGroupIdx.set(idB, a)
    } else if (a !== b) {
      for (const id of sweepGroupsRaw[b]) { sweepGroupsRaw[a].add(id); sweepIdToGroupIdx.set(id, a) }
      sweepGroupsRaw[b] = null
    }
  }

  // Each recent row against the whole active table — this also catches two
  // rows both added inside the window duplicating each other, since each
  // appears as both a "recent" row and a "candidate" the other is compared to.
  for (const recent of recentRows) {
    for (const other of candidates) {
      if (other.id === recent.id) continue
      if (duplicateSignal(recent, other)) sweepUnion(recent.id, other.id)
    }
  }

  const sweepGroups = sweepGroupsRaw.filter(g => g && g.size > 1)
  if (sweepGroups.length === 0) {
    console.log(`No likely duplicates found among the ${recentRows.length} row(s) created in the last ${days} day(s).`)
    process.exit(0)
  }

  console.log(`Found ${sweepGroups.length} likely duplicate group(s) touching rows created in the last ${days} day(s):\n`)
  for (const idSet of sweepGroups) {
    printDuplicateGroup([...idSet].map(id => rowById.get(id)).filter(Boolean))
  }
  process.exit(0)
}

// Union-find-lite: compare every pair once, merge groups that share a row.
const idToGroupIdx = new Map()
const merged = []
function union(idA, idB) {
  const a = idToGroupIdx.get(idA), b = idToGroupIdx.get(idB)
  if (a === undefined && b === undefined) {
    const idx = merged.length
    merged.push(new Set([idA, idB]))
    idToGroupIdx.set(idA, idx)
    idToGroupIdx.set(idB, idx)
  } else if (a === undefined) {
    merged[b].add(idA)
    idToGroupIdx.set(idA, b)
  } else if (b === undefined) {
    merged[a].add(idB)
    idToGroupIdx.set(idB, a)
  } else if (a !== b) {
    for (const id of merged[b]) { merged[a].add(id); idToGroupIdx.set(id, a) }
    merged[b] = null
  }
}

for (let i = 0; i < rows.length; i++) {
  for (let j = i + 1; j < rows.length; j++) {
    if (duplicateSignal(rows[i], rows[j])) union(rows[i].id, rows[j].id)
  }
}

const finalGroups = merged.filter(g => g && g.size > 1)

if (finalGroups.length === 0) {
  console.log('No likely duplicates found.')
  process.exit(0)
}

// A group is already resolved once at most one of its rows is still active
// (not carrying the marker) — the weekly review has already closed every
// other row in it, so there is nothing left to merge. Only groups with two
// or more active rows are still unresolved and worth the weekly review's
// attention; split them apart so a long-resolved group never buries a new one.
const resolvedGroups = []
const unresolvedGroups = []
for (const idSet of finalGroups) {
  const rowsInGroup = [...idSet].map(id => rowById.get(id)).filter(Boolean)
  const activeRows = rowsInGroup.filter(r => !isResolvedDuplicate(r))
  if (activeRows.length <= 1) resolvedGroups.push(rowsInGroup)
  else unresolvedGroups.push(activeRows)
}

if (resolvedGroups.length > 0) {
  console.log(`${resolvedGroups.length} group(s) already merged by the weekly review — no action needed:\n`)
  for (const rowsInGroup of resolvedGroups) {
    console.log(`  resolved: ${rowsInGroup.map(r => r.id).join(', ')} — "${rowsInGroup[0].name}"`)
  }
  console.log('')
}

if (unresolvedGroups.length === 0) {
  console.log('No unresolved duplicates found.')
  process.exit(0)
}

console.log(`Found ${unresolvedGroups.length} unresolved likely duplicate group(s):\n`)

for (const activeRows of unresolvedGroups) {
  printDuplicateGroup(activeRows)
}
