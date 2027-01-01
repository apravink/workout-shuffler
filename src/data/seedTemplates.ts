// Idempotent transactional starter-template seeder over SqlExecutor.withTransaction (FR-RTN-001).
// Upserts bundled templates with is_template = 1, replaces their routine_exercises cleanly,
// and never modifies or deletes user routines (is_template = 0).

import type { Routine } from '../domain';
import type { SqlExecutor } from './migrations/types';
import starterTemplatesP0Json from './starterTemplates.p0.json';

export const STARTER_TEMPLATES = starterTemplatesP0Json as unknown as readonly Routine[];

export interface SeedTemplatesResult {
  readonly insertedCount: number;
  readonly updatedCount: number;
  readonly totalTemplates: number;
}

type ExistingRoutineRow = {
  id: string;
  is_template: number;
};

type CountRow = {
  count: number;
};

const UPSERT_TEMPLATE_SQL = `
INSERT INTO routines (
  id, name, description, is_template, template_metadata_json, created_at, updated_at
) VALUES (?, ?, ?, 1, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  name = excluded.name,
  description = excluded.description,
  template_metadata_json = excluded.template_metadata_json,
  updated_at = excluded.updated_at
WHERE routines.is_template = 1;
`.trim();

const DELETE_ROUTINE_EXERCISES_SQL = 'DELETE FROM routine_exercises WHERE routine_id = ?;';
const INSERT_ROUTINE_EXERCISE_SQL = `
INSERT INTO routine_exercises (
  slot_id, routine_id, exercise_id, order_index,
  target_sets, rep_range_min, rep_range_max, rest_seconds,
  target_rpe, target_rir, superset_group_id, is_locked_by_default, notes
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
`.trim();

function validateTemplatesForSeed(
  templates: readonly Routine[],
  requireTemplateMetadata: boolean,
): void {
  const seenTemplateIds = new Set<string>();
  const seenSlotIds = new Set<string>();
  const errors: string[] = [];

  for (const template of templates) {
    if (!template.id || seenTemplateIds.has(template.id)) {
      errors.push(`invalid or duplicate template id: ${template.id || '<empty>'}`);
    }
    seenTemplateIds.add(template.id);

    if (template.name.trim().length === 0) {
      errors.push(`${template.id}: name must be non-empty`);
    }

    if (requireTemplateMetadata && !template.templateMetadata) {
      errors.push(`${template.id}: templateMetadata is required for bundled starter templates`);
    }

    template.items.forEach((item, index) => {
      if (!item.slotId || seenSlotIds.has(item.slotId)) {
        errors.push(`${template.id}: invalid or duplicate slotId ${item.slotId || '<empty>'}`);
      }
      seenSlotIds.add(item.slotId);

      if (!item.exerciseId) {
        errors.push(`${template.id}[${index}]: exerciseId is required`);
      }
      if (item.orderIndex !== index) {
        errors.push(
          `${template.id}[${index}]: orderIndex ${item.orderIndex} must equal contiguous index ${index}`,
        );
      }
      if (!Number.isInteger(item.targetSets) || item.targetSets < 1 || item.targetSets > 20) {
        errors.push(`${template.id}[${index}]: targetSets ${item.targetSets} out of 1..20`);
      }
      if (!Number.isInteger(item.repRangeMin) || item.repRangeMin < 1 || item.repRangeMin > 100) {
        errors.push(`${template.id}[${index}]: repRangeMin ${item.repRangeMin} out of 1..100`);
      }
      if (
        !Number.isInteger(item.repRangeMax) ||
        item.repRangeMax < item.repRangeMin ||
        item.repRangeMax > 100
      ) {
        errors.push(
          `${template.id}[${index}]: repRangeMax ${item.repRangeMax} must be in ${item.repRangeMin}..100`,
        );
      }
      if (!Number.isInteger(item.restSeconds) || item.restSeconds < 0 || item.restSeconds > 600) {
        errors.push(`${template.id}[${index}]: restSeconds ${item.restSeconds} out of 0..600`);
      }
      if (
        item.targetRpe !== undefined &&
        (!Number.isFinite(item.targetRpe) || item.targetRpe < 1 || item.targetRpe > 10)
      ) {
        errors.push(`${template.id}[${index}]: targetRpe ${item.targetRpe} out of 1..10`);
      }
      if (
        item.targetRir !== undefined &&
        (!Number.isInteger(item.targetRir) || item.targetRir < 0 || item.targetRir > 5)
      ) {
        errors.push(`${template.id}[${index}]: targetRir ${item.targetRir} out of 0..5`);
      }
    });
  }

  if (errors.length > 0) {
    throw new Error(
      `Starter template validation failed (${errors.length} error(s)): ${errors.slice(0, 10).join('; ')}`,
    );
  }
}

/**
 * Validates and idempotently seeds starter routine templates into SQLite (`is_template = 1`).
 * Existing user routines (`is_template = 0`) are never overwritten or deleted.
 */
export async function seedStarterTemplates(
  executor: SqlExecutor,
  templates?: readonly Routine[],
): Promise<SeedTemplatesResult> {
  const isDefaultTemplates = templates === undefined;
  const targetTemplates = templates ?? STARTER_TEMPLATES;

  validateTemplatesForSeed(targetTemplates, isDefaultTemplates);

  return executor.withTransaction(async (tx) => {
    const existingRows = await tx.getAll<ExistingRoutineRow>(
      'SELECT id, is_template FROM routines;',
    );
    const existingUserIds = new Set<string>();
    const existingTemplateIds = new Set<string>();
    for (const row of existingRows) {
      if (row.is_template === 0) {
        existingUserIds.add(row.id);
      } else {
        existingTemplateIds.add(row.id);
      }
    }

    let insertedCount = 0;
    let updatedCount = 0;

    for (const template of targetTemplates) {
      if (existingUserIds.has(template.id)) {
        continue;
      }

      await tx.run(UPSERT_TEMPLATE_SQL, [
        template.id,
        template.name,
        template.description,
        template.templateMetadata ? JSON.stringify(template.templateMetadata) : null,
        template.createdAt,
        template.updatedAt,
      ]);

      if (existingTemplateIds.has(template.id)) {
        updatedCount += 1;
      } else {
        insertedCount += 1;
      }

      await tx.run(DELETE_ROUTINE_EXERCISES_SQL, [template.id]);
      for (const item of template.items) {
        await tx.run(INSERT_ROUTINE_EXERCISE_SQL, [
          item.slotId,
          template.id,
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

    const countRows = await tx.getAll<CountRow>(
      'SELECT COUNT(*) AS count FROM routines WHERE is_template = 1;',
    );
    const totalTemplates = countRows[0]?.count ?? 0;

    return {
      insertedCount,
      updatedCount,
      totalTemplates,
    };
  });
}
