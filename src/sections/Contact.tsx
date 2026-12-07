import { useEffect, useRef } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { gsap, prefersReducedMotion } from '../lib/gsap'
import { INSTAGRAM_URL } from '../lib/site'
import { useReveal } from '../lib/useReveal'
import Magnetic from '../components/Magnetic'

/**
 * Closing call to action. As the section scrolls in, the headline grows into
 * place and a lime horizon rises behind the CTA. The only action is
 * Instagram (no email / WhatsApp yet, by request).
 */
export default function Contact({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null)
  useReveal(root, [ready])

  useEffect(() => {
    if (!ready || prefersReducedMotion()) return
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '[data-cta-title]',
        { scale: 0.86, opacity: 0.3 },
        {
          scale: 1,
          opacity: 1,
          ease: 'none',
          scrollTrigger: { trigger: root.current, start: 'top 85%', end: 'top 15%', scrub: true },
        },
      )
      gsap.fromTo(
        '[data-horizon]',
        { yPercent: 60, scaleX: 0.6 },
        {
          yPercent: 0,
          scaleX: 1,
          ease: 'none',
          scrollTrigger: { trigger: root.current, start: 'top 70%', end: 'bottom bottom', scrub: true },
        },
      )
      gsap.to('[data-cta-ring]', { rotate: 360, duration: 18, ease: 'none', repeat: -1 })
    }, root)
    return () => ctx.revert()
  }, [ready])

  return (
    <section
      ref={root}
      id="contact"
      data-theme="dark"
      className="grain relative overflow-hidden bg-ink pb-24 pt-32 md:pb-32 md:pt-44"
      aria-labelledby="contact-title"
    >
      <div
        data-horizon
        data-beat
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-[45vw] left-1/2 h-[90vw] w-[140vw] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(185,243,106,0.22),rgba(185,243,106,0.04)_70%,transparent)]"
      />
      <div className="container-x relative">
        <p data-reveal className="eyebrow mb-12 flex items-center gap-3 text-mist">
          <span className="text-paper">(07)</span> Let's talk
        </p>
        <h2 id="contact-title" data-cta-title className="display origin-left text-[11vw] text-paper md:text-[6.8vw]">
          Have an idea?
          <br />
          <span className="text-lime">Let's make</span>
          <br />
          it happen.
        </h2>

        <div className="mt-16 flex flex-col items-start justify-between gap-14 md:mt-20 md:flex-row md:items-end">
          <p data-reveal className="max-w-sm text-lg leading-relaxed text-paper/70 md:text-xl">
            Every great collaboration starts with a conversation.
          </p>

          <Magnetic strength={0.4}>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Connect with us on Instagram (opens in a new tab)"
              data-cursor="hover"
              className="group relative grid h-44 w-44 place-items-center rounded-full bg-lime text-ink md:h-56 md:w-56"
            >
              <svg
                data-cta-ring
                viewBox="0 0 200 200"
                aria-hidden="true"
                className="absolute inset-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)]"
              >
                <defs>
                  <path id="cta-circle" d="M100,100 m-82,0 a82,82 0 1,1 164,0 a82,82 0 1,1 -164,0" />
                </defs>
                <text className="fill-ink font-sans text-[11px] font-semibold uppercase tracking-[0.32em]">
                  <textPath href="#cta-circle">Connect with us · Connect with us · Connect with us ·</textPath>
                </text>
              </svg>
              <span className="relative flex flex-col items-center gap-1 transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:scale-110">
                <ArrowUpRight size={34} strokeWidth={1.4} className="transition-transform duration-500 group-hover:rotate-45" />
                <span className="font-display text-sm font-bold uppercase tracking-tight">Connect with us</span>
              </span>
            </a>
          </Magnetic>
        </div>
      </div>
    </section>
  )
}
