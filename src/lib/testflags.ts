/**
 * Test switches for hunting the intro flicker on a real machine. Each turns one suspect
 * off through the page address, e.g.  /?intro=1&bloom=0  or several at once
 * /?intro=1&bloom=0&hud=0.  /?intro=1&safe=1 turns them all off;  &monitor=1 adds a small
 * on-screen readout of frame rate, stalls and canvas size.
 *
 *   bloom=0    the glow post-effect (anti-aliasing stays on)
 *   hud=0      intro overlays: letterbox text, captions, ticket/scan pills, white flash, clip mask
 *   extras=0   arrival production: LED screens, sparks, pixel strips, arch lights, truss
 *   lights=0   every moving-head beam and the lasers
 *   crowd=0    the modelled crowd bodies (back to plain silhouettes)
 *   autores=0  automatic resolution changes
 *   bob=0      the walking head bob
 *
 * Without any of these in the address nothing changes for visitors.
 */
const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search)
const safe = q.get('safe') === '1'
const on = (k: string) => !safe && q.get(k) !== '0'

export const testFlags = {
  bloom: on('bloom'),
  hud: on('hud'),
  extras: on('extras'),
  lights: on('lights'),
  crowd: on('crowd'),
  autores: on('autores'),
  bob: on('bob'),
  monitor: q.get('monitor') === '1',
}

/** the switches that are off, for the on-screen readout */
export const flagsOff = (Object.keys(testFlags) as (keyof typeof testFlags)[]).filter(
  (k) => k !== 'monitor' && !testFlags[k],
)
