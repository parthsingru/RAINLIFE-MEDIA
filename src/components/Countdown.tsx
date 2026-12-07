import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { centreOn } from '../lib/scroll'

/**
 * Winter Yard Festival countdown: a card bottom-left over the hero; past the hero it
 * becomes a small "18d" pill docked in the header bar, so it never floats over the copy. It counts down to
 * 26 December (Nagpur time), says "on now" during the two festival days, and removes
 * itself once the festival is over. Clicking it scrolls to the festival teaser clip.
 * Only one number changes per second, written straight to the DOM (no React re-render).
 */
const START = Date.parse('2026-12-26T00:00:00+05:30')
const END = Date.parse('2026-12-28T00:00:00+05:30')
const KEY = 'rlm-countdown-closed'

type Phase = 'before' | 'live' | 'over'
const phaseAt = (now: number): Phase => (now < START ? 'before' : now < END ? 'live' : 'over')
const pad = (n: number) => String(n).padStart(2, '0')

export default function Countdown({ ready }: { ready: boolean }) {
  const [phase, setPhase] = useState<Phase>(() => phaseAt(Date.now()))
  const [closed, setClosed] = useState(() => {
    try {
      return sessionStorage.getItem(KEY) === '1'
    } catch {
      return false
    }
  })
  const cells = useRef<(HTMLSpanElement | null)[]>([])
  const [compact, setCompact] = useState(() => window.scrollY > window.innerHeight * 0.5)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => {
    const on = () => setCompact(window.scrollY > window.innerHeight * 0.5)
    // the header's slot exists once the page has mounted
    const id = requestAnimationFrame(() => {
      setSlot(document.getElementById('nav-slot'))
      on()
    })
    window.addEventListener('scroll', on, { passive: true })
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('scroll', on)
    }
  }, [])

  useEffect(() => {
    if (closed || phase === 'over') return
    const tick = () => {
      const now = Date.now()
      const p = phaseAt(now)
      if (p !== phase) return setPhase(p)
      if (p !== 'before') return
      const s = Math.max(0, Math.floor((START - now) / 1000))
      const v = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60]
      v.forEach((n, i) => {
        const el = cells.current[i]
        const t = i === 0 ? String(n) : pad(n)
        if (el && el.textContent !== t) el.textContent = t
      })
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [phase, closed, compact, slot])

  if (closed || phase === 'over') return null

  const close = () => {
    setClosed(true)
    try {
      sessionStorage.setItem(KEY, '1')
    } catch {
      /* storage blocked: closes for this page view only */
    }
  }
  // land with the festival clip centred on screen (or just below the nav if it's taller)
  const go = () => {
    centreOn('winteryard')
  }

  if (compact) {
    if (!slot) return null
    return createPortal(
      <button
        type="button"
        onClick={go}
        aria-label={phase === 'live' ? 'Winter Yard Festival is on now: watch the teaser' : 'Winter Yard Festival, 26 and 27 December: watch the teaser'}
        title="Winter Yard Festival · 26 & 27 Dec"
        data-cursor="Watch"
        className={`group flex items-center gap-2 rounded-full border border-lime/40 bg-ink/80 px-3 py-1.5 text-paper transition-colors hover:border-lime ${ready ? '' : 'pointer-events-none opacity-0'}`}
      >
        <span className="relative grid h-2 w-2 place-items-center">
          <span className="absolute h-2 w-2 animate-ping rounded-full bg-lime/60" />
          <span className="h-1.5 w-1.5 rounded-full bg-lime" />
        </span>
        {phase === 'live' ? (
          <span className="eyebrow text-[0.62rem] text-lime">On now</span>
        ) : (
          <span className="flex items-baseline gap-0.5 tabular-nums">
            <span
              ref={(el) => {
                cells.current[0] = el
              }}
              className="display text-sm leading-none transition-colors group-hover:text-lime"
            />
            <span className="text-[0.6rem] text-paper/50">d</span>
            <span className="eyebrow ml-2 hidden text-[0.58rem] text-paper/60 xl:inline">Winter Yard</span>
          </span>
        )}
      </button>,
      slot,
    )
  }

  return (
    <aside
      aria-label="Winter Yard Festival countdown"
      aria-hidden={!ready}
      inert={!ready}
      className={`fixed bottom-20 left-4 z-[130] flex items-stretch overflow-hidden rounded-2xl border border-lime/30 bg-ink/90 text-paper shadow-[0_10px_40px_rgba(0,0,0,0.5),0_0_30px_rgba(185,243,106,0.12)] transition-[opacity,transform] duration-700 ease-[var(--ease-out-expo)] md:bottom-28 md:left-7 ${
        ready ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-6 opacity-0'
      }`}
    >
      <button
        type="button"
        onClick={go}
        data-cursor="Watch"
        className="group flex items-center gap-4 py-3 pl-4 pr-3 text-left"
      >
        <span className="relative grid h-2 w-2 place-items-center">
          <span className="absolute h-2 w-2 animate-ping rounded-full bg-lime/60" />
          <span className="h-1.5 w-1.5 rounded-full bg-lime" />
        </span>
        <span>
          <span className="eyebrow block text-[0.58rem] text-lime">
            {phase === 'live' ? 'On now · Nagpur' : 'Winter Yard Festival · 26 & 27 Dec'}
          </span>
          {phase === 'live' ? (
            <span className="display mt-1 block text-lg transition-colors group-hover:text-lime">
              Winter Yard Festival
            </span>
          ) : (
            <span className="mt-1 flex items-baseline gap-2.5 tabular-nums" aria-live="off">
              {['d', 'h', 'm', 's'].map((u, i) => (
                <span key={u} className="flex items-baseline gap-0.5">
                  <span
                    ref={(el) => {
                      cells.current[i] = el
                    }}
                    className="display text-xl leading-none transition-colors group-hover:text-lime"
                  />
                  <span className="text-[0.62rem] text-paper/45">{u}</span>
                </span>
              ))}
            </span>
          )}
        </span>
      </button>
      <button
        type="button"
        onClick={close}
        aria-label="Hide the festival countdown"
        className="grid w-9 place-items-center border-l border-paper/10 text-paper/40 transition-colors hover:text-lime"
      >
        <X size={14} />
      </button>
    </aside>
  )
}
