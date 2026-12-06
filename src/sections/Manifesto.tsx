import { useEffect, useRef, useState } from 'react'
import { gsap, prefersReducedMotion } from '../lib/gsap'

const PAIRS = [
  { not: "We don't just create content.", but: 'We create', word: 'connections.' },
  { not: "We don't just organise events.", but: 'We create', word: 'experiences.' },
  { not: "We don't just build brands.", but: 'We build', word: 'impact.' },
] as const

const TAB = ['Connections', 'Experiences', 'Impact'] as const

/**
 * Pinned manifesto over the 3D show. Each statement is a small "we don't just…" line
 * that steps aside, then the answer: one giant lime word whose letters flip up into
 * place in 3D. Three chapter tabs along the bottom fill as you scroll.
 */
export default function Manifesto({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null)
  const [staticMode] = useState(prefersReducedMotion)

  useEffect(() => {
    if (!ready || staticMode) return
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root)
      const pairs = q('[data-pair]')
      gsap.set(pairs, { autoAlpha: 0 })
      const tl = gsap.timeline({
        defaults: { ease: 'power3.out' },
        scrollTrigger: {
          id: 'manifesto-pin',
          trigger: '[data-manifesto-pin]',
          start: 'top top',
          end: `+=${PAIRS.length * 55}%`,
          scrub: 0.7,
          pin: true,
          anticipatePin: 1,
        },
      })
      pairs.forEach((p: Element, i: number) => {
        const at = i * 1.2
        const not = p.querySelector('[data-not]')
        const but = p.querySelector('[data-but]')
        const chars = p.querySelectorAll('[data-char]')
        tl.set(p, { autoAlpha: 1 }, at)
          .fromTo(not, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.22 }, at)
          // the "we don't just" line steps back as the answer arrives
          .to(not, { autoAlpha: 0.4, x: -12, duration: 0.2 }, at + 0.3)
          .fromTo(but, { autoAlpha: 0, y: 30, filter: 'blur(6px)' }, { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 0.22 }, at + 0.22)
          .fromTo(
            chars,
            { rotateX: -100, yPercent: 55, autoAlpha: 0, transformOrigin: '50% 100%' },
            { rotateX: 0, yPercent: 0, autoAlpha: 1, duration: 0.3, stagger: 0.022, ease: 'back.out(1.6)' },
            at + 0.3,
          )
          .to(q(`[data-tab-fill="${i}"]`), { scaleX: 1, duration: 1.0, ease: 'none' }, at)
          .to(q(`[data-tab="${i}"]`), { color: '#B9F36A', duration: 0.1 }, at)
        if (i < PAIRS.length - 1) {
          tl.to(chars, { rotateX: 90, yPercent: -50, autoAlpha: 0, duration: 0.2, stagger: 0.012, ease: 'power2.in' }, at + 0.95)
            .to([not, but], { autoAlpha: 0, y: -26, filter: 'blur(6px)', duration: 0.2, ease: 'power2.in' }, at + 0.95)
            .set(p, { autoAlpha: 0 }, at + 1.2)
            .to(q(`[data-tab="${i}"]`), { color: 'rgba(242,241,236,0.45)', duration: 0.1 }, at + 1.15)
        }
      })
      tl.to({}, { duration: 0.3 })
    }, root)
    return () => ctx.revert()
  }, [ready, staticMode])

  return (
    <section ref={root} id="manifesto" data-theme="dark" className="relative" aria-labelledby="manifesto-title">
      <h2 id="manifesto-title" className="sr-only">
        Our creative manifesto
      </h2>
      <div data-manifesto-pin className={`relative overflow-hidden ${staticMode ? 'py-28' : 'h-[100svh]'}`}>
        <div
          data-beat
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -ml-[30vmax] -mt-[30vmax] h-[60vmax] w-[60vmax] rounded-full bg-[radial-gradient(circle,rgba(185,243,106,0.1),transparent_60%)]"
        />
        <div className="container-x relative flex h-full flex-col justify-between pb-36 pt-24 md:py-28">
          <p className="eyebrow flex items-center gap-3 text-mist">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-lime" /> Manifesto
          </p>

          <div className={staticMode ? 'mt-12 space-y-16' : 'relative flex-1'}>
            {PAIRS.map((p, i) => (
              <div
                key={i}
                data-pair
                className={staticMode ? '' : 'absolute inset-x-0 top-1/2 -translate-y-1/2'}
              >
                <p data-not className="mb-3 text-lg text-paper/80 md:mb-5 md:text-2xl">
                  {p.not}
                </p>
                <p data-but className="display text-[7vw] text-paper md:text-[3.2vw]">
                  {p.but}
                </p>
                <p
                  className="display -mt-1 text-[13vw] leading-[0.95] text-lime [perspective:900px] md:text-[7.2vw]"
                  aria-label={p.word}
                >
                  {p.word.split('').map((ch, k) => (
                    <span key={k} data-char aria-hidden="true" className="inline-block will-change-transform">
                      {ch}
                    </span>
                  ))}
                </p>
              </div>
            ))}
          </div>

          {!staticMode && (
            <div className="grid grid-cols-3 gap-3 md:gap-6" aria-hidden="true">
              {TAB.map((t, i) => (
                <div key={t}>
                  <div className="h-px w-full bg-line">
                    <div data-tab-fill={i} className="h-px w-full origin-left scale-x-0 bg-lime" />
                  </div>
                  <p data-tab={i} className="eyebrow mt-3 text-paper/45">
                    <span className="mr-2 tabular-nums">0{i + 1}</span>
                    {t}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
