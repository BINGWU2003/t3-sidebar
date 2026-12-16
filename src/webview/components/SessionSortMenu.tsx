import { CheckIcon } from '../ui/Codicons'
import { useCloseOnNavigation } from '../useCloseOnNavigation'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { SESSION_SORTS, type SessionSort } from '../../shared/sessionSort'
import type { Locale } from '../../shared/i18n'
import { clampMenuPosition } from '../../shared/assistantQuoteMenu'
import { useLocale, useT } from '../i18n'

const SORT_LABELS_ZH: Record<SessionSort, string> = {
  'date-desc': '时间 · 最新优先',
  'date-asc': '时间 · 最早优先',
  'title-asc': '标题 · A → Z',
  'title-desc': '标题 · Z → A',
}

export function sessionSortLabel(value: SessionSort, locale: Locale): string {
  if (locale === 'zh-CN') return SORT_LABELS_ZH[value]
  return SESSION_SORTS.find((option) => option.value === value)!.label
}

export function SessionSortMenu({
  anchor,
  value,
  onChange,
  onClose,
}: {
  anchor: HTMLButtonElement
  value: SessionSort
  onChange: (value: SessionSort) => void
  onClose: () => void
}) {
  useCloseOnNavigation(onClose)
  const popup = useRef<HTMLDivElement>(null)
  const locale = useLocale()
  const t = useT()
  const [position, setPosition] = useState({ x: 0, y: 0 })
  useLayoutEffect(() => {
    const node = popup.current!
    const box = anchor.getBoundingClientRect()
    setPosition(
      clampMenuPosition(
        { x: box.right - node.offsetWidth, y: box.bottom + 4 },
        { width: node.offsetWidth, height: node.offsetHeight },
        { width: innerWidth, height: innerHeight },
      ),
    )
    node.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus()
  }, [anchor])
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (
        !popup.current?.contains(event.target instanceof Node ? event.target : null) &&
        !anchor.contains(event.target instanceof Node ? event.target : null)
      )
        onClose()
    }
    document.addEventListener('pointerdown', outside)
    window.addEventListener('resize', onClose)
    window.addEventListener('blur', onClose)
    return () => {
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('resize', onClose)
      window.removeEventListener('blur', onClose)
    }
  }, [anchor, onClose])
  return createPortal(
    <div
      ref={popup}
      className="selection-context-menu session-sort-menu"
      role="menu"
      aria-label={t('sessions.sortSessions')}
      style={{ left: position.x, top: position.y }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' || event.key === 'Tab') {
          if (event.key === 'Escape') event.preventDefault()
          event.stopPropagation()
          onClose()
          anchor.focus()
          return
        }
        const buttons = [...popup.current!.querySelectorAll<HTMLButtonElement>('button')]
        const index = buttons.findIndex((button) => button === document.activeElement)
        const next =
          event.key === 'ArrowDown'
            ? (index + 1) % buttons.length
            : event.key === 'ArrowUp'
              ? (index - 1 + buttons.length) % buttons.length
              : event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? buttons.length - 1
                  : -1
        if (next >= 0) {
          event.preventDefault()
          buttons[next]?.focus()
        }
      }}
    >
      {SESSION_SORTS.map((option) => (
        <button
          key={option.value}
          role="menuitemradio"
          aria-checked={value === option.value}
          onClick={() => {
            onChange(option.value)
            onClose()
            anchor.focus()
          }}
        >
          <CheckIcon
            size={13}
            style={{ visibility: value === option.value ? 'visible' : 'hidden' }}
          />
          {sessionSortLabel(option.value, locale)}
        </button>
      ))}
    </div>,
    document.body,
  )
}
