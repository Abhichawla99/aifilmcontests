import type { Metadata } from 'next'
import InnerLayout from '@/components/InnerLayout'
import { getByToken } from '@/lib/prefs-db'
import PreferencesForm from './PreferencesForm'

// Where a subscriber says how often they want email and which kinds of contest
// they care about. The link in their emails carries their token, which is the
// only login there is. Opening the page changes nothing; only Save does.

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Your email settings | AI Film Contests',
  robots: { index: false, follow: false },
}

export default async function PreferencesPage({ searchParams }: { searchParams: { t?: string } }) {
  const token = typeof searchParams.t === 'string' ? searchParams.t : ''
  const holder = token ? await getByToken(token) : null

  return (
    <InnerLayout>
      <div className="max-w-5xl mx-auto px-5 sbp-wrap">
        <p className="sbp-label">Email settings</p>
        <h1 className="sbp-title">Choose what we send you.</h1>
        {holder ? (
          <>
            <p className="sbp-body">
              These are the settings for {holder.email}. We only email you when a contest matches what you pick here.
            </p>
            <PreferencesForm token={token} initial={holder.prefs} confirmed={holder.confirmed} />
          </>
        ) : (
          <>
            <p className="sbp-body">
              {token
                ? 'That link is not valid any more. Enter the email you signed up with and we will send you a new one.'
                : 'Enter the email you signed up with and we will send you a link to your settings. There is no password.'}
            </p>
            <PreferencesForm />
          </>
        )}
      </div>
    </InnerLayout>
  )
}
