import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import { isTouch, prefersReducedMotion } from '../lib/gsap'
import { LOGO_SRC } from '../lib/site'
import { setVenueStatus, venueInput, venueLoad, venueRun, venueStage } from '../lib/venue'

/**
 * Full-bleed host for the 3D venue (src/three/venue.ts). three.js loads lazily;
 * the scene renders only while the hero is on screen and the tab is visible.
 * Reduced motion: one settled still frame. No WebGL: a soft stage-light gradient.
 */
export default function Venue({ intensity }: { intensity: MutableRefObject<number> }) {
  const host = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = host.current
    if (!el) return
    const reduced = prefersReducedMotion()
    const mobile = isTouch() || window.innerWidth < 768
    let alive = true
    let raf = 0
    let onScreen = true
    let dispose: (() => void) | null = null
    const pointer = { x: 0, y: 0 }
    const target = { x: 0, y: 0 }
    const onMove = (e: PointerEvent) => {
      target.x = (e.clientX / window.innerWidth - 0.5) * 2
      target.y = -(e.clientY / window.innerHeight - 0.5) * 2
    }

    // (StrictMode mounts this twice in development: wait a tick, so only the mount that
    // stays builds the venue, rather than two built side by side doubling the wait)
    const go = window.setTimeout(() => import('../three/venue')
      .then(async ({ createVenue }) => {
        venueLoad.p = Math.max(venueLoad.p, 0.2)
        const venue = await createVenue({ mobile, logoUrl: LOGO_SRC })
        if (!alive) {
          venue.dispose()
          return
        }
        const { canvas } = venue
        canvas.setAttribute('aria-hidden', 'true')
        canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'
        el.appendChild(canvas)
        let sized = false
        /** where the canvas is drawn: its home, or the finale it is lent to */
        let at: HTMLElement = el
        const FINALE = { intro: 1, scroll: 0, drone: 1, home: 1, hq: 0 }
        const resize = () => {
          if (at !== el) return
          venue.resize(el.clientWidth || 1, el.clientHeight || 1)
          // the new size is applied on the next drawn frame; a reduced-motion still has no
          // loop, so redraw it here
          if (reduced && sized) venue.frame(11, 0, { intro: 1, scroll: 0 }, pointer)
          sized = true
        }
        resize()
        const ro = new ResizeObserver(resize)
        ro.observe(el)

        let last = performance.now()
        let time = 0
        /** move the canvas to where it is wanted (home, or lent to the finale) */
        const follow = () => {
          const want = venueStage.el ?? el
          if (want === at) return
          at = want
          want.appendChild(canvas)
          venue.resize(want.clientWidth || 1, want.clientHeight || 1)
        }
        const lent = () => venueStage.el !== null
        const frame = (now: number) => {
          // rAF timestamps can be slightly older than performance.now() — never step backwards
          const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
          last = now
          follow()
          if (lent()) {
            // the finale: the intro's last frame, live (the fireworks keep going)
            time += dt
            venue.frame(time, dt, { ...FINALE, fin: venueStage.k }, { x: 0, y: 0 })
            if (!document.hidden) raf = requestAnimationFrame(frame)
            return
          }
          if (venueRun.paused) {
            // hidden behind the intro cover: keep the loop alive but draw nothing
            raf = requestAnimationFrame(frame)
            return
          }
          time += dt
          pointer.x += (target.x - pointer.x) * 0.05
          pointer.y += (target.y - pointer.y) * 0.05
          venue.frame(time, dt, venueInput, pointer)
          if (onScreen && !document.hidden) raf = requestAnimationFrame(frame)
        }
        const still = () => {
          // reduced motion: one settled frame wherever it is shown
          follow()
          for (let i = 0; i < 90; i++) venue.frame(8 + i / 30, 1 / 30, lent() ? { ...FINALE, fin: venueStage.k } : { intro: 1, scroll: 0 }, pointer)
        }
        const play = () => {
          cancelAnimationFrame(raf)
          last = performance.now()
          if ((onScreen || lent()) && !document.hidden) raf = requestAnimationFrame(frame)
        }
        venueStage.wake = () => {
          follow()
          if (reduced) still()
          else play()
        }

        if (reduced) {
          // settle the show for a few simulated seconds, then hold one frame
          still()
        } else {
          venue.frame(0, 1 / 60, venueInput, pointer)
          play()
          if (!mobile) window.addEventListener('pointermove', onMove, { passive: true })
        }

        const io = new IntersectionObserver(([e]) => {
          onScreen = e.isIntersecting
          if (!reduced) play()
        })
        io.observe(el)
        const onVis = () => !reduced && play()
        document.addEventListener('visibilitychange', onVis)

        dispose = () => {
          cancelAnimationFrame(raf)
          venueStage.wake = undefined
          io.disconnect()
          ro.disconnect()
          document.removeEventListener('visibilitychange', onVis)
          window.removeEventListener('pointermove', onMove)
          venue.dispose()
          canvas.remove()
        }
        el.dataset.ready = '1'
        setVenueStatus('ready')
      })
      .catch(() => {
        if (!alive) return
        setFailed(true)
        setVenueStatus('failed')
      }), 0)

    return () => {
      alive = false
      window.clearTimeout(go)
      dispose?.()
    }
  }, [])

  return (
    <div ref={host} className="absolute inset-0 overflow-hidden" aria-hidden="true">
      {failed && (
        <div
          className="absolute inset-0"
          style={{
            opacity: 0.6 + intensity.current * 0.4,
            background:
              'radial-gradient(60% 50% at 70% 40%, rgba(185,243,106,0.18), transparent 70%), radial-gradient(50% 40% at 30% 60%, rgba(123,92,255,0.14), transparent 70%)',
          }}
        />
      )}
    </div>
  )
}
