import { beforeEach, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseAvatarFrameKey } from '@the-box/types'
import type { LogWriter } from '../ports/logger.js'
import type { EquippedCosmetic } from '../ports/cosmetics.js'
import {
  createCosmeticsService,
  slotForCosmetic,
  type CosmeticsService,
} from './cosmetics.service.js'

const silentLogger: LogWriter = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  debug: () => undefined,
}

describe('parseAvatarFrameKey', () => {
  it('reads the kind and month of both payout frames', () => {
    assert.deepEqual(parseAvatarFrameKey('frame_top100_2026_05'), {
      kind: 'top100',
      year: 2026,
      month: 5,
    })
    assert.deepEqual(parseAvatarFrameKey('geogamers_season_frame_2026_12'), {
      kind: 'geogamers',
      year: 2026,
      month: 12,
    })
  })

  it('rejects anything that is not a dated frame', () => {
    for (const key of [
      '',
      'founder',
      'frame_top100',
      'frame_top100_2026_13',
      'frame_top100_2026_00',
      'frame_top100_2026_05_x',
      'frame_gold_2026_05',
      'toString_2026_05',
    ]) {
      assert.equal(parseAvatarFrameKey(key), null, key)
    }
  })
})

describe('slotForCosmetic', () => {
  it('maps both frame families to the avatar slot', () => {
    assert.equal(slotForCosmetic('frame_top100_2026_05'), 'avatar_frame')
    assert.equal(slotForCosmetic('geogamers_season_frame_2026_06'), 'avatar_frame')
    assert.equal(slotForCosmetic('title_legend'), null)
  })
})

describe('cosmetics service', () => {
  const items = [
    { itemKey: 'frame_top100_2026_05', quantity: 1 },
    { itemKey: 'geogamers_season_frame_2026_06', quantity: 1 },
    { itemKey: 'title_legend', quantity: 1 },
  ]
  let equipped: Map<string, EquippedCosmetic>
  let service: CosmeticsService

  beforeEach(() => {
    equipped = new Map()
    service = createCosmeticsService({
      logger: silentLogger,
      inventory: {
        listByType: async (userId, itemType) =>
          userId === 'winner' && itemType === 'cosmetic' ? items : [],
      },
      equippedCosmeticRepository: {
        listForUser: async (userId) => {
          const row = equipped.get(userId)
          return row ? [row] : []
        },
        equip: async (userId, cosmetic) => {
          equipped.set(userId, cosmetic)
        },
        unequip: async (userId) => {
          equipped.delete(userId)
        },
      },
    })
  })

  it('lists only the cosmetics that can be worn', async () => {
    const state = await service.getState('winner')

    assert.deepEqual(
      state.owned.map((c) => c.itemKey),
      ['frame_top100_2026_05', 'geogamers_season_frame_2026_06']
    )
    assert.ok(state.owned.every((c) => !c.equipped))
    assert.deepEqual(state.equipped, {})
  })

  it('replaces the worn frame when another one is equipped', async () => {
    await service.equip('winner', 'frame_top100_2026_05')
    await service.equip('winner', 'geogamers_season_frame_2026_06')

    const state = await service.getState('winner')
    assert.deepEqual(state.equipped, { avatar_frame: 'geogamers_season_frame_2026_06' })
    assert.deepEqual(
      state.owned.filter((c) => c.equipped).map((c) => c.itemKey),
      ['geogamers_season_frame_2026_06']
    )
  })

  it('refuses a frame the player never won', async () => {
    await assert.rejects(service.equip('winner', 'frame_top100_2026_04'), { code: 'NOT_OWNED' })
    await assert.rejects(service.equip('stranger', 'frame_top100_2026_05'), { code: 'NOT_OWNED' })
    assert.equal(equipped.size, 0)
  })

  it('refuses an owned item that has no slot', async () => {
    await assert.rejects(service.equip('winner', 'title_legend'), { code: 'UNKNOWN_COSMETIC' })
    assert.equal(equipped.size, 0)
  })

  it('goes back to no frame', async () => {
    await service.equip('winner', 'frame_top100_2026_05')
    await service.unequip('winner', 'avatar_frame')

    assert.deepEqual((await service.getState('winner')).equipped, {})
  })
})
