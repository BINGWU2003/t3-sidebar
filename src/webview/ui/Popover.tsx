import type { ReactElement, ReactNode } from 'react'
import { Popover as BasePopover } from '@base-ui/react/popover'
import { XIcon } from 'lucide-react'
import { IconButton } from './IconButton'
import { UiIcon } from './UiIcon'

export interface PopoverSheetProps {
  readonly open?: boolean
  readonly onOpenChange?: (open: boolean) => void
  readonly trigger: ReactElement<Record<string, unknown>>
  readonly title: string
  readonly closeLabel: string
  readonly side?: 'top' | 'bottom' | 'left' | 'right'
  readonly align?: 'start' | 'center' | 'end'
  readonly children: ReactNode
}

/** Accessible upward/anchored popover sheet built on @base-ui/react/popover. */
export function PopoverSheet({
  open,
  onOpenChange,
  trigger,
  title,
  closeLabel,
  side = 'top',
  align = 'start',
  children,
}: PopoverSheetProps) {
  return (
    <BasePopover.Root
      {...(open !== undefined ? { open } : {})}
      {...(onOpenChange ? { onOpenChange } : {})}
    >
      <BasePopover.Trigger render={trigger} />
      <BasePopover.Portal>
        <BasePopover.Positioner
          className={`ds-popover-positioner ds-popover-positioner--${side}-${align}`}
          side={side}
          align={align}
          sideOffset={6}
          collisionPadding={8}
          collisionAvoidance={{ side: 'none', align: 'shift' }}
        >
          <BasePopover.Popup className="ds-popover-popup">
            <div className="ds-popover-header">
              <BasePopover.Title className="ds-popover-title">{title}</BasePopover.Title>
              <BasePopover.Close
                render={
                  <IconButton size="sm" variant="ghost" aria-label={closeLabel} title={closeLabel}>
                    <UiIcon icon={XIcon} size="xs" />
                  </IconButton>
                }
              />
            </div>
            <div className="ds-popover-body">{children}</div>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  )
}
