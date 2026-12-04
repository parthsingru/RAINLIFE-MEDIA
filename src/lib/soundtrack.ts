/**
 * Intro soundtrack. The audio file is NOT bundled: put your own licensed copy at
 * public/audio/soundtrack.mp3 (or change SOUNDTRACK.src). Without the file the
 * intro simply runs silent.
 *
 * `dropAt` is the moment in the track (seconds) that should land on the visual
 * drop — when you step out of the tunnel into the show. Playback starts early
 * enough that the two line up.
 */
export const SOUNDTRACK = {
  src: 'audio/soundtrack.mp3',
  /** 5:46 — the drop */
  dropAt: 5 * 60 + 46,
  volume: 0.85,
  /** volume once the visitor has scrolled past the hero */
  quietVolume: 0.3,
}

type Listener = (s: { available: boolean; playing: boolean }) => void
let audio: HTMLAudioElement | null = null
let available = false
let probed: Promise<boolean> | null = null
let target = SOUNDTRACK.volume
let fadeRaf = 0
const listeners = new Set<Listener>()
// dev only: inspect playback from the console, e.g. __soundtrack()?.currentTime
if (import.meta.env.DEV) (window as unknown as { __soundtrack: () => HTMLAudioElement | null }).__soundtrack = () => audio
const emit = () => listeners.forEach((l) => l({ available, playing: !!audio && !audio.paused }))

export function onSoundtrack(l: Listener) {
  listeners.add(l)
  l({ available, playing: !!audio && !audio.paused })
  return () => void listeners.delete(l)
}

/** Checks the file exists and starts buffering it. Resolves false when absent. */
export function probeSoundtrack(): Promise<boolean> {
  if (probed) return probed
  probed = new Promise((resolve) => {
    const a = new Audio()
    a.preload = 'auto'
    const done = (ok: boolean) => {
      a.oncanplay = a.onerror = null
      if (ok) {
        audio = a
        available = true
        a.addEventListener('play', emit)
        a.addEventListener('pause', emit)
        a.addEventListener('ended', emit)
      }
      emit()
      resolve(ok)
    }
    a.oncanplay = () => done(true)
    a.onerror = () => done(false)
    a.src = SOUNDTRACK.src
    a.load()
    // a missing file can take a while to error on some browsers
    window.setTimeout(() => !available && done(false), 6000)
  })
  return probed
}

/**
 * Must be called from a click (browsers block audio otherwise). `leadIn` is how
 * many seconds after now the drop should hit. Resolves once audio is playing.
 */
export async function playSoundtrack(leadIn: number): Promise<boolean> {
  if (!audio) return false
  try {
    audio.volume = 0
    audio.currentTime = Math.max(0, SOUNDTRACK.dropAt - leadIn)
    await audio.play()
    fadeTo(SOUNDTRACK.volume, 1.2)
    return true
  } catch {
    return false
  }
}

function fadeTo(v: number, seconds: number) {
  target = v
  cancelAnimationFrame(fadeRaf)
  if (!audio) return
  const a = audio
  const from = a.volume
  const start = performance.now()
  const step = (now: number) => {
    const k = Math.min(1, (now - start) / (seconds * 1000))
    a.volume = Math.min(1, Math.max(0, from + (target - from) * k))
    if (k < 1) fadeRaf = requestAnimationFrame(step)
  }
  fadeRaf = requestAnimationFrame(step)
}

/** Duck the music once the visitor reads the rest of the page. */
export function setSoundtrackQuiet(quiet: boolean) {
  if (!audio || audio.paused) return
  const v = quiet ? SOUNDTRACK.quietVolume : SOUNDTRACK.volume
  if (v !== target) fadeTo(v, 0.8)
}

export function toggleSoundtrack() {
  if (!audio) return
  if (audio.paused) {
    audio.volume = 0
    void audio.play().then(() => fadeTo(SOUNDTRACK.volume, 0.6))
  } else {
    audio.pause()
  }
}

/** Short synthesised "access granted" beep for the wristband scan (no file needed). */
export function scanBeep() {
  if (!audio || audio.paused) return
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    ;[0, 0.11].forEach((at, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'sine'
      o.frequency.value = i ? 1760 : 1320
      g.gain.setValueAtTime(0, ctx.currentTime + at)
      g.gain.linearRampToValueAtTime(0.12, ctx.currentTime + at + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.09)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + at)
      o.stop(ctx.currentTime + at + 0.1)
    })
    window.setTimeout(() => void ctx.close(), 600)
  } catch {
    /* no Web Audio — skip the beep */
  }
}
