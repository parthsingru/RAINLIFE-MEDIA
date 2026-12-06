/**
 * The site is one scrolling page; each section has an address: #/about, #/work … and #/
 * for the top. Hash addresses work on any host without server rewrites. Old shared links
 * such as #about still land on the matching section.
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

/** old in-page anchors: arriving on one lands on its section, then the element */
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
const landed: Route = initial()

/** the section the visitor arrived on (home: the top) */
export const getRoute = () => landed

/** an element to bring into view once the page has rendered, if any (read once) */
export function takePending() {
  const p = pending
  pending = null
  return p
}
