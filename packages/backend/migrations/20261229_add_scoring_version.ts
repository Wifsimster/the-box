import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('game_sessions', (table) => {
    table.smallint('scoring_version').notNullable().defaultTo(1)
  })
  await knex.schema.alterTable('game_sessions', (table) => {
    table.smallint('scoring_version').notNullable().defaultTo(2).alter()
  })
  await knex.schema.alterTable('guesses', (table) => {
    table.jsonb('score_breakdown').nullable()
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('guesses', (table) => {
    table.dropColumn('score_breakdown')
  })
  await knex.schema.alterTable('game_sessions', (table) => {
    table.dropColumn('scoring_version')
  })
}
