import { useEffect, useRef, useState } from 'react'
import { gsap, isTouch, prefersReducedMotion, ScrollTrigger } from '../lib/gsap'
import { scrollToTarget } from '../lib/scroll'
import { siteReady, venueInput, whenSite } from '../lib/venue'
import { HQ_ROOM_LIST } from '../lib/hqRooms'
import { HQ_COURT, HQ_FOOT, HQ_LINKS, HQ_PLAN, ZONE_GARDEN, ZONE_LINK, ZONE_ROOF, zoneAt } from '../lib/hqPlan'
import { K_END, K_FLY, K_ROOF, K_VIEW, PANELS, kOf, panelPlace, setPanelAspect, walkLegs } from '../lib/hqPanels'
import { panelAnchor, panelContent } from './HqPanels'
import type { Panel } from '../lib/hqPanels'

/** a panel's laid-out width in px: phones get a narrower, taller layout */
const panelPx = (P: Panel, narrow: boolean) => (narrow ? Math.min(P.px, 640) : P.px)

/**
 * The RAINLIFE MEDIA HQ walk: from "Step inside" to the end of the site, a sticky 3D
 * office (src/three/hq.ts) you walk through by scrolling. The site's words stand in the
 * building as panels (HqPanels, placed by lib/hqPanels.ts): signs on the walls, glass
 * cards by the workstations, clips hung across a glass link, stones round the garden
 * pool. Scrolling walks you from one to the next, stopping square on to each to read it;
 * they are the page's own DOM, mapped into the room every frame by a perspective
 * transform, so links and clips in them work as on any page.
 *
 * The walk goes lobby → studio → screening room → IP hall → events room → workshop, out
 * into the garden and round it, into the brand room, up the stair to the roof terrace,
 * and then up and away over the show, landing on the very frame the intro ends on (the
 * festival's aerial with the fireworks, drawn by the festival's own scene).
 *
 * A rail on the right names the rooms, a floor map bottom left shows where you are.
 * The scene loads lazily as you approach it and only draws while it is on screen; until
 * it does the panels wait, and without WebGL they read as a plain page.
 * Reduced motion: the camera jumps panel to panel instead of walking.
 */
const ROOMS = HQ_ROOM_LIST
const hq = { k: 0 }
/** the camera's spot in the building (x across, z away from the plaza) */
const cam = { x: 0, y: 1.7, z: 14, live: false }
/**
 * the floor map: the building from above, to scale, the plaza on the left and the walk
 * running right round the garden (map across = −z, map down = x)
 */
const MAP = { z0: 12, z1: -99, x0: -11, x1: 67 }
const MAP_W = MAP.z0 - MAP.z1
const MAP_H = MAP.x1 - MAP.x0
const mapX = (z: number) => (MAP.z0 - z) / MAP_W
const mapY = (x: number) => (x - MAP.x0) / MAP_H
const pct = (f: number) => `${(f * 100).toFixed(2)}%`
const LAST = PANELS.length - 1
/** the scroll spent standing still in front of each panel (in screens): the fuller boards a little more */
const LONG = new Set(['about', 'expertise', 'work', 'events', 'approach'])
const readFor = (i: number) => (i === 0 ? 0.22 : LONG.has(PANELS[i].id) ? 0.4 : 0.28)
/**
 * then the walk on to the next one, paced by the distance: a screen of scroll for every
 * M_PER_SCREEN metres, so the long passages take their time instead of rushing past
 */
const M_PER_SCREEN = 18
const walkFor = (legs: number[], i: number) => (i >= LAST ? 0.47 : Math.min(3.2, Math.max(0.4, legs[i + 1] / M_PER_SCREEN)))
const legsNow = () => walkLegs(typeof window === 'undefined' ? 1.78 : window.innerWidth / Math.max(1, window.innerHeight))

