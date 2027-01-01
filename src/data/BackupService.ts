// Transport-agnostic transactional JSON backup service (FR-DAT-001, FR-DAT-002, NFR-PLAT-004).
// Uses SqlExecutor.withTransaction for 100% atomic SQLite imports with rollback on any error,
// and falls back cleanly to injected repositories for the InMemory Web container.

import {
  BACKUP_SCHEMA_VERSION,
  gramsToKg,
  kgToGrams,
  parseAndValidateBackup,
  REF_BODYWEIGHT_KG,
  serializeBackup,
  type BackupDryRunSummary,
  type BackupPayload,
  type BackupPreferencesDto,
  type DynamicismBreakdown,
  type LoggedSet,
  type RetainedRoutineMetrics,
  type Routine,
  type RoutineExercise,
  type SessionExercise,
  type SessionStatus,
  type SetSide,
  type ShuffleIntensity,
  type ShuffleMetadata,
  type UnitSystem,
  type WorkoutSession,
} from '../domain';
import type { SqlExecutor, SqlParam } from './migrations/types';
import type { ExerciseRepository, RoutineRepository, SessionRepository } from './repositories';
import {
  DEFAULT_APP_PREFERENCES,
  mergeAppPreferences,
  type AppPreferences,
  type ExtendedPreferencesRepository,
} from './sqlite/SqlitePreferencesRepository';

export type BackupImportMode = 'merge' | 'replace_all';

export interface BackupImportResult {
  readonly mode: BackupImportMode;
  readonly importedRoutines: number;
  readonly importedSessions: number;
  readonly importedRetainedMetrics: number;
}

export interface BackupServiceOptions {
  readonly exercises: ExerciseRepository;
  readonly routines: RoutineRepository;
  readonly sessions: SessionRepository;
  readonly preferences: ExtendedPreferencesRepository;
  readonly executor?: SqlExecutor;
  readonly nowIso?: () => string;
}

export interface BackupDryRunResult {
  readonly ok: boolean;
  readonly payload?: BackupPayload;
  readonly summary: BackupDryRunSummary;
}

type PreferencesRow = {
  unit_system: string;
  default_rest_seconds: number;
  default_shuffle_intensity: string;
  reference_bodyweight_grams: number;
  onboarding_completed: number;
  theme_mode: string;
};

type RoutineRow = {
  id: string;
  name: string;
  description: string;
  is_template: number;
  template_metadata_json: string | null;
  created_at: string;
  updated_at: string;
};

type RoutineIdRow = {
  id: string;
};

type RoutineExerciseRow = {
  slot_id: string;
  routine_id: string;
  exercise_id: string;
  order_index: number;
  target_sets: number;
  rep_range_min: number;
  rep_range_max: number;
  rest_seconds: number;
  target_rpe: number | null;
  target_rir: number | null;
  superset_group_id: string | null;
  is_locked_by_default: number;
  notes: string;
};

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

const SELECT_PREFERENCES_SQL = `
SELECT
  unit_system,
  default_rest_seconds,
  default_shuffle_intensity,
  reference_bodyweight_grams,
  onboarding_completed,
  theme_mode
FROM user_preferences
WHERE id = 1;
`.trim();

const UPSERT_PREFERENCES_SQL = `
INSERT INTO user_preferences (
  id,
  unit_system,
  default_rest_seconds,
  default_shuffle_intensity,
  reference_bodyweight_grams,
  onboarding_completed,
  theme_mode,
  updated_at
) VALUES (1, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  unit_system = excluded.unit_system,
  default_rest_seconds = excluded.default_rest_seconds,
  default_shuffle_intensity = excluded.default_shuffle_intensity,
  reference_bodyweight_grams = excluded.reference_bodyweight_grams,
  onboarding_completed = excluded.onboarding_completed,
  theme_mode = excluded.theme_mode,
  updated_at = excluded.updated_at;
`.trim();

