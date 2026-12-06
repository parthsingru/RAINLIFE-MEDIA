import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../lib/gsap'
import { readBeat } from '../lib/soundtrack'

/**
 * Motion graphic for the dark "Who we are" section: a field of dots that ripples like
 * sound waves from a slowly drifting source (and from the pointer), lime at the crests.
 * Pure 2D canvas, runs only while on screen, one still frame for reduced motion.
 */
export default function PulseField({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduced = prefersReducedMotion()
    let w = 0
    let h = 0
    let dpr = 1
    let raf = 0
    let visible = false
    const pointer = { x: -9999, y: -9999, k: 0 }

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.75)
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    // dots are grouped into a few brightness levels so a frame is ~16 fills, not one per dot
    const LEVELS = 8
    const lime = Array.from({ length: LEVELS }, () => new Path2D())
    const paper = Array.from({ length: LEVELS }, () => new Path2D())
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h)
      const gap = w < 700 ? 26 : 30
      // the wave source drifts in a slow figure-eight across the right half
      const sx = w * (0.68 + 0.18 * Math.sin(t * 0.00011))
      const sy = h * (0.5 + 0.28 * Math.sin(t * 0.00022))
      pointer.k += ((pointer.x > -999 ? 1 : 0) - pointer.k) * 0.05
      const pk = pointer.k > 0.01
      const music = readBeat()
      const thump = 1 + music.kick * 0.9 + music.level * 0.4
      for (let i = 0; i < LEVELS; i++) {
        lime[i] = new Path2D()
        paper[i] = new Path2D()
      }
      for (let y = gap / 2; y < h; y += gap) {
        for (let x = gap / 2; x < w; x += gap) {
          const d = Math.hypot(x - sx, y - sy)
          let wave = Math.sin(d * 0.032 - t * 0.0022) * Math.exp(-d * 0.0016) * thump
          if (pk) {
            const pd = Math.hypot(x - pointer.x, y - pointer.y)
            wave += pointer.k * Math.sin(pd * 0.05 - t * 0.004) * Math.exp(-pd * 0.006)
          }
          const crest = Math.min(1, Math.max(0, wave))
          const lvl = Math.min(LEVELS - 1, Math.floor(crest * LEVELS))
          const r = 0.7 + crest * 2.2
          const path = crest > 0.35 ? lime[lvl] : paper[lvl]
          const cy = y + wave * 4
          path.moveTo(x + r, cy)
          path.arc(x, cy, r, 0, Math.PI * 2)
        }
      }
      for (let i = 0; i < LEVELS; i++) {
        const a = 0.07 + ((i + 0.5) / LEVELS) * 0.75
        ctx.fillStyle = `rgba(185,243,106,${a})`
        ctx.fill(lime[i])
        ctx.fillStyle = `rgba(245,244,239,${a * 0.6})`
        ctx.fill(paper[i])
      }
    }

    // ~40 fps is plenty for a slow ripple and halves the work next to the 3D hero
    let lastDraw = 0
    const loop = (t: number) => {
      if (t - lastDraw > 24) {
        lastDraw = t
        draw(t)
      }
      if (visible && !reduced) raf = requestAnimationFrame(loop)
    }

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      cancelAnimationFrame(raf)
      if (visible) raf = requestAnimationFrame(loop)
    })
    const onMove = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect()
      pointer.x = e.clientX - b.left
      pointer.y = e.clientY - b.top
    }
    const onLeave = () => {
      pointer.x = pointer.y = -9999
    }
    const host = canvas.parentElement
    resize()
    draw(4000)
    io.observe(canvas)
    window.addEventListener('resize', resize)
    host?.addEventListener('pointermove', onMove)
    host?.addEventListener('pointerleave', onLeave)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      window.removeEventListener('resize', resize)
      host?.removeEventListener('pointermove', onMove)
      host?.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  return <canvas ref={ref} aria-hidden="true" className={className} />
}
