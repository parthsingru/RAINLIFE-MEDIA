import { useCallback, useEffect, useState } from 'react'
import { ScrollTrigger } from './lib/gsap'
import { centreOn, initSmoothScroll, jumpToElement, remeasure, scrollToTarget } from './lib/scroll'
import { PAGES, getRoute, takePending, type Route } from './lib/router'
import StepInside from './sections/StepInside'
import Gallery from './sections/Gallery'
import Intro from './components/Intro'
import Nav from './components/Nav'
import Cursor from './components/Cursor'
import SoundToggle from './components/SoundToggle'
import Countdown from './components/Countdown'
import BeatGlow from './components/BeatGlow'
import Hero from './sections/Hero'
import HomeJourney from './components/HomeJourney'
import HqWalk from './components/HqWalk'
import About from './sections/About'
import Expertise from './sections/Expertise'
import Manifesto from './sections/Manifesto'
import Work from './sections/Work'
import Ips from './sections/Ips'
import Events from './sections/Events'
import Approach from './sections/Approach'
import Contact from './sections/Contact'
import Footer from './sections/Footer'

import FrameMonitor from './components/FrameMonitor'
import { testFlags } from './lib/testflags'

const SITE = 'RAINLIFE MEDIA'
const HOME_TITLE = `${SITE} — We make ideas move people`

/**
 * One scrolling site in two 3D worlds: the show (hero, manifesto, gallery), then from
 * "Step inside" the RAINLIFE MEDIA HQ, every section in its own room. The addresses #/about, #/work … scroll to their section.
 */
function Site({ ready }: { ready: boolean }) {
  return (
    <>
      <HomeJourney ready={ready}>
        <Hero ready={ready} />
        <Manifesto ready={ready} />
        <Gallery ready={ready} />
      </HomeJourney>
      <HqWalk ready={ready}>
        <StepInside ready={ready} />
        <About ready={ready} />
        <Expertise ready={ready} />
        <Work ready={ready} />
        <Ips ready={ready} />
        <Events ready={ready} />
        <Approach ready={ready} />
        <Contact ready={ready} />
      </HqWalk>
    </>
  )
}

/** the section a #/… address points at (home: the top) */
const targetOf = (hash: string): Route => {
  const m = /^#\/([a-z-]*)/.exec(hash)
  const id = m?.[1] ?? ''
  return (PAGES.find((p) => p.id === id)?.id ?? 'home') as Route
}
const goTo = (r: Route) => (r === 'home' ? scrollToTarget(0) : scrollToTarget(`#${r}`))

export default function App() {
  // the address the visitor arrived on
  const [landed] = useState<Route>(() => getRoute())
  const [introDone, setIntroDone] = useState(false)
  const onIntroDone = useCallback(() => setIntroDone(true), [])
  // the walk-in plays (once per session) for a visitor arriving at the top; one who
  // arrives on a section's address goes straight to it
  const ready = landed !== 'home' || introDone
  const [active, setActive] = useState<Route>(landed)

  useEffect(() => initSmoothScroll(), [])

  // links to sections scroll there (and keep the address), back/forward too
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href^="#/"]') as HTMLAnchorElement | null
      if (!a) return
      e.preventDefault()
      const href = a.getAttribute('href') || '#/'
      if (href !== window.location.hash) history.pushState(null, '', href)
      goTo(targetOf(href))
    }
    const onPop = () => goTo(targetOf(window.location.hash))
    document.addEventListener('click', onClick)
    window.addEventListener('popstate', onPop)
    return () => {
      document.removeEventListener('click', onClick)
      window.removeEventListener('popstate', onPop)
    }
  }, [])

  // once rendered: re-measure, then bring the arrival section (or a requested element,
  // e.g. the Winter Yard teaser) into view
  useEffect(() => {
    document.title = HOME_TITLE
    if (!ready) return
    const id = window.setTimeout(() => {
      ScrollTrigger.refresh()
      remeasure()
      if (landed !== 'home') jumpToElement(landed)
      const anchor = takePending()
      if (anchor) window.setTimeout(() => centreOn(anchor), 60)
    }, 160)
    document.fonts?.ready.then(() => {
      ScrollTrigger.refresh()
      remeasure()
    })
    return () => window.clearTimeout(id)
  }, [ready, landed])

  // which section is on screen, for the nav
  useEffect(() => {
    if (!ready) return
    const triggers = [
      ScrollTrigger.create({
        trigger: '#journey',
        start: 'top 50%',
        end: 'bottom 50%',
        refreshPriority: -2,
        onToggle: (self) => self.isActive && setActive('home'),
      }),
      ...PAGES.map((p) =>
        ScrollTrigger.create({
          trigger: `#${p.id}`,
          start: 'top 50%',
          end: 'bottom 50%',
          refreshPriority: -2,
          onToggle: (self) => self.isActive && setActive(p.id),
        }),
      ),
    ]
    return () => triggers.forEach((t) => t.kill())
  }, [ready])

  return (
    <>
      {landed === 'home' && <Intro onDone={onIntroDone} />}
      {testFlags.monitor && <FrameMonitor />}
      <Cursor />
      <SoundToggle />
      <Countdown ready={ready} />
      <BeatGlow ready={ready} />
      <Nav ready={ready} route={active} />
      <main id="main">
        <Site ready={ready} />
      </main>
      <Footer />
    </>
  )
}
