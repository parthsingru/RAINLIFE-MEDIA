import type { MouseEvent } from 'react'
import { ArrowUp, ArrowUpRight } from 'lucide-react'
import InstagramIcon from '../components/InstagramIcon'
import { INSTAGRAM_URL, IPS, igUrl } from '../lib/site'
import { scrollToTarget } from '../lib/scroll'
import { prefersReducedMotion, setReducedMotion } from '../lib/gsap'
import Logo from '../components/Logo'
import IpBadge from '../components/IpBadge'

const YEAR = new Date().getFullYear()

const LINKS = [
  { href: '#about', label: 'About' },
  { href: '#expertise', label: 'Services' },
  { href: '#work', label: 'Portfolio' },
  { href: '#ips', label: 'Our IPs' },
  { href: '#approach', label: 'Approach' },
]

export default function Footer() {
  const go = (href: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    scrollToTarget(href)
  }
  return (
    <footer data-theme="dark" className="relative border-t border-line bg-ink pt-20 text-paper md:pt-28">
      <div className="container-x">
        <div className="grid gap-14 md:grid-cols-12">
          <div className="md:col-span-5">
            <Logo className="w-[220px] md:w-[300px]" />
            <p className="mt-8 max-w-xs leading-relaxed text-paper/55">
              A creative media agency bringing brands, people and culture together.
            </p>
          </div>

          <nav aria-label="Footer" className="md:col-span-3 md:col-start-7">
            <p className="eyebrow mb-6 text-mist">Explore</p>
            <ul className="space-y-3">
              {LINKS.map((l) => (
                <li key={l.href}>
                  <a href={l.href} onClick={go(l.href)} className="font-display text-xl font-semibold tracking-tight transition-colors hover:text-lime">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="md:col-span-3">
            <p className="eyebrow mb-6 text-mist">Follow</p>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-3 font-display text-xl font-semibold tracking-tight transition-colors hover:text-lime"
            >
              <InstagramIcon size={20} strokeWidth={1.6} /> Instagram
              <ArrowUpRight size={18} className="transition-transform duration-300 group-hover:-translate-y-1 group-hover:translate-x-1" />
            </a>
            <p className="mt-2 text-sm text-paper/45">@rainlifemedia</p>

            <p className="eyebrow mb-4 mt-10 text-mist">Our IPs</p>
            <ul className="space-y-2.5">
              {IPS.map((ip) => (
                <li key={ip.slug}>
                  <a
                    href={igUrl(ip.handle)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-center gap-2 text-paper/75 transition-colors hover:text-lime"
                  >
                    <IpBadge ip={ip} decorative className="h-7 w-7" />
                    <span>
                      {ip.name} <span className="text-paper/40">@{ip.handle}</span>
                    </span>
                    <ArrowUpRight size={14} className="opacity-0 transition-opacity group-hover:opacity-100" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p
          aria-hidden="true"
          className="display mt-20 select-none whitespace-nowrap text-[13.4vw] leading-[0.8] text-transparent md:mt-28"
          style={{ WebkitTextStroke: '1px rgba(245,244,239,0.14)' }}
        >
          Rainlife Media
        </p>

        <div className="flex flex-col gap-4 border-t border-line py-8 text-xs text-paper/45 md:flex-row md:items-center md:justify-between">
          <p>© {YEAR} RAINLIFE MEDIA. All rights reserved.</p>
          <button
            type="button"
            onClick={() => setReducedMotion(!prefersReducedMotion())}
            className="eyebrow text-paper/60 transition-colors hover:text-lime"
          >
            {prefersReducedMotion() ? 'Turn animations on' : 'Reduce motion'}
          </button>
          <a href="#top" onClick={go('#top')} className="eyebrow inline-flex items-center gap-2 text-paper/60 transition-colors hover:text-lime">
            Back to top <ArrowUp size={13} />
          </a>
        </div>
      </div>
    </footer>
  )
}
