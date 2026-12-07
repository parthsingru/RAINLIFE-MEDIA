import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Plus } from 'lucide-react'
import { SERVICES, type Service } from '../lib/site'
import { gsap, ScrollTrigger, isTouch } from '../lib/gsap'
import { useReveal } from '../lib/useReveal'
import Motif, { motifKeyframes } from '../components/Motif'

/**
 * Each service title has its own hover signature (class `fx-<motif>`):
 *  beams    → a lime light sweeps through the letters
 *  graph    → letters lift with a growing underline
 *  aperture → tracking opens up like an iris
 *  network  → turns lime and slides right as a glowing node lights up before it
 *  grid     → title flips over to its lime twin
 *
 * Desktop: row heights never change (no layout shift under pinned sections);
 * details fade in beside the title and a motif card follows the cursor.
 * Touch: rows are an accordion.
 */
const FX_CSS = `
${motifKeyframes}
.svc-title { position: relative; display: inline-block; transition: transform .8s var(--ease-out-expo), letter-spacing .8s var(--ease-out-expo), color .5s; }
.fx-beams .svc-title { background: linear-gradient(100deg, #F5F4EF 0 38%, #B9F36A 46% 54%, #F5F4EF 62% 100%) 100% 0 / 300% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; transition: background-position 1.2s var(--ease-out-expo); }
.fx-beams.is-on .svc-title { background-position: 0% 0; }
.fx-graph .svc-title::after { content: ''; position: absolute; left: 0; bottom: 0.02em; height: 0.06em; width: 100%; background: #B9F36A; transform: scaleX(0); transform-origin: left; transition: transform .9s var(--ease-out-expo); }
.fx-graph.is-on .svc-title { transform: translateY(-0.06em); }
.fx-graph.is-on .svc-title::after { transform: scaleX(1); }
.fx-aperture.is-on .svc-title { letter-spacing: 0.01em; color: #B9F36A; }
.fx-network .svc-title::before { content: ''; position: absolute; left: -0.36em; top: 50%; width: 0.16em; height: 0.16em; margin-top: -0.08em; border-radius: 50%; background: #B9F36A; box-shadow: 0 0 0.3em rgba(185,243,106,.7); transform: scale(0); transition: transform .8s var(--ease-out-expo); }
.fx-network.is-on .svc-title { color: #B9F36A; transform: translateX(0.32em); }
.fx-network.is-on .svc-title::before { transform: scale(1); }
.fx-grid .svc-flip { position: relative; display: inline-block; overflow: hidden; vertical-align: top; }
.fx-grid .svc-flip > span { display: block; transition: transform .8s var(--ease-out-expo); }
.fx-grid .svc-flip > span + span { position: absolute; top: 100%; left: 0; color: #B9F36A; }
.fx-grid.is-on .svc-flip > span { transform: translateY(-100%); }
.svc-list:hover .svc-row:not(.is-on) .svc-dim { opacity: .28; }
`

function Title({ s }: { s: Service }) {
  if (s.motif === 'grid')
    return (
      <span className="svc-flip">
        <span className="svc-title">{s.title}</span>
        <span aria-hidden="true" className="svc-title">
          {s.title}
        </span>
      </span>
    )
  return <span className="svc-title">{s.title}</span>
}

