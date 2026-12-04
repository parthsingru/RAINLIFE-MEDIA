import { ipImage, type IP } from '../lib/site'

/**
 * An IP's own round logo, exactly as supplied (only scaled). A faint ring
 * keeps dark badges visible on the ink background. Pass `decorative` when
 * the IP's name is already written next to it.
 */
export default function IpBadge({ ip, className = '', decorative = false }: { ip: IP; className?: string; decorative?: boolean }) {
  return (
    <img
      src={ipImage(ip, ip.logo)}
      alt={decorative ? '' : `${ip.name} logo`}
      width={512}
      height={512}
      loading="lazy"
      decoding="async"
      className={`shrink-0 rounded-full ring-1 ring-paper/20 ${className}`}
    />
  )
}
