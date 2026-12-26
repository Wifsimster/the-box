import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createPollerHub, createStreamSlots } from './live-stream-hub.js'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('createStreamSlots', () => {
  it('closes the oldest stream of a key that reaches its cap', () => {
    const slots = createStreamSlots({ perKey: 2, perIp: 10, total: 2 })
    const evicted: string[] = []
    const open = (name: string) => slots.acquire(1, 'a', () => evicted.push(name))
    const first = open('first')
    assert.ok(first)
    assert.ok(open('second'))
    assert.ok(open('third'))
    assert.deepEqual(evicted, ['first'])
    first()
    assert.ok(open('fourth'))
    assert.deepEqual(evicted, ['first', 'second'])
  })

  it('frees a slot only once per release', () => {
    const slots = createStreamSlots({ perKey: 5, perIp: 2, total: 10 })
    const first = slots.acquire(1, 'a', () => {})
    assert.ok(first)
    assert.ok(slots.acquire(1, 'a', () => {}))
    first()
    first()
    assert.ok(slots.acquire(1, 'a', () => {}))
    assert.equal(slots.acquire(1, 'a', () => {}), null)
  })

  it('applies the per-IP and global caps across keys', () => {
    const slots = createStreamSlots({ perKey: 5, perIp: 1, total: 2 })
    assert.ok(slots.acquire(1, 'a', () => {}))
    assert.equal(slots.acquire(2, 'a', () => {}), null)
    assert.ok(slots.acquire(2, 'b', () => {}))
    assert.equal(slots.acquire(3, 'c', () => {}), null)
  })
})

describe('createPollerHub', () => {
  it('shares one poll between subscribers and stops with the last one', async () => {
    let polls = 0
    const hub = createPollerHub<number>({ intervalMs: 10, onError: () => {} })
    const poll = async () => ++polls
    const a: number[] = []
    const b: number[] = []
    const stopA = hub.subscribe('slug', poll, (v) => a.push(v))
    const stopB = hub.subscribe('slug', poll, (v) => b.push(v))
    await wait(60)
    assert.ok(a.length > 0)
    assert.deepEqual(a, b)
    assert.equal(polls, a.length)
    stopA()
    stopB()
    await wait(20)
    const settled = polls
    await wait(40)
    assert.equal(polls, settled)
  })

  it('keeps polling after an error', async () => {
    let polls = 0
    let errors = 0
    const hub = createPollerHub<number>({ intervalMs: 5, onError: () => errors++ })
    const got: number[] = []
    const stop = hub.subscribe(
      'slug',
      async () => {
        polls += 1
        if (polls === 1) throw new Error('boom')
        return polls
      },
      (v) => got.push(v),
    )
    await wait(60)
    stop()
    assert.equal(errors, 1)
    assert.ok(got.length > 0)
  })
})
