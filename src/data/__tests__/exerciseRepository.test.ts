import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchExercises, type Exercise } from '../../domain';
import { InMemoryExerciseRepository } from '../memory/InMemoryExerciseRepository';
import { runMigrations, type SqlExecutor, type SqlParam } from '../migrations';
import { seedCatalog } from '../seedCatalog';
import { SqliteExerciseRepository } from '../sqlite/SqliteExerciseRepository';

interface SqliteTestHandle {
  readonly executor: SqlExecutor;
  readonly close: () => void;
}

function createInMemorySqlExecutor(): SqliteTestHandle {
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

// Compact fixture with forward FK edge references (a_alpha -> z_zebra), optional frame dims,
// non-rep loggingUnits, aliases, and mixed similarity scores for edge ordering checks.
function buildFixtureCatalog(): Exercise[] {
  return [
    {
      id: 'a_alpha_rdl',
      name: 'Barbell Romanian Deadlift',
      aliases: ['RDL', 'Barbell RDL'],
      primaryMuscles: ['hamstrings', 'glutes'],
      secondaryMuscles: ['lower_back'],
      movementPattern: 'hinge',
      equipment: 'barbell',
      mechanics: 'compound',
      laterality: 'bilateral',
      loadType: 'external',
      mediaFrames: [
        { frameIndex: 1, uri: 'a_alpha_rdl/frame-1.svg', format: 'svg', width: 512, height: 512 },
        { frameIndex: 2, uri: 'a_alpha_rdl/frame-2.svg', format: 'svg' },
      ],
      isBundled: true,
      equivalenceFactors: {
        leverageLoadFactor: 1.0,
        stabilizationFactor: 1.05,
        unilateralFactor: 1.0,
        romWorkFactor: 1.0,
        loadMultiplier: 1,
        bodyweightRatio: 0,
        loggingUnit: 'reps',
      },
      substitutionEdges: [
        { targetExerciseId: 'm_mid_carry', similarityScore: 0.45, relationship: 'equivalent' },
        { targetExerciseId: 'z_zebra_press', similarityScore: 0.85, relationship: 'variation' },
      ],
    },
    {
      id: 'm_mid_carry',
      name: 'Farmers Carry',
      aliases: ['Farmer Walk'],
      primaryMuscles: ['forearms', 'traps'],
      secondaryMuscles: ['core'],
      movementPattern: 'carry',
      equipment: 'dumbbell',
      mechanics: 'compound',
      laterality: 'bilateral',
      loadType: 'external',
      mediaFrames: [
        { frameIndex: 1, uri: 'm_mid_carry/frame-1.svg', format: 'svg', width: 512, height: 512 },
        { frameIndex: 2, uri: 'm_mid_carry/frame-2.svg', format: 'svg', width: 512, height: 512 },
      ],
      isBundled: true,
      equivalenceFactors: {
        leverageLoadFactor: 1.0,
        stabilizationFactor: 1.15,
        unilateralFactor: 1.0,
        romWorkFactor: 1.0,
        loadMultiplier: 2,
        bodyweightRatio: 0,
        loggingUnit: 'meters',
      },
      substitutionEdges: [
        { targetExerciseId: 'a_alpha_rdl', similarityScore: 0.5, relationship: 'equivalent' },
      ],
    },
    {
      id: 'z_zebra_press',
      name: 'Overhead Press',
      aliases: ['OHP', 'Strict Press', 'Pull-Up Antagonist'],
      primaryMuscles: ['shoulders'],
      secondaryMuscles: ['triceps'],
      movementPattern: 'vertical_push',
      equipment: 'barbell',
      mechanics: 'compound',
      laterality: 'bilateral',
      loadType: 'external',
      mediaFrames: [
        {
          frameIndex: 1,
          uri: 'z_zebra_press/frame-1.svg',
          format: 'svg',
          width: 512,
          height: 512,
        },
        {
          frameIndex: 2,
          uri: 'z_zebra_press/frame-2.svg',
          format: 'svg',
          width: 512,
          height: 512,
        },
      ],
      isBundled: true,
      equivalenceFactors: {
        leverageLoadFactor: 1.0,
        stabilizationFactor: 1.0,
        unilateralFactor: 1.0,
        romWorkFactor: 1.0,
        loadMultiplier: 1,
        bodyweightRatio: 0,
        loggingUnit: 'reps',
      },
      substitutionEdges: [
        { targetExerciseId: 'a_alpha_rdl', similarityScore: 0.6, relationship: 'regression' },
        { targetExerciseId: 'm_mid_carry', similarityScore: 0.6, relationship: 'progression' },
      ],
    },
  ];
}

describe('Exercise repositories & seedCatalog', () => {
  const handles: SqliteTestHandle[] = [];

  const createMigratedDb = async (): Promise<SqlExecutor> => {
    const handle = createInMemorySqlExecutor();
    handles.push(handle);
    await runMigrations(handle.executor);
    return handle.executor;
  };

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
  });

  it('seeds in two FK-safe passes idempotently while preserving custom rows and routine links', async () => {
    const executor = await createMigratedDb();
    const fixture = buildFixtureCatalog();

    // Seed a custom row sharing an ID with fixture[2] to verify is_custom = 1 is never overwritten.
    await executor.run(
      `INSERT INTO exercises (
        id, name, aliases_json, primary_muscles_json, secondary_muscles_json,
        movement_pattern, equipment, mechanics, laterality, load_type,
        logging_unit, equivalence_factors_json, is_bundled, is_custom
      ) VALUES (?, ?, '["Custom Alias"]', '["core"]', '[]', 'core', 'bodyweight',
        'isolation', 'bilateral', 'bodyweight', 'seconds',
        '{"leverageLoadFactor":1,"stabilizationFactor":1,"unilateralFactor":1,"romWorkFactor":1,"loadMultiplier":1,"bodyweightRatio":0.64,"loggingUnit":"seconds"}',
        0, 1);`,
      ['z_zebra_press', 'User Custom Press'],
    );
    await executor.run(
      `INSERT INTO exercise_media_frames (exercise_id, frame_index, uri, format)
       VALUES ('z_zebra_press', 1, 'custom/frame-1.svg', 'svg');`,
    );

    const first = await seedCatalog(executor, fixture);
    expect(first).toEqual({ insertedCount: 2, updatedCount: 0, totalBundled: 2 });

    // Attach a routine slot referencing a seeded exercise to prove re-seeding never drops FK targets.
    await executor.run(
      `INSERT INTO routines (id, name, created_at, updated_at)
       VALUES ('rtn-1', 'Full Body', '2027-01-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z');`,
    );
    await executor.run(
      `INSERT INTO routine_exercises (
        slot_id, routine_id, exercise_id, order_index,
        target_sets, rep_range_min, rep_range_max, rest_seconds
      ) VALUES ('slot-1', 'rtn-1', 'a_alpha_rdl', 0, 3, 6, 10, 120);`,
    );

    const second = await seedCatalog(executor, fixture);
    expect(second).toEqual({ insertedCount: 0, updatedCount: 2, totalBundled: 2 });

    const repo = new SqliteExerciseRepository(executor);
    const customRow = await repo.getById('z_zebra_press');
    expect(customRow?.name).toBe('User Custom Press');
    expect(customRow?.isCustom).toBe(true);
    expect(customRow?.mediaFrames).toEqual([
      { frameIndex: 1, uri: 'custom/frame-1.svg', format: 'svg' },
    ]);

    const slots = await executor.getAll<{ exercise_id: string }>(
      'SELECT exercise_id FROM routine_exercises;',
    );
    expect(slots).toEqual([{ exercise_id: 'a_alpha_rdl' }]);

    const frameCount = await executor.getAll<{ count: number }>(
      'SELECT COUNT(*) AS count FROM exercise_media_frames;',
    );
    const edgeCount = await executor.getAll<{ count: number }>(
      'SELECT COUNT(*) AS count FROM exercise_substitution_edges;',
    );
    expect(frameCount[0]?.count).toBe(5);
    expect(edgeCount[0]?.count).toBe(3);
  });

  it('rejects invalid catalogs pre-transaction and rolls back atomically on mid-seed SQL failure', async () => {
    const executor = await createMigratedDb();
    const txSpy = vi.spyOn(executor, 'withTransaction');

    const invalid = buildFixtureCatalog();
    invalid[0] = {
      ...invalid[0],
      substitutionEdges: [
        { targetExerciseId: 'non_existent_id', similarityScore: 0.7, relationship: 'variation' },
      ],
    };

    await expect(seedCatalog(executor, invalid)).rejects.toThrow(/BROKEN_EDGE/);
    expect(txSpy).not.toHaveBeenCalled();

    let edgeInserts = 0;
    const flakyExecutor: SqlExecutor = {
      exec: (sql) => executor.exec(sql),
      getAll: (sql, params) => executor.getAll(sql, params),
      run: async (sql, params) => {
        if (sql.includes('INSERT INTO exercise_substitution_edges')) {
          edgeInserts += 1;
          if (edgeInserts === 2) {
            throw new Error('simulated Pass 2 failure');
          }
        }
        return executor.run(sql, params);
      },
      withTransaction: (fn) => executor.withTransaction(() => fn(flakyExecutor)),
    };

    await expect(seedCatalog(flakyExecutor, buildFixtureCatalog())).rejects.toThrow(
      'simulated Pass 2 failure',
    );

    const remaining = await executor.getAll<{ count: number }>(
      'SELECT COUNT(*) AS count FROM exercises;',
    );
    const remainingFrames = await executor.getAll<{ count: number }>(
      'SELECT COUNT(*) AS count FROM exercise_media_frames;',
    );
    const remainingEdges = await executor.getAll<{ count: number }>(
      'SELECT COUNT(*) AS count FROM exercise_substitution_edges;',
    );
    expect(remaining[0]?.count).toBe(0);
    expect(remainingFrames[0]?.count).toBe(0);
    expect(remainingEdges[0]?.count).toBe(0);
  });

  it('round-trips listAll, getById, and getManyByIds with deterministic ordering and optional field omission', async () => {
    const executor = await createMigratedDb();
    await seedCatalog(executor, buildFixtureCatalog());
    const repo = new SqliteExerciseRepository(executor);

    const all = await repo.listAll();
    expect(all.map((ex) => ex.id)).toEqual(['a_alpha_rdl', 'm_mid_carry', 'z_zebra_press']);

    const rdl = await repo.getById('a_alpha_rdl');
    expect(rdl).not.toBeNull();
    expect(rdl?.isCustom).toBeUndefined();
    expect('isCustom' in (rdl ?? {})).toBe(false);
    expect(rdl?.mediaFrames[1]).toEqual({
      frameIndex: 2,
      uri: 'a_alpha_rdl/frame-2.svg',
      format: 'svg',
    });
    expect('width' in (rdl?.mediaFrames[1] ?? {})).toBe(false);
    expect(rdl?.substitutionEdges.map((edge) => edge.targetExerciseId)).toEqual([
      'z_zebra_press',
      'm_mid_carry',
    ]);

    const ohp = await repo.getById('z_zebra_press');
    // Equal similarity scores (0.6) tie-break deterministically by targetExerciseId ASC.
    expect(ohp?.substitutionEdges.map((edge) => edge.targetExerciseId)).toEqual([
      'a_alpha_rdl',
      'm_mid_carry',
    ]);

    expect(await repo.getById('missing')).toBeNull();
    expect(await repo.getManyByIds([])).toEqual([]);

    const batch = await repo.getManyByIds([
      'z_zebra_press',
      'missing',
      'a_alpha_rdl',
      'z_zebra_press',
    ]);
    expect(batch.map((ex) => ex.id)).toEqual(['z_zebra_press', 'a_alpha_rdl']);
  });

  it('delegates search to searchExercises and syncs loggingUnit from canonical column', async () => {
    const executor = await createMigratedDb();
    const fixture = buildFixtureCatalog();
    await seedCatalog(executor, fixture);
    const repo = new SqliteExerciseRepository(executor);

    const queries = [
      { text: 'RDL' },
      { text: 'pull_up' },
      { text: 'pull-up' },
      { equipment: 'barbell', primaryMuscle: 'hamstrings', mechanics: 'compound' as const },
      { movementPattern: 'carry' as const },
      { equipment: 'machine' },
    ];

    for (const query of queries) {
      const actual = await repo.search(query);
      const expected = searchExercises(fixture, query);
      expect(actual.map((ex) => ex.id)).toEqual(expected.map((ex) => ex.id));
    }

    // Mutate only the canonical column to confirm reads override stale equivalence_factors_json.
    await executor.run("UPDATE exercises SET logging_unit = 'seconds' WHERE id = 'a_alpha_rdl';");
    const updated = await repo.getById('a_alpha_rdl');
    expect(updated?.equivalenceFactors.loggingUnit).toBe('seconds');
  });

  it('InMemoryExerciseRepository matches SQLite parity and isolates caller mutations', async () => {
    const executor = await createMigratedDb();
    const fixture = buildFixtureCatalog();
    await seedCatalog(executor, fixture);

    const sqliteRepo = new SqliteExerciseRepository(executor);
    const memoryRepo = new InMemoryExerciseRepository(fixture);

    // Mutate original input after construction to verify defensive cloning/freezing.
    (fixture[0].aliases as string[]).push('MUTATED');

    expect((await memoryRepo.listAll()).map((ex) => ex.id)).toEqual(
      (await sqliteRepo.listAll()).map((ex) => ex.id),
    );
    expect(await memoryRepo.getById('missing')).toBeNull();
    expect(await memoryRepo.getById('a_alpha_rdl')).toEqual(
      await sqliteRepo.getById('a_alpha_rdl'),
    );
    expect(
      (
        await memoryRepo.getManyByIds(['z_zebra_press', 'missing', 'a_alpha_rdl', 'z_zebra_press'])
      ).map((ex) => ex.id),
    ).toEqual(
      (
        await sqliteRepo.getManyByIds(['z_zebra_press', 'missing', 'a_alpha_rdl', 'z_zebra_press'])
      ).map((ex) => ex.id),
    );
    expect(
      (await memoryRepo.search({ text: 'OHP', equipment: 'barbell' })).map((ex) => ex.id),
    ).toEqual((await sqliteRepo.search({ text: 'OHP', equipment: 'barbell' })).map((ex) => ex.id));
  });
});
