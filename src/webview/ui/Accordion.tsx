import { ChevronRightIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { cn } from '../lib/utils'

export interface AccordionProps {
  readonly title: ReactNode
  readonly leading?: ReactNode
  readonly trailing?: ReactNode
  readonly children: ReactNode
  readonly defaultOpen?: boolean
  readonly open?: boolean
  readonly onOpenChange?: (open: boolean) => void
  readonly className?: string
  readonly bodyClassName?: string
  readonly headerTestId?: string
  readonly monoTitle?: boolean
}

/** Cline-style bordered collapsible card for tool logs, commands, and file diffs. */
export function Accordion({
  title,
  leading,
  trailing,
  children,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  className,
  bodyClassName,
  headerTestId,
  monoTitle = false,
}: AccordionProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const isOpen = controlledOpen ?? uncontrolledOpen
  const toggle = () => {
    const next = !isOpen
    if (controlledOpen === undefined) setUncontrolledOpen(next)
    onOpenChange?.(next)
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-[6px] border border-vsc-border bg-surface-1',
        className,
      )}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        {...(headerTestId ? { 'data-testid': headerTestId } : {})}
        onClick={toggle}
        className={cn(
          'flex w-full items-center gap-1.5 border-0 bg-transparent px-2.5 py-1.5 text-left text-[0.75rem] text-vsc-fg transition-colors duration-100',
          'hover:bg-list-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-vsc-focus',
        )}
      >
        <ChevronRightIcon
          size={13}
          aria-hidden="true"
          className={cn(
            'shrink-0 text-vsc-desc transition-transform duration-150',
            isOpen && 'rotate-90',
          )}
        />
        {leading ? <span className="inline-flex shrink-0 items-center">{leading}</span> : null}
        <span
          className={cn(
            'min-w-0 flex-1 truncate font-medium',
            monoTitle && 'font-mono text-[0.71875rem]',
          )}
        >
          {title}
        </span>
        {trailing ? (
          <span className="inline-flex shrink-0 items-center gap-1.5">{trailing}</span>
        ) : null}
      </button>
      {isOpen ? (
        <div
          className={cn(
            'overflow-x-auto border-t border-vsc-border bg-vsc-code text-[0.71875rem]',
            bodyClassName,
          )}
        >
          {children}
        </div>
      ) : null}
    </div>
  )
}
