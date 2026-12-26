import type { Knex } from 'knex'
import type { CosmeticSlot } from '@the-box/types'
import { db } from '../database/connection.js'
import type { EquippedCosmeticRepository } from '../../domain/ports/cosmetics.js'

interface EquippedCosmeticRow {
  slot: CosmeticSlot
  cosmetic_item_key: string
}

export function equippedAvatarFrame(userIdColumn: string): Knex.QueryBuilder {
  return db('user_cosmetic_state')
    .select('cosmetic_item_key')
    .where('user_cosmetic_state.slot', 'avatar_frame')
    .whereRaw('user_cosmetic_state.user_id = ??', [userIdColumn])
    .as('avatar_frame')
}

export const equippedCosmeticRepository: EquippedCosmeticRepository = {
  async listForUser(userId) {
    const rows = await db('user_cosmetic_state')
      .where('user_id', userId)
      .select<EquippedCosmeticRow[]>('slot', 'cosmetic_item_key')
    return rows.map((row) => ({ slot: row.slot, itemKey: row.cosmetic_item_key }))
  },

  async equip(userId, { slot, itemKey }) {
    await db('user_cosmetic_state')
      .insert({
        user_id: userId,
        slot,
        cosmetic_item_key: itemKey,
        equipped_at: db.fn.now(),
      })
      .onConflict(['user_id', 'slot'])
      .merge(['cosmetic_item_key', 'equipped_at'])
  },

  async unequip(userId, slot) {
    await db('user_cosmetic_state').where({ user_id: userId, slot }).del()
  },
}
