import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { APPROACH, EVENTS, INSTAGRAM_URL, IPS, SERVICES, WORK_CATEGORIES, igUrl, ipImage, type SiteEvent } from '../lib/site'
import { scrollToTarget } from '../lib/scroll'
import { prefersReducedMotion } from '../lib/gsap'
import type { SceneKind } from '../three/scenes'
import ShowClip from './ShowClip'
import ThreeStage from './ThreeStage'
import IpBadge from './IpBadge'
import InstagramIcon from './InstagramIcon'
import { HQ_ROOM_LIST } from '../lib/hqRooms'
import { PAGES } from '../lib/router'

/**
 * The site's copy as panels for the HQ walk: each one stands somewhere in the building
 * (lib/hqPanels.ts says where) and HqWalk maps it there. They are laid out at a fixed
 * width, like a printed sign, so they keep their shape on any screen; the type is sized
 * for that width. Every word here was the sections' own; nothing is added.
 *
 * The look is the building's own wayfinding: square-cut plates with crop marks at the
 * corners, a signage strip across the top (the section's number on a block of the room's
 * colour, its name, the room) in a monospaced face, then the headline. Each room keeps its
 * own accent, the same light it is lit with in 3D.
 */

/** each room's accent: the colour of its light in the 3D HQ */
const TONE = {
  lobby: '#b9f36a',
  link: '#b9f36a',
  studio: '#4fd1ff',
  screening: '#b9f36a',
  events: '#ff9a4a',
  brand: '#b9f36a',
} as const
type Tone = (typeof TONE)[keyof typeof TONE]
const accent = (c: string) => ({ '--a': c }) as CSSProperties

/** small caps in the signage face */
const mono = 'font-mono uppercase tracking-[0.18em]'

/** crop marks at a plate's four corners, in the room's colour */
const Corners = () => (
  <span aria-hidden="true" className="pointer-events-none absolute inset-0">
    {['left-3 top-3 border-l-2 border-t-2', 'right-3 top-3 border-r-2 border-t-2', 'bottom-3 left-3 border-b-2 border-l-2', 'bottom-3 right-3 border-b-2 border-r-2'].map((c) => (
      <span key={c} className={`absolute h-6 w-6 border-[color:var(--a)] ${c}`} />
    ))}
  </span>
)

/** a sign plate: matte, square cut, a hairline edge and the room's colour at the corners */
function Plate({ tone, className = '', children }: { tone: Tone; className?: string; children: ReactNode }) {
  return (
    <div style={accent(tone)} className={`relative rounded-[4px] border border-paper/12 bg-[rgba(9,10,13,0.9)] px-11 pb-11 pt-9 text-paper shadow-[0_30px_90px_rgba(0,0,0,0.55)] ${className}`}>
      <Corners />
      {children}
    </div>
  )
}

/** the signage strip across a plate's top: number block, section name, the room */
const Strip = ({ no, label, room }: { no?: string; label: string; room: string }) => (
  <div className="mb-8 flex items-stretch justify-between gap-6 border-b border-[color:var(--a)]/35 pb-5">
    <p className="flex items-center gap-5">
      {no && <span className="grid h-[52px] min-w-[52px] place-items-center bg-[var(--a)] px-2 font-mono text-[22px] font-bold text-ink">{no}</span>}
      <span className={`${mono} text-[19px] text-paper/85`}>{label}</span>
    </p>
    <p className={`${mono} self-center text-right text-[14px] leading-relaxed text-paper/40`}>
      Rainlife HQ
      <br />
      <span className="text-[color:var(--a)]/80">{room}</span>
    </p>
  </div>
)

/** a headline, its last words in the room's colour */
const Title = ({ id, size, lead, hi }: { id?: string; size: string; lead: ReactNode; hi: ReactNode }) => (
  <h2 id={id} className={`display leading-[0.95] tracking-[-0.035em] ${size}`}>
    {lead} <span className="text-[color:var(--a)]">{hi}</span>
  </h2>
)

