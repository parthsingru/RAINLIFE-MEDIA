import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { ArrowUpRight } from 'lucide-react'
import InstagramIcon from './InstagramIcon'
import { gsap, ScrollTrigger } from '../lib/gsap'
import { INSTAGRAM_URL } from '../lib/site'
import { startScroll, stopScroll } from '../lib/scroll'
import { PAGES, pageHref, type Route } from '../lib/router'
import Logo from './Logo'

/**
 * Minimal fixed nav, one link per page; the current page is marked in lime. Colour
 * follows the section underneath: any section with data-theme="light" flips the nav to
 * ink-on-paper.
 */
export default function Nav({ ready, route }: { ready: boolean; route: Route }) {
  const [light, setLight] = useState(false)
  const [hidden, setHidden] = useState(false)
  // past the top, the bar gets a backing so it never sits bare on the copy
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)

  // theme switching per section
  useEffect(() => {
    if (!ready) return
    const triggers = Array.from(document.querySelectorAll<HTMLElement>('[data-theme]')).map((el) =>
      ScrollTrigger.create({
        trigger: el,
        start: 'top 40px',
        end: 'bottom 40px',
        // the nav registers before the sections' pins exist — measure it after them
        refreshPriority: -1,
        onToggle: (self) => {
          if (self.isActive) setLight(el.dataset.theme === 'light')
        },
      }),
    )
    // hide on scroll down, show on scroll up
    const dir = ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: (self) => {
        setHidden(self.direction === 1 && self.scroll() > 400)
        setScrolled(self.scroll() > 80)
      },
    })
    return () => {
      triggers.forEach((t) => t.kill())
      dir.kill()
    }
  }, [ready])


  // mobile menu
  useEffect(() => {
    const menu = menuRef.current
    if (!menu) return
    if (open) {
      stopScroll()
      gsap.set(menu, { visibility: 'visible' })
      gsap.fromTo(menu, { clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: 0.8, ease: 'expo.out' })
      gsap.fromTo(
        menu.querySelectorAll('[data-menu-item]'),
        { yPercent: 110 },
        { yPercent: 0, duration: 0.9, ease: 'expo.out', stagger: 0.05, delay: 0.1 },
      )
      menu.querySelector<HTMLElement>('a')?.focus()
      const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
      window.addEventListener('keydown', onKey)
      return () => window.removeEventListener('keydown', onKey)
    }
    startScroll()
    gsap.to(menu, {
      clipPath: 'inset(0 0 100% 0)',
      duration: 0.6,
      ease: 'expo.inOut',
      onComplete: () => {
        gsap.set(menu, { visibility: 'hidden' })
      },
    })
  }, [open])

  // the link changes the page itself; this only closes the mobile menu on the way
  const go = (_e: MouseEvent) => setOpen(false)

  const fg = light && !open ? 'text-ink' : 'text-paper'

  return (
    <>
      <a
        href="#main"
        className="eyebrow fixed left-4 top-4 z-[120] -translate-y-24 bg-lime px-4 py-3 text-ink focus:translate-y-0"
      >
        Skip to content
      </a>
      <header
        className={`fixed inset-x-0 top-0 z-[100] transition-[transform,color] duration-700 ease-[var(--ease-out-expo)] ${fg} ${
          hidden && !open ? '-translate-y-full' : 'translate-y-0'
        } ${ready ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 -z-10 border-b backdrop-blur-md transition-opacity duration-500 ${
            light ? 'border-ink/10 bg-paper/80' : 'border-paper/10 bg-ink/70'
          } ${scrolled && !open ? 'opacity-100' : 'opacity-0'}`}
        />
        <div className="container-x flex items-center justify-between py-5 md:py-6">
          <a href={pageHref('home')} onClick={go} aria-label="RAINLIFE MEDIA — home" data-cursor="hover" className="block">
            <Logo plate={light && !open} className="w-[132px] md:w-[164px]" />
          </a>

          <nav aria-label="Primary" className="hidden items-center gap-9 lg:flex">
            {PAGES.map((l) => (
              <a
                key={l.id}
                href={pageHref(l.id)}
                onClick={go}
                aria-current={route === l.id ? 'location' : undefined}
                className={`group relative text-[0.82rem] font-medium tracking-wide ${route === l.id ? 'text-lime' : ''}`}
              >
                <span className="relative inline-block overflow-hidden align-top">
                  <span className="block transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:-translate-y-full">
                    {l.label}
                  </span>
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-full block text-lime transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:-translate-y-full"
                  >
                    {l.label}
                  </span>
                </span>
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            {/* the festival countdown docks here once you're past the hero (Countdown.tsx) */}
            <span id="nav-slot" className="flex items-center empty:hidden" />
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="RAINLIFE MEDIA on Instagram (opens in a new tab)"
              data-cursor="hover"
              className={`hidden items-center gap-2 rounded-full border px-4 py-2 text-[0.78rem] font-medium transition-colors duration-300 md:inline-flex ${
                light ? 'border-ink/20 hover:bg-ink hover:text-paper' : 'border-paper/20 hover:bg-paper hover:text-ink'
              }`}
            >
              <InstagramIcon size={14} strokeWidth={1.6} /> Instagram
            </a>
            <button
              ref={toggleRef}
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-controls="mobile-menu"
              aria-label={open ? 'Close menu' : 'Open menu'}
              className="relative grid h-11 w-11 place-items-center lg:hidden"
            >
              <span
                className={`absolute h-px w-6 bg-current transition-transform duration-500 ${open ? 'rotate-45' : '-translate-y-1'}`}
              />
              <span
                className={`absolute h-px w-6 bg-current transition-transform duration-500 ${open ? '-rotate-45' : 'translate-y-1'}`}
              />
            </button>
          </div>
        </div>
      </header>

      <div
        id="mobile-menu"
        ref={menuRef}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        className="invisible fixed inset-0 z-[90] flex flex-col justify-between bg-ink px-6 pb-10 pt-28 lg:hidden"
        style={{ clipPath: 'inset(0 0 100% 0)' }}
      >
        <nav aria-label="Mobile" className="flex flex-col gap-1">
          {PAGES.map((l, i) => (
            <span key={l.id} className="line-mask">
              <a
                data-menu-item
                href={pageHref(l.id)}
                onClick={go}
                aria-current={route === l.id ? 'location' : undefined}
                tabIndex={open ? 0 : -1}
                className={`display line-inner flex items-baseline gap-4 py-1 text-[13vw] ${route === l.id ? 'text-lime' : 'text-paper'}`}
              >
                <span className="font-sans text-xs font-medium tracking-[0.2em] text-mist">0{i + 1}</span>
                {l.label}
              </a>
            </span>
          ))}
        </nav>
        <a
          href={INSTAGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          tabIndex={open ? 0 : -1}
          className="eyebrow flex items-center justify-between border-t border-line pt-6 text-paper"
        >
          <span className="flex items-center gap-3">
            <InstagramIcon size={16} strokeWidth={1.6} /> @rainlifemedia
          </span>
          <ArrowUpRight size={18} className="text-lime" />
        </a>
      </div>
    </>
  )
}
