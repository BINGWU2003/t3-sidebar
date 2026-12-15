export type StatusDotTone = 'running' | 'waiting' | 'error' | 'done' | 'idle'

/** Crisp 7px status dot with subtle halo matching the modern sidebar design system. */
export function StatusDot({
  tone,
  label,
  className,
}: {
  readonly tone: StatusDotTone
  readonly label?: string
  readonly className?: string
}) {
  return (
    <span
      className={
        className
          ? `ds-status-dot ds-status-dot--${tone} ${className}`
          : `ds-status-dot ds-status-dot--${tone}`
      }
      {...(label ? { role: 'img', 'aria-label': label, title: label } : { 'aria-hidden': true })}
    />
  )
}
