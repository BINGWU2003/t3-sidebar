import type { ReactNode } from 'react'
import { SearchIcon, XIcon } from 'lucide-react'
import { UiIcon } from './UiIcon'
import { IconButton } from './IconButton'

export interface SearchInputProps {
  readonly value: string
  readonly onChange: (value: string) => void
  readonly placeholder: string
  readonly ariaLabel: string
  readonly clearLabel: string
  readonly endAdornment?: ReactNode
  readonly className?: string
}

/** Border-softened full-width search bar with inline clear button and trailing ghost controls. */
export function SearchInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
  clearLabel,
  endAdornment,
  className,
}: SearchInputProps) {
  return (
    <div
      className={
        className ? `thread-search ui-search-field ${className}` : 'thread-search ui-search-field'
      }
    >
      <label className="ui-search-input-wrap">
        <UiIcon icon={SearchIcon} size="sm" className="ui-search-leading-icon" />
        <input
          placeholder={placeholder}
          aria-label={ariaLabel}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      <div className="ui-search-trailing">
        <IconButton
          size="sm"
          className="thread-search-clear ui-search-clear"
          aria-label={clearLabel}
          title={clearLabel}
          disabled={!value}
          style={{ visibility: value ? 'visible' : 'hidden' }}
          onClick={() => onChange('')}
        >
          <UiIcon icon={XIcon} size="xs" />
        </IconButton>
        {endAdornment}
      </div>
    </div>
  )
}