const SELECT_USER_ROUTINES_SQL = `
SELECT id, name, description, is_template, template_metadata_json, created_at, updated_at
FROM routines
WHERE is_template = 0
ORDER BY id ASC;
`.trim();

const SELECT_USER_ROUTINE_ITEMS_SQL = `
SELECT
  slot_id, routine_id, exercise_id, order_index, target_sets, rep_range_min, rep_range_max,
  rest_seconds, target_rpe, target_rir, superset_group_id, is_locked_by_default, notes
FROM routine_exercises
WHERE routine_id IN (SELECT id FROM routines WHERE is_template = 0)
ORDER BY routine_id ASC, order_index ASC, slot_id ASC;
`.trim();

const SELECT_TEMPLATE_IDS_SQL = 'SELECT id FROM routines WHERE is_template = 1;';

const UPSERT_USER_ROUTINE_SQL = `
INSERT INTO routines (
  id, name, description, is_template, template_metadata_json, created_at, updated_at
) VALUES (?, ?, ?, 0, NULL, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  name = excluded.name,
  description = excluded.description,
  is_template = 0,
  template_metadata_json = NULL,
  created_at = excluded.created_at,
  updated_at = excluded.updated_at
WHERE routines.is_template = 0;
`.trim();

const DELETE_USER_ROUTINE_ITEMS_BY_ID_SQL = `
DELETE FROM routine_exercises
WHERE routine_id = ?
  AND routine_id IN (SELECT id FROM routines WHERE is_template = 0);
`.trim();

const INSERT_ROUTINE_ITEM_SQL = `
INSERT INTO routine_exercises (
  slot_id, routine_id, exercise_id, order_index, target_sets, rep_range_min, rep_range_max,
  rest_seconds, target_rpe, target_rir, superset_group_id, is_locked_by_default, notes
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
`.trim();

const SELECT_EXPORTABLE_SESSIONS_SQL = `
SELECT
  id, source_routine_id, status, started_at, completed_at, total_volume_grams,
  dynamicism_score_bps, dynamicism_breakdown_json, shuffle_metadata_json, notes
FROM workout_sessions
WHERE status IN ('completed', 'in_progress')
ORDER BY id ASC;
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

const SELECT_RETAINED_METRICS_SQL = `
SELECT
  id, deleted_routine_name, total_sessions, total_volume_grams,
  dynamicism_score_sum_bps, dynamicism_score_count, best_e1rm_by_exercise_json,
  period_start, period_end, pruned_at
