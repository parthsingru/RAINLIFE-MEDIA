import { useEffect, useRef, useState, type ReactNode } from 'react'
import { gsap, isTouch, prefersReducedMotion, ScrollTrigger } from '../lib/gsap'
import { scrollToTarget } from '../lib/scroll'
import { venueInput, whenVenue } from '../lib/venue'

/**
 * The RAINLIFE MEDIA HQ walk: from "Step inside" to the end of the site, the sections
 * scroll over a sticky 3D office (src/three/hq.ts), one room per section. Scrolling into a
 * section brings you to its room's door; reading it drifts you in; the gap before the
 * next section walks you through the next door. A rail on the right names the rooms.
 *
 * The scene loads lazily as you approach it and only draws while it is on screen.
 * Reduced motion: the camera jumps room to room instead of walking. No WebGL: a gradient.
 */
const ROOMS = [
  { id: 'step-inside', name: 'Entrance' },
  { id: 'about', name: 'Lobby' },
  { id: 'expertise', name: 'Studio' },
  { id: 'work', name: 'Screening room' },
  { id: 'ips', name: 'IP hall' },
  { id: 'events', name: 'Events room' },
  { id: 'approach', name: 'Workshop' },
  { id: 'contact', name: 'Brand room' },
]
const hq = { k: 0 }

