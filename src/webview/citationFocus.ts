/** A citation jump moves focus to the cited response, unless the user is typing in an input. */
export function shouldFocusCitedSource(active: Element | null): boolean {
  const element = active
  if (!element || typeof element.matches !== 'function') return true
  return !(
    ('isContentEditable' in element && element.isContentEditable) ||
    element.matches('input, textarea, select')
  )
}
