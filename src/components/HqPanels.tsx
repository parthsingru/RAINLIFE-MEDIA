import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { APPROACH, EVENTS, INSTAGRAM_URL, IPS, SERVICES, WORK_CATEGORIES, igUrl, ipImage, type SiteEvent } from '../lib/site'
import { scrollToTarget } from '../lib/scroll'
import { prefersReducedMotion } from '../lib/gsap'
import type { SceneKind } from '../three/scenes'
import ShowClip from './ShowClip'
import ThreeStage from './ThreeStage'
import IpBadge from './IpBadge'
import InstagramIcon from './InstagramIcon'

/**
 * The site's copy as panels for the HQ walk: each one stands somewhere in the building
 * (lib/hqPanels.ts says where) and HqWalk maps it there. They are laid out at a fixed
 * width, like a printed sign, so they keep their shape on any screen; the type is sized
 * for that width. Every word here was the sections' own; nothing is added.
 */

const glass =
  'rounded-[28px] border border-lime/25 bg-[rgba(8,9,12,0.84)] p-9 text-paper shadow-[0_0_80px_rgba(185,243,106,0.10),inset_0_0_0_1px_rgba(245,244,239,0.04)]'
/** a hologram: cyan light over the projector, see-through, with one slow soft sweep (no flicker) */
const holoCls =
  'relative overflow-hidden rounded-[28px] border border-[#4fd1ff]/45 bg-[linear-gradient(180deg,rgba(79,209,255,0.10),rgba(79,209,255,0.03)_60%,rgba(79,209,255,0.14))] p-9 text-paper shadow-[0_0_90px_rgba(79,209,255,0.22),inset_0_0_60px_rgba(79,209,255,0.10)] [text-shadow:0_0_18px_rgba(79,209,255,0.55)]'
const Sweep = () => (
  <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-1/3 h-1/3 bg-[linear-gradient(180deg,transparent,rgba(79,209,255,0.10),transparent)] [animation:holo-sweep_9s_ease-in-out_infinite] motion-reduce:hidden" />
)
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

