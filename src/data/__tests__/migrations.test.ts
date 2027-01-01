import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MIGRATIONS,
  initialMigration,
  runMigrations,
  type Migration,
  type PreMigrationSnapshotContext,
  type SqlExecutor,
  type SqlParam,
} from '../migrations';

interface InMemorySqliteHandle {
  readonly executor: SqlExecutor;
  readonly close: () => void;
}

function createInMemorySqlExecutor(): InMemorySqliteHandle {
  const db = new DatabaseSync(':memory:');
  let txDepth = 0;

  const executor: SqlExecutor = {
    async exec(sql: string): Promise<void> {
      db.exec(sql);
    },

    async getAll<T extends Record<string, SqlParam>>(
      sql: string,
      params: readonly SqlParam[] = [],
    ): Promise<readonly T[]> {
      const statement = db.prepare(sql);
      return statement.all(...params) as unknown as readonly T[];
    },

    async run(sql: string, params: readonly SqlParam[] = []): Promise<{ changes: number }> {
      const statement = db.prepare(sql);
      const result = statement.run(...params);
      return { changes: Number(result.changes) };
    },

    async withTransaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      const savepointName = `sp_${String(txDepth)}`;
      const isOuter = txDepth === 0;
      txDepth += 1;

      db.exec(isOuter ? 'BEGIN IMMEDIATE;' : `SAVEPOINT ${savepointName};`);
      try {
        const result = await fn(executor);
        db.exec(isOuter ? 'COMMIT;' : `RELEASE SAVEPOINT ${savepointName};`);
        return result;
      } catch (error) {
        db.exec(
          isOuter
            ? 'ROLLBACK;'
            : `ROLLBACK TO SAVEPOINT ${savepointName}; RELEASE SAVEPOINT ${savepointName};`,
        );
        throw error;
      } finally {
        txDepth -= 1;
      }
    },
  };

  return {
    executor,
    close: () => db.close(),
  };
}

