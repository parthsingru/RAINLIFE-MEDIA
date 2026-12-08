import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUpRight } from 'lucide-react'
import { APPROACH, EVENTS, INSTAGRAM_URL, IPS, SERVICES, WORK_CATEGORIES, igUrl, ipImage, type SiteEvent } from '../lib/site'
import { PAGES, pageHref } from '../lib/router'
import { scrollToTarget } from '../lib/scroll'
import { prefersReducedMotion } from '../lib/gsap'
import type { SceneKind } from '../three/scenes'
import ShowClip from './ShowClip'
import ThreeStage from './ThreeStage'
import Motif, { motifKeyframes } from './Motif'
import IpBadge from './IpBadge'
import InstagramIcon from './InstagramIcon'

/**
 * The site's copy as panels for the HQ walk: each one stands somewhere in the building
 * (lib/hqPanels.ts says where) and HqWalk maps it there. They are laid out at a fixed
 * width, like a printed sign, so they keep their shape on any screen; the type is sized
 * for that width. Every word here was the sections' own; nothing is added.
 */

const glass =
  'rounded-[28px] border border-lime/25 bg-[rgba(8,9,12,0.8)] p-11 text-paper shadow-[0_0_80px_rgba(185,243,106,0.10),inset_0_0_0_1px_rgba(245,244,239,0.04)]'
const sign = 'p-6 text-paper [text-shadow:0_0_40px_rgba(8,8,8,0.9)]'
const eyebrow = 'eyebrow !text-[18px] !tracking-[0.24em]'
const Dot = ({ pulse = false }: { pulse?: boolean }) => (
  <span className={`inline-block h-3 w-3 rounded-full bg-lime shadow-[0_0_18px_rgba(185,243,106,0.8)] ${pulse ? 'animate-pulse' : ''}`} />
)

const DISCIPLINES = ['Events & Experiences', 'Digital Marketing', 'Photography', 'Videography', 'Social Media', 'Influencer Marketing', 'Brand Collaborations']

/** each discipline's 3D concept visual (the same motion graphics the Work grid used) */
const CONCEPTS: Record<(typeof WORK_CATEGORIES)[number], { kind: SceneKind; title: string }> = {
  'Events & Experiences': { kind: 'beams', title: 'Light & crowd' },
  'Brand Campaigns': { kind: 'monolith', title: 'Form & identity' },
  'Photography & Videography': { kind: 'lens', title: 'Through the lens' },
  'Digital Marketing': { kind: 'growth', title: 'Growth in motion' },
}

const TZ = 'Asia/Kolkata'
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, ...o }).format(new Date(iso))
function dateParts(e: SiteEvent) {
  const lastDay = new Date(Date.parse(e.end) - 1).toISOString()
  const d1 = fmt(e.start, { day: 'numeric' })
  const d2 = fmt(lastDay, { day: 'numeric' })
  const sameMonth = fmt(e.start, { month: 'short' }) === fmt(lastDay, { month: 'short' })
  return {
    days: d1 === d2 ? d1 : sameMonth ? `${d1}–${d2}` : `${d1} ${fmt(e.start, { month: 'short' })} – ${d2}`,
    month: `${fmt(lastDay, { month: 'short' })} ${fmt(lastDay, { year: 'numeric' })}`,
    weekdays: d1 === d2 ? fmt(e.start, { weekday: 'long' }) : `${fmt(e.start, { weekday: 'short' })} – ${fmt(lastDay, { weekday: 'short' })}`,
  }
}
function status(e: SiteEvent, now: number) {
  const s = Date.parse(e.start)
  if (now >= s) return 'On now'
  const days = Math.ceil((s - now) / 86400000)
  return days <= 1 ? 'Tomorrow' : `In ${days} days`
}

