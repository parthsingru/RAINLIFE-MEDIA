import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { gsap, prefersReducedMotion } from '../lib/gsap'
import type { ScrollTrigger } from '../lib/gsap'
import { IPS, igUrl, ipImage, type IP } from '../lib/site'
import { scrollToTarget } from '../lib/scroll'
import { useReveal } from '../lib/useReveal'
import InstagramIcon from '../components/InstagramIcon'
import IpBadge from '../components/IpBadge'

/** Every media item of every IP is one full-screen frame; IPs without media get one placeholder frame. */
type Frame = { ip: number; n: number; src?: string; poster?: string; alt?: string; video?: boolean }
const FRAMES: Frame[] = IPS.flatMap((ip, i) =>
  ip.media.length
    ? ip.media.map((m, n) => ({
        ip: i,
        n,
        src: ipImage(ip, m.src),
        poster: m.poster ? ipImage(ip, m.poster) : undefined,
        alt: m.alt,
        video: /\.(mp4|webm)$/i.test(m.src),
      }))
    : [{ ip: i, n: 0 }],
)

/** Scroll (timeline units) between two frames. */
const STEP = 1.4
const LEAD = 0.25
const TAIL = 0.45
const TOTAL = LEAD + Math.max(0, FRAMES.length - 1) * STEP + TAIL

// a new IP rises in like a stage curtain; a new image of the same IP wipes in from the side
const CURTAIN = ['inset(100% 0% 0% 0%)', 'inset(0% 0% 0% 0%)'] as const
const WIPE = ['inset(0% 0% 0% 100%)', 'inset(0% 0% 0% 0%)'] as const
const isIpChange = (i: number) => i > 0 && FRAMES[i].ip !== FRAMES[i - 1].ip
const startClip = (i: number) => (i === 0 ? undefined : isIpChange(i) ? CURTAIN[0] : WIPE[0])

/** Time on the timeline where each IP becomes the active one. */
const IP_AT = IPS.map((_, ip) => {
  const i = FRAMES.findIndex((f) => f.ip === ip)
  return i <= 0 ? 0 : LEAD + (i - 1) * STEP + 0.5
})

/** Stand-in until photos/films are added for an IP: its logo floating in a glow of its own colours. */
function IpArt({ ip }: { ip: IP }) {
  const [a, b] = ip.tones
  return (
    <div className="absolute inset-0 overflow-hidden bg-ink">
      <div
        aria-hidden="true"
        className="absolute -left-[12%] top-[2%] h-[80vmax] w-[80vmax] rounded-full opacity-40 [animation:ip-drift_16s_ease-in-out_infinite_alternate]"
        style={{ background: `radial-gradient(circle, ${a} 0%, transparent 60%)` }}
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-[30%] -right-[18%] h-[70vmax] w-[70vmax] rounded-full opacity-25 [animation:ip-drift_20s_ease-in-out_infinite_alternate-reverse]"
        style={{ background: `radial-gradient(circle, ${b} 0%, transparent 60%)` }}
      />
      <p
        aria-hidden="true"
        className="display absolute inset-x-0 top-[36%] -translate-y-1/2 whitespace-nowrap text-center text-[24vw] leading-none text-transparent"
        style={{ WebkitTextStroke: '1px rgba(245,244,239,0.08)' }}
      >
        {ip.name}
      </p>
      <div className="absolute left-1/2 top-[36%] -translate-x-1/2 -translate-y-1/2">
        <div
          aria-hidden="true"
          className="absolute inset-[-18%] rounded-full opacity-60 blur-2xl"
          style={{ background: `radial-gradient(circle, ${a} 0%, transparent 70%)` }}
        />
        <div className="relative [animation:ip-float_7s_ease-in-out_infinite_alternate]">
          <IpBadge ip={ip} className="h-[clamp(150px,30vmin,320px)] w-[clamp(150px,30vmin,320px)] shadow-[0_30px_80px_rgba(0,0,0,0.55)]" />
        </div>
      </div>
    </div>
  )
}

/** Muted loop that only downloads/plays while on screen; reduced motion shows the poster. */
function LoopVideo({ src, poster, alt }: { src: string; poster?: string; alt?: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v || prefersReducedMotion()) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          if (v.preload !== 'auto') v.preload = 'auto'
          v.play().catch(() => {})
        } else v.pause()
      },
      { rootMargin: '25% 0px' },
    )
    io.observe(v)
    return () => io.disconnect()
  }, [])
  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="none"
      aria-label={alt}
      className="absolute inset-0 h-full w-full object-cover"
    />
  )
}

function FrameMedia({ frame }: { frame: Frame }) {
  const ip = IPS[frame.ip]
  if (!frame.src) return <IpArt ip={ip} />
  if (frame.video) return <LoopVideo src={frame.src} poster={frame.poster} alt={frame.alt} />
  return (
    <img
      src={frame.src}
      alt={frame.alt ?? `${ip.name}, image ${frame.n + 1}`}
      loading="lazy"
      decoding="async"
      className="absolute inset-0 h-full w-full object-cover"
    />
  )
}

