/**
 * Find pages whose own prose presents a contest as open when it is closed
 * or past its deadline. Read-only: makes no writes. In the shape of
 * scripts/find-duplicate-contests.mjs — reads the contests table, compares,
 * prints one line per problem found.
 *
 * Run: node --experimental-strip-types scripts/stale-content-check.mjs
 * (needs the flag because src/lib/content/topics.ts and guides.ts are
 * imported directly — no TypeScript loader is installed for a standalone
 * script, and these two files are plain JS data wrapped in a TS type
 * annotation, so Node's type-stripping mode reads them with no build step.)
 *
 * What it checks, and why this is the signal to trust: every /topics/[slug]
 * and /guide/[slug] page names the specific contests its prose is about in
 * its own `featuredContestIds` array — the exact mechanism sitemap.ts
 * already reads for `lastModified` and the 2026-11-02 guide-expiry item
 * already reads to pick a "Submissions closed" banner. A contest cited
 * there that is closed or past its deadline is a contest the page's body
 * text is, by construction, talking about — so resolving the citation
 * through the live contests table is a precise way to find exactly which
 * named contest in which page's prose has gone stale, without having to
 * regex contest names back out of free-form sentences.
 *
 * src/app/llms.txt/route.ts repeats the same facts by hand, in its own
 * words, as one line per /topics/<slug> or /guide/<slug> link rather than
 * through featuredContestIds — so for that file this script falls back to
 * the thing the item itself asks for: scan the line's own text for a
 * contest's name and a nearby deadline-shaped date, by checking whether the
 * stale contest's own name (or a significant word of it) appears in that
 * line's text at all. A match means llms.txt is plausibly asserting the
 * same stale fact in its own prose, not just coincidentally linking the
 * page.
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import path from 'path'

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

const { data: rows, error } = await supabase
  .from('contests')
  .select('id,name,status,deadline')

if (error) {
  console.error(`Failed to read contests: ${error.message}`)
  process.exit(1)
}

const rowById = new Map(rows.map(r => [r.id, r]))
const todayIso = new Date().toISOString().slice(0, 10) // UTC, YYYY-MM-DD — bare deadline
                                                         // columns compare lexically against this.

// A contest is stale to present as "open" when its own status says closed,
// or its bare deadline column has already passed (lexical compare is
// timezone-safe for two YYYY-MM-DD strings — no Date() parsing needed).
function isStaleOpen(row) {
  if (!row) return false
  if (row.status === 'closed') return true
  if (row.deadline && row.deadline < todayIso) return true
  return false
}

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')

const { TOPICS } = await import(path.join(repoRoot, 'src/lib/content/topics.ts'))
const { GUIDES } = await import(path.join(repoRoot, 'src/lib/content/guides.ts'))

let totalStaleLines = 0

// Full text of a topics.ts/guides.ts entry, for the one check a citation
// list alone can't answer: does the page's own prose already say "closed"
// anywhere? Many entries deliberately cite a mix of open and closed
// contests and partition them in the text itself (e.g. the Italy or Korea
// topic pages: "open now: ...; closed for 2026: ..."), which is correct,
// not stale — featuredContestIds alone can't tell that case apart from the
// real bug (a page that cites a stale contest and never once says so). A
// page that mentions "closed" nowhere at all but still cites a closed or
// past-deadline contest is read, by construction, as presenting every
// cited contest as current — that's the bug this script exists to find.
function entryText(entry, kind) {
  if (kind === 'topics') {
    return [entry.title, entry.description, entry.body].filter(Boolean).join(' ')
  }
  const sectionText = (entry.sections || []).map(s => `${s.h} ${s.body}`).join(' ')
  const faqText = (entry.faqs || []).map(f => `${f.q} ${f.a}`).join(' ')
  return [entry.title, entry.description, entry.intro, sectionText, faqText].filter(Boolean).join(' ')
}

function checkEntries(entries, routePrefix, kind) {
  for (const [slug, entry] of Object.entries(entries)) {
    const ids = entry.featuredContestIds || []
    const staleHits = []
    for (const id of ids) {
      const row = rowById.get(id)
      if (isStaleOpen(row)) staleHits.push({ id, row })
    }
    if (staleHits.length === 0) continue
    const text = entryText(entry, kind)
    if (/\bclosed\b/i.test(text)) continue // already labels at least one contest closed — not the bug
    totalStaleLines++
    const pagePath = `${routePrefix}/${slug}`
    console.log(`STALE: ${pagePath}`)
    for (const { id, row } of staleHits) {
      const why = row.status === 'closed'
        ? `status=closed`
        : `deadline ${row.deadline} has passed`
      console.log(`  presents "${row.name}" (${id}) as open — ${why}`)
    }
  }
}

checkEntries(TOPICS, '/topics', 'topics')
checkEntries(GUIDES, '/guide', 'guides')

// src/app/llms.txt/route.ts repeats the same facts by hand, line by line,
// one line per /topics/<slug> or /guide/<slug> link, in its own prose —
// not through featuredContestIds. For each such line, reuse the matching
// topics.ts/guides.ts entry's own stale-contest list (just computed above)
// and check whether that contest's name shows up in the llms.txt line's own
// text, which is the "scan the prose for the contest name" step for this
// one file, scoped to names this script already knows are stale rather
// than re-deriving every contest name from scratch.
const llmsTxtPath = path.join(repoRoot, 'src/app/llms.txt/route.ts')
const llmsTxtSource = readFileSync(llmsTxtPath, 'utf8')

function significantWords(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 5) // skip short/generic words like "ai", "film", "2026"
}

function staleContestsFor(entries, slug) {
  const entry = entries[slug]
  if (!entry) return []
  const ids = entry.featuredContestIds || []
  return ids
    .map(id => rowById.get(id))
    .filter(isStaleOpen)
}

const linkPattern = /\[([^\]]*)\]\(https:\/\/aifilmcontests\.com\/(topics|guide)\/([a-z0-9-]+)\)([^\n]*)/g
let m
while ((m = linkPattern.exec(llmsTxtSource))) {
  const [, , kind, slug, trailingText] = m
  const entries = kind === 'topics' ? TOPICS : GUIDES
  const stale = staleContestsFor(entries, slug)
  if (stale.length === 0) continue
  // Only report a line whose own text plausibly names at least one of the
  // stale contests — llms.txt's own summary is often shorter than the full
  // page and may already have dropped a contest the page itself still
  // names, which isn't this file's own bug to fix.
  const lineStart = llmsTxtSource.lastIndexOf('\n', m.index) + 1
  const lineEnd = llmsTxtSource.indexOf('\n', m.index)
  const fullLine = llmsTxtSource.slice(lineStart, lineEnd === -1 ? undefined : lineEnd)
  if (/\bclosed\b/i.test(fullLine)) continue // already labels something closed on this line — not the bug
  const namedStale = stale.filter(row =>
    significantWords(row.name).some(w => fullLine.toLowerCase().includes(w))
  )
  if (namedStale.length === 0) continue
  totalStaleLines++
  console.log(`STALE: src/app/llms.txt/route.ts (describes /${kind}/${slug})`)
  for (const row of namedStale) {
    const why = row.status === 'closed' ? 'status=closed' : `deadline ${row.deadline} has passed`
    console.log(`  presents "${row.name}" as open — ${why}`)
  }
}

if (totalStaleLines === 0) {
  console.log('No stale "open" claims found.')
  process.exit(0)
}

console.log(`\n${totalStaleLines} page(s)/section(s) presenting a closed or past-deadline contest as open.`)
process.exit(0)
