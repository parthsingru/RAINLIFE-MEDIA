import { LOGO_SRC } from '../lib/site'

/**
 * The original RAINLIFE MEDIA logo file — never redrawn, recoloured, stretched or distorted.
 *
 * The source is a white wordmark on a black square:
 *  - on dark backgrounds the file is used as a luminance mask over pure white, so exactly the
 *    logo's own white pixels show and its black square disappears into the page;
 *  - with `plate` (light backgrounds) the file is shown as-is, on its own black.
 * The wrapper only frames the wordmark area of the square (measured bbox 51,179 → 453,314).
 */
const CROP = { x: 45, y: 172, w: 410, h: 150, size: 500 }
const imgBox = {
  width: `${(CROP.size / CROP.w) * 100}%`,
  left: `${(-CROP.x / CROP.w) * 100}%`,
  top: `${(-CROP.y / CROP.h) * 100}%`,
  aspectRatio: '1 / 1',
} as const

export default function Logo({
  className = '',
  plate = false,
  alt = 'RAINLIFE MEDIA',
}: {
  className?: string
  plate?: boolean
  alt?: string
}) {
  return (
    <span
      role="img"
      aria-label={alt}
      className={`relative inline-block overflow-hidden transition-colors duration-500 ${plate ? 'bg-ink' : 'bg-transparent'} ${className}`}
      style={{ aspectRatio: `${CROP.w} / ${CROP.h}` }}
    >
      {plate ? (
        <img
          src={LOGO_SRC}
          alt=""
          width={CROP.size}
          height={CROP.size}
          decoding="async"
          draggable={false}
          className="absolute max-w-none select-none"
          style={imgBox}
        />
      ) : (
        <span
          aria-hidden="true"
          className="absolute block bg-white"
          style={{
            ...imgBox,
            WebkitMaskImage: `url(${LOGO_SRC})`,
            maskImage: `url(${LOGO_SRC})`,
            maskMode: 'luminance',
            WebkitMaskSize: '100% 100%',
            maskSize: '100% 100%',
            WebkitMaskRepeat: 'no-repeat',
            maskRepeat: 'no-repeat',
          }}
        />
      )}
    </span>
  )
}
