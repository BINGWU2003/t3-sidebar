import type { ButtonHTMLAttributes, Ref } from 'react'

export type IconButtonVariant = 'ghost' | 'subtle' | 'primary'
export type IconButtonSize = 'sm' | 'md'

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly ref?: Ref<HTMLButtonElement>
  readonly variant?: IconButtonVariant
  readonly size?: IconButtonSize
  readonly active?: boolean
  readonly badgeDot?: boolean
}

/** Unified toolbar icon button: ghost (borderless), subtle (tinted), or primary (single accent). */
export function IconButton({
  ref,
  variant = 'ghost',
  size = 'md',
  active = false,
  badgeDot = false,
  className,
  type = 'button',
  children,
  ...rest
}: IconButtonProps) {
  const classes = [
    'icon-button',
    'ui-icon-btn',
    `ui-icon-btn--${variant}`,
    `ui-icon-btn--${size}`,
    active ? 'selected is-active' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button ref={ref} type={type} className={classes} {...rest}>
      {children}
      {badgeDot ? <span className="ui-icon-btn-dot" aria-hidden="true" /> : null}
    </button>
  )
}
