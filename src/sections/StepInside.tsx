import { useRef } from 'react'
import { ArrowDown } from 'lucide-react'
import { useReveal } from '../lib/useReveal'
import { PAGES, pageHref } from '../lib/router'

/**
 * The entrance of the RAINLIFE MEDIA HQ: you stand on the plaza in front of its glass
 * facade. Each chip scrolls to its section (its room); or keep scrolling to walk in.
 */
export default function StepInside({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null)
  useReveal(root, [ready])
  return (
    <section ref={root} id="step-inside" data-theme="dark" className="relative flex min-h-[160svh] items-start pt-[30svh] text-paper" aria-labelledby="step-inside-title">
      <div className="container-x">
        <p data-reveal className="eyebrow mb-4 flex items-center gap-3 text-mist">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-lime" /> Explore
        </p>
        <h2 id="step-inside-title" data-reveal className="display text-[10vw] leading-none md:text-[3.6vw]">
          Step <span className="text-lime">inside.</span>
        </h2>
        <ul data-reveal className="mt-10 flex flex-wrap gap-2 md:mt-12 md:gap-3">
          {PAGES.map((p, i) => (
            <li key={p.id}>
              <a
                href={pageHref(p.id)}
                data-cursor="hover"
                className="group inline-flex items-center gap-3 rounded-full border border-line bg-ink/50 px-4 py-2.5 text-sm backdrop-blur-md transition-colors hover:border-lime hover:text-lime md:px-5 md:py-3 md:text-base"
              >
                <span className="tabular-nums text-paper/40 group-hover:text-lime">0{i + 1}</span>
                {p.label}
              </a>
            </li>
          ))}
        </ul>
        <p data-reveal className="eyebrow mt-14 inline-flex items-center gap-2 text-paper/50">
          <ArrowDown size={14} aria-hidden="true" /> Or keep scrolling
        </p>
      </div>
    </section>
  )
}