function Row({
  s,
  on,
  touch,
  onEnter,
  onToggle,
}: {
  s: Service
  on: boolean
  touch: boolean
  onEnter: () => void
  onToggle: () => void
}) {
  const panelId = `svc-panel-${s.no}`
  return (
    <li className={`svc-row fx-${s.motif} relative border-t border-line ${on ? 'is-on' : ''}`} onPointerEnter={onEnter}>
      <h3>
        <button
          type="button"
          onClick={onToggle}
          onFocus={onEnter}
          aria-expanded={on}
          aria-controls={panelId}
          className="svc-dim grid w-full grid-cols-[2.2rem_1fr_auto] items-center gap-3 py-7 text-left transition-opacity duration-500 md:grid-cols-[5rem_minmax(0,1fr)_minmax(0,20rem)_3.5rem] md:gap-8 md:py-10"
        >
          <span className={`font-sans text-xs font-medium tracking-[0.2em] transition-colors duration-500 ${on ? 'text-lime' : 'text-mist'}`}>
            {s.no}
          </span>
          <span className="display text-[7vw] leading-[0.95] text-paper md:text-[3vw]">
            <Title s={s} />
          </span>
          {/* desktop inline detail (no layout change) */}
          <span
            className={`hidden text-[0.95rem] leading-relaxed text-paper/70 transition-all duration-700 ease-[var(--ease-out-expo)] md:block ${
              on ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
            }`}
          >
            {s.short}
          </span>
          <span
            className={`grid h-10 w-10 place-items-center justify-self-end rounded-full border transition-all duration-500 md:h-14 md:w-14 ${
              on ? 'rotate-45 border-lime bg-lime text-ink' : 'border-paper/20 text-paper'
            }`}
          >
            <Plus size={18} strokeWidth={1.5} />
          </span>
        </button>
      </h3>
      {/* touch accordion */}
      <div
        id={panelId}
        role="region"
        aria-label={s.title}
        className="grid transition-[grid-template-rows] duration-700 ease-[var(--ease-out-expo)] md:hidden"
        style={{ gridTemplateRows: on && touch ? '1fr' : '0fr' }}
      >
        <div className="overflow-hidden">
          <div className="pb-9 pl-[2.95rem]">
            <p className="text-lg leading-snug text-paper">{s.short}</p>
            <p className="mt-4 leading-relaxed text-paper/60">{s.long}</p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {s.tags.map((t) => (
                <li key={t} className="eyebrow border border-paper/15 px-3 py-2 text-[0.6rem] text-paper/70">
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </li>
  )
}

export default function Expertise({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<number>(-1)
  const [touch] = useState(isTouch)
  useReveal(root, [ready])

  // cursor-following detail card (desktop)
  useEffect(() => {
    const el = card.current
    const sec = root.current
    if (!el || !sec || touch) return
    const xTo = gsap.quickTo(el, 'x', { duration: 0.7, ease: 'power3' })
    const yTo = gsap.quickTo(el, 'y', { duration: 0.7, ease: 'power3' })
    const move = (e: PointerEvent) => {
      const w = el.offsetWidth || 304
      // content may still be hidden on the first move, so never assume less than the filled card
      const h = Math.max(el.offsetHeight, 390)
      // sit above the pointer (keeps the hovered title readable); flip below near the top edge
      const x = e.clientX + 32 + w > window.innerWidth - 16 ? e.clientX - w - 32 : e.clientX + 32
      const above = e.clientY - h - 56
      const y = above > 16 ? above : Math.min(e.clientY + 56, window.innerHeight - h - 16)
      xTo(x)
      yTo(y)
    }
    sec.addEventListener('pointermove', move)
    return () => sec.removeEventListener('pointermove', move)
  }, [touch])

  // touch accordion changes page height → re-measure pinned sections below
  useEffect(() => {
    if (!touch) return
    const t = window.setTimeout(() => ScrollTrigger.refresh(), 750)
    return () => window.clearTimeout(t)
  }, [active, touch])

  const current = active >= 0 ? SERVICES[active] : null

  return (
    <section ref={root} id="expertise" data-theme="dark" className="relative bg-ink py-28 md:py-40" aria-labelledby="expertise-title">
      <style>{FX_CSS}</style>
      <div className="container-x">
        <div className="mb-16 grid gap-8 md:mb-24 md:grid-cols-12">
          <p data-reveal className="eyebrow flex items-center gap-3 text-mist md:col-span-4">
            <span className="text-paper">(02)</span> Our expertise
          </p>
          <div className="md:col-span-8">
            <h2 id="expertise-title" data-reveal-lines className="display text-[10vw] text-paper md:text-[4.4vw]">
              <span className="line-mask">
                <span className="line-inner">Five crafts.</span>
              </span>{' '}
              <span className="line-mask">
                <span className="line-inner text-mist">One crew.</span>
              </span>{' '}
              <span className="line-mask">
                <span className="line-inner">
                  No <span className="text-lime">ordinary nights.</span>
                </span>
              </span>
            </h2>
          </div>
        </div>

        <ul className="svc-list border-b border-line" onPointerLeave={() => !touch && setActive(-1)}>
          {SERVICES.map((s, i) => (
            <Row
              key={s.no}
              s={s}
              on={active === i}
              touch={touch}
              onEnter={() => !touch && setActive(i)}
              onToggle={() => setActive((a) => (a === i ? -1 : i))}
            />
          ))}
        </ul>
      </div>

      {/* on the body: the section itself is laid onto a wall in the HQ (a transformed layer) */}
      {!touch &&
        createPortal(
        <div
          ref={card}
          aria-hidden="true"
          className={`pointer-events-none fixed left-0 top-0 z-[60] hidden w-[19rem] border border-line bg-ink-2/95 p-5 transition-[opacity,scale] duration-500 ease-[var(--ease-out-expo)] md:block ${
            current ? 'scale-100 opacity-100' : 'scale-90 opacity-0'
          }`}
        >
          {SERVICES.map((s, i) => (
            <div key={s.no} className={i === active ? 'block' : 'hidden'}>
              <div className="mb-4 aspect-[200/140] border-b border-line pb-4">
                <Motif kind={s.motif} on={i === active} />
              </div>
              <p className="eyebrow mb-2 text-lime">
                {s.no} — {s.title}
              </p>
              <p className="text-sm leading-relaxed text-paper/70">{s.long}</p>
              <p className="mt-3 text-[0.7rem] uppercase tracking-[0.14em] text-mist">{s.tags.join(' · ')}</p>
            </div>
          ))}
        </div>,
          document.body,
        )}
    </section>
  )
}