/** a muted looping clip that plays only while it shows */
function Loop({ src, poster, label }: { src: string; poster?: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v || prefersReducedMotion()) return
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        if (v.preload !== 'auto') v.preload = 'auto'
        v.play().catch(() => {})
      } else v.pause()
    })
    io.observe(v)
    return () => io.disconnect()
  }, [])
  return <video ref={ref} src={src} poster={poster} muted loop playsInline preload="none" aria-label={label} className="h-full w-full object-cover" />
}

function Events() {
  const [now] = useState(() => Date.now())
  const upcoming = useMemo(() => EVENTS.filter((e) => Date.parse(e.end) > now).sort((a, b) => Date.parse(a.start) - Date.parse(b.start)), [now])
  if (!upcoming.length)
    return (
      <div className={glass}>
        <p className="text-[26px] leading-relaxed text-paper/70">
          New dates are on the way. They land on Instagram first:{' '}
          <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer" className="text-lime underline-offset-4 hover:underline">
            @rainlifemedia
          </a>
          .
        </p>
      </div>
    )
  return (
    <ul className={`${glass} space-y-8`}>
      {upcoming.map((e) => {
        const d = dateParts(e)
        const st = status(e, now)
        const local = e.link?.startsWith('#')
        return (
          <li key={e.name + e.start}>
            <a
              href={e.link ?? INSTAGRAM_URL}
              onClick={(ev) => {
                if (!local) return
                ev.preventDefault()
                scrollToTarget(e.link!)
              }}
              {...(local ? {} : { target: '_blank', rel: 'noreferrer' })}
              data-cursor={e.linkLabel ? 'View' : 'hover'}
              className="group grid grid-cols-[auto_1fr] gap-8"
            >
              {e.poster && (
                <img src={`${import.meta.env.BASE_URL}${e.poster}`} alt={`${e.name} poster`} loading="lazy" className="h-[260px] w-[208px] rounded-lg border border-paper/10 object-cover" />
              )}
              <div className="flex flex-col justify-between">
                <div>
                  <p className="display text-[88px] leading-none tabular-nums transition-colors duration-500 group-hover:text-lime">{d.days}</p>
                  <p className={`${eyebrow} mt-3 text-paper/55`}>
                    {d.month} · {d.weekdays}
                  </p>
                  <p className="display mt-6 text-[44px]">{e.name}</p>
                  <p className="mt-2 text-[22px] text-paper/60">{e.venue ? `${e.venue}, ${e.city}` : e.city}</p>
                </div>
                <div className="mt-6 flex items-center justify-between gap-4">
                  <span className={`rounded-full border px-4 py-2 text-[16px] font-medium uppercase tracking-[0.18em] ${st === 'On now' ? 'border-lime bg-lime text-ink' : 'border-lime/40 text-lime'}`}>{st}</span>
                  <span className="flex items-center gap-3 whitespace-nowrap text-[20px] text-paper/75 transition-colors group-hover:text-lime">
                    {e.linkLabel ?? 'Details'}
                    <span className="grid h-12 w-12 place-items-center rounded-full border border-paper/25 transition-all duration-500 group-hover:rotate-45 group-hover:border-lime group-hover:bg-lime group-hover:text-ink">
                      <ArrowUpRight size={20} />
                    </span>
                  </span>
                </div>
              </div>
            </a>
          </li>
        )
      })}
    </ul>
  )
}

