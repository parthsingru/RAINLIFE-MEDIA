import { useEffect, type RefObject } from 'react'
import { gsap, prefersReducedMotion } from './gsap'

/**
 * Shared, non-scrubbed reveals for everything inside `root`:
 *  [data-reveal]        fade + rise
 *  [data-reveal-lines]  children .line-inner slide up from their masks
 *  [data-reveal-mask]   clip-path wipe (image/panel reveal)
 *  [data-parallax="n"]  y drift of n% while the element crosses the viewport
 */
export function useReveal(root: RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useEffect(() => {
    if (!root.current) return
    const reduced = prefersReducedMotion()
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root)
      if (reduced) return
      q('[data-reveal]').forEach((el: Element) => {
        gsap.fromTo(
          el,
          { opacity: 0, y: 32 },
          {
            opacity: 1,
            y: 0,
            duration: 1.2,
            ease: 'expo.out',
            delay: Number((el as HTMLElement).dataset.delay ?? 0),
            scrollTrigger: { trigger: el, start: 'top 88%', once: true },
          },
        )
      })
      q('[data-reveal-lines]').forEach((el: Element) => {
        gsap.fromTo(
          el.querySelectorAll('.line-inner'),
          { yPercent: 110 },
          {
            yPercent: 0,
            duration: 1.3,
            ease: 'expo.out',
            stagger: 0.09,
            scrollTrigger: { trigger: el, start: 'top 85%', once: true },
          },
        )
      })
      q('[data-reveal-mask]').forEach((el: Element) => {
        gsap.fromTo(
          el,
          { clipPath: 'inset(100% 0% 0% 0%)' },
          {
            clipPath: 'inset(0% 0% 0% 0%)',
            duration: 1.4,
            ease: 'expo.inOut',
            scrollTrigger: { trigger: el, start: 'top 85%', once: true },
          },
        )
      })
      q('[data-parallax]').forEach((el: Element) => {
        const amt = Number((el as HTMLElement).dataset.parallax || 12)
        gsap.fromTo(
          el,
          { yPercent: -amt },
          {
            yPercent: amt,
            ease: 'none',
            scrollTrigger: { trigger: el.parentElement ?? el, start: 'top bottom', end: 'bottom top', scrub: true },
          },
        )
      })
    }, root)
    return () => ctx.revert()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
