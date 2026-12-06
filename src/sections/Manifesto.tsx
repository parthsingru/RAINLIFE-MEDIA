import { useEffect, useRef, useState } from 'react'
import { gsap, prefersReducedMotion } from '../lib/gsap'

const PAIRS = [
  { not: "We don't just create content.", but: 'We create', word: 'connections.' },
  { not: "We don't just organise events.", but: 'We create', word: 'experiences.' },
  { not: "We don't just build brands.", but: 'We build', word: 'impact.' },
] as const

/**
 * Pinned manifesto. Each statement rises in, its "we don't just…" line is
 * struck through, the answer lands, then it lifts away for the next one.
 * A soft lime light drifts to a new position for each statement.
 */
export default function Manifesto({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null)
  const [staticMode] = useState(prefersReducedMotion)

  useEffect(() => {
    if (!ready || staticMode) return
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root)
      const pairs = q('[data-pair]')
      // counter: a plain textContent write, only when the number actually changes
      const counter = q('[data-counter]')[0] as HTMLElement | undefined
      const setCount = (n: number) => {
        if (counter && counter.textContent !== String(n)) counter.textContent = String(n)
      }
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
      const glowPos = [
        { xPercent: -30, yPercent: -20, scale: 1 },
        { xPercent: 35, yPercent: 10, scale: 1.3 },
        { xPercent: 0, yPercent: 30, scale: 1.6 },
      ]
      pairs.forEach((p: Element, i: number) => {
        const lines = p.querySelectorAll('.line-inner')
        const strike = p.querySelector('[data-strike]')
        const at = i * 1.2
        tl.set(p, { autoAlpha: 1 }, at)
          .fromTo(
            lines[0],
            { yPercent: 110, skewY: 6, filter: 'blur(8px)' },
            { yPercent: 0, skewY: 0, filter: 'blur(0px)', duration: 0.3 },
            at,
          )
          .fromTo(
            strike,
            { backgroundSize: '0% 0.07em' },
            { backgroundSize: '100% 0.07em', duration: 0.25, ease: 'power2.inOut' },
            at + 0.3,
          )
          .to(lines[0], { opacity: 0.38, duration: 0.2 }, at + 0.3)
          .fromTo(
            lines[1],
            { yPercent: 110, skewY: 6, filter: 'blur(8px)' },
            { yPercent: 0, skewY: 0, filter: 'blur(0px)', duration: 0.3 },
            at + 0.4,
          )
          .to(q('[data-glow]'), { ...glowPos[i], duration: 0.6, ease: 'sine.inOut' }, at)
          .to(q('[data-progress]'), { scaleX: (i + 1) / PAIRS.length, duration: 0.6 }, at)
        if (i < PAIRS.length - 1)
          tl.to(p, { yPercent: -18, scale: 0.94, filter: 'blur(10px)', autoAlpha: 0, duration: 0.3, ease: 'power2.in' }, at + 0.95)
      })
      tl.to({}, { duration: 0.3 })
      // scrolling back up past a statement restores its number
      tl.eventCallback('onUpdate', () => setCount(Math.min(PAIRS.length, Math.floor(tl.time() / 1.2) + 1)))
    }, root)
    return () => ctx.revert()
  }, [ready, staticMode])

  return (
    <section ref={root} id="manifesto" data-theme="dark" className="relative" aria-labelledby="manifesto-title">
      <h2 id="manifesto-title" className="sr-only">
        Our creative manifesto
      </h2>
      <div
        data-manifesto-pin
        className={`relative overflow-hidden ${staticMode ? 'py-28' : 'h-[100svh]'}`}
      >
        <div
          data-glow
          data-beat
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -ml-[35vmax] -mt-[35vmax] h-[70vmax] w-[70vmax] rounded-full bg-[radial-gradient(circle,rgba(185,243,106,0.13),transparent_60%)] will-change-transform"
        />
        <div className="container-x relative flex h-full flex-col justify-between py-24 md:py-28">
          <div className="flex items-center justify-between text-mist">
            <p className="eyebrow">
              <span className="text-paper">(03)</span>&nbsp;&nbsp;Manifesto
            </p>
            {!staticMode && (
              <p className="eyebrow tabular-nums">
                <span data-counter className="text-paper">
                  1
                </span>{' '}
                / {String(PAIRS.length)}
              </p>
            )}
          </div>

          <div className={staticMode ? 'mt-16 space-y-20' : 'relative flex-1'}>
            {PAIRS.map((p, i) => (
              <div
                key={i}
                data-pair
                className={staticMode ? '' : 'absolute inset-x-0 top-1/2 -translate-y-1/2'}
              >
                <p className="display text-[7.6vw] text-paper md:text-[4.6vw]">
                  <span className="line-mask">
                    <span className="line-inner will-change-transform">
                      {/* strike drawn as a background so it crosses every wrapped line */}
                      <span
                        data-strike
                        className="bg-no-repeat [box-decoration-break:clone] [-webkit-box-decoration-break:clone]"
                        style={{
                          backgroundImage: 'linear-gradient(#B9F36A, #B9F36A)',
                          backgroundPosition: '0 52%',
                          backgroundSize: staticMode ? '100% 0.07em' : '0% 0.07em',
                          color: staticMode ? '#5a5a57' : undefined,
                        }}
                      >
                        {p.not}
                      </span>
                    </span>
                  </span>{' '}
                  <span className="line-mask">
                    <span className="line-inner">
                      {p.but} <span className="text-lime">{p.word}</span>
                    </span>
                  </span>
                </p>
              </div>
            ))}
          </div>

          {!staticMode && (
            <div className="h-px w-full bg-line" aria-hidden="true">
              <div data-progress className="h-px w-full origin-left scale-x-0 bg-lime" />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
