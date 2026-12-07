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
 *   explore            0.93 → 1     rising out, the whole site
 *
 * Then the rest of the site plays out in the RAINLIFE MEDIA office next door (`office`):
 * the camera crosses the grounds to its glass front and walks it one room per section,
 * through a door between each, and ends on the roof terrace looking back at the show:
 *
 *   about 1 · expertise 2 · work 3 · ips 4 · events 5 · approach 6 · contact 7 → 7.6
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
        .to(q('[data-j-dim]'), { opacity: 0.72, duration: 0.04 }, 0.93)
        .to(q('[data-j-dim]'), { opacity: 0.88, duration: 0.02 }, 0.98)
      looks.set({}, {}, 1)

      // the camera eases after the scroll (Lenis already smooths the page itself)
      const toScroll = gsap.quickTo(venueInput, 'scroll', { duration: 0.9, ease: 'power3.out' })
      const toOffice = gsap.quickTo(venueInput, 'office', { duration: 1.1, ease: 'power3.out' })
      const dim = q('[data-j-dim]')[0] as HTMLElement | undefined
      const tick = () => {
        looks.progress(venueInput.scroll)
        const o = venueInput.office
        if (o > 0.001 && dim) {
          // in the office: darker while a section is read, lighter walking between rooms
          const f = o - Math.floor(o)
          const door = o >= 1 && o < 7 ? Math.sin(Math.PI * Math.min(1, Math.max(0, (f - 0.6) / 0.4))) : 0
          const room = o < 1 ? 0.88 - 0.38 * o * o * (3 - 2 * o) : 0.5 - 0.22 * door
          dim.style.opacity = String(room)
        }
      }
      gsap.ticker.add(tick)

      /** where the show hands over to the office: "Step inside" scrolled to its end */
      const top = (id: string) => {
        const n = document.getElementById(id)
        return n ? n.getBoundingClientRect().top + window.scrollY : 0
      }
      const ROOMS = ['about', 'expertise', 'work', 'ips', 'events', 'approach', 'contact']
      let handOver = 0
      let officePts: [number, number][] = []
      const measure = (self: ScrollTrigger) => {
        const vh = window.innerHeight
        const gal = ScrollTrigger.getById('gallery-span')
        handOver = Math.max(top('about') - vh, gal ? gal.end + 1 : 0)
        const pts: [number, number][] = [[handOver, 0]]
        const push = (y: number, v: number) => pts.push([Math.max(y, pts[pts.length - 1][0] + 1), v])
        ROOMS.forEach((id, i) => {
          const t = top(id)
          push(t, 1 + i)
          if (i < ROOMS.length - 1) {
            const next = top(ROOMS[i + 1])
            push(next - vh, 1.6 + i)
            push(next - vh * 0.1, 1.98 + i)
          }
        })
        push(self.end, 7.6)
        officePts = pts
      }
      const officeAt = (y: number) => {
        const pts = officePts
        if (!pts.length || y <= pts[0][0]) return 0
        for (let i = 0; i < pts.length - 1; i++) {
          const [y0, v0] = pts[i]
          const [y1, v1] = pts[i + 1]
          if (y <= y1) return v0 + ((y - y0) / (y1 - y0)) * (v1 - v0)
        }
        return pts[pts.length - 1][1]
      }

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
              [handOver || self.end, 1],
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
          const y = self.scroll()
          const j = journeyAt(y, self)
          intensity.current = j
          toScroll(j)
          toOffice(officeAt(y))
        },
        onRefresh: (self) => {
          measure(self)
          const y = self.scroll()
          toScroll(journeyAt(y, self))
          toOffice(officeAt(y))
        },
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
      <div className="relative z-10">{children}</div>
    </div>
  )
}
