import type { ButtonHTMLAttributes, Ref } from 'react'
import { cn } from '../lib/utils'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
export type ButtonSize = 'xs' | 'sm' | 'md' | 'header' | 'icon'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly ref?: Ref<HTMLButtonElement>
  readonly variant?: ButtonVariant
  readonly size?: ButtonSize
}

const variantStyles: Record<ButtonVariant, string> = {
  primary: 'bg-vsc-btn text-vsc-btn-fg border-transparent hover:bg-vsc-btn-hover',
  secondary:
    'bg-vsc-btn-sec text-vsc-btn-sec-fg border-vsc-border hover:bg-vsc-btn-sec-hover hover:border-vsc-border-strong',
  outline:
    'bg-transparent text-vsc-fg border-vsc-border hover:bg-surface-1 hover:border-vsc-border-strong',
  ghost: 'bg-transparent text-vsc-desc border-transparent hover:bg-toolbar-hover hover:text-vsc-fg',
  danger:
    'bg-transparent text-vsc-err border-vsc-err/40 hover:bg-vsc-err/10 hover:border-vsc-err/70',
}

const sizeStyles: Record<ButtonSize, string> = {
  xs: 'h-6 px-2 text-[0.6875rem] gap-1 rounded-[4px]',
  sm: 'h-7 px-2.5 text-[0.75rem] gap-1.5 rounded-[5px]',
  md: 'h-8 px-3 text-[0.78125rem] gap-1.5 rounded-[5px]',
  header: 'h-7 px-3 text-[0.75rem] font-medium gap-1.5 rounded-[5px]',
  icon: 'h-[26px] w-[26px] p-0 rounded-[5px]',
}

/** Cline-style button primitive mapped to native VS Code theme tokens. */
export function Button({
  ref,
  variant = 'secondary',
  size = 'sm',
  type = 'button',
  className,
  ...rest
}: ButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center border font-medium whitespace-nowrap select-none transition-colors duration-100',
        'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vsc-focus',
        'disabled:pointer-events-none disabled:opacity-45',
        variantStyles[variant],
        sizeStyles[size],
        className,
      )}
      {...rest}
    />
  )
}
