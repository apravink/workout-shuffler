// Driver-agnostic SQLite ExerciseRepository backed by SqlExecutor (NFR-PLAT-004).
// Reads normalized v1 tables (0001_initial) with deterministic ordering and delegates
// search/ranking to pure-TS searchExercises for exact parity with InMemoryExerciseRepository.

import {
  searchExercises,
  type EquivalenceFactors,
  type Exercise,
  type Laterality,
  type LoadType,
  type LoggingUnit,
  type Mechanics,
  type MediaFormat,
  type MediaFrame,
  type MovementPattern,
  type SubstitutionEdge,
  type SubstitutionRelationship,
} from '../../domain';
import type { SqlExecutor } from '../migrations/types';
import type { ExerciseRepository, ExerciseSearchQuery } from '../repositories';

const SQL_IN_CHUNK_SIZE = 500;

type ExerciseRow = {
  id: string;
  name: string;
  aliases_json: string;
  primary_muscles_json: string;
  secondary_muscles_json: string;
  movement_pattern: string;
  equipment: string;
  mechanics: string;
  laterality: string;
  load_type: string;
  logging_unit: string;
  equivalence_factors_json: string;
  is_bundled: number;
  is_custom: number;
};

type MediaFrameRow = {
  exercise_id: string;
  frame_index: number;
  uri: string;
  format: string;
  width: number | null;
  height: number | null;
};

type SubstitutionEdgeRow = {
  source_exercise_id: string;
  target_exercise_id: string;
  similarity_score: number;
  relationship: string;
};

const SELECT_EXERCISE_COLUMNS = `
  id, name, aliases_json, primary_muscles_json, secondary_muscles_json,
  movement_pattern, equipment, mechanics, laterality, load_type,
  logging_unit, equivalence_factors_json, is_bundled, is_custom
`.trim();

const SELECT_FRAME_COLUMNS = `
  exercise_id, frame_index, uri, format, width, height
`.trim();

