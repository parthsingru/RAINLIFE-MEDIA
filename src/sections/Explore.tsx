import { useRef } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { useReveal } from '../lib/useReveal'
import { PAGES, pageHref } from '../lib/router'

/** Home page index: one large row per page of the site. */
export default function Explore({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null)
  useReveal(root, [ready])
  return (
    <section ref={root} id="explore" data-theme="dark" className="relative bg-ink py-28 text-paper md:py-40" aria-labelledby="explore-title">
      <div className="container-x">
        <div className="mb-14 grid gap-8 md:mb-20 md:grid-cols-12">
          <p data-reveal className="eyebrow flex items-center gap-3 text-mist md:col-span-4">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-lime" /> Explore
          </p>
          <h2 id="explore-title" data-reveal className="display text-[12vw] md:col-span-8 md:text-[6.2vw]">
            Step <span className="text-lime">inside.</span>
          </h2>
        </div>
        <ul className="border-t border-line">
          {PAGES.map((p, i) => (
            <li key={p.id} data-reveal data-delay={String(i * 0.04)} className="border-b border-line">
              <a
                href={pageHref(p.id)}
                data-cursor="hover"
                className="group grid grid-cols-12 items-baseline gap-4 py-6 transition-colors duration-300 hover:text-lime md:py-8"
              >
                <span className="eyebrow col-span-2 text-mist md:col-span-1">{String(i + 1).padStart(2, '0')}</span>
                <span className="display col-span-10 text-[9vw] leading-none md:col-span-5 md:text-[4vw]">{p.title}</span>
                <span className="col-span-10 col-start-3 text-paper/60 md:col-span-5 md:col-start-auto">{p.blurb}</span>
                <ArrowUpRight
                  size={26}
                  aria-hidden="true"
                  className="hidden justify-self-end text-paper/40 transition-[transform,color] duration-300 group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-lime md:col-span-1 md:block"
                />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
