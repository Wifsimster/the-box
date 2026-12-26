import type { CosmeticSlot, CosmeticsState } from '@the-box/types'

const BASE = '/api/user/cosmetics'

async function request(path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(`${BASE}${path}`, { credentials: 'include', ...init })
  const json = (await response.json().catch(() => ({}))) as {
    data?: unknown
    error?: { code?: string }
  }
  if (!response.ok) throw new Error(json.error?.code ?? `HTTP_${response.status}`)
  return json.data
}

export const cosmeticsApi = {
  async getState(): Promise<CosmeticsState> {
    return (await request('')) as CosmeticsState
  },

  async equip(itemKey: string): Promise<void> {
    await request('/equip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemKey }),
    })
  },

  async unequip(slot: CosmeticSlot): Promise<void> {
    await request(`/${slot}`, { method: 'DELETE' })
  },
}