const SELECT_EDGE_COLUMNS = `
  source_exercise_id, target_exercise_id, similarity_score, relationship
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

function buildPlaceholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(', ');
}

function deduplicateIds(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const id of ids) {
    if (!seen.has(id)) {
      seen.add(id);
      unique.push(id);
    }
  }
  return unique;
}

function mapMediaFrameRow(row: MediaFrameRow): MediaFrame {
  return {
    frameIndex: row.frame_index,
    uri: row.uri,
    format: row.format as MediaFormat,
    ...(row.width !== null ? { width: row.width } : {}),
    ...(row.height !== null ? { height: row.height } : {}),
  };
}

function mapSubstitutionEdgeRow(row: SubstitutionEdgeRow): SubstitutionEdge {
  return {
    targetExerciseId: row.target_exercise_id,
    similarityScore: row.similarity_score,
    relationship: row.relationship as SubstitutionRelationship,
  };
}

function parseJsonStringArray(raw: string): readonly string[] {
  return JSON.parse(raw) as readonly string[];
}

function assembleExercises(
  exerciseRows: readonly ExerciseRow[],
  frameRows: readonly MediaFrameRow[],
  edgeRows: readonly SubstitutionEdgeRow[],
): Exercise[] {
  const framesByExerciseId = new Map<string, MediaFrame[]>();
  for (const row of frameRows) {
    let list = framesByExerciseId.get(row.exercise_id);
    if (list === undefined) {
      list = [];
      framesByExerciseId.set(row.exercise_id, list);
    }
    list.push(mapMediaFrameRow(row));
  }

  const edgesByExerciseId = new Map<string, SubstitutionEdge[]>();
  for (const row of edgeRows) {
    let list = edgesByExerciseId.get(row.source_exercise_id);
    if (list === undefined) {
      list = [];
      edgesByExerciseId.set(row.source_exercise_id, list);
    }
    list.push(mapSubstitutionEdgeRow(row));
  }

  return exerciseRows.map((row) => {
    const parsedFactors = JSON.parse(row.equivalence_factors_json) as EquivalenceFactors;
    // Canonical logging_unit column always overrides JSON payload on read.
    const canonicalLoggingUnit = (
      row.logging_unit.trim().length > 0 ? row.logging_unit : 'reps'
    ) as LoggingUnit;

    const exercise: Exercise = {
      id: row.id,
      name: row.name,
      aliases: parseJsonStringArray(row.aliases_json),
      primaryMuscles: parseJsonStringArray(row.primary_muscles_json),
      secondaryMuscles: parseJsonStringArray(row.secondary_muscles_json),
      movementPattern: row.movement_pattern as MovementPattern,
      equipment: row.equipment,
      mechanics: row.mechanics as Mechanics,
      laterality: row.laterality as Laterality,
      loadType: row.load_type as LoadType,
      mediaFrames: framesByExerciseId.get(row.id) ?? [],
      isBundled: row.is_bundled === 1,
      ...(row.is_custom === 1 ? { isCustom: true } : {}),
      equivalenceFactors: {
        ...parsedFactors,
        loggingUnit: canonicalLoggingUnit,
      },
      substitutionEdges: edgesByExerciseId.get(row.id) ?? [],
    };
    return exercise;
  });
}

/**
 * SQLite-backed implementation of ExerciseRepository operating over a driver-agnostic SqlExecutor.
 */
export class SqliteExerciseRepository implements ExerciseRepository {
  private readonly executor: SqlExecutor;

  constructor(executor: SqlExecutor) {
    this.executor = executor;
  }

  async getById(id: string): Promise<Exercise | null> {
    const exerciseRows = await this.executor.getAll<ExerciseRow>(
      `SELECT ${SELECT_EXERCISE_COLUMNS} FROM exercises WHERE id = ?;`,
      [id],
    );
    if (exerciseRows.length === 0) {
      return null;
    }

    const [frameRows, edgeRows] = await Promise.all([
      this.executor.getAll<MediaFrameRow>(
        `SELECT ${SELECT_FRAME_COLUMNS}
         FROM exercise_media_frames
         WHERE exercise_id = ?
         ORDER BY frame_index ASC;`,
        [id],
      ),
      this.executor.getAll<SubstitutionEdgeRow>(
        `SELECT ${SELECT_EDGE_COLUMNS}
         FROM exercise_substitution_edges
         WHERE source_exercise_id = ?
         ORDER BY similarity_score DESC, target_exercise_id ASC;`,
        [id],
      ),
    ]);

    return assembleExercises(exerciseRows, frameRows, edgeRows)[0] ?? null;
  }

  async getManyByIds(ids: readonly string[]): Promise<readonly Exercise[]> {
    const uniqueIds = deduplicateIds(ids);
    if (uniqueIds.length === 0) {
      return [];
    }

    const byId = new Map<string, Exercise>();
    for (let offset = 0; offset < uniqueIds.length; offset += SQL_IN_CHUNK_SIZE) {
      const chunk = uniqueIds.slice(offset, offset + SQL_IN_CHUNK_SIZE);
      const placeholders = buildPlaceholders(chunk.length);

      const [exerciseRows, frameRows, edgeRows] = await Promise.all([
        this.executor.getAll<ExerciseRow>(
          `SELECT ${SELECT_EXERCISE_COLUMNS} FROM exercises WHERE id IN (${placeholders});`,
          chunk,
        ),
        this.executor.getAll<MediaFrameRow>(
          `SELECT ${SELECT_FRAME_COLUMNS}
           FROM exercise_media_frames
           WHERE exercise_id IN (${placeholders})
           ORDER BY exercise_id ASC, frame_index ASC;`,
          chunk,
        ),
        this.executor.getAll<SubstitutionEdgeRow>(
          `SELECT ${SELECT_EDGE_COLUMNS}
           FROM exercise_substitution_edges
           WHERE source_exercise_id IN (${placeholders})
           ORDER BY source_exercise_id ASC, similarity_score DESC, target_exercise_id ASC;`,
          chunk,
        ),
      ]);

      for (const exercise of assembleExercises(exerciseRows, frameRows, edgeRows)) {
        byId.set(exercise.id, exercise);
      }
    }

    const ordered: Exercise[] = [];
    for (const id of uniqueIds) {
      const exercise = byId.get(id);
      if (exercise !== undefined) {
        ordered.push(exercise);
      }
    }
    return ordered;
  }

  async search(query: ExerciseSearchQuery): Promise<readonly Exercise[]> {
    const allExercises = await this.listAll();
    return searchExercises(allExercises, query);
  }

  async listAll(): Promise<readonly Exercise[]> {
    const [exerciseRows, frameRows, edgeRows] = await Promise.all([
      this.executor.getAll<ExerciseRow>(
        `SELECT ${SELECT_EXERCISE_COLUMNS}
         FROM exercises
         ORDER BY LOWER(name) ASC, id ASC;`,
      ),
      this.executor.getAll<MediaFrameRow>(
        `SELECT ${SELECT_FRAME_COLUMNS}
         FROM exercise_media_frames
         ORDER BY exercise_id ASC, frame_index ASC;`,
      ),
      this.executor.getAll<SubstitutionEdgeRow>(
        `SELECT ${SELECT_EDGE_COLUMNS}
         FROM exercise_substitution_edges
         ORDER BY source_exercise_id ASC, similarity_score DESC, target_exercise_id ASC;`,
      ),
    ]);

    const assembled = assembleExercises(exerciseRows, frameRows, edgeRows);
    assembled.sort((a, b) => {
      const byName = asciiCompare(a.name.toLowerCase(), b.name.toLowerCase());
      if (byName !== 0) {
        return byName;
      }
      return asciiCompare(a.id, b.id);
    });
    return assembled;
  }
}
