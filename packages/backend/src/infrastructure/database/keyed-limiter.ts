export interface KeyedLimiter {
  run<T>(key: string, fn: () => Promise<T>): Promise<T>
}

export function createKeyedLimiter(maxConcurrent: number): KeyedLimiter {
  const tails = new Map<string, Promise<void>>()
  const waiting: Array<() => void> = []
  let active = 0

  async function acquireSlot(): Promise<void> {
    if (active < maxConcurrent) {
      active++
      return
    }
    await new Promise<void>((resolve) => waiting.push(resolve))
  }

  function releaseSlot(): void {
    const next = waiting.shift()
    if (next) next()
    else active--
  }

  return {
    async run<T>(key: string, fn: () => Promise<T>): Promise<T> {
      const previous = tails.get(key) ?? Promise.resolve()
      let finish = (): void => {}
      const finished = new Promise<void>((resolve) => {
        finish = resolve
      })
      const tail = previous.then(() => finished)
      tails.set(key, tail)

      await previous
      try {
        await acquireSlot()
        try {
          return await fn()
        } finally {
          releaseSlot()
        }
      } finally {
        finish()
        if (tails.get(key) === tail) tails.delete(key)
      }
    },
  }
}