const smooth = (x: number) => {
  const c = Math.min(1, Math.max(0, x))
  return c * c * (3 - 2 * c)
}
/** the layout position of an element, transforms ignored */
const layoutTop = (n: HTMLElement | null) => {
  let y = 0
  for (; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop
  return y
}
/** CSS matrix3d taking a w×h element, laid out at the screen's top left, onto the quad (TL, TR, BR, BL) */
function boxToQuad(q: number[], w: number, h: number) {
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
  const hh = (dx1 * sy - sx * dy1) / den
  const a = x1 - x0 + g * x1
  const b = x3 - x0 + hh * x3
  const d = y1 - y0 + g * y1
  const e = y3 - y0 + hh * y3
  const f = (n: number) => n.toFixed(7)
  return `matrix3d(${f(a / w)},${f(d / w)},0,${f(g / w)},${f(b / h)},${f(e / h)},0,${f(hh / h)},0,0,1,0,${f(x0)},${f(y0)},0,1)`
}

export default function HqWalk({ ready }: { ready: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const finale = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const [placed, setPlaced] = useState(false)
  const [active, setActive] = useState(0)
  // a tall (phone) screen gets the narrow layout of each panel
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.innerWidth / window.innerHeight < 0.8)
  // each walk between stops, in metres (for its share of the scroll)
  const [legs, setLegs] = useState(legsNow)
  useEffect(() => {
    const on = () => (setNarrow(window.innerWidth / window.innerHeight < 0.8), setLegs((l) => (legsNow().every((v, n) => Math.abs(v - l[n]) < 0.5) ? l : legsNow())))
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  // new leg lengths change the stations' heights: re-measure the walk
  useEffect(() => {
    ScrollTrigger.refresh()
  }, [legs])

  /* scroll → camera value, the rail, the map, the finale */
  useEffect(() => {
    if (!ready) return
    const el = root.current
    if (!el) return
    const reduced = prefersReducedMotion()
    const bar = el.querySelector<HTMLElement>('[data-hq-bar]')
    const rail = el.querySelector<HTMLElement>('[data-hq-rail]')
    const hint = el.querySelector<HTMLElement>('[data-hq-hint]')
    let hintOn = -1
    const fin = finale.current
    const ctx = gsap.context(() => {
      const toK = gsap.quickTo(hq, 'k', { duration: reduced ? 0.01 : 1.0, ease: 'power3.out' })
      let pts: [number, number][] = []
      let fadeY = [Infinity, Infinity]
      const measure = (self: ScrollTrigger) => {
        const vh = window.innerHeight
        // from the drone's last frame, one continuous walk: across the plaza (still drawn by
        // the festival grounds, then handed to the HQ scene mid-step), in through the doors
        const p: [number, number][] = [[el.getBoundingClientRect().top + window.scrollY, 0]]
        const push = (y: number, v: number) => p.push([Math.max(y, p[p.length - 1][0] + 1), v])
        el.querySelectorAll<HTMLElement>('[data-hq-station]').forEach((b, i) => {
          const y = layoutTop(b)
          push(i === 0 ? y - vh * 0.08 : y, kOf(i))
          push(y + vh * readFor(i), kOf(i))
        })
        // then up the stair to the roof terrace, a moment there, and out over the show
        const r0 = layoutTop(el.querySelector<HTMLElement>('[data-hq-roof]'))
        // (the roof block is 4.8 screens: 3.8 of scroll once its top reaches the top of the
        // screen): up the stair, a pause on the deck looking over the garden, up over it (a long
        // hold there, to play with it), then down round to the logo on the deck
        push(r0 + vh * 0.1, LAST + 0.3)
        push(r0 + vh * 0.6, LAST + 1.6)
        push(r0 + vh * 0.8, LAST + 1.6)
        push(r0 + vh * 1.2, K_VIEW)
        push(r0 + vh * 1.75, K_VIEW)
        push(r0 + vh * 2.35, K_FLY)
        push(r0 + vh * 2.95, K_END)
        push(self.end, K_END)
        pts = p
        fadeY = [self.end - vh * 0.6, self.end]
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
      const snap = (k: number) => {
        // reduced motion: straight from stop to stop
        if (k < 0.15) return 0
        if (k > K_FLY - 0.3) return K_END
        if (k > LAST + 0.5) return K_VIEW
        return kOf(Math.max(0, Math.min(LAST, Math.round(k))))
      }
      ScrollTrigger.create({
        trigger: el,
        start: 'top bottom',
        end: 'bottom bottom',
        refreshPriority: -1,
        onRefresh: (self) => {
          measure(self)
          toK(reduced ? snap(kAt(window.scrollY)) : kAt(window.scrollY))
        },
        onUpdate: (self) => toK(reduced ? snap(kAt(self.scroll())) : kAt(self.scroll())),
      })

      const layers = Array.from(el.querySelectorAll<HTMLElement>('[data-hq-layer]'))
      let shown = -1
      let last = -1
      const map = el.querySelector<HTMLElement>('[data-hq-map]')
      const dot = el.querySelector<HTMLElement>('[data-hq-dot]')
      const label = el.querySelector<HTMLElement>('[data-hq-here]')
      const cells = Array.from(el.querySelectorAll<HTMLElement>('[data-hq-cell]'))
      const garden = el.querySelector<SVGElement>('[data-hq-garden]')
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
      let finOn = -1
      const tick = () => {
        const k = hq.k
        venueInput.hq = Math.min(k, 0.4)
        const x = Math.min(1, Math.max(0, (k - 0.08) / 0.08))
        const o = Math.round(x * x * (3 - 2 * x) * 1000) / 1000
        if (o !== shown) {
          shown = o
          layers.forEach((l) => (l.style.opacity = String(o)))
        }
        if (bar) bar.style.transform = `scaleY(${Math.min(1, k / K_END)})`
        if (rail) rail.style.opacity = String(Math.min(1, Math.max(0, (LAST + 0.4 - k) / 0.3)))
        if (hint) {
          const h = Math.round(Math.min(smooth((k - (LAST + 1.3)) / 0.4), smooth((K_FLY - 0.25 - k) / 0.3)) * 1000) / 1000
          if (h !== hintOn) {
            hintOn = h
            hint.style.opacity = String(h)
          }
        }
        // the finale: over the logo in the roof deck, the screen settles into the footer's ink
        if (fin) {
          const f = Math.round(smooth((window.scrollY - fadeY[0]) / (fadeY[1] - fadeY[0])) * 1000) / 1000
          if (f !== finOn) {
            finOn = f
            fin.style.opacity = String(f)
          }
        }
        if (map) {
          // it stays on up the stair, then leaves the view from the roof clear
          map.style.opacity = String(Math.min(1, Math.max(0, (K_ROOF + 0.4 - k) / 0.3)))
          // before the 3D office is up, a rough spot from the walk's progress (the room's centre)
          const near = HQ_PLAN[PANELS[Math.max(0, Math.min(LAST, Math.round(k)))].rail]
          const z = cam.live ? cam.z : near[1]
          const xx = cam.live ? cam.x : near[0]
          const zone = cam.live ? zoneAt(cam.x, cam.y, cam.z) : 1
          const px = Math.min(1, Math.max(0, mapX(z)))
          const py = Math.min(1, Math.max(0, mapY(xx)))
          if (dot) dot.style.transform = `translate(${(px * mapW).toFixed(1)}px, ${(py * mapH).toFixed(1)}px)`
          if (zone !== here) {
            here = zone
            cells.forEach((c, n) => (c.dataset.on = String(n === zone)))
            if (garden) garden.dataset.on = String(zone === ZONE_GARDEN)
            if (label)
              label.textContent = zone === ZONE_ROOF ? 'Roof terrace' : zone === ZONE_GARDEN ? 'Garden' : zone === ZONE_LINK ? 'Glass link' : ROOMS[zone].name
          }
        }
        const a = PANELS[Math.max(0, Math.min(LAST, Math.round(k)))].rail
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
    const reduced = prefersReducedMotion()
    let alive = true
    let started = false
    let dispose: (() => void) | null = null
    const pointer: { x: number; y: number; nx?: number; ny?: number; clicks: number } = { x: 0, y: 0, clicks: 0 }
    const target = { x: 0, y: 0 }
    /** where the pointer is on the canvas, for the garden and the roof you can play with */
    const aim = { x: 0, y: 0, on: false }
    let aimOff = 0
    const setAim = (e: PointerEvent) => {
      aim.x = e.clientX
      aim.y = e.clientY
      aim.on = true
    }
    const onMove = (e: PointerEvent) => {
      target.x = (e.clientX / window.innerWidth - 0.5) * 2
      target.y = -(e.clientY / window.innerHeight - 0.5) * 2
      if (e.pointerType === 'mouse') setAim(e)
    }
    const onDown = (e: PointerEvent) => {
      // a tap on a link, a button, the rail or a panel is theirs, not the garden's
      if ((e.target as Element | null)?.closest?.('a,button,input,textarea,select,nav,[data-hq-panel]')) return
      setAim(e)
      pointer.clicks++
      if (e.pointerType !== 'mouse') {
        window.clearTimeout(aimOff)
        aimOff = window.setTimeout(() => (aim.on = false), 700)
      }
    }
    const onLeave = () => (aim.on = false)
    const panels = Array.from(wrap.querySelectorAll<HTMLElement>('[data-hq-panel]'))
    /** each panel's shape as laid out (the 3D panel takes it) */
    const sizes: { w: number; h: number }[] = []
    const measurePanels = () =>
      panels.forEach((p, i) => {
        const w = p.offsetWidth || panelPx(PANELS[i], false)
        const h = p.offsetHeight || w * 0.62
        sizes[i] = { w, h }
        setPanelAspect(PANELS[i].id, h / w)
      })
    const start = () => {
      if (started || !alive) return
      started = true
      if (import.meta.env.DEV) Object.assign(window, { __hqStarted: (((window as unknown as { __hqStarted?: number }).__hqStarted ?? 0) + 1) })
      measurePanels()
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
          setPlaced(true)

          /* the panels into the rooms */
          const op = new Float32Array(panels.length)
          const on: boolean[] = []
          const quad = new Array(8).fill(0)
          const hide = (i: number) => {
            if (on[i] === false) return
            on[i] = false
            const p = panels[i]
            p.style.opacity = '0'
            p.style.pointerEvents = 'none'
            delete p.dataset.in
          }
          const centres = PANELS.map((P) => panelPlace(P).c)
          const far = (i: number) => {
            const [x, y, z] = centres[i]
            return Math.hypot(x - scene.cam.x, y - scene.cam.y, z - scene.cam.z)
          }
          const place = (dt: number, k: number) => {
            const box = el.getBoundingClientRect()
            // the panel you are reading: anything standing between you and it steps aside
            const focus = Math.max(0, Math.min(LAST, Math.round(k)))
            const dF = far(focus)
            // and while you stand reading it, whatever shows through it or overlaps it waits
            const still = 1 - Math.min(1, Math.abs(k - kOf(focus)) * 2.5)
            let fx0 = 0
            let fx1 = 0
            let fy0 = 0
            let fy1 = 0
            const hasF = still > 0 && k <= LAST + 0.4 && scene.panelQuad(focus, quad)
            if (hasF) {
              fx0 = Math.min(quad[0], quad[2], quad[4], quad[6])
              fx1 = Math.max(quad[0], quad[2], quad[4], quad[6])
              fy0 = Math.min(quad[1], quad[3], quad[5], quad[7])
              fy1 = Math.max(quad[1], quad[3], quad[5], quad[7])
            }
            for (let i = 0; i < panels.length; i++) {
              const d = far(i)
              // the room draws a 'boards' panel itself: its DOM copy stays unseen
              let t = PANELS[i].kind === 'boards' ? 0 : scene.panelVis(i) * (i === focus || k > LAST + 0.4 ? 1 : smooth((d - dF + 0.6) / 0.8))
              const got = (t > 0 || op[i] > 0.01) && scene.panelQuad(i, quad)
              if (got && hasF && i !== focus) {
                const x0 = Math.min(quad[0], quad[2], quad[4], quad[6])
                const x1 = Math.max(quad[0], quad[2], quad[4], quad[6])
                const y0 = Math.min(quad[1], quad[3], quad[5], quad[7])
                const y1 = Math.max(quad[1], quad[3], quad[5], quad[7])
                const ov = Math.max(0, Math.min(x1, fx1) - Math.max(x0, fx0)) * Math.max(0, Math.min(y1, fy1) - Math.max(y0, fy0))
                const area = Math.max(1, (x1 - x0) * (y1 - y0))
                t *= 1 - still * smooth(ov / area / 0.15)
              }
              op[i] = reduced ? t : op[i] + (t - op[i]) * Math.min(1, dt * 5)
              if (op[i] < 0.01 || !got) {
                hide(i)
                continue
              }
              for (let c = 0; c < 8; c++) quad[c] += c % 2 ? box.top : box.left
              const p = panels[i]
              if (!on[i]) {
                on[i] = true
                p.style.pointerEvents = ''
              }
              p.style.opacity = op[i] > 0.995 ? '1' : op[i].toFixed(3)
              // the panel builds itself once you are well in front of it, and resets when you leave
              if (op[i] > 0.6 && !('in' in p.dataset)) p.dataset.in = ''
              // the DOM draws in page order: the nearer panel goes on top, as in the room
              p.style.zIndex = String(Math.max(1, 9000 - Math.round(d * 40)))
              p.style.transform = boxToQuad(quad, sizes[i].w, sizes[i].h)
            }
          }
          document.fonts?.ready.then(() => alive && measurePanels())
          const ro = new ResizeObserver(() => {
            resize()
            measurePanels()
          })
          ro.observe(el)
          let raf = 0
          let onScreen = false
          let last = performance.now()
          let time = 0
          let hovering = ''
          const hostEl = host.current
          const frame = (now: number) => {
            const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
            last = now
            time += dt
            pointer.x += (target.x - pointer.x) * 0.05
            pointer.y += (target.y - pointer.y) * 0.05
            if (aim.on && hostEl) {
              const b = hostEl.getBoundingClientRect()
              pointer.nx = ((aim.x - b.left) / b.width) * 2 - 1
              pointer.ny = -((aim.y - b.top) / b.height) * 2 + 1
            } else pointer.nx = pointer.ny = undefined
            // dev only: window.__hqK = 3.8 pins the camera anywhere on the walk, for checking views
            const dk = import.meta.env.DEV ? (window as unknown as { __hqK?: number }).__hqK : undefined
            const k = dk ?? hq.k
            scene.frame(time, dt, k, pointer)
            const hv = scene.hover()
            if (hv !== hovering) {
              hovering = hv
              if (hv) document.body.dataset.hqPlay = hv
              else delete document.body.dataset.hqPlay
            }
            cam.x = scene.cam.x
            cam.y = scene.cam.y
            cam.z = scene.cam.z
            cam.live = true
            place(dt, k)
            if (onScreen && !document.hidden) raf = requestAnimationFrame(frame)
          }
          const play = () => {
            cancelAnimationFrame(raf)
            last = performance.now()
            if (onScreen && !document.hidden) raf = requestAnimationFrame(frame)
          }
          if (import.meta.env.DEV) Object.assign(window, { __hqScene: scene })
          scene.frame(0, 1 / 60, hq.k, pointer)
          place(1, hq.k)
          requestAnimationFrame(() => (canvas.style.opacity = '1'))
          const io = new IntersectionObserver(([e]) => {
            onScreen = e.isIntersecting
            play()
          })
          io.observe(el)
          const onVis = () => play()
          document.addEventListener('visibilitychange', onVis)
          if (!mobile) window.addEventListener('pointermove', onMove, { passive: true })
          window.addEventListener('pointerdown', onDown, { passive: true })
          document.documentElement.addEventListener('pointerleave', onLeave)
          window.addEventListener('blur', onLeave)
          dispose = () => {
            cam.live = false
            cancelAnimationFrame(raf)
            io.disconnect()
            ro.disconnect()
            document.removeEventListener('visibilitychange', onVis)
            window.removeEventListener('pointermove', onMove)
            window.removeEventListener('pointerdown', onDown)
            document.documentElement.removeEventListener('pointerleave', onLeave)
            window.removeEventListener('blur', onLeave)
            window.clearTimeout(aimOff)
            delete document.body.dataset.hqPlay
            panels.forEach((p) => (p.style.transform = p.style.opacity = p.style.pointerEvents = ''))
            scene.dispose()
            canvas.remove()
          }
        })
        .catch(() => alive && setFailed(true))
    }
    // build it as you near it, or anyway once the show has loaded (it takes well under a second)
    const near = new IntersectionObserver(([e]) => e.isIntersecting && siteReady() && start(), { rootMargin: '150% 0px' })
    near.observe(wrap)
    // never during the intro walk-in (building it there froze the walk for over a second):
    // only once the site is handed over, and then in a quiet moment
    let idle = 0
    whenSite().then(() => {
      if (!alive) return
      idle = window.setTimeout(() => {
        const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback
        if (ric) ric(start, { timeout: 2500 })
        else start()
      }, 1800)
    })
    // keyboard: a link reached with Tab brings its panel round in front of you
    const onFocus = (e: FocusEvent) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-hq-station]')
      if (b && started) scrollToTarget(layoutTop(b) + window.innerHeight * readFor(Math.max(0, PANELS.findIndex((P) => panelAnchor(P.id) === b.id))) * 0.5)
    }
    wrap.addEventListener('focusin', onFocus)
    return () => {
      alive = false
      window.clearTimeout(idle)
      near.disconnect()
      wrap.removeEventListener('focusin', onFocus)
      dispose?.()
    }
  }, [])

  // without WebGL the panels read as a plain page (shrunk to fit a narrow screen)
  const flat = failed
  const fit = (px: number) => (typeof window === 'undefined' ? 1 : Math.min(1, (window.innerWidth - 32) / px))

  return (
    // pulled up two screens over the end of the show: the last of them is the crossfade
    <div ref={root} id="hq" className="relative -mt-[200svh]">
      <div data-hq-layer className="pointer-events-none sticky top-0 z-0 -mb-[100svh] h-[100svh] overflow-hidden" style={{ opacity: 0 }}>
        {/* a touch oversized, so nothing ever shows a dark rim at the edges */}
        <div ref={host} className="absolute -inset-[2%]" aria-hidden="true">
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
        {/* the finale: the rooftop shot settles into the footer's ink */}
        <div ref={finale} className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(8,8,8,0.72),#080808_45%)]" style={{ opacity: 0 }} aria-hidden="true" />
      </div>
      {/* the rail and the room counter, above the panels */}
      <div data-hq-layer className="pointer-events-none sticky top-0 z-30 h-0" style={{ opacity: 0 }}>
        <div className="absolute inset-x-0 top-0 h-[100svh]">
          {/* up on the roof: the garden and the deck answer the pointer */}
          <p
            data-hq-hint
            className="absolute bottom-[clamp(1.5rem,6vh,3.5rem)] left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-lime/25 bg-ink/55 px-4 py-2 text-[0.62rem] uppercase tracking-[0.2em] text-paper/80 backdrop-blur-md"
            style={{ opacity: 0 }}
          >
            <span className="mr-2 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-lime align-middle" aria-hidden="true" />
            <span className="hidden md:inline">Move across the name in the garden · click to send a swell through it</span>
            <span className="md:hidden">Touch the name in the garden</span>
          </p>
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
              {/* the garden and the glass links */}
              <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${MAP_W} ${MAP_H}`}>
                <rect
                  data-hq-garden
                  x={MAP.z0 - HQ_COURT.z1}
                  y={HQ_COURT.x0 - MAP.x0}
                  width={HQ_COURT.z1 - HQ_COURT.z0}
                  height={HQ_COURT.x1 - HQ_COURT.x0}
                  rx="2"
                  className="fill-lime/[0.06] stroke-paper/15 transition-colors duration-500 data-[on=true]:fill-lime/[0.16] data-[on=true]:stroke-lime/70"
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
      {/* the walk: a stretch of scroll for each panel (the room's address on its first), the panel itself placed in the building */}
      <div className="relative z-10">
        {ROOMS.map((r, ri) => (
          <div key={r.id} id={r.id} data-theme="dark">
            {PANELS.map((P, i) =>
              P.rail !== ri ? null : (
                <div key={P.id} id={panelAnchor(P.id)} data-hq-station style={flat ? { padding: '8svh 16px' } : { height: `${(readFor(i) + walkFor(legs, i)) * 100}svh` }}>
                  <article
                    data-hq-panel
                    data-in={flat ? '' : undefined}
                    className={flat ? 'mx-auto' : placed ? 'fixed left-0 top-0 origin-top-left will-change-transform' : 'invisible fixed left-0 top-0'}
                    style={{ width: panelPx(P, narrow), opacity: flat ? 1 : 0, ...(flat ? { zoom: fit(panelPx(P, narrow)) } : {}) }}
                  >
                    {panelContent(P.id, narrow)}
                  </article>
                </div>
              ),
            )}
          </div>
        ))}
      </div>
      {/* the climb to the roof terrace, the view from it, and out over the show */}
      <div data-hq-roof aria-hidden="true" className={flat ? 'h-0' : 'h-[480svh]'} />
    </div>
  )
}
