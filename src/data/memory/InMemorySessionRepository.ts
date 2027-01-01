// Pure async in-memory SessionRepository adapter for Expo Web fallback and fast previews.
// Deep-clones, normalizes (grams & scoreBps), and freezes sessions so caller mutations cannot
// corrupt repository state and behavior matches SqliteSessionRepository identically.

import {
  gramsToKg,
  kgToGrams,
  type DynamicismBreakdown,
  type LoggedSet,
  type RetainedRoutineMetrics,
  type SessionExercise,
  type ShuffleMetadata,
  type SlotChange,
  type WorkoutSession,
} from '../../domain';
import type { CompletedSessionsQuery, SessionRepository } from '../repositories';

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

function compareNullableTimestampDesc(a: string | null, b: string | null): number {
  if (a === b) {
    return 0;
  }
  if (a === null) {
    return 1;
  }
  if (b === null) {
    return -1;
  }
  return asciiCompare(b, a);
}

function compareCompletedSessions(a: WorkoutSession, b: WorkoutSession): number {
  const byCompleted = compareNullableTimestampDesc(a.completedAt, b.completedAt);
  if (byCompleted !== 0) {
    return byCompleted;
  }
  const byStarted = asciiCompare(b.startedAt, a.startedAt);
  if (byStarted !== 0) {
    return byStarted;
  }
  return asciiCompare(b.id, a.id);
}

