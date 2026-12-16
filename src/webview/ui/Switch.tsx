import { Switch as BaseSwitch } from '@base-ui/react/switch'
import { cn } from '../lib/utils'

export interface SwitchProps {
  readonly checked: boolean
  readonly onCheckedChange: (checked: boolean) => void
  readonly disabled?: boolean
  readonly ariaLabel: string
  readonly id?: string
  readonly className?: string
}

/** Accessible toggle switch built on @base-ui/react/switch. */
export function Switch({
  checked,
  onCheckedChange,
  disabled = false,
  ariaLabel,
  id,
  className,
}: SwitchProps) {
  return (
    <BaseSwitch.Root
      {...(id ? { id } : {})}
      checked={checked}
      disabled={disabled}
      aria-label={ariaLabel}
      onCheckedChange={onCheckedChange}
      className={cn(
        'relative inline-flex h-[18px] w-[32px] shrink-0 cursor-pointer items-center rounded-full border border-transparent p-0.5 transition-colors duration-150',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vsc-focus',
        'disabled:cursor-default disabled:opacity-45',
        checked ? 'bg-vsc-btn' : 'bg-surface-2 border-vsc-border-strong',
        className,
      )}
    >
      <BaseSwitch.Thumb
        className={cn(
          'block h-3.5 w-3.5 rounded-full border border-vsc-border/40 shadow-xs transition-transform duration-150',
          checked ? 'translate-x-[14px] bg-vsc-btn-fg' : 'translate-x-0 bg-vsc-fg/80',
        )}
      />
    </BaseSwitch.Root>
  )
}
