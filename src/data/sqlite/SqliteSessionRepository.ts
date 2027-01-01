// Driver-agnostic SQLite SessionRepository backed by SqlExecutor (NFR-PLAT-004).
// Persists normalized workout_sessions, session_exercises, and logged_sets rows (0001_initial)
// using integer grams for canonical mass, integer hundredths (bps) for Dynamicism scores,
// transactional atomic replacements, and deterministic cross-engine ordering (NFR-SAFE-002).

import {
  gramsToKg,
  kgToGrams,
  type DynamicismBreakdown,
  type LoggedSet,
  type RetainedRoutineMetrics,
  type SessionExercise,
  type SessionStatus,
  type SetSide,
  type ShuffleMetadata,
  type WorkoutSession,
} from '../../domain';
import type { SqlExecutor, SqlParam } from '../migrations/types';
import type { CompletedSessionsQuery, SessionRepository } from '../repositories';

type WorkoutSessionRow = {
  id: string;
  source_routine_id: string | null;
  status: SessionStatus;
  started_at: string;
  completed_at: string | null;
  total_volume_grams: number;
  dynamicism_score_bps: number | null;
  dynamicism_breakdown_json: string | null;
  shuffle_metadata_json: string | null;
  notes: string;
};

type SessionExerciseRow = {
  id: string;
  session_id: string;
  exercise_id: string;
  order_index: number;
  superset_group_id: string | null;
  notes: string;
};

type LoggedSetRow = {
  id: string;
  session_exercise_id: string;
  set_index: number;
  weight_grams: number;
  reps: number;
  rpe: number | null;
  rir: number | null;
  side: SetSide | null;
  completed: number;
  completed_at: string | null;
  notes: string;
};

type RetainedRoutineMetricsRow = {
  id: string;
  deleted_routine_name: string;
  total_sessions: number;
  total_volume_grams: number;
  dynamicism_score_sum_bps: number;
  dynamicism_score_count: number;
  best_e1rm_by_exercise_json: string;
  period_start: string;
  period_end: string;
  pruned_at: string;
};

const ID_QUERY_CHUNK_SIZE = 400;

const SELECT_SESSION_COLUMNS = `
  id, source_routine_id, status, started_at, completed_at, total_volume_grams,
  dynamicism_score_bps, dynamicism_breakdown_json, shuffle_metadata_json, notes
`.trim();

const SELECT_SESSION_EXERCISE_COLUMNS = `
  id, session_id, exercise_id, order_index, superset_group_id, notes
`.trim();

const SELECT_LOGGED_SET_COLUMNS = `
  id, session_exercise_id, set_index, weight_grams, reps, rpe, rir, side,
  completed, completed_at, notes
`.trim();

const SELECT_RETAINED_METRICS_COLUMNS = `
  id, deleted_routine_name, total_sessions, total_volume_grams,
  dynamicism_score_sum_bps, dynamicism_score_count, best_e1rm_by_exercise_json,
  period_start, period_end, pruned_at
`.trim();

const UPSERT_SESSION_SQL = `
INSERT INTO workout_sessions (
  id, source_routine_id, status, started_at, completed_at, total_volume_grams,
  dynamicism_score_bps, dynamicism_breakdown_json, shuffle_metadata_json, notes
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  source_routine_id = excluded.source_routine_id,
  status = excluded.status,
  started_at = excluded.started_at,
  completed_at = excluded.completed_at,
  total_volume_grams = excluded.total_volume_grams,
  dynamicism_score_bps = excluded.dynamicism_score_bps,
  dynamicism_breakdown_json = excluded.dynamicism_breakdown_json,
  shuffle_metadata_json = excluded.shuffle_metadata_json,
  notes = excluded.notes;
`.trim();

const DELETE_SESSION_SETS_SQL = `
DELETE FROM logged_sets
WHERE session_exercise_id IN (SELECT id FROM session_exercises WHERE session_id = ?);
`.trim();

const DELETE_SESSION_EXERCISES_SQL = 'DELETE FROM session_exercises WHERE session_id = ?;';

const INSERT_SESSION_EXERCISE_SQL = `
INSERT INTO session_exercises (
  id, session_id, exercise_id, order_index, superset_group_id, notes
) VALUES (?, ?, ?, ?, ?, ?);
`.trim();

