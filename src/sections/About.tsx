import { useEffect, useRef } from 'react'
import { gsap, prefersReducedMotion } from '../lib/gsap'
import { useReveal } from '../lib/useReveal'
import Words from '../components/Words'
import ThreeStage from '../components/ThreeStage'
import PulseField from '../components/PulseField'
import ShowClip from '../components/ShowClip'
import { INSTAGRAM_URL } from '../lib/site'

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
 * Dark "Who we are" section in the site's black + lime palette. While the block is
 * pinned, scroll "reads" the headline (words light up, the last phrase turns lime)
 * over a rippling sound-wave dot field; a lime rule fills underneath and a badge
 * spins in the corner. Intro copy, the 3D stage and a two-way disciplines marquee follow.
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
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: '[data-about-pin]',
          // pin as soon as the headline is centred — no empty screen before it
          start: 'center center',
          end: '+=110%',
          scrub: 0.6,
          pin: true,
          anticipatePin: 1,
        },
      })
      tl.fromTo(words, { opacity: 0.12, y: 14 }, { opacity: 1, y: 0, stagger: 0.1, duration: 0.4 }, 0)
        // "how we think." lands in lime
        .to(Array.from(words).slice(-3), { color: '#b9f36a', stagger: 0.08, duration: 0.25 }, '>-0.1')
        .fromTo('[data-about-rule]', { scaleX: 0 }, { scaleX: 1, duration: tl.duration() }, 0)
        .fromTo('[data-about-field]', { opacity: 0.35, scale: 1.08 }, { opacity: 1, scale: 1, duration: tl.duration() }, 0)
    }, root)
    return () => ctx.revert()
  }, [ready])

  return (
    <section ref={root} id="about" data-theme="dark" className="relative overflow-hidden bg-ink text-paper" aria-labelledby="about-title">
      <div data-about-pin className="relative min-h-[100svh] overflow-hidden">
        <div data-about-field className="absolute inset-0">
          <PulseField className="h-full w-full" />
          {/* soft lime glows drifting behind the type */}
          <div data-beat className="pointer-events-none absolute -left-[10%] top-[15%] h-[45vmax] w-[45vmax] rounded-full bg-[radial-gradient(circle,rgba(185,243,106,0.160)_0%,rgba(185,243,106,0.050)_35%,transparent_68%)] [animation:glow-pulse_9s_ease-in-out_infinite]" />
          <div data-beat className="pointer-events-none absolute -bottom-[20%] right-[5%] h-[38vmax] w-[38vmax] rounded-full bg-[radial-gradient(circle,rgba(185,243,106,0.112)_0%,rgba(185,243,106,0.035)_35%,transparent_68%)] [animation:glow-pulse_12s_ease-in-out_infinite_reverse]" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_70%_at_30%_50%,rgba(8,8,8,0.7)_0%,rgba(8,8,8,0.2)_60%,rgba(8,8,8,0.5)_100%)]" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-ink to-transparent" />
        </div>

        {/* spinning badge */}
        <div className="pointer-events-none absolute right-[clamp(1.25rem,4vw,3.5rem)] top-24 hidden h-36 w-36 md:block lg:h-44 lg:w-44" aria-hidden="true">
          <svg viewBox="0 0 200 200" className="h-full w-full [animation:spin-slow_22s_linear_infinite]">
            <defs>
              <path id="about-ring" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" />
            </defs>
            {/* textLength spreads the phrase evenly over the whole circle (2π·78 ≈ 490), so its end never runs into its start */}
            <text className="fill-paper/70" style={{ fontSize: 12.5, fontWeight: 600 }}>
              <textPath href="#about-ring" textLength="486" lengthAdjust="spacing">
                RAINLIFE MEDIA • IDEAS IN MOTION • ONE ROOF •
              </textPath>
            </text>
          </svg>
          <span className="absolute inset-0 m-auto h-4 w-4 rounded-full bg-lime shadow-[0_0_30px_8px_rgba(185,243,106,0.45)]" />
        </div>

        <div className="container-x relative flex min-h-[100svh] flex-col justify-center pb-20 pt-24 md:pb-24 md:pt-32">
          <p className="eyebrow mb-10 flex items-center gap-3 text-paper/50">
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-lime" />
            <span className="text-lime">(01)</span> Who we are
          </p>
          <h2 id="about-title" ref={headline} className="display max-w-[16ch] text-[11.5vw] md:text-[7.6vw]">
            <Words text="Creativity isn't just what we do. It's how we think." />
          </h2>
          <div className="mt-10 h-px w-full max-w-3xl bg-paper/10 md:mt-14">
            <div data-about-rule className="h-full origin-left bg-lime" />
          </div>
        </div>
      </div>

      <div className="container-x grid gap-12 pb-28 md:grid-cols-12 md:pb-40">
        <div className="md:col-span-4">
          <p data-reveal className="eyebrow text-lime/80">
            A multidisciplinary creative partner
          </p>
        </div>
        <div className="md:col-span-7 md:col-start-6">
          <p data-reveal className="font-display text-2xl font-semibold leading-[1.25] tracking-[-0.02em] md:text-[2.4rem]">
            RAINLIFE MEDIA is a creative media agency that brings brands, people and culture together.
          </p>
          <p data-reveal data-delay="0.1" className="mt-8 max-w-xl text-base leading-relaxed text-paper/65 md:text-lg">
            We connect strategy, content and experiences under one roof — from the first idea to the final detail of
            execution. One partner for the moments people attend, the stories they watch and the conversations they
            share.
          </p>
        </div>
      </div>

      <div className="container-x pb-20 md:pb-32">
        <figure className="relative">
          <div data-reveal-mask className="relative aspect-[4/5] overflow-hidden rounded-sm bg-ink-2 ring-1 ring-lime/15 sm:aspect-[16/10] md:aspect-[21/9]">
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
          <figcaption className="mt-4 flex justify-between text-[0.8rem] text-paper/50">
            <span>From the first concept to the final cue — produced under one roof.</span>
            <span className="eyebrow hidden text-[0.6rem] md:inline">Real-time 3D</span>
          </figcaption>
        </figure>

        {/* Ideas in motion, for real: a clip from a RAINLIFE MEDIA night (Talam, with Raasta Nagpur) */}
        <div className="mt-16 grid items-center gap-10 md:mt-24 md:grid-cols-12 md:gap-8">
          <div className="md:col-span-4">
            <p data-reveal className="eyebrow flex items-center gap-3 text-lime/80">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime opacity-70" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-lime" />
              </span>
              Ideas in motion — live
            </p>
            <p data-reveal data-delay="0.08" className="display mt-6 max-w-[11ch] text-5xl md:text-[4.4vw]">
              Fresh from <span className="text-lime">the floor.</span>
            </p>
            <p data-reveal data-delay="0.12" className="mt-6 max-w-sm leading-relaxed text-paper/60">
              Moments from our nights and our own festivals, as they happen.
            </p>
            <a
              data-reveal
              data-delay="0.16"
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-cursor="hover"
              className="mt-8 inline-flex items-center gap-2.5 rounded-full border border-paper/20 px-5 py-3 text-sm font-medium transition-colors duration-300 hover:border-lime hover:bg-lime hover:text-ink"
            >
              Follow @rainlifemedia
              <span className="sr-only">(opens Instagram in a new tab)</span>
            </a>
          </div>
          {[
            {
              file: 'talam-dj',
              label: 'Talam at Raasta Nagpur: a DJ performing behind the decks',
              caption: 'Talam at Raasta Nagpur, with @raastanagpur',
            },
            {
              file: 'winteryard-santa',
              label: 'Winter Yard Festival teaser: Santa is coming to Nagpur, 26 and 27 December',
              caption: 'Winter Yard Festival, Santa is coming, 26 & 27 Dec',
            },
          ].map((c, i) => (
            <figure key={c.file} id={c.file === 'winteryard-santa' ? 'winteryard' : undefined} data-reveal data-delay={String(0.1 + i * 0.12)} className={`md:col-span-4 ${i === 1 ? 'md:mt-28' : ''}`}>
              <ShowClip
                src={`${import.meta.env.BASE_URL}img/ideas/${c.file}.mp4`}
                poster={`${import.meta.env.BASE_URL}img/ideas/${c.file}-poster.webp`}
                label={c.label}
                ratio={c.file === 'talam-dj' ? 'aspect-[720/902]' : 'aspect-[9/16]'}
              />
              <figcaption className="mt-4 flex items-center gap-2 text-[0.8rem] text-paper/55">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-lime" />
                {c.caption}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>

      <div className="overflow-hidden border-y border-paper/10 py-6 md:py-8" aria-label="Our disciplines">
        {[0, 1].map((row) => (
          <div
            key={row}
            aria-hidden={row === 1}
            className={`flex w-max hover:[animation-play-state:paused] ${row === 0 ? '[animation:marquee_38s_linear_infinite]' : 'mt-3 [animation:marquee-rev_46s_linear_infinite] md:mt-5'}`}
          >
            {[0, 1].map((dup) => (
              <ul key={dup} className="flex shrink-0 items-center" aria-hidden={dup === 1 || row === 1}>
                {DISCIPLINES.map((d, i) => (
                  <li key={d} className="display flex items-center whitespace-nowrap text-4xl md:text-6xl">
                    <span className={`px-6 md:px-10 ${(i + row) % 2 ? 'text-outline' : 'text-paper'}`}>{d}</span>
                    <span className="inline-block h-3 w-3 rounded-full bg-lime shadow-[0_0_18px_rgba(185,243,106,0.6)] md:h-4 md:w-4" />
                  </li>
                ))}
              </ul>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}
