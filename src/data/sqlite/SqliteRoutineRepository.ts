// Driver-agnostic SQLite RoutineRepository backed by SqlExecutor (NFR-PLAT-004).
// Persists normalized routines and routine_exercises rows (0001_initial) with transactional
// upserts, FK-safe deletion (ON DELETE SET NULL keeps completed sessions intact), and
// deterministic cross-engine ordering (NFR-SAFE-002).

import {
  cloneRoutineFromTemplate,
  duplicateRoutine,
  type ExperienceLevel,
  type Routine,
  type RoutineExercise,
  type Specialization,
  type TemplateMetadata,
} from '../../domain';
import type { SqlExecutor } from '../migrations/types';
import type { RoutineRepository, StarterTemplateFilter } from '../repositories';

type RoutineRow = {
  id: string;
  name: string;
  description: string;
  is_template: number;
  template_metadata_json: string | null;
  created_at: string;
  updated_at: string;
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

const SELECT_ROUTINE_COLUMNS = `
  id, name, description, is_template, template_metadata_json, created_at, updated_at
`.trim();

const SELECT_ROUTINE_ITEM_COLUMNS = `
  slot_id, routine_id, exercise_id, order_index, target_sets, rep_range_min, rep_range_max,
  rest_seconds, target_rpe, target_rir, superset_group_id, is_locked_by_default, notes
`.trim();

const UPSERT_ROUTINE_SQL = `
INSERT INTO routines (
  id, name, description, is_template, template_metadata_json, created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  name = excluded.name,
  description = excluded.description,
  is_template = excluded.is_template,
  template_metadata_json = excluded.template_metadata_json,
  created_at = excluded.created_at,
  updated_at = excluded.updated_at;
`.trim();

const DELETE_ROUTINE_ITEMS_SQL = 'DELETE FROM routine_exercises WHERE routine_id = ?;';

const INSERT_ROUTINE_ITEM_SQL = `
INSERT INTO routine_exercises (
  slot_id, routine_id, exercise_id, order_index, target_sets, rep_range_min, rep_range_max,
  rest_seconds, target_rpe, target_rir, superset_group_id, is_locked_by_default, notes
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
`.trim();

const DELETE_ROUTINE_SQL = 'DELETE FROM routines WHERE id = ?;';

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

function compareUserRoutines(a: Routine, b: Routine): number {
  const byUpdated = asciiCompare(b.updatedAt, a.updatedAt);
  if (byUpdated !== 0) {
    return byUpdated;
  }
  const byName = asciiCompare(a.name.toLowerCase(), b.name.toLowerCase());
  if (byName !== 0) {
    return byName;
  }
  return asciiCompare(a.id, b.id);
}

function compareStarterTemplates(a: Routine, b: Routine): number {
  const byGroup = asciiCompare(
    a.templateMetadata?.programGroupId ?? '',
    b.templateMetadata?.programGroupId ?? '',
  );
  if (byGroup !== 0) {
    return byGroup;
  }
  const byName = asciiCompare(a.name.toLowerCase(), b.name.toLowerCase());
  if (byName !== 0) {
    return byName;
  }
  return asciiCompare(a.id, b.id);
}

function matchesStarterTemplateFilter(routine: Routine, filter?: StarterTemplateFilter): boolean {
  if (filter === undefined) {
    return true;
  }
  const meta = routine.templateMetadata;
  if (meta === undefined) {
    return false;
  }
  if (filter.experienceLevel !== undefined && meta.experienceLevel !== filter.experienceLevel) {
    return false;
  }
  if (filter.specialization !== undefined && meta.specialization !== filter.specialization) {
    return false;
  }
  if (filter.sportTag !== undefined) {
    const normalizedFilter = filter.sportTag.trim().toLowerCase();
    if (
      normalizedFilter.length > 0 &&
      (meta.sportTag?.trim().toLowerCase() ?? '') !== normalizedFilter
    ) {
      return false;
    }
  }
  return true;
}

function parseTemplateMetadata(raw: string | null): TemplateMetadata | undefined {
  if (raw === null) {
    return undefined;
  }
  const parsed = JSON.parse(raw) as {
    experienceLevel: ExperienceLevel;
    specialization: Specialization;
    sportTag?: string | null;
    programGroupId?: string | null;
  };
  return {
    experienceLevel: parsed.experienceLevel,
    specialization: parsed.specialization,
    ...(parsed.sportTag !== undefined && parsed.sportTag !== null
      ? { sportTag: parsed.sportTag }
      : {}),
    ...(parsed.programGroupId !== undefined && parsed.programGroupId !== null
      ? { programGroupId: parsed.programGroupId }
      : {}),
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

function assembleRoutines(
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

  return routineRows.map((row) => {
    const metadata =
      row.is_template === 1 ? parseTemplateMetadata(row.template_metadata_json) : undefined;
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      items: itemsByRoutineId.get(row.id) ?? [],
      ...(metadata !== undefined ? { templateMetadata: metadata } : {}),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
}

function buildSlotIdFactory(newId: string): (index: number) => string {
  return (index: number): string => `${newId}-slot-${index}`;
}

/**
 * SQLite-backed implementation of RoutineRepository operating over a driver-agnostic SqlExecutor.
 */
export class SqliteRoutineRepository implements RoutineRepository {
  private readonly executor: SqlExecutor;

  constructor(executor: SqlExecutor) {
    this.executor = executor;
  }

  private async upsertRoutine(tx: SqlExecutor, routine: Routine): Promise<void> {
    const isTemplate = routine.templateMetadata !== undefined ? 1 : 0;
    const templateMetadataJson =
      routine.templateMetadata !== undefined ? JSON.stringify(routine.templateMetadata) : null;

    await tx.run(UPSERT_ROUTINE_SQL, [
      routine.id,
      routine.name,
      routine.description,
      isTemplate,
      templateMetadataJson,
      routine.createdAt,
      routine.updatedAt,
    ]);

    await tx.run(DELETE_ROUTINE_ITEMS_SQL, [routine.id]);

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

  async getById(id: string): Promise<Routine | null> {
    const [routineRows, itemRows] = await Promise.all([
      this.executor.getAll<RoutineRow>(
        `SELECT ${SELECT_ROUTINE_COLUMNS} FROM routines WHERE id = ?;`,
        [id],
      ),
      this.executor.getAll<RoutineExerciseRow>(
        `SELECT ${SELECT_ROUTINE_ITEM_COLUMNS}
         FROM routine_exercises
         WHERE routine_id = ?
         ORDER BY order_index ASC, slot_id ASC;`,
        [id],
      ),
    ]);

    if (routineRows.length === 0) {
      return null;
    }

    return assembleRoutines(routineRows, itemRows)[0] ?? null;
  }

  async listUserRoutines(): Promise<readonly Routine[]> {
    const [routineRows, itemRows] = await Promise.all([
      this.executor.getAll<RoutineRow>(
        `SELECT ${SELECT_ROUTINE_COLUMNS}
         FROM routines
         WHERE is_template = 0
         ORDER BY updated_at DESC, LOWER(name) ASC, id ASC;`,
      ),
      this.executor.getAll<RoutineExerciseRow>(
        `SELECT ${SELECT_ROUTINE_ITEM_COLUMNS}
         FROM routine_exercises
         WHERE routine_id IN (SELECT id FROM routines WHERE is_template = 0)
         ORDER BY routine_id ASC, order_index ASC, slot_id ASC;`,
      ),
    ]);

    const assembled = assembleRoutines(routineRows, itemRows);
    assembled.sort(compareUserRoutines);
    return assembled;
  }

  async listStarterTemplates(filter?: StarterTemplateFilter): Promise<readonly Routine[]> {
    const [routineRows, itemRows] = await Promise.all([
      this.executor.getAll<RoutineRow>(
        `SELECT ${SELECT_ROUTINE_COLUMNS}
         FROM routines
         WHERE is_template = 1
         ORDER BY LOWER(name) ASC, id ASC;`,
      ),
      this.executor.getAll<RoutineExerciseRow>(
        `SELECT ${SELECT_ROUTINE_ITEM_COLUMNS}
         FROM routine_exercises
         WHERE routine_id IN (SELECT id FROM routines WHERE is_template = 1)
         ORDER BY routine_id ASC, order_index ASC, slot_id ASC;`,
      ),
    ]);

    return assembleRoutines(routineRows, itemRows)
      .filter((routine) => matchesStarterTemplateFilter(routine, filter))
      .sort(compareStarterTemplates);
  }

  async save(routine: Routine): Promise<void> {
    await this.executor.withTransaction(async (tx) => {
      await this.upsertRoutine(tx, routine);
    });
  }

  /**
   * Creates a new user routine (is_template = 0) with fresh deterministic slot IDs.
   * Starter template sources (is_template = 1) keep their clean name with templateMetadata
   * stripped and locks reset; existing user routines append " (Copy)" and preserve user locks.
   */
  async duplicate(id: string, newId: string, nowIso: string): Promise<Routine> {
    return this.executor.withTransaction(async (tx) => {
      const [routineRows, itemRows] = await Promise.all([
        tx.getAll<RoutineRow>(`SELECT ${SELECT_ROUTINE_COLUMNS} FROM routines WHERE id = ?;`, [id]),
        tx.getAll<RoutineExerciseRow>(
          `SELECT ${SELECT_ROUTINE_ITEM_COLUMNS}
           FROM routine_exercises
           WHERE routine_id = ?
           ORDER BY order_index ASC, slot_id ASC;`,
          [id],
        ),
      ]);

      const sourceRow = routineRows[0];
      if (sourceRow === undefined) {
        throw new Error(`Routine not found: ${id}`);
      }

      const source = assembleRoutines([sourceRow], itemRows)[0];
      if (source === undefined) {
        throw new Error(`Routine not found: ${id}`);
      }

      const idFactory = buildSlotIdFactory(newId);
      const copy =
        sourceRow.is_template === 1
          ? cloneRoutineFromTemplate(source, newId, nowIso, undefined, idFactory)
          : duplicateRoutine(source, newId, nowIso, idFactory);

      await this.upsertRoutine(tx, copy);
      return copy;
    });
  }

  /**
   * Deletes the routine row and cascades its routine_exercises slots; workout_sessions
   * referencing it have source_routine_id set to NULL so completed history remains intact.
   */
  async delete(id: string): Promise<void> {
    await this.executor.run(DELETE_ROUTINE_SQL, [id]);
  }
}
