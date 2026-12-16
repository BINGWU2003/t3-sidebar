import { CheckIcon } from '../ui/Codicons'
import { useCloseOnNavigation } from '../useCloseOnNavigation'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { clampMenuPosition } from '../../shared/assistantQuoteMenu'
import type { ThreadSummary } from '../../shared/bridge'
import { useT } from '../i18n'

export function SessionTagMenu({
  anchor,
  tags,
  selected,
  onChange,
  environments,
  onToggle,
  onClose,
}: {
  anchor: HTMLButtonElement
  tags: string[]
  selected: ReadonlySet<string>
  onChange: (tags: ReadonlySet<string>) => void
  environments: ThreadSummary[]
  onToggle: (threadId: string) => void
  onClose: () => void
}) {
  useCloseOnNavigation(onClose)
  const popup = useRef<HTMLDivElement>(null)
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
    ;(
      node.querySelector<HTMLButtonElement>('[aria-checked="true"]') ??
      node.querySelector<HTMLButtonElement>('button')
    )?.focus()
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
      className="selection-context-menu session-tag-menu"
      role="menu"
      aria-label={t('sessions.tags.title')}
      style={{ left: position.x, top: position.y }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' || event.key === 'Tab') {
          if (event.key === 'Escape') event.preventDefault()
          event.stopPropagation()
          onClose()
          anchor.focus()
          return
        }
        const buttons = [
          ...popup.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
        ]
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
      {tags.length ? (
        tags.map((tag) => (
          <button
            key={tag}
            role="menuitemcheckbox"
            aria-checked={selected.has(tag)}
            onClick={() => {
              const next = new Set(selected)
              if (next.has(tag)) next.delete(tag)
              else next.add(tag)
              onChange(next)
            }}
          >
            <CheckIcon size={13} style={{ visibility: selected.has(tag) ? 'visible' : 'hidden' }} />
            {tag}
          </button>
        ))
      ) : (
        <p className="tag-menu-hint">{t('sessions.tags.empty')}</p>
      )}
      <button role="menuitem" onClick={() => onChange(new Set())}>
        {t('sessions.tags.clear')}
      </button>
      {environments.length ? <div role="separator" className="tag-menu-separator" /> : null}
      {environments.map((thread) => (
        <button
          key={thread.environmentId ?? 'local'}
          role="menuitemcheckbox"
          aria-checked={thread.hideTaggedThreads ?? false}
          title={thread.hiddenThreadTags?.join(', ')}
          onClick={() => onToggle(thread.id)}
        >
          <CheckIcon
            size={13}
            style={{ visibility: thread.hideTaggedThreads ? 'visible' : 'hidden' }}
          />
          Hide tagged threads{thread.environmentLabel ? ` · ${thread.environmentLabel}` : ''}
        </button>
      ))}
    </div>,
    document.body,
  )
}
