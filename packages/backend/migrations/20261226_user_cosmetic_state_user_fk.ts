import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    DELETE FROM user_cosmetic_state
    WHERE user_id NOT IN (SELECT id FROM "user")
  `)

  await knex.schema.alterTable('user_cosmetic_state', (table) => {
    table
      .foreign('user_id', 'user_cosmetic_state_user_id_fk')
      .references('id')
      .inTable('user')
      .onDelete('CASCADE')
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('user_cosmetic_state', (table) => {
    table.dropForeign('user_id', 'user_cosmetic_state_user_id_fk')
  })
}