const INSERT_LOGGED_SET_SQL = `
INSERT INTO logged_sets (
  id, session_exercise_id, set_index, weight_grams, reps, rpe, rir, side,
  completed, completed_at, notes
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
`.trim();

const DELETE_SESSION_SQL = 'DELETE FROM workout_sessions WHERE id = ?;';

/** Strict UTF-16 code-unit comparison for cross-engine determinism (NFR-SAFE-002). */
function asciiCompare(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function resolveWeightGrams(set: LoggedSet): number {
  if (set.weightGrams !== undefined) {
    if (!Number.isInteger(set.weightGrams) || set.weightGrams < 0) {
      throw new RangeError(
        `weightGrams must be a non-negative integer, received ${String(set.weightGrams)}`,
      );
    }
    return set.weightGrams;
  }
  return kgToGrams(set.weightKg);
}

function encodeScoreBps(score: number | null): number | null {
  if (score === null) {
    return null;
  }
  if (!Number.isFinite(score)) {
    throw new RangeError(`dynamicismScore must be finite or null, received ${String(score)}`);
  }
  const clamped = Math.min(100, Math.max(0, score));
  return Math.min(10000, Math.max(0, Math.round(clamped * 100)));
}

function decodeScoreBps(bps: number | null): number | null {
  return bps === null ? null : bps / 100;
}

function validateOptionalNonNegativeInt(value: number | undefined, label: string): void {
  if (value === undefined) {
    return;
  }
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative integer, received ${String(value)}`);
  }
}

function mapLoggedSetRow(row: LoggedSetRow): LoggedSet {
  return {
    id: row.id,
    sessionExerciseId: row.session_exercise_id,
    setIndex: row.set_index,
    weightKg: gramsToKg(row.weight_grams),
    weightGrams: row.weight_grams,
    reps: row.reps,
    ...(row.rpe !== null ? { rpe: row.rpe } : {}),
    ...(row.rir !== null ? { rir: row.rir } : {}),
    ...(row.side !== null ? { side: row.side } : {}),
    completed: row.completed === 1,
    completedAt: row.completed_at,
    notes: row.notes,
  };
}

function mapRetainedMetricsRow(row: RetainedRoutineMetricsRow): RetainedRoutineMetrics {
  return {
    id: row.id,
    deletedRoutineName: row.deleted_routine_name,
    totalSessions: row.total_sessions,
    totalVolumeKg: gramsToKg(row.total_volume_grams),
    dynamicismScoreSumBps: row.dynamicism_score_sum_bps,
    dynamicismScoreCount: row.dynamicism_score_count,
    bestE1rmByExercise: JSON.parse(row.best_e1rm_by_exercise_json) as Readonly<
      Record<string, number>
    >,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    prunedAt: row.pruned_at,
  };
}

function assembleSessions(
  sessionRows: readonly WorkoutSessionRow[],
  exerciseRows: readonly SessionExerciseRow[],
  setRows: readonly LoggedSetRow[],
): WorkoutSession[] {
  const setsByExerciseId = new Map<string, LoggedSet[]>();
  for (const row of setRows) {
    let list = setsByExerciseId.get(row.session_exercise_id);
    if (list === undefined) {
      list = [];
      setsByExerciseId.set(row.session_exercise_id, list);
    }
    list.push(mapLoggedSetRow(row));
  }

  for (const list of setsByExerciseId.values()) {
    list.sort((a, b) => {
      if (a.setIndex !== b.setIndex) {
        return a.setIndex - b.setIndex;
      }
      return asciiCompare(a.id, b.id);
    });
  }

  const exercisesBySessionId = new Map<string, SessionExercise[]>();
  for (const row of exerciseRows) {
    let list = exercisesBySessionId.get(row.session_id);
    if (list === undefined) {
      list = [];
      exercisesBySessionId.set(row.session_id, list);
    }
    list.push({
      id: row.id,
      exerciseId: row.exercise_id,
      orderIndex: row.order_index,
      sets: setsByExerciseId.get(row.id) ?? [],
      ...(row.superset_group_id !== null ? { supersetGroupId: row.superset_group_id } : {}),
      notes: row.notes,
    });
  }

  for (const list of exercisesBySessionId.values()) {
    list.sort((a, b) => {
      if (a.orderIndex !== b.orderIndex) {
        return a.orderIndex - b.orderIndex;
      }
      return asciiCompare(a.id, b.id);
    });
  }

  return sessionRows.map((row) => {
    const breakdown =
      row.dynamicism_breakdown_json !== null
        ? (JSON.parse(row.dynamicism_breakdown_json) as DynamicismBreakdown)
        : undefined;
    const shuffleMetadata =
      row.shuffle_metadata_json !== null
        ? (JSON.parse(row.shuffle_metadata_json) as ShuffleMetadata)
        : null;

    return {
      id: row.id,
      sourceRoutineId: row.source_routine_id,
      status: row.status,
      startedAt: row.started_at,
      completedAt: row.completed_at,
      exercises: exercisesBySessionId.get(row.id) ?? [],
      totalVolumeKg: gramsToKg(row.total_volume_grams),
      dynamicismScore: decodeScoreBps(row.dynamicism_score_bps),
      ...(breakdown !== undefined ? { dynamicismBreakdown: breakdown } : {}),
      shuffleMetadata,
      notes: row.notes,
    };
  });
}

/**
 * SQLite-backed implementation of SessionRepository operating over a driver-agnostic SqlExecutor.
 */
export class SqliteSessionRepository implements SessionRepository {
  private readonly executor: SqlExecutor;

  constructor(executor: SqlExecutor) {
    this.executor = executor;
  }

  private async loadChildrenForSessions(
    sessionRows: readonly WorkoutSessionRow[],
  ): Promise<WorkoutSession[]> {
    if (sessionRows.length === 0) {
      return [];
    }

    const sessionIds = sessionRows.map((row) => row.id);
    const exerciseRows: SessionExerciseRow[] = [];
    const setRows: LoggedSetRow[] = [];

    // Chunk bound-parameter lists to stay well below SQLite 3.36's 999 variable ceiling.
    for (let offset = 0; offset < sessionIds.length; offset += ID_QUERY_CHUNK_SIZE) {
      const chunk = sessionIds.slice(offset, offset + ID_QUERY_CHUNK_SIZE);
      const placeholders = chunk.map(() => '?').join(', ');

      const [chunkExercises, chunkSets] = await Promise.all([
        this.executor.getAll<SessionExerciseRow>(
          `SELECT ${SELECT_SESSION_EXERCISE_COLUMNS}
           FROM session_exercises
           WHERE session_id IN (${placeholders})
           ORDER BY session_id ASC, order_index ASC, id ASC;`,
          chunk,
        ),
        this.executor.getAll<LoggedSetRow>(
          `SELECT ${SELECT_LOGGED_SET_COLUMNS}
           FROM logged_sets
           WHERE session_exercise_id IN (
             SELECT id FROM session_exercises WHERE session_id IN (${placeholders})
           )
           ORDER BY session_exercise_id ASC, set_index ASC, id ASC;`,
          chunk,
        ),
      ]);

      exerciseRows.push(...chunkExercises);
      setRows.push(...chunkSets);
    }

    return assembleSessions(sessionRows, exerciseRows, setRows);
  }

  async getById(id: string): Promise<WorkoutSession | null> {
    const sessionRows = await this.executor.getAll<WorkoutSessionRow>(
      `SELECT ${SELECT_SESSION_COLUMNS} FROM workout_sessions WHERE id = ?;`,
      [id],
    );
    if (sessionRows.length === 0) {
      return null;
    }

    const assembled = await this.loadChildrenForSessions(sessionRows);
    return assembled[0] ?? null;
  }

  async getActiveSession(): Promise<WorkoutSession | null> {
    const sessionRows = await this.executor.getAll<WorkoutSessionRow>(
      `SELECT ${SELECT_SESSION_COLUMNS}
       FROM workout_sessions
       WHERE status = 'in_progress'
       ORDER BY started_at DESC, id DESC
       LIMIT 1;`,
    );
    if (sessionRows.length === 0) {
      return null;
    }

    const assembled = await this.loadChildrenForSessions(sessionRows);
    return assembled[0] ?? null;
  }

  async listCompleted(query?: CompletedSessionsQuery): Promise<readonly WorkoutSession[]> {
    validateOptionalNonNegativeInt(query?.limit, 'limit');
    validateOptionalNonNegativeInt(query?.offset, 'offset');

    if (query?.limit === 0) {
      return [];
    }

    const conditions: string[] = ["ws.status = 'completed'"];
    const params: SqlParam[] = [];

    if (query?.routineId !== undefined) {
      conditions.push('ws.source_routine_id = ?');
      params.push(query.routineId);
    }

    if (query?.exerciseId !== undefined) {
      conditions.push(
        `EXISTS (
          SELECT 1
          FROM session_exercises se
          WHERE se.session_id = ws.id AND se.exercise_id = ?
        )`,
      );
      params.push(query.exerciseId);
    }

    let paginationSql = '';
    if (query?.limit !== undefined && query?.offset !== undefined) {
      paginationSql = 'LIMIT ? OFFSET ?';
      params.push(query.limit, query.offset);
    } else if (query?.limit !== undefined) {
      paginationSql = 'LIMIT ?';
      params.push(query.limit);
    } else if (query?.offset !== undefined) {
      paginationSql = 'LIMIT -1 OFFSET ?';
      params.push(query.offset);
    }

    const sessionRows = await this.executor.getAll<WorkoutSessionRow>(
      `SELECT ${SELECT_SESSION_COLUMNS}
       FROM workout_sessions ws
       WHERE ${conditions.join(' AND ')}
       ORDER BY ws.completed_at DESC, ws.started_at DESC, ws.id DESC
       ${paginationSql};`.trim(),
      params,
    );

    return this.loadChildrenForSessions(sessionRows);
  }

  /**
   * Atomically upserts workout_sessions and replaces all session_exercises and logged_sets
   * rows inside a single SQLite transaction.
   */
  async save(session: WorkoutSession): Promise<void> {
    await this.executor.withTransaction(async (tx) => {
      const totalVolumeGrams = kgToGrams(session.totalVolumeKg);
      const dynamicismScoreBps = encodeScoreBps(session.dynamicismScore);
      const breakdownJson =
        session.dynamicismBreakdown !== undefined
          ? JSON.stringify(session.dynamicismBreakdown)
          : null;
      const shuffleMetadataJson =
        session.shuffleMetadata !== null ? JSON.stringify(session.shuffleMetadata) : null;

      await tx.run(UPSERT_SESSION_SQL, [
        session.id,
        session.sourceRoutineId,
        session.status,
        session.startedAt,
        session.completedAt,
        totalVolumeGrams,
        dynamicismScoreBps,
        breakdownJson,
        shuffleMetadataJson,
        session.notes,
      ]);

      // Explicitly remove sets before exercises so re-saves stay clean even if FK cascade is off.
      await tx.run(DELETE_SESSION_SETS_SQL, [session.id]);
      await tx.run(DELETE_SESSION_EXERCISES_SQL, [session.id]);

      for (const exercise of session.exercises) {
        await tx.run(INSERT_SESSION_EXERCISE_SQL, [
          exercise.id,
          session.id,
          exercise.exerciseId,
          exercise.orderIndex,
          exercise.supersetGroupId ?? null,
          exercise.notes,
        ]);

        for (const set of exercise.sets) {
          const weightGrams = resolveWeightGrams(set);
          await tx.run(INSERT_LOGGED_SET_SQL, [
            set.id,
            exercise.id,
            set.setIndex,
            weightGrams,
            set.reps,
            set.rpe ?? null,
            set.rir ?? null,
            set.side ?? null,
            set.completed ? 1 : 0,
            set.completedAt,
            set.notes,
          ]);
        }
      }
    });
  }

  /**
   * Deletes the workout_sessions row; ON DELETE CASCADE removes child session_exercises
   * and logged_sets rows when foreign keys are enabled.
   */
  async delete(id: string): Promise<void> {
    await this.executor.run(DELETE_SESSION_SQL, [id]);
  }

  async listRetainedMetrics(): Promise<readonly RetainedRoutineMetrics[]> {
    const rows = await this.executor.getAll<RetainedRoutineMetricsRow>(
      `SELECT ${SELECT_RETAINED_METRICS_COLUMNS}
       FROM retained_routine_metrics
       ORDER BY pruned_at DESC, id ASC;`,
    );
    return rows.map(mapRetainedMetricsRow);
  }
}