/** the content of each panel, by its id in lib/hqPanels.ts */
export function panelContent(id: string): ReactNode {
  switch (id) {
    case 'step':
      return (
        <div className={glass}>
          <p className={`${eyebrow} mb-6 flex items-center gap-4 text-mist`}>
            <Dot /> Explore
          </p>
          <h2 id="step-inside-title" className="display text-[96px] leading-none">
            Step <span className="text-lime">inside.</span>
          </h2>
          <ul className="mt-10 flex flex-wrap gap-3">
            {PAGES.map((p, i) => (
              <li key={p.id}>
                <a href={pageHref(p.id)} data-cursor="hover" className="group inline-flex items-center gap-3 rounded-full border border-line bg-ink/60 px-5 py-3 text-[20px] transition-colors hover:border-lime hover:text-lime">
                  <span className="tabular-nums text-paper/40 group-hover:text-lime">0{i + 1}</span>
                  {p.label}
                </a>
              </li>
            ))}
          </ul>
          <p className={`${eyebrow} mt-10 inline-flex items-center gap-3 text-paper/50`}>
            <ArrowDown size={18} aria-hidden="true" /> Or keep scrolling
          </p>
        </div>
      )
    case 'about-title':
      return (
        <div className={sign}>
          <p className={`${eyebrow} mb-10 flex items-center gap-4 text-paper/55`}>
            <Dot pulse />
            <span className="text-lime">(01)</span> Who we are
          </p>
          <h2 id="about-title" className="display text-[118px]">
            Creativity isn't just what we do. It's <span className="text-lime">how we think.</span>
          </h2>
          <div className="mt-12 h-[3px] w-full bg-lime shadow-[0_0_24px_rgba(185,243,106,0.7)]" />
        </div>
      )
    case 'about-intro':
      return (
        <div className={glass}>
          <p className={`${eyebrow} text-lime/85`}>A multidisciplinary creative partner</p>
          <p className="mt-8 font-display text-[44px] font-semibold leading-[1.18] tracking-[-0.02em]">RAINLIFE MEDIA is a creative media agency that brings brands, people and culture together.</p>
          <p className="mt-8 text-[24px] leading-relaxed text-paper/70">
            We connect strategy, content and experiences under one roof — from the first idea to the final detail of execution. One partner for the moments people attend, the stories they watch and the
            conversations they share.
          </p>
        </div>
      )
    case 'about-motion':
      return (
        <figure className={`${glass} !p-0 overflow-hidden`}>
          <div className="relative aspect-[16/10] overflow-hidden">
            <ThreeStage kind="beams" variant={1} className="h-full w-full" label="3D motion graphic: stage beams sweeping over a crowd" />
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-10">
              <span className={`${eyebrow} text-paper/65`}>Ideas in motion</span>
              <p className="display text-[72px]">
                One idea. <span className="text-lime">Every detail.</span>
              </p>
            </div>
          </div>
          <figcaption className="flex justify-between gap-6 px-10 py-7 text-[19px] text-paper/60">
            <span>From the first concept to the final cue — produced under one roof.</span>
            <span className={`${eyebrow} !text-[14px] whitespace-nowrap`}>Real-time 3D</span>
          </figcaption>
        </figure>
      )
    case 'disciplines':
      return (
        <div className={sign} aria-label="Our disciplines">
          <ul className="flex flex-wrap items-center justify-center gap-x-8 gap-y-5">
            {DISCIPLINES.map((d, i) => (
              <li key={d} className="display flex items-center gap-8 whitespace-nowrap text-[64px]">
                <span className={i % 2 ? 'text-outline !text-transparent [-webkit-text-stroke:2px_rgba(245,244,239,0.6)]' : ''}>{d}</span>
                {i < DISCIPLINES.length - 1 && <span className="inline-block h-5 w-5 rounded-full bg-lime shadow-[0_0_18px_rgba(185,243,106,0.6)]" />}
              </li>
            ))}
          </ul>
        </div>
      )
    case 'fresh':
      return (
        <div className={glass}>
          <p className={`${eyebrow} flex items-center gap-4 text-lime/85`}>
            <Dot pulse /> Ideas in motion — live
          </p>
          <p className="display mt-8 text-[72px]">
            Fresh from <span className="text-lime">the floor.</span>
          </p>
          <p className="mt-7 text-[24px] leading-relaxed text-paper/65">Moments from our nights and our own festivals, as they happen.</p>
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-cursor="hover"
            className="mt-9 inline-flex items-center gap-3 rounded-full border border-paper/25 px-7 py-4 text-[20px] font-medium transition-colors duration-300 hover:border-lime hover:bg-lime hover:text-ink"
          >
            Follow @rainlifemedia
            <span className="sr-only">(opens Instagram in a new tab)</span>
          </a>
        </div>
      )
    case 'talam':
    case 'santa': {
      const c =
        id === 'talam'
          ? { file: 'talam-dj', label: 'Talam at Raasta Nagpur: a DJ performing behind the decks', caption: 'Talam at Raasta Nagpur, with @raastanagpur', ratio: 'aspect-[720/902]' }
          : { file: 'winteryard-santa', label: 'Winter Yard Festival teaser: Santa is coming to Nagpur, 26 and 27 December', caption: 'Winter Yard Festival, Santa is coming, 26 & 27 Dec', ratio: 'aspect-[9/16]' }
      return (
        <figure>
          <ShowClip src={`${import.meta.env.BASE_URL}img/ideas/${c.file}.mp4`} poster={`${import.meta.env.BASE_URL}img/ideas/${c.file}-poster.webp`} label={c.label} ratio={c.ratio} />
          <figcaption className="mt-4 flex items-center gap-3 rounded-full bg-ink/80 px-4 py-2 text-[15px] text-paper/75">
            <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-lime" />
            {c.caption}
          </figcaption>
        </figure>
      )
    }
    case 'expertise-title':
      return (
        <div className={sign}>
          <p className={`${eyebrow} mb-10 flex items-center gap-4 text-mist`}>
            <span className="text-paper">(02)</span> Our expertise
          </p>
          <h2 id="expertise-title" className="display text-[112px]">
            Five crafts. <span className="text-mist">One crew.</span> No <span className="text-lime">ordinary nights.</span>
          </h2>
        </div>
      )
    case 'work-title':
      return (
        <div className={glass}>
          <p className={`${eyebrow} mb-8 flex items-center gap-4 text-paper/55`}>
            <Dot pulse />
            <span className="text-lime">(04)</span> Our work
          </p>
          <h2 id="work-title" className="display text-[100px]">
            Work that moves <span className="text-lime">people.</span>
          </h2>
          <p className="mt-9 text-[24px] leading-relaxed text-paper/68">
            Events, campaigns, production and digital — four disciplines, one creative standard. Case studies are being prepared; until they're published, each discipline is shown as a real-time 3D
            concept visual.
          </p>
        </div>
      )
    case 'ips-title':
      return (
        <div className={glass}>
          <p className={`${eyebrow} mb-8 flex items-center gap-4 text-mist`}>
            <span className="text-paper">(05)</span> Our IPs
          </p>
          <h2 id="ips-title" className="display text-[110px]">
            Ideas we <span className="text-lime">own.</span>
          </h2>
          <p className="mt-9 text-[24px] leading-relaxed text-paper/68">Beyond client work, RAINLIFE MEDIA builds its own properties. Scroll through them — and follow each one on Instagram.</p>
        </div>
      )
    case 'events-title':
      return (
        <div className={sign}>
          <p className={`${eyebrow} mb-8 flex items-center gap-4 text-paper/55`}>
            <Dot pulse /> Upcoming nights
          </p>
          <h2 id="events-title" className="display text-[140px]">
            Save the <span className="text-lime">date.</span>
          </h2>
        </div>
      )
    case 'events':
      return <Events />
    case 'approach-title':
      return (
        <div className={glass}>
          <p className={`${eyebrow} mb-8 text-mist`}>
            <span className="text-paper">(06)</span> Why Rainlife Media
          </p>
          <h2 id="approach-title" className="display text-[92px]">
            Good ideas deserve great <span className="text-lime">execution.</span>
          </h2>
          <p className="mt-9 text-[24px] leading-relaxed text-paper/65">Five steps, one standard. This is how every RAINLIFE MEDIA project travels from first conversation to lasting impact.</p>
          <p className={`${eyebrow} mt-9 flex items-center gap-4 text-mist`}>
            Keep scrolling <span className="inline-block h-px w-14 bg-lime" />
          </p>
        </div>
      )
    case 'contact':
      return (
        <div className={sign}>
          <p className={`${eyebrow} mb-10 text-mist`}>
            <span className="text-paper">(07)</span> Let's talk
          </p>
          <h2 id="contact-title" className="display text-[124px]">
            Have an idea?
            <br />
            <span className="text-lime">Let's make</span>
            <br />
            it happen.
          </h2>
          <div className="mt-12 flex items-end justify-between gap-10">
            <p className="max-w-[22ch] text-[28px] leading-relaxed text-paper/75">Every great collaboration starts with a conversation.</p>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Connect with us on Instagram (opens in a new tab)"
              data-cursor="hover"
              className="group relative grid h-[200px] w-[200px] shrink-0 place-items-center rounded-full bg-lime text-ink shadow-[0_0_60px_rgba(185,243,106,0.45)]"
            >
              <svg viewBox="0 0 200 200" aria-hidden="true" className="absolute inset-0 h-full w-full [animation:spin-slow_22s_linear_infinite]">
                <defs>
                  <path id="hq-cta-circle" d="M100,100 m-82,0 a82,82 0 1,1 164,0 a82,82 0 1,1 -164,0" />
                </defs>
                <text className="fill-ink font-sans text-[11px] font-semibold uppercase tracking-[0.32em]">
                  <textPath href="#hq-cta-circle">Connect with us · Connect with us · Connect with us ·</textPath>
                </text>
              </svg>
              <span className="relative flex flex-col items-center gap-1 transition-transform duration-500 group-hover:scale-110">
                <ArrowUpRight size={40} strokeWidth={1.4} className="transition-transform duration-500 group-hover:rotate-45" />
                <span className="font-display text-[15px] font-bold uppercase tracking-tight">Connect with us</span>
              </span>
            </a>
          </div>
        </div>
      )
  }
  const svc = /^service-(\d)$/.exec(id)
  if (svc) {
    const s = SERVICES[+svc[1]]
    return (
      <div className={glass}>
        <style>{motifKeyframes}</style>
        <div className="mb-7 h-[150px] border-b border-line pb-6">
          <Motif kind={s.motif} on />
        </div>
        <p className={`${eyebrow} text-lime`}>{s.no}</p>
        <h3 className="display mt-4 text-[58px]">{s.title}</h3>
        <p className="mt-6 text-[25px] leading-snug text-paper">{s.short}</p>
        <p className="mt-4 text-[20px] leading-relaxed text-paper/62">{s.long}</p>
        <ul className="mt-6 flex flex-wrap gap-2">
          {s.tags.map((t) => (
            <li key={t} className={`${eyebrow} !text-[14px] border border-paper/20 px-4 py-2 text-paper/75`}>
              {t}
            </li>
          ))}
        </ul>
      </div>
    )
  }
  const work = /^work-(\d)$/.exec(id)
  if (work) {
    const n = +work[1]
    const cat = WORK_CATEGORIES[n]
    const c = CONCEPTS[cat]
    return (
      <figure className={`${glass} !p-0 overflow-hidden`}>
        <div className="relative aspect-[4/5] overflow-hidden">
          <ThreeStage kind={c.kind} variant={0} className="h-full w-full" label={`3D concept visual for ${cat}: ${c.title}`} />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink/90 to-transparent" />
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-9">
            <div className="flex items-start justify-between">
              <span className={`${eyebrow} !text-[13px] rounded-full border border-paper/30 bg-ink/70 px-4 py-2 text-paper/85`}>Concept visual</span>
              <span className={`${eyebrow} !text-[14px] text-paper/55`}>{String(n + 1).padStart(2, '0')}</span>
            </div>
            <div>
              <p className={`${eyebrow} !text-[15px] text-lime`}>{cat}</p>
              <p className="display mt-4 text-[56px]">{c.title}</p>
              <p className="mt-4 text-[17px] leading-relaxed text-paper/65">Real-time 3D concept. Project case study coming soon.</p>
            </div>
          </div>
        </div>
        <figcaption className="flex items-center justify-between px-9 py-6 text-[17px] text-paper/60">
          <span>{cat}</span>
          <span className={`${eyebrow} !text-[12px]`}>3D concept · case study soon</span>
        </figcaption>
      </figure>
    )
  }
  const ip = /^ip-(\d)$/.exec(id)
  if (ip) {
    const n = +ip[1]
    const p = IPS[n]
    const film = p.media.find((m) => /\.(mp4|webm)$/i.test(m.src))
    const still = p.media.find((m) => !/\.(mp4|webm)$/i.test(m.src))
    return (
      <div className={`${glass} !p-0 overflow-hidden`} style={{ boxShadow: `0 0 90px ${p.tones[0]}33` }}>
        <div className="relative aspect-[16/10] overflow-hidden bg-ink-2">
          {film ? (
            <Loop src={ipImage(p, film.src)} poster={film.poster ? ipImage(p, film.poster) : undefined} label={film.alt} />
          ) : still ? (
            <img src={ipImage(p, still.src)} alt={still.alt} loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full w-full place-items-center" style={{ background: `radial-gradient(70% 70% at 50% 40%, ${p.tones[0]}40, transparent 70%), radial-gradient(60% 60% at 70% 80%, ${p.tones[1]}26, transparent 70%)` }}>
              <IpBadge ip={p} decorative className="h-40 w-40" />
            </div>
          )}
        </div>
        <div className="p-10">
          <p className={`${eyebrow} flex flex-wrap items-center gap-4 text-lime`}>
            <IpBadge ip={p} decorative className="h-14 w-14" />
            <span>
              Rainlife Media IP · {String(n + 1).padStart(2, '0')}/{String(IPS.length).padStart(2, '0')}
            </span>
            {p.media.length === 0 && <span className="rounded-full border border-paper/25 px-3 py-1 !text-[13px] text-paper/70">Imagery coming soon</span>}
          </p>
          <h3 className="display mt-6 text-[78px]">{p.name}</h3>
          <a
            href={igUrl(p.handle)}
            target="_blank"
            rel="noopener noreferrer"
            data-cursor="hover"
            className="group mt-8 inline-flex items-center gap-3 rounded-full border border-paper/25 px-6 py-3.5 text-[20px] font-medium transition-colors duration-300 hover:border-lime hover:bg-lime hover:text-ink"
          >
            <InstagramIcon size={20} strokeWidth={1.7} /> @{p.handle}
            <ArrowUpRight size={20} />
            <span className="sr-only">(opens Instagram in a new tab)</span>
          </a>
        </div>
      </div>
    )
  }
  const step = /^step-(\d)$/.exec(id)
  if (step) {
    const a = APPROACH[+step[1]]
    return (
      <article className={`${glass} relative overflow-hidden`}>
        <span aria-hidden="true" className="display pointer-events-none absolute -right-4 -top-6 text-[260px] text-transparent [-webkit-text-stroke:2px_rgba(245,244,239,0.12)]">
          {a.no}
        </span>
        <p className={`${eyebrow} relative mb-6 text-lime`}>Step {a.no}</p>
        <h3 className="display relative text-[76px]">{a.title}</h3>
        <p className="relative mt-6 text-[23px] leading-relaxed text-paper/70">{a.text}</p>
      </article>
    )
  }
  return null
}

/** page anchors a panel carries besides its room's (links elsewhere on the site point at these) */
export function panelAnchor(id: string) {
  if (id === 'santa') return 'winteryard'
  const ip = /^ip-(\d)$/.exec(id)
  if (ip) return `ip-${IPS[+ip[1]].slug}`
  return undefined
}
