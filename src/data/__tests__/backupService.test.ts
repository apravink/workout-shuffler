import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import type { RetainedRoutineMetrics, Routine, WorkoutSession } from '../../domain';
import { BackupService } from '../BackupService';
import { InMemoryExerciseRepository } from '../memory/InMemoryExerciseRepository';
import { InMemoryPreferencesRepository } from '../memory/InMemoryPreferencesRepository';
import { InMemoryRoutineRepository } from '../memory/InMemoryRoutineRepository';
import { InMemorySessionRepository } from '../memory/InMemorySessionRepository';
import { runMigrations, type SqlExecutor, type SqlParam } from '../migrations';
import { seedCatalog } from '../seedCatalog';
import { seedStarterTemplates, STARTER_TEMPLATES } from '../seedTemplates';
import { SqliteExerciseRepository } from '../sqlite/SqliteExerciseRepository';
import { SqlitePreferencesRepository } from '../sqlite/SqlitePreferencesRepository';
import { SqliteRoutineRepository } from '../sqlite/SqliteRoutineRepository';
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

function makeFixture(
  firstExerciseId: string,
  secondExerciseId: string,
  suffix = 'a',
): {
  routine: Routine;
  completedSession: WorkoutSession;
  activeSession: WorkoutSession;
  retained: RetainedRoutineMetrics;
} {
  const routineId = `routine-${suffix}`;
  const routine: Routine = {
    id: routineId,
    name: `Upper ${suffix.toUpperCase()}`,
    description: `User routine ${suffix}`,
    items: [
      {
        slotId: `slot-${suffix}-1`,
        exerciseId: firstExerciseId,
        orderIndex: 0,
        targetSets: 3,
        repRangeMin: 6,
        repRangeMax: 10,
        restSeconds: 120,
        targetRpe: 8,
        isLockedByDefault: true,
        notes: 'Controlled eccentric',
      },
      {
        slotId: `slot-${suffix}-2`,
        exerciseId: secondExerciseId,
        orderIndex: 1,
        targetSets: 3,
        repRangeMin: 8,
        repRangeMax: 12,
        restSeconds: 90,
        targetRir: 2,
        isLockedByDefault: false,
        notes: '',
      },
    ],
    createdAt: '2027-01-01T08:00:00.000Z',
    updatedAt: '2027-01-01T09:00:00.000Z',
  };

  const completedSession: WorkoutSession = {
    id: `session-done-${suffix}`,
    sourceRoutineId: routineId,
    status: 'completed',
    startedAt: '2027-01-01T10:00:00.000Z',
    completedAt: '2027-01-01T10:45:00.000Z',
    exercises: [
      {
        id: `se-done-${suffix}-1`,
        exerciseId: firstExerciseId,
        orderIndex: 0,
        notes: '',
        sets: [
          {
            id: `set-done-${suffix}-1`,
            sessionExerciseId: `se-done-${suffix}-1`,
            setIndex: 0,
            weightKg: 61.235,
            weightGrams: 61235,
            reps: 8,
            rpe: 8,
            side: 'both',
            completed: true,
            completedAt: '2027-01-01T10:15:00.000Z',
            notes: 'Exact gram check',
          },
        ],
      },
    ],
    totalVolumeKg: 489.88,
    dynamicismScore: 76.25,
    dynamicismBreakdown: {
      effortScore: 76.25,
      effortRatio: 1.05,
      effortEquivalentVolumeKg: 514.374,
      baselineEquivalentVolumeKg: 489.88,
      isColdStartBaseline: false,
      coldStartTier: 3,
      freshnessBand: 'high',
      lowBandReason: null,
    },
    shuffleMetadata: {
      intensity: 'balanced',
      seed: `seed-${suffix}`,
      engineSource: 'deterministic',
      appliedScope: 'one_time',
      changes: [
        {
          slotId: `slot-${suffix}-1`,
          originalExerciseId: firstExerciseId,
          proposedExerciseId: firstExerciseId,
          changeType: 'locked',
        },
      ],
    },
    notes: 'Solid session',
  };

  const activeSession: WorkoutSession = {
    id: `session-active-${suffix}`,
    sourceRoutineId: routineId,
    status: 'in_progress',
    startedAt: '2027-01-01T11:00:00.000Z',
    completedAt: null,
    exercises: [
      {
        id: `se-active-${suffix}-1`,
        exerciseId: secondExerciseId,
        orderIndex: 0,
        notes: '',
        sets: [
          {
            id: `set-active-${suffix}-1`,
            sessionExerciseId: `se-active-${suffix}-1`,
            setIndex: 0,
            weightKg: 40,
            weightGrams: 40000,
            reps: 10,
            completed: false,
            completedAt: null,
            notes: '',
          },
        ],
      },
    ],
    totalVolumeKg: 0,
    dynamicismScore: null,
    shuffleMetadata: null,
    notes: 'In progress',
  };

  const retained: RetainedRoutineMetrics = {
    id: `retained-${suffix}`,
    deletedRoutineName: `Archived ${suffix.toUpperCase()}`,
    totalSessions: 4,
    totalVolumeKg: 1250.5,
    dynamicismScoreSumBps: 29000,
    dynamicismScoreCount: 4,
    bestE1rmByExercise: { [firstExerciseId]: 102.5 },
    periodStart: '2026-11-01T00:00:00.000Z',
    periodEnd: '2026-12-31T00:00:00.000Z',
    prunedAt: '2027-01-01T07:00:00.000Z',
  };

  return { routine, completedSession, activeSession, retained };
}

