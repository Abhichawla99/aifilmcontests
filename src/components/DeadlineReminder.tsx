'use client'

import { useState } from 'react'
import EmailSubscribe from './EmailSubscribe'

/* ── The three-day promise, only where there are still three days (2026-12-31)
   This control hard-coded the number "3" into both of its states — "Get a
   reminder 3 days before this deadline", then "We'll email you 3 days before
   <name> closes" — on every open contest, including the ones whose deadline is
   today. Ten of the 89 contests open this morning close today; two more close
   inside three days. On each of those twelve pages the rail printed "Closes
   today" in 26px burnt orange and then, 90px underneath it, offered to write
   three days before that same moment: a span that is already in the past, on
   the page a reader reaches precisely because the deadline is urgent.
   Are.na's homepage states its age as "15 years and 144 days", counted at read
   time rather than written down — a number that cannot go stale because the
   page derives it. The same argument applies to a number in a promise: if the
   copy names a span, the span has to be read off the deadline, not assumed.
   So the three-day wording is now spoken only where three days exist. Inside
   the window the control keeps its shape, its row and its rule, and offers
   what the alerts can actually still do — which is everything except the one
   email that would have had to go out already. The subscribe form is reached
   from both states, unchanged. ── */
const REMINDER_LEAD_DAYS = 3

export default function DeadlineReminder({
  contestName,
  daysLeft,
}: {
  contestName: string
  /* Days until the deadline, as the page's own daysLeft() counts them:
     0 or less means it closes today. */
  daysLeft: number
}) {
  const [open, setOpen] = useState(false)
  const inWindow = daysLeft > REMINDER_LEAD_DAYS

  if (open) {
    return (
      <div className="dlr-open">
        <p className="dlr-open-note">
          {inWindow
            ? `We'll email you ${REMINDER_LEAD_DAYS} days before ${contestName} closes.`
            : "We'll email you when new contests open, and before their deadlines close."}
        </p>
        <EmailSubscribe compact />
      </div>
    )
  }

  return (
    <button type="button" className="dlr-trigger" onClick={() => setOpen(true)}>
      {inWindow
        ? `Get a reminder ${REMINDER_LEAD_DAYS} days before this deadline`
        : 'Get alerts before the next deadlines close'}
    </button>
  )
}
