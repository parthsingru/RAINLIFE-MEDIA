import Lenis from 'lenis'
import { gsap, ScrollTrigger, prefersReducedMotion } from './gsap'

let lenis: Lenis | null = null

/** Lenis smooth scroll driven by GSAP's ticker so ScrollTrigger stays in sync. */
export function initSmoothScroll() {
  if (lenis || prefersReducedMotion()) return () => {}
  lenis = new Lenis({ duration: 1.15, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) })
  lenis.on('scroll', ScrollTrigger.update)
  const tick = (time: number) => lenis?.raf(time * 1000)
  gsap.ticker.add(tick)
  gsap.ticker.lagSmoothing(0)
  return () => {
    gsap.ticker.remove(tick)
    lenis?.destroy()
    lenis = null
  }
}

/** an element's position in the page as laid out (the HQ's sections sit on transformed walls) */
function layoutTop(el: HTMLElement) {
  let y = 0
  for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop
  return y
}

export function scrollToTarget(target: string | number) {
  if (typeof target === 'string') {
    const el = document.querySelector<HTMLElement>(target)
    if (!el) return
    target = layoutTop(el)
  }
  if (lenis) {
    lenis.scrollTo(target, { offset: 0, duration: 1.4 })
    return
  }
  window.scrollTo({ top: target, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
}

export function stopScroll() {
  lenis?.stop()
  document.documentElement.style.overflow = 'hidden'
}

export function startScroll() {
  lenis?.start()
  document.documentElement.style.overflow = ''
}

/** straight to the top, no animation (a new page starts at its top) */
export function jumpToTop() {
  lenis?.resize()
  lenis?.scrollTo(0, { immediate: true, force: true })
  window.scrollTo(0, 0)
}

/** straight to a section by id, no animation (arriving on a section's address) */
export function jumpToElement(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  lenis?.resize()
  const y = layoutTop(el)
  lenis?.scrollTo(y, { immediate: true, force: true })
  window.scrollTo(0, y)
}

/** re-measure the page (after a new page has rendered) */
export function remeasure() {
  lenis?.resize()
}

/** bring an element into the middle of the screen (or just under the nav if it's taller) */
export function centreOn(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  lenis?.resize() // just after a page change it may still hold the last page's height
  scrollToTarget(layoutTop(el) - Math.max(96, (window.innerHeight - el.offsetHeight) / 2))
}
