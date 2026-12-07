import { useEffect, useRef, useState } from 'react'
import { gsap, osPrefersReducedMotion, prefersReducedMotion, setReducedMotion } from '../lib/gsap'
import { startScroll, stopScroll } from '../lib/scroll'
import { venueInput, venueLoad, venueMeta, venueRun, whenVenue } from '../lib/venue'
import { playSoundtrack, primeSoundtrack, probeSoundtrack, scanBeep } from '../lib/soundtrack'
import Logo from './Logo'
import { testFlags } from '../lib/testflags'

/** seconds the first-person walk takes, plaza → box office → gate → crowd */
const WALK = 20
/** seconds of the closing drone shot (rising over the crowd, fireworks) after the walk */
const DRONE = 6.5
/** seconds after pressing Enter before the walk starts */
const START = 0.2
const CAPTIONS = [
  { kicker: 'Arrival', text: 'Tonight, you’re on the list.' },
  { kicker: 'Box office', text: 'Your pass to the night.' },
  { kicker: 'The way in', text: 'Every detail, produced.' },
  { kicker: 'Showtime', text: 'This is RAINLIFE MEDIA.' },
] as const
/** when each caption is on screen, as intro values — from the venue's measured beats */
const captionTimes = () => {
  const m = venueMeta
  return [
    [0.02, m.boxAt - 0.06],
    [m.boxAt + 0.06, m.boxEnd + 0.02],
    [m.scanAt + 0.04, m.dropAt - 0.04],
    [m.dropAt + 0.01, 0.97],
  ] as const
}
/** seconds from pressing Enter to the drop — the soundtrack is cued to hit its drop here */
const leadIn = () => START + venueMeta.dropAt * WALK

const timecode = (s: number) => {
  const f = Math.floor((s % 1) * 24)
  const sec = Math.floor(s)
  return `00:00:${String(sec).padStart(2, '0')}:${String(f).padStart(2, '0')}`
}

/**
 * Opening film. A first-person walk into a RAINLIFE MEDIA production: the
 * runway and gate, the LED tunnel, then the open-air show — rendered live by
 * the 3D venue behind the hero, framed here with letterbox bars, captions and
 * a viewfinder HUD. Skippable; shown once per session (add ?intro=1 to replay);
 * skipped for reduced motion. Without WebGL it falls back to a logo reveal.
 */