async function insertRetainedMetrics(
  executor: SqlExecutor,
  retained: RetainedRoutineMetrics,
): Promise<void> {
  await executor.run(
    `INSERT INTO retained_routine_metrics (
      id, deleted_routine_name, total_sessions, total_volume_grams,
      dynamicism_score_sum_bps, dynamicism_score_count, best_e1rm_by_exercise_json,
      period_start, period_end, pruned_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      retained.id,
      retained.deletedRoutineName,
      retained.totalSessions,
      Math.round(retained.totalVolumeKg * 1000),
      retained.dynamicismScoreSumBps,
      retained.dynamicismScoreCount,
      JSON.stringify(retained.bestE1rmByExercise),
      retained.periodStart,
      retained.periodEnd,
      retained.prunedAt,
    ],
  );
}

describe('BackupService', () => {
  const handles: SqliteTestHandle[] = [];

  async function setupSeededSqlite() {
    const handle = createInMemorySqlExecutor();
    handles.push(handle);
    await runMigrations(handle.executor);
    await seedCatalog(handle.executor);
    await seedStarterTemplates(handle.executor);

    const exercises = new SqliteExerciseRepository(handle.executor);
    const routines = new SqliteRoutineRepository(handle.executor);
    const sessions = new SqliteSessionRepository(handle.executor);
    const preferences = new SqlitePreferencesRepository(
      handle.executor,
      () => '2027-01-01T12:00:00.000Z',
    );
    const service = new BackupService({
      exercises,
      routines,
      sessions,
      preferences,
      executor: handle.executor,
      nowIso: () => '2027-01-01T12:00:00.000Z',
    });

    const catalog = await exercises.listAll();
    const firstId = catalog[0]?.id ?? '';
    const secondId = catalog[1]?.id ?? '';
    expect(firstId.length).toBeGreaterThan(0);
    expect(secondId.length).toBeGreaterThan(0);

    return {
      executor: handle.executor,
      exercises,
      routines,
      sessions,
      preferences,
      service,
      firstId,
      secondId,
      catalogCount: catalog.length,
      templateCount: (await routines.listStarterTemplates()).length,
    };
  }

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
  });

  it('round-trips SQLite export through replace_all while preserving catalog and starter templates', async () => {
    const ctx = await setupSeededSqlite();
    const fixture = makeFixture(ctx.firstId, ctx.secondId, 'a');
    const extra = makeFixture(ctx.firstId, ctx.secondId, 'extra');

    await ctx.preferences.updateAppPreferences({
      unitSystem: 'kg',
      defaultRestSeconds: 120,
      defaultShuffleIntensity: 'adventurous',
      referenceBodyweightKg: 82.5,
      onboardingCompleted: true,
      themeMode: 'light',
    });
    await ctx.routines.save(fixture.routine);
    await ctx.sessions.save(fixture.completedSession);
    await ctx.sessions.save(fixture.activeSession);
    await insertRetainedMetrics(ctx.executor, fixture.retained);

    const exported = await ctx.service.exportJson('2027-01-01T12:00:00.000Z');
    const preview = await ctx.service.dryRunImport(exported);
    expect(preview.ok).toBe(true);
    expect(preview.summary.routineCount).toBe(1);
    expect(preview.summary.sessionCount).toBe(2);
    expect(preview.summary.retainedMetricCount).toBe(1);

    // Mutate state heavily before replace_all.
    await ctx.preferences.updateAppPreferences({
      unitSystem: 'lb',
      defaultRestSeconds: 60,
      onboardingCompleted: false,
      themeMode: 'dark',
    });
    await ctx.routines.save(extra.routine);
    await ctx.sessions.save(extra.completedSession);
    await ctx.routines.delete(fixture.routine.id);
    await ctx.sessions.delete(fixture.completedSession.id);
    await ctx.executor.run('DELETE FROM retained_routine_metrics;');

    const result = await ctx.service.importJson(exported, 'replace_all');
    expect(result).toEqual({
      mode: 'replace_all',
      importedRoutines: 1,
      importedSessions: 2,
      importedRetainedMetrics: 1,
    });

    await expect(ctx.preferences.getAppPreferences()).resolves.toEqual({
      unitSystem: 'kg',
      defaultRestSeconds: 120,
      defaultShuffleIntensity: 'adventurous',
      referenceBodyweightKg: 82.5,
      onboardingCompleted: true,
      themeMode: 'light',
    });
    await expect(ctx.routines.listUserRoutines()).resolves.toEqual([fixture.routine]);
    await expect(ctx.sessions.listCompleted()).resolves.toEqual([fixture.completedSession]);
    await expect(ctx.sessions.getActiveSession()).resolves.toEqual(fixture.activeSession);
    await expect(ctx.sessions.listRetainedMetrics()).resolves.toEqual([fixture.retained]);
    await expect(ctx.exercises.listAll()).resolves.toHaveLength(ctx.catalogCount);
    await expect(ctx.routines.listStarterTemplates()).resolves.toHaveLength(ctx.templateCount);
  });

  it('applies merge idempotently while preserving extra existing user routines and sessions', async () => {
    const ctx = await setupSeededSqlite();
    const base = makeFixture(ctx.firstId, ctx.secondId, 'base');
    const extra = makeFixture(ctx.firstId, ctx.secondId, 'keep');

    await ctx.routines.save(base.routine);
    await ctx.sessions.save(base.completedSession);
    await insertRetainedMetrics(ctx.executor, base.retained);
    const backupJson = await ctx.service.exportJson('2027-01-01T12:00:00.000Z');

    await ctx.routines.save(extra.routine);
    await ctx.sessions.save(extra.completedSession);

    const first = await ctx.service.importJson(backupJson, 'merge');
    const second = await ctx.service.importJson(backupJson, 'merge');

    expect(first).toEqual({
      mode: 'merge',
      importedRoutines: 1,
      importedSessions: 1,
      importedRetainedMetrics: 1,
    });
    expect(second).toEqual(first);

    const userRoutineIds = (await ctx.routines.listUserRoutines()).map((r) => r.id).sort();
    expect(userRoutineIds).toEqual([base.routine.id, extra.routine.id].sort());
    const completedIds = (await ctx.sessions.listCompleted()).map((s) => s.id).sort();
    expect(completedIds).toEqual([base.completedSession.id, extra.completedSession.id].sort());
    await expect(ctx.sessions.listRetainedMetrics()).resolves.toEqual([base.retained]);
    await expect(ctx.routines.listStarterTemplates()).resolves.toHaveLength(ctx.templateCount);
  });

  it('rolls back cleanly inside withTransaction when a mid-import error occurs', async () => {
    const ctx = await setupSeededSqlite();
    const existing = makeFixture(ctx.firstId, ctx.secondId, 'existing');
    const incoming = makeFixture(ctx.firstId, ctx.secondId, 'incoming');

    await ctx.preferences.updateAppPreferences({
      unitSystem: 'kg',
      defaultRestSeconds: 105,
      themeMode: 'light',
      onboardingCompleted: true,
    });
    await ctx.routines.save(existing.routine);
    await ctx.sessions.save(existing.completedSession);
    await insertRetainedMetrics(ctx.executor, existing.retained);

    // Build incoming backup JSON on a separate clean in-memory service.
    const builder = new BackupService({
      exercises: ctx.exercises,
      routines: new InMemoryRoutineRepository(STARTER_TEMPLATES, [incoming.routine]),
      sessions: new InMemorySessionRepository([incoming.completedSession], [incoming.retained]),
      preferences: new InMemoryPreferencesRepository({ unitSystem: 'lb', defaultRestSeconds: 45 }),
    });
    const incomingJson = await builder.exportJson('2027-01-01T12:00:00.000Z');

    const wrapFaultyExecutor = (inner: SqlExecutor): SqlExecutor => ({
      exec: (sql) => inner.exec(sql),
      getAll: (sql, params) => inner.getAll(sql, params),
      async run(sql, params) {
        if (sql.includes('INSERT INTO logged_sets')) {
          throw new Error('Injected mid-import failure');
        }
        return inner.run(sql, params);
      },
      withTransaction: (fn) => inner.withTransaction((tx) => fn(wrapFaultyExecutor(tx))),
    });

    const faultyService = new BackupService({
      exercises: ctx.exercises,
      routines: ctx.routines,
      sessions: ctx.sessions,
      preferences: ctx.preferences,
      executor: wrapFaultyExecutor(ctx.executor),
      nowIso: () => '2027-01-01T12:00:00.000Z',
    });

    await expect(faultyService.importJson(incomingJson, 'replace_all')).rejects.toThrow(
      'Injected mid-import failure',
    );

    await expect(ctx.preferences.getAppPreferences()).resolves.toMatchObject({
      unitSystem: 'kg',
      defaultRestSeconds: 105,
      themeMode: 'light',
      onboardingCompleted: true,
    });
    await expect(ctx.routines.listUserRoutines()).resolves.toEqual([existing.routine]);
    await expect(ctx.sessions.listCompleted()).resolves.toEqual([existing.completedSession]);
    await expect(ctx.sessions.listRetainedMetrics()).resolves.toEqual([existing.retained]);
    await expect(ctx.exercises.listAll()).resolves.toHaveLength(ctx.catalogCount);
    await expect(ctx.routines.listStarterTemplates()).resolves.toHaveLength(ctx.templateCount);
  });

  it('supports exportJson, dryRunImport, and importJson on the InMemory container', async () => {
    const exercises = new InMemoryExerciseRepository();
    const catalog = await exercises.listAll();
    const fixture = makeFixture(catalog[0]?.id ?? '', catalog[1]?.id ?? '', 'mem');

    const source = new BackupService({
      exercises,
      routines: new InMemoryRoutineRepository(STARTER_TEMPLATES, [fixture.routine]),
      sessions: new InMemorySessionRepository(
        [fixture.completedSession, fixture.activeSession],
        [fixture.retained],
      ),
      preferences: new InMemoryPreferencesRepository({
        unitSystem: 'kg',
        defaultRestSeconds: 150,
        onboardingCompleted: true,
        themeMode: 'light',
      }),
    });

    const exported = await source.exportJson('2027-01-01T12:00:00.000Z');

    const targetRoutines = new InMemoryRoutineRepository(STARTER_TEMPLATES);
    const targetSessions = new InMemorySessionRepository();
    const targetPrefs = new InMemoryPreferencesRepository();
    const target = new BackupService({
      exercises,
      routines: targetRoutines,
      sessions: targetSessions,
      preferences: targetPrefs,
    });

    const dryRun = await target.dryRunImport(exported);
    expect(dryRun.ok).toBe(true);
    expect(dryRun.summary.routineCount).toBe(1);
    expect(dryRun.summary.sessionCount).toBe(2);
    expect(dryRun.summary.retainedMetricCount).toBe(1);

    const imported = await target.importJson(exported, 'replace_all');
    expect(imported).toEqual({
      mode: 'replace_all',
      importedRoutines: 1,
      importedSessions: 2,
      importedRetainedMetrics: 1,
    });

    await expect(targetPrefs.getAppPreferences()).resolves.toMatchObject({
      unitSystem: 'kg',
      defaultRestSeconds: 150,
      onboardingCompleted: true,
      themeMode: 'light',
    });
    await expect(targetRoutines.listUserRoutines()).resolves.toHaveLength(1);
    await expect(targetRoutines.listStarterTemplates()).resolves.toHaveLength(
      STARTER_TEMPLATES.length,
    );
    await expect(targetSessions.listCompleted()).resolves.toHaveLength(1);
    await expect(targetSessions.getActiveSession()).resolves.toMatchObject({
      id: fixture.activeSession.id,
    });
  });
});
