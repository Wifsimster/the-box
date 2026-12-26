import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mapLoginError, mapRegisterError } from './auth-errors'

describe('mapLoginError', () => {
  it('does not blame the email format for wrong credentials', () => {
    assert.equal(
      mapLoginError({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password', status: 401 }),
      'auth.errors.invalidCredentials',
    )
    assert.equal(
      mapLoginError({ code: 'INVALID_USERNAME_OR_PASSWORD', message: 'Invalid username or password' }),
      'auth.errors.invalidCredentials',
    )
  })

  it('still reports a malformed email', () => {
    assert.equal(mapRegisterError({ code: 'INVALID_EMAIL', message: 'Invalid email' }), 'auth.emailInvalid')
  })

  it('falls back to an existing key when there is no error detail', () => {
    assert.equal(mapLoginError(null), 'auth.loginError')
  })
})
