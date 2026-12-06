import { useRef } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { useReveal } from '../lib/useReveal'
import { pageHref } from '../lib/router'

/**
 * Gallery chapter of the home journey. The 3D venue behind it flies six screens up out
 * of the crowd (src/three/gallery.ts) while this caption holds over them.
 * The screens are labelled placeholders until real project media is supplied.
 */
export default function Gallery({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null)
  useReveal(root, [ready])
  return (
    <section ref={root} id="gallery" data-theme="dark" className="relative h-[180vh] text-paper" aria-labelledby="gallery-title">
      <div className="sticky top-0 flex h-[100svh] items-start md:items-end">
        <div className="container-x w-full pt-24 md:pb-16 md:pt-0">
          <div className="max-w-xl rounded-2xl border border-line bg-ink/50 p-5 backdrop-blur-md md:p-8">
            <p data-reveal className="eyebrow mb-4 flex items-center gap-3 text-mist">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-lime" /> On the big screens
            </p>
            <h2 id="gallery-title" data-reveal className="display text-[9vw] leading-none md:text-[3.4vw]">
              Our work, <span className="text-lime">in lights.</span>
            </h2>
            <p data-reveal className="mt-4 hidden text-sm leading-relaxed text-paper/65 md:block md:text-base">
              Photos and films from our projects will play on these screens. Until they’re ready, each one is a labelled
              placeholder.
            </p>
            <a
              data-reveal
              href={pageHref('work')}
              data-cursor="hover"
              className="eyebrow mt-6 inline-flex items-center gap-2 text-paper transition-colors hover:text-lime"
            >
              See our work <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
