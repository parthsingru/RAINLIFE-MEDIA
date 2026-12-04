import { useEffect, useRef, useState } from 'react'
import { gsap } from '../lib/gsap'
import { WORK_CATEGORIES } from '../lib/site'
import { useReveal } from '../lib/useReveal'
import ThreeStage from '../components/ThreeStage'
import type { SceneKind } from '../three/scenes'

type Category = (typeof WORK_CATEGORIES)[number]
type Filter = 'All' | Category
const FILTERS: Filter[] = ['All', ...WORK_CATEGORIES]

/** Editorial asymmetric layout: four slots, always the same size, so filtering never shifts the page. */
const SLOTS = [
  { place: 'md:col-span-7', ratio: 'aspect-[4/5] md:aspect-[7/6]' },
  { place: 'md:col-span-5 md:mt-40', ratio: 'aspect-[4/5]' },
  { place: 'md:col-span-5 md:-mt-36', ratio: 'aspect-[4/5]' },
  { place: 'md:col-span-7', ratio: 'aspect-[4/5] md:aspect-[7/6]' },
]

/** Each category has its own 3D motion graphic, in four variants (angle, palette, rhythm). */
const CONCEPTS: Record<Category, { kind: SceneKind; titles: [string, string, string, string] }> = {
  'Events & Experiences': { kind: 'beams', titles: ['Light & crowd', 'Stagecraft', 'Moments in motion', 'After dark'] },
  'Brand Campaigns': { kind: 'monolith', titles: ['Form & identity', 'Brand worlds', 'Objects of desire', 'Shape of a story'] },
  'Photography & Videography': { kind: 'lens', titles: ['Through the lens', 'Frame by frame', 'Depth of field', 'Open aperture'] },
  'Digital Marketing': { kind: 'growth', titles: ['Growth in motion', 'Signal & scale', 'Momentum', 'Data, made human'] },
}

function slotsFor(filter: Filter) {
  if (filter === 'All') return WORK_CATEGORIES.map((c) => ({ category: c, variant: 0 }))
  return [0, 1, 2, 3].map((v) => ({ category: filter, variant: v }))
}

/**
 * Portfolio. No projects, clients or results are claimed: every tile is a
 * real-time 3D "concept visual" for its discipline and is labelled as such,
 * until approved RAINLIFE MEDIA project photography and films replace them.
 */
export default function Work({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const [filter, setFilter] = useState<Filter>('All')
  const [shown, setShown] = useState<Filter>('All')
  useReveal(root, [ready])

  // wipe tiles out and back in when the filter changes
  useEffect(() => {
    if (filter === shown || !grid.current) return
    const tiles = grid.current.querySelectorAll('[data-tile-inner]')
    const tl = gsap.timeline()
    tl.to(tiles, { clipPath: 'inset(0 0 100% 0)', duration: 0.45, ease: 'expo.in', stagger: 0.05 })
      .call(() => setShown(filter))
      .fromTo(
        tiles,
        { clipPath: 'inset(100% 0 0% 0)' },
        { clipPath: 'inset(0% 0 0% 0)', duration: 0.9, ease: 'expo.out', stagger: 0.07 },
      )
    return () => {
      tl.kill()
    }
  }, [filter, shown])

  const tiles = slotsFor(shown)

  return (
    <section ref={root} id="work" data-theme="light" className="relative bg-paper py-28 text-ink md:py-40" aria-labelledby="work-title">
      <div className="container-x">
        <div className="mb-14 grid gap-8 md:mb-20 md:grid-cols-12">
          <p data-reveal className="eyebrow flex items-center gap-3 text-ink/50 md:col-span-4">
            <span className="text-ink">(04)</span> Our work
          </p>
          <div className="md:col-span-8">
            <h2 id="work-title" data-reveal-lines className="display text-[12vw] md:text-[6.2vw]">
              <span className="line-mask">
                <span className="line-inner">Work that</span>
              </span>{' '}
              <span className="line-mask">
                <span className="line-inner">
                  moves <span className="text-ink/35">people.</span>
                </span>
              </span>
            </h2>
            <p data-reveal className="mt-8 max-w-lg leading-relaxed text-ink/65">
              Events, campaigns, production and digital — four disciplines, one creative standard. Case studies are
              being prepared; until they're published, each discipline is shown as a real-time 3D concept visual.
            </p>
          </div>
        </div>

        <div role="group" aria-label="Filter work by category" className="mb-12 flex flex-wrap gap-2 md:mb-16">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              data-cursor="hover"
              className={`rounded-full border px-4 py-2.5 text-[0.8rem] font-medium transition-colors duration-300 ${
                filter === f ? 'border-ink bg-ink text-paper' : 'border-ink/15 hover:border-ink'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <div ref={grid} className="grid items-start gap-x-6 gap-y-14 md:grid-cols-12 md:gap-x-8 md:gap-y-20">
          {tiles.map((t, i) => {
            const c = CONCEPTS[t.category]
            const title = c.titles[t.variant]
            return (
              <figure key={i} className={`group relative ${SLOTS[i].place}`}>
                <div data-reveal-mask className={`relative overflow-hidden bg-ink ${SLOTS[i].ratio}`} data-cursor="3D">
                  <div data-tile-inner className="absolute inset-0">
                    <div
                      data-parallax="6"
                      className="absolute inset-x-0 -inset-y-[8%] transition-transform duration-[1.4s] ease-[var(--ease-out-expo)] group-hover:scale-[1.05]"
                    >
                      <ThreeStage
                        key={`${c.kind}-${t.variant}`}
                        kind={c.kind}
                        variant={t.variant}
                        className="h-full w-full"
                        label={`3D concept visual for ${t.category}: ${title}`}
                      />
                    </div>
                    <div className="grain pointer-events-none absolute inset-0" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink/90 to-transparent" />
                    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-6 text-paper md:p-9">
                      <div className="flex items-start justify-between">
                        <span className="eyebrow rounded-full border border-paper/25 bg-ink/40 px-3 py-1.5 text-[0.6rem] text-paper/80 backdrop-blur-sm">
                          Concept visual
                        </span>
                        <span className="eyebrow text-paper/50">{String(i + 1).padStart(2, '0')}</span>
                      </div>
                      <div>
                        <p className="eyebrow text-lime">{t.category}</p>
                        <p className="display mt-3 text-3xl md:text-5xl">{title}</p>
                        <p className="mt-3 max-w-xs text-xs leading-relaxed text-paper/55 transition-all duration-500 md:translate-y-2 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100">
                          Real-time 3D concept. Project case study coming soon.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                <figcaption className="mt-4 flex items-center justify-between text-[0.8rem] text-ink/60">
                  <span>{t.category}</span>
                  <span className="eyebrow text-[0.6rem]">3D concept · case study soon</span>
                </figcaption>
              </figure>
            )
          })}
        </div>
      </div>
    </section>
  )
}
