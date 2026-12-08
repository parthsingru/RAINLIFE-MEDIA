import { useEffect, useRef, type ReactNode } from 'react'
import { gsap, ScrollTrigger } from '../lib/gsap'
import { venueInput } from '../lib/venue'
import Venue from './Venue'

/**
 * The home page as one 3D scroll journey. The live venue sits in a sticky layer behind
 * every home section (hero, manifesto, explore), and the page's scroll flies its camera
 * through the show: from the aerial shot the intro closes on, down over the crowd, in
 * among the people, up to the DJ and the LED rig, along the flame line, then up and out
 * over the whole grounds. Each chapter lines up with the copy on top of it:
 *
 *   hero headline      0      the intro's last frame (same aerial, fireworks)
 *   hero statement     ~0.12  diving in over the crowd
 *   manifesto 1–3      0.32 → 0.76  crowd · DJ + LED rig · flames
 *   gallery            0.84 → 0.93  flown screens rise out of the crowd, camera circles
 *   the dive           0.93 → 1     up over the grounds, then down to the RAINLIFE MEDIA
 *                                   building, then walks on into its plaza along the HQ walk's own path (HqWalk)
 *
 * Shades on the layer keep the copy readable and follow the same journey values.
 */
export default function HomeJourney({ ready, children }: { ready: boolean; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const intensity = useRef(0)

  useEffect(() => {
    if (!ready) return
    const el = root.current
    if (!el) return
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(el)
      // shades as a timeline whose progress is the journey value
      const looks = gsap
        .timeline({ paused: true, defaults: { ease: 'none' } })
        .fromTo(q('[data-j-shade]'), { opacity: 1 }, { opacity: 0.55, duration: 0.3 }, 0)
        .to(q('[data-j-shade]'), { opacity: 0, duration: 0.1 }, 0.3)
        .fromTo(q('[data-j-dim]'), { opacity: 0 }, { opacity: 0.32, duration: 0.08 }, 0.04)
        .to(q('[data-j-dim]'), { opacity: 0.12, duration: 0.08 }, 0.22)
        .to(q('[data-j-dim]'), { opacity: 0.42, duration: 0.06 }, 0.3)
        .to(q('[data-j-dim]'), { opacity: 0.1, duration: 0.06 }, 0.76)
        .to(q('[data-j-dim]'), { opacity: 0.0, duration: 0.04 }, 0.93)
      looks.set({}, {}, 1)

      // the camera eases after the scroll (Lenis already smooths the page itself)
      const toScroll = gsap.quickTo(venueInput, 'scroll', { duration: 0.9, ease: 'power3.out' })
      // (only when the journey has moved: setting a timeline's progress restyles its elements)
      let shownAt = -1
      const tick = () => {
        const v = Math.round(venueInput.scroll * 10000) / 10000
        if (v === shownAt) return
        shownAt = v
        looks.progress(v)
      }
      gsap.ticker.add(tick)

      /** scroll position → journey value, anchored on the manifesto's pinned stretch */
      const journeyAt = (y: number, self: ScrollTrigger) => {
        const pin = ScrollTrigger.getById('manifesto-pin')
        const gal = ScrollTrigger.getById('gallery-span')
        const pts: [number, number][] = pin
          ? [
              [self.start, 0],
              [pin.start, 0.32],
              [pin.end, 0.76],
              ...(gal
                ? ([
                    [gal.start, 0.84],
                    [gal.end, 0.93],
                  ] as [number, number][])
                : []),
              // after the gallery the drone climbs, then dives to the HQ in the last screen
              [self.end - window.innerHeight, 1], // landed on the HQ's first frame as it fades in
              [self.end, 1],
            ]
          : [
              [self.start, 0],
              [self.end, 1],
            ]
        if (y <= pts[0][0]) return 0
        for (let i = 0; i < pts.length - 1; i++) {
          const [y0, j0] = pts[i]
          const [y1, j1] = pts[i + 1]
          if (y <= y1) return y1 > y0 ? j0 + ((y - y0) / (y1 - y0)) * (j1 - j0) : j1
        }
        return 1
      }
      // the gallery chapter's span, for the anchors above
      ScrollTrigger.create({ id: 'gallery-span', trigger: '#gallery', start: 'top top', end: 'bottom bottom', refreshPriority: -1 })
      ScrollTrigger.create({
        trigger: el,
        start: 'top top',
        end: 'bottom bottom',
        // measure after the manifesto's pin has added its spacing
        refreshPriority: -1,
        onUpdate: (self) => {
          const j = journeyAt(self.scroll(), self)
          intensity.current = j
          toScroll(j)
        },
        onRefresh: (self) => toScroll(journeyAt(self.scroll(), self)),
      })
      return () => gsap.ticker.remove(tick)
    }, el)
    return () => ctx.revert()
  }, [ready])

  return (
    <div ref={root} id="journey" className="relative bg-ink">
      {/* the venue: sticky for the whole home page, behind every section */}
      <div className="grain pointer-events-none sticky top-0 z-0 -mb-[100svh] h-[100svh] overflow-hidden">
        <Venue intensity={intensity} />
        {/* legibility: left shade for the headline, vignette, a dim that follows the copy */}
        <div
          data-j-shade
          className="absolute inset-0 bg-gradient-to-r from-ink/75 via-ink/25 to-transparent max-md:bg-gradient-to-t max-md:from-ink/85 max-md:via-ink/30"
        />
        <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_40%,transparent_45%,rgba(8,8,8,0.8)_100%)]" />
        <div data-j-dim className="absolute inset-0 bg-ink opacity-0" />
      </div>
      <div className="relative z-10">
        {children}
        {/* room for the dive to the HQ (no copy over it) */}
        <div aria-hidden="true" className="h-[200svh]" />
      </div>
    </div>
  )
}
