import { NextRequest, NextResponse } from 'next/server'
import { checkPage, offerToExistingSubmitters, runSubmissionCheck } from '@/lib/submissions'
import { getReachStats } from '@/lib/stats'

// Vercel Cron, twice a day (see vercel.json). Goes through the contests visitors
// submitted on /submit: lists the paid ones, lists the free ones once they are
// three days old, and reminds anyone who left a paid checkout. The logic and
// the reasoning are in lib/submissions.ts.
//
//   ?dry=1                     say what it would do; writes nothing, emails nobody
//   ?check=<address>&name=<n>  would this page be listed? Reads it the way a
//                              submission is read and answers. Writes nothing.
//   ?offer=1                   the one-time Featured note to people who submitted
//                              before the plans: shows who would get it and the
//                              exact text. Sends nothing.
//   ?offer=1&send=1&confirm=N  sends it, only if N is the number of recipients
//                              the dry run showed.
//
// The cron itself calls the bare path, so it can never send the one-time note.

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function GET(request: NextRequest) {
  if (request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const q = request.nextUrl.searchParams

  const check = q.get('check')
  if (check) return NextResponse.json(await checkPage({ url: check, name: q.get('name') || '' }))

  if (q.get('offer') === '1') {
    const confirm = q.get('confirm')
    const reach = await getReachStats().catch(() => null)
    const report = await offerToExistingSubmitters({
      visitors: reach?.visitors ? `${reach.visitors.count.toLocaleString('en-US')} ${reach.visitors.caption.replace(/^(visits|visitors) to the site /, '$1 ')}` : null,
      send: q.get('send') === '1',
      confirm: confirm === null ? undefined : Number(confirm),
    })
    return NextResponse.json(report, { status: report.ok ? 200 : 500 })
  }

  const report = await runSubmissionCheck({ dry: q.get('dry') === '1' })
  return NextResponse.json(report, { status: report.ok ? 200 : 500 })
}
