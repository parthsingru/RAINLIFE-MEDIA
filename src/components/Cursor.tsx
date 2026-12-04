import { useEffect, useRef, useState } from 'react'
import { gsap, isTouch } from '../lib/gsap'

/**
 * Desktop-only custom cursor: a small dot plus a trailing ring.
 * Elements can opt in with data-cursor="label" (ring grows and shows the label)
 * or data-cursor="hover" (ring grows only).
 */
export default function Cursor() {
  const dot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const [label, setLabel] = useState('')
  const [enabled] = useState(() => !isTouch())

  useEffect(() => {
    if (!enabled || !dot.current || !ring.current) return
    document.documentElement.classList.add('has-cursor')
    const xd = gsap.quickTo(dot.current, 'x', { duration: 0.12, ease: 'power3' })
    const yd = gsap.quickTo(dot.current, 'y', { duration: 0.12, ease: 'power3' })
    const xr = gsap.quickTo(ring.current, 'x', { duration: 0.5, ease: 'power3' })
    const yr = gsap.quickTo(ring.current, 'y', { duration: 0.5, ease: 'power3' })
    let visible = false

    const move = (e: PointerEvent) => {
      if (!visible) {
        visible = true
        gsap.to([dot.current, ring.current], { opacity: 1, duration: 0.3 })
      }
      xd(e.clientX)
      yd(e.clientY)
      xr(e.clientX)
      yr(e.clientY)
    }
    const over = (e: PointerEvent) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-cursor], a, button')
      if (!t) {
        ring.current?.classList.remove('is-hover', 'is-label')
        setLabel('')
        return
      }
      const v = t.dataset.cursor
      ring.current?.classList.add('is-hover')
      if (v && v !== 'hover') {
        ring.current?.classList.add('is-label')
        setLabel(v)
      } else {
        ring.current?.classList.remove('is-label')
        setLabel('')
      }
    }
    const leave = () => {
      visible = false
      gsap.to([dot.current, ring.current], { opacity: 0, duration: 0.3 })
    }
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerover', over, { passive: true })
    document.addEventListener('pointerleave', leave)
    return () => {
      document.documentElement.classList.remove('has-cursor')
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerover', over)
      document.removeEventListener('pointerleave', leave)
    }
  }, [enabled])

  if (!enabled) return null
  return (
    <>
      <style>{`
        .has-cursor, .has-cursor * { cursor: none !important; }
        .cursor-ring { width: 36px; height: 36px; transition: width .45s var(--ease-out-expo), height .45s var(--ease-out-expo), background-color .3s, border-color .3s; }
        .cursor-ring.is-hover { width: 64px; height: 64px; border-color: rgba(185,243,106,.9); }
        .cursor-ring.is-label { width: 96px; height: 96px; background: #B9F36A; border-color: #B9F36A; }
        .cursor-ring.is-label .cursor-label { opacity: 1; }
      `}</style>
      <div
        ref={ring}
        aria-hidden="true"
        className="cursor-ring pointer-events-none fixed left-0 top-0 z-[200] -translate-x-1/2 -translate-y-1/2 rounded-full border border-paper/50 opacity-0 mix-blend-difference [&.is-label]:mix-blend-normal"
        style={{ translate: '-50% -50%' }}
      >
        <span className="cursor-label eyebrow absolute inset-0 grid place-items-center text-[0.62rem] tracking-[0.18em] text-ink opacity-0 transition-opacity duration-300">
          {label}
        </span>
      </div>
      <div
        ref={dot}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-[201] h-1.5 w-1.5 rounded-full bg-lime opacity-0"
        style={{ translate: '-50% -50%' }}
      />
    </>
  )
}
