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
      {/* a slim caption along the top, over the sky: the screens below stay clear */}
      <div className="sticky top-0 h-[100svh]">
        {/* the caption's shade over the sky, with a soft lead-in above it: scrolling up from
            the manifesto it darkens in gradually, never a hard edge across the screen */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-[40svh] h-[40svh] bg-gradient-to-b from-transparent via-ink/30 to-ink/80" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[34svh] bg-gradient-to-b from-ink/80 via-ink/35 to-transparent" />
        <div className="container-x relative flex flex-wrap items-end justify-between gap-x-8 gap-y-3 pt-24 md:pt-28">
          <div>
            <p data-reveal className="eyebrow mb-2 flex items-center gap-3 text-mist">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-lime" /> On the big screens
            </p>
            <h2 id="gallery-title" data-reveal className="display text-[7vw] leading-none md:text-[2.3vw]">
              Our work, <span className="text-lime">in lights.</span>
            </h2>
          </div>
          <div className="flex flex-col items-start gap-2 md:items-end">
            <p data-reveal className="text-xs text-paper/55 md:text-sm">Labelled placeholders until our project media is ready.</p>
            <a
              data-reveal
              href={pageHref('work')}
              data-cursor="hover"
              className="eyebrow inline-flex items-center gap-2 text-paper transition-colors hover:text-lime"
            >
              See our work <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
