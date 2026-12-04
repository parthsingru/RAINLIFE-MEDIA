import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useLayoutEffect, useEffect } from 'react'

gsap.registerPlugin(ScrollTrigger)

export { gsap, ScrollTrigger }

export const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

/**
 * Motion mode. The full experience is the default — Windows often reports
 * "reduce motion" simply because animation effects were switched off for speed,
 * which would otherwise hide the whole site's motion. Visitors who do want less
 * motion choose "Reduce motion" on the entry screen (offered when their OS asks
 * for it); that choice is remembered. `?motion=0` / `?motion=1` set it too.
 */
const MOTION_KEY = 'rlm-motion'
const calm = (() => {
  if (typeof window === 'undefined') return false
  try {
    const q = new URLSearchParams(window.location.search).get('motion')
    if (q === '1') localStorage.removeItem(MOTION_KEY)
    if (q === '0') localStorage.setItem(MOTION_KEY, '0')
    return localStorage.getItem(MOTION_KEY) === '0'
  } catch {
    return false
  }
})()
if (!calm && typeof document !== 'undefined') document.documentElement.classList.add('force-motion')

/** true only when the visitor chose the calm, reduced-motion version */
export const prefersReducedMotion = () => calm

/** the OS-level setting, used only to offer the "Reduce motion" choice */
export const osPrefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** switch modes; reloads so every section re-initialises */
export function setReducedMotion(on: boolean) {
  try {
    if (on) localStorage.setItem(MOTION_KEY, '0')
    else localStorage.removeItem(MOTION_KEY)
  } catch {
    /* storage blocked — fall back to the URL */
  }
  const url = new URL(window.location.href)
  url.searchParams.set('motion', on ? '0' : '1')
  window.location.replace(url.toString())
}

export const isTouch = () =>
  typeof window !== 'undefined' && window.matchMedia('(hover: none), (pointer: coarse)').matches
