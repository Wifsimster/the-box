import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.raw('LOCK TABLE tier_sessions IN SHARE ROW EXCLUSIVE MODE')

  for (const table of ['guesses', 'power_ups', 'bonus_rounds']) {
    if (await knex.schema.hasTable(table)) {
      await knex.raw('CREATE INDEX IF NOT EXISTS ?? ON ?? (tier_session_id)', [
        `${table}_tier_session_id_idx`,
        table,
      ])
    }
  }

  await knex.raw(`
    CREATE TEMP TABLE tier_session_merge ON COMMIT DROP AS
    SELECT id AS old_id, keep_id
      FROM (
        SELECT id,
               FIRST_VALUE(id) OVER (
                 PARTITION BY game_session_id, tier_id
                 ORDER BY started_at DESC, id
               ) AS keep_id
          FROM tier_sessions
      ) ranked
     WHERE id <> keep_id
  `)
  await knex.raw('ALTER TABLE tier_session_merge ADD PRIMARY KEY (old_id)')
  await knex.raw('ANALYZE tier_session_merge')

  await knex.raw(`
    UPDATE guesses t SET tier_session_id = m.keep_id
      FROM tier_session_merge m WHERE t.tier_session_id = m.old_id
  `)

  for (const table of ['power_ups', 'bonus_rounds']) {
    if (await knex.schema.hasTable(table)) {
      await knex.raw(
        `UPDATE ?? t SET tier_session_id = m.keep_id
           FROM tier_session_merge m WHERE t.tier_session_id = m.old_id`,
        [table]
      )
    }
  }

  const uniquePerPosition: Array<{ table: string; preference: string }> = [
    { table: 'position_second_chances', preference: '(t.applied_to_guess_id IS NOT NULL) DESC, t.id DESC' },
    { table: 'position_letter_reveals', preference: 't.letters_revealed DESC, t.penalty_pct DESC, t.id DESC' },
    { table: 'describe_guess_attempts', preference: 't.id' },
  ]
  for (const { table, preference } of uniquePerPosition) {
    if (!(await knex.schema.hasTable(table))) continue
    await knex.raw(
      `DELETE FROM ?? WHERE id IN (
         SELECT id FROM (
           SELECT t.id,
                  ROW_NUMBER() OVER (
                    PARTITION BY COALESCE(m.keep_id, t.tier_session_id), t.position
                    ORDER BY ${preference}
                  ) AS rn
             FROM ?? t
             LEFT JOIN tier_session_merge m ON m.old_id = t.tier_session_id
         ) numbered
         WHERE rn > 1
       )`,
      [table, table]
    )
    await knex.raw(
      `UPDATE ?? t SET tier_session_id = m.keep_id
         FROM tier_session_merge m WHERE t.tier_session_id = m.old_id`,
      [table]
    )
  }

  await knex.raw(`
    UPDATE tier_sessions ts
       SET score = totals.score,
           correct_answers = totals.correct_answers,
           wrong_guesses = totals.wrong_guesses,
           started_at = totals.started_at
      FROM (
        SELECT kept.keep_id,
               sessions.score,
               sessions.started_at,
               COALESCE(answers.correct_answers, 0) AS correct_answers,
               COALESCE(answers.wrong_guesses, 0) AS wrong_guesses
          FROM (SELECT DISTINCT keep_id FROM tier_session_merge) kept
          JOIN (
            SELECT COALESCE(m.keep_id, s.id) AS keep_id,
                   COALESCE(SUM(s.score), 0) AS score,
                   MIN(s.started_at) AS started_at
              FROM tier_sessions s
              LEFT JOIN tier_session_merge m ON m.old_id = s.id
             GROUP BY 1
          ) sessions ON sessions.keep_id = kept.keep_id
          LEFT JOIN (
            SELECT tier_session_id,
                   COUNT(DISTINCT position) FILTER (WHERE is_correct) AS correct_answers,
                   COUNT(*) FILTER (WHERE NOT is_correct) AS wrong_guesses
              FROM guesses
             GROUP BY tier_session_id
          ) answers ON answers.tier_session_id = kept.keep_id
      ) totals
     WHERE ts.id = totals.keep_id
  `)

  await knex.raw(`
    DELETE FROM tier_sessions WHERE id IN (SELECT old_id FROM tier_session_merge)
  `)

  await knex.schema.alterTable('tier_sessions', (table) => {
    table.unique(['game_session_id', 'tier_id'], {
      indexName: 'tier_sessions_game_session_tier_uniq',
    })
    table.jsonb('round_time_spent').notNullable().defaultTo('{}')
    table.boolean('round_budget_enforced').notNullable().defaultTo(false)
  })
  await knex.raw('ALTER TABLE tier_sessions ALTER COLUMN round_budget_enforced SET DEFAULT true')
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('tier_sessions', (table) => {
    table.dropColumn('round_budget_enforced')
    table.dropColumn('round_time_spent')
    table.dropUnique(['game_session_id', 'tier_id'], 'tier_sessions_game_session_tier_uniq')
  })
  for (const table of ['guesses', 'power_ups', 'bonus_rounds']) {
    await knex.raw('DROP INDEX IF EXISTS ??', [`${table}_tier_session_id_idx`])
  }
}
