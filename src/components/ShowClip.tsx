import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../lib/gsap'

/**
 * A silent looping clip from a RAINLIFE MEDIA show, in a dark frame with a slowly
 * travelling lime edge. Downloads/plays only while on screen; reduced motion keeps the poster.
 */
export default function ShowClip({
  src,
  poster,
  label,
  ratio = 'aspect-[9/16]',
  className = '',
}: {
  src: string
  poster: string
  label: string
  ratio?: string
  className?: string
}) {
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
      { rootMargin: '20% 0px' },
    )
    io.observe(v)
    return () => io.disconnect()
  }, [])

  return (
    <div
      className={`group relative overflow-hidden rounded-md bg-ink-2 p-px shadow-[0_30px_80px_rgba(0,0,0,0.5)] transition-shadow duration-500 hover:shadow-[0_30px_90px_rgba(185,243,106,0.2)] ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[180%] -translate-x-1/2 -translate-y-1/2 bg-[conic-gradient(from_0deg,transparent_0deg,rgba(185,243,106,0.85)_50deg,transparent_110deg,transparent_200deg,rgba(185,243,106,0.4)_250deg,transparent_300deg)] opacity-50 [animation:spin-slow_9s_linear_infinite] group-hover:opacity-100"
      />
      <div className={`relative overflow-hidden rounded-md bg-ink ${ratio}`}>
        <video
          ref={ref}
          src={src}
          poster={poster}
          muted
          loop
          playsInline
          preload="none"
          aria-label={label}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.4s] ease-[var(--ease-out-expo)] group-hover:scale-[1.03]"
        />
        <div className="grain pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink/70 to-transparent" />
      </div>
    </div>
  )
}
