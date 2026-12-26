import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { DomainLogger } from '../ports/logger.js'
import type { ImportQueuePort } from '../ports/index.js'
import { createJobService } from './job.service.js'

const noopLogger: DomainLogger = {
  info() {}, warn() {}, error() {}, debug() {},
  child() { return noopLogger },
}

function makeService(states: Record<string, string>) {
  const removed: string[] = []
  const jobs = Object.entries(states).map(([id, state]) => ({
    id,
    name: 'import-games',
    async getState() { return state },
    async remove() { removed.push(id) },
  }))
  const importQueue = {
    async getJob(id: string) { return jobs.find((j) => j.id === id) },
    async getJobs(wanted: string[]) { return jobs.filter((j) => wanted.includes(states[j.id]!)) },
  } as unknown as ImportQueuePort
  return { service: createJobService({ logger: noopLogger, importQueue }), removed }
}

describe('job.service', () => {
  it('clears finished jobs only', async () => {
    const { service, removed } = makeService({
      done: 'completed', broken: 'failed', next: 'waiting', planned: 'delayed', running: 'active',
    })
    assert.equal(await service.clearCompleted(), 2)
    assert.deepEqual(removed, ['done', 'broken'])
  })

  it('refuses to cancel a running job', async () => {
    const { service, removed } = makeService({ running: 'active', next: 'waiting' })
    assert.equal(await service.cancelJob('running'), false)
    assert.equal(await service.cancelJob('next'), true)
    assert.deepEqual(removed, ['next'])
  })
})
