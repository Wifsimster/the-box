import {
  parseAvatarFrameKey,
  type CosmeticSlot,
  type CosmeticsState,
  type OwnedCosmetic,
} from '@the-box/types'
import type { LogWriter } from '../ports/logger.js'
import type {
  CosmeticInventory,
  EquippedCosmetic,
  EquippedCosmeticRepository,
} from '../ports/cosmetics.js'

const COSMETIC_ITEM_TYPE = 'cosmetic'

export type CosmeticsErrorCode = 'UNKNOWN_COSMETIC' | 'NOT_OWNED'

export class CosmeticsError extends Error {
  constructor(
    public readonly code: CosmeticsErrorCode,
    message: string
  ) {
    super(message)
    this.name = 'CosmeticsError'
  }
}

export function slotForCosmetic(itemKey: string): CosmeticSlot | null {
  return parseAvatarFrameKey(itemKey) ? 'avatar_frame' : null
}

export interface CosmeticsServiceDeps {
  logger: LogWriter
  inventory: CosmeticInventory
  equippedCosmeticRepository: EquippedCosmeticRepository
}

export interface CosmeticsService {
  getState(userId: string): Promise<CosmeticsState>
  equip(userId: string, itemKey: string): Promise<EquippedCosmetic>
  unequip(userId: string, slot: CosmeticSlot): Promise<void>
}

export function createCosmeticsService(deps: CosmeticsServiceDeps): CosmeticsService {
  const { logger, inventory, equippedCosmeticRepository } = deps

  return {
    async getState(userId) {
      const [items, equippedRows] = await Promise.all([
        inventory.listByType(userId, COSMETIC_ITEM_TYPE),
        equippedCosmeticRepository.listForUser(userId),
      ])

      const equipped: CosmeticsState['equipped'] = {}
      for (const row of equippedRows) equipped[row.slot] = row.itemKey

      const owned = items.flatMap((item): OwnedCosmetic[] => {
        const slot = slotForCosmetic(item.itemKey)
        return slot ? [{ ...item, slot, equipped: equipped[slot] === item.itemKey }] : []
      })

      return { owned, equipped }
    },

    async equip(userId, itemKey) {
      const slot = slotForCosmetic(itemKey)
      if (!slot) {
        throw new CosmeticsError('UNKNOWN_COSMETIC', 'Unknown cosmetic')
      }

      const items = await inventory.listByType(userId, COSMETIC_ITEM_TYPE)
      if (!items.some((item) => item.itemKey === itemKey && item.quantity > 0)) {
        throw new CosmeticsError('NOT_OWNED', 'Cosmetic not owned')
      }

      await equippedCosmeticRepository.equip(userId, { slot, itemKey })
      logger.info({ userId, slot, itemKey }, 'cosmetic equipped')
      return { slot, itemKey }
    },

    async unequip(userId, slot) {
      await equippedCosmeticRepository.unequip(userId, slot)
      logger.info({ userId, slot }, 'cosmetic unequipped')
    },
  }
}
