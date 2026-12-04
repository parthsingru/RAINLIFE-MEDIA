/** Renders text as individually animatable words; screen readers get the plain sentence. */
export default function Words({ text, className = '', wordClass = '' }: { text: string; className?: string; wordClass?: string }) {
  const words = text.split(/\s+/).filter(Boolean)
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((w, i) => (
          <span key={i} className="inline-block overflow-hidden pb-[0.08em] -mb-[0.08em] align-top">
            <span data-word className={`inline-block ${wordClass}`}>
              {w}
            </span>
            {i < words.length - 1 ? ' ' : ''}
          </span>
        ))}
      </span>
    </span>
  )
}
