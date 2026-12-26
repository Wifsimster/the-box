import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createKeyedLimiter } from './keyed-limiter.js'

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 2))

describe('createKeyedLimiter', () => {
  it('never runs more than the allowed number of tasks at once', async () => {
    const limiter = createKeyedLimiter(3)
    let running = 0
    let peak = 0
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        limiter.run(`key-${i}`, async () => {
          running++
          peak = Math.max(peak, running)
          await tick()
          running--
        })
      )
    )
    assert.equal(peak, 3)
    assert.equal(running, 0)
  })

  it('runs tasks sharing a key one at a time, in order', async () => {
    const limiter = createKeyedLimiter(5)
    const events: string[] = []
    await Promise.all(
      [1, 2, 3].map((n) =>
        limiter.run('same', async () => {
          events.push(`start-${n}`)
          await tick()
          events.push(`end-${n}`)
        })
      )
    )
    assert.deepEqual(events, ['start-1', 'end-1', 'start-2', 'end-2', 'start-3', 'end-3'])
  })

  it('does not let one busy key take every slot', async () => {
    const limiter = createKeyedLimiter(2)
    let release = (): void => {}
    const blocked = new Promise<void>((resolve) => {
      release = resolve
    })
    const busy = [1, 2, 3].map(() => limiter.run('busy', () => blocked))
    const other = await limiter.run('other', async () => 'done')
    assert.equal(other, 'done')
    release()
    await Promise.all(busy)
  })

  it('frees the key and the slot when a task throws', async () => {
    const limiter = createKeyedLimiter(1)
    await assert.rejects(
      limiter.run('a', async () => {
        throw new Error('boom')
      }),
      /boom/
    )
    assert.equal(await limiter.run('a', async () => 'ok'), 'ok')
  })
})
