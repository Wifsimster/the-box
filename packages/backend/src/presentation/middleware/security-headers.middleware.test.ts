import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { Request, Response } from 'express'
import { createSecurityHeaders } from './security-headers.middleware.js'

function run(production: boolean): { headers: Map<string, string>; nextCalled: boolean } {
  const headers = new Map<string, string>()
  let nextCalled = false
  const res = { setHeader: (name: string, value: string) => headers.set(name, value) }
  createSecurityHeaders({ production })({} as Request, res as unknown as Response, () => {
    nextCalled = true
  })
  return { headers, nextCalled }
}

describe('security headers', () => {
  it('sets HSTS in production only', () => {
    assert.ok(run(true).headers.has('Strict-Transport-Security'))
    assert.ok(!run(false).headers.has('Strict-Transport-Security'))
  })

  it('enforces nosniff and framing while the full policy stays report-only', () => {
    const { headers, nextCalled } = run(true)
    assert.equal(headers.get('X-Content-Type-Options'), 'nosniff')
    assert.match(headers.get('Content-Security-Policy') ?? '', /frame-ancestors 'none'/)
    assert.doesNotMatch(headers.get('Content-Security-Policy') ?? '', /script-src/)
    assert.match(headers.get('Content-Security-Policy-Report-Only') ?? '', /script-src/)
    assert.ok(nextCalled)
  })
})
