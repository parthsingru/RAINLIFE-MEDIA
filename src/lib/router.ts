import { useSyncExternalStore } from 'react'

/**
 * One page per section, addressed by the hash: #/about, #/work … and #/ for home.
 * Hash addresses work on any host (GitHub Pages, a sub-folder, a plain file server)
 * without server rewrites. A plain #anchor (no slash) is still an in-page jump and never
 * changes the page; old shared links such as #about open the matching page.
 */
export const PAGES = [
  { id: 'about', label: 'About', title: 'About', blurb: 'Who we are and what drives us.' },
  { id: 'expertise', label: 'Expertise', title: 'Expertise', blurb: 'Five disciplines, one creative team.' },
  { id: 'work', label: 'Work', title: 'Work', blurb: 'Projects, campaigns and productions.' },
  { id: 'ips', label: 'IPs', title: 'Our IPs', blurb: 'Rangrez Holi, Winter Yard Festival and RainLife Studios.' },
  { id: 'events', label: 'Events', title: 'Events', blurb: 'Upcoming nights and where to find them.' },
  { id: 'approach', label: 'Approach', title: 'Approach', blurb: 'How an idea becomes an experience.' },
  { id: 'contact', label: 'Contact', title: 'Contact', blurb: 'Start the conversation.' },
] as const

export type PageId = (typeof PAGES)[number]['id']
export type Route = 'home' | PageId

const ids = PAGES.map((p) => p.id) as readonly string[]
const isPage = (s: string): s is PageId => ids.includes(s)

/** in-page anchors that live on another page: jumping to one opens that page first */
const ANCHOR_PAGE: Record<string, PageId> = { winteryard: 'about' }

export const pageHref = (r: Route) => (r === 'home' ? '#/' : `#/${r}`)

function parse(hash: string): Route | null {
  const m = /^#\/([a-z-]*)/.exec(hash)
  if (!m) return null
  return isPage(m[1]) ? m[1] : 'home'
}

function initial(): Route {
  if (typeof window === 'undefined') return 'home'
  const h = window.location.hash
  const r = parse(h)
  if (r) return r
  const legacy = h.slice(1)
  if (isPage(legacy)) {
    history.replaceState(null, '', pageHref(legacy))
    return legacy
  }
  if (ANCHOR_PAGE[legacy]) {
    pending = legacy
    return ANCHOR_PAGE[legacy]
  }
  return 'home'
}

let pending: string | null = null
let current: Route = initial()
const listeners = new Set<() => void>()

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const r = parse(window.location.hash)
    if (r === null || r === current) return
    current = r
    listeners.forEach((l) => l())
  })
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useRoute = () => useSyncExternalStore(subscribe, () => current, () => 'home' as Route)
export const getRoute = () => current

/**
 * Go to a page, and optionally to an element on it (by id) once it has rendered.
 * Returns false when the element is already on the current page (the caller scrolls).
 */
export function navigate(to: Route, anchorId?: string) {
  if (to === current) return false
  pending = anchorId ?? null
  window.location.hash = pageHref(to)
  return true
}

/** jump to an in-page anchor that may live on another page */
export function navigateToAnchor(id: string) {
  const page = ANCHOR_PAGE[id]
  if (page && page !== current) return navigate(page, id)
  return false
}

/** the element to bring into view after a page change, if any (read once) */
export function takePending() {
  const p = pending
  pending = null
  return p
}