export default function HqWalk({ ready, children }: { ready: boolean; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const [active, setActive] = useState(0)

  /* scroll → camera value, the dim, the rail */
  useEffect(() => {
    if (!ready) return
    const el = root.current
    if (!el) return
    const reduced = prefersReducedMotion()
    const dim = el.querySelector<HTMLElement>('[data-hq-dim]')
    const bar = el.querySelector<HTMLElement>('[data-hq-bar]')
    const ctx = gsap.context(() => {
      const toK = gsap.quickTo(hq, 'k', { duration: reduced ? 0.01 : 1.0, ease: 'power3.out' })
      let pts: [number, number][] = []
      const top = (id: string) => {
        const n = document.getElementById(id)
        return n ? n.getBoundingClientRect().top + window.scrollY : 0
      }
      const measure = (self: ScrollTrigger) => {
        const vh = window.innerHeight
        // from the drone's last frame, one continuous walk: across the plaza (still drawn by
        // the festival grounds, then handed to the HQ scene mid-step), in through the doors
        const p: [number, number][] = [[el.getBoundingClientRect().top + window.scrollY, 0]]
        const push = (y: number, v: number) => p.push([Math.max(y, p[p.length - 1][0] + 1), v])
        push(top(ROOMS[0].id) - vh * 0.3, 0.3)
        ROOMS.forEach((r, i) => {
          if (i > 0) push(top(r.id), i)
          if (i < ROOMS.length - 1) {
            const next = top(ROOMS[i + 1].id)
            push(next - vh, i + 0.45)
            push(next - vh * 0.1, i + 0.98)
          }
        })
        push(self.end, 7.5)
        pts = p
      }
      const kAt = (y: number) => {
        if (!pts.length || y <= pts[0][0]) return 0
        for (let i = 0; i < pts.length - 1; i++) {
          const [y0, v0] = pts[i]
          const [y1, v1] = pts[i + 1]
          if (y <= y1) return v0 + ((y - y0) / (y1 - y0)) * (v1 - v0)
        }
        return pts[pts.length - 1][1]
      }
      const apply = (y: number) => {
        const k = kAt(y)
        toK(reduced ? Math.round(k) : k)
      }
      ScrollTrigger.create({
        trigger: el,
        start: 'top bottom',
        end: 'bottom bottom',
        refreshPriority: -1,
        onUpdate: (self) => apply(self.scroll()),
        onRefresh: (self) => {
          measure(self)
          apply(self.scroll())
        },
      })
      // the hand-over: both scenes stand at the same camera here, so it's a change of
      // light, not a cut (done before the festival grounds' layer scrolls away)
      const layers = Array.from(el.querySelectorAll<HTMLElement>('[data-hq-layer]'))
      let shown = -1
      let focus = -1
      const lens = host.current
      const blurMax = isTouch() || window.innerWidth < 768 ? 2.5 : 5
      let last = -1
      const tick = () => {
        const k = hq.k
        venueInput.hq = Math.min(k, 0.4)
        const x = Math.min(1, Math.max(0, (k - 0.08) / 0.08))
        const o = Math.round(x * x * (3 - 2 * x) * 1000) / 1000
        if (o !== shown) {
          shown = o
          layers.forEach((l) => (l.style.opacity = String(o)))
        }
        // one picture, two depths: while a section is read the room falls back into soft
        // focus and shade behind the copy; walking through a door it pulls sharp again.
        // (The plaza walk-in, before the first copy, stays sharp.)
        const f = k - Math.floor(k)
        const door = k < 7 ? Math.sin(Math.PI * Math.min(1, Math.max(0, (f - 0.55) / 0.45))) : 0
        const reading = (1 - door) * Math.min(1, Math.max(0, (k - 0.25) / 0.35))
        const r = Math.round(reading * 20) / 20
        if (r !== focus) {
          focus = r
          if (dim) dim.style.opacity = String(0.1 + 0.26 * r)
          if (lens && !reduced) lens.style.filter = r > 0 ? `blur(${(r * blurMax).toFixed(2)}px) saturate(${(1 - 0.15 * r).toFixed(2)})` : ''
        }
        if (bar) bar.style.transform = `scaleY(${Math.min(1, k / 7.5)})`
        const a = Math.min(7, Math.round(k))
        if (a !== last) {
          last = a
          setActive(a)
        }
      }
      gsap.ticker.add(tick)
      return () => gsap.ticker.remove(tick)
    }, el)
    return () => ctx.revert()
  }, [ready])

  /* the 3D office: load as it nears, draw while on screen */
  useEffect(() => {
    const el = host.current
    const wrap = root.current
    if (!el || !wrap) return
    const mobile = isTouch() || window.innerWidth < 768
    let alive = true
    let started = false
    let dispose: (() => void) | null = null
    const pointer = { x: 0, y: 0 }
    const target = { x: 0, y: 0 }
    const onMove = (e: PointerEvent) => {
      target.x = (e.clientX / window.innerWidth - 0.5) * 2
      target.y = -(e.clientY / window.innerHeight - 0.5) * 2
    }
    const start = () => {
      if (started || !alive) return
      started = true
      if (import.meta.env.DEV) Object.assign(window, { __hqStarted: (((window as unknown as { __hqStarted?: number }).__hqStarted ?? 0) + 1) })
      import('../three/hq')
        .then(async ({ createHq }) => {
          const scene = await createHq({ mobile, base: import.meta.env.BASE_URL })
          if (!alive) return scene.dispose()
          const { canvas } = scene
          canvas.setAttribute('aria-hidden', 'true')
          canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity 1.2s ease'
          el.appendChild(canvas)
          const resize = () => scene.resize(el.clientWidth || 1, el.clientHeight || 1)
          resize()
          const ro = new ResizeObserver(resize)
          ro.observe(el)
          let raf = 0
          let onScreen = false
          let last = performance.now()
          let time = 0
          const frame = (now: number) => {
            const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
            last = now
            time += dt
            pointer.x += (target.x - pointer.x) * 0.05
            pointer.y += (target.y - pointer.y) * 0.05
            scene.frame(time, dt, hq.k, pointer)
            if (onScreen && !document.hidden) raf = requestAnimationFrame(frame)
          }
          const play = () => {
            cancelAnimationFrame(raf)
            last = performance.now()
            if (onScreen && !document.hidden) raf = requestAnimationFrame(frame)
          }
          scene.frame(0, 1 / 60, hq.k, pointer)
          requestAnimationFrame(() => (canvas.style.opacity = '1'))
          const io = new IntersectionObserver(([e]) => {
            onScreen = e.isIntersecting
            play()
          })
          io.observe(el)
          const onVis = () => play()
          document.addEventListener('visibilitychange', onVis)
          if (!mobile) window.addEventListener('pointermove', onMove, { passive: true })
          dispose = () => {
            cancelAnimationFrame(raf)
            io.disconnect()
            ro.disconnect()
            document.removeEventListener('visibilitychange', onVis)
            window.removeEventListener('pointermove', onMove)
            scene.dispose()
            canvas.remove()
          }
        })
        .catch(() => alive && setFailed(true))
    }
    // build it as you near it, or anyway once the show has loaded (it takes well under a second)
    const near = new IntersectionObserver(([e]) => e.isIntersecting && ready && start(), { rootMargin: '150% 0px' })
    near.observe(wrap)
    // never during the intro walk-in (building it there froze the walk for over a second):
    // only once the site is handed over, and then in a quiet moment
    let idle = 0
    if (ready)
      whenVenue().then(() => {
        if (!alive) return
        idle = window.setTimeout(() => {
          const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback
          if (ric) ric(start, { timeout: 2500 })
          else start()
        }, 1800)
      })
    return () => {
      alive = false
      window.clearTimeout(idle)
      near.disconnect()
      dispose?.()
    }
  }, [ready])

  return (
    // pulled up two screens over the end of the show: the last of them is the crossfade
    <div ref={root} id="hq" className="relative -mt-[200svh]">
      <div data-hq-layer className="pointer-events-none sticky top-0 z-0 -mb-[100svh] h-[100svh] overflow-hidden" style={{ opacity: 0 }}>
        {/* a touch oversized, so the soft focus never shows a dark rim at the edges */}
        <div ref={host} className="absolute -inset-[2%] will-change-[filter]" aria-hidden="true">
          {failed && (
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(60% 50% at 70% 40%, rgba(185,243,106,0.14), transparent 70%), radial-gradient(50% 40% at 30% 60%, rgba(79,209,255,0.12), transparent 70%)',
              }}
            />
          )}
        </div>
        <div className="absolute inset-0 bg-[radial-gradient(120%_85%_at_50%_45%,transparent_40%,rgba(8,8,8,0.85)_100%)]" />
        <div data-hq-dim className="absolute inset-0 bg-ink opacity-10" />
      </div>
      {/* the rail and the room counter, above the sections */}
      <div data-hq-layer className="pointer-events-none sticky top-0 z-30 h-0" style={{ opacity: 0 }}>
        <div className="absolute inset-x-0 top-0 h-[100svh]">
        {/* the rooms rail */}
          <nav
            aria-label="Rooms of the RAINLIFE MEDIA HQ"
            className="pointer-events-auto absolute right-[clamp(1rem,2.5vw,2.25rem)] top-1/2 z-20 hidden -translate-y-1/2 items-stretch gap-4 lg:flex"
          >
            <ol className="flex flex-col items-end gap-3">
              {ROOMS.map((r, i) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => scrollToTarget(`#${r.id}`)}
                    data-cursor="hover"
                    className={`group flex items-center gap-3 text-[0.65rem] uppercase tracking-[0.18em] transition-colors duration-500 ${
                      i === active ? 'text-lime' : 'text-paper/35 hover:text-paper/80'
                    }`}
                    aria-current={i === active ? 'location' : undefined}
                  >
                    <span className={`transition-opacity duration-500 ${i === active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>{r.name}</span>
                    <span className="tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                  </button>
                </li>
              ))}
            </ol>
            <div className="relative w-px bg-paper/15">
              <div data-hq-bar className="absolute inset-0 origin-top bg-lime" style={{ transform: 'scaleY(0)' }} />
            </div>
          </nav>
          {/* where you are, small, bottom left */}
          <div className="absolute bottom-5 left-[clamp(1.25rem,4vw,3.5rem)] z-20 flex items-center gap-3 text-[0.62rem] uppercase tracking-[0.2em] text-paper/55 max-md:bottom-24">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-lime" />
            <span>RAINLIFE MEDIA HQ</span>
            <span className="text-paper/30">·</span>
            <span className="text-paper/80">{ROOMS[active].name}</span>
            <span className="tabular-nums text-paper/40">
              {String(active + 1).padStart(2, '0')} / {String(ROOMS.length).padStart(2, '0')}
            </span>
          </div>
        </div>
      </div>
      <div aria-hidden="true" className="h-[200svh]" />
      <div className="relative z-10">{children}</div>
    </div>
  )
}
