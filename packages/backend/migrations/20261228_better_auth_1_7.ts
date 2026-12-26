import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.raw('ALTER TABLE "session" ADD COLUMN IF NOT EXISTS "impersonatedBy" TEXT')
  await knex.raw('ALTER TABLE "account" ADD COLUMN IF NOT EXISTS "idToken" TEXT')
  await knex.raw(`
    ALTER TABLE "twoFactor"
      ADD COLUMN IF NOT EXISTS "verified" BOOLEAN DEFAULT true,
      ADD COLUMN IF NOT EXISTS "failedVerificationCount" INTEGER DEFAULT 0,
      ADD COLUMN IF NOT EXISTS "lockedUntil" TIMESTAMP WITH TIME ZONE
  `)
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE "twoFactor"
      DROP COLUMN IF EXISTS "lockedUntil",
      DROP COLUMN IF EXISTS "failedVerificationCount",
      DROP COLUMN IF EXISTS "verified"
  `)
  await knex.raw('ALTER TABLE "account" DROP COLUMN IF EXISTS "idToken"')
  await knex.raw('ALTER TABLE "session" DROP COLUMN IF EXISTS "impersonatedBy"')
}
