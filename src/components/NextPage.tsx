import { ArrowRight } from 'lucide-react'
import { PAGES, pageHref, type PageId } from '../lib/router'

/** End of a page: a large link on to the next page (the last one leads back home). */
export default function NextPage({ current }: { current: PageId }) {
  const i = PAGES.findIndex((p) => p.id === current)
  const next = PAGES[i + 1]
  const href = next ? pageHref(next.id) : pageHref('home')
  const label = next ? next.title : 'Home'
  return (
    <nav aria-label="Next page" data-theme="dark" className="border-t border-line bg-ink text-paper">
      <a href={href} data-cursor="hover" className="group container-x flex items-end justify-between gap-6 py-16 md:py-24">
        <span>
          <span className="eyebrow mb-4 block text-mist">{next ? 'Next' : 'Back to'}</span>
          <span className="display block text-[13vw] leading-[0.9] transition-colors duration-300 group-hover:text-lime md:text-[7vw]">
            {label}
          </span>
        </span>
        <ArrowRight
          size={56}
          aria-hidden="true"
          className="mb-3 shrink-0 text-lime transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:translate-x-3"
        />
      </a>
    </nav>
  )
}