function Info({ ip, index }: { ip: IP; index: number }) {
  return (
    <>
      <p className="eyebrow flex flex-wrap items-center gap-3 text-lime">
        <IpBadge ip={ip} decorative className="h-11 w-11 md:h-14 md:w-14" />
        <span>
          Rainlife Media IP · {String(index + 1).padStart(2, '0')}/{String(IPS.length).padStart(2, '0')}
        </span>
        {ip.media.length === 0 && (
          <span className="rounded-full border border-paper/25 bg-ink/40 px-3 py-1 text-[0.6rem] text-paper/70 backdrop-blur-sm">
            Imagery coming soon
          </span>
        )}
      </p>
      <h3 className="display mt-5 text-[15vw] text-paper md:text-[8.4vw]">
        {ip.name.split(' ').map((w, k) => (
          <span key={k}>
            <span className="line-mask">
              <span className="line-inner">{w}</span>
            </span>{' '}
          </span>
        ))}
      </h3>
      <a
        href={igUrl(ip.handle)}
        target="_blank"
        rel="noopener noreferrer"
        data-cursor="hover"
        className="group pointer-events-auto mt-7 inline-flex items-center gap-2.5 rounded-full border border-paper/25 bg-ink/30 px-5 py-3 text-sm font-medium text-paper backdrop-blur-sm transition-colors duration-300 hover:border-lime hover:bg-lime hover:text-ink"
      >
        <InstagramIcon size={16} strokeWidth={1.7} /> @{ip.handle}
        <ArrowUpRight size={16} className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        <span className="sr-only">(opens Instagram in a new tab)</span>
      </a>
    </>
  )
}

/**
 * RAINLIFE MEDIA's own IPs. A pinned full-screen stage: each IP arrives as a
 * curtain rise (clip-path inset) over the last, extra images of the same IP
 * wipe in from the side, the previous frame sinks back, and the IP's name
 * and Instagram link swap in.
 */