export default function Intro({ onDone }: { onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const tl = useRef<gsap.core.Timeline | null>(null)
  const skipFn = useRef<() => void>(() => {})
  const enterFn = useRef<(sound: boolean) => void>(() => {})
  const done = useRef(false)
  /**
   * 'loading' (Enter already works) → 'waiting' (Enter pressed, the 3D still loading: it
   * starts by itself the moment it's ready) or 'gate' (loaded) → 'playing'
   */
  const [phase, setPhase] = useState<'loading' | 'waiting' | 'gate' | 'playing'>('loading')
  const [hasSound, setHasSound] = useState(false)
  /** the 3D show is taking a while (slow phone connection): say so, keep waiting */
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    const el = root.current
    if (!el) return
    const q = gsap.utils.selector(el)
    let killed = false

    const finish = () => {
      venueRun.paused = false
      if (done.current) return
      done.current = true
      // mark as seen only once it has actually played (StrictMode runs effects twice in dev)
      sessionStorage.setItem('rlm-intro', '1')
      startScroll()
      onDone()
    }
    const hide = () => {
      el.style.display = 'none'
    }

    const force = new URLSearchParams(window.location.search).has('intro')
    const seen = sessionStorage.getItem('rlm-intro') === '1'
    if (prefersReducedMotion() || (seen && !force)) {
      Object.assign(venueInput, { intro: 1, drone: 0, home: 1 })
      hide()
      finish()
      return
    }

    stopScroll()
    window.scrollTo(0, 0)
    venueInput.intro = 0
    venueInput.drone = 0
    venueInput.home = 0
    venueInput.office = 0
    venueInput.scroll = 0
    // the cover hides the venue until Enter: don't spend the GPU drawing it
    venueRun.paused = true

    // loading counter: follows the venue's real progress, eased so it never jumps
    const shown = { p: 0 }
    const pct = q('[data-load-pct]')
    const bar = q('[data-load-bar]')
    const tick = () => {
      const goal = Math.max(venueLoad.p, Math.min(0.18, shown.p + 0.002))
      shown.p += (goal - shown.p) * 0.08
      const v = Math.min(100, Math.round(shown.p * 100))
      pct.forEach((e) => (e.textContent = String(v).padStart(2, '0')))
      gsap.set(bar, { scaleX: shown.p })
    }
    gsap.ticker.add(tick)
    const loader = { kill: () => gsap.ticker.remove(tick) }
    skipFn.current = () => {
      Object.assign(venueInput, { intro: 1, drone: 0, home: 1 })
      hide()
      finish()
    }

    /** the real thing: walk-in through the live 3D venue */
    const walkIn = () => {
      const drive = { u: 0 }
      const tc = q('[data-timecode]')[0]
      const bar = q('[data-progress]')
      const t = gsap.timeline()
      t.to(q('[data-cover]'), { autoAlpha: 0, duration: 1.1, ease: 'power2.inOut' }, 0)
        .fromTo(q('[data-hud]'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8 }, 0.5)
        .to(
          drive,
          {
            u: 1,
            duration: WALK,
            ease: 'none',
            onUpdate: () => {
              venueInput.intro = drive.u
              gsap.set(bar, { scaleX: drive.u })
              if (tc) tc.textContent = timecode(drive.u * WALK)
            },
          },
          START,
        )
      /** timeline seconds for an intro value */
      const at = (u: number) => START + u * WALK
      const m = venueMeta
      const end = START + WALK
      captionTimes().forEach(([a, b], i) => {
        const cap = q(`[data-cap="${i}"]`)
        // the last line stays up through the drone shot
        const outAt = i === CAPTIONS.length - 1 ? end + DRONE - 1.4 : at(b)
        t.fromTo(
          cap,
          { autoAlpha: 0, y: 28 },
          { autoAlpha: 1, y: 0, duration: 0.8, ease: 'expo.out' },
          at(a),
        ).to(cap, { autoAlpha: 0, y: -18, duration: 0.5, ease: 'power2.in' }, outAt)
      })
      // ticket + wristband collected at the box office
      const passAt = at(m.boxAt + (m.boxEnd - m.boxAt) * 0.8)
      t.fromTo(q('[data-pass]'), { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.35, ease: 'expo.out' }, passAt)
        .to(q('[data-pass]'), { autoAlpha: 0, duration: 0.4 }, passAt + 1.8)
      // wristband scan at the gate
      const scanAt = at(m.scanAt)
      t.call(scanBeep, [], scanAt)
        .fromTo(q('[data-scan]'), { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.35, ease: 'expo.out' }, scanAt)
        .to(q('[data-scan]'), { autoAlpha: 0, duration: 0.4 }, scanAt + 1.6)
      // white-out on the drop as you step out of the tunnel
      t.fromTo(
        q('[data-flash]'),
        { opacity: 0.45 },
        { opacity: 0, duration: 0.7, ease: 'power2.out', immediateRender: false },
        at(m.dropAt),
      )
      // closing drone shot: lift off over the crowd, fireworks over the stage
      t.to(venueInput, { drone: 1, duration: DRONE, ease: 'none' }, end)
      const out = end + DRONE
      t.to(q('[data-hud]'), { autoAlpha: 0, duration: 0.5 }, out - 0.9)
        .to(q('[data-bar-top]'), { yPercent: -100, duration: 1.1, ease: 'expo.inOut' }, out - 0.9)
        .to(q('[data-bar-bot]'), { yPercent: 100, duration: 1.1, ease: 'expo.inOut' }, out - 0.9)
        // hand the camera to the page: the drone's last frame is exactly the journey's
        // first, so the page opens on the same aerial shot and scrolling flies on from it
        .call(() => Object.assign(venueInput, { home: 1, drone: 0, scroll: 0 }), [], out - 0.7)
        .call(finish, [], out - 0.5)
        .call(hide, [], out + 0.3)

      skipFn.current = () => {
        t.kill()
        gsap.to(venueInput, { intro: 1, drone: 0, home: 1, duration: 1.4, ease: 'power2.inOut' })
        gsap.to(q('[data-cap], [data-hud], [data-cover], [data-scan], [data-pass]'), { autoAlpha: 0, duration: 0.3 })
        gsap.to(q('[data-bar-top]'), { yPercent: -100, duration: 0.9, ease: 'expo.inOut' })
        gsap.to(q('[data-bar-bot]'), { yPercent: 100, duration: 0.9, ease: 'expo.inOut', onComplete: hide })
        gsap.delayedCall(0.5, finish)
      }
      return t
    }

    /** fallback when WebGL is unavailable: a simple logo reveal */
    const logoOnly = () => {
      Object.assign(venueInput, { intro: 1, drone: 0, home: 1 })
      gsap.set(q('[data-bar-top], [data-bar-bot], [data-load]'), { autoAlpha: 0 })
      const t = gsap
        .timeline({ defaults: { ease: 'expo.out' } })
        .fromTo(q('[data-logo]'), { scale: 1.12, opacity: 0, filter: 'blur(14px)' }, { scale: 1, opacity: 1, filter: 'blur(0px)', duration: 1.3 })
        .to(q('[data-logo]'), { opacity: 0, y: -16, duration: 0.6, ease: 'power3.in' }, '+=0.5')
        .to(el, { clipPath: 'inset(0 0 100% 0)', duration: 1.0, ease: 'expo.inOut' }, '-=0.15')
        .call(hide)
      t.call(finish, [], t.duration() - 0.9)
      skipFn.current = () => t.progress(1)
      return t
    }

    // the walk-in waits at the door for a click — that click is also what lets
    // the browser start the soundtrack. Enter works straight away: pressed before the
    // 3D has finished loading, the walk-in starts by itself the moment it's ready
    const sound = probeSoundtrack()
    let soundOk = false
    void sound.then((ok) => {
      soundOk = ok
      if (!killed) setHasSound(ok)
    })
    let loaded = false
    let pending: boolean | null = null
    const begin = (withSound: boolean) => {
      setPhase('playing')
      venueRun.paused = false
      // start walking at once; the music joins in parallel (it re-syncs itself to the
      // walk if the first notes take a moment), so Enter never feels stuck
      if (withSound && soundOk) void playSoundtrack(leadIn())
      if (killed || done.current) return
      tl.current = walkIn()
    }
    enterFn.current = (withSound) => {
      enterFn.current = () => {}
      if (loaded) return begin(withSound)
      pending = withSound
      if (withSound) primeSoundtrack()
      setPhase('waiting')
    }
    // on a slow connection (a phone on mobile data) the 3D can take a while to arrive:
    // keep waiting for it and say so, rather than dropping to the logo-only fallback.
    // Only a real WebGL failure, or a very long wait, skips the walk-in.
    const slowId = window.setTimeout(() => !killed && setSlow(true), 7000)
    const timeout = new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), 60000))
    Promise.race([whenVenue(), timeout]).then((status) => {
      window.clearTimeout(slowId)
      if (killed || done.current) return
      if (status !== 'ready') {
        venueRun.paused = false
        loader.kill()
        tl.current = logoOnly()
        return
      }
      loaded = true
      // let the counter reach 100 before it goes
      window.setTimeout(() => loader.kill(), 900)
      if (pending !== null) begin(pending)
      else setPhase('gate')
    })

    return () => {
      killed = true
      venueRun.paused = false
      window.clearTimeout(slowId)
      loader.kill()
      tl.current?.kill()
    }
  }, [onDone])

  return (
    <div
      ref={root}
      role="presentation"
      data-nohud={testFlags.hud ? undefined : ''}
      className="fixed inset-0 z-[150] overflow-hidden"
      // (the hud=0 test switch also drops this clip mask, a full-screen layer over the 3D)
      style={testFlags.hud ? { clipPath: 'inset(0 0 0% 0)' } : undefined}
    >
      {!testFlags.hud && (
        <style>{'[data-nohud] [data-hud],[data-nohud] [data-cap],[data-nohud] [data-pass],[data-nohud] [data-scan],[data-nohud] [data-flash]{display:none!important}'}</style>
      )}
      {/* flash as the show starts */}
      <div data-flash className="pointer-events-none absolute inset-0 bg-paper opacity-0" />

      {/* cover: shown while the venue loads (and for the no-WebGL fallback) */}
      <div data-cover className="grain absolute inset-0 z-[5] overflow-hidden bg-ink">
        {/* stage light leaking in: two slow soft beams and a low glow, no hard edges */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="intro-beam absolute -top-[20%] left-[18%] h-[140%] w-[34vmax] origin-top -rotate-[18deg] bg-[linear-gradient(to_bottom,rgba(185,243,106,0.16),rgba(185,243,106,0.03)_55%,transparent_80%)] blur-3xl" />
          <div className="intro-beam intro-beam-b absolute -top-[20%] right-[14%] h-[140%] w-[30vmax] origin-top rotate-[16deg] bg-[linear-gradient(to_bottom,rgba(123,92,255,0.15),rgba(123,92,255,0.03)_55%,transparent_80%)] blur-3xl" />
          <div className="intro-glow absolute bottom-[-30vmax] left-1/2 h-[60vmax] w-[90vmax] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(185,243,106,0.12),transparent)]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.65))]" />
        </div>

        {/* corner marks, like a camera viewfinder */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-5 md:inset-10">
          {['left-0 top-0 border-l border-t', 'right-0 top-0 border-r border-t', 'bottom-0 left-0 border-b border-l', 'bottom-0 right-0 border-b border-r'].map((c) => (
            <span key={c} className={`absolute h-6 w-6 border-paper/25 md:h-9 md:w-9 ${c}`} />
          ))}
        </div>
        <p className="eyebrow absolute left-8 top-8 flex items-center gap-2.5 text-paper/55 md:left-16 md:top-14">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-lime" /> Live · Open-air production
        </p>

        <div className="relative grid h-full place-items-center">
          <div className="flex flex-col items-center">
            <div data-logo className="intro-logo">
              <Logo className="w-[min(70vw,420px)]" alt="RAINLIFE MEDIA" />
            </div>
            <p className="intro-rise eyebrow mt-7 text-center text-paper/50 [animation-delay:0.5s]">We make ideas move people</p>

            <div data-load className="intro-rise mt-14 flex min-h-28 flex-col items-center gap-4 [animation-delay:0.8s]">
              <div className={`flex flex-col items-center gap-4 transition-opacity duration-500 ${phase === 'playing' ? 'opacity-0' : 'opacity-100'}`}>
                <button
                  type="button"
                  autoFocus
                  disabled={phase === 'waiting' || phase === 'playing'}
                  onClick={() => enterFn.current(hasSound)}
                  className="group relative flex items-center gap-3 overflow-hidden rounded-full border border-lime/60 bg-lime/10 px-8 py-3.5 text-sm font-medium uppercase tracking-[0.18em] text-paper transition-colors hover:bg-lime hover:text-ink disabled:cursor-wait"
                  data-cursor="hover"
                >
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime opacity-70" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-lime group-hover:bg-ink" />
                  </span>
                  {phase === 'waiting' ? (
                    <span>
                      Opening the doors <span data-load-pct className="tabular-nums">00</span>%
                    </span>
                  ) : hasSound ? (
                    'Enter with sound'
                  ) : (
                    'Enter the show'
                  )}
                </button>
                {hasSound && phase !== 'waiting' && (
                  <button
                    type="button"
                    disabled={phase === 'playing'}
                    onClick={() => enterFn.current(false)}
                    className="eyebrow text-paper/50 transition-colors hover:text-lime"
                  >
                    Enter without sound
                  </button>
                )}
                {osPrefersReducedMotion() && phase !== 'waiting' && (
                  <button
                    type="button"
                    disabled={phase === 'playing'}
                    onClick={() => setReducedMotion(true)}
                    className="eyebrow text-paper/40 transition-colors hover:text-lime"
                  >
                    Reduce motion
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* loading readout along the bottom */}
        <div
          className={`absolute inset-x-8 bottom-8 flex items-end gap-5 transition-opacity duration-700 md:inset-x-16 md:bottom-12 ${phase === 'loading' || phase === 'waiting' ? 'opacity-100' : 'opacity-0'}`}
          aria-hidden="true"
        >
          <p className="display text-3xl tabular-nums text-paper md:text-5xl">
            <span data-load-pct>00</span>
            <span className="text-lime">%</span>
          </p>
          <div className="mb-2 flex-1 md:mb-3">
            <p className="eyebrow mb-2 text-paper/45">{slow ? 'Loading the 3D show — worth the wait' : 'Setting the stage'}</p>
            <span className="relative block h-px w-full overflow-hidden bg-paper/15">
              <span data-load-bar className="absolute inset-0 origin-left scale-x-0 bg-lime" />
            </span>
          </div>
          <span className="w-24 md:w-40" />
        </div>
      </div>

      {/* letterbox + viewfinder HUD */}
      <div data-bar-top className="absolute inset-x-0 top-0 h-[9vh] bg-ink md:h-[11vh]">
        <div data-hud className="container-x invisible flex h-full items-center justify-between">
          <p className="eyebrow flex items-center gap-2.5 text-paper/80">
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-lime" /> POV — Rainlife Media live
          </p>
          <p data-timecode className="eyebrow hidden tabular-nums text-paper/50 sm:block">
            00:00:00:00
          </p>
        </div>
      </div>
      <div data-bar-bot className="absolute inset-x-0 bottom-0 h-[9vh] bg-ink md:h-[11vh]">
        <div data-hud className="container-x invisible flex h-full items-center gap-6 !pr-36 md:!pr-48">
          <span className="relative block h-px flex-1 overflow-hidden bg-paper/15">
            <span data-progress className="absolute inset-0 origin-left scale-x-0 bg-lime" />
          </span>
        </div>
      </div>

      {/* pass collected at the box office */}
      <div
        data-pass
        aria-hidden="true"
        className="pointer-events-none invisible absolute left-1/2 top-[11vh] -translate-x-1/2 md:top-[13vh]"
      >
        <div className="flex items-center gap-3 rounded-full border border-lime/50 bg-ink/85 px-5 py-2.5">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-lime text-[11px] font-bold text-ink">✓</span>
          <span className="eyebrow text-paper">Ticket + wristband collected</span>
        </div>
      </div>

      {/* wristband scan at the gate */}
      <div
        data-scan
        aria-hidden="true"
        className="pointer-events-none invisible absolute left-1/2 top-[11vh] -translate-x-1/2 md:top-[13vh]"
      >
        <div className="flex items-center gap-3 rounded-full border border-lime/50 bg-ink/85 px-5 py-2.5">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-lime text-[11px] font-bold text-ink">✓</span>
          <span className="eyebrow text-paper">Wristband scanned — All access</span>
        </div>
      </div>

      {CAPTIONS.map((c, i) => (
        <div
          key={i}
          data-cap={i}
          aria-hidden="true"
          className="container-x pointer-events-none invisible absolute inset-x-0 bottom-[12vh] md:bottom-[13vh] md:flex md:flex-col md:items-end md:text-right"
        >
          <p className="eyebrow mb-3 text-lime">{c.kicker}</p>
          <p className="display max-w-[22ch] text-[7vw] text-paper [text-shadow:0_4px_30px_rgba(0,0,0,0.6)] md:text-[2.6vw]">{c.text}</p>
        </div>
      ))}

      <button
        type="button"
        onClick={() => skipFn.current()}
        className="eyebrow absolute bottom-[3vh] right-6 z-10 border-b border-paper/30 pb-1 text-paper/70 transition-colors hover:border-lime hover:text-lime md:bottom-[4.5vh] md:right-12"
      >
        Skip intro
      </button>
    </div>
  )
}
