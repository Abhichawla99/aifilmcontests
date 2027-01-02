import { supabaseAdmin } from './supabase'
import { getSetting, isMissingRelation } from './db-health'
import { sendPlainEmail } from './email'
import { readPrefs, type Cadence, type Prefs } from './prefs'
import { siteUrl } from './site-url'

// Reading and saving a subscriber's choices. A person is identified by the
// token that is already in every email's unsubscribe link, so there is no
// password and no account: the link in their inbox is the login.

/**
 * What someone gets who has never chosen. "often" is how the site has always
 * sent (at most every second day). Set EMAIL_DEFAULT_CADENCE=weekly in Vercel
 * to move everyone who hasn't chosen to one email a week.
 */
export function defaultCadence(): Cadence {
  return process.env.EMAIL_DEFAULT_CADENCE === 'weekly' ? 'weekly' : 'often'
}

let ready: { at: number; ok: boolean } | null = null
/** True once the prefs column exists (the 2027-01-02 prefs migration). Asked at most every five minutes. */
export async function prefsStorageReady(): Promise<boolean> {
  if (ready && Date.now() - ready.at < 300_000) return ready.ok
  const ok = (await getSetting('migration_2027_01_02_prefs')) === 'applied'
  ready = { at: Date.now(), ok }
  return ok
}

const TOKEN = /^[A-Za-z0-9_.-]{6,200}$/
export const prefsLink = (token: string) => `${siteUrl()}/preferences?t=${encodeURIComponent(token)}`

export type PrefsHolder = { email: string; confirmed: boolean; prefs: Prefs; /** They have saved choices before. */ chosen: boolean }

export async function getByToken(token: string): Promise<PrefsHolder | null> {
  if (!TOKEN.test(token)) return null
  const full = await supabaseAdmin.from('subscribers').select('email,confirmed,prefs').eq('unsubscribe_token', token).maybeSingle()
  let row = full.data as { email: string; confirmed: boolean; prefs?: unknown } | null
  if (full.error && isMissingRelation(full.error)) {
    const basic = await supabaseAdmin.from('subscribers').select('email,confirmed').eq('unsubscribe_token', token).maybeSingle()
    row = basic.data as { email: string; confirmed: boolean } | null
  }
  if (!row) return null
  return { email: row.email, confirmed: !!row.confirmed, prefs: readPrefs(row.prefs, defaultCadence()), chosen: !!row.prefs }
}

export async function savePrefs(token: string, raw: unknown): Promise<{ ok: true; prefs: Prefs } | { ok: false; reason: 'unknown' | 'not-ready' | 'failed' }> {
  if (!TOKEN.test(token)) return { ok: false, reason: 'unknown' }
  const prefs = readPrefs(raw, defaultCadence())
  const { data, error } = await supabaseAdmin.from('subscribers')
    .update({ prefs, prefs_updated_at: new Date().toISOString() })
    .eq('unsubscribe_token', token).select('email').maybeSingle()
  if (error) {
    if (isMissingRelation(error)) return { ok: false, reason: 'not-ready' }
    console.error('[prefs] save failed:', error.message)
    return { ok: false, reason: 'failed' }
  }
  return data ? { ok: true, prefs } : { ok: false, reason: 'unknown' }
}

const LINK_SUBJECT = 'Your AI Film Contests email settings'

/**
 * Emails a subscriber the link to their settings. Says nothing about whether
 * the address is on the list, and sends at most one every fifteen minutes, so
 * the form can't be used to find subscribers or to pester one.
 */
export async function sendPrefsLink(emailRaw: string): Promise<void> {
  const email = emailRaw.toLowerCase().trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return
  const { data } = await supabaseAdmin.from('subscribers').select('email,unsubscribe_token,confirmed').eq('email', email).maybeSingle()
  const sub = data as { email: string; unsubscribe_token: string | null; confirmed: boolean } | null
  if (!sub?.confirmed || !sub.unsubscribe_token) return
  const since = new Date(Date.now() - 15 * 60_000).toISOString()
  const recent = await supabaseAdmin.from('email_sends').select('id').eq('recipient', email).eq('subject', LINK_SUBJECT).gte('sent_at', since).limit(1)
  if (recent.data?.length) return
  await sendPlainEmail({
    to: email, kind: 'custom', subject: LINK_SUBJECT,
    text: [
      `Hi,`, ``,
      `Here is the link to choose how often we email you and which kinds of contest you hear about: ${prefsLink(sub.unsubscribe_token)}`, ``,
      `It works without a password, so keep it to yourself.`, ``,
      `AI Film Contests`,
    ].join('\n'),
  }).catch(e => console.error('[prefs] link email threw:', e))
}