/** a hologram: the studio's cyan light, see-through, one slow soft sweep (no flicker) */
const holoCls =
  'relative overflow-hidden rounded-[4px] border border-[#4fd1ff]/45 bg-[linear-gradient(180deg,rgba(79,209,255,0.10),rgba(79,209,255,0.03)_60%,rgba(79,209,255,0.14))] px-11 pb-11 pt-9 text-paper shadow-[0_0_90px_rgba(79,209,255,0.22),inset_0_0_60px_rgba(79,209,255,0.10)] [text-shadow:0_0_18px_rgba(79,209,255,0.55)]'
const Sweep = ({ tone = 'rgba(79,209,255,0.10)' }: { tone?: string }) => (
  <span
    aria-hidden="true"
    className="pointer-events-none absolute inset-x-0 -top-1/3 h-1/3 [animation:holo-sweep_9s_ease-in-out_infinite] motion-reduce:hidden"
    style={{ background: `linear-gradient(180deg, transparent, ${tone}, transparent)` }}
  />
)
/** the events room's hologram: the same, in its warm light */
const holoWarm =
  'relative overflow-hidden rounded-[4px] border border-[#ff9a4a]/45 bg-[linear-gradient(180deg,rgba(255,154,74,0.12),rgba(12,8,5,0.55)_55%,rgba(255,154,74,0.14))] px-11 pb-11 pt-9 text-paper shadow-[0_0_90px_rgba(255,154,74,0.22),inset_0_0_60px_rgba(255,154,74,0.10)] [text-shadow:0_0_18px_rgba(255,154,74,0.45)]'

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
function Loop({ src, poster, label, fit = 'cover' }: { src: string; poster?: string; label: string; fit?: 'cover' | 'contain' }) {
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
  return <video ref={ref} src={src} poster={poster} muted loop playsInline preload="none" aria-label={label} className={`relative h-full w-full ${fit === 'contain' ? 'object-contain' : 'object-cover'}`} />
}

