export interface StreamSlotLimits {
  perKey: number
  perIp: number
  total: number
}

export interface StreamSlots {
  acquire(keyId: number, ip: string, onEvict: () => void): (() => void) | null
}

export function createStreamSlots(limits: StreamSlotLimits): StreamSlots {
  const byKey = new Map<number, Set<{ evict: () => void }>>()
  const byIp = new Map<string, number>()
  let total = 0

  return {
    acquire(keyId, ip, onEvict) {
      const open = byKey.get(keyId)
      if (open && open.size >= limits.perKey) {
        const [oldest] = open
        oldest?.evict()
      }
      if ((byIp.get(ip) ?? 0) >= limits.perIp || total >= limits.total) return null

      const streams = byKey.get(keyId) ?? new Set()
      byKey.set(keyId, streams)
      byIp.set(ip, (byIp.get(ip) ?? 0) + 1)
      total += 1

      const stream = {
        evict: () => {
          release()
          onEvict()
        },
      }
      streams.add(stream)

      function release(): void {
        if (!streams.delete(stream)) return
        if (streams.size === 0 && byKey.get(keyId) === streams) byKey.delete(keyId)
        const ipCount = (byIp.get(ip) ?? 0) - 1
        if (ipCount > 0) byIp.set(ip, ipCount)
        else byIp.delete(ip)
        total -= 1
      }
      return release
    },
  }
}

interface SharedPoller<T> {
  listeners: Set<(value: T) => void>
  timer: NodeJS.Timeout | null
}

export interface PollerHub<T> {
  subscribe(key: string, poll: () => Promise<T | null>, listener: (value: T) => void): () => void
}

export function createPollerHub<T>(opts: {
  intervalMs: number
  onError: (key: string, err: unknown) => void
}): PollerHub<T> {
  const pollers = new Map<string, SharedPoller<T>>()

  function schedule(key: string, poller: SharedPoller<T>, poll: () => Promise<T | null>): void {
    poller.timer = setTimeout(() => {
      void (async () => {
        try {
          const value = await poll()
          if (value !== null) for (const listener of [...poller.listeners]) listener(value)
        } catch (err) {
          opts.onError(key, err)
        }
        if (poller.listeners.size > 0) schedule(key, poller, poll)
      })()
    }, opts.intervalMs)
  }

  return {
    subscribe(key, poll, listener) {
      let poller = pollers.get(key)
      if (!poller) {
        poller = { listeners: new Set(), timer: null }
        pollers.set(key, poller)
        schedule(key, poller, poll)
      }
      const joined = poller
      joined.listeners.add(listener)
      return () => {
        joined.listeners.delete(listener)
        if (joined.listeners.size > 0 || pollers.get(key) !== joined) return
        if (joined.timer) clearTimeout(joined.timer)
        pollers.delete(key)
      }
    },
  }
}
