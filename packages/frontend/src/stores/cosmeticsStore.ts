import { create } from 'zustand'
import { cosmeticsApi } from '@/lib/api/cosmetics'
import { sortFramesNewestFirst } from '@/lib/avatarFrames'

interface CosmeticsData {
  userId: string | null
  status: 'idle' | 'loading' | 'ready' | 'error'
  ownedFrames: string[]
  avatarFrame: string | null
  saving: boolean
}

interface CosmeticsStore extends CosmeticsData {
  load: (userId: string) => Promise<void>
  wearFrame: (itemKey: string | null) => Promise<boolean>
  reset: () => void
}

const EMPTY: CosmeticsData = {
  userId: null,
  status: 'idle',
  ownedFrames: [],
  avatarFrame: null,
  saving: false,
}

let revision = 0

export const useCosmeticsStore = create<CosmeticsStore>((set, get) => ({
  ...EMPTY,

  load: async (userId) => {
    const startedAt = ++revision
    set(get().userId === userId ? { status: 'loading' } : { ...EMPTY, userId, status: 'loading' })
    try {
      const { owned, equipped } = await cosmeticsApi.getState()
      if (startedAt !== revision) return
      set({
        status: 'ready',
        ownedFrames: sortFramesNewestFirst(
          owned.filter((c) => c.slot === 'avatar_frame').map((c) => c.itemKey),
        ),
        avatarFrame: equipped.avatar_frame ?? null,
      })
    } catch (error) {
      if (startedAt !== revision) return
      console.error('Failed to load cosmetics:', error)
      set({ status: 'error' })
    }
  },

  wearFrame: async (itemKey) => {
    const { userId, avatarFrame: previous, saving } = get()
    if (saving || itemKey === previous) return true
    revision++
    set({ avatarFrame: itemKey, saving: true, status: 'ready' })
    try {
      await (itemKey ? cosmeticsApi.equip(itemKey) : cosmeticsApi.unequip('avatar_frame'))
      if (get().userId === userId) set({ saving: false })
      return true
    } catch (error) {
      console.error('Failed to change avatar frame:', error)
      if (get().userId === userId) set({ avatarFrame: previous, saving: false })
      return false
    }
  },

  reset: () => {
    revision++
    set(EMPTY)
  },
}))
