import { useEffect, useRef, type PointerEvent } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { gsap, prefersReducedMotion } from '../lib/gsap'
import { PAGES, pageHref } from '../lib/router'

/** bento layout per page, in PAGES order: [mobile span, desktop span, tall on desktop] */
const LAYOUT: Record<string, { cls: string; big?: boolean }> = {
  about: { cls: 'col-span-2 md:col-span-2 md:row-span-2', big: true },
  expertise: { cls: 'col-span-1 md:col-span-2' },
  work: { cls: 'col-span-1' },
  ips: { cls: 'col-span-1' },
  events: { cls: 'col-span-1' },
  approach: { cls: 'col-span-1' },
  contact: { cls: 'col-span-1 md:col-span-2' },
}

/** follow the cursor with the card's lime glow */
const onGlow = (e: PointerEvent<HTMLAnchorElement>) => {
  const r = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--gx', `${e.clientX - r.left}px`)
  e.currentTarget.style.setProperty('--gy', `${e.clientY - r.top}px`)
}

/**
 * Home page index: a compact bento grid of glass cards over the 3D show, one per page.
 * The cards tilt up out of the floor in a wave as the grid scrolls in.
 */
export default function Explore({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!ready || prefersReducedMotion()) return
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root)
      gsap.fromTo(
        q('[data-ex-head] .line-inner'),
        { yPercent: 110, skewY: 5 },
        {
          yPercent: 0,
          skewY: 0,
          duration: 1.2,
          ease: 'expo.out',
          stagger: 0.08,
          scrollTrigger: { trigger: q('[data-ex-head]')[0], start: 'top 85%', once: true },
        },
      )
      gsap.fromTo(
        q('[data-ex-card]'),
        { opacity: 0, y: 70, rotateX: -28, transformOrigin: '50% 100%', filter: 'blur(6px)' },
        {
          opacity: 1,
          y: 0,
          rotateX: 0,
          filter: 'blur(0px)',
          duration: 1.1,
          ease: 'expo.out',
          stagger: { each: 0.07, from: 'start' },
          scrollTrigger: { trigger: q('[data-ex-grid]')[0], start: 'top 82%', once: true },
          clearProps: 'filter,transform',
        },
      )
    }, root)
    return () => ctx.revert()
  }, [ready])

  return (
    <section ref={root} id="explore" data-theme="dark" className="relative py-20 text-paper md:py-28" aria-labelledby="explore-title">
      <div className="container-x">
        <div data-ex-head className="mb-10 flex flex-col gap-5 md:mb-14 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="eyebrow mb-4 flex items-center gap-3 text-mist">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-lime" /> Explore
            </p>
            <h2 id="explore-title" className="display text-[12vw] md:text-[5vw]">
              <span className="line-mask">
                <span className="line-inner">
                  Step <span className="text-lime">inside.</span>
                </span>
              </span>
            </h2>
          </div>
          <p className="max-w-xs text-paper/60 md:text-right">Everything we do, one click away.</p>
        </div>

        <ul data-ex-grid className="grid grid-cols-2 gap-3 [perspective:1200px] md:grid-cols-4 md:gap-4">
          {PAGES.map((p, i) => {
            const l = LAYOUT[p.id] ?? { cls: 'col-span-1' }
            return (
              <li key={p.id} data-ex-card className={l.cls}>
                <a
                  href={pageHref(p.id)}
                  data-cursor="hover"
                  onPointerMove={onGlow}
                  className={`group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-line bg-ink/55 p-5 backdrop-blur-md transition-[border-color,transform,background-color] duration-500 ease-out hover:-translate-y-1 hover:border-lime/60 hover:bg-ink/70 md:p-7 ${
                    l.big ? 'min-h-[220px] md:min-h-[380px]' : 'min-h-[160px] md:min-h-[182px]'
                  }`}
                >
                  {/* cursor glow */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                    style={{
                      background:
                        'radial-gradient(320px circle at var(--gx, 50%) var(--gy, 50%), rgba(185,243,106,0.16), transparent 70%)',
                    }}
                  />
                  <span className="relative flex items-start justify-between">
                    <span className="eyebrow text-mist">{String(i + 1).padStart(2, '0')}</span>
                    <span className="grid h-9 w-9 place-items-center rounded-full border border-line transition-[background-color,border-color,transform] duration-500 group-hover:rotate-45 group-hover:border-lime group-hover:bg-lime">
                      <ArrowUpRight size={16} aria-hidden="true" className="text-paper/70 transition-colors group-hover:text-ink" />
                    </span>
                  </span>
                  <span className="relative">
                    <span
                      className={`display block leading-none transition-colors duration-300 group-hover:text-lime ${
                        l.big ? 'text-[11vw] md:text-[4.4vw]' : 'text-[6.4vw] md:text-[2.2vw]'
                      }`}
                    >
                      {p.title}
                    </span>
                    <span className={`mt-2 block text-sm text-paper/60 ${l.big ? 'md:max-w-xs md:text-base' : ''}`}>{p.blurb}</span>
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
