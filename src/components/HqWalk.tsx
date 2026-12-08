import { useEffect, useRef, useState, type ReactNode } from 'react'
import { gsap, isTouch, prefersReducedMotion, ScrollTrigger } from '../lib/gsap'
import { scrollToTarget } from '../lib/scroll'
import { venueInput, whenVenue } from '../lib/venue'
import { HQ_ROOM_LIST } from '../lib/hqRooms'
import { HQ_COURT, HQ_FOOT, HQ_LINKS, HQ_PLAN } from '../lib/hqPlan'
import HqSlides from './HqSlides'

/**
 * The RAINLIFE MEDIA HQ walk: from "Step inside" to the end of the site, every section has
 * a wall display inside a sticky 3D office (src/three/hq.ts), one per room. Walking, each
 * display shows a slide made for it (HqSlides: the title, a line, the main visual), mapped
 * onto the wall each frame by a perspective transform. Stopping at a wall to read, the
 * page's own section unfolds from the display to the full screen, flat and live over the
 * dimmed room, and folds back onto the wall as you walk on through the next door. A rail on the right names the
 * rooms, a floor map bottom left shows where you are; after the last room a stair takes
 * you up onto the roof terrace, looking back over the show and the city, before the footer.
 *
 * The scene loads lazily as you approach it and only draws while it is on screen; until
 * it does (or without WebGL) the sections read over it as plain pages, with a gradient.
 * Reduced motion: the camera jumps wall to wall instead of walking.
 */
const ROOMS = HQ_ROOM_LIST
const hq = { k: 0 }
/** the camera's spot in the building (x across, z away from the plaza) */
const cam = { x: 0, z: 14, live: false }
/**
 * the floor map: the building from above, to scale, the plaza on the left and the walk
 * running right round the courtyard (map across = −z, map down = x)
 */
const MAP = { z0: 12, z1: -99, x0: -11, x1: 67 }
const MAP_W = MAP.z0 - MAP.z1
const MAP_H = MAP.x1 - MAP.x0
const mapX = (z: number) => (MAP.z0 - z) / MAP_W
const mapY = (x: number) => (x - MAP.x0) / MAP_H
const pct = (f: number) => `${(f * 100).toFixed(2)}%`
const footOf = (x: number, z: number) => HQ_FOOT.findIndex(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1)
/** the sections are on the walls (the scene is up) */
const walls = { on: false }

const smooth = (x: number) => {
  const c = Math.min(1, Math.max(0, x))
  return c * c * (3 - 2 * c)
}
/** how much wall j's slide shows at camera value k: from stepping into its room till leaving it */
const slideAt = (k: number, j: number) => {
  // the lobby's two walls from the glass front; the others from their room's door
  const fin = j < 2 ? smooth((k - 0.1) / 0.08) : smooth((k - (j - 0.28)) / 0.1)
  // out through the next door; the brand room's as you climb to the roof
  const fout = j === 0 ? 1 - smooth((k - 1.72) / 0.1) : j === ROOMS.length - 1 ? 1 - smooth((k - 7.72) / 0.12) : 1 - smooth((k - (j + 0.72)) / 0.1)
  return fin * fout
}
/**
 * when the sections open: wide screens see a wall's slide from well before the reading
 * pose, so it opens early; on a tall phone screen the camera turns to the wall late, so
 * it opens later and quicker, and the slide still gets its moment
 */
