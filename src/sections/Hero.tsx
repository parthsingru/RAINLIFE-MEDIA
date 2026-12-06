import { useEffect, useRef } from 'react'
import { ArrowDown } from 'lucide-react'
import InstagramIcon from '../components/InstagramIcon'
import { gsap, ScrollTrigger, useIsoLayoutEffect, prefersReducedMotion } from '../lib/gsap'
import { useFrameSequence } from '../lib/useFrameSequence'
import { INSTAGRAM_URL } from '../lib/site'
import { scrollToTarget } from '../lib/scroll'
import Venue from '../components/Venue'
import { venueInput } from '../lib/venue'

// one statement, revealed phrase by phrase as you scroll over the crowd
const STATEMENT = [
  { text: 'Every idea', lime: false },
  { text: 'deserves a stage.', lime: true },
  { text: 'We turn it into', lime: false },
  { text: 'a night they never forget.', lime: true },
] as const

/**
 * Pinned cinematic hero. The stage stays fixed for ~2.4 screens while scroll
 * drives: headline exit → one phrase-by-phrase statement → hand-off to the About
 * section. Behind it runs the live 3D venue the intro walked you into; scroll
 * cranes the camera up over the crowd. A film in frames/hero replaces it if present.
 */
export default function Hero({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const film = useRef<HTMLCanvasElement>(null)
  const intensity = useRef(0)
  const seq = useFrameSequence('hero')

  // headline entrance once the intro curtain lifts
  useIsoLayoutEffect(() => {
    const q = gsap.utils.selector(root)
    gsap.set(q('[data-hero-line]'), { yPercent: 110 })
    gsap.set(q('[data-hero-fade]'), { opacity: 0, y: 18 })
  }, [])

  useEffect(() => {
    if (!ready) return
    const q = gsap.utils.selector(root)
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } })
    tl.to(q('[data-hero-line]'), { yPercent: 0, duration: 1.5, stagger: 0.12 })
      .to(q('[data-hero-fade]'), { opacity: 1, y: 0, duration: 1.1, stagger: 0.08 }, '-=1.0')
    return () => {
      tl.kill()
    }
  }, [ready])

  // scroll choreography
  useEffect(() => {
    if (!ready) return
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root)
      const reduced = prefersReducedMotion()
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: root.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: reduced ? true : 0.8,
          onUpdate: (self) => {
            intensity.current = self.progress
            venueInput.scroll = self.progress
            if (seq.available) seq.draw(film.current, self.progress)
          },
        },
      })
      tl.to(q('[data-hero-title]'), { yPercent: -18, scale: 0.92, opacity: 0, duration: 0.34 }, 0)
        .to(q('[data-hero-meta]'), { opacity: 0, y: -30, duration: 0.2 }, 0)
        // dim the show slightly behind the story captions
        .to(q('[data-hero-dim]'), { opacity: 0.45, duration: 0.3 }, 0.3)

      tl.fromTo(q('[data-statement-kicker]'), { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.06 }, 0.36)
        .fromTo(q('[data-statement-glow]'), { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.3 }, 0.36)
      q('[data-statement-line]').forEach((el, i) => {
        tl.fromTo(
          el,
          { yPercent: 105, opacity: 0, rotate: 2 },
          { yPercent: 0, opacity: 1, rotate: 0, duration: 0.09, ease: 'power3.out' },
          0.4 + i * 0.11,
        )
      })
      tl.fromTo(q('[data-statement-rule]'), { scaleX: 0 }, { scaleX: 1, duration: 0.5 }, 0.4)
      // keep the timeline's length at exactly 1 so caption timings map to scroll progress
      tl.set({}, {}, 1)
    }, root)
    ScrollTrigger.refresh()
    return () => ctx.revert()
  }, [ready, seq.available, seq])

  // draw the first film frame as soon as frames arrive
  useEffect(() => {
    if (seq.available) seq.draw(film.current, 0)
  }, [seq.available, seq])

  return (
    <section ref={root} id="top" data-theme="dark" className="relative h-[200vh] bg-ink" aria-label="Introduction">
      <div ref={stage} className="sticky top-0 h-[100svh] overflow-hidden">
        <div data-hero-bg className="grain absolute inset-0">
          {seq.available ? (
            <canvas ref={film} aria-hidden="true" className="h-full w-full" />
          ) : (
            <Venue intensity={intensity} />
          )}
          {/* legibility: left-side shade for the headline, vignette, bottom fade */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink/75 via-ink/25 to-transparent max-md:bg-gradient-to-t max-md:from-ink/85 max-md:via-ink/30" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_40%,transparent_45%,rgba(8,8,8,0.8)_100%)]" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink to-transparent" />
          <div data-hero-dim className="pointer-events-none absolute inset-0 bg-ink opacity-0" />
        </div>

        <div data-hero-title className="container-x relative flex h-full flex-col justify-center">
          <p data-hero-fade className="eyebrow mb-6 flex items-center gap-3 text-mist md:mb-8">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-lime" />
            Rainlife Media — Creative media agency
          </p>
          <h1 className="display text-[15.5vw] text-paper md:text-[11.2vw]">
            <span className="line-mask">
              <span data-hero-line className="line-inner">We make ideas</span>
            </span>{' '}
            <span className="line-mask">
              <span data-hero-line className="line-inner">
                move <em className="font-display not-italic text-lime">people.</em>
              </span>
            </span>
          </h1>
          <div className="mt-8 grid gap-8 md:mt-12 md:grid-cols-12">
            <p data-hero-fade className="max-w-md text-base leading-relaxed text-paper/75 md:col-span-5 md:col-start-8 md:text-lg">
              We bring brands, people and culture together through creative thinking, meaningful experiences and powerful
              storytelling.
            </p>
          </div>
        </div>

        <div
          data-hero-meta
          className="container-x absolute inset-x-0 bottom-0 flex items-end justify-between pb-7 text-paper/70 md:pb-9"
        >
          <button
            data-hero-fade
            type="button"
            onClick={() => scrollToTarget('#about')}
            className="group flex items-center gap-4 text-left"
            aria-label="Scroll to explore"
            data-cursor="hover"
          >
            <span className="relative block h-12 w-px overflow-hidden bg-paper/15">
              <span className="absolute inset-0 bg-lime [animation:scroll-cue_2.2s_var(--ease-out-expo)_infinite]" />
            </span>
            <span className="eyebrow flex items-center gap-2 transition-colors group-hover:text-lime">
              Scroll to explore <ArrowDown size={13} />
            </span>
          </button>
          <a
            data-hero-fade
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="eyebrow flex items-center gap-2 transition-colors hover:text-lime"
            data-cursor="hover"
          >
            <InstagramIcon size={14} strokeWidth={1.6} /> @rainlifemedia
          </a>
        </div>

        <div className="container-x pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2">
          <div
            data-statement-glow
            data-beat
            className="absolute -left-[10%] top-1/2 h-[80vmin] w-[80vmin] -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(185,243,106,0.16)_0%,rgba(185,243,106,0.05)_40%,transparent_70%)] opacity-0"
          />
          <p data-statement-kicker className="eyebrow relative mb-6 flex items-center gap-3 text-lime opacity-0">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-lime" />
            </span>
            Live — Rainlife Media after dark
          </p>
          <p className="display relative max-w-[18ch] text-[10vw] text-paper md:text-[5.6vw]">
            <span className="sr-only">{STATEMENT.map((l) => l.text).join(' ')}</span>
            {STATEMENT.map((l, i) => (
              <span key={i} aria-hidden="true" className="line-mask">
                <span data-statement-line className={`line-inner origin-left opacity-0 ${l.lime ? 'text-lime' : ''}`}>
                  {l.text}
                </span>
              </span>
            ))}
          </p>
          <div className="relative mt-8 h-px w-full max-w-xl bg-paper/15">
            <div data-statement-rule className="h-full origin-left scale-x-0 bg-lime" />
          </div>
        </div>
      </div>
    </section>
  )
}
