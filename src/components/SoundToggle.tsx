import { useEffect, useState } from 'react'
import { onSoundtrack, setSoundtrackQuiet, toggleSoundtrack } from '../lib/soundtrack'

/**
 * Floating sound on/off control. Appears only when a soundtrack file exists and
 * has been started; ducks the music once the visitor scrolls past the hero.
 */
export default function SoundToggle() {
  const [state, setState] = useState({ available: false, playing: false })
  const [started, setStarted] = useState(false)

  useEffect(
    () =>
      onSoundtrack((s) => {
        setState(s)
        if (s.playing) setStarted(true)
      }),
    [],
  )

  useEffect(() => {
    if (!started) return
    const onScroll = () => setSoundtrackQuiet(window.scrollY > window.innerHeight * 1.6)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [started])

  if (!state.available || !started) return null
  return (
    <button
      type="button"
      onClick={toggleSoundtrack}
      aria-pressed={state.playing}
      aria-label={state.playing ? 'Mute music' : 'Play music'}
      className="eyebrow fixed bottom-5 left-1/2 z-[140] -translate-x-1/2 flex items-center gap-2.5 rounded-full border border-paper/15 bg-ink/60 px-4 py-2.5 text-paper/80 mix-blend-normal backdrop-blur-md transition-colors hover:border-lime hover:text-lime md:bottom-7"
      data-cursor="hover"
    >
      <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className="w-[2px] rounded-full bg-current"
            style={{
              height: state.playing ? undefined : '3px',
              animation: state.playing ? `sound-bar 0.9s ${i * 0.15}s ease-in-out infinite alternate` : 'none',
            }}
          />
        ))}
      </span>
      {state.playing ? 'Sound on' : 'Sound off'}
    </button>
  )
}
