import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { sanitizeUrl } from './request-logger.middleware.js'

describe('sanitizeUrl', () => {
  it('redacts API keys passed in the query string', () => {
    const url = sanitizeUrl('/api/public/v1/streamers/boxbot/live?key=tb_pk_live_secret&x=1')
    assert.ok(!url.includes('tb_pk_live_secret'))
    assert.ok(url.includes('x=1'))
  })

  it('redacts the reset token carried in the path', () => {
    assert.equal(
      sanitizeUrl('/api/auth/reset-password/s3cret?callbackURL=%2F'),
      '/api/auth/reset-password/[redacted]',
    )
  })

  it('leaves ordinary URLs untouched', () => {
    assert.equal(sanitizeUrl('/api/leaderboard/today?limit=5'), '/api/leaderboard/today?limit=5')
  })
})
