import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createUserService, type UserServiceDeps } from './user.service.js'
import { GameError } from './game.service.js'
import type { DomainLogger } from '../ports/logger.js'

const silentLogger: DomainLogger = {
  child: () => silentLogger,
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
}

function buildService(session: { is_completed: boolean } | null) {
  return createUserService({
    logger: silentLogger,
    sessionRepository: { findGameSessionById: async () => session },
    challengeRepository: {
      findById: async () => {
        throw new Error('answers must not be read')
      },
    },
  } as unknown as UserServiceDeps)
}

const gameError = (code: string, status: number) => (err: unknown) =>
  err instanceof GameError && err.code === code && err.statusCode === status

describe('user.service getGameSessionDetails', () => {
  it('refuses to reveal the answers of a game in progress', async () => {
    await assert.rejects(
      () => buildService({ is_completed: false }).getGameSessionDetails('game-1', 'user-1'),
      gameError('SESSION_NOT_COMPLETED', 409)
    )
  })

  it('answers 404 for an unknown session', async () => {
    await assert.rejects(
      () => buildService(null).getGameSessionDetails('game-1', 'user-1'),
      gameError('SESSION_NOT_FOUND', 404)
    )
  })
})
