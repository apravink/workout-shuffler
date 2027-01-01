import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import type { Routine } from '../../domain';
import { InMemoryRoutineRepository } from '../memory/InMemoryRoutineRepository';
import { runMigrations, type SqlExecutor, type SqlParam } from '../migrations';
import { SqliteRoutineRepository } from '../sqlite/SqliteRoutineRepository';

interface SqliteTestHandle {
  readonly executor: SqlExecutor;
  readonly close: () => void;
}

function createInMemorySqlExecutor(): SqliteTestHandle {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  let txDepth = 0;

  const executor: SqlExecutor = {
    async exec(sql: string): Promise<void> {
      db.exec(sql);
    },

    async getAll<T extends Record<string, SqlParam>>(
      sql: string,
      params: readonly SqlParam[] = [],
    ): Promise<readonly T[]> {
      return db.prepare(sql).all(...params) as unknown as readonly T[];
    },

    async run(sql: string, params: readonly SqlParam[] = []): Promise<{ changes: number }> {
      const result = db.prepare(sql).run(...params);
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

  return { executor, close: () => db.close() };
}

async function seedMinimalExercises(executor: SqlExecutor): Promise<void> {
  const sql = `
    INSERT INTO exercises (
      id, name, aliases_json, primary_muscles_json, secondary_muscles_json,
      movement_pattern, equipment, mechanics, laterality, load_type,
      logging_unit, equivalence_factors_json, is_bundled, is_custom
    ) VALUES (?, ?, '[]', '["quads"]', '[]', 'squat', 'barbell',
      'compound', 'bilateral', 'external', 'reps',
      '{"leverageLoadFactor":1,"stabilizationFactor":1,"unilateralFactor":1,"romWorkFactor":1,"loadMultiplier":1,"bodyweightRatio":0,"loggingUnit":"reps"}',
      1, 0);
  `;
  await executor.run(sql, ['ex_squat', 'Back Squat']);
  await executor.run(sql, ['ex_bench', 'Bench Press']);
}

function buildStarterTemplates(): Routine[] {
  return [
    {
      id: 'tpl-r05-b',
      name: 'Runner Strength B',
      description: 'Endurance accessory session',
      items: [
        {
          slotId: 'tpl-r05-b-s0',
          exerciseId: 'ex_squat',
          orderIndex: 0,
          targetSets: 3,
          repRangeMin: 10,
          repRangeMax: 15,
          restSeconds: 60,
          isLockedByDefault: true,
          notes: 'Controlled tempo',
        },
      ],
      templateMetadata: {
        experienceLevel: 'intermediate',
        specialization: 'sport_specific',
        sportTag: 'Running',
        programGroupId: 'R05',
      },
      createdAt: '2027-01-01T00:00:00.000Z',
      updatedAt: '2027-01-01T00:00:00.000Z',
    },
    {
      id: 'tpl-r01-a',
      name: 'Full Body A',
      description: 'Balanced starter day',
      items: [
        {
          slotId: 'tpl-r01-a-s0',
          exerciseId: 'ex_squat',
          orderIndex: 0,
          targetSets: 3,
          repRangeMin: 6,
          repRangeMax: 10,
          restSeconds: 120,
          isLockedByDefault: false,
          notes: '',
        },
        {
          slotId: 'tpl-r01-a-s1',
          exerciseId: 'ex_bench',
          orderIndex: 1,
          targetSets: 3,
          repRangeMin: 8,
          repRangeMax: 12,
          restSeconds: 90,
          isLockedByDefault: false,
          notes: '',
        },
      ],
      templateMetadata: {
        experienceLevel: 'beginner',
        specialization: 'hypertrophy',
        programGroupId: 'R01',
      },
      createdAt: '2027-01-01T00:00:00.000Z',
      updatedAt: '2027-01-01T00:00:00.000Z',
    },
    {
      id: 'tpl-r03-a',
      name: 'Upper Power',
      description: 'Heavy pressing day',
      items: [
        {
          slotId: 'tpl-r03-a-s0',
          exerciseId: 'ex_bench',
          orderIndex: 0,
          targetSets: 4,
          repRangeMin: 4,
          repRangeMax: 6,
          restSeconds: 180,
          isLockedByDefault: false,
          notes: '',
        },
      ],
      templateMetadata: {
        experienceLevel: 'intermediate',
        specialization: 'strength',
        programGroupId: 'R03',
      },
      createdAt: '2027-01-01T00:00:00.000Z',
      updatedAt: '2027-01-01T00:00:00.000Z',
    },
  ];
}

function buildUserRoutine(overrides: Partial<Routine> = {}): Routine {
  return {
    id: 'usr-1',
    name: 'Push Day',
    description: 'User routine',
    items: [
      {
        slotId: 'usr-1-s0',
        exerciseId: 'ex_bench',
        orderIndex: 0,
        targetSets: 4,
        repRangeMin: 6,
        repRangeMax: 8,
        restSeconds: 120,
        targetRpe: 8.5,
        isLockedByDefault: true,
        notes: 'Pause bottom',
      },
    ],
    createdAt: '2027-01-01T08:00:00.000Z',
    updatedAt: '2027-01-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('routine repositories', () => {
  const handles: SqliteTestHandle[] = [];

  const createMigratedDb = async (): Promise<SqlExecutor> => {
    const handle = createInMemorySqlExecutor();
    handles.push(handle);
    await runMigrations(handle.executor);
    await seedMinimalExercises(handle.executor);
    return handle.executor;
  };

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
  });

  it('saves, replaces slots, sorts user routines deterministically, and preserves completed sessions on FK-safe delete', async () => {
    const executor = await createMigratedDb();
    const repo = new SqliteRoutineRepository(executor);

    const alpha = buildUserRoutine({
      id: 'usr-a',
      name: 'Alpha',
      updatedAt: '2027-01-01T10:00:00.000Z',
    });
    const beta = buildUserRoutine({
      id: 'usr-b',
      name: 'beta',
      updatedAt: '2027-01-01T10:00:00.000Z',
      items: [
        {
          slotId: 'usr-b-s0',
          exerciseId: 'ex_squat',
          orderIndex: 0,
          targetSets: 3,
          repRangeMin: 5,
          repRangeMax: 8,
          restSeconds: 150,
          isLockedByDefault: false,
          notes: '',
        },
      ],
    });
    const newest = buildUserRoutine({
      id: 'usr-c',
      name: 'Zebra',
      updatedAt: '2027-01-01T12:00:00.000Z',
      items: [],
    });

    await repo.save(beta);
    await repo.save(alpha);
    await repo.save(newest);

    expect((await repo.listUserRoutines()).map((r) => r.id)).toEqual(['usr-c', 'usr-a', 'usr-b']);

    // Re-saving replaces slots and omits unset optional fields.
    await repo.save({
      ...alpha,
      name: 'Alpha Updated',
      items: [
        {
          slotId: 'usr-a-new-s0',
          exerciseId: 'ex_squat',
          orderIndex: 0,
          targetSets: 5,
          repRangeMin: 5,
          repRangeMax: 5,
          restSeconds: 180,
          isLockedByDefault: false,
          notes: '',
        },
      ],
    });
    const loaded = await repo.getById('usr-a');
    expect(loaded?.name).toBe('Alpha Updated');
    expect(loaded?.items).toHaveLength(1);
    expect(loaded?.items[0]?.slotId).toBe('usr-a-new-s0');
    expect('templateMetadata' in (loaded ?? {})).toBe(false);
    expect('targetRpe' in (loaded?.items[0] ?? {})).toBe(false);

    // Attach a completed workout session to verify ON DELETE SET NULL keeps history intact.
    await executor.run(
      `INSERT INTO workout_sessions (
        id, source_routine_id, status, started_at, completed_at, total_volume_grams
      ) VALUES ('sess-1', 'usr-a', 'completed', '2027-01-01T11:00:00.000Z', '2027-01-01T12:00:00.000Z', 420000);`,
    );

    await repo.delete('usr-a');
    expect(await repo.getById('usr-a')).toBeNull();

    const remainingSlots = await executor.getAll<{ count: number }>(
      "SELECT COUNT(*) AS count FROM routine_exercises WHERE routine_id = 'usr-a';",
    );
    expect(remainingSlots[0]?.count).toBe(0);

    const sessions = await executor.getAll<{
      id: string;
      source_routine_id: string | null;
      status: string;
    }>("SELECT id, source_routine_id, status FROM workout_sessions WHERE id = 'sess-1';");
    expect(sessions).toEqual([{ id: 'sess-1', source_routine_id: null, status: 'completed' }]);
  });

  it('filters starter templates by experienceLevel, specialization, and sportTag while excluding user routines', async () => {
    const executor = await createMigratedDb();
    const repo = new SqliteRoutineRepository(executor);

    for (const template of buildStarterTemplates()) {
      await repo.save(template);
    }
    await repo.save(buildUserRoutine());

    expect((await repo.listStarterTemplates()).map((t) => t.id)).toEqual([
      'tpl-r01-a',
      'tpl-r03-a',
      'tpl-r05-b',
    ]);
    expect(
      (await repo.listStarterTemplates({ experienceLevel: 'intermediate' })).map((t) => t.id),
    ).toEqual(['tpl-r03-a', 'tpl-r05-b']);
    expect(
      (await repo.listStarterTemplates({ specialization: 'hypertrophy' })).map((t) => t.id),
    ).toEqual(['tpl-r01-a']);
    expect((await repo.listStarterTemplates({ sportTag: 'running' })).map((t) => t.id)).toEqual([
      'tpl-r05-b',
    ]);
    expect((await repo.listUserRoutines()).map((r) => r.id)).toEqual(['usr-1']);
  });

  it('duplicates starter templates with clean name and stripped metadata, and user routines with " (Copy)" suffix', async () => {
    const executor = await createMigratedDb();
    const repo = new SqliteRoutineRepository(executor);
    const [runnerTemplate] = buildStarterTemplates();
    const userRoutine = buildUserRoutine();

    await repo.save(runnerTemplate);
    await repo.save(userRoutine);

    const fromTemplate = await repo.duplicate(
      runnerTemplate.id,
      'usr-from-tpl',
      '2027-01-01T14:00:00.000Z',
    );
    expect(fromTemplate.name).toBe('Runner Strength B');
    expect('templateMetadata' in fromTemplate).toBe(false);
    expect(fromTemplate.items[0]?.slotId).not.toBe(runnerTemplate.items[0]?.slotId);
    expect(fromTemplate.items[0]?.isLockedByDefault).toBe(false);
    expect(fromTemplate.createdAt).toBe('2027-01-01T14:00:00.000Z');

    const userCopy = await repo.duplicate(userRoutine.id, 'usr-copy', '2027-01-01T15:00:00.000Z');
    expect(userCopy.name).toBe('Push Day (Copy)');
    expect('templateMetadata' in userCopy).toBe(false);
    expect(userCopy.items[0]?.slotId).not.toBe(userRoutine.items[0]?.slotId);
    expect(userCopy.items[0]?.isLockedByDefault).toBe(true);
    expect(userCopy.items[0]?.targetRpe).toBe(8.5);

    expect((await repo.listUserRoutines()).map((r) => r.id)).toEqual([
      'usr-copy',
      'usr-from-tpl',
      'usr-1',
    ]);
    await expect(repo.duplicate('missing', 'new-id', '2027-01-01T16:00:00.000Z')).rejects.toThrow(
      /not found/i,
    );
  });

  it('InMemoryRoutineRepository matches SQLite parity and isolates caller mutations', async () => {
    const executor = await createMigratedDb();
    const templates = buildStarterTemplates();
    const sqliteRepo = new SqliteRoutineRepository(executor);
    const memoryRepo = new InMemoryRoutineRepository(templates);

    for (const template of templates) {
      await sqliteRepo.save(template);
    }

    // Mutate caller input after construction to confirm defensive cloning/freezing.
    (templates[0].items as Routine['items'][number][]).push(buildUserRoutine().items[0]);

    expect((await memoryRepo.listStarterTemplates()).map((t) => t.id)).toEqual(
      (await sqliteRepo.listStarterTemplates()).map((t) => t.id),
    );
    expect(
      (await memoryRepo.listStarterTemplates({ sportTag: 'Running' })).map((t) => t.id),
    ).toEqual((await sqliteRepo.listStarterTemplates({ sportTag: 'Running' })).map((t) => t.id));
    expect((await memoryRepo.getById('tpl-r05-b'))?.items).toHaveLength(1);

    const memFromTpl = await memoryRepo.duplicate(
      'tpl-r05-b',
      'usr-from-tpl',
      '2027-01-01T14:00:00.000Z',
    );
    const sqlFromTpl = await sqliteRepo.duplicate(
      'tpl-r05-b',
      'usr-from-tpl',
      '2027-01-01T14:00:00.000Z',
    );
    expect(memFromTpl).toEqual(sqlFromTpl);

    const memUserCopy = await memoryRepo.duplicate(
      'usr-from-tpl',
      'usr-copy',
      '2027-01-01T15:00:00.000Z',
    );
    const sqlUserCopy = await sqliteRepo.duplicate(
      'usr-from-tpl',
      'usr-copy',
      '2027-01-01T15:00:00.000Z',
    );
    expect(memUserCopy).toEqual(sqlUserCopy);

    await memoryRepo.delete('usr-from-tpl');
    expect(await memoryRepo.getById('usr-from-tpl')).toBeNull();
  });
});
