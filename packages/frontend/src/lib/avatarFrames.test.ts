import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseAvatarFrameKey as canonicalParse } from '@the-box/types'
import { avatarFrameLabel, parseAvatarFrameKey, sortFramesNewestFirst } from './avatarFrames'

const t = (key: string, options: { month: string }): string => `${key}|${options.month}`

describe('parseAvatarFrameKey', () => {
  it('agrees with the shared parser the backend uses', () => {
    for (const key of [
      'frame_top100_2026_05',
      'geogamers_season_frame_2026_12',
      'frame_top100_2026_13',
      'frame_top100_2026_05_x',
      'frame_gold_2026_05',
      'streak_freeze',
      '',
    ]) {
      assert.deepEqual(parseAvatarFrameKey(key), canonicalParse(key), key)
    }
    assert.equal(parseAvatarFrameKey('geogamers_season_frame_2026_12')?.kind, 'geogamers')
  })
})

describe('avatarFrameLabel', () => {
  it('names the frame with its month in the player language', () => {
    assert.equal(
      avatarFrameLabel('frame_top100_2026_05', t, 'fr'),
      'cosmetics.frames.top100|mai 2026',
    )
    assert.equal(
      avatarFrameLabel('geogamers_season_frame_2026_01', t, 'en'),
      'cosmetics.frames.geogamers|January 2026',
    )
  })

  it('returns null for an item that is not a frame', () => {
    assert.equal(avatarFrameLabel('streak_freeze', t, 'fr'), null)
  })
})

describe('sortFramesNewestFirst', () => {
  it('orders by month across both families', () => {
    assert.deepEqual(
      sortFramesNewestFirst([
        'frame_top100_2025_12',
        'geogamers_season_frame_2026_02',
        'frame_top100_2026_01',
      ]),
      ['geogamers_season_frame_2026_02', 'frame_top100_2026_01', 'frame_top100_2025_12'],
    )
  })
})
