/** Repeated labels from the server have no IDs. Number only siblings with the same identity. */
export function keyedRows<T>(items: readonly T[], identity: (item: T) => string) {
  const seen = new Map<string, number>()
  return items.map((item) => {
    const id = identity(item)
    const occurrence = seen.get(id) ?? 0
    seen.set(id, occurrence + 1)
    return { item, key: occurrence + ':' + id }
  })
}
