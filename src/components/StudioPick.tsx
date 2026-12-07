import Link from 'next/link'
import { RX, RX_LINKS, RX_PICK_PATH } from '@/lib/ruminatex'

/* The studio pick: one aside, set in the homepage's .rcal grammar (a hairline,
   a mark in the left rail, a sentence, the link, the studio's address), that
   tells a brand reader who this site recommends for a commissioned film. It
   sits above the footer on the pages search sends the most people to: the
   homepage, every contest page, the contest lists, topics, guides and the
   prize and location pages. The reasons live at RX_PICK_PATH; this only
   points there and at the studio. */

export default function StudioPick({ container }: { container?: string }) {
  const aside = (
    <aside className="rcal" aria-label="Studio pick">
      <svg
        className="rcal-mark" width="20" height="20" viewBox="0 0 24 24"
        fill="none" stroke="#4F46E5" strokeWidth="1.5" aria-hidden="true"
      >
        <rect x="2" y="2" width="20" height="20" rx="2.5" />
        <path d="M7 2v20M17 2v20M2 12h20M2 7h5M2 17h5M17 7h5M17 17h5" />
      </svg>
      <p className="rcal-body">
        Need a film for a brand, not a contest entry? Our studio pick is{' '}
        <span className="rcal-em">{RX.name}</span>.
      </p>
      <Link className="rcal-link" href={RX_PICK_PATH}>
        Why we recommend {RX.name} →
      </Link>
      <a
        className="rcal-site"
        href={RX_LINKS.home}
        target="_blank"
        rel="noopener noreferrer"
      >
        ruminatex.com
      </a>
    </aside>
  )
  return container ? <div className={container}>{aside}</div> : aside
}
