import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { RAWG_PAGE_SIZE, resumePosition } from './rawg-paging.js'

describe('resumePosition', () => {
  it('starts on the first item of the first page', () => {
    assert.deepEqual(resumePosition(0), { page: 1, offset: 0 })
  })

  it('resumes in the middle of a page when a batch stopped there', () => {
    assert.deepEqual(resumePosition(100), { page: 3, offset: 20 })
  })

  it('visits every item exactly once across batches', () => {
    const total = 330
    const batchSize = 100
    const visited: number[] = []
    let processed = 0
    while (processed < total) {
      let inBatch = 0
      let { page, offset } = resumePosition(processed)
      while (inBatch < batchSize && processed + inBatch < total) {
        for (let i = offset; i < RAWG_PAGE_SIZE && inBatch < batchSize; i++) {
          const item = (page - 1) * RAWG_PAGE_SIZE + i
          if (item >= total) break
          visited.push(item)
          inBatch++
        }
        page++
        offset = 0
      }
      processed += inBatch
    }
    assert.deepEqual(visited, Array.from({ length: total }, (_, i) => i))
  })
})