/** the upcoming nights, compact: one row each */
function EventList() {
  const [now] = useState(() => Date.now())
  const upcoming = useMemo(() => EVENTS.filter((e) => Date.parse(e.end) > now).sort((a, b) => Date.parse(a.start) - Date.parse(b.start)), [now])
  if (!upcoming.length)
    return (
      <p className="mt-8 text-[28px] leading-snug text-paper/70">
        New dates are on the way. They land on Instagram first:{' '}
        <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer" className="text-lime underline-offset-4 hover:underline">
          @rainlifemedia
        </a>
        .
      </p>
    )
  return (
    <ul className="mt-8 space-y-5">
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
              className="group grid grid-cols-[auto_1fr] items-center gap-7 rounded-2xl border border-paper/10 bg-ink/50 p-5 transition-colors hover:border-lime/60"
            >
              {e.poster && (
                <img src={`${import.meta.env.BASE_URL}${e.poster}`} alt={`${e.name} poster`} loading="lazy" className="h-[170px] w-[136px] rounded-lg object-cover" />
              )}
              <div>
                <p className="flex items-baseline gap-4">
                  <span className="display text-[64px] leading-none tabular-nums group-hover:text-lime">{d.days}</span>
                  <span className={`${eyebrow} text-paper/55`}>{d.month}</span>
                </p>
                <p className="display mt-3 text-[36px]">{e.name}</p>
                <p className="mt-3 flex items-center gap-4 text-[22px] text-paper/60">
                  <span className={`rounded-full border px-3 py-1 text-[14px] font-medium uppercase tracking-[0.18em] ${st === 'On now' ? 'border-lime bg-lime text-ink' : 'border-lime/40 text-lime'}`}>{st}</span>
                  {e.venue ? `${e.venue}, ${e.city}` : e.city}
                  <ArrowUpRight size={22} className="ml-auto transition-transform duration-500 group-hover:rotate-45 group-hover:text-lime" />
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
        className="relative overflow-hidden rounded-[28px] border text-paper transition-[opacity,transform] duration-700 ease-out"
        style={{
          opacity: open ? 1 : 0,
          transform: open ? 'scale(1)' : 'scale(0.96)',
          borderColor: `${tone}88`,
          background: `linear-gradient(180deg, ${tone}2e, rgba(8,9,12,0.72) 45%, ${tone}22)`,
          boxShadow: `0 0 90px ${tone}55, inset 0 0 60px ${tone}22`,
          textShadow: `0 0 18px ${tone}88`,
        }}
      >
        <div className="px-8 pb-5 pt-7">
          <Head no="05" label={`Our IPs · ${String(n + 1).padStart(2, '0')}/${String(IPS.length).padStart(2, '0')}`} />
          {n === 0 && (
            <h2 id="ips-title" className="display -mt-1 mb-2 text-[56px] leading-none">
              Ideas we <span className="text-lime">own.</span>
            </h2>
          )}
        </div>
        <div className="relative aspect-[16/10] overflow-hidden bg-ink-2/60">
          {film ? (
            <Loop src={ipImage(p, film.src)} poster={film.poster ? ipImage(p, film.poster) : undefined} label={film.alt} />
          ) : still ? (
            <img src={ipImage(p, still.src)} alt={still.alt} loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full w-full place-items-center" style={{ background: `radial-gradient(70% 70% at 50% 40%, ${tone}40, transparent 70%), radial-gradient(60% 60% at 70% 80%, ${p.tones[1]}26, transparent 70%)` }}>
              <IpBadge ip={p} decorative className="h-28 w-28" />
            </div>
          )}
          {p.media.length === 0 && (
            <span className="absolute left-4 top-4 rounded-full border border-paper/25 bg-ink/70 px-3 py-1 text-[13px] uppercase tracking-[0.16em] text-paper/75">Imagery coming soon</span>
          )}
        </div>
        <div className="flex items-center justify-between gap-4 px-8 py-6">
          <h3 className="display flex items-center gap-3 text-[40px] leading-tight">
            <IpBadge ip={p} decorative className="h-12 w-12 shrink-0" />
            {p.name}
          </h3>
          <a
            href={igUrl(p.handle)}
            target="_blank"
            rel="noopener noreferrer"
            data-cursor="hover"
            aria-label={`@${p.handle} on Instagram (opens in a new tab)`}
            className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-paper/25 transition-colors hover:border-lime hover:bg-lime hover:text-ink"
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
        className="absolute inset-x-0 bottom-3 mx-auto flex w-max flex-col items-center gap-2 transition-opacity duration-500"
        style={{ opacity: open ? 0 : 1, pointerEvents: open ? 'none' : 'auto' }}
      >
        <span className="display text-[34px] text-paper" style={{ textShadow: `0 0 24px ${tone}` }}>
          {p.name}
        </span>
        <span className="flex items-center gap-3 rounded-full border px-5 py-2 text-[15px] uppercase tracking-[0.2em] text-paper/85" style={{ borderColor: `${tone}99`, background: 'rgba(8,9,12,0.55)' }}>
          <span className="inline-block h-2 w-2 animate-pulse rounded-full" style={{ background: tone }} />
          <span className="hidden [@media(hover:hover)]:inline">Hover the hologram</span>
          <span className="[@media(hover:hover)]:hidden">Tap the hologram</span>
        </span>
      </button>
    </div>
  )
}

/** a section's number and name, above its headline */
const Head = ({ no, label }: { no?: string; label: string }) => (
  <p className={`${eyebrow} mb-5 flex items-center gap-4 text-paper/55`}>
    <Dot />
    {no && <span className="text-lime">({no})</span>} {label}
  </p>
)

