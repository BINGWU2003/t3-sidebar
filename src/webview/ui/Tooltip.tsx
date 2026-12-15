import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import type { ReactElement, ReactNode } from 'react'
import { cn } from '../lib/utils'

export function TooltipProvider({ children }: { readonly children: ReactNode }) {
  return <BaseTooltip.Provider delay={350}>{children}</BaseTooltip.Provider>
}

export interface TooltipProps {
  readonly content: ReactNode
  readonly children: ReactElement<Record<string, unknown>>
  readonly side?: 'top' | 'bottom' | 'left' | 'right'
  readonly className?: string
}

/** Accessible hover/focus tooltip built on @base-ui/react/tooltip. */
export function Tooltip({ content, children, side = 'bottom', className }: TooltipProps) {
  return (
    <BaseTooltip.Root>
      <BaseTooltip.Trigger render={children} />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner side={side} sideOffset={5} className="z-50">
          <BaseTooltip.Popup
            className={cn(
              'max-w-[240px] rounded-[5px] border border-vsc-border-strong bg-vsc-menu px-2 py-1 text-[0.6875rem] leading-snug text-vsc-fg shadow-md',
              className,
            )}
          >
            {content}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  )
}