describe('migrations', () => {
  const handles: InMemorySqliteHandle[] = [];

  const createDb = (): SqlExecutor => {
    const handle = createInMemorySqlExecutor();
    handles.push(handle);
    return handle.executor;
  };

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
  });

  it('applies registered migrations 0 -> 2, creates tables/indexes, and calls snapshot hook once', async () => {
    const executor = createDb();
    const snapshotCalls: PreMigrationSnapshotContext[] = [];
    const preMigrationSnapshot = vi.fn(async (context: PreMigrationSnapshotContext) => {
      snapshotCalls.push(context);
      return { snapshotId: 'snap-v0-to-v2' };
    });

    const result = await runMigrations(executor, MIGRATIONS, {
      preMigrationSnapshot,
      nowIso: () => '2027-01-01T00:00:00.000Z',
    });

    expect(result).toEqual({
      previousVersion: 0,
      appliedVersions: [1, 2],
      currentVersion: 2,
      snapshotId: 'snap-v0-to-v2',
    });
    expect(preMigrationSnapshot).toHaveBeenCalledTimes(1);
    expect(snapshotCalls[0]).toEqual({
      currentVersion: 0,
      targetVersion: 2,
      pendingVersions: [1, 2],
    });

    const tableRows = await executor.getAll<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC;",
    );
    const tables = tableRows.map((row) => row.name);
    expect(tables).toEqual(
      expect.arrayContaining([
        'schema_migrations',
        'exercises',
        'exercise_media_frames',
        'exercise_substitution_edges',
        'user_preferences',
        'routines',
        'routine_exercises',
        'workout_sessions',
        'session_exercises',
        'logged_sets',
        'dynamicism_records',
        'retained_routine_metrics',
      ]),
    );

    const indexRows = await executor.getAll<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%' ORDER BY name ASC;",
    );
    expect(indexRows.map((row) => row.name)).toEqual([
      'idx_dynamicism_target_scope',
      'idx_logged_sets_exercise_idx',
      'idx_routine_exercises_routine_order',
      'idx_session_exercises_session_order',
      'idx_workout_sessions_status_started',
    ]);

    const appliedRows = await executor.getAll<{
      version: number;
      name: string;
      applied_at: string;
    }>('SELECT version, name, applied_at FROM schema_migrations ORDER BY version ASC;');
    expect(appliedRows).toEqual([
      {
        version: 1,
        name: '0001_initial',
        applied_at: '2027-01-01T00:00:00.000Z',
      },
      {
        version: 2,
        name: '0002_onboarding_flag',
        applied_at: '2027-01-01T00:00:00.000Z',
      },
    ]);
  });

  it('upgrades v1 -> v2 preserving existing user_preferences rows with safe defaults', async () => {
    const executor = createDb();
    await runMigrations(executor, [initialMigration], {
      nowIso: () => '2027-01-01T00:00:00.000Z',
    });

    await executor.run(
      `INSERT INTO user_preferences (
        id, unit_system, default_rest_seconds, default_shuffle_intensity,
        reference_bodyweight_grams, updated_at
      ) VALUES (1, 'lb', 120, 'adventurous', 82000, '2027-01-01T00:00:00.000Z');`,
    );

    const preMigrationSnapshot = vi.fn(async (context: PreMigrationSnapshotContext) => {
      expect(context).toEqual({
        currentVersion: 1,
        targetVersion: 2,
        pendingVersions: [2],
      });
      return { snapshotId: 'snap-v1-to-v2' };
    });

    const result = await runMigrations(executor, MIGRATIONS, {
      preMigrationSnapshot,
      nowIso: () => '2027-01-02T00:00:00.000Z',
    });

    expect(result).toEqual({
      previousVersion: 1,
      appliedVersions: [2],
      currentVersion: 2,
      snapshotId: 'snap-v1-to-v2',
    });
    expect(preMigrationSnapshot).toHaveBeenCalledTimes(1);

    const rows = await executor.getAll<{
      id: number;
      unit_system: string;
      default_rest_seconds: number;
      default_shuffle_intensity: string;
      reference_bodyweight_grams: number;
      updated_at: string;
      onboarding_completed: number;
      theme_mode: string;
    }>('SELECT * FROM user_preferences;');
    expect(rows).toEqual([
      {
        id: 1,
        unit_system: 'lb',
        default_rest_seconds: 120,
        default_shuffle_intensity: 'adventurous',
        reference_bodyweight_grams: 82000,
        updated_at: '2027-01-01T00:00:00.000Z',
        onboarding_completed: 0,
        theme_mode: 'dark',
      },
    ]);

    await expect(
      executor.run('UPDATE user_preferences SET onboarding_completed = 2 WHERE id = 1;'),
    ).rejects.toThrow(/CHECK constraint/);

    await expect(
      executor.run("UPDATE user_preferences SET theme_mode = 'system' WHERE id = 1;"),
    ).rejects.toThrow(/CHECK constraint/);

    const appliedRows = await executor.getAll<{
      version: number;
      name: string;
      applied_at: string;
    }>('SELECT version, name, applied_at FROM schema_migrations ORDER BY version ASC;');
    expect(appliedRows).toEqual([
      {
        version: 1,
        name: '0001_initial',
        applied_at: '2027-01-01T00:00:00.000Z',
      },
      {
        version: 2,
        name: '0002_onboarding_flag',
        applied_at: '2027-01-02T00:00:00.000Z',
      },
    ]);
  });

  it('is idempotent on re-run and does not invoke preMigrationSnapshot when up to date', async () => {
    const executor = createDb();
    const preMigrationSnapshot = vi.fn(async () => ({ snapshotId: 'snap-initial' }));

    const first = await runMigrations(executor, MIGRATIONS, { preMigrationSnapshot });
    expect(first.appliedVersions).toEqual([1, 2]);
    expect(preMigrationSnapshot).toHaveBeenCalledTimes(1);

    const second = await runMigrations(executor, MIGRATIONS, { preMigrationSnapshot });
    expect(second).toEqual({
      previousVersion: 2,
      appliedVersions: [],
      currentVersion: 2,
      snapshotId: null,
    });
    expect(preMigrationSnapshot).toHaveBeenCalledTimes(1);

    const appliedRows = await executor.getAll<{ version: number }>(
      'SELECT version FROM schema_migrations ORDER BY version ASC;',
    );
    expect(appliedRows).toEqual([{ version: 1 }, { version: 2 }]);
  });

  it('rejects duplicate, out-of-order, non-positive, and non-integer versions before touching DB', async () => {
    const preMigrationSnapshot = vi.fn(async () => ({ snapshotId: 'should-not-run' }));

    const cases: readonly { label: string; migrations: readonly Migration[]; pattern: RegExp }[] = [
      {
        label: 'duplicate version',
        migrations: [initialMigration, { version: 1, name: '0001_duplicate', upSql: 'SELECT 1;' }],
        pattern: /Duplicate migration version 1/,
      },
      {
        label: 'out-of-order versions',
        migrations: [{ version: 2, name: '0002_second', upSql: 'SELECT 1;' }, initialMigration],
        pattern: /Out-of-order migration version 1/,
      },
      {
        label: 'zero version',
        migrations: [{ version: 0, name: '0000_zero', upSql: 'SELECT 1;' }],
        pattern: /Invalid migration version 0/,
      },
      {
        label: 'negative version',
        migrations: [{ version: -1, name: 'neg', upSql: 'SELECT 1;' }],
        pattern: /Invalid migration version -1/,
      },
      {
        label: 'non-integer version',
        migrations: [{ version: 1.5, name: 'frac', upSql: 'SELECT 1;' }],
        pattern: /Invalid migration version 1\.5/,
      },
    ];

    for (const testCase of cases) {
      const executor = createDb();
      await expect(
        runMigrations(executor, testCase.migrations, { preMigrationSnapshot }),
        testCase.label,
      ).rejects.toThrow(testCase.pattern);

      const tables = await executor.getAll<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations';",
      );
      expect(tables).toEqual([]);
    }

    expect(preMigrationSnapshot).not.toHaveBeenCalled();
  });

  it('aborts cleanly when preMigrationSnapshot fails without applying any migration', async () => {
    const executor = createDb();
    const failingSnapshot = vi.fn(async () => {
      throw new Error('disk full');
    });

    await expect(
      runMigrations(executor, MIGRATIONS, { preMigrationSnapshot: failingSnapshot }),
    ).rejects.toThrow('disk full');

    expect(failingSnapshot).toHaveBeenCalledTimes(1);

    const appliedRows = await executor.getAll<{ version: number }>(
      'SELECT version FROM schema_migrations;',
    );
    expect(appliedRows).toEqual([]);

    const routineTables = await executor.getAll<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'routines';",
    );
    expect(routineTables).toEqual([]);
  });

  it('rolls back a failing migration atomically and keeps the previous version intact', async () => {
    const executor = createDb();
    await runMigrations(executor, [initialMigration], {
      nowIso: () => '2027-01-01T00:00:00.000Z',
    });

    const failingV2: Migration = {
      version: 2,
      name: '0002_broken',
      upSql: `
        CREATE TABLE partial_migration_table (id TEXT PRIMARY KEY);
        INSERT INTO partial_migration_table (id) VALUES ('row-1');
        SELECT * FROM table_that_does_not_exist;
      `,
    };

    const preMigrationSnapshot = vi.fn(async (context: PreMigrationSnapshotContext) => {
      expect(context).toEqual({
        currentVersion: 1,
        targetVersion: 2,
        pendingVersions: [2],
      });
      return { snapshotId: 'snap-v1-to-v2' };
    });

    await expect(
      runMigrations(executor, [initialMigration, failingV2], { preMigrationSnapshot }),
    ).rejects.toThrow(/Migration v2 \(0002_broken\) failed and was rolled back/);

    expect(preMigrationSnapshot).toHaveBeenCalledTimes(1);

    const partialTables = await executor.getAll<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'partial_migration_table';",
    );
    expect(partialTables).toEqual([]);

    const appliedRows = await executor.getAll<{ version: number; name: string }>(
      'SELECT version, name FROM schema_migrations ORDER BY version ASC;',
    );
    expect(appliedRows).toEqual([{ version: 1, name: '0001_initial' }]);
  });

  it('keeps earlier committed migrations when a later pending migration fails in multi-step run', async () => {
    const executor = createDb();
    const failingV2: Migration = {
      version: 2,
      name: '0002_fail_after_v1',
      upSql: `
        CREATE TABLE temp_v2 (id TEXT PRIMARY KEY);
        INVALID SQL STATEMENT;
      `,
    };

    await expect(runMigrations(executor, [initialMigration, failingV2])).rejects.toThrow(
      /Migration v2 \(0002_fail_after_v1\) failed and was rolled back/,
    );

    const tempTables = await executor.getAll<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'temp_v2';",
    );
    expect(tempTables).toEqual([]);

    const appliedRows = await executor.getAll<{ version: number }>(
      'SELECT version FROM schema_migrations ORDER BY version ASC;',
    );
    expect(appliedRows).toEqual([{ version: 1 }]);
  });

  it('enforces FOREIGN KEY, CHECK, and routine-delete preservation constraints', async () => {
    const executor = createDb();
    await runMigrations(executor);

    await executor.run(
      `INSERT INTO exercises (
        id, name, aliases_json, primary_muscles_json, secondary_muscles_json,
        movement_pattern, equipment, mechanics, laterality, load_type,
        logging_unit, equivalence_factors_json, is_bundled, is_custom
      ) VALUES (?, ?, '[]', '["chest"]', '["triceps"]', 'horizontal_push', 'barbell',
        'compound', 'bilateral', 'external', 'reps', '{}', 1, 0);`,
      ['ex-bench', 'Barbell Bench Press'],
    );

    await executor.run(
      `INSERT INTO user_preferences (
        id, unit_system, default_rest_seconds, default_shuffle_intensity,
        reference_bodyweight_grams, updated_at
      ) VALUES (1, 'kg', 90, 'balanced', 75000, '2027-01-01T00:00:00.000Z');`,
    );

    await expect(
      executor.run(
        `INSERT INTO user_preferences (
          id, unit_system, default_rest_seconds, default_shuffle_intensity,
          reference_bodyweight_grams, updated_at
        ) VALUES (2, 'kg', 90, 'balanced', 75000, '2027-01-01T00:00:00.000Z');`,
      ),
    ).rejects.toThrow(/CHECK constraint/);

    await executor.run(
      `INSERT INTO routines (id, name, created_at, updated_at)
       VALUES ('rtn-1', 'Upper A', '2027-01-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z');`,
    );

    await expect(
      executor.run(
        `INSERT INTO routine_exercises (
          slot_id, routine_id, exercise_id, order_index,
          target_sets, rep_range_min, rep_range_max, rest_seconds
        ) VALUES ('slot-bad', 'rtn-1', 'ex-bench', 0, 3, 12, 8, 90);`,
      ),
    ).rejects.toThrow(/CHECK constraint/);

    await expect(
      executor.run(
        `INSERT INTO routine_exercises (
          slot_id, routine_id, exercise_id, order_index,
          target_sets, rep_range_min, rep_range_max, rest_seconds
        ) VALUES ('slot-fk', 'rtn-1', 'missing-exercise', 0, 3, 8, 12, 90);`,
      ),
    ).rejects.toThrow(/FOREIGN KEY constraint/);

    await executor.run(
      `INSERT INTO routine_exercises (
        slot_id, routine_id, exercise_id, order_index,
        target_sets, rep_range_min, rep_range_max, rest_seconds
      ) VALUES ('slot-1', 'rtn-1', 'ex-bench', 0, 3, 8, 12, 90);`,
    );

    await executor.run(
      `INSERT INTO workout_sessions (id, source_routine_id, status, started_at)
       VALUES ('sess-1', 'rtn-1', 'completed', '2027-01-01T01:00:00.000Z');`,
    );

    await executor.run(
      `INSERT INTO session_exercises (id, session_id, exercise_id, order_index)
       VALUES ('se-1', 'sess-1', 'ex-bench', 0);`,
    );

    await executor.run(
      `INSERT INTO logged_sets (
        id, session_exercise_id, set_index, weight_grams, reps, completed
      ) VALUES ('set-1', 'se-1', 0, 60000, 10, 1);`,
    );

    await expect(
      executor.run(
        `INSERT INTO dynamicism_records (id, scope, target_id, score_bps, computed_at)
         VALUES ('dyn-bad', 'session', 'sess-1', 10001, '2027-01-01T02:00:00.000Z');`,
      ),
    ).rejects.toThrow(/CHECK constraint/);

    // Deleting a routine cascades its slots while preserving completed workout logs (FR-RTN-004).
    await executor.run('DELETE FROM routines WHERE id = ?;', ['rtn-1']);

    const remainingSlots = await executor.getAll<{ slot_id: string }>(
      'SELECT slot_id FROM routine_exercises;',
    );
    expect(remainingSlots).toEqual([]);

    const sessionsAfterRoutineDelete = await executor.getAll<{
      id: string;
      source_routine_id: string | null;
    }>('SELECT id, source_routine_id FROM workout_sessions WHERE id = ?;', ['sess-1']);
    expect(sessionsAfterRoutineDelete).toEqual([{ id: 'sess-1', source_routine_id: null }]);

    // Deleting a session cascades its session_exercises and logged_sets.
    await executor.run('DELETE FROM workout_sessions WHERE id = ?;', ['sess-1']);

    const remainingSessionExercises = await executor.getAll<{ id: string }>(
      'SELECT id FROM session_exercises;',
    );
    const remainingSets = await executor.getAll<{ id: string }>('SELECT id FROM logged_sets;');
    expect(remainingSessionExercises).toEqual([]);
    expect(remainingSets).toEqual([]);
  });

  it('excludes all removed concept tables and columns from v1 DDL', async () => {
    const executor = createDb();
    await runMigrations(executor);

    const bannedIdentifiers = [
      'equipment_profiles',
      'equipment_profile',
      'set_type',
      'tempo',
      'injury_tags',
      'injury_tag',
      'shuffle_mode',
      'api_key',
      'byok',
    ];

    const lowerDdl = initialMigration.upSql.toLowerCase();
    for (const banned of bannedIdentifiers) {
      expect(lowerDdl).not.toContain(banned);
    }

    const tableRows = await executor.getAll<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%';",
    );
    for (const { name } of tableRows) {
      expect(bannedIdentifiers).not.toContain(name.toLowerCase());
      const columns = await executor.getAll<{ name: string }>(`PRAGMA table_info(${name});`);
      for (const column of columns) {
        expect(bannedIdentifiers).not.toContain(column.name.toLowerCase());
      }
    }
  });
});
