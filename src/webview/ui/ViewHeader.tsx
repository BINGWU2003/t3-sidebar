import type { ReactNode } from 'react'
import { cn } from '../lib/utils'
import { Button } from './Button'

export interface ViewHeaderProps {
  readonly title: string
  readonly subtitle?: string
  readonly doneLabel: string
  readonly onDone: () => void
  readonly actions?: ReactNode
  readonly className?: string
  readonly testId?: string
}

/** Unified Cline-style header for full-panel subviews (History, Worktrees, Tasks, Env & Usage). */
export function ViewHeader({
  title,
  subtitle,
  doneLabel,
  onDone,
  actions,
  className,
  testId = 'view-header',
}: ViewHeaderProps) {
  return (
    <header
      data-testid={testId}
      className={cn(
        'flex shrink-0 items-center justify-between gap-2 border-b border-vsc-border px-3.5 py-2.5',
        className,
      )}
    >
      <div className="min-w-0">
        <h2 className="m-0 truncate text-[0.875rem] leading-tight font-semibold text-vsc-fg">
          {title}
        </h2>
        {subtitle ? (
          <p className="m-0 mt-0.5 truncate text-[0.6875rem] text-vsc-desc">{subtitle}</p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {actions}
        <Button variant="primary" size="header" onClick={onDone} data-testid="view-header-done">
          {doneLabel}
        </Button>
      </div>
    </header>
  )
}
