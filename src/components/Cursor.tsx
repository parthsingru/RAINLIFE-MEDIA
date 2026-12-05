import { useEffect, useRef, useState } from 'react'
import { isTouch } from '../lib/gsap'
import { CURSOR_STYLE, CURSOR_STYLES, type CursorStyle } from '../lib/site'

/**
 * Desktop-only custom cursor, in one of five styles (see CURSOR_STYLES in lib/site.ts):
 *   ring       lime dot + trailing ring that grows over links and shows labels
 *   spotlight  a soft lime glow that lights the page around the pointer
 *   viewfinder camera crop marks that snap around whatever you hover
 *   trail      lime dot with a short comet tail
 *   native     the system cursor
 * Try them with ?cursor=<style> (remembered in this browser). In development a small
 * picker sits bottom-left.
 *
 * Performance: the dot is placed directly on every pointer event (no easing, so it never
 * lags the hand); the trailing parts use one rAF loop that sleeps once they settle; only
 * transform/opacity change, so nothing triggers layout; no blend modes over the 3D canvas.
 */
const KEY = 'rlm-cursor'

function initialStyle(): CursorStyle {
  try {
    const q = new URLSearchParams(window.location.search).get('cursor') as CursorStyle | null
    if (q && CURSOR_STYLES.includes(q)) {
      localStorage.setItem(KEY, q)
      return q
    }
    const saved = localStorage.getItem(KEY) as CursorStyle | null
    if (saved && CURSOR_STYLES.includes(saved)) return saved
  } catch {
    /* storage blocked */
  }
  return CURSOR_STYLE
}

const TRAIL = 10