const opening = { lead: 0.15, span: 0.12 }
/** how far section j is unfolded from its wall to the full screen (1 = flat, read as a page) */
const openAt = (k: number, j: number) => {
  const a = j === 0 ? 0.3 : j // where it is read
  // fully open by the time you stand square on to the wall (and the section reaches the top)
  return smooth((k - (a - opening.lead)) / opening.span) * (1 - smooth((k - (a + 0.37)) / 0.1))
}
/** the most any section is open at k */
const openK = (k: number) => {
  const j = Math.max(0, Math.min(ROOMS.length - 1, Math.round(k - 0.3)))
  return Math.max(openAt(k, j), j + 1 < ROOMS.length ? openAt(k, j + 1) : 0, j === 1 ? openAt(k, 0) : 0)
}
/** the layout position of an element, transforms ignored */
const layoutTop = (n: HTMLElement | null) => {
  let y = 0
  for (; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop
  return y
}
/** CSS matrix3d taking an element laid out at (L, T) on a vw×vh screen onto the quad (TL, TR, BR, BL) */
function screenToQuad(q: number[], vw: number, vh: number, L: number, T: number) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q
  // the unit square onto the quad (Heckbert)
  const sx = x0 - x1 + x2 - x3
  const sy = y0 - y1 + y2 - y3
  const dx1 = x1 - x2
  const dx2 = x3 - x2
  const dy1 = y1 - y2
  const dy2 = y3 - y2
  const den = dx1 * dy2 - dx2 * dy1 || 1e-9
  const g = (sx * dy2 - dx2 * sy) / den
  const h = (dx1 * sy - sx * dy1) / den
  const a = x1 - x0 + g * x1
  const b = x3 - x0 + h * x3
  const d = y1 - y0 + g * y1
  const e = y3 - y0 + h * y3
  // local (x, y) → screen (x + L, y + T) → square → quad, less the layout offset
  const w0 = (g * L) / vw + (h * T) / vh + 1
  const m11 = (a - L * g) / vw
  const m12 = (b - L * h) / vh
  const m13 = (a * L) / vw + (b * T) / vh + x0 - L * w0
  const m21 = (d - T * g) / vw
  const m22 = (e - T * h) / vh
  const m23 = (d * L) / vw + (e * T) / vh + y0 - T * w0
  const m31 = g / vw
  const m32 = h / vh
  const f = (n: number) => (n / w0).toFixed(7)
  return `matrix3d(${f(m11)},${f(m21)},0,${f(m31)},${f(m12)},${f(m22)},0,${f(m32)},0,0,1,0,${f(m13)},${f(m23)},0,1)`
}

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
    const rail = el.querySelector<HTMLElement>('[data-hq-rail]')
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
            // at least half a screen at the wall, even for a short section
            const read = Math.max(next - vh, top(r.id) + vh * 0.5)
            push(read, i + 0.45)
            push(Math.max(next - vh * 0.1, read + vh * 0.25), i + 0.98)
          }
        })
        // then up the stair to the roof terrace, and a moment there before the footer
        push(top('hq-roof') - vh, 7.5)
        push(self.end - vh * 0.35, 8.95)
        push(self.end, 9)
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
        // reduced motion: straight to each wall (Step inside is read at 0.3), then the roof
        toK(reduced ? (k < 0.15 ? 0 : k < 0.7 ? 0.3 : k < 7.75 ? Math.min(7, Math.round(k)) : 9) : k)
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
      let focus = -2
      const lens = host.current
      const blurMax = isTouch() || window.innerWidth < 768 ? 2.5 : 5
      let last = -1
      const map = el.querySelector<HTMLElement>('[data-hq-map]')
      const dot = el.querySelector<HTMLElement>('[data-hq-dot]')
      const label = el.querySelector<HTMLElement>('[data-hq-here]')
      const cells = Array.from(el.querySelectorAll<HTMLElement>('[data-hq-cell]'))
      const strip = el.querySelector<HTMLElement>('[data-hq-strip]')
      let mapW = 0
      let mapH = 0
      const sizeMap = () => {
        mapW = strip?.clientWidth ?? 0
        mapH = strip?.clientHeight ?? 0
      }
      sizeMap()
      const mapRo = strip ? new ResizeObserver(sizeMap) : null
      if (strip) mapRo!.observe(strip)
      let here = -1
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
        // with the walls up, the room falls back only while a section is open flat over it
        const r = Math.round((walls.on ? openK(k) : reading) * 20) / 20
        if (r !== focus) {
          focus = r
          if (dim) dim.style.opacity = String(walls.on ? 0.06 + 0.56 * r : 0.1 + 0.26 * r)
          if (lens && !reduced) lens.style.filter = r > 0 ? `blur(${(r * blurMax).toFixed(2)}px) saturate(${(1 - 0.15 * r).toFixed(2)})` : ''
        }
        if (bar) bar.style.transform = `scaleY(${Math.min(1, k / 7.5)})`
        // the rail bows out before the footer, which runs the full width
        if (rail) rail.style.opacity = String(Math.min(1, Math.max(0, (7.45 - k) / 0.15)))
        if (map) {
          // it stays on up the stair, then leaves the view from the roof clear
          map.style.opacity = String(Math.min(1, Math.max(0, (8.75 - k) / 0.2)))
          // before the 3D office is up, a rough spot from the walk's progress (the room's centre)
          const near = HQ_PLAN[Math.min(7, Math.max(0, Math.round(k)))]
          const z = cam.live ? cam.z : near[1]
          const x = cam.live ? cam.x : near[0]
          const roof = k > 7.95
          // in a glass link, the room you came from stays lit
          const f = footOf(x, z)
          const cell = f >= 0 ? f : Math.max(0, here === 8 ? 7 : here)
          const px = Math.min(1, Math.max(0, mapX(z)))
          const py = Math.min(1, Math.max(0, mapY(x)))
          if (dot) dot.style.transform = `translate(${(px * mapW).toFixed(1)}px, ${(py * mapH).toFixed(1)}px)`
          const spot = roof ? 8 : cell
          if (spot !== here) {
            here = spot
            cells.forEach((c, n) => (c.dataset.on = String(n === cell)))
            if (label) label.textContent = roof ? 'Roof terrace' : ROOMS[cell].name
          }
        }
        const a = Math.min(7, Math.round(k))
        if (a !== last) {
          last = a
          setActive(a)
        }
      }
      gsap.ticker.add(tick)
      return () => {
        gsap.ticker.remove(tick)
        mapRo?.disconnect()
      }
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
          const resize = () => {
            scene.resize(el.clientWidth || 1, el.clientHeight || 1)
            const tall = window.innerWidth / Math.max(1, window.innerHeight) < 0.8
            opening.lead = tall ? 0.05 : 0.15
            opening.span = tall ? 0.07 : 0.12
          }
          resize()

          /* the sections onto their walls */
          const sections = ROOMS.map((r) => document.getElementById(r.id))
          const tops: number[] = []
          const heights: number[] = []
          const state: number[] = []
          const quad: number[] = new Array(8).fill(0)
          const measureSections = () =>
            sections.forEach((n, j) => {
              tops[j] = layoutTop(n)
              heights[j] = n?.offsetHeight ?? 0
            })
          const flat = () => {
            sections.forEach((n, j) => {
              if (!n) return
              n.style.transform = n.style.transformOrigin = n.style.clipPath = n.style.opacity = n.style.visibility = n.style.willChange = ''
              state[j] = -1
            })
          }
          const hide = (n: HTMLElement, j: number) => {
            if (state[j] === 0) return
            state[j] = 0
            n.style.visibility = 'hidden'
            n.style.opacity = '0'
          }
          /* the slides onto their walls (they share the canvas's box) */
          const slides = Array.from(el.querySelectorAll<HTMLElement>('[data-hq-slide]'))
          const slideOn: boolean[] = []
          const warpSlides = (k: number) => {
            const W = el.clientWidth
            const H = el.clientHeight
            slides.forEach((s, j) => {
              // the slide gives way to its section as that opens out of the wall
              const o = slideAt(k, j) * (1 - smooth(openAt(k, j) / 0.45))
              if (o <= 0.001 || !scene.quad(j, quad)) {
                if (slideOn[j] !== false) {
                  slideOn[j] = false
                  s.style.visibility = 'hidden'
                }
                return
              }
              if (!slideOn[j]) {
                slideOn[j] = true
                s.style.visibility = ''
                s.style.willChange = 'transform'
              }
              s.style.opacity = o > 0.999 ? '' : o.toFixed(3)
              s.style.transform = screenToQuad(quad, W, H, 0, 0)
            })
          }
          const full = [0, 0, 0, 0, 0, 0, 0, 0]
          const warp = () => {
            const box = el.getBoundingClientRect()
            const vw = window.innerWidth
            const vh = window.innerHeight
            const sy = window.scrollY
            const k = hq.k
            warpSlides(k)
            full[2] = full[4] = vw
            full[5] = full[7] = vh
            sections.forEach((n, j) => {
              if (!n) return
              const T = tops[j] - sy
              const u = openAt(k, j)
              if (u <= 0.001 || T >= vh || T + heights[j] <= 0) return hide(n, j)
              if (u > 0.999) {
                // open: a plain page again, so it reads and works exactly as laid out
                if (state[j] !== 2) {
                  state[j] = 2
                  n.style.transform = n.style.transformOrigin = n.style.clipPath = n.style.opacity = n.style.visibility = n.style.willChange = ''
                }
                return
              }
              // unfolding from (folding back onto) its wall: the display's corners eased out to the screen's
              const onWall = scene.quad(j, quad)
              for (let c = 0; c < 8; c++) {
                const wallC = onWall ? quad[c] + (c % 2 ? box.top : box.left) : full[c]
                quad[c] = wallC + (full[c] - wallC) * u
              }
              if (state[j] !== 1) {
                state[j] = 1
                n.style.visibility = ''
                n.style.transformOrigin = '0 0'
                n.style.willChange = 'transform'
              }
              // in once its slide has mostly gone, so the two never stack up
              n.style.opacity = smooth((u - 0.35) / 0.5).toFixed(3)
              n.style.transform = screenToQuad(quad, vw, vh, 0, T)
              // only the part on screen goes onto the wall
              n.style.clipPath = `inset(${Math.max(0, -T).toFixed(1)}px 0 ${Math.max(0, T + heights[j] - vh).toFixed(1)}px 0)`
            })
          }
          // ScrollTrigger measures the page as laid out: flat while it does, back on the walls after
          const onRefreshInit = () => flat()
          const onRefreshed = () => {
            measureSections()
            if (walls.on) warp()
          }
          ScrollTrigger.addEventListener('refreshInit', onRefreshInit)
          ScrollTrigger.addEventListener('refresh', onRefreshed)
          measureSections()
          walls.on = true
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
            // dev only: window.__hqK = 3.8 pins the camera anywhere on the walk, for checking views
            const dk = import.meta.env.DEV ? (window as unknown as { __hqK?: number }).__hqK : undefined
            scene.frame(time, dt, dk ?? hq.k, pointer)
            cam.x = scene.cam.x
            cam.z = scene.cam.z
            cam.live = true
            warp()
            if (onScreen && !document.hidden) raf = requestAnimationFrame(frame)
          }
          const play = () => {
            cancelAnimationFrame(raf)
            last = performance.now()
            if (onScreen && !document.hidden) raf = requestAnimationFrame(frame)
          }
          scene.frame(0, 1 / 60, hq.k, pointer)
          warp()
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
            walls.on = false
            cam.live = false
            ScrollTrigger.removeEventListener('refreshInit', onRefreshInit)
            ScrollTrigger.removeEventListener('refresh', onRefreshed)
            flat()
            slides.forEach((s) => (s.style.visibility = 'hidden'))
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
          {/* the LED walls' slides, mapped onto their displays (decorative: the sections carry the content) */}
          <div className="absolute inset-0 z-[1] overflow-hidden">
            <HqSlides />
          </div>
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
            data-hq-rail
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
                    <span className="opacity-0 transition-opacity duration-500 group-hover:opacity-100 group-focus-visible:opacity-100">{r.name}</span>
                    <span className="tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                  </button>
                </li>
              ))}
            </ol>
            <div className="relative w-px bg-paper/15">
              <div data-hq-bar className="absolute inset-0 origin-top bg-lime" style={{ transform: 'scaleY(0)' }} />
            </div>
          </nav>
          {/* the floor map: the building from above, to scale; the dot is you, a room takes you there */}
          <nav
            aria-label="Floor map of the RAINLIFE MEDIA HQ"
            data-hq-map
            className="pointer-events-auto absolute bottom-[4.75rem] left-4 z-20 w-[min(36vw,12rem)] md:bottom-[clamp(1.25rem,4.5vh,2.5rem)] md:left-[clamp(1rem,2.5vw,2.25rem)]"
          >
            <p className="mb-1.5 flex items-center gap-2 text-[0.6rem] uppercase tracking-[0.18em] text-paper/45 md:mb-2">
              <span className="hidden md:inline">You are in</span>
              <span data-hq-here className="text-lime">
                {ROOMS[0].name}
              </span>
            </p>
            <div data-hq-strip className="relative w-full" style={{ aspectRatio: `${MAP_W} / ${MAP_H}` }}>
              {/* the courtyard and the glass links */}
              <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${MAP_W} ${MAP_H}`}>
                <rect
                  x={MAP.z0 - HQ_COURT.z1}
                  y={HQ_COURT.x0 - MAP.x0}
                  width={HQ_COURT.z1 - HQ_COURT.z0}
                  height={HQ_COURT.x1 - HQ_COURT.x0}
                  rx="2"
                  className="fill-lime/[0.06] stroke-paper/15"
                  strokeDasharray="2 2"
                  strokeWidth="0.6"
                />
                {HQ_LINKS.map((pts, n) => (
                  <polyline
                    key={n}
                    points={pts.map(([x, z]) => `${MAP.z0 - z},${x - MAP.x0}`).join(' ')}
                    fill="none"
                    className="stroke-paper/30"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                  />
                ))}
              </svg>
              {ROOMS.map((r, i) => (
                <button
                  key={r.id}
                  type="button"
                  data-hq-cell
                  data-on={i === 0}
                  onClick={() => scrollToTarget(`#${r.id}`)}
                  data-cursor="hover"
                  title={r.name}
                  aria-label={`Go to the ${r.name.toLowerCase()}`}
                  style={{
                    left: pct(mapX(HQ_FOOT[i][3])),
                    width: pct((HQ_FOOT[i][3] - HQ_FOOT[i][2]) / MAP_W),
                    top: pct(mapY(HQ_FOOT[i][0])),
                    height: pct((HQ_FOOT[i][1] - HQ_FOOT[i][0]) / MAP_H),
                  }}
                  className={`absolute rounded-[3px] border border-paper/20 bg-ink/55 backdrop-blur-sm transition-colors duration-500 hover:border-lime/70 data-[on=true]:border-lime/80 data-[on=true]:bg-lime/15 ${
                    i === 0 ? 'border-dashed' : ''
                  }`}
                />
              ))}
              <span
                data-hq-dot
                aria-hidden="true"
                className="pointer-events-none absolute -left-[5px] -top-[5px] h-2.5 w-2.5 rounded-full bg-lime shadow-[0_0_12px_rgba(185,243,106,0.9)]"
              />
            </div>
          </nav>
        </div>
      </div>
      <div aria-hidden="true" className="h-[200svh]" />
      <div className="relative z-10">{children}</div>
      {/* the climb to the roof terrace, and the view from it, before the footer */}
      <div id="hq-roof" aria-hidden="true" className="h-[170svh]" />
    </div>
  )
}
