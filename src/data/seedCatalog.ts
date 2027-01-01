// Idempotent two-pass FK-safe catalog seeder over SqlExecutor.withTransaction (NFR-REL-002).
// Validates catalog integrity before opening any transaction, preserves existing is_custom = 1
// rows and routine/session FK links, and never deletes exercise rows.

import {
  validateCatalogIntegrity,
  type Exercise,
  type LoggingUnit,
  type MediaFormat,
} from '../domain';
import catalogP0Json from './catalog.p0.json';
import type { SqlExecutor } from './migrations/types';

const DEFAULT_CATALOG_P0 = catalogP0Json as unknown as readonly Exercise[];

export interface SeedCatalogOptions {
  readonly minPerPattern?: number;
  readonly minMediaFrames?: number;
  readonly requiredMediaFormat?: MediaFormat;
}

export interface SeedCatalogResult {
  readonly insertedCount: number;
  readonly updatedCount: number;
  readonly totalBundled: number;
}

type ExistingExerciseRow = {
  id: string;
  is_custom: number;
};

type CountRow = {
  count: number;
};

const UPSERT_EXERCISE_SQL = `
INSERT INTO exercises (
  id, name, aliases_json, primary_muscles_json, secondary_muscles_json,
  movement_pattern, equipment, mechanics, laterality, load_type,
  logging_unit, equivalence_factors_json, is_bundled, is_custom
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  name = excluded.name,
  aliases_json = excluded.aliases_json,
  primary_muscles_json = excluded.primary_muscles_json,
  secondary_muscles_json = excluded.secondary_muscles_json,
  movement_pattern = excluded.movement_pattern,
  equipment = excluded.equipment,
  mechanics = excluded.mechanics,
  laterality = excluded.laterality,
  load_type = excluded.load_type,
  logging_unit = excluded.logging_unit,
  equivalence_factors_json = excluded.equivalence_factors_json,
  is_bundled = excluded.is_bundled
WHERE exercises.is_custom = 0;
`.trim();

const DELETE_MEDIA_FRAMES_SQL = 'DELETE FROM exercise_media_frames WHERE exercise_id = ?;';
const INSERT_MEDIA_FRAME_SQL = `
INSERT INTO exercise_media_frames (exercise_id, frame_index, uri, format, width, height)
VALUES (?, ?, ?, ?, ?, ?);
`.trim();

const DELETE_SUBSTITUTION_EDGES_SQL =
  'DELETE FROM exercise_substitution_edges WHERE source_exercise_id = ?;';
const INSERT_SUBSTITUTION_EDGE_SQL = `
INSERT INTO exercise_substitution_edges (
  source_exercise_id, target_exercise_id, similarity_score, relationship
) VALUES (?, ?, ?, ?);
`.trim();

/**
 * Validates and atomically seeds an exercise catalog into SQLite in two FK-safe passes:
 * Pass 1 upserts exercises and replaces their media frames;
 * Pass 2 replaces outbound substitution edges once all target IDs exist.
 */
export async function seedCatalog(
  executor: SqlExecutor,
  exercises?: readonly Exercise[],
  options?: SeedCatalogOptions,
): Promise<SeedCatalogResult> {
  const isDefaultCatalog = exercises === undefined;
  const targetExercises = exercises ?? DEFAULT_CATALOG_P0;

  const validation = validateCatalogIntegrity(targetExercises, {
    minPerPattern: options?.minPerPattern ?? (isDefaultCatalog ? 5 : 0),
    minMediaFrames: options?.minMediaFrames ?? 2,
    requiredMediaFormat: options?.requiredMediaFormat ?? (isDefaultCatalog ? 'svg' : undefined),
  });

  if (!validation.valid) {
    const summary = validation.errors
      .slice(0, 10)
      .map((err) => `${err.code} (${err.exerciseId ?? 'catalog'}: ${err.message})`)
      .join('; ');
    throw new Error(`Catalog validation failed (${validation.errors.length} error(s)): ${summary}`);
  }

  return executor.withTransaction(async (tx) => {
    const existingRows = await tx.getAll<ExistingExerciseRow>(
      'SELECT id, is_custom FROM exercises;',
    );
    const existingCustomIds = new Set<string>();
    const existingNonCustomIds = new Set<string>();
    for (const row of existingRows) {
      if (row.is_custom === 1) {
        existingCustomIds.add(row.id);
      } else {
        existingNonCustomIds.add(row.id);
      }
    }

    let insertedCount = 0;
    let updatedCount = 0;

    // Pass 1: upsert exercises + media frames so every target FK ID exists before Pass 2.
    for (const exercise of targetExercises) {
      if (existingCustomIds.has(exercise.id)) {
        continue;
      }

      const loggingUnit: LoggingUnit = exercise.equivalenceFactors.loggingUnit ?? 'reps';
      const normalizedFactors = {
        ...exercise.equivalenceFactors,
        loggingUnit,
      };

      await tx.run(UPSERT_EXERCISE_SQL, [
        exercise.id,
        exercise.name,
        JSON.stringify(exercise.aliases),
        JSON.stringify(exercise.primaryMuscles),
        JSON.stringify(exercise.secondaryMuscles),
        exercise.movementPattern,
        exercise.equipment,
        exercise.mechanics,
        exercise.laterality,
        exercise.loadType,
        loggingUnit,
        JSON.stringify(normalizedFactors),
        exercise.isBundled ? 1 : 0,
        exercise.isCustom === true ? 1 : 0,
      ]);

      if (existingNonCustomIds.has(exercise.id)) {
        updatedCount += 1;
      } else {
        insertedCount += 1;
      }

      await tx.run(DELETE_MEDIA_FRAMES_SQL, [exercise.id]);
      for (const frame of exercise.mediaFrames) {
        await tx.run(INSERT_MEDIA_FRAME_SQL, [
          exercise.id,
          frame.frameIndex,
          frame.uri,
          frame.format,
          frame.width ?? null,
          frame.height ?? null,
        ]);
      }
    }

    // Pass 2: replace outbound substitution edges once all exercise IDs exist.
    for (const exercise of targetExercises) {
      if (existingCustomIds.has(exercise.id)) {
        continue;
      }

      await tx.run(DELETE_SUBSTITUTION_EDGES_SQL, [exercise.id]);
      for (const edge of exercise.substitutionEdges) {
        await tx.run(INSERT_SUBSTITUTION_EDGE_SQL, [
          exercise.id,
          edge.targetExerciseId,
          edge.similarityScore,
          edge.relationship,
        ]);
      }
    }

    const countRows = await tx.getAll<CountRow>(
      'SELECT COUNT(*) AS count FROM exercises WHERE is_bundled = 1;',
    );
    const totalBundled = countRows[0]?.count ?? 0;

    return {
      insertedCount,
      updatedCount,
      totalBundled,
    };
  });
}
