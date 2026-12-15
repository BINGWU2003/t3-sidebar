import type { ComponentType } from 'react'
import type { LucideProps } from 'lucide-react'

export type UiIconSize = 'xs' | 'sm' | 'md' | 'lg'

const ICON_SIZES: Record<UiIconSize, number> = {
  xs: 13,
  sm: 14,
  md: 15,
  lg: 17,
}

export const UI_ICON_STROKE_WIDTH = 1.55

/** Renders any Lucide icon with consistent stroke weight and optical sizing across T3 Sidebar. */
export function UiIcon({
  icon: Icon,
  size = 'md',
  strokeWidth = UI_ICON_STROKE_WIDTH,
  className,
  ...rest
}: Omit<LucideProps, 'size'> & {
  readonly icon: ComponentType<LucideProps>
  readonly size?: UiIconSize
}) {
  return (
    <Icon
      size={ICON_SIZES[size]}
      strokeWidth={strokeWidth}
      aria-hidden="true"
      className={className ? `ui-icon ${className}` : 'ui-icon'}
      {...rest}
    />
  )
}
