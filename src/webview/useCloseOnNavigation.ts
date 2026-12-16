import { useEffect, useEffectEvent } from 'react'

/** Native title bar navigation has no pointerdown in the webview. */
export function useCloseOnNavigation(close: () => void) {
  const dismiss = useEffectEvent(close)
  useEffect(() => {
    const listener = () => dismiss()
    window.addEventListener('t3-close-transient-ui', listener)
    return () => window.removeEventListener('t3-close-transient-ui', listener)
  }, [])
}
