'use client'

import { useEffect } from 'react'

// Tells /api/track that a person opened this contest's page. Once per contest
// per browser session, so a reload or a back-and-forth does not count twice.
export default function ContestView({ id }: { id: string }) {
  useEffect(() => {
    try {
      const key = `aifc:view:${id}`
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
      fetch('/api/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, kind: 'view' }),
        keepalive: true,
      }).catch(() => {})
    } catch {
      // counting must never break the page
    }
  }, [id])
  return null
}
