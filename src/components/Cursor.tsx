import { useEffect, useRef, useState } from 'react'
import { isTouch } from '../lib/gsap'

/**
 * Desktop-only custom cursor: a sharp lime arrow. It is placed directly on every pointer
 * event (no easing, no animation loop), so it never lags the hand. Over links and buttons
 * it tilts and grows a little; elements with data-cursor="label" show that label beside it.
 */
export default function Cursor() {
  const [enabled] = useState(() => !isTouch())
  const [label, setLabel] = useState('')
  const arrow = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!enabled) return
    const root = document.documentElement
    root.classList.add('has-cursor')
    let shown = false

    const move = (e: PointerEvent) => {
      const el = arrow.current
      if (!el) return
      el.style.transform = `translate3d(${e.clientX}px,${e.clientY}px,0)`
      if (!shown) {
        shown = true
        el.style.opacity = '1'
      }
    }
    const over = (e: PointerEvent) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-cursor], a, button')
      const v = t?.dataset.cursor
      setLabel(v && v !== 'hover' ? v : '')
      root.classList.toggle('cursor-hover', !!t)
    }
    const leave = () => {
      shown = false
      if (arrow.current) arrow.current.style.opacity = '0'
    }

    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerover', over, { passive: true })
    document.addEventListener('pointerleave', leave)
    return () => {
      root.classList.remove('has-cursor', 'cursor-hover')
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerover', over)
      document.removeEventListener('pointerleave', leave)
    }
  }, [enabled])

  if (!enabled) return null
  return (
    <>
      <style>{`.has-cursor, .has-cursor * { cursor: none !important; }`}</style>
      <div ref={arrow} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[201] opacity-0 will-change-transform">
        <svg
          width="22"
          height="26"
          viewBox="0 0 22 26"
          className="-translate-x-[2px] -translate-y-[2px] drop-shadow-[0_0_8px_rgba(185,243,106,0.6)] transition-transform duration-200 [.cursor-hover_&]:-rotate-12 [.cursor-hover_&]:scale-110"
        >
          <path d="M2 2 L20 13 L12 14.5 L8.5 23 Z" fill="#b9f36a" stroke="#080808" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
        {label && (
          <span className="eyebrow absolute left-6 top-6 whitespace-nowrap rounded-full bg-lime px-2 py-0.5 text-[0.55rem] text-ink">{label}</span>
        )}
      </div>
    </>
  )
}
