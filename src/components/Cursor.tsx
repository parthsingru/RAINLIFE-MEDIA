import { useEffect, useRef, useState } from 'react'
import { isTouch } from '../lib/gsap'

/**
 * Desktop-only custom cursor: a sharp lime arrow.
 *
 * The arrow is a real system cursor (CSS `cursor: url(...)`), drawn by the operating
 * system rather than by the page, so it moves exactly with the hand at the screen's full
 * refresh rate, even while the 3D show or a scroll animation keeps the page busy. Over
 * links and buttons it switches to a tilted, slightly larger arrow. Elements with
 * data-cursor="label" still show that label in a small pill beside it.
 */
const arrowSvg = (hover: boolean) => {
  const t = hover ? 'rotate(-12 4 4) scale(1.12) translate(-0.5 -0.5)' : ''
  return `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><g transform='translate(2 2) ${t}'><path d='M2 2 L20 13 L12 14.5 L8.5 23 Z' fill='none' stroke='#b9f36a' stroke-opacity='0.28' stroke-width='5' stroke-linejoin='round'/><path d='M2 2 L20 13 L12 14.5 L8.5 23 Z' fill='#b9f36a' stroke='#080808' stroke-width='1.5' stroke-linejoin='round'/></g></svg>`
}
const cursorUrl = (hover: boolean, fallback: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(arrowSvg(hover))}") 4 4, ${fallback}`

const CSS = `
.has-cursor, .has-cursor * { cursor: ${cursorUrl(false, 'default')} !important; }
.has-cursor a, .has-cursor a *, .has-cursor button, .has-cursor button *, .has-cursor [data-cursor], .has-cursor [data-cursor] * {
  cursor: ${cursorUrl(true, 'pointer')} !important;
}
`

export default function Cursor() {
  const [enabled] = useState(() => !isTouch())
  const [label, setLabel] = useState('')
  const [play, setPlay] = useState('')
  const pill = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!enabled) return
    const root = document.documentElement
    root.classList.add('has-cursor')

    // only the label pill follows in JS, and only while a label is showing
    const move = (e: PointerEvent) => {
      const el = pill.current
      if (el) el.style.transform = `translate3d(${e.clientX}px,${e.clientY}px,0)`
    }
    const over = (e: PointerEvent) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-cursor]')
      const v = t?.dataset.cursor
      setLabel(v && v !== 'hover' ? v : '')
      move(e)
    }

    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerover', over, { passive: true })
    // the HQ's garden and roof name what the pointer is over in the 3D scene (body[data-hq-play])
    const mo = new MutationObserver(() => setPlay(document.body.dataset.hqPlay ?? ''))
    mo.observe(document.body, { attributes: true, attributeFilter: ['data-hq-play'] })
    return () => {
      mo.disconnect()
      root.classList.remove('has-cursor')
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerover', over)
    }
  }, [enabled])

  if (!enabled) return null
  return (
    <>
      <style>{CSS}</style>
      <div ref={pill} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[201] will-change-transform">
        {(label || play) && (
          <span className="eyebrow absolute left-6 top-6 whitespace-nowrap rounded-full bg-lime px-2 py-0.5 text-[0.55rem] text-ink">{label || play}</span>
        )}
      </div>
    </>
  )
}