export default function Ips({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null)
  const st = useRef<ScrollTrigger | null>(null)
  const [staticMode] = useState(prefersReducedMotion)
  const [active, setActive] = useState(0)
  useReveal(root, [ready])

  useEffect(() => {
    if (!ready || staticMode) return
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root)
      const layers = q('[data-frame]')
      const media = q('[data-media]')
      const shades = q('[data-shade]')
      const infos = q('[data-info]')
      const bar = q('[data-ips-progress]')
      gsap.set(infos.slice(1), { autoAlpha: 0 })

      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: '[data-ips-pin]',
          start: 'top top',
          end: `+=${Math.round(TOTAL * 70)}%`,
          scrub: 0.8,
          pin: true,
          anticipatePin: 1,
          onUpdate: (self) => {
            gsap.set(bar, { scaleX: self.progress })
            const t = self.progress * TOTAL
            let a = 0
            IP_AT.forEach((at, i) => {
              if (t >= at) a = i
            })
            setActive(a)
          },
        },
      })
      st.current = tl.scrollTrigger ?? null

      tl.fromTo(media[0], { scale: 1.12 }, { scale: 1.02, duration: LEAD + STEP }, 0)
      FRAMES.forEach((f, i) => {
        if (i === 0) return
        const at = LEAD + (i - 1) * STEP
        const change = isIpChange(i)
        const [from, to] = change ? CURTAIN : WIPE
        tl.fromTo(layers[i], { clipPath: from }, { clipPath: to, duration: 1, ease: 'power2.inOut' }, at)
          .fromTo(media[i], { scale: 1.3 }, { scale: 1.02, duration: STEP + 0.4, ease: 'power1.out' }, at)
          .to(media[i - 1], { scale: 0.94, duration: 1, ease: 'power2.inOut' }, at)
          .to(shades[i - 1], { opacity: 0.8, duration: 1, ease: 'power2.inOut' }, at)
        if (change) {
          const prev = infos[FRAMES[i - 1].ip]
          const next = infos[f.ip]
          tl.to(prev, { autoAlpha: 0, y: -50, filter: 'blur(6px)', duration: 0.35, ease: 'power2.in' }, at + 0.1)
            .fromTo(next, { autoAlpha: 0, y: 0 }, { autoAlpha: 1, duration: 0.01, immediateRender: false }, at + 0.5)
            .fromTo(
              next.querySelectorAll('.line-inner'),
              { yPercent: 110 },
              { yPercent: 0, duration: 0.45, stagger: 0.06, ease: 'power3.out', immediateRender: false },
              at + 0.5,
            )
            .fromTo(
              next.querySelectorAll('.eyebrow, a'),
              { autoAlpha: 0, y: 24 },
              { autoAlpha: 1, y: 0, duration: 0.4, stagger: 0.06, ease: 'power3.out', immediateRender: false },
              at + 0.6,
            )
        }
      })
      tl.to({}, { duration: TAIL })
    }, root)
    return () => {
      st.current = null
      ctx.revert()
    }
  }, [ready, staticMode])

  /** jump to the point in the pinned scroll where an IP is fully in */
  const goTo = (i: number) => {
    const s = st.current
    if (!s) return scrollToTarget(`#ip-${IPS[i].slug}`)
    const at = i === 0 ? 0 : Math.min(1, (IP_AT[i] + 0.6) / TOTAL)
    scrollToTarget(s.start + (s.end - s.start) * at + 2)
  }

  return (
    <section ref={root} id="ips" data-theme="dark" className="relative bg-ink text-paper" aria-labelledby="ips-title">
      <div className="container-x grid gap-8 pb-14 pt-28 md:grid-cols-12 md:pb-20 md:pt-40">
        <p data-reveal className="eyebrow flex items-center gap-3 text-mist md:col-span-4">
          <span className="text-paper">(05)</span> Our IPs
        </p>
        <div className="md:col-span-8">
          <h2 id="ips-title" data-reveal-lines className="display text-[12vw] md:text-[6.2vw]">
            <span className="line-mask">
              <span className="line-inner">Ideas</span>
            </span>{' '}
            <span className="line-mask">
              <span className="line-inner">
                we <span className="text-lime">own.</span>
              </span>
            </span>
          </h2>
          <p data-reveal className="mt-8 max-w-lg leading-relaxed text-paper/60">
            Beyond client work, RAINLIFE MEDIA builds its own properties. Scroll through them — and follow each one on
            Instagram.
          </p>
        </div>
      </div>

      {staticMode ? (
        <div className="space-y-4">
          {IPS.map((ip, i) => (
            <div id={`ip-${ip.slug}`} key={ip.slug} className="relative h-[85svh] overflow-hidden">
              <FrameMedia frame={FRAMES.find((f) => f.ip === i)!} />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink via-ink/30 to-transparent" />
              <div className="container-x absolute inset-x-0 bottom-0 pb-12">
                <Info ip={ip} index={i} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div data-ips-pin className="relative h-[100svh] overflow-hidden">
          {FRAMES.map((f, i) => (
            <div
              key={i}
              data-frame
              id={f.n === 0 ? `ip-${IPS[f.ip].slug}` : undefined}
              className="absolute inset-0"
              style={{ clipPath: startClip(i) }}
            >
              <div data-media className="absolute inset-0 will-change-transform">
                <FrameMedia frame={f} />
              </div>
              <div data-shade className="pointer-events-none absolute inset-0 bg-ink opacity-0" />
            </div>
          ))}

          {/* legibility */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/10 to-ink/40" />
          <div className="grain pointer-events-none absolute inset-0" />

          <div className="pointer-events-none absolute inset-0">
            <div className="container-x flex h-full flex-col justify-between pb-10 pt-24 md:pb-14 md:pt-28">
              <div className="flex items-start justify-between">
                <p className="eyebrow text-paper/60">Our IPs</p>
                <p className="eyebrow tabular-nums text-paper/60" aria-hidden="true">
                  <span className="text-paper">{String(active + 1).padStart(2, '0')}</span> / {String(IPS.length).padStart(2, '0')}
                </p>
              </div>

              <div className="flex items-end justify-between gap-10">
                <div className="grid">
                  {IPS.map((ip, i) => (
                    <div key={ip.slug} data-info className="[grid-area:1/1]" aria-hidden={active !== i}>
                      <Info ip={ip} index={i} />
                    </div>
                  ))}
                </div>

                <ul className="pointer-events-auto hidden shrink-0 space-y-3 pb-3 md:block" aria-label="Jump to an IP">
                  {IPS.map((ip, i) => (
                    <li key={ip.slug}>
                      <button
                        type="button"
                        onClick={() => goTo(i)}
                        data-cursor="hover"
                        aria-current={active === i}
                        className={`flex items-center gap-3 text-sm font-medium transition-colors duration-500 ${
                          active === i ? 'text-paper' : 'text-paper/35 hover:text-paper/70'
                        }`}
                      >
                        <span
                          className={`h-1.5 rounded-full bg-lime transition-all duration-500 ${active === i ? 'w-6' : 'w-1.5 opacity-40'}`}
                        />
                        <IpBadge
                          ip={ip}
                          decorative
                          className={`h-6 w-6 transition-opacity duration-500 ${active === i ? '' : 'opacity-50'}`}
                        />
                        {ip.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-0 h-px bg-paper/15">
            <div data-ips-progress className="h-full origin-left scale-x-0 bg-lime" />
          </div>
        </div>
      )}
    </section>
  )
}
