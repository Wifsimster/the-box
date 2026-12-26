import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createKeyedQueue } from './keyed-queue.js'

const tick = () => new Promise<void>((resolve) => setImmediate(resolve))

describe('createKeyedQueue', () => {
  it('serializes read-modify-write tasks sharing a key', async () => {
    const run = createKeyedQueue()
    let stored = 0
    const increment = async () => {
      const read = stored
      await tick()
      stored = read + 1
    }
    await Promise.all([run('A', increment), run('A', increment), run('A', increment)])
    assert.equal(stored, 3)
  })

  it('keeps going after a rejected task and reports the rejection', async () => {
    const run = createKeyedQueue()
    const failed = run('A', async () => {
      throw new Error('boom')
    })
    const next = run('A', async () => 'ok')
    await assert.rejects(failed, /boom/)
    assert.equal(await next, 'ok')
  })

  it('does not block other keys', async () => {
    const run = createKeyedQueue()
    let release: () => void = () => {}
    const blocked = run('A', () => new Promise<void>((resolve) => { release = resolve }))
    assert.equal(await run('B', async () => 'free'), 'free')
    release()
    await blocked
  })
})
