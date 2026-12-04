import type { Service } from '../lib/site'

/**
 * Small animated line-art per service. Each plays only while its row is
 * active (`on`), so the list stays calm until someone engages with it.
 */
export default function Motif({ kind, on }: { kind: Service['motif']; on: boolean }) {
  const s = on ? 'running' : 'paused'
  const common = 'h-full w-full text-lime'
  switch (kind) {
    case 'beams':
      return (
        <svg viewBox="0 0 200 140" className={common} aria-hidden="true">
          {[-30, -12, 6, 24].map((r, i) => (
            <g key={i} style={{ transformOrigin: '100px 0px', animation: `beam 3.2s ${i * 0.25}s ease-in-out infinite alternate`, animationPlayState: s, rotate: `${r}deg` }}>
              <path d="M100 0 L86 140 L114 140 Z" fill="currentColor" opacity="0.12" />
              <line x1="100" y1="0" x2="100" y2="140" stroke="currentColor" strokeWidth="0.6" opacity="0.6" />
            </g>
          ))}
          <ellipse cx="100" cy="136" rx="70" ry="4" fill="currentColor" opacity="0.25" />
        </svg>
      )
    case 'graph':
      return (
        <svg viewBox="0 0 200 140" className={common} aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <rect
              key={i}
              x={18 + i * 25}
              y={20}
              width="12"
              height="110"
              fill="currentColor"
              opacity={0.15 + i * 0.1}
              style={{ transformOrigin: `${24 + i * 25}px 130px`, transformBox: 'view-box', animation: `bar 2.4s ${i * 0.12}s var(--ease-out-expo) infinite alternate`, animationPlayState: s, scale: `1 ${0.2 + i * 0.12}` }}
            />
          ))}
          <path d="M18 118 C60 110 90 80 120 62 S170 24 192 14" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="260" style={{ animation: 'draw 2.4s ease-out infinite', animationPlayState: s }} />
        </svg>
      )
    case 'aperture':
      return (
        <svg viewBox="0 0 200 140" className={common} aria-hidden="true">
          <circle cx="100" cy="70" r="58" fill="none" stroke="currentColor" strokeWidth="0.8" opacity="0.6" />
          <g style={{ transformOrigin: '100px 70px', animation: 'spin 6s linear infinite', animationPlayState: s }}>
            {[0, 60, 120, 180, 240, 300].map((r) => (
              <path key={r} d="M100 70 L100 14 A56 56 0 0 1 148 42 Z" fill="currentColor" opacity="0.14" stroke="currentColor" strokeWidth="0.6" style={{ transformOrigin: '100px 70px', rotate: `${r}deg` }} />
            ))}
          </g>
          <circle cx="100" cy="70" r="16" fill="#080808" stroke="currentColor" strokeWidth="0.8" style={{ transformOrigin: '100px 70px', animation: 'iris 3s ease-in-out infinite alternate', animationPlayState: s }} />
        </svg>
      )
    case 'network':
      return (
        <svg viewBox="0 0 200 140" className={common} aria-hidden="true">
          {[
            [100, 70, 30, 30], [100, 70, 170, 26], [100, 70, 40, 112], [100, 70, 162, 110], [100, 70, 100, 14], [30, 30, 40, 112], [170, 26, 162, 110],
          ].map(([x1, y1, x2, y2], i) => (
            <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth="0.7" strokeDasharray="4 4" opacity="0.7" style={{ animation: 'dash 1.6s linear infinite', animationPlayState: s }} />
          ))}
          {[[30, 30], [170, 26], [40, 112], [162, 110], [100, 14]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="6" fill="#080808" stroke="currentColor" strokeWidth="1" style={{ transformOrigin: `${x}px ${y}px`, animation: `pulse 2s ${i * 0.3}s ease-in-out infinite`, animationPlayState: s }} />
          ))}
          <circle cx="100" cy="70" r="12" fill="currentColor" />
        </svg>
      )
    case 'grid':
      return (
        <svg viewBox="0 0 200 140" className={common} aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => {
            const x = 22 + (i % 4) * 41
            const y = 10 + Math.floor(i / 4) * 42
            return (
              <rect key={i} x={x} y={y} width="34" height="36" fill="currentColor" stroke="currentColor" strokeWidth="0.6" style={{ animation: `tile 3.6s ${(i * 0.37) % 2.4}s ease-in-out infinite`, animationPlayState: s, fillOpacity: 0.06 }} />
            )
          })}
        </svg>
      )
  }
}

export const motifKeyframes = `
@keyframes beam { from { rotate: -14deg } to { rotate: 14deg } }
@keyframes bar { from { scale: 1 0.15 } to { scale: 1 1 } }
@keyframes draw { from { stroke-dashoffset: 260 } to { stroke-dashoffset: 0 } }
@keyframes spin { to { rotate: 360deg } }
@keyframes iris { from { scale: 0.6 } to { scale: 1.6 } }
@keyframes dash { to { stroke-dashoffset: -16 } }
@keyframes pulse { 0%,100% { scale: 1 } 50% { scale: 1.5 } }
@keyframes tile { 0%,100% { fill-opacity: 0.06 } 45% { fill-opacity: 0.6 } }
`
