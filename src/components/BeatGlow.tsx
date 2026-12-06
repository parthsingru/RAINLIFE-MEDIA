import { useEffect } from 'react'
import { onSoundtrack, readBeat } from '../lib/soundtrack'

/**
 * Makes the page's soft lime glows (elements marked data-beat) swell on each kick while
 * the soundtrack plays. Uses the standalone CSS `scale` property, which stacks on top of
 * whatever transform the glow already animates, so it stays on the compositor. Only glows
 * currently on screen are touched, and nothing runs while the music is off.
 */
export default function BeatGlow({ ready }: { ready: boolean }) {
  useEffect(() => {
    if (!ready) return
    const visible = new Set<HTMLElement>()
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const el = e.target as HTMLElement
        if (e.isIntersecting) visible.add(el)
        else {
          visible.delete(el)
          el.style.scale = ''
        }
      }
    })
    document.querySelectorAll<HTMLElement>('[data-beat]').forEach((el) => io.observe(el))

    let raf = 0
    let playing = false
    const loop = () => {
      const b = readBeat()
      const s = (1 + b.kick * 0.14 + b.level * 0.08).toFixed(3)
      visible.forEach((el) => (el.style.scale = s))
      // keep going until the music stops and the last swell has settled
      if (playing || b.kick > 0.01 || b.level > 0.01) raf = requestAnimationFrame(loop)
      else visible.forEach((el) => (el.style.scale = ''))
    }
    const off = onSoundtrack(({ playing: p }) => {
      playing = p
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(loop)
    })
    return () => {
      off()
      cancelAnimationFrame(raf)
      io.disconnect()
      document.querySelectorAll<HTMLElement>('[data-beat]').forEach((el) => (el.style.scale = ''))
    }
  }, [ready])
  return null
}
