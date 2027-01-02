'use client'

import { useState } from 'react'
import { KINDS, type Cadence, type KindId, type Prefs } from '@/lib/prefs'

const CADENCES: { id: Cadence; name: string; lines: string[] }[] = [
  { id: 'weekly', name: 'Once a week', lines: ['One email', 'New contests, and everything closing in the next 7 days'] },
  { id: 'often', name: 'As it happens', lines: ['About every second day', 'New contests as they open, and a last call 3 days before a deadline'] },
]

/** With a token: the settings form. Without one: a box that emails you your link. */
export default function PreferencesForm({ token, initial, confirmed = true }: { token?: string; initial?: Prefs; confirmed?: boolean }) {
  const [cadence, setCadence] = useState<Cadence>(initial?.cadence ?? 'weekly')
  const [kinds, setKinds] = useState<KindId[]>(initial?.kinds ?? [])
  const [freeOnly, setFreeOnly] = useState(initial?.freeOnly ?? false)
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [error, setError] = useState('')

  const post = async (body: Record<string, unknown>) => {
    setState('saving'); setError('')
    try {
      const res = await fetch('/api/preferences', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(data.error || 'Something went wrong. Please try again.'); setState('error'); return }
      setState('saved')
    } catch {
      setError('Something went wrong. Please try again.'); setState('error')
    }
  }

  if (!token) {
    if (state === 'saved') {
      return (
        <div className="sbp-note" role="status">
          <p className="sbp-note-head">Check your inbox</p>
          <p>If {email.trim()} is on our list, the link to its settings is on its way.</p>
        </div>
      )
    }
    return (
      <form className="prf" onSubmit={e => { e.preventDefault(); if (email.trim()) post({ email: email.trim() }) }}>
        <label className="prf-cap" htmlFor="prf-email">Your email</label>
        <input id="prf-email" className="input" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
        {state === 'error' && <p className="prf-error" role="alert">{error}</p>}
        <button className="btn prf-save" type="submit" disabled={state === 'saving'}>{state === 'saving' ? 'Sending…' : 'Email me the link'}</button>
      </form>
    )
  }

  const toggle = (id: KindId) => { setState('idle'); setKinds(k => (k.indexOf(id) >= 0 ? k.filter(x => x !== id) : [...k, id])) }

  return (
    <form className="prf sbp-form" onSubmit={e => { e.preventDefault(); post({ token, cadence, kinds, freeOnly }) }}>
      {!confirmed && (
        <div className="sbp-note">
          <p className="sbp-note-head">This address gets no emails right now</p>
          <p>It has either unsubscribed or not confirmed yet. Sign up again on the home page to start them, and these settings will apply.</p>
        </div>
      )}

      <fieldset className="prf-set">
        <legend className="prf-cap">How often</legend>
        <div className="plans prf-plans">
          {CADENCES.map(c => (
            <label key={c.id} className={`plan${cadence === c.id ? ' is-on' : ''}`}>
              <input type="radio" name="cadence" value={c.id} checked={cadence === c.id} onChange={() => { setCadence(c.id); setState('idle') }} />
              <span className="plan-name">{c.name}</span>
              <ul className="plan-list">{c.lines.map(l => <li key={l}>{l}</li>)}</ul>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="prf-set">
        <legend className="prf-cap">Which contests</legend>
        <p className="prf-help">Tick the kinds you make. Leave them all unticked to hear about everything.</p>
        <div className="prf-checks">
          {KINDS.map(k => (
            <label key={k.id} className="prf-check">
              <input type="checkbox" checked={kinds.indexOf(k.id) >= 0} onChange={() => toggle(k.id)} />
              <span>{k.label}</span>
            </label>
          ))}
        </div>
        <label className="prf-check prf-free">
          <input type="checkbox" checked={freeOnly} onChange={e => { setFreeOnly(e.target.checked); setState('idle') }} />
          <span>Only contests that are free to enter</span>
        </label>
      </fieldset>

      {state === 'error' && <p className="prf-error" role="alert">{error}</p>}
      {state === 'saved' && <p className="prf-saved" role="status">Saved. Your next email follows these choices.</p>}
      <button className="btn prf-save" type="submit" disabled={state === 'saving'}>{state === 'saving' ? 'Saving…' : 'Save'}</button>
      <p className="prf-out">
        Had enough? <a href={`/unsubscribe?token=${encodeURIComponent(token)}`}>Stop all emails</a>.
      </p>
    </form>
  )
}
