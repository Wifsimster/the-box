import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { gameErrorKind, retryWhileBusy } from './gameErrors'

const errorWith = (code: string) => Object.assign(new Error(code), { code })

describe('gameErrorKind', () => {
  it('classifies the session errors and leaves the rest alone', () => {
    assert.equal(gameErrorKind(errorWith('SESSION_ALREADY_COMPLETED')), 'finished')
    assert.equal(gameErrorKind(errorWith('ROUND_TIME_EXPIRED')), 'time-expired')
    assert.equal(gameErrorKind(errorWith('POSITION_ALREADY_SOLVED')), 'out-of-sync')
    assert.equal(gameErrorKind(new Error('boom')), 'other')
    assert.equal(gameErrorKind(null), 'other')
  })
})

describe('retryWhileBusy', () => {
  it('retries a busy session until it answers', async () => {
    let calls = 0
    const value = await retryWhileBusy(async () => {
      calls += 1
      if (calls < 3) throw errorWith('SESSION_BUSY')
      return 'done'
    }, [0, 0])
    assert.equal(value, 'done')
    assert.equal(calls, 3)
  })

  it('gives up after the last delay and never retries other errors', async () => {
    await assert.rejects(retryWhileBusy(async () => { throw errorWith('SESSION_BUSY') }, [0]), /SESSION_BUSY/)
    let calls = 0
    await assert.rejects(retryWhileBusy(async () => { calls += 1; throw errorWith('SCREENSHOT_NOT_FOUND') }, [0]))
    assert.equal(calls, 1)
  })
})
