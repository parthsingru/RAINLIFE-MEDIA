import { useEffect, useRef } from 'react'

/**
 * Christmas dressing for the entry screen: falling snow, a Santa cap resting on the R of
 * the wordmark, a snowman on a snow drift and strings of fairy lights. All of it sits on
 * top of the page as decoration; the logo file itself is untouched. Motion is slow and
 * soft (the lights fade, they never blink) and stops for reduced motion.
 */

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** soft snowflakes drifting down over the whole screen */
export function Snowfall({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let w = 0
    let h = 0
    const fit = () => {
      w = cv.clientWidth
      h = cv.clientHeight
      cv.width = Math.round(w * dpr)
      cv.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    fit()
    const N = Math.round(Math.min(160, (w * h) / 9000))
    const flakes = Array.from({ length: N }, () => {
      const depth = Math.random()
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1 + depth * 2.6,
        v: 14 + depth * 34,
        a: 0.35 + depth * 0.55,
        sway: 8 + Math.random() * 18,
        ph: Math.random() * Math.PI * 2,
        f: 0.3 + Math.random() * 0.5,
      }
    })
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h)
      for (const s of flakes) {
        const x = s.x + Math.sin(t * s.f + s.ph) * s.sway
        const g = ctx.createRadialGradient(x, s.y, 0, x, s.y, s.r * 1.8)
        g.addColorStop(0, `rgba(255,255,255,${s.a})`)
        g.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(x, s.y, s.r * 1.8, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    if (reduced()) {
      draw(0)
      return
    }
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      for (const s of flakes) {
        s.y += s.v * dt
        if (s.y - s.r * 2 > h) {
          s.y = -s.r * 2
          s.x = Math.random() * w
        }
      }
      draw(now / 1000)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    window.addEventListener('resize', fit)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', fit)
    }
  }, [])
  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />
}

/** a Santa cap, drawn to sit tilted on the top of the R */
export function SantaCap({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 120 100" aria-hidden="true" className={`pointer-events-none absolute ${className}`} style={style}>
      <defs>
        <linearGradient id="capRed" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e8333a" />
          <stop offset="1" stopColor="#a5141c" />
        </linearGradient>
        <radialGradient id="fur" cx="0.4" cy="0.35" r="0.8">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#dfe3ea" />
        </radialGradient>
      </defs>
      {/* cone, flopping over to the right */}
      <path d="M14 78 C 26 46, 46 18, 72 12 C 92 8, 106 22, 104 40 C 96 30, 84 28, 76 34 C 70 48, 76 66, 92 78 Z" fill="url(#capRed)" />
      <path d="M40 40 C 52 26, 64 20, 74 20" stroke="#ff6b6b" strokeOpacity="0.45" strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* bobble */}
      <circle cx="104" cy="44" r="10" fill="url(#fur)" />
      {/* fur band */}
      <rect x="6" y="70" width="94" height="20" rx="10" fill="url(#fur)" transform="rotate(-4 53 80)" />
    </svg>
  )
}

/** a friendly snowman standing on a drift */
export function Snowman({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 220" aria-hidden="true" className={`pointer-events-none absolute ${className}`}>
      <defs>
        <radialGradient id="snowBall" cx="0.38" cy="0.32" r="0.75">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.7" stopColor="#e6ebf3" />
          <stop offset="1" stopColor="#b9c3d3" />
        </radialGradient>
      </defs>
      {/* twig arms */}
      <path d="M48 118 L 14 92 M 26 101 L 18 86" stroke="#5a3b24" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path d="M112 118 L 146 94 M 134 102 L 146 108" stroke="#5a3b24" strokeWidth="4" strokeLinecap="round" fill="none" />
      {/* body */}
      <circle cx="80" cy="172" r="44" fill="url(#snowBall)" />
      <circle cx="80" cy="114" r="32" fill="url(#snowBall)" />
      <circle cx="80" cy="66" r="24" fill="url(#snowBall)" />
      {/* buttons */}
      {[104, 120, 160, 180].map((y) => (
        <circle key={y} cx="80" cy={y} r="3.4" fill="#1b1d22" />
      ))}
      {/* scarf in the brand lime */}
      <path d="M58 86 Q 80 96 102 86 L 102 94 Q 80 104 58 94 Z" fill="#c6f432" />
      <path d="M92 92 L 100 122 L 90 122 L 84 96 Z" fill="#a9d61f" />
      {/* face */}
      <circle cx="72" cy="60" r="3" fill="#1b1d22" />
      <circle cx="88" cy="60" r="3" fill="#1b1d22" />
      <path d="M80 66 L 100 70 L 80 72 Z" fill="#f08a24" />
      {[70, 75, 80, 85, 90].map((x, i) => (
        <circle key={x} cx={x} cy={76 + Math.abs(i - 2) * -1.4 + 2} r="1.6" fill="#1b1d22" />
      ))}
      {/* top hat */}
      <rect x="56" y="40" width="48" height="6" rx="2" fill="#16171b" />
      <rect x="64" y="14" width="32" height="28" rx="3" fill="#16171b" />
      <rect x="64" y="34" width="32" height="5" fill="#c62b33" />
    </svg>
  )
}

/** a soft snow drift along the bottom of the screen */
export function SnowDrift({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden="true" className={`pointer-events-none absolute inset-x-0 w-full ${className}`}>
      <defs>
        <linearGradient id="drift" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f4f7fb" />
          <stop offset="1" stopColor="#aeb9cb" />
        </linearGradient>
      </defs>
      <path d="M0 70 C 120 40, 220 60, 330 52 C 460 42, 560 78, 690 60 C 800 46, 900 40, 1000 62 L 1000 120 L 0 120 Z" fill="url(#drift)" opacity="0.92" />
    </svg>
  )
}

const BULBS = ['#ff4b4b', '#c6f432', '#ffd34d', '#5fb4ff', '#ff8ad8', '#fff3d6']

/** a string of fairy lights hanging in a gentle sag; the bulbs fade softly, never blink */
export function FairyLights({ className = '', count = 22, sag = 34 }: { className?: string; count?: number; sag?: number }) {
  const pts = Array.from({ length: count }, (_, i) => {
    const u = (i + 0.5) / count
    const x = u * 1000
    const y = 10 + Math.sin(u * Math.PI) * sag
    return { x, y, c: BULBS[i % BULBS.length], d: (i * 0.73) % 4 }
  })
  return (
    <svg
      viewBox={`0 0 1000 ${sag + 40}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 w-full ${className}`}
    >
      <style>{`.xm-bulb{animation:xm-glow 4.5s ease-in-out infinite}@keyframes xm-glow{0%,100%{opacity:1}50%{opacity:.55}}@media (prefers-reduced-motion:reduce){.xm-bulb{animation:none}}`}</style>
      <path d={`M0 10 Q 500 ${10 + sag * 2} 1000 10`} stroke="#2b3a24" strokeWidth="2" fill="none" />
      {pts.map((p, i) => (
        <g key={i} className="xm-bulb" style={{ animationDelay: `${-p.d}s` }}>
          <ellipse cx={p.x} cy={p.y + 9} rx="13" ry="13" fill={p.c} opacity="0.22" />
          <rect x={p.x - 2.5} y={p.y - 1} width="5" height="5" fill="#33402b" />
          <ellipse cx={p.x} cy={p.y + 9} rx="4.5" ry="6.5" fill={p.c} />
        </g>
      ))}
    </svg>
  )
}