export default function Cursor() {
  const [enabled] = useState(() => !isTouch())
  const [style, setStyle] = useState<CursorStyle>(initialStyle)
  const [label, setLabel] = useState('')
  const labelRef = useRef('')
  const dot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const glow = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const trail = useRef<(HTMLSpanElement | null)[]>([])

  useEffect(() => {
    if (!enabled || style === 'native') return
    const root = document.documentElement
    root.classList.add('has-cursor')

    const p = { x: -100, y: -100 } // pointer
    const r = { x: -100, y: -100, s: 1 } // ring / glow (eased)
    const box = { x: -100, y: -100, w: 28, h: 28 } // viewfinder
    const tail = Array.from({ length: TRAIL }, () => ({ x: -100, y: -100 }))
    let hoverEl: HTMLElement | null = null
    let hovering = false
    let raf = 0
    let running = false
    let shown = false

    const setOpacity = (o: number) => {
      for (const el of [dot.current, ring.current, glow.current, frame.current]) if (el) el.style.opacity = String(o)
      trail.current.forEach((el) => el && (el.style.opacity = String(o)))
    }

    const tick = () => {
      // ring/glow ease toward the pointer (frame-rate independent enough at 60–144 Hz)
      r.x += (p.x - r.x) * 0.28
      r.y += (p.y - r.y) * 0.28
      const targetS = hovering ? (labelRef.current ? 2.6 : 1.75) : 1
      r.s += (targetS - r.s) * 0.2
      if (ring.current) ring.current.style.transform = `translate3d(${r.x}px,${r.y}px,0) translate(-50%,-50%) scale(${r.s})`
      if (glow.current) glow.current.style.transform = `translate3d(${r.x}px,${r.y}px,0) translate(-50%,-50%) scale(${0.85 + r.s * 0.15})`

      if (frame.current) {
        let tx = p.x - 14
        let ty = p.y - 14
        let tw = 28
        let th = 28
        if (hoverEl) {
          const b = hoverEl.getBoundingClientRect()
          tx = b.left - 8
          ty = b.top - 8
          tw = b.width + 16
          th = b.height + 16
        }
        box.x += (tx - box.x) * 0.3
        box.y += (ty - box.y) * 0.3
        box.w += (tw - box.w) * 0.3
        box.h += (th - box.h) * 0.3
        frame.current.style.transform = `translate3d(${box.x}px,${box.y}px,0)`
        frame.current.style.width = `${box.w}px`
        frame.current.style.height = `${box.h}px`
      }

      if (style === 'trail') {
        let lx = p.x
        let ly = p.y
        tail.forEach((t, i) => {
          t.x += (lx - t.x) * 0.45
          t.y += (ly - t.y) * 0.45
          lx = t.x
          ly = t.y
          const el = trail.current[i]
          if (el) el.style.transform = `translate3d(${t.x}px,${t.y}px,0) translate(-50%,-50%) scale(${1 - i / TRAIL})`
        })
      }

      // sleep once everything has caught up
      const settled =
        Math.abs(p.x - r.x) < 0.3 &&
        Math.abs(p.y - r.y) < 0.3 &&
        Math.abs(r.s - targetS) < 0.01 &&
        (style !== 'trail' || Math.abs(tail[TRAIL - 1].x - p.x) < 0.3) &&
        (style !== 'viewfinder' || (!hoverEl && Math.abs(box.x - (p.x - 14)) < 0.3))
      if (settled) running = false
      else raf = requestAnimationFrame(tick)
    }
    const wake = () => {
      if (running) return
      running = true
      raf = requestAnimationFrame(tick)
    }

    const move = (e: PointerEvent) => {
      p.x = e.clientX
      p.y = e.clientY
      if (dot.current) dot.current.style.transform = `translate3d(${p.x}px,${p.y}px,0) translate(-50%,-50%)`
      if (!shown) {
        shown = true
        r.x = box.x = p.x
        r.y = box.y = p.y
        tail.forEach((t) => ((t.x = p.x), (t.y = p.y)))
        setOpacity(1)
      }
      wake()
    }
    const over = (e: PointerEvent) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-cursor], a, button')
      hoverEl = t
      hovering = !!t
      const v = t?.dataset.cursor
      labelRef.current = v && v !== 'hover' ? v : ''
      setLabel(labelRef.current)
      root.classList.toggle('cursor-hover', hovering)
      wake()
    }
    const leave = () => {
      shown = false
      setOpacity(0)
    }
    const onScroll = () => hoverEl && wake()

    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerover', over, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    document.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(raf)
      root.classList.remove('has-cursor', 'cursor-hover')
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerover', over)
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('pointerleave', leave)
    }
  }, [enabled, style])

  const choose = (s: CursorStyle) => {
    try {
      localStorage.setItem(KEY, s)
    } catch {
      /* ignore */
    }
    setStyle(s)
  }

  if (!enabled) return null
  const base = 'pointer-events-none fixed left-0 top-0 opacity-0 will-change-transform'
  return (
    <>
      {style !== 'native' && <style>{`.has-cursor, .has-cursor * { cursor: none !important; }`}</style>}

      {style === 'ring' && (
        <div
          ref={ring}
          aria-hidden="true"
          className={`${base} z-[200] grid h-9 w-9 place-items-center rounded-full border transition-[background-color,border-color] duration-300 ${
            label ? 'border-lime bg-lime' : 'border-paper/60 [.cursor-hover_&]:border-lime'
          }`}
        >
          <span className={`eyebrow text-[0.24rem] tracking-[0.12em] text-ink transition-opacity ${label ? 'opacity-100' : 'opacity-0'}`}>{label}</span>
        </div>
      )}

      {style === 'spotlight' && (
        <div
          ref={glow}
          aria-hidden="true"
          className={`${base} z-[199] grid h-[340px] w-[340px] place-items-center rounded-full bg-[radial-gradient(circle,rgba(185,243,106,0.16)_0%,rgba(185,243,106,0.06)_35%,transparent_68%)] transition-opacity`}
        >
          {label && <span className="eyebrow mt-16 rounded-full bg-lime px-3 py-1 text-[0.6rem] text-ink">{label}</span>}
        </div>
      )}

      {style === 'viewfinder' && (
        <div ref={frame} aria-hidden="true" className={`${base} z-[200]`} style={{ width: 28, height: 28 }}>
          {['left-0 top-0 border-l-2 border-t-2', 'right-0 top-0 border-r-2 border-t-2', 'bottom-0 left-0 border-b-2 border-l-2', 'bottom-0 right-0 border-b-2 border-r-2'].map((c) => (
            <span key={c} className={`absolute h-2.5 w-2.5 border-lime ${c}`} />
          ))}
          {label && <span className="eyebrow absolute -bottom-6 left-0 whitespace-nowrap text-[0.58rem] text-lime">{label}</span>}
        </div>
      )}

      {style === 'trail' &&
        Array.from({ length: TRAIL }, (_, i) => (
          <span
            key={i}
            ref={(el) => {
              trail.current[i] = el
            }}
            aria-hidden="true"
            className={`${base} z-[200] h-2 w-2 rounded-full bg-lime`}
            style={{ background: `rgba(185,243,106,${0.55 - i * 0.05})` }}
          />
        ))}

      {style !== 'native' && (
        <div
          ref={dot}
          aria-hidden="true"
          className={`${base} z-[201] rounded-full bg-lime ${style === 'spotlight' ? 'h-2 w-2 shadow-[0_0_12px_rgba(185,243,106,0.9)]' : 'h-1.5 w-1.5'}`}
        >
          {style === 'trail' && label && (
            <span className="eyebrow absolute left-4 top-3 whitespace-nowrap rounded-full bg-lime px-2 py-0.5 text-[0.55rem] text-ink">{label}</span>
          )}
        </div>
      )}

      {import.meta.env.DEV && (
        <div className="fixed bottom-4 left-4 z-[210] flex gap-1 rounded-full border border-paper/15 bg-ink/80 p-1 text-[0.65rem] backdrop-blur" aria-label="Cursor style (dev only)">
          {CURSOR_STYLES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => choose(s)}
              className={`rounded-full px-2.5 py-1 capitalize ${s === style ? 'bg-lime text-ink' : 'text-paper/70 hover:text-paper'}`}
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
