import { cn } from '../lib/utils'

export interface SegmentedOption<T extends string> {
  readonly value: T
  readonly label: string
  readonly count?: number
}

export interface SegmentedControlProps<T extends string> {
  readonly value: T
  readonly options: ReadonlyArray<SegmentedOption<T>>
  readonly onChange: (value: T) => void
  readonly ariaLabel: string
  readonly className?: string
}

/** Compact segmented tab switcher for secondary views like Environments & Usage. */
export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'grid gap-0.5 rounded-[6px] border border-vsc-border bg-surface-1 p-0.5',
        className,
      )}
      style={{ gridTemplateColumns: `repeat(${Math.max(1, options.length)}, minmax(0, 1fr))` }}
      onKeyDown={(event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
        event.preventDefault()
        const index = options.findIndex((item) => item.value === value)
        if (index < 0 || options.length === 0) return
        const nextIndex =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? options.length - 1
              : (index + (event.key === 'ArrowRight' ? 1 : options.length - 1)) % options.length
        const nextOption = options[nextIndex]
        if (nextOption) onChange(nextOption.value)
      }}
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            data-testid={`segment-${option.value}`}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex items-center justify-center gap-1 rounded-[4px] border-0 px-2 py-1 text-[0.71875rem] font-medium transition-colors duration-100',
              'focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-vsc-focus',
              selected
                ? 'bg-vsc-widget font-semibold text-vsc-fg shadow-xs'
                : 'bg-transparent text-vsc-desc hover:text-vsc-fg',
            )}
          >
            <span className="truncate">{option.label}</span>
            {option.count !== undefined ? (
              <span className="text-[0.625rem] tabular-nums opacity-70">{option.count}</span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