FROM retained_routine_metrics
ORDER BY id ASC;
`.trim();

const UPSERT_RETAINED_METRICS_SQL = `
INSERT INTO retained_routine_metrics (
  id, deleted_routine_name, total_sessions, total_volume_grams,
  dynamicism_score_sum_bps, dynamicism_score_count, best_e1rm_by_exercise_json,
  period_start, period_end, pruned_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  deleted_routine_name = excluded.deleted_routine_name,
  total_sessions = excluded.total_sessions,
  total_volume_grams = excluded.total_volume_grams,
  dynamicism_score_sum_bps = excluded.dynamicism_score_sum_bps,
  dynamicism_score_count = excluded.dynamicism_score_count,
  best_e1rm_by_exercise_json = excluded.best_e1rm_by_exercise_json,
  period_start = excluded.period_start,
  period_end = excluded.period_end,
  pruned_at = excluded.pruned_at;
`.trim();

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

function mapPreferencesRow(row: PreferencesRow): AppPreferences {
  return {
    unitSystem: row.unit_system as UnitSystem,
    defaultRestSeconds: row.default_rest_seconds,
    defaultShuffleIntensity: row.default_shuffle_intensity as ShuffleIntensity,
    referenceBodyweightKg: row.reference_bodyweight_grams / 1000,
    onboardingCompleted: row.onboarding_completed === 1,
    themeMode: row.theme_mode as 'dark' | 'light',
  };
}

function toPreferencesPatch(prefs: BackupPreferencesDto): Partial<AppPreferences> {
  return {
    unitSystem: prefs.unitSystem,
    defaultRestSeconds: prefs.defaultRestSeconds,
    defaultShuffleIntensity: prefs.defaultShuffleIntensity,
    ...(prefs.referenceBodyweightKg !== undefined
      ? { referenceBodyweightKg: prefs.referenceBodyweightKg }
      : {}),
    ...(prefs.onboardingCompleted !== undefined
      ? { onboardingCompleted: prefs.onboardingCompleted }
      : {}),
    ...(prefs.themeMode !== undefined ? { themeMode: prefs.themeMode } : {}),
  };
}

function stripTemplateMetadata(routine: Routine): Routine {
  return {
    id: routine.id,
    name: routine.name,
    description: routine.description,
    items: routine.items,
    createdAt: routine.createdAt,
    updatedAt: routine.updatedAt,
  };
}

function mapRoutineItemRow(row: RoutineExerciseRow): RoutineExercise {
  return {
    slotId: row.slot_id,
    exerciseId: row.exercise_id,
    orderIndex: row.order_index,
    targetSets: row.target_sets,
    repRangeMin: row.rep_range_min,
    repRangeMax: row.rep_range_max,
    restSeconds: row.rest_seconds,
    ...(row.target_rpe !== null ? { targetRpe: row.target_rpe } : {}),
    ...(row.target_rir !== null ? { targetRir: row.target_rir } : {}),
    ...(row.superset_group_id !== null ? { supersetGroupId: row.superset_group_id } : {}),
    isLockedByDefault: row.is_locked_by_default === 1,
    notes: row.notes,
  };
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

function findTemplateCollisions(
  routines: readonly Routine[],
  templateIds: ReadonlySet<string>,
): string[] {
  const collisions: string[] = [];
  for (const routine of routines) {
    if (templateIds.has(routine.id)) {
      collisions.push(`Routine ID "${routine.id}" collides with a bundled starter template.`);
    }
  }
  return collisions;
}

function assembleUserRoutines(
  routineRows: readonly RoutineRow[],
  itemRows: readonly RoutineExerciseRow[],
): Routine[] {
  const itemsByRoutineId = new Map<string, RoutineExercise[]>();
  for (const row of itemRows) {
    let list = itemsByRoutineId.get(row.routine_id);
    if (list === undefined) {
      list = [];
      itemsByRoutineId.set(row.routine_id, list);
    }
    list.push(mapRoutineItemRow(row));
  }

  for (const list of itemsByRoutineId.values()) {
    list.sort((a, b) => {
      if (a.orderIndex !== b.orderIndex) {
        return a.orderIndex - b.orderIndex;
      }
      return asciiCompare(a.slotId, b.slotId);
    });
  }

  return routineRows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    items: itemsByRoutineId.get(row.id) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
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
      dynamicismScore: row.dynamicism_score_bps === null ? null : row.dynamicism_score_bps / 100,
      ...(breakdown !== undefined ? { dynamicismBreakdown: breakdown } : {}),
      shuffleMetadata,
      notes: row.notes,
    };
  });
}

async function readSqliteSessions(executor: SqlExecutor): Promise<WorkoutSession[]> {
  const sessionRows = await executor.getAll<WorkoutSessionRow>(SELECT_EXPORTABLE_SESSIONS_SQL);
  if (sessionRows.length === 0) {
    return [];
  }

  const sessionIds = sessionRows.map((row) => row.id);
  const exerciseRows: SessionExerciseRow[] = [];
  const setRows: LoggedSetRow[] = [];

  for (let offset = 0; offset < sessionIds.length; offset += ID_QUERY_CHUNK_SIZE) {
    const chunk: SqlParam[] = sessionIds.slice(offset, offset + ID_QUERY_CHUNK_SIZE);
    const placeholders = chunk.map(() => '?').join(', ');

    const [chunkExercises, chunkSets] = await Promise.all([
      executor.getAll<SessionExerciseRow>(
        `SELECT id, session_id, exercise_id, order_index, superset_group_id, notes
         FROM session_exercises
         WHERE session_id IN (${placeholders})
         ORDER BY session_id ASC, order_index ASC, id ASC;`,
        chunk,
      ),
      executor.getAll<LoggedSetRow>(
        `SELECT
           id, session_exercise_id, set_index, weight_grams, reps, rpe, rir, side,
           completed, completed_at, notes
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

/**
 * Exports, dry-run validates, and imports versioned JSON backups atomically.
 * When `executor` is supplied, every SQLite write executes inside a single `withTransaction`.
 */
export class BackupService {
  private readonly exercises: ExerciseRepository;
  private readonly routines: RoutineRepository;
  private readonly sessions: SessionRepository;
  private readonly preferences: ExtendedPreferencesRepository;
  private readonly executor: SqlExecutor | undefined;
  private readonly nowIso: () => string;

  // Tracks retained metrics imported in the InMemory fallback because SessionRepository is read-only for retained metrics.
  private readonly memoryRetainedMetrics = new Map<string, RetainedRoutineMetrics>();
  private memoryRetainedMetricsReplaced = false;

  constructor(options: BackupServiceOptions) {
    this.exercises = options.exercises;
    this.routines = options.routines;
    this.sessions = options.sessions;
    this.preferences = options.preferences;
    this.executor = options.executor;
    this.nowIso = options.nowIso ?? (() => new Date().toISOString());
  }

  async exportJson(nowIso?: string): Promise<string> {
    const exportedAt = nowIso ?? this.nowIso();

    if (this.executor !== undefined) {
      const [prefRows, routineRows, itemRows, sessions, retainedRows] = await Promise.all([
        this.executor.getAll<PreferencesRow>(SELECT_PREFERENCES_SQL),
        this.executor.getAll<RoutineRow>(SELECT_USER_ROUTINES_SQL),
        this.executor.getAll<RoutineExerciseRow>(SELECT_USER_ROUTINE_ITEMS_SQL),
        readSqliteSessions(this.executor),
        this.executor.getAll<RetainedRoutineMetricsRow>(SELECT_RETAINED_METRICS_SQL),
      ]);

      const preferences =
        prefRows[0] === undefined ? { ...DEFAULT_APP_PREFERENCES } : mapPreferencesRow(prefRows[0]);
      const routines = assembleUserRoutines(routineRows, itemRows);
      const retainedMetrics = retainedRows.map(mapRetainedMetricsRow);

      return serializeBackup({
        schemaVersion: BACKUP_SCHEMA_VERSION,
        exportedAt,
        preferences,
        routines,
        sessions,
        retainedMetrics,
      });
    }

    const [preferences, rawRoutines, completedSessions, activeSession, baseRetainedMetrics] =
      await Promise.all([
        this.preferences.getAppPreferences(),
        this.routines.listUserRoutines(),
        this.sessions.listCompleted(),
        this.sessions.getActiveSession(),
        this.sessions.listRetainedMetrics(),
      ]);

    const routines = [...rawRoutines]
      .sort((a, b) => asciiCompare(a.id, b.id))
      .map(stripTemplateMetadata);

    const sessionsById = new Map<string, WorkoutSession>();
    for (const session of completedSessions) {
      sessionsById.set(session.id, session);
    }
    if (activeSession !== null) {
      sessionsById.set(activeSession.id, activeSession);
    }
    const sessions = Array.from(sessionsById.values()).sort((a, b) => asciiCompare(a.id, b.id));

    const retainedById = new Map<string, RetainedRoutineMetrics>();
    if (!this.memoryRetainedMetricsReplaced) {
      for (const metrics of baseRetainedMetrics) {
        retainedById.set(metrics.id, metrics);
      }
    }
    for (const [id, metrics] of this.memoryRetainedMetrics.entries()) {
      retainedById.set(id, metrics);
    }
    const retainedMetrics = Array.from(retainedById.values()).sort((a, b) =>
      asciiCompare(a.id, b.id),
    );

    return serializeBackup({
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt,
      preferences,
      routines,
      sessions,
      retainedMetrics,
    });
  }

  async dryRunImport(rawJson: string): Promise<BackupDryRunResult> {
    const allExercises = await this.exercises.listAll();
    const validExerciseIds = new Set(allExercises.map((exercise) => exercise.id));
    const parsed = parseAndValidateBackup(rawJson, validExerciseIds);

    if (!parsed.ok) {
      return { ok: false, summary: parsed.summary };
    }

    const templateIds = await this.loadStarterTemplateIds();
    const collisions = findTemplateCollisions(parsed.payload.routines, templateIds);
    if (collisions.length > 0) {
      return {
        ok: false,
        summary: {
          ...parsed.summary,
          valid: false,
          errors: [...parsed.summary.errors, ...collisions],
        },
      };
    }

    return {
      ok: true,
      payload: parsed.payload,
      summary: parsed.summary,
    };
  }

  async importJson(rawJson: string, mode: BackupImportMode): Promise<BackupImportResult> {
    const validation = await this.dryRunImport(rawJson);
    if (!validation.ok || validation.payload === undefined) {
      const reason =
        validation.summary.errors.length > 0
          ? validation.summary.errors.join('; ')
          : 'Backup validation failed.';
      throw new Error(`Cannot import invalid backup: ${reason}`);
    }

    const payload = validation.payload;

    if (this.executor !== undefined) {
      return this.importWithSqlite(this.executor, payload, mode);
    }

    return this.importWithRepositories(payload, mode);
  }

  private async loadStarterTemplateIds(): Promise<Set<string>> {
    if (this.executor !== undefined) {
      const rows = await this.executor.getAll<RoutineIdRow>(SELECT_TEMPLATE_IDS_SQL);
      return new Set(rows.map((row) => row.id));
    }
    const templates = await this.routines.listStarterTemplates();
    return new Set(templates.map((template) => template.id));
  }

  private async importWithSqlite(
    executor: SqlExecutor,
    payload: BackupPayload,
    mode: BackupImportMode,
  ): Promise<BackupImportResult> {
    const updatedAt = this.nowIso();

    return executor.withTransaction(async (tx) => {
      const templateRows = await tx.getAll<RoutineIdRow>(SELECT_TEMPLATE_IDS_SQL);
      const templateIds = new Set(templateRows.map((row) => row.id));
      const collisions = findTemplateCollisions(payload.routines, templateIds);
      if (collisions.length > 0) {
        throw new Error(`Cannot import backup: ${collisions.join('; ')}`);
      }

      const existingPrefRows = await tx.getAll<PreferencesRow>(SELECT_PREFERENCES_SQL);
      const basePrefs =
        existingPrefRows[0] === undefined
          ? DEFAULT_APP_PREFERENCES
          : mapPreferencesRow(existingPrefRows[0]);
      const nextPrefs = mergeAppPreferences(basePrefs, toPreferencesPatch(payload.preferences));
      const bodyweightGrams = kgToGrams(nextPrefs.referenceBodyweightKg ?? REF_BODYWEIGHT_KG);

      if (mode === 'replace_all') {
        // Delete child rows before parents so replace_all stays FK-safe regardless of PRAGMA state.
        // Never touch exercises, schema_migrations, or routines where is_template = 1.
        await tx.run('DELETE FROM logged_sets;');
        await tx.run('DELETE FROM session_exercises;');
        await tx.run('DELETE FROM workout_sessions;');
        await tx.run('DELETE FROM retained_routine_metrics;');
        await tx.run(
          'DELETE FROM routine_exercises WHERE routine_id IN (SELECT id FROM routines WHERE is_template = 0);',
        );
        await tx.run('DELETE FROM routines WHERE is_template = 0;');
      }

      await tx.run(UPSERT_PREFERENCES_SQL, [
        nextPrefs.unitSystem,
        nextPrefs.defaultRestSeconds,
        nextPrefs.defaultShuffleIntensity,
        bodyweightGrams,
        nextPrefs.onboardingCompleted ? 1 : 0,
        nextPrefs.themeMode,
        updatedAt,
      ]);

      for (const routine of payload.routines) {
        await tx.run(UPSERT_USER_ROUTINE_SQL, [
          routine.id,
          routine.name,
          routine.description,
          routine.createdAt,
          routine.updatedAt,
        ]);

        await tx.run(DELETE_USER_ROUTINE_ITEMS_BY_ID_SQL, [routine.id]);

        for (const item of routine.items) {
          await tx.run(INSERT_ROUTINE_ITEM_SQL, [
            item.slotId,
            routine.id,
            item.exerciseId,
            item.orderIndex,
            item.targetSets,
            item.repRangeMin,
            item.repRangeMax,
            item.restSeconds,
            item.targetRpe ?? null,
            item.targetRir ?? null,
            item.supersetGroupId ?? null,
            item.isLockedByDefault ? 1 : 0,
            item.notes,
          ]);
        }
      }

      for (const session of payload.sessions) {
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
            await tx.run(INSERT_LOGGED_SET_SQL, [
              set.id,
              exercise.id,
              set.setIndex,
              resolveWeightGrams(set),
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
      }

      for (const metrics of payload.retainedMetrics) {
        await tx.run(UPSERT_RETAINED_METRICS_SQL, [
          metrics.id,
          metrics.deletedRoutineName,
          metrics.totalSessions,
          kgToGrams(metrics.totalVolumeKg),
          metrics.dynamicismScoreSumBps,
          metrics.dynamicismScoreCount,
          JSON.stringify(metrics.bestE1rmByExercise),
          metrics.periodStart,
          metrics.periodEnd,
          metrics.prunedAt,
        ]);
      }

      return {
        mode,
        importedRoutines: payload.routines.length,
        importedSessions: payload.sessions.length,
        importedRetainedMetrics: payload.retainedMetrics.length,
      };
    });
  }

  private async importWithRepositories(
    payload: BackupPayload,
    mode: BackupImportMode,
  ): Promise<BackupImportResult> {
    const templates = await this.routines.listStarterTemplates();
    const templateIds = new Set(templates.map((template) => template.id));
    const collisions = findTemplateCollisions(payload.routines, templateIds);
    if (collisions.length > 0) {
      throw new Error(`Cannot import backup: ${collisions.join('; ')}`);
    }

    if (mode === 'replace_all') {
      const [existingRoutines, completedSessions, activeSession] = await Promise.all([
        this.routines.listUserRoutines(),
        this.sessions.listCompleted(),
        this.sessions.getActiveSession(),
      ]);

      for (const routine of existingRoutines) {
        await this.routines.delete(routine.id);
      }

      const sessionIds = new Set<string>(completedSessions.map((session) => session.id));
      if (activeSession !== null) {
        sessionIds.add(activeSession.id);
      }
      for (const sessionId of sessionIds) {
        await this.sessions.delete(sessionId);
      }

      this.memoryRetainedMetrics.clear();
      this.memoryRetainedMetricsReplaced = true;
    }

    await this.preferences.updateAppPreferences(toPreferencesPatch(payload.preferences));

    for (const routine of payload.routines) {
      await this.routines.save(stripTemplateMetadata(routine));
    }

    for (const session of payload.sessions) {
      await this.sessions.save(session);
    }

    for (const metrics of payload.retainedMetrics) {
      this.memoryRetainedMetrics.set(metrics.id, metrics);
    }

    return {
      mode,
      importedRoutines: payload.routines.length,
      importedSessions: payload.sessions.length,
      importedRetainedMetrics: payload.retainedMetrics.length,
    };
  }
}
