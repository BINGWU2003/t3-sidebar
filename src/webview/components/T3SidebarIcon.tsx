import type { SVGProps } from 'react'

export function T3SidebarIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      fill="currentColor"
      aria-hidden="true"
      {...props}
    >
      <g transform="translate(6 0) skewX(-9)">
        <path d="M8 22H51L46 36H34V74L20 82V36H3Z" />
        <path d="M56 22H87L95 30V45L88 51L95 57V70L87 78H43V64H80V57H55V45H80V36H51Z" />
      </g>
    </svg>
  )
}
