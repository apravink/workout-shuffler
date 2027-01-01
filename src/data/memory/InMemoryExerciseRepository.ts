// Pure async in-memory ExerciseRepository adapter for Expo Web fallback and fast previews.
// Deep-clones and freezes catalog entries so caller mutations cannot corrupt repository state.

import {
  searchExercises,
  type EquivalenceFactors,
  type Exercise,
  type MediaFrame,
  type SubstitutionEdge,
} from '../../domain';
import catalogP0Json from '../catalog.p0.json';
import type { ExerciseRepository, ExerciseSearchQuery } from '../repositories';

const DEFAULT_CATALOG_P0 = catalogP0Json as unknown as readonly Exercise[];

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

function freezeMediaFrame(frame: MediaFrame): MediaFrame {
  return Object.freeze({
    frameIndex: frame.frameIndex,
    uri: frame.uri,
    format: frame.format,
    ...(frame.width !== undefined ? { width: frame.width } : {}),
    ...(frame.height !== undefined ? { height: frame.height } : {}),
  });
}

function freezeSubstitutionEdge(edge: SubstitutionEdge): SubstitutionEdge {
  return Object.freeze({
    targetExerciseId: edge.targetExerciseId,
    similarityScore: edge.similarityScore,
    relationship: edge.relationship,
  });
}

function freezeEquivalenceFactors(factors: EquivalenceFactors): EquivalenceFactors {
  return Object.freeze({
    leverageLoadFactor: factors.leverageLoadFactor,
    stabilizationFactor: factors.stabilizationFactor,
    unilateralFactor: factors.unilateralFactor,
    romWorkFactor: factors.romWorkFactor,
    loadMultiplier: factors.loadMultiplier,
    bodyweightRatio: factors.bodyweightRatio,
    ...(factors.loggingUnit !== undefined ? { loggingUnit: factors.loggingUnit } : {}),
  });
}

function cloneAndFreezeExercise(exercise: Exercise): Exercise {
  const sortedFrames = [...exercise.mediaFrames]
    .sort((a, b) => a.frameIndex - b.frameIndex)
    .map(freezeMediaFrame);
  const sortedEdges = [...exercise.substitutionEdges]
    .sort((a, b) => {
      if (a.similarityScore !== b.similarityScore) {
        return b.similarityScore - a.similarityScore;
      }
      return asciiCompare(a.targetExerciseId, b.targetExerciseId);
    })
    .map(freezeSubstitutionEdge);

  return Object.freeze({
    id: exercise.id,
    name: exercise.name,
    aliases: Object.freeze([...exercise.aliases]),
    primaryMuscles: Object.freeze([...exercise.primaryMuscles]),
    secondaryMuscles: Object.freeze([...exercise.secondaryMuscles]),
    movementPattern: exercise.movementPattern,
    equipment: exercise.equipment,
    mechanics: exercise.mechanics,
    laterality: exercise.laterality,
    loadType: exercise.loadType,
    mediaFrames: Object.freeze(sortedFrames),
    isBundled: exercise.isBundled,
    ...(exercise.isCustom !== undefined ? { isCustom: exercise.isCustom } : {}),
    equivalenceFactors: freezeEquivalenceFactors(exercise.equivalenceFactors),
    substitutionEdges: Object.freeze(sortedEdges),
  });
}

/**
 * In-memory ExerciseRepository implementation defaulting to the bundled P0 catalog.
 */
export class InMemoryExerciseRepository implements ExerciseRepository {
  private readonly byId: Map<string, Exercise>;
  private readonly allExercises: readonly Exercise[];

  constructor(exercises: readonly Exercise[] = DEFAULT_CATALOG_P0) {
    this.byId = new Map<string, Exercise>();
    for (const exercise of exercises) {
      const frozen = cloneAndFreezeExercise(exercise);
      this.byId.set(frozen.id, frozen);
    }

    const sorted = Array.from(this.byId.values()).sort((a, b) => {
      const byName = asciiCompare(a.name.toLowerCase(), b.name.toLowerCase());
      if (byName !== 0) {
        return byName;
      }
      return asciiCompare(a.id, b.id);
    });
    this.allExercises = Object.freeze(sorted);
  }

  async getById(id: string): Promise<Exercise | null> {
    return this.byId.get(id) ?? null;
  }

  async getManyByIds(ids: readonly string[]): Promise<readonly Exercise[]> {
    const seen = new Set<string>();
    const results: Exercise[] = [];
    for (const id of ids) {
      if (seen.has(id)) {
        continue;
      }
      seen.add(id);
      const exercise = this.byId.get(id);
      if (exercise !== undefined) {
        results.push(exercise);
      }
    }
    return results;
  }

  async search(query: ExerciseSearchQuery): Promise<readonly Exercise[]> {
    return searchExercises(this.allExercises, query);
  }

  async listAll(): Promise<readonly Exercise[]> {
    return this.allExercises;
  }
}
