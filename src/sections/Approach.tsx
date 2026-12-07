import { useEffect, useRef } from 'react'
import { gsap, prefersReducedMotion } from '../lib/gsap'
import { APPROACH } from '../lib/site'
import { useReveal } from '../lib/useReveal'

/**
 * "Why RAINLIFE MEDIA" — the approach as a horizontal journey on desktop
 * (pinned, scroll moves the track sideways) and a plain vertical sequence on
 * mobile / reduced motion.
 */
export default function Approach({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null)
  const track = useRef<HTMLDivElement>(null)
  useReveal(root, [ready])

  useEffect(() => {
    if (!ready || prefersReducedMotion()) return
    const mm = gsap.matchMedia()
    mm.add('(min-width: 768px)', () => {
      const el = track.current
      const pin = root.current?.querySelector('[data-approach-pin]')
      if (!el || !pin) return
      const distance = () => el.scrollWidth - window.innerWidth
      const tween = gsap.to(el, {
        x: () => -distance(),
        ease: 'none',
        scrollTrigger: {
          trigger: pin,
          start: 'top top',
          end: () => `+=${distance()}`,
          scrub: 0.8,
          pin: true,
          pinType: 'transform', // the section sits on a wall display (a transformed layer): pin inside it
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      })
      gsap.to('[data-approach-progress]', {
        scaleX: 1,
        ease: 'none',
        scrollTrigger: { trigger: pin, start: 'top top', end: () => `+=${distance()}`, scrub: true },
      })
      // each step lights up as it crosses the centre of the screen
      el.querySelectorAll<HTMLElement>('[data-step]').forEach((step) => {
        gsap.fromTo(
          step.querySelectorAll('[data-step-fade]'),
          { opacity: 0.18, y: 30 },
          {
            opacity: 1,
            y: 0,
            stagger: 0.06,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: step,
              containerAnimation: tween,
              start: 'left 75%',
              end: 'left 35%',
              scrub: true,
            },
          },
        )
        gsap.fromTo(
          step.querySelector('[data-step-num]'),
          { xPercent: 25 },
          {
            xPercent: -25,
            ease: 'none',
            scrollTrigger: { trigger: step, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true },
          },
        )
      })
    })
    return () => mm.revert()
  }, [ready])

  return (
    <section ref={root} id="approach" data-theme="dark" className="relative bg-ink" aria-labelledby="approach-title">
      <div data-approach-pin className="relative overflow-hidden md:h-[100svh]">
        <div
          ref={track}
          className="flex flex-col md:h-full md:w-max md:flex-row md:items-stretch"
        >
          {/* intro panel */}
          <div className="container-x flex flex-col justify-center py-28 md:w-[62vw] md:py-0">
            <p data-reveal className="eyebrow mb-10 flex items-center gap-3 text-mist">
              <span className="text-paper">(06)</span> Why Rainlife Media
            </p>
            <h2 id="approach-title" data-reveal-lines className="display text-[10vw] text-paper md:text-[4.6vw]">
              <span className="line-mask">
                <span className="line-inner">Good ideas</span>
              </span>{' '}
              <span className="line-mask">
                <span className="line-inner">deserve great</span>
              </span>{' '}
              <span className="line-mask">
                <span className="line-inner text-lime">execution.</span>
              </span>
            </h2>
            <p data-reveal className="mt-10 max-w-md leading-relaxed text-paper/60">
              Five steps, one standard. This is how every RAINLIFE MEDIA project travels from first conversation to
              lasting impact.
            </p>
            <p className="eyebrow mt-12 hidden items-center gap-3 text-mist md:flex">
              Keep scrolling <span className="inline-block h-px w-12 bg-lime" />
            </p>
          </div>

          {APPROACH.map((a) => (
            <article
              key={a.no}
              data-step
              className="container-x relative flex flex-col justify-end overflow-hidden border-t border-line py-16 md:w-[44vw] md:border-l md:border-t-0 md:py-24 md:pl-12 md:pr-16"
            >
              <span
                data-step-num
                aria-hidden="true"
                className="display pointer-events-none absolute -right-8 top-10 hidden select-none text-[22vw] leading-none text-transparent"
                style={{ WebkitTextStroke: '1px rgba(245,244,239,0.12)' }}
              >
                {a.no}
              </span>
              <p data-step-fade className="eyebrow relative mb-6 text-lime">
                Step {a.no}
              </p>
              <h3 data-step-fade className="display relative text-[10.5vw] text-paper md:text-[3.9vw]">
                {a.title}
              </h3>
              <p data-step-fade className="relative mt-6 max-w-sm leading-relaxed text-paper/65">
                {a.text}
              </p>
            </article>
          ))}
          <div className="hidden md:block md:w-[12vw]" aria-hidden="true" />
        </div>

        <div className="container-x absolute inset-x-0 bottom-8 hidden md:block" aria-hidden="true">
          <div className="h-px w-full bg-line">
            <div data-approach-progress className="h-px w-full origin-left scale-x-0 bg-lime" />
          </div>
        </div>
      </div>
    </section>
  )
}
