import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../lib/gsap'
import { readBeat } from '../lib/soundtrack'

/**
 * Motion graphic for the dark Work section: a bundle of lime ribbons flowing across the
 * frame like an audio waveform / light trails, bending toward the pointer. 2D canvas,
 * runs only while on screen, a single still frame for reduced motion.
 */
export default function FlowLines({ className = '', lines = 18 }: { className?: string; lines?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduced = prefersReducedMotion()
    let w = 0
    let h = 0
    let raf = 0
    let visible = false
    let grads: CanvasGradient[] = []
    const pointer = { x: 0.5, y: 0.5, k: 0, tk: 0 }

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25)
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      // gradients only depend on the width: build them once per resize, not every frame
      grads = Array.from({ length: lines }, (_, i) => {
        const f = i / (lines - 1)
        const a = 0.12 + 0.5 * Math.sin(f * Math.PI)
        const g = ctx.createLinearGradient(0, 0, w, 0)
        g.addColorStop(0, 'rgba(185,243,106,0)')
        g.addColorStop(0.35, `rgba(185,243,106,${a})`)
        g.addColorStop(0.7, `rgba(120,200,90,${a * 0.6})`)
        g.addColorStop(1, 'rgba(185,243,106,0)')
        return g
      })
    }

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h)
      pointer.k += (pointer.tk - pointer.k) * 0.04
      const step = w < 700 ? 18 : 14
      const music = readBeat()
      const boost = 1 + music.level * 0.5 + music.kick * 0.45
      ctx.lineWidth = 1.2 + music.kick * 1.3
      for (let i = 0; i < lines; i++) {
        const f = i / (lines - 1)
        const base = h * (0.25 + 0.5 * f)
        const amp = h * (0.08 + 0.1 * Math.sin(f * Math.PI)) * boost
        const speed = 0.0004 + f * 0.0002
        ctx.strokeStyle = grads[i]
        ctx.beginPath()
        for (let x = -step; x <= w + step; x += step) {
          const u = x / w
          let y =
            base +
            Math.sin(u * 5.2 + t * speed * 2 + f * 2.4) * amp * 0.6 +
            Math.sin(u * 11 - t * speed * 3 + f * 6) * amp * 0.18
          // ribbons pinch toward the pointer
          if (pointer.k > 0.01) {
            const dx = u - pointer.x
            y += (pointer.y * h - y) * pointer.k * 0.35 * Math.exp(-dx * dx * 18)
          }
          if (x === -step) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
    }

    let lastDraw = 0
    const loop = (t: number) => {
      // ~40 fps is plenty for slow ribbons and leaves room for the 3D tiles below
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
    const host = canvas.parentElement
    const onMove = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect()
      pointer.x = (e.clientX - b.left) / b.width
      pointer.y = (e.clientY - b.top) / b.height
      pointer.tk = 1
    }
    const onLeave = () => {
      pointer.tk = 0
    }
    resize()
    draw(6000)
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
  }, [lines])

  return <canvas ref={ref} aria-hidden="true" className={className} />
}
