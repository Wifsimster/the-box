import type { CosmeticSlot } from '@the-box/types'

export interface CosmeticInventory {
  listByType(
    userId: string,
    itemType: string
  ): Promise<Array<{ itemKey: string; quantity: number }>>
}

export interface EquippedCosmetic {
  slot: CosmeticSlot
  itemKey: string
}

export interface EquippedCosmeticRepository {
  listForUser(userId: string): Promise<EquippedCosmetic[]>
  equip(userId: string, cosmetic: EquippedCosmetic): Promise<void>
  unequip(userId: string, slot: CosmeticSlot): Promise<void>
}
