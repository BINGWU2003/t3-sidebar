import { cn } from '../lib/utils'

export type ProgressTone = 'info' | 'ok' | 'warn' | 'err' | 'auto'

export interface ProgressProps {
  readonly value: number
  readonly max?: number
  readonly tone?: ProgressTone
  readonly ariaLabel?: string
  readonly className?: string
}

function resolveTone(percent: number, tone: ProgressTone): Exclude<ProgressTone, 'auto'> {
  if (tone !== 'auto') return tone
  if (percent >= 85) return 'err'
  if (percent >= 65) return 'warn'
  return 'info'
}

const fillStyles: Record<Exclude<ProgressTone, 'auto'>, string> = {
  info: 'bg-vsc-link',
  ok: 'bg-vsc-ok',
  warn: 'bg-vsc-warn',
  err: 'bg-vsc-err',
}

/** Crisp 4px horizontal progress meter for context window and quota limits. */
export function Progress({ value, max = 100, tone = 'info', ariaLabel, className }: ProgressProps) {
  const safeMax = max > 0 ? max : 100
  const percent = Math.max(0, Math.min(100, (value / safeMax) * 100))
  const resolved = resolveTone(percent, tone)
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
      {...(ariaLabel ? { 'aria-label': ariaLabel } : {})}
      className={cn('h-1 w-full overflow-hidden rounded-full bg-surface-2', className)}
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-150 ease-out',
          fillStyles[resolved],
        )}
        style={{ width: `${percent > 0 ? Math.max(3, percent) : 0}%` }}
      />
    </div>
  )
}
