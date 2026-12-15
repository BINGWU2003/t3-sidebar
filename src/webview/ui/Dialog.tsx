import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { XIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../lib/utils'
import { IconButton } from './IconButton'
import { UiIcon } from './UiIcon'

export interface ModalDialogProps {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly title: string
  readonly description?: string
  readonly closeLabel: string
  readonly children: ReactNode
  readonly footer?: ReactNode
  readonly className?: string
}

/** Accessible modal dialog built on @base-ui/react/dialog. */
export function ModalDialog({
  open,
  onOpenChange,
  title,
  description,
  closeLabel,
  children,
  footer,
  className,
}: ModalDialogProps) {
  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="fixed inset-0 z-50 bg-black/45" />
        <BaseDialog.Popup
          className={cn(
            'fixed top-1/2 left-1/2 z-50 flex max-h-[85vh] w-[min(420px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[8px] border border-vsc-border-strong bg-vsc-widget text-vsc-fg shadow-xl',
            className,
          )}
        >
          <div className="flex items-center justify-between gap-2 border-b border-vsc-border px-3.5 py-2.5">
            <div className="min-w-0">
              <BaseDialog.Title className="m-0 truncate text-[0.875rem] font-semibold text-vsc-fg">
                {title}
              </BaseDialog.Title>
              {description ? (
                <BaseDialog.Description className="m-0 mt-0.5 text-[0.71875rem] text-vsc-desc">
                  {description}
                </BaseDialog.Description>
              ) : null}
            </div>
            <BaseDialog.Close
              render={
                <IconButton size="sm" variant="ghost" aria-label={closeLabel} title={closeLabel}>
                  <UiIcon icon={XIcon} size="xs" />
                </IconButton>
              }
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3">{children}</div>
          {footer ? (
            <div className="flex items-center justify-end gap-2 border-t border-vsc-border px-3.5 py-2.5">
              {footer}
            </div>
          ) : null}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  )
}
