import { useEffect, useRef, useState } from 'react'
import { gsap, prefersReducedMotion } from '../lib/gsap'
import { PAGES, type Route } from '../lib/router'

const titleFor = (hash: string) => {
  const id = hash.replace(/^#\/?/, '').split(/[?#/]/)[0]
  return PAGES.find((p) => p.id === id)?.title ?? 'Home'
}

/**
 * Page-to-page transition: clicking an internal link raises a lime sheet and an ink
 * curtain carrying the next page's name, swaps the page underneath while covered, then
 * lifts both away. Back/forward gets the lift-away half. Calm mode: plain cuts.
 */
export default function PageTransition({ route }: { route: Route }) {
  const root = useRef<HTMLDivElement>(null)
  const [label, setLabel] = useState('')
  const covered = useRef(false)
  const busy = useRef(false)
  const first = useRef(true)

  // cover, navigate, (route effect below) reveal
  useEffect(() => {
    if (prefersReducedMotion()) return
    const q = gsap.utils.selector(root)
    gsap.set(q('[data-pt-lime], [data-pt-ink]'), { yPercent: 100 })
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href^="#/"]') as HTMLAnchorElement | null
      if (!a || a.target === '_blank') return
      const href = a.getAttribute('href') || ''
      if (href === window.location.hash || (href === '#/' && (window.location.hash === '' || window.location.hash === '#/'))) return
      // anchors inside the same page (#/page#section) keep their own behaviour
      if (titleFor(href) === titleFor(window.location.hash) && href.includes('#', 1)) return
      e.preventDefault()
      if (busy.current) return
      busy.current = true
      setLabel(titleFor(href))
      gsap
        .timeline({
          onComplete: () => {
            covered.current = true
            window.location.hash = href
          },
        })
        .set(root.current, { autoAlpha: 1 })
        .to(q('[data-pt-lime]'), { yPercent: 0, duration: 0.5, ease: 'expo.inOut' }, 0)
        .to(q('[data-pt-ink]'), { yPercent: 0, duration: 0.55, ease: 'expo.inOut' }, 0.08)
        .fromTo(q('[data-pt-label]'), { yPercent: 110 }, { yPercent: 0, duration: 0.5, ease: 'expo.out' }, 0.38)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (prefersReducedMotion()) return
    const q = gsap.utils.selector(root)
    const wasCovered = covered.current
    covered.current = false
    if (!wasCovered) {
      // back/forward: start covered, then lift away
      setLabel(titleFor(window.location.hash))
      gsap.set(root.current, { autoAlpha: 1 })
      gsap.set(q('[data-pt-lime], [data-pt-ink]'), { yPercent: 0 })
      gsap.set(q('[data-pt-label]'), { yPercent: 0 })
    }
    // give the new page a beat to render before revealing it
    const tl = gsap
      .timeline({
        delay: wasCovered ? 0.25 : 0.05,
        onComplete: () => {
          gsap.set(root.current, { autoAlpha: 0 })
          gsap.set(q('[data-pt-lime], [data-pt-ink]'), { yPercent: 100 })
          busy.current = false
        },
      })
      .to(q('[data-pt-label]'), { yPercent: -110, duration: 0.4, ease: 'expo.in' }, 0)
      .to(q('[data-pt-ink]'), { yPercent: -100, duration: 0.7, ease: 'expo.inOut' }, 0.2)
      .to(q('[data-pt-lime]'), { yPercent: -100, duration: 0.7, ease: 'expo.inOut' }, 0.3)
    return () => {
      tl.progress(1)
    }
  }, [route])

  return (
    <div ref={root} aria-hidden="true" className="pointer-events-none invisible fixed inset-0 z-[95] overflow-hidden opacity-0">
      <div data-pt-lime className="absolute inset-0 bg-lime" />
      <div data-pt-ink className="absolute inset-0 grid place-items-center bg-ink">
        <span className="line-mask">
          <span data-pt-label className="line-inner display block text-[16vw] text-paper md:text-[9vw]">
            {label}
            <span className="text-lime">.</span>
          </span>
        </span>
      </div>
    </div>
  )
}
