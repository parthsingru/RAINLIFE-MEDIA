import { useCallback, useEffect, useState } from 'react'
import { ScrollTrigger } from './lib/gsap'
import { initSmoothScroll } from './lib/scroll'
import Intro from './components/Intro'
import Nav from './components/Nav'
import Cursor from './components/Cursor'
import SoundToggle from './components/SoundToggle'
import Countdown from './components/Countdown'
import BeatGlow from './components/BeatGlow'
import Hero from './sections/Hero'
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

export default function App() {
  const [ready, setReady] = useState(false)
  const onIntroDone = useCallback(() => setReady(true), [])

  useEffect(() => initSmoothScroll(), [])

  // once every section has registered its triggers, measure everything again
  // (fonts loading late can also shift layout)
  useEffect(() => {
    if (!ready) return
    const id = window.setTimeout(() => ScrollTrigger.refresh(), 120)
    document.fonts?.ready.then(() => ScrollTrigger.refresh())
    return () => window.clearTimeout(id)
  }, [ready])

  return (
    <>
      <Intro onDone={onIntroDone} />
      {testFlags.monitor && <FrameMonitor />}
      <Cursor />
      <SoundToggle />
      <Countdown ready={ready} />
      <BeatGlow ready={ready} />
      <Nav ready={ready} />
      <main id="main">
        <Hero ready={ready} />
        <About ready={ready} />
        <Expertise ready={ready} />
        <Manifesto ready={ready} />
        <Work ready={ready} />
        <Ips ready={ready} />
        <Events ready={ready} />
        <Approach ready={ready} />
        <Contact ready={ready} />
      </main>
      <Footer />
    </>
  )
}