/** the upcoming nights, like a departures board: one row each */
function EventList() {
  const [now] = useState(() => Date.now())
  const upcoming = useMemo(() => EVENTS.filter((e) => Date.parse(e.end) > now).sort((a, b) => Date.parse(a.start) - Date.parse(b.start)), [now])
  if (!upcoming.length)
    return (
      <p className="mt-8 text-[28px] leading-snug text-paper/70">
        New dates are on the way. They land on Instagram first:{' '}
        <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer" className="text-[color:var(--a)] underline-offset-4 hover:underline">
          @rainlifemedia
        </a>
        .
      </p>
    )
  return (
    <ul className="mt-8 divide-y divide-paper/10 border-y border-paper/10">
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
              className="group grid grid-cols-[auto_1fr] items-center gap-7 py-6 transition-colors"
            >
              {e.poster && (
                <img src={`${import.meta.env.BASE_URL}${e.poster}`} alt={`${e.name} poster`} loading="lazy" className="h-[170px] w-[136px] rounded-[3px] object-cover ring-1 ring-paper/15 transition group-hover:ring-[color:var(--a)]" />
              )}
              <div>
                <p className="flex items-baseline gap-4">
                  <span className="font-mono text-[60px] font-bold leading-none tabular-nums text-[color:var(--a)]">{d.days}</span>
                  <span className={`${mono} text-[17px] text-paper/55`}>{d.month}</span>
                </p>
                <p className="display mt-3 text-[36px] tracking-[-0.03em] group-hover:text-[color:var(--a)]">{e.name}</p>
                <p className="mt-3 flex items-center gap-4 text-[22px] text-paper/60">
                  <span className={`${mono} px-3 py-1 text-[14px] font-bold ${st === 'On now' ? 'bg-[var(--a)] text-ink' : 'border border-[color:var(--a)]/60 text-[color:var(--a)]'}`}>{st}</span>
                  {e.venue ? `${e.venue}, ${e.city}` : e.city}
                  <ArrowUpRight size={22} className="ml-auto transition-transform duration-500 group-hover:rotate-45 group-hover:text-[color:var(--a)]" />
                </p>
              </div>
            </a>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * An IP inside its hologram: over the pedestal only the logo hologram shows (drawn in the
 * 3D room); point at it (or tap it, or tab to it) and the IP's content lights up inside it.
 */
function IpHolo({ n }: { n: number }) {
  const p = IPS[n]
  const [hover, setHover] = useState(false)
  const [tapped, setTapped] = useState(false)
  const [focus, setFocus] = useState(false)
  const open = hover || tapped || focus
  const film = p.media.find((m) => /\.(mp4|webm)$/i.test(m.src))
  const still = p.media.find((m) => !/\.(mp4|webm)$/i.test(m.src))
  const tone = p.tones[0]
  return (
    <div
      className="relative"
      style={accent(tone)}
      data-cursor="View"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(false)}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a')) return
        setTapped((t) => !t)
      }}
      onFocus={() => setFocus(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setFocus(false)}
    >
      {/* the content, inside the hologram: lit only while you point at it */}
      <div
        className="relative overflow-hidden rounded-[4px] border text-paper transition-[opacity,transform] duration-700 ease-out"
        style={{
          opacity: open ? 1 : 0,
          transform: open ? 'scale(1)' : 'scale(0.96)',
          borderColor: `${tone}88`,
          background: `linear-gradient(180deg, ${tone}2e, rgba(8,9,12,0.72) 45%, ${tone}22)`,
          boxShadow: `0 0 90px ${tone}55, inset 0 0 60px ${tone}22`,
          textShadow: `0 0 18px ${tone}88`,
        }}
      >
        <Corners />
        <div className="px-8 pt-7">
          <Strip no="05" label={`Our IPs · ${String(n + 1).padStart(2, '0')}/${String(IPS.length).padStart(2, '0')}`} room="IP hall" />
        </div>
        <div className="relative mx-8 aspect-[16/10] overflow-hidden rounded-[2px] bg-ink-2/60 ring-1 ring-paper/10">
          {film ? (
            <>
              {/* a tall clip shown whole, over a soft blur of its own poster */}
              {film.fit === 'contain' && film.poster && (
                <img src={ipImage(p, film.poster)} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl" />
              )}
              <Loop src={ipImage(p, film.src)} poster={film.poster ? ipImage(p, film.poster) : undefined} label={film.alt} fit={film.fit} />
            </>
          ) : still ? (
            <img src={ipImage(p, still.src)} alt={still.alt} loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full w-full place-items-center" style={{ background: `radial-gradient(70% 70% at 50% 40%, ${tone}40, transparent 70%), radial-gradient(60% 60% at 70% 80%, ${p.tones[1]}26, transparent 70%)` }}>
              <IpBadge ip={p} decorative className="h-28 w-28" />
            </div>
          )}
          {p.media.length === 0 && <span className={`${mono} absolute left-4 top-4 border border-paper/25 bg-ink/75 px-3 py-1 text-[12px] text-paper/80`}>Imagery coming soon</span>}
        </div>
        <div className="flex items-center justify-between gap-4 px-8 py-6">
          <h3 className="display flex items-center gap-3 text-[40px] leading-tight tracking-[-0.03em]">
            <IpBadge ip={p} decorative className="h-12 w-12 shrink-0" />
            {p.name}
          </h3>
          <a
            href={igUrl(p.handle)}
            target="_blank"
            rel="noopener noreferrer"
            data-cursor="hover"
            aria-label={`@${p.handle} on Instagram (opens in a new tab)`}
            className="grid h-14 w-14 shrink-0 place-items-center rounded-[3px] border border-paper/25 transition-colors hover:border-[color:var(--a)] hover:bg-[var(--a)] hover:text-ink"
          >
            <InstagramIcon size={22} strokeWidth={1.7} />
          </a>
        </div>
      </div>
      {/* until then: the IP's name under the hologram, and how to open it */}
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Show ${p.name}`}
        onClick={(e) => {
          e.stopPropagation()
          setTapped((t) => !t)
        }}
        className="absolute inset-x-0 bottom-3 mx-auto flex w-max flex-col items-center gap-3 transition-opacity duration-500"
        style={{ opacity: open ? 0 : 1, pointerEvents: open ? 'none' : 'auto' }}
      >
        <span className="display text-[34px] tracking-[-0.03em] text-paper" style={{ textShadow: `0 0 24px ${tone}` }}>
          {p.name}
        </span>
        <span className={`${mono} flex items-center gap-3 border px-5 py-2 text-[14px] text-paper/85`} style={{ borderColor: `${tone}99`, background: 'rgba(8,9,12,0.6)' }}>
          <span className="inline-block h-2 w-2" style={{ background: tone }} />
          <span className="hidden [@media(hover:hover)]:inline">Hover the hologram</span>
          <span className="[@media(hover:hover)]:hidden">Tap the hologram</span>
        </span>
      </button>
    </div>
  )
}

/** the content of each panel, by its id in lib/hqPanels.ts */
export function panelContent(id: string, narrow = false): ReactNode {
  switch (id) {
    case 'about': {
      // the entrance: a welcome over the reception, the building's directory beside it.
      // It builds itself as you walk up to it (HqWalk sets data-in on the panel): the rule
      // draws, the lines rise, the directory fills floor by floor, the disciplines follow
      const d = (n: number) => ({ '--d': n }) as CSSProperties
      const rooms = HQ_ROOM_LIST.slice(2).map((r, n) => ({ no: String(n + 2).padStart(2, '0'), name: r.name, what: PAGES.find((P) => P.id === r.id)?.title ?? '' }))
      const lines: [ReactNode, number][] = [
        ["Creativity isn't", 150],
        ['just what we do.', 260],
        [<>It's <span className="text-[color:var(--a)]">how we think.</span></>, 370],
      ]
      return (
        <Plate tone={TONE.lobby} className="overflow-hidden">
          {/* a soft lime light from the top left, as if the reception were lit */}
          <span aria-hidden="true" className="rv pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(185,243,106,0.16),transparent_65%)]" style={d(0)} />
          <Strip no="01" label="Who we are" room="Lobby" />
          <div className={`relative grid gap-12 ${narrow ? 'grid-cols-1' : 'grid-cols-[1fr_330px]'}`}>
            <div>
              <p className={`${mono} rv flex items-center gap-4 text-[17px] text-[color:var(--a)]`} style={d(60)}>
                <span className="rv-rule inline-block h-[2px] w-16 bg-[var(--a)]" style={d(60)} />
                Welcome to Rainlife HQ
              </p>
              <h2 id="about-title" className={`display mt-6 leading-[0.94] tracking-[-0.035em] ${narrow ? "text-[72px]" : "whitespace-nowrap text-[78px]"}`}>
                {lines.map(([l, n], k) => (
                  <span key={k} className="rv-line">
                    <span style={d(n)}>{l}</span>
                  </span>
                ))}
              </h2>
              <p className="rv mt-9 max-w-[40ch] text-[30px] leading-[1.4] text-paper/72" style={d(560)}>
                RAINLIFE MEDIA is a creative media agency that brings brands, people and culture together, from the first idea to the final detail.
              </p>
            </div>
            {/* the building's directory, as in any lobby */}
            <div className={`rv border-[color:var(--a)]/25 ${narrow ? 'border-t pt-8' : 'border-l pl-10'}`} style={d(420)}>
              <p className={`${mono} text-[14px] text-paper/45`}>Directory</p>
              <p className={`${mono} mt-3 flex items-center gap-3 text-[15px] text-[color:var(--a)]`}>
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--a)] shadow-[0_0_12px_var(--a)]" />
                You are here · Lobby
              </p>
              <ol className="mt-6 space-y-0" aria-label="Rooms of the RAINLIFE MEDIA HQ">
                {rooms.map((r, n) => (
                  <li key={r.no} className="rv flex items-baseline gap-4 border-b border-paper/10 py-[11px]" style={d(520 + n * 90)}>
                    <span className="font-mono text-[15px] text-[color:var(--a)]/80">{r.no}</span>
                    <span className="text-[22px] font-semibold tracking-tight">{r.name}</span>
                    <span className={`${mono} ml-auto text-[12px] text-paper/45`}>{r.what}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
          <ul className="relative mt-11 flex flex-wrap gap-2.5" aria-label="Our disciplines">
            {DISCIPLINES.map((x, n) => (
              <li key={x} className={`${mono} rv border border-paper/20 bg-paper/[0.03] px-4 py-2 text-[14px] text-paper/80`} style={d(900 + n * 70)}>
                {x}
              </li>
            ))}
          </ul>
        </Plate>
      )
    }
    case 'fresh': {
      const clips = [
        { file: 'talam-dj', label: 'Talam at Raasta Nagpur: a DJ performing behind the decks', caption: 'Talam at Raasta Nagpur', ratio: 'aspect-[4/5]' },
        { file: 'winteryard-santa', label: 'Winter Yard Festival teaser: Santa is coming to Nagpur, 26 and 27 December', caption: 'Winter Yard Festival, 26 & 27 Dec', ratio: 'aspect-[4/5]' },
      ]
      return (
        <Plate tone={TONE.link}>
          <Strip label="Live" room="Glass link" />
          <div className={`grid items-center gap-9 ${narrow ? 'grid-cols-1' : 'grid-cols-[1fr_auto]'}`}>
            <div>
              <Title size="text-[70px]" lead="Fresh from" hi="the floor." />
              <p className="mt-5 text-[26px] leading-snug text-paper/65">Moments from our nights and our own festivals.</p>
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-cursor="hover"
                className={`${mono} mt-8 inline-flex items-center gap-3 border border-[color:var(--a)]/60 px-6 py-3 text-[16px] transition-colors duration-300 hover:bg-[var(--a)] hover:text-ink`}
              >
                <InstagramIcon size={20} strokeWidth={1.7} /> @rainlifemedia
                <span className="sr-only">(opens Instagram in a new tab)</span>
              </a>
            </div>
            <div className="flex gap-4">
              {clips.map((c) => (
                <figure key={c.file} className="w-[230px]">
                  <ShowClip src={`${import.meta.env.BASE_URL}img/ideas/${c.file}.mp4`} poster={`${import.meta.env.BASE_URL}img/ideas/${c.file}-poster.webp`} label={c.label} ratio={c.ratio} />
                  <figcaption className={`${mono} mt-3 text-[12px] leading-relaxed text-paper/55`}>{c.caption}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </Plate>
      )
    }
    case 'expertise':
      return (
        <div className={holoCls} style={accent(TONE.studio)}>
          <Sweep />
          <Corners />
          <Strip no="02" label="Our expertise" room="Studio" />
          <Title id="expertise-title" size="text-[78px]" lead="Five crafts." hi="One crew." />
          <ol className="mt-8 divide-y divide-[#4fd1ff]/20 border-y border-[#4fd1ff]/20">
            {SERVICES.map((s) => (
              <li key={s.no} className="grid grid-cols-[72px_1fr] gap-x-5 py-4">
                <span className="pt-1.5 font-mono text-[22px] font-bold text-[color:var(--a)]">{s.no}</span>
                <div>
                  <h3 className="display text-[36px] tracking-[-0.03em]">{s.title}</h3>
                  <p className="mt-1 text-[22px] leading-snug text-paper/75">{s.short}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )
    case 'work':
      return (
        <Plate tone={TONE.screening}>
          <Strip no="04" label="Our work" room="Screening room" />
          <Title id="work-title" size="text-[78px]" lead="Work that moves" hi="people." />
          <p className="mt-4 text-[24px] leading-snug text-paper/65">Case studies are on the way. Until then, each discipline is a real-time 3D concept visual.</p>
          <div className={`mt-8 grid gap-4 ${narrow ? 'grid-cols-2' : 'grid-cols-4'}`}>
            {WORK_CATEGORIES.map((cat, n) => {
              const c = CONCEPTS[cat]
              return (
                <figure key={cat} className="relative aspect-[4/5] overflow-hidden rounded-[3px] ring-1 ring-paper/12">
                  <ThreeStage kind={c.kind} variant={0} className="h-full w-full" label={`3D concept visual for ${cat}: ${c.title}`} />
                  <div className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-ink/90 via-transparent to-transparent p-5">
                    <span className={`${mono} self-start border border-paper/30 bg-ink/75 px-2.5 py-1 text-[11px] text-paper/85`}>Concept visual</span>
                    <figcaption>
                      <p className="font-mono text-[14px] font-bold text-[color:var(--a)]">{String(n + 1).padStart(2, '0')}</p>
                      <p className="mt-1 text-[17px] leading-tight text-paper/75">{cat}</p>
                      <p className="display mt-2 text-[32px] leading-none tracking-[-0.03em]">{c.title}</p>
                    </figcaption>
                  </div>
                </figure>
              )
            })}
          </div>
        </Plate>
      )
    case 'events':
      // projected over the round table: the room's warm light, see-through, one slow sweep
      return (
        <div className={holoWarm} style={accent(TONE.events)}>
          <Sweep tone="rgba(255,154,74,0.12)" />
          <Corners />
          <Strip label="Upcoming nights" room="Events room" />
          <Title id="events-title" size="text-[78px]" lead="Save the" hi="date." />
          <EventList />
        </div>
      )
    case 'approach':
      // the workshop draws the five steps on its own boards; this copy stays unseen in
      // the walk (screen readers, and the plain page without WebGL)
      return (
        <Plate tone={TONE.brand}>
          <Strip no="06" label="Why Rainlife Media" room="Workshop" />
          <Title id="approach-title" size={narrow ? 'text-[72px]' : 'text-[96px]'} lead="Good ideas deserve great" hi="execution." />
          <ol className={`mt-10 grid gap-6 ${narrow ? 'grid-cols-1' : 'grid-cols-5'}`}>
            {APPROACH.map((a) => (
              <li key={a.no} className="border-t-2 border-[color:var(--a)]/70 pt-5">
                <span className="font-mono text-[40px] font-bold leading-none text-[color:var(--a)]">{a.no}</span>
                <h3 className="display mt-3 text-[38px] leading-none tracking-[-0.03em]">{a.title}</h3>
                <p className="mt-3 text-[22px] leading-snug text-paper/72">{a.text}</p>
              </li>
            ))}
          </ol>
        </Plate>
      )
    case 'contact':
      return (
        <Plate tone={TONE.brand}>
          <Strip no="07" label="Let's talk" room="Brand room" />
          <div className={`flex justify-between gap-8 ${narrow ? 'flex-col items-start' : 'items-center'}`}>
            <div>
              <h2 id="contact-title" className="display text-[86px] leading-[0.95] tracking-[-0.035em]">
                Have an idea?
                <br />
                <span className="text-[color:var(--a)]">Let's make it happen.</span>
              </h2>
              <p className="mt-5 text-[26px] leading-snug text-paper/70">Every great collaboration starts with a conversation.</p>
            </div>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Connect with us on Instagram (opens in a new tab)"
              data-cursor="hover"
              className="group relative grid h-[180px] w-[180px] shrink-0 place-items-center rounded-full bg-lime text-ink shadow-[0_0_60px_rgba(185,243,106,0.45)]"
            >
              <svg viewBox="0 0 200 200" aria-hidden="true" className="absolute inset-0 h-full w-full [animation:spin-slow_22s_linear_infinite]">
                <defs>
                  <path id="hq-cta-circle" d="M100,100 m-82,0 a82,82 0 1,1 164,0 a82,82 0 1,1 -164,0" />
                </defs>
                <text className="fill-ink font-mono text-[10.5px] font-bold uppercase tracking-[0.3em]">
                  <textPath href="#hq-cta-circle">Connect with us · Connect with us · Connect with us ·</textPath>
                </text>
              </svg>
              <span className="relative flex flex-col items-center gap-1 transition-transform duration-500 group-hover:scale-110">
                <ArrowUpRight size={36} strokeWidth={1.4} className="transition-transform duration-500 group-hover:rotate-45" />
                <span className="font-display text-[14px] font-bold uppercase tracking-tight">Connect with us</span>
              </span>
            </a>
          </div>
        </Plate>
      )
  }
  const ip = /^ip-(\d)$/.exec(id)
  if (ip) return <IpHolo n={+ip[1]} />
  return null
}

/** page anchors a panel carries besides its room's (links elsewhere on the site point at these) */
export function panelAnchor(id: string) {
  if (id === 'fresh') return 'winteryard'
  const ip = /^ip-(\d)$/.exec(id)
  if (ip) return `ip-${IPS[+ip[1]].slug}`
  return undefined
}
