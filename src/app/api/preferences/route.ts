import { NextRequest, NextResponse } from 'next/server'
import { savePrefs, sendPrefsLink } from '@/lib/prefs-db'

// /preferences posts here.
//   { token, cadence, kinds, freeOnly }   save that subscriber's choices
//   { email }                             email them the link to their settings
// Nothing changes on a GET, so a mail scanner that follows the link in an
// email can open the page and touch nothing.

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  try {
    const b = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!b) return NextResponse.json({ error: 'Nothing to save.' }, { status: 400 })

    if (typeof b.email === 'string' && !b.token) {
      await sendPrefsLink(b.email)
      // The same answer whether or not the address is on the list.
      return NextResponse.json({ ok: true })
    }

    if (typeof b.token !== 'string') return NextResponse.json({ error: 'That link is not valid.' }, { status: 400 })
    const r = await savePrefs(b.token, b)
    if (r.ok) return NextResponse.json({ ok: true, prefs: r.prefs })
    if (r.reason === 'unknown') return NextResponse.json({ error: 'That link is not valid any more. Ask for a new one below.' }, { status: 404 })
    return NextResponse.json({ error: 'We could not save that just now. Please try again in a minute.' }, { status: r.reason === 'not-ready' ? 503 : 500 })
  } catch (e) {
    console.error('[preferences] error:', e)
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
  }
}