function compareActiveSessions(a: WorkoutSession, b: WorkoutSession): number {
  const byStarted = asciiCompare(b.startedAt, a.startedAt);
  if (byStarted !== 0) {
    return byStarted;
  }
  return asciiCompare(b.id, a.id);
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

function normalizeScore(score: number | null): number | null {
  if (score === null) {
    return null;
  }
  if (!Number.isFinite(score)) {
    throw new RangeError(`dynamicismScore must be finite or null, received ${String(score)}`);
  }
  const clamped = Math.min(100, Math.max(0, score));
  return Math.min(10000, Math.max(0, Math.round(clamped * 100))) / 100;
}

function validateOptionalNonNegativeInt(value: number | undefined, label: string): void {
  if (value === undefined) {
    return;
  }
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative integer, received ${String(value)}`);
  }
}

function freezeDynamicismBreakdown(breakdown: DynamicismBreakdown): DynamicismBreakdown {
  return Object.freeze({
    effortScore: breakdown.effortScore,
    effortRatio: breakdown.effortRatio,
    effortEquivalentVolumeKg: breakdown.effortEquivalentVolumeKg,
    baselineEquivalentVolumeKg: breakdown.baselineEquivalentVolumeKg,
    isColdStartBaseline: breakdown.isColdStartBaseline,
    coldStartTier: breakdown.coldStartTier,
    ...(breakdown.tauWeeks !== undefined ? { tauWeeks: breakdown.tauWeeks } : {}),
    ...(breakdown.freshnessBonus !== undefined ? { freshnessBonus: breakdown.freshnessBonus } : {}),
    ...(breakdown.stagnationPenalty !== undefined
      ? { stagnationPenalty: breakdown.stagnationPenalty }
      : {}),
    ...(breakdown.regressionPenalty !== undefined
      ? { regressionPenalty: breakdown.regressionPenalty }
      : {}),
    ...(breakdown.freshnessBand !== undefined ? { freshnessBand: breakdown.freshnessBand } : {}),
    ...(breakdown.lowBandReason !== undefined ? { lowBandReason: breakdown.lowBandReason } : {}),
    ...(breakdown.swapPriorityWeight !== undefined
      ? { swapPriorityWeight: breakdown.swapPriorityWeight }
      : {}),
  });
}

function freezeSlotChange(change: SlotChange): SlotChange {
  return Object.freeze({
    slotId: change.slotId,
    originalExerciseId: change.originalExerciseId,
    proposedExerciseId: change.proposedExerciseId,
    changeType: change.changeType,
  });
}

function freezeShuffleMetadata(metadata: ShuffleMetadata): ShuffleMetadata {
  return Object.freeze({
    intensity: metadata.intensity,
    seed: metadata.seed,
    engineSource: metadata.engineSource,
    appliedScope: metadata.appliedScope,
    changes: Object.freeze(metadata.changes.map(freezeSlotChange)),
  });
}

function freezeLoggedSet(set: LoggedSet, parentExerciseId: string): LoggedSet {
  const weightGrams = resolveWeightGrams(set);
  return Object.freeze({
    id: set.id,
    sessionExerciseId: parentExerciseId,
    setIndex: set.setIndex,
    weightKg: gramsToKg(weightGrams),
    weightGrams,
    reps: set.reps,
    ...(set.rpe !== undefined ? { rpe: set.rpe } : {}),
    ...(set.rir !== undefined ? { rir: set.rir } : {}),
    ...(set.side !== undefined ? { side: set.side } : {}),
    completed: set.completed,
    completedAt: set.completedAt,
    notes: set.notes,
  });
}

function freezeSessionExercise(exercise: SessionExercise): SessionExercise {
  const sortedSets = [...exercise.sets]
    .sort((a, b) => {
      if (a.setIndex !== b.setIndex) {
        return a.setIndex - b.setIndex;
      }
      return asciiCompare(a.id, b.id);
    })
    .map((set) => freezeLoggedSet(set, exercise.id));

  return Object.freeze({
    id: exercise.id,
    exerciseId: exercise.exerciseId,
    orderIndex: exercise.orderIndex,
    sets: Object.freeze(sortedSets),
    ...(exercise.supersetGroupId !== undefined
      ? { supersetGroupId: exercise.supersetGroupId }
      : {}),
    notes: exercise.notes,
  });
}

function cloneAndFreezeSession(session: WorkoutSession): WorkoutSession {
  const sortedExercises = [...session.exercises]
    .sort((a, b) => {
      if (a.orderIndex !== b.orderIndex) {
        return a.orderIndex - b.orderIndex;
      }
      return asciiCompare(a.id, b.id);
    })
    .map(freezeSessionExercise);

  return Object.freeze({
    id: session.id,
    sourceRoutineId: session.sourceRoutineId,
    status: session.status,
    startedAt: session.startedAt,
    completedAt: session.completedAt,
    exercises: Object.freeze(sortedExercises),
    totalVolumeKg: gramsToKg(kgToGrams(session.totalVolumeKg)),
    dynamicismScore: normalizeScore(session.dynamicismScore),
    ...(session.dynamicismBreakdown !== undefined
      ? { dynamicismBreakdown: freezeDynamicismBreakdown(session.dynamicismBreakdown) }
      : {}),
    shuffleMetadata:
      session.shuffleMetadata !== null ? freezeShuffleMetadata(session.shuffleMetadata) : null,
    notes: session.notes,
  });
}

function cloneAndFreezeRetainedMetrics(metrics: RetainedRoutineMetrics): RetainedRoutineMetrics {
  return Object.freeze({
    id: metrics.id,
    deletedRoutineName: metrics.deletedRoutineName,
    totalSessions: metrics.totalSessions,
    totalVolumeKg: gramsToKg(kgToGrams(metrics.totalVolumeKg)),
    dynamicismScoreSumBps: metrics.dynamicismScoreSumBps,
    dynamicismScoreCount: metrics.dynamicismScoreCount,
    bestE1rmByExercise: Object.freeze({ ...metrics.bestE1rmByExercise }),
    periodStart: metrics.periodStart,
    periodEnd: metrics.periodEnd,
    prunedAt: metrics.prunedAt,
  });
}

/**
 * In-memory SessionRepository defaulting to empty sessions and retained metrics.
 */
export class InMemorySessionRepository implements SessionRepository {
  private readonly byId = new Map<string, WorkoutSession>();
  private readonly retainedMetrics: RetainedRoutineMetrics[];

  constructor(
    initialSessions: readonly WorkoutSession[] = [],
    initialRetainedMetrics: readonly RetainedRoutineMetrics[] = [],
  ) {
    for (const session of initialSessions) {
      const frozen = cloneAndFreezeSession(session);
      this.byId.set(frozen.id, frozen);
    }
    this.retainedMetrics = initialRetainedMetrics
      .map(cloneAndFreezeRetainedMetrics)
      .sort((a, b) => {
        const byPruned = asciiCompare(b.prunedAt, a.prunedAt);
        if (byPruned !== 0) {
          return byPruned;
        }
        return asciiCompare(a.id, b.id);
      });
  }

  async getById(id: string): Promise<WorkoutSession | null> {
    return this.byId.get(id) ?? null;
  }

  async getActiveSession(): Promise<WorkoutSession | null> {
    const active = Array.from(this.byId.values())
      .filter((session) => session.status === 'in_progress')
      .sort(compareActiveSessions);
    return active[0] ?? null;
  }

  async listCompleted(query?: CompletedSessionsQuery): Promise<readonly WorkoutSession[]> {
    validateOptionalNonNegativeInt(query?.limit, 'limit');
    validateOptionalNonNegativeInt(query?.offset, 'offset');

    if (query?.limit === 0) {
      return [];
    }

    const filtered = Array.from(this.byId.values())
      .filter((session) => {
        if (session.status !== 'completed') {
          return false;
        }
        if (query?.routineId !== undefined && session.sourceRoutineId !== query.routineId) {
          return false;
        }
        if (
          query?.exerciseId !== undefined &&
          !session.exercises.some((exercise) => exercise.exerciseId === query.exerciseId)
        ) {
          return false;
        }
        return true;
      })
      .sort(compareCompletedSessions);

    const start = query?.offset ?? 0;
    if (query?.limit !== undefined) {
      return filtered.slice(start, start + query.limit);
    }
    return filtered.slice(start);
  }

  async save(session: WorkoutSession): Promise<void> {
    const frozen = cloneAndFreezeSession(session);
    this.byId.set(frozen.id, frozen);
  }

  async delete(id: string): Promise<void> {
    this.byId.delete(id);
  }

  async listRetainedMetrics(): Promise<readonly RetainedRoutineMetrics[]> {
    return [...this.retainedMetrics];
  }
}
