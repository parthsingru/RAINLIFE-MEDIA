import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import InstagramIcon from './InstagramIcon'

/**
 * A RAINLIFE MEDIA Instagram post shown through Instagram's own embed (nothing is
 * downloaded or re-hosted: the post stays on Instagram). The iframe only loads when it
 * nears the viewport, and sits in a dark, lime-edged frame so it matches the site.
 */
export default function InstagramPost({ code, label }: { code: string; label: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [load, setLoad] = useState(false)
  const permalink = `https://www.instagram.com/p/${code}/`

  useEffect(() => {
    const el = host.current
    if (!el) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setLoad(true)
          io.disconnect()
        }
      },
      { rootMargin: '50% 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <figure className="group">
      <div
        ref={host}
        className="relative overflow-hidden rounded-md bg-ink-2 p-px shadow-[0_30px_80px_rgba(0,0,0,0.5)] transition-shadow duration-500 group-hover:shadow-[0_30px_90px_rgba(185,243,106,0.18)]"
      >
        {/* slow lime edge light */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[180%] -translate-x-1/2 -translate-y-1/2 bg-[conic-gradient(from_0deg,transparent_0deg,rgba(185,243,106,0.85)_50deg,transparent_110deg,transparent_200deg,rgba(185,243,106,0.4)_250deg,transparent_300deg)] opacity-50 [animation:spin-slow_9s_linear_infinite] group-hover:opacity-100"
        />
        <div className="relative aspect-[4/6.1] overflow-hidden rounded-md bg-ink">
          {load ? (
            <iframe
              src={`${permalink}embed/`}
              title={`Instagram post: ${label}`}
              loading="lazy"
              scrolling="no"
              allow="encrypted-media; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              className="absolute inset-0 h-full w-full border-0 bg-paper"
            />
          ) : (
            <div className="placeholder-tile absolute inset-0 flex items-center justify-center text-paper/40">
              <InstagramIcon size={28} strokeWidth={1.4} />
            </div>
          )}
        </div>
      </div>
      <figcaption className="mt-4 flex items-center justify-between gap-4 text-[0.8rem] text-paper/55">
        <span>{label}</span>
        <a
          href={permalink}
          target="_blank"
          rel="noopener noreferrer"
          data-cursor="hover"
          className="eyebrow flex shrink-0 items-center gap-1.5 text-[0.6rem] text-paper/60 transition-colors hover:text-lime"
        >
          View on Instagram <ArrowUpRight size={12} />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </figcaption>
    </figure>
  )
}
