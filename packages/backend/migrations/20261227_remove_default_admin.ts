import type { Knex } from 'knex'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const DEFAULT_ADMIN_EMAIL = 'admin@thebox.local'
const DEFAULT_ADMIN_PASSWORD = 'admin123'

function usesDefaultPassword(stored: string | null): boolean {
  const [salt, key] = (stored ?? '').split(':')
  if (!salt || !key) return false
  const expected = Buffer.from(key, 'hex')
  const actual = scryptSync(DEFAULT_ADMIN_PASSWORD, salt, 64, {
    N: 16384,
    r: 16,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  })
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

export async function up(knex: Knex): Promise<void> {
  const admin = await knex('user as u')
    .join('account as a', 'a.userId', 'u.id')
    .where('u.email', DEFAULT_ADMIN_EMAIL)
    .where('a.providerId', 'credential')
    .first<{ id: string; accountId: string; password: string | null } | undefined>({
      id: 'u.id',
      accountId: 'a.id',
      password: 'a.password',
    })
  if (!admin || !usesDefaultPassword(admin.password)) return

  const otherUser = await knex('user').whereNot('id', admin.id).first('id')
  if (!otherUser) {
    await knex('user').where('id', admin.id).del()
    console.log('Removed the default admin account: the first registered user becomes admin.')
    return
  }

  await knex('account')
    .where('id', admin.accountId)
    .update({ password: `${randomBytes(16).toString('hex')}:${randomBytes(64).toString('hex')}` })
  await knex('session').where('userId', admin.id).del()
  console.warn(`Locked ${DEFAULT_ADMIN_EMAIL}: it still had the public default password.`)
}

export async function down(): Promise<void> {}
