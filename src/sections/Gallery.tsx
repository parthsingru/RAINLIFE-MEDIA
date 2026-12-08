import { useEffect, useRef } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { ScrollTrigger } from '../lib/gsap'
import { pageHref } from '../lib/router'

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

/**
 * Gallery chapter of the home journey. The 3D venue behind it flies six screens up out
 * of the crowd (src/three/gallery.ts) while this caption holds over them.
 * The screens are labelled placeholders until real project media is supplied.
 *
 * Coming out of the manifesto nothing slides: over the screen of scroll between them the
 * manifesto holds still and fades away while this caption fades up in its place, so the 3D
 * show behind reads as one continuous shot rather than a page scrolling past.
 */
export default function Gallery({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null)
  const stick = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const sec = root.current
    const st = stick.current
    if (!ready || !sec || !st) return
    const man = document.getElementById('manifesto')
    const items = Array.from(st.querySelectorAll<HTMLElement>('[data-xfade]'))
    let last = -1
    const apply = (p: number) => {
      p = Math.round(p * 1000) / 1000
      if (p === last) return
      last = p
      const vh = window.innerHeight
      // hold the caption at the top of the screen while its section scrolls up to it
      st.style.transform = p < 1 ? `translate3d(0,${(-(1 - p) * vh).toFixed(1)}px,0)` : ''
      st.style.opacity = String(smooth((p - 0.3) / 0.45))
      items.forEach((el, i) => {
        const f = smooth((p - 0.35 - i * 0.06) / 0.4)
        el.style.opacity = String(f)
        el.style.transform = f < 1 ? `translate3d(0,${((1 - f) * 18).toFixed(1)}px,0)` : ''
      })
      // and the manifesto stays where it was and fades (only once its pin has let go: a
      // transform on it while pinned would break the pin)
      if (man) {
        man.style.transform = p > 0.001 && p < 1 ? `translate3d(0,${(p * vh).toFixed(1)}px,0)` : ''
        man.style.opacity = p >= 1 ? '0' : String(1 - smooth(p / 0.45))
      }
    }
    const trig = ScrollTrigger.create({
      trigger: sec,
      start: 'top bottom',
      end: 'top top',
      onUpdate: (s) => apply(s.progress),
      onRefresh: (s) => apply(s.progress),
    })
    apply(trig.progress)
    return () => {
      trig.kill()
      st.style.transform = st.style.opacity = ''
      items.forEach((el) => (el.style.transform = el.style.opacity = ''))
      if (man) man.style.transform = man.style.opacity = ''
    }
  }, [ready])
  return (
    <section ref={root} id="gallery" data-theme="dark" className="relative h-[180vh] text-paper" aria-labelledby="gallery-title">
      {/* a slim caption along the top, over the sky: the screens below stay clear */}
      <div ref={stick} className="sticky top-0 h-[100svh] will-change-transform" style={{ opacity: 0 }}>
        {/* the caption's shade over the sky: it fades in with the caption, no edge to slide past */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[34svh] bg-gradient-to-b from-ink/70 via-ink/30 to-transparent" />
        <div className="container-x relative flex flex-wrap items-end justify-between gap-x-8 gap-y-3 pt-24 md:pt-28">
          <div>
            <p data-xfade className="eyebrow mb-2 flex items-center gap-3 text-mist">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-lime" /> On the big screens
            </p>
            <h2 id="gallery-title" data-xfade className="display text-[7vw] leading-none md:text-[2.3vw]">
              Our work, <span className="text-lime">in lights.</span>
            </h2>
          </div>
          <div className="flex flex-col items-start gap-2 md:items-end">
            <p data-xfade className="text-xs text-paper/55 md:text-sm">Labelled placeholders until our project media is ready.</p>
            <a
              data-xfade
              href={pageHref('work')}
              data-cursor="hover"
              className="eyebrow inline-flex items-center gap-2 text-paper transition-colors hover:text-lime"
            >
              See our work <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
