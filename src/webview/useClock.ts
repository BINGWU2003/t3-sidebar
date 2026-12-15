import { useEffect, useState } from 'react'

/** Keep relative time labels current even when the server is idle. */
export function useClock() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return now
}
