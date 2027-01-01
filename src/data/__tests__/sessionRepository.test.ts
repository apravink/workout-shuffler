import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import type { Exercise, RetainedRoutineMetrics, WorkoutSession } from '../../domain';
import { LocalDynamicismService } from '../LocalDynamicismService';
import { InMemorySessionRepository } from '../memory/InMemorySessionRepository';
import { runMigrations, type SqlExecutor, type SqlParam } from '../migrations';
import { SqliteSessionRepository } from '../sqlite/SqliteSessionRepository';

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

const SQUAT_EXERCISE: Exercise = {
  id: 'ex_squat',
  name: 'Back Squat',
  aliases: [],
  primaryMuscles: ['quads'],
  secondaryMuscles: ['glutes'],
  movementPattern: 'squat',
  equipment: 'barbell',
  mechanics: 'compound',
  laterality: 'bilateral',
  loadType: 'external',
  mediaFrames: [],
  isBundled: true,
  equivalenceFactors: {
    leverageLoadFactor: 1,
    stabilizationFactor: 1,
    unilateralFactor: 1,
    romWorkFactor: 1,
    loadMultiplier: 1,
    bodyweightRatio: 0,
    loggingUnit: 'reps',
  },
  substitutionEdges: [],
};

const BENCH_EXERCISE: Exercise = {
  id: 'ex_bench',
  name: 'Bench Press',
  aliases: [],
  primaryMuscles: ['chest'],
  secondaryMuscles: ['triceps'],
  movementPattern: 'horizontal_push',
  equipment: 'barbell',
  mechanics: 'compound',
  laterality: 'bilateral',
  loadType: 'external',
  mediaFrames: [],
  isBundled: true,
  equivalenceFactors: {
    leverageLoadFactor: 1,
    stabilizationFactor: 1,
    unilateralFactor: 1,
    romWorkFactor: 1,
    loadMultiplier: 1,
    bodyweightRatio: 0,
    loggingUnit: 'reps',
  },
  substitutionEdges: [],
};

async function seedMinimalFixtures(executor: SqlExecutor): Promise<void> {
  const exerciseSql = `
    INSERT INTO exercises (
      id, name, aliases_json, primary_muscles_json, secondary_muscles_json,
      movement_pattern, equipment, mechanics, laterality, load_type,
      logging_unit, equivalence_factors_json, is_bundled, is_custom
    ) VALUES (?, ?, '[]', '["quads"]', '[]', ?, 'barbell',
      'compound', 'bilateral', 'external', 'reps',
      '{"leverageLoadFactor":1,"stabilizationFactor":1,"unilateralFactor":1,"romWorkFactor":1,"loadMultiplier":1,"bodyweightRatio":0,"loggingUnit":"reps"}',
      1, 0);
  `;
  await executor.run(exerciseSql, ['ex_squat', 'Back Squat', 'squat']);
  await executor.run(exerciseSql, ['ex_bench', 'Bench Press', 'horizontal_push']);

  const routineSql = `
    INSERT INTO routines (id, name, description, is_template, created_at, updated_at)
    VALUES (?, ?, '', 0, '2027-01-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z');
  `;
  await executor.run(routineSql, ['rt_a', 'Lower A']);
  await executor.run(routineSql, ['rt_b', 'Upper B']);
}

function buildSession(overrides: Partial<WorkoutSession> = {}): WorkoutSession {
  const id = overrides.id ?? 'sess-1';
  return {
    id,
    sourceRoutineId: 'rt_a',
    status: 'completed',
    startedAt: '2027-01-01T09:00:00.000Z',
    completedAt: '2027-01-01T10:00:00.000Z',
    exercises: [
      {
        id: `${id}-ex-0`,
        exerciseId: 'ex_squat',
        orderIndex: 0,
        sets: [
          {
            id: `${id}-set-0`,
            sessionExerciseId: `${id}-ex-0`,
            setIndex: 0,
            weightKg: 102.05828325,
            weightGrams: 102058,
            reps: 5,
            rpe: 8,
            completed: true,
            completedAt: '2027-01-01T09:15:00.000Z',
            notes: 'Top set',
          },
        ],
        notes: '',
      },
    ],
    totalVolumeKg: 510.2914,
    dynamicismScore: 81.25,
    shuffleMetadata: null,
    notes: '',
    ...overrides,
  };
}

