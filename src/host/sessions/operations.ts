/** Coalesce duplicate deliveries, without treating two identical messages as the same intent. */
export class SessionOperations<T = string | void> {
  private readonly pending = new Map<string, Promise<T>>()
  private readonly completed = new Map<string, T>()
  async run(key: string, work: () => Promise<T>): Promise<T> {
    if (this.completed.has(key)) return this.completed.get(key)!
    const prior = this.pending.get(key)
    if (prior) return prior
    const result = Promise.resolve().then(work)
    this.pending.set(key, result)
    try {
      const value = await result
      this.completed.set(key, value)
      if (this.completed.size > 512) this.completed.delete(this.completed.keys().next().value!)
      return value
    } finally {
      this.pending.delete(key)
    }
  }
}
