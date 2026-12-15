import { cn } from '../lib/utils'

export function Separator({
  orientation = 'horizontal',
  className,
}: {
  readonly orientation?: 'horizontal' | 'vertical'
  readonly className?: string
}) {
  return (
    <div
      role="separator"
      aria-orientation={orientation}
      className={cn(
        'shrink-0 bg-vsc-border',
        orientation === 'horizontal' ? 'h-px w-full' : 'h-full w-px',
        className,
      )}
    />
  )
}
