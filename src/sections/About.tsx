import { useEffect, useRef } from 'react'
import { gsap, prefersReducedMotion } from '../lib/gsap'
import { useReveal } from '../lib/useReveal'
import Words from '../components/Words'
import ThreeStage from '../components/ThreeStage'

const DISCIPLINES = [
  'Events & Experiences',
  'Digital Marketing',
  'Photography',
  'Videography',
  'Social Media',
  'Influencer Marketing',
  'Brand Collaborations',
]

/**
 * Light section. The headline is "read" by the scroll: words light up from
 * grey to ink while the block is pinned, then the intro copy and a slow
 * disciplines marquee follow.
 */
export default function About({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null)
  const headline = useRef<HTMLHeadingElement>(null)
  useReveal(root, [ready])

  useEffect(() => {
    if (!ready || !headline.current) return
    const words = headline.current.querySelectorAll('[data-word]')
    if (prefersReducedMotion()) return
    const ctx = gsap.context(() => {
      gsap.fromTo(
        words,
        { opacity: 0.12 },
        {
          opacity: 1,
          ease: 'none',
          stagger: 0.1,
          scrollTrigger: {
            trigger: '[data-about-pin]',
            // pin as soon as the headline is centred — no empty screen before it
            start: 'center center',
            end: '+=90%',
            scrub: 0.6,
            pin: true,
            anticipatePin: 1,
          },
        },
      )
    }, root)
    return () => ctx.revert()
  }, [ready])

  return (
    <section ref={root} id="about" data-theme="light" className="relative bg-paper text-ink" aria-labelledby="about-title">
      <div data-about-pin className="container-x flex flex-col justify-center pb-20 pt-24 md:pb-24 md:pt-32">
        <p className="eyebrow mb-10 flex items-center gap-3 text-ink/50">
          <span className="text-ink">(01)</span> Who we are
        </p>
        <h2 id="about-title" ref={headline} className="display max-w-[16ch] text-[11.5vw] md:text-[7.6vw]">
          <Words text="Creativity isn't just what we do. It's how we think." />
        </h2>
      </div>

      <div className="container-x grid gap-12 pb-28 md:grid-cols-12 md:pb-40">
        <div className="md:col-span-4">
          <p data-reveal className="eyebrow text-ink/50">
            A multidisciplinary creative partner
          </p>
        </div>
        <div className="md:col-span-7 md:col-start-6">
          <p data-reveal className="font-display text-2xl font-semibold leading-[1.25] tracking-[-0.02em] md:text-[2.4rem]">
            RAINLIFE MEDIA is a creative media agency that brings brands, people and culture together.
          </p>
          <p data-reveal data-delay="0.1" className="mt-8 max-w-xl text-base leading-relaxed text-ink/70 md:text-lg">
            We connect strategy, content and experiences under one roof — from the first idea to the final detail of
            execution. One partner for the moments people attend, the stories they watch and the conversations they
            share.
          </p>
        </div>
      </div>

      <div className="container-x pb-20 md:pb-32">
        <figure className="relative">
          <div data-reveal-mask className="relative aspect-[4/5] overflow-hidden bg-ink sm:aspect-[16/10] md:aspect-[21/9]">
            <div data-parallax="6" className="absolute inset-x-0 -inset-y-[8%]">
              <ThreeStage kind="beams" variant={1} className="h-full w-full" label="3D motion graphic: stage beams sweeping over a crowd" />
            </div>
            <div className="grain pointer-events-none absolute inset-0" />
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-6 text-paper md:p-10">
              <span className="eyebrow text-paper/60">Ideas in motion</span>
              <p className="display max-w-[12ch] text-[9vw] md:text-[4.4vw]">
                One idea. <span className="text-lime">Every detail.</span>
              </p>
            </div>
          </div>
          <figcaption className="mt-4 flex justify-between text-[0.8rem] text-ink/55">
            <span>From the first concept to the final cue — produced under one roof.</span>
            <span className="eyebrow hidden text-[0.6rem] md:inline">Real-time 3D</span>
          </figcaption>
        </figure>
      </div>

      <div className="overflow-hidden border-y border-ink/10 py-6 md:py-8" aria-label="Our disciplines">
        <div className="flex w-max [animation:marquee_38s_linear_infinite] hover:[animation-play-state:paused]">
          {[0, 1].map((dup) => (
            <ul key={dup} className="flex shrink-0 items-center" aria-hidden={dup === 1}>
              {DISCIPLINES.map((d) => (
                <li key={d} className="display flex items-center whitespace-nowrap text-4xl md:text-6xl">
                  <span className="px-6 md:px-10">{d}</span>
                  <span className="inline-block h-3 w-3 rounded-full bg-lime md:h-4 md:w-4" />
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </section>
  )
}