describe('session repositories and LocalDynamicismService', () => {
  const handles: SqliteTestHandle[] = [];

  const createMigratedDb = async (): Promise<SqlExecutor> => {
    const handle = createInMemorySqlExecutor();
    handles.push(handle);
    await runMigrations(handle.executor);
    await seedMinimalFixtures(handle.executor);
    return handle.executor;
  };

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
  });

  it('round-trips SQLite save, atomic replace, optional field omission, exact grams/bps, and getActiveSession', async () => {
    const executor = await createMigratedDb();
    const repo = new SqliteSessionRepository(executor);

    expect(await repo.getActiveSession()).toBeNull();

    const olderActive = buildSession({
      id: 'active-old',
      status: 'in_progress',
      startedAt: '2027-01-01T07:00:00.000Z',
      completedAt: null,
      dynamicismScore: null,
      totalVolumeKg: 0,
    });
    const newerActive = buildSession({
      id: 'active-new',
      status: 'in_progress',
      startedAt: '2027-01-01T08:00:00.000Z',
      completedAt: null,
      dynamicismScore: null,
      totalVolumeKg: 0,
    });

    await repo.save(olderActive);
    await repo.save(newerActive);
    expect((await repo.getActiveSession())?.id).toBe('active-new');

    const initial = buildSession({
      id: 'sess-rt',
      dynamicismBreakdown: {
        effortScore: 81.25,
        effortRatio: 1.04,
        effortEquivalentVolumeKg: 520,
        baselineEquivalentVolumeKg: 500,
        isColdStartBaseline: false,
        coldStartTier: 3,
      },
    });
    await repo.save(initial);

    const rawSession = await executor.getAll<{
      total_volume_grams: number;
      dynamicism_score_bps: number;
    }>(
      "SELECT total_volume_grams, dynamicism_score_bps FROM workout_sessions WHERE id = 'sess-rt';",
    );
    expect(rawSession).toEqual([{ total_volume_grams: 510291, dynamicism_score_bps: 8125 }]);

    const rawSet = await executor.getAll<{ weight_grams: number }>(
      "SELECT weight_grams FROM logged_sets WHERE id = 'sess-rt-set-0';",
    );
    expect(rawSet).toEqual([{ weight_grams: 102058 }]);

    // Re-saving with replaced exercises/sets clears prior rows and omits unset optional fields.
    await repo.save(
      buildSession({
        id: 'sess-rt',
        totalVolumeKg: 400.5,
        dynamicismScore: 74.33,
        exercises: [
          {
            id: 'sess-rt-ex-new',
            exerciseId: 'ex_bench',
            orderIndex: 0,
            sets: [
              {
                id: 'sess-rt-set-new',
                sessionExerciseId: 'sess-rt-ex-new',
                setIndex: 0,
                weightKg: 80.1,
                reps: 5,
                completed: true,
                completedAt: '2027-01-01T09:20:00.000Z',
                notes: '',
              },
            ],
            notes: '',
          },
        ],
      }),
    );

    const reloaded = await repo.getById('sess-rt');
    expect(reloaded?.totalVolumeKg).toBe(400.5);
    expect(reloaded?.dynamicismScore).toBe(74.33);
    expect('dynamicismBreakdown' in (reloaded ?? {})).toBe(false);
    expect(reloaded?.exercises).toHaveLength(1);
    expect(reloaded?.exercises[0]?.id).toBe('sess-rt-ex-new');
    expect('supersetGroupId' in (reloaded?.exercises[0] ?? {})).toBe(false);
    const reloadedSet = reloaded?.exercises[0]?.sets[0];
    expect(reloadedSet?.weightGrams).toBe(80100);
    expect(reloadedSet?.weightKg).toBe(80.1);
    expect('rpe' in (reloadedSet ?? {})).toBe(false);
    expect('rir' in (reloadedSet ?? {})).toBe(false);
    expect('side' in (reloadedSet ?? {})).toBe(false);

    // Failed save rolls back atomically leaving the prior valid session intact.
    await expect(
      repo.save(
        buildSession({
          id: 'sess-rt',
          notes: 'corrupt',
          exercises: [
            {
              id: 'sess-rt-ex-bad',
              exerciseId: 'ex_bench',
              orderIndex: 0,
              sets: [
                {
                  id: 'sess-rt-set-bad',
                  sessionExerciseId: 'sess-rt-ex-bad',
                  setIndex: 0,
                  weightKg: 100,
                  weightGrams: -5,
                  reps: 5,
                  completed: true,
                  completedAt: null,
                  notes: '',
                },
              ],
              notes: '',
            },
          ],
        }),
      ),
    ).rejects.toThrow();
    expect((await repo.getById('sess-rt'))?.exercises[0]?.id).toBe('sess-rt-ex-new');
  });

  it('filters completed sessions in deterministic order, loads retained metrics, and cascades deletes', async () => {
    const executor = await createMigratedDb();
    const repo = new SqliteSessionRepository(executor);

    await repo.save(
      buildSession({
        id: 'c-1',
        sourceRoutineId: 'rt_a',
        completedAt: '2027-01-01T10:00:00.000Z',
        startedAt: '2027-01-01T09:00:00.000Z',
      }),
    );
    await repo.save(
      buildSession({
        id: 'c-2',
        sourceRoutineId: 'rt_b',
        completedAt: '2027-01-01T12:00:00.000Z',
        startedAt: '2027-01-01T11:00:00.000Z',
        exercises: [
          {
            id: 'c-2-ex-0',
            exerciseId: 'ex_bench',
            orderIndex: 0,
            sets: [
              {
                id: 'c-2-set-0',
                sessionExerciseId: 'c-2-ex-0',
                setIndex: 0,
                weightKg: 90,
                reps: 6,
                completed: true,
                completedAt: '2027-01-01T11:30:00.000Z',
                notes: '',
              },
            ],
            notes: '',
          },
        ],
      }),
    );
    await repo.save(
      buildSession({
        id: 'c-3',
        sourceRoutineId: 'rt_a',
        completedAt: '2027-01-01T12:00:00.000Z',
        startedAt: '2027-01-01T11:00:00.000Z',
      }),
    );
    await repo.save(
      buildSession({
        id: 'abandoned-1',
        status: 'abandoned',
        completedAt: null,
      }),
    );

    expect((await repo.listCompleted()).map((s) => s.id)).toEqual(['c-3', 'c-2', 'c-1']);
    expect((await repo.listCompleted({ routineId: 'rt_a' })).map((s) => s.id)).toEqual([
      'c-3',
      'c-1',
    ]);
    expect((await repo.listCompleted({ exerciseId: 'ex_bench' })).map((s) => s.id)).toEqual([
      'c-2',
    ]);
    expect((await repo.listCompleted({ limit: 1, offset: 1 })).map((s) => s.id)).toEqual(['c-2']);
    expect(await repo.listCompleted({ limit: 0 })).toEqual([]);

    await executor.run(
      `INSERT INTO retained_routine_metrics (
        id, deleted_routine_name, total_sessions, total_volume_grams,
        dynamicism_score_sum_bps, dynamicism_score_count, best_e1rm_by_exercise_json,
        period_start, period_end, pruned_at
      ) VALUES (
        'ret-1', 'Old Split', 10, 5000500, 80000, 10, '{"ex_squat":140}',
        '2026-10-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', '2026-12-15T00:00:00.000Z'
      );`,
    );
    const retained = await repo.listRetainedMetrics();
    expect(retained).toHaveLength(1);
    expect(retained[0]?.totalVolumeKg).toBe(5000.5);
    expect(retained[0]?.bestE1rmByExercise).toEqual({ ex_squat: 140 });

    await repo.delete('c-2');
    expect(await repo.getById('c-2')).toBeNull();
    const childExercises = await executor.getAll<{ count: number }>(
      "SELECT COUNT(*) AS count FROM session_exercises WHERE session_id = 'c-2';",
    );
    const childSets = await executor.getAll<{ count: number }>(
      "SELECT COUNT(*) AS count FROM logged_sets WHERE id = 'c-2-set-0';",
    );
    expect(childExercises[0]?.count).toBe(0);
    expect(childSets[0]?.count).toBe(0);
  });

  it('LocalDynamicismService delegates dashboard rollups, session scoring, and superset checks', async () => {
    const service = new LocalDynamicismService();

    expect(await service.computeDashboardAverage([], [])).toBeNull();
    const avg = await service.computeDashboardAverage(
      [8125, 7875],
      [{ dynamicismScoreSumBps: 75000, dynamicismScoreCount: 10 }],
    );
    expect(avg).toBe(91000 / 1200);

    const record = await service.computeSessionScore({
      recordId: 'dyn-1',
      session: buildSession({ id: 's-dyn' }),
      exercisesById: { ex_squat: SQUAT_EXERCISE, ex_bench: BENCH_EXERCISE },
      historyWindow: [],
      referenceBodyweightKg: 75,
      computedAt: '2027-01-01T10:05:00.000Z',
    });
    expect(record.id).toBe('dyn-1');
    expect(record.scope).toBe('session');
    expect(record.targetId).toBe('s-dyn');
    expect(record.scoreBps).toBe(Math.round(record.score * 100));

    const superset = await service.evaluateSupersetEquivalence({
      originalExercise: SQUAT_EXERCISE,
      originalTargetSets: 3,
      originalReps: 10,
      originalWeightKg: 100,
      pairedExercises: [
        { exercise: SQUAT_EXERCISE, targetSets: 3, reps: 10, weightKg: 50 },
        { exercise: BENCH_EXERCISE, targetSets: 3, reps: 10, weightKg: 50 },
      ],
      intraSetRestSeconds: 15,
      referenceBodyweightKg: 75,
    });
    expect(typeof superset.passed).toBe('boolean');
    expect(superset.originalEffortVolumeKg).toBeGreaterThan(0);
  });

  it('InMemorySessionRepository matches SQLite semantics and isolates caller mutations', async () => {
    const retainedSeed: RetainedRoutineMetrics = {
      id: 'ret-mem',
      deletedRoutineName: 'Archived',
      totalSessions: 4,
      totalVolumeKg: 2500.25,
      dynamicismScoreSumBps: 32000,
      dynamicismScoreCount: 4,
      bestE1rmByExercise: { ex_squat: 120 },
      periodStart: '2026-10-01T00:00:00.000Z',
      periodEnd: '2026-11-01T00:00:00.000Z',
      prunedAt: '2026-12-01T00:00:00.000Z',
    };
    const draft = buildSession({ id: 'mem-1', sourceRoutineId: 'rt_a' });
    const repo = new InMemorySessionRepository(
      [buildSession({ id: 'mem-active', status: 'in_progress', completedAt: null })],
      [retainedSeed],
    );

    await repo.save(draft);
    // Mutate caller input after save to confirm defensive cloning/freezing.
    (draft.exercises as WorkoutSession['exercises'][number][]).length = 0;

    expect((await repo.getActiveSession())?.id).toBe('mem-active');
    expect((await repo.getById('mem-1'))?.exercises).toHaveLength(1);
    expect((await repo.getById('mem-1'))?.exercises[0]?.sets[0]?.weightGrams).toBe(102058);
    expect((await repo.listCompleted({ routineId: 'rt_a' })).map((s) => s.id)).toEqual(['mem-1']);
    expect((await repo.listRetainedMetrics())[0]?.totalVolumeKg).toBe(2500.25);

    await repo.delete('mem-1');
    expect(await repo.getById('mem-1')).toBeNull();
  });
});
