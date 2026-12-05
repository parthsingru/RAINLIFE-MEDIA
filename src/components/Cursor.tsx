import { useEffect, useRef, useState } from 'react'
import { isTouch } from '../lib/gsap'
import { CURSOR_STYLE, CURSOR_STYLES, type CursorStyle } from '../lib/site'

/**
 * Desktop-only custom cursor. Styles (CURSOR_STYLES in lib/site.ts):
 *   ring       lime dot + trailing ring that grows over links and shows labels
 *   spotlight  a soft lime glow that lights the page around the pointer
 *   viewfinder camera crop marks that snap around whatever you hover
 *   trail      lime dot with a short comet tail
 *   blob       a lime drop that stretches with speed and swells over links
 *   raindrop   ripples spread from the pointer as you move; a splash on click
 *   laser      stage-laser crosshair across the whole screen with a coordinate readout
 *   equalizer  dot with a little sound meter that jumps with your movement
 *   sparks     lime sparks fly off as you move; confetti burst on click
 *   badge      "RAINLIFE MEDIA" text spinning around the dot
 *   arrow      a sharp lime arrow pointer
 *   native     the system cursor
 * The site uses CURSOR_STYLE. Preview another with ?cursor=<style> (remembered in that
 * browser; ?cursor=ring goes back). Visitors never see a picker.
 *
 * Performance: the pointer-locked parts move on each pointer event (no easing, so they
 * never lag the hand); everything that trails runs on one rAF loop that sleeps once it
 * settles; only transform/opacity change; no blend modes over the 3D canvas.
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
const BARS = 4
type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; c: string; ring: boolean }

export default function Cursor() {
  const [enabled] = useState(() => !isTouch())
  const [style] = useState<CursorStyle>(initialStyle)
  const [label, setLabel] = useState('')
  const labelRef = useRef('')
  const dot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const glow = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const blob = useRef<HTMLDivElement>(null)
  const laserH = useRef<HTMLDivElement>(null)
  const laserV = useRef<HTMLDivElement>(null)
  const readout = useRef<HTMLDivElement>(null)
  const eq = useRef<HTMLDivElement>(null)
  const badge = useRef<HTMLDivElement>(null)
  const arrow = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const trail = useRef<(HTMLSpanElement | null)[]>([])
  const bars = useRef<(HTMLSpanElement | null)[]>([])

  useEffect(() => {
    if (!enabled || style === 'native') return
    const root = document.documentElement
    root.classList.add('has-cursor')

    const p = { x: -100, y: -100 } // pointer
    const v = { x: 0, y: 0, s: 0 } // smoothed velocity (px/frame) and speed
    const r = { x: -100, y: -100, s: 1 } // eased follower
    const box = { x: -100, y: -100, w: 28, h: 28 } // viewfinder
    const tail = Array.from({ length: TRAIL }, () => ({ x: -100, y: -100 }))
    const levels = Array.from({ length: BARS }, () => 0.15)
    const parts: Particle[] = []
    let lastSpawn = 0
    let hoverEl: HTMLElement | null = null
    let hovering = false
    let raf = 0
    let running = false
    let shown = false
    let lastX = -100
    let lastY = -100

    const usesCanvas = style === 'raindrop' || style === 'sparks'
    const cv = canvas.current
    const ctx = usesCanvas && cv ? cv.getContext('2d') : null
    const sizeCanvas = () => {
      if (!cv) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      cv.width = Math.round(innerWidth * dpr)
      cv.height = Math.round(innerHeight * dpr)
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    if (ctx) sizeCanvas()

    const all = () => [dot, ring, glow, frame, blob, laserH, laserV, readout, eq, badge, arrow].map((x) => x.current)
    const setOpacity = (o: number) => {
      for (const el of all()) if (el) el.style.opacity = String(o)
      trail.current.forEach((el) => el && (el.style.opacity = String(o)))
    }

    const spawn = (n: number, burst: boolean) => {
      for (let i = 0; i < n; i++) {
        if (style === 'raindrop') {
          parts.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0, max: burst ? 1.1 + i * 0.25 : 0.9, r: burst ? 4 + i * 6 : 2, c: '185,243,106', ring: true })
        } else {
          const a = burst ? Math.random() * Math.PI * 2 : Math.atan2(-v.y, -v.x) + (Math.random() - 0.5) * 1.6
          const sp = burst ? 2 + Math.random() * 5 : 0.6 + Math.random() * 2
          const white = Math.random() < 0.3
          parts.push({
            x: p.x,
            y: p.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - (burst ? 2 : 0),
            life: 0,
            max: 0.5 + Math.random() * (burst ? 0.9 : 0.5),
            r: burst ? 1.5 + Math.random() * 2.5 : 1 + Math.random() * 1.5,
            c: white ? '245,244,239' : '185,243,106',
            ring: false,
          })
        }
      }
      if (parts.length > 260) parts.splice(0, parts.length - 260)
    }

    let lastT = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastT) / 1000)
      lastT = now
      // velocity from pointer travel this frame
      const dx = p.x - lastX
      const dy = p.y - lastY
      lastX = p.x
      lastY = p.y
      v.x += (dx - v.x) * 0.35
      v.y += (dy - v.y) * 0.35
      v.s = Math.hypot(v.x, v.y)

      r.x += (p.x - r.x) * 0.28
      r.y += (p.y - r.y) * 0.28
      const targetS = hovering ? (labelRef.current ? 2.6 : 1.75) : 1
      r.s += (targetS - r.s) * 0.2
      if (ring.current) ring.current.style.transform = `translate3d(${r.x}px,${r.y}px,0) translate(-50%,-50%) scale(${r.s})`
      if (glow.current) glow.current.style.transform = `translate3d(${r.x}px,${r.y}px,0) translate(-50%,-50%) scale(${0.85 + r.s * 0.15})`
      if (badge.current) badge.current.style.transform = `translate3d(${r.x}px,${r.y}px,0) translate(-50%,-50%) scale(${0.8 + r.s * 0.2})`

      if (blob.current) {
        // squash and stretch along the direction of travel
        const k = Math.min(0.6, v.s * 0.035)
        const ang = Math.atan2(v.y, v.x)
        blob.current.style.transform = `translate3d(${r.x}px,${r.y}px,0) translate(-50%,-50%) rotate(${ang}rad) scale(${(1 + k) * r.s},${(1 - k * 0.55) * r.s})`
      }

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

      let eqBusy = false
      if (style === 'equalizer') {
        const drive = Math.min(1, v.s / 18) + (hovering ? 0.35 : 0)
        levels.forEach((l, i) => {
          const target = 0.15 + drive * (0.45 + 0.55 * Math.abs(Math.sin(now * 0.018 + i * 1.9)))
          levels[i] = l + (target - l) * 0.35
          const el = bars.current[i]
          if (el) el.style.transform = `scaleY(${levels[i]})`
          if (Math.abs(levels[i] - 0.15) > 0.01) eqBusy = true
        })
      }

      // particles: raindrop ripples / sparks
      if (ctx) {
        if (v.s > 1.5 && now - lastSpawn > (style === 'raindrop' ? 110 : 16)) {
          lastSpawn = now
          spawn(style === 'raindrop' ? 1 : Math.min(4, Math.ceil(v.s / 8)), false)
        }
        ctx.clearRect(0, 0, innerWidth, innerHeight)
        for (let i = parts.length - 1; i >= 0; i--) {
          const q = parts[i]
          q.life += dt
          const t = q.life / q.max
          if (t >= 1) {
            parts.splice(i, 1)
            continue
          }
          if (q.ring) {
            ctx.strokeStyle = `rgba(${q.c},${(1 - t) * 0.7})`
            ctx.lineWidth = 1.5 * (1 - t) + 0.3
            ctx.beginPath()
            ctx.arc(q.x, q.y, q.r + t * 38, 0, Math.PI * 2)
            ctx.stroke()
          } else {
            q.vy += 9 * dt
            q.x += q.vx
            q.y += q.vy
            q.vx *= 0.97
            ctx.fillStyle = `rgba(${q.c},${1 - t})`
            ctx.beginPath()
            ctx.arc(q.x, q.y, q.r * (1 - t * 0.5), 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }

      // sleep once everything has caught up
      const settled =
        v.s < 0.05 &&
        Math.abs(p.x - r.x) < 0.3 &&
        Math.abs(p.y - r.y) < 0.3 &&
        Math.abs(r.s - targetS) < 0.01 &&
        parts.length === 0 &&
        !eqBusy &&
        (style !== 'trail' || Math.abs(tail[TRAIL - 1].x - p.x) < 0.3) &&
        (style !== 'viewfinder' || (!hoverEl && Math.abs(box.x - (p.x - 14)) < 0.3))
      if (settled) running = false
      else raf = requestAnimationFrame(tick)
    }
    const wake = () => {
      if (running) return
      running = true
      lastT = performance.now()
      raf = requestAnimationFrame(tick)
    }

    const move = (e: PointerEvent) => {
      p.x = e.clientX
      p.y = e.clientY
      const at = `translate3d(${p.x}px,${p.y}px,0)`
      if (dot.current) dot.current.style.transform = `${at} translate(-50%,-50%)`
      if (arrow.current) arrow.current.style.transform = at
      if (laserH.current) laserH.current.style.transform = `translate3d(0,${p.y}px,0)`
      if (laserV.current) laserV.current.style.transform = `translate3d(${p.x}px,0,0)`
      if (readout.current) {
        readout.current.style.transform = `${at} translate(14px,14px)`
        readout.current.textContent = `X ${String(Math.round(p.x)).padStart(4, '0')}  Y ${String(Math.round(p.y)).padStart(4, '0')}`
      }
      if (eq.current) eq.current.style.transform = `${at} translate(10px,-50%)`
      if (!shown) {
        shown = true
        r.x = box.x = lastX = p.x
        r.y = box.y = lastY = p.y
        tail.forEach((t) => ((t.x = p.x), (t.y = p.y)))
        setOpacity(1)
      }
      wake()
    }
    const over = (e: PointerEvent) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-cursor], a, button')
      hoverEl = t
      hovering = !!t
      const val = t?.dataset.cursor
      labelRef.current = val && val !== 'hover' ? val : ''
      setLabel(labelRef.current)
      root.classList.toggle('cursor-hover', hovering)
      wake()
    }
    const down = () => {
      if (!ctx) return
      spawn(style === 'raindrop' ? 3 : 28, true)
      wake()
    }
    const leave = () => {
      shown = false
      setOpacity(0)
    }
    const onScroll = () => hoverEl && wake()

    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerover', over, { passive: true })
    window.addEventListener('pointerdown', down, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    if (ctx) window.addEventListener('resize', sizeCanvas)
    document.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(raf)
      root.classList.remove('has-cursor', 'cursor-hover')
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerover', over)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', sizeCanvas)
      document.removeEventListener('pointerleave', leave)
    }
  }, [enabled, style])

  if (!enabled || style === 'native') return null
  const base = 'pointer-events-none fixed left-0 top-0 opacity-0 will-change-transform'
  const pill = 'eyebrow whitespace-nowrap rounded-full bg-lime px-2 py-0.5 text-[0.55rem] text-ink'
  const showDot = !['arrow', 'blob', 'laser'].includes(style)
  return (
    <>
      <style>{`.has-cursor, .has-cursor * { cursor: none !important; }
        @keyframes cursor-spin { to { transform: rotate(360deg) } }`}</style>

      {(style === 'raindrop' || style === 'sparks') && (
        <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[199] h-full w-full" />
      )}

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
          className={`${base} z-[199] grid h-[340px] w-[340px] place-items-center rounded-full bg-[radial-gradient(circle,rgba(185,243,106,0.16)_0%,rgba(185,243,106,0.06)_35%,transparent_68%)]`}
        >
          {label && <span className={`${pill} mt-16`}>{label}</span>}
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
            className={`${base} z-[200] h-2 w-2 rounded-full`}
            style={{ background: `rgba(185,243,106,${0.55 - i * 0.05})` }}
          />
        ))}

      {style === 'blob' && (
        <div
          ref={blob}
          aria-hidden="true"
          className={`${base} z-[200] h-6 w-6 rounded-full transition-[background-color,box-shadow] duration-300 ${
            label ? 'bg-lime' : 'bg-lime/85 shadow-[0_0_24px_rgba(185,243,106,0.55)] [.cursor-hover_&]:bg-lime/30 [.cursor-hover_&]:shadow-[inset_0_0_0_1.5px_#b9f36a]'
          }`}
        />
      )}

      {style === 'laser' && (
        <>
          <div ref={laserH} aria-hidden="true" className={`${base} z-[199] h-px w-screen bg-lime/45 shadow-[0_0_8px_rgba(185,243,106,0.8)] [.cursor-hover_&]:bg-lime`} />
          <div ref={laserV} aria-hidden="true" className={`${base} z-[199] h-screen w-px bg-lime/45 shadow-[0_0_8px_rgba(185,243,106,0.8)] [.cursor-hover_&]:bg-lime`} />
          <div ref={readout} aria-hidden="true" className={`${base} z-[200] font-mono text-[0.6rem] tracking-wider text-lime`}>
            X 0000 Y 0000
          </div>
          <div
            ref={dot}
            aria-hidden="true"
            className={`${base} z-[201] h-3 w-3 rounded-full border border-lime bg-ink/40 shadow-[0_0_12px_rgba(185,243,106,0.9)]`}
          >
            {label && <span className={`${pill} absolute left-4 top-6`}>{label}</span>}
          </div>
        </>
      )}

      {style === 'equalizer' && (
        <div ref={eq} aria-hidden="true" className={`${base} z-[200] flex h-5 items-end gap-[2px]`}>
          {Array.from({ length: BARS }, (_, i) => (
            <span
              key={i}
              ref={(el) => {
                bars.current[i] = el
              }}
              className="block h-full w-[3px] origin-bottom rounded-sm bg-lime"
              style={{ transform: 'scaleY(0.15)' }}
            />
          ))}
          {label && <span className={`${pill} ml-2 self-center`}>{label}</span>}
        </div>
      )}

      {style === 'badge' && (
        <div ref={badge} aria-hidden="true" className={`${base} z-[200] grid h-[78px] w-[78px] place-items-center`}>
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full [animation:cursor-spin_9s_linear_infinite] [.cursor-hover_&]:[animation-duration:3s]">
            <defs>
              <path id="cursor-ring" d="M50,50 m-38,0 a38,38 0 1,1 76,0 a38,38 0 1,1 -76,0" />
            </defs>
            <text fill="#b9f36a" style={{ fontSize: 10.5, letterSpacing: '0.28em', fontWeight: 700 }}>
              <textPath href="#cursor-ring">RAINLIFE MEDIA • ENTER THE SHOW •</textPath>
            </text>
          </svg>
          {label && <span className="eyebrow relative text-[0.5rem] text-paper">{label}</span>}
        </div>
      )}

      {style === 'arrow' && (
        <div ref={arrow} aria-hidden="true" className={`${base} z-[201]`}>
          <svg
            width="22"
            height="26"
            viewBox="0 0 22 26"
            className="-translate-x-[2px] -translate-y-[2px] drop-shadow-[0_0_8px_rgba(185,243,106,0.6)] transition-transform duration-200 [.cursor-hover_&]:-rotate-12 [.cursor-hover_&]:scale-110"
          >
            <path d="M2 2 L20 13 L12 14.5 L8.5 23 Z" fill="#b9f36a" stroke="#080808" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
          {label && <span className={`${pill} absolute left-6 top-6`}>{label}</span>}
        </div>
      )}

      {showDot && (
        <div
          ref={dot}
          aria-hidden="true"
          className={`${base} z-[201] rounded-full bg-lime ${style === 'spotlight' ? 'h-2 w-2 shadow-[0_0_12px_rgba(185,243,106,0.9)]' : 'h-1.5 w-1.5'}`}
        >
          {(style === 'trail' || style === 'raindrop' || style === 'sparks') && label && <span className={`${pill} absolute left-4 top-3`}>{label}</span>}
        </div>
      )}
    </>
  )
}