/** the content of each panel, by its id in lib/hqPanels.ts */
export function panelContent(id: string, narrow = false): ReactNode {
  switch (id) {
    case 'about':
      return (
        <div className={glass}>
          <Head no="01" label="Who we are" />
          <h2 id="about-title" className="display text-[92px] leading-[0.95]">
            Creativity isn't just what we do. It's <span className="text-lime">how we think.</span>
          </h2>
          <p className="mt-7 text-[30px] leading-snug text-paper/75">RAINLIFE MEDIA is a creative media agency that brings brands, people and culture together, from the first idea to the final detail.</p>
          <ul className="mt-7 flex flex-wrap gap-2.5" aria-label="Our disciplines">
            {DISCIPLINES.map((d) => (
              <li key={d} className="rounded-full border border-paper/20 px-4 py-2 text-[18px] text-paper/80">
                {d}
              </li>
            ))}
          </ul>
        </div>
      )
    case 'fresh': {
      const clips = [
        { file: 'talam-dj', label: 'Talam at Raasta Nagpur: a DJ performing behind the decks', caption: 'Talam at Raasta Nagpur', ratio: 'aspect-[4/5]' },
        { file: 'winteryard-santa', label: 'Winter Yard Festival teaser: Santa is coming to Nagpur, 26 and 27 December', caption: 'Winter Yard Festival, 26 & 27 Dec', ratio: 'aspect-[4/5]' },
      ]
      return (
        <div className={`${glass} grid items-center gap-8 ${narrow ? 'grid-cols-1' : 'grid-cols-[1fr_auto]'}`}>
          <div>
            <p className={`${eyebrow} flex items-center gap-4 text-lime/85`}>
              <Dot pulse /> Live
            </p>
            <p className="display mt-5 text-[72px] leading-[0.95]">
              Fresh from <span className="text-lime">the floor.</span>
            </p>
            <p className="mt-5 text-[26px] leading-snug text-paper/65">Moments from our nights and our own festivals.</p>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-cursor="hover"
              className="mt-7 inline-flex items-center gap-3 rounded-full border border-paper/25 px-6 py-3 text-[20px] font-medium transition-colors duration-300 hover:border-lime hover:bg-lime hover:text-ink"
            >
              <InstagramIcon size={20} strokeWidth={1.7} /> @rainlifemedia
              <span className="sr-only">(opens Instagram in a new tab)</span>
            </a>
          </div>
          <div className="flex gap-4">
            {clips.map((c) => (
              <figure key={c.file} className="w-[230px]">
                <ShowClip src={`${import.meta.env.BASE_URL}img/ideas/${c.file}.mp4`} poster={`${import.meta.env.BASE_URL}img/ideas/${c.file}-poster.webp`} label={c.label} ratio={c.ratio} />
                <figcaption className="mt-2 text-[15px] text-paper/60">{c.caption}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      )
    }
    case 'expertise':
      return (
        <div className={holoCls}>
          <Sweep />
          <Head no="02" label="Our expertise" />
          <h2 id="expertise-title" className="display text-[80px] leading-[0.95]">
            Five crafts. <span className="text-[#8be4ff]">One crew.</span>
          </h2>
          <ol className="mt-7 divide-y divide-[#4fd1ff]/20 border-y border-[#4fd1ff]/20">
            {SERVICES.map((s) => (
              <li key={s.no} className="grid grid-cols-[64px_1fr] gap-x-5 py-4">
                <span className={`${eyebrow} pt-2 text-[#8be4ff]`}>{s.no}</span>
                <div>
                  <h3 className="display text-[38px]">{s.title}</h3>
                  <p className="mt-1 text-[22px] leading-snug text-paper/75">{s.short}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )
    case 'work':
      return (
        <div className={glass}>
          <Head no="04" label="Our work" />
          <h2 id="work-title" className="display text-[80px] leading-[0.95]">
            Work that moves <span className="text-lime">people.</span>
          </h2>
          <p className="mt-4 text-[24px] leading-snug text-paper/65">Case studies are on the way. Until then, each discipline is a real-time 3D concept visual.</p>
          <div className={`mt-7 grid gap-4 ${narrow ? 'grid-cols-2' : 'grid-cols-4'}`}>
            {WORK_CATEGORIES.map((cat, n) => {
              const c = CONCEPTS[cat]
              return (
                <figure key={cat} className="relative aspect-[4/5] overflow-hidden rounded-2xl border border-paper/10">
                  <ThreeStage kind={c.kind} variant={0} className="h-full w-full" label={`3D concept visual for ${cat}: ${c.title}`} />
                  <div className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-ink/90 via-transparent to-transparent p-5">
                    <span className={`${eyebrow} !text-[12px] self-start rounded-full border border-paper/30 bg-ink/70 px-3 py-1.5 text-paper/85`}>Concept visual</span>
                    <figcaption>
                      <p className={`${eyebrow} !text-[13px] text-lime`}>{String(n + 1).padStart(2, '0')}</p>
                      <p className="mt-1 text-[17px] leading-tight text-paper/75">{cat}</p>
                      <p className="display mt-2 text-[34px] leading-none">{c.title}</p>
                    </figcaption>
                  </div>
                </figure>
              )
            })}
          </div>
        </div>
      )
    case 'events':
      return (
        <div className={glass}>
          <Head label="Upcoming nights" />
          <h2 id="events-title" className="display text-[80px] leading-[0.95]">
            Save the <span className="text-lime">date.</span>
          </h2>
          <EventList />
        </div>
      )
    case 'approach':
      // painted across the brand room's long wall: the headline, then the five steps side by side
      return (
        <div className="p-10 text-paper [text-shadow:0_0_30px_rgba(8,8,8,0.9)]">
          <div className={narrow ? '' : 'flex items-end justify-between gap-10'}>
            <div>
              <Head no="06" label="Why Rainlife Media" />
              <h2 id="approach-title" className={`display leading-[0.92] ${narrow ? 'text-[72px]' : 'text-[104px]'}`}>
                Good ideas deserve great <span className="text-lime">execution.</span>
              </h2>
            </div>
            <p className={`text-[28px] leading-snug text-paper/70 ${narrow ? 'mt-5' : 'max-w-[16ch] pb-3 text-right'}`}>Five steps, one standard.</p>
          </div>
          <ol className={`mt-10 grid gap-5 ${narrow ? 'grid-cols-1' : 'grid-cols-5'}`}>
            {APPROACH.map((a) => (
              <li key={a.no} className="border-t-2 border-lime/70 pt-5">
                <span className="display block text-[64px] leading-none text-lime/90">{a.no}</span>
                <h3 className="display mt-3 text-[40px] leading-none">{a.title}</h3>
                <p className="mt-3 text-[22px] leading-snug text-paper/72">{a.text}</p>
              </li>
            ))}
          </ol>
        </div>
      )
    case 'contact':
      return (
        <div className={glass}>
          <Head no="07" label="Let's talk" />
          <div className={`flex justify-between gap-8 ${narrow ? 'flex-col items-start' : 'items-center'}`}>
            <div>
              <h2 id="contact-title" className="display text-[88px] leading-[0.95]">
                Have an idea?
                <br />
                <span className="text-lime">Let's make it happen.</span>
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
                <text className="fill-ink font-sans text-[11px] font-semibold uppercase tracking-[0.32em]">
                  <textPath href="#hq-cta-circle">Connect with us · Connect with us · Connect with us ·</textPath>
                </text>
              </svg>
              <span className="relative flex flex-col items-center gap-1 transition-transform duration-500 group-hover:scale-110">
                <ArrowUpRight size={36} strokeWidth={1.4} className="transition-transform duration-500 group-hover:rotate-45" />
                <span className="font-display text-[14px] font-bold uppercase tracking-tight">Connect with us</span>
              </span>
            </a>
          </div>
        </div>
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
