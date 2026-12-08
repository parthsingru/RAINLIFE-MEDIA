import { useState, type ReactNode } from 'react'
import Logo from './Logo'
import IpBadge from './IpBadge'
import { HQ_ROOM_LIST } from '../lib/hqRooms'
import { APPROACH, EVENTS, IPS, SERVICES, WORK_CATEGORIES, type SiteEvent } from '../lib/site'

/**
 * The LED walls of the HQ: one slide per room, made for the screen it hangs on: the
 * section's title, a line or two and its main visual, all taken from the page's own
 * content. HqWalk maps each onto its wall display; stopping to read, the full section
 * opens flat over it. Sized in container units, so a slide composes the same on a wide
 * desktop wall and a tall phone one. Decorative: the sections carry the content.
 */
const TZ = 'Asia/Kolkata'
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-IN', { timeZone: TZ, ...o }).format(new Date(iso))
const when = (e: SiteEvent) => {
  const last = new Date(Date.parse(e.end) - 1).toISOString()
  const d1 = fmt(e.start, { day: 'numeric' })
  const d2 = fmt(last, { day: 'numeric' })
  return `${d1 === d2 ? d1 : `${d1}–${d2}`} ${fmt(last, { month: 'short' })} ${fmt(last, { year: 'numeric' })}`
}

function Slide({ n, eyebrow, title, children, logo = false }: { n: number; eyebrow: string; title: ReactNode; children: ReactNode; logo?: boolean }) {
  return (
    <div data-hq-slide className="led" style={{ visibility: 'hidden' }}>
      <div className="led-top">
        <span className="flex items-center gap-[1.2cqmin]">
          <span className="led-dot" />
          {eyebrow}
        </span>
        {logo ? (
          <Logo className="w-[16cqmin]" />
        ) : (
          <span className="text-paper/45">
            Room {String(n).padStart(2, '0')} · {HQ_ROOM_LIST[n].name}
          </span>
        )}
      </div>
      <h3 className="led-title">{title}</h3>
      <div className="led-foot">{children}</div>
    </div>
  )
}

export default function HqSlides() {
  const [now] = useState(() => Date.now())
  const next = EVENTS.filter((e) => Date.parse(e.end) > now).sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0]
  return (
    <>
      <Slide n={0} eyebrow="Explore" logo title={<>Step <em>inside.</em></>}>
        <ol className="led-chips">
          {HQ_ROOM_LIST.slice(1).map((r, i) => (
            <li key={r.id}>
              <span className="text-lime">0{i + 1}</span> {r.name}
            </li>
          ))}
        </ol>
      </Slide>

      <Slide n={1} eyebrow="(01) Who we are" title={<span className="led-title-long">Creativity isn't just what we do. It's <em>how we think.</em></span>}>
        <div className="led-split">
          <p className="led-kicker">A multidisciplinary creative partner</p>
          <p className="led-body">RAINLIFE MEDIA is a creative media agency that brings brands, people and culture together.</p>
        </div>
      </Slide>

      <Slide n={2} eyebrow="(02) Our expertise" title={<>Five crafts. <span className="text-mist">One crew.</span></>}>
        <ol className="led-cols">
          {SERVICES.map((s) => (
            <li key={s.no}>
              <span className="led-no">{s.no}</span>
              {s.title}
            </li>
          ))}
        </ol>
      </Slide>

      <Slide n={3} eyebrow="(04) Our work" title={<>Work that moves <em>people.</em></>}>
        <ol className="led-chips">
          {WORK_CATEGORIES.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ol>
      </Slide>

      <Slide n={4} eyebrow="(05) Our IPs" title={<>Ideas we <em>own.</em></>}>
        <ul className="led-ips">
          {IPS.map((ip) => (
            <li key={ip.slug}>
              <IpBadge ip={ip} decorative className="led-badge" />
              <span>
                {ip.name}
                <span className="block text-paper/45">@{ip.handle}</span>
              </span>
            </li>
          ))}
        </ul>
      </Slide>

      <Slide n={5} eyebrow="Upcoming nights" title={<>Save the <em>date.</em></>}>
        {next ? (
          <div className="led-event">
            {next.poster && <img src={`${import.meta.env.BASE_URL}${next.poster}`} alt="" loading="lazy" decoding="async" />}
            <div>
              <p className="led-date">{when(next)}</p>
              <p className="led-body text-paper">{next.name}</p>
              <p className="led-kicker mt-[1cqmin] text-paper/50">{next.venue ? `${next.venue}, ${next.city}` : next.city}</p>
            </div>
          </div>
        ) : (
          <p className="led-body">New dates are on the way. They land on Instagram first.</p>
        )}
      </Slide>

      <Slide n={6} eyebrow="(06) Why Rainlife Media" title={<span className="led-title-long">Good ideas deserve great <em>execution.</em></span>}>
        <ol className="led-steps">
          {APPROACH.map((s) => (
            <li key={s.no}>
              <span className="led-no">{s.no}</span>
              {s.title}
            </li>
          ))}
        </ol>
      </Slide>

      <Slide n={7} eyebrow="(07) Let's talk" logo title={<span className="led-title-long">Have an idea? <em>Let's make</em> it happen.</span>}>
        <div className="led-split">
          <p className="led-kicker">@rainlifemedia</p>
          <p className="led-body">Every great collaboration starts with a conversation.</p>
        </div>
      </Slide>
    </>
  )
}
