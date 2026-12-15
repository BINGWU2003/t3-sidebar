// Combine visible conversations and expanded session rows. Watching a row alone never
// requests next-prompt suggestions. Each thread has at most one subscription per window.
export function subscriptionDemand(
  connected: boolean,
  views: ReadonlyMap<string, { activeThreadId?: string | undefined }>,
  watches: ReadonlyMap<string, ReadonlySet<string>>,
  resolve: (id: string) => string | undefined,
  renders: (view: string) => boolean,
) {
  const selected = new Set<string>()
  const open = new Set<string>()
  const composed = new Set<string>()
  if (connected) {
    for (const [key, view] of views) {
      const id = view.activeThreadId && resolve(view.activeThreadId)
      if (!id) continue
      open.add(id)
      selected.add(id)
      if (renders(key)) composed.add(id)
    }
    for (const ids of watches.values())
      for (const key of ids) {
        const id = resolve(key)
        if (id) selected.add(id)
      }
  }
  return { selected, open, composed }
}
