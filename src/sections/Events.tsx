import { useMemo, useRef } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { EVENTS, INSTAGRAM_URL, type SiteEvent } from '../lib/site'
import { useReveal } from '../lib/useReveal'
import { scrollToTarget } from '../lib/scroll'

const TZ = 'Asia/Kolkata'
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-IN', { timeZone: TZ, ...o }).format(new Date(iso))

/** "26–27" + "Dec 2026" for a two-day event, "26" + "Dec 2026" for one night */
function dateParts(e: SiteEvent) {
  const lastDay = new Date(Date.parse(e.end) - 1).toISOString()
  const d1 = fmt(e.start, { day: 'numeric' })
  const d2 = fmt(lastDay, { day: 'numeric' })
  const sameMonth = fmt(e.start, { month: 'short' }) === fmt(lastDay, { month: 'short' })
  return {
    days: d1 === d2 ? d1 : sameMonth ? `${d1}–${d2}` : `${d1} ${fmt(e.start, { month: 'short' })} – ${d2}`,
    month: `${fmt(lastDay, { month: 'short' })} ${fmt(lastDay, { year: 'numeric' })}`,
    weekdays:
      d1 === d2
        ? fmt(e.start, { weekday: 'long' })
        : `${fmt(e.start, { weekday: 'short' })} – ${fmt(lastDay, { weekday: 'short' })}`,
  }
}

function status(e: SiteEvent, now: number) {
  const s = Date.parse(e.start)
  if (now >= s) return 'On now'
  const days = Math.ceil((s - now) / 86400000)
  return days <= 1 ? 'Tomorrow' : `In ${days} days`
}

/**
 * Upcoming nights: a simple, real calendar. Rows come from EVENTS in lib/site.ts and
 * past events drop off on their own. With nothing scheduled, it points to Instagram.
 */
export default function Events({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null)
  useReveal(root, [ready])
  const now = Date.now()
  const upcoming = useMemo(
    () => EVENTS.filter((e) => Date.parse(e.end) > now).sort((a, b) => Date.parse(a.start) - Date.parse(b.start)),
    [now],
  )

  const open = (e: SiteEvent) => (ev: React.MouseEvent) => {
    if (!e.link?.startsWith('#')) return
    ev.preventDefault()
    const el = document.querySelector(e.link)
    if (!el) return
    const r = el.getBoundingClientRect()
    scrollToTarget(window.scrollY + r.top - Math.max(96, (window.innerHeight - r.height) / 2))
  }

  return (
    <section
      ref={root}
      id="events"
      data-theme="dark"
      className="relative overflow-hidden bg-ink py-28 text-paper md:py-36"
      aria-labelledby="events-title"
    >
      <div
        data-beat
        aria-hidden="true"
        className="pointer-events-none absolute -right-[10%] -top-[20%] h-[50vmax] w-[50vmax] rounded-full bg-[radial-gradient(circle,rgba(185,243,106,0.1)_0%,transparent_65%)]"
      />
      <div className="container-x relative">
        <div className="mb-14 grid gap-8 md:mb-20 md:grid-cols-12">
          <p data-reveal className="eyebrow flex items-center gap-3 text-paper/50 md:col-span-4">
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-lime" />
            Upcoming nights
          </p>
          <h2 id="events-title" data-reveal-lines className="display text-[12vw] md:col-span-8 md:text-[6.2vw]">
            <span className="line-mask">
              <span className="line-inner">Save the</span>
            </span>{' '}
            <span className="line-mask">
              <span className="line-inner text-lime">date.</span>
            </span>
          </h2>
        </div>

        {upcoming.length ? (
          <ul className="border-t border-line">
            {upcoming.map((e) => {
              const d = dateParts(e)
              const live = status(e, now) === 'On now'
              return (
                <li key={e.name + e.start} data-reveal className="group border-b border-line">
                  <a
                    href={e.link ?? INSTAGRAM_URL}
                    onClick={open(e)}
                    {...(e.link?.startsWith('#') ? {} : { target: '_blank', rel: 'noreferrer' })}
                    data-cursor={e.linkLabel ? 'View' : 'hover'}
                    className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-4 py-8 md:grid-cols-12 md:gap-x-8 md:py-10"
                  >
                    {/* date */}
                    <div className="md:col-span-3">
                      <p className="display text-5xl leading-none tabular-nums transition-colors duration-500 group-hover:text-lime md:text-7xl">
                        {d.days}
                      </p>
                      <p className="eyebrow mt-3 text-paper/50">
                        {d.month} · {d.weekdays}
                      </p>
                    </div>

                    {/* poster */}
                    {e.poster && (
                      <div className="relative hidden aspect-[4/5] w-full max-w-[150px] overflow-hidden rounded-sm border border-paper/10 md:col-span-2 md:block">
                        <img
                          src={`${import.meta.env.BASE_URL}${e.poster}`}
                          alt={`${e.name} poster`}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-[1.2s] ease-[var(--ease-out-expo)] group-hover:scale-110"
                        />
                      </div>
                    )}

                    {/* name + place */}
                    <div className={e.poster ? 'md:col-span-4' : 'md:col-span-6'}>
                      <p className="display text-2xl md:text-4xl">{e.name}</p>
                      <p className="mt-2 text-sm text-paper/55">
                        {e.venue ? `${e.venue}, ${e.city}` : e.city}
                      </p>
                    </div>

                    {/* status + action */}
                    <div className="col-span-2 flex items-center justify-between gap-4 md:col-span-3 md:justify-end">
                      <span
                        className={`eyebrow whitespace-nowrap rounded-full border px-3 py-1.5 text-[0.62rem] ${
                          live ? 'border-lime bg-lime text-ink' : 'border-lime/40 text-lime'
                        }`}
                      >
                        {status(e, now)}
                      </span>
                      <span className="flex items-center gap-2 whitespace-nowrap text-sm text-paper/70 transition-colors group-hover:text-lime">
                        {e.linkLabel ?? 'Details'}
                        <span className="grid h-10 w-10 place-items-center rounded-full border border-paper/20 transition-all duration-500 group-hover:rotate-45 group-hover:border-lime group-hover:bg-lime group-hover:text-ink">
                          <ArrowUpRight size={16} />
                        </span>
                      </span>
                    </div>
                  </a>
                </li>
              )
            })}
          </ul>
        ) : (
          <p data-reveal className="max-w-lg border-t border-line pt-8 leading-relaxed text-paper/65">
            New dates are on the way. They land on Instagram first:{' '}
            <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer" className="text-lime underline-offset-4 hover:underline">
              @rainlifemedia
            </a>
            .
          </p>
        )}
      </div>
    </section>
  )
}
