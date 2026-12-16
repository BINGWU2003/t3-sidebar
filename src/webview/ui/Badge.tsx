import type { HTMLAttributes } from 'react'
import { cn } from '../lib/utils'

export type BadgeTone = 'neutral' | 'info' | 'ok' | 'warn' | 'err'

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  readonly tone?: BadgeTone
}

const toneStyles: Record<BadgeTone, string> = {
  neutral: 'bg-surface-2 text-vsc-desc border-transparent',
  info: 'bg-vsc-link/15 text-vsc-link border-transparent',
  ok: 'bg-vsc-ok/15 text-vsc-ok border-transparent',
  warn: 'bg-vsc-warn/15 text-vsc-warn border-transparent',
  err: 'bg-vsc-err/15 text-vsc-err border-transparent',
}

/** Compact metadata badge for branches, PRs, environments, and status pills. */
export function Badge({ tone = 'neutral', className, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full shrink-0 items-center gap-1 rounded-[4px] border px-1.5 py-0.5 text-[0.65625rem] leading-tight font-medium whitespace-nowrap',
        toneStyles[tone],
        className,
      )}
      {...rest}
    />
  )
}
