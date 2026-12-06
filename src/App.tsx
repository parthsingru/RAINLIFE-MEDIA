import { useCallback, useEffect, useState } from 'react'
import { ScrollTrigger } from './lib/gsap'
import { centreOn, initSmoothScroll, jumpToTop, remeasure } from './lib/scroll'
import { PAGES, takePending, useRoute, type Route } from './lib/router'
import NextPage from './components/NextPage'
import Explore from './sections/Explore'
import Gallery from './sections/Gallery'
import Intro from './components/Intro'
import Nav from './components/Nav'
import Cursor from './components/Cursor'
import SoundToggle from './components/SoundToggle'
import Countdown from './components/Countdown'
import BeatGlow from './components/BeatGlow'
import Hero from './sections/Hero'
import HomeJourney from './components/HomeJourney'
import PageTransition from './components/PageTransition'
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

/** one page per section; the home page keeps the walk-in, the hero and the manifesto */
function Page({ route, ready }: { route: Route; ready: boolean }) {
  switch (route) {
    case 'home':
      return (
        <HomeJourney ready={ready}>
          <Hero ready={ready} />
          <Manifesto ready={ready} />
          <Gallery ready={ready} />
          <Explore ready={ready} />
        </HomeJourney>
      )
    case 'about':
      return <About ready={ready} />
    case 'expertise':
      return <Expertise ready={ready} />
    case 'work':
      return <Work ready={ready} />
    case 'ips':
      return <Ips ready={ready} />
    case 'events':
      return <Events ready={ready} />
    case 'approach':
      return <Approach ready={ready} />
    case 'contact':
      return <Contact ready={ready} />
  }
}

export default function App() {
  const route = useRoute()
  const [introDone, setIntroDone] = useState(false)
  const onIntroDone = useCallback(() => setIntroDone(true), [])
  // the walk-in belongs to the home page: it plays (once per session) when home is first
  // opened, and a visitor who lands on another page goes straight to it
  const [homeSeen, setHomeSeen] = useState(route === 'home')
  if (route === 'home' && !homeSeen) setHomeSeen(true)
  const ready = route !== 'home' || introDone

  useEffect(() => initSmoothScroll(), [])

  // a new page: start at its top, name the tab, re-measure once it has rendered, then
  // bring a requested element (e.g. the Winter Yard teaser) into view
  useEffect(() => {
    jumpToTop()
    const page = PAGES.find((p) => p.id === route)
    document.title = page ? `${page.title} — ${SITE}` : HOME_TITLE
    if (!ready) return
    const id = window.setTimeout(() => {
      ScrollTrigger.refresh()
      remeasure()
      const anchor = takePending()
      if (anchor) window.setTimeout(() => centreOn(anchor), 60)
    }, 120)
    document.fonts?.ready.then(() => {
      ScrollTrigger.refresh()
      remeasure()
    })
    return () => window.clearTimeout(id)
  }, [route, ready])

  return (
    <>
      {homeSeen && <Intro onDone={onIntroDone} />}
      {testFlags.monitor && <FrameMonitor />}
      <PageTransition route={route} />
      <Cursor />
      <SoundToggle />
      <Countdown ready={ready} />
      <BeatGlow ready={ready} />
      <Nav ready={ready} route={route} />
      <main id="main" key={route}>
        <Page route={route} ready={ready} />
      </main>
      {route !== 'home' && <NextPage current={route} />}
      <Footer />
    </>
  )
}
