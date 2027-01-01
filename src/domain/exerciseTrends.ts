// Pure-TS exercise and routine trend-series builders and peak-preserving downsampler
// (P1 charts & analytics). Zero React, Expo, Node I/O, or non-deterministic globals (NFR-PLAT-002).

import { computeEffectiveMassKg, computeExerciseRawVolumeKg } from './dynamicism/equivalence';
import { estimateDynamicismE1rm } from './e1rm';
import { type Exercise, REF_BODYWEIGHT_KG, type WorkoutSession } from './types';

export interface ExerciseTrendPoint {
  readonly sessionId: string;
  readonly performedAt: string;
  readonly bestE1rmKg: number | null;
  readonly totalVolumeKg: number;
  readonly dynamicismScore: number | null;
  readonly isShuffleTransition: boolean;
}

export interface RoutineTrendPoint {
  readonly sessionId: string;
  readonly performedAt: string;
  readonly totalVolumeKg: number;
  readonly dynamicismScore: number | null;
  readonly isShuffleTransition: boolean;
}

function compareUtf16Asc(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function compareSessionsChronologicalAsc(
  a: { readonly performedAt: string; readonly startedAt: string; readonly sessionId: string },
  b: { readonly performedAt: string; readonly startedAt: string; readonly sessionId: string },
): number {
  return (
    compareUtf16Asc(a.performedAt, b.performedAt) ||
    compareUtf16Asc(a.startedAt, b.startedAt) ||
    compareUtf16Asc(a.sessionId, b.sessionId)
  );
}

function hasSwapChange(session: WorkoutSession, exerciseId?: string): boolean {
  const changes = session.shuffleMetadata?.changes;
  if (!changes) {
    return false;
  }
  return changes.some((change) => {
    const isSwap = change.changeType === 'swapped' || change.changeType === 'superset_swap';
    if (!isSwap) {
      return false;
    }
    if (exerciseId === undefined) {
      return true;
    }
    return change.proposedExerciseId === exerciseId || change.originalExerciseId === exerciseId;
  });
}

/**
 * Builds an oldest-to-newest trend series for `exerciseId` across completed sessions
 * that contain at least one completed set with finite `reps >= 1`.
 */
export function buildExerciseTrendSeries(
  exerciseId: string,
  sessions: readonly WorkoutSession[],
  exercisesById: Readonly<Record<string, Exercise>>,
  bodyweightKg: number = REF_BODYWEIGHT_KG,
): readonly ExerciseTrendPoint[] {
  const exercise = Object.hasOwn(exercisesById, exerciseId) ? exercisesById[exerciseId] : undefined;
  const loggingUnit = exercise?.equivalenceFactors.loggingUnit ?? 'reps';
  const ranked: { readonly startedAt: string; readonly point: ExerciseTrendPoint }[] = [];

  for (const session of sessions) {
    if (session.status !== 'completed') {
      continue;
    }

    const matchingBlocks = session.exercises.filter((block) => block.exerciseId === exerciseId);
    if (matchingBlocks.length === 0) {
      continue;
    }

    let validCompletedSetCount = 0;
    let bestE1rmKg: number | null = null;
    let totalVolumeKg = 0;

    for (const block of matchingBlocks) {
      if (exercise !== undefined) {
        totalVolumeKg += computeExerciseRawVolumeKg(exercise, block.sets, bodyweightKg);
      }

      for (const set of block.sets) {
        if (!set.completed || !Number.isFinite(set.reps) || set.reps < 1) {
          continue;
        }
        validCompletedSetCount += 1;

        if (exercise !== undefined && loggingUnit === 'reps') {
          const mEffKg = computeEffectiveMassKg(exercise, set, bodyweightKg);
          const isUnilateralSingleSide =
            exercise.laterality === 'unilateral' && (set.side ?? 'both') !== 'both';
          const bilateralMassKg = isUnilateralSingleSide ? mEffKg * 2 : mEffKg;
          const e1rmKg = estimateDynamicismE1rm(bilateralMassKg, set.reps, loggingUnit);
          if (e1rmKg !== null && Number.isFinite(e1rmKg)) {
            if (bestE1rmKg === null || e1rmKg > bestE1rmKg) {
              bestE1rmKg = e1rmKg;
            }
          }
        }
      }
    }

    if (validCompletedSetCount === 0) {
      continue;
    }

    ranked.push({
      startedAt: session.startedAt,
      point: {
        sessionId: session.id,
        performedAt: session.completedAt ?? session.startedAt,
        bestE1rmKg,
        totalVolumeKg,
        dynamicismScore: session.dynamicismScore,
        isShuffleTransition: hasSwapChange(session, exerciseId),
      },
    });
  }

  ranked.sort((a, b) =>
    compareSessionsChronologicalAsc(
      { performedAt: a.point.performedAt, startedAt: a.startedAt, sessionId: a.point.sessionId },
      { performedAt: b.point.performedAt, startedAt: b.startedAt, sessionId: b.point.sessionId },
    ),
  );

  return ranked.map((entry) => entry.point);
}

/**
 * Builds an oldest-to-newest trend series across completed sessions, optionally
 * filtered to sessions matching a non-empty `routineId`.
 */
export function buildRoutineTrendSeries(
  sessions: readonly WorkoutSession[],
  routineId?: string | null,
): readonly RoutineTrendPoint[] {
  const filterByRoutine = typeof routineId === 'string' && routineId.trim().length > 0;
  const ranked: { readonly startedAt: string; readonly point: RoutineTrendPoint }[] = [];

  for (const session of sessions) {
    if (session.status !== 'completed') {
      continue;
    }
    if (filterByRoutine && session.sourceRoutineId !== routineId) {
      continue;
    }

    ranked.push({
      startedAt: session.startedAt,
      point: {
        sessionId: session.id,
        performedAt: session.completedAt ?? session.startedAt,
        totalVolumeKg: session.totalVolumeKg,
        dynamicismScore: session.dynamicismScore,
        isShuffleTransition: hasSwapChange(session),
      },
    });
  }

  ranked.sort((a, b) =>
    compareSessionsChronologicalAsc(
      { performedAt: a.point.performedAt, startedAt: a.startedAt, sessionId: a.point.sessionId },
      { performedAt: b.point.performedAt, startedAt: b.startedAt, sessionId: b.point.sessionId },
    ),
  );

  return ranked.map((entry) => entry.point);
}

/**
 * Downsamples chronological trend points to at most `maxPoints` while always
 * retaining the first point, last point, shuffle transitions (or an evenly spaced
 * subset if transitions alone exceed budget), and bucket extrema (peaks/valleys).
 */
export function downsampleTrendPoints<T extends { readonly isShuffleTransition: boolean }>(
  points: readonly T[],
  maxPoints: number,
  valueSelector: (point: T) => number | null,
): readonly T[] {
  if (!Number.isFinite(maxPoints) || maxPoints <= 0 || points.length === 0) {
    return [];
  }

  const limit = Math.floor(maxPoints);
  if (limit <= 0) {
    return [];
  }
  if (points.length <= limit) {
    return points;
  }
  if (limit === 1) {
    return [points[0]];
  }

  const lastIndex = points.length - 1;
  const selected = new Set<number>([0, lastIndex]);
  const innerShuffleIndices: number[] = [];

  for (let i = 1; i < lastIndex; i += 1) {
    if (points[i].isShuffleTransition) {
      innerShuffleIndices.push(i);
    }
  }

  const innerBudget = limit - 2;
  if (innerShuffleIndices.length > innerBudget) {
    if (innerBudget > 0) {
      for (let k = 0; k < innerBudget; k += 1) {
        const pickPos =
          innerBudget === 1
            ? Math.floor((innerShuffleIndices.length - 1) / 2)
            : Math.round((k * (innerShuffleIndices.length - 1)) / (innerBudget - 1));
        selected.add(innerShuffleIndices[pickPos]);
      }
    }
    return [...selected].sort((a, b) => a - b).map((idx) => points[idx]);
  }

  for (const idx of innerShuffleIndices) {
    selected.add(idx);
  }

  const remainingBudget = limit - selected.size;
  if (remainingBudget > 0) {
    const candidates: number[] = [];
    for (let i = 1; i < lastIndex; i += 1) {
      if (!selected.has(i)) {
        candidates.push(i);
      }
    }

    const bucketCount = Math.min(remainingBudget, candidates.length);
    for (let b = 0; b < bucketCount; b += 1) {
      const start = Math.floor((b * candidates.length) / bucketCount);
      const end = Math.floor(((b + 1) * candidates.length) / bucketCount);

      let sum = 0;
      let numericCount = 0;
      let minIdx = -1;
      let minVal = Number.POSITIVE_INFINITY;
      let maxIdx = -1;
      let maxVal = Number.NEGATIVE_INFINITY;

      for (let pos = start; pos < end; pos += 1) {
        const idx = candidates[pos];
        const value = valueSelector(points[idx]);
        if (value === null || !Number.isFinite(value)) {
          continue;
        }
        sum += value;
        numericCount += 1;
        if (value < minVal) {
          minVal = value;
          minIdx = idx;
        }
        if (value > maxVal) {
          maxVal = value;
          maxIdx = idx;
        }
      }

      if (numericCount === 0) {
        selected.add(candidates[Math.floor((start + end - 1) / 2)]);
      } else {
        const mean = sum / numericCount;
        const maxDeviation = Math.abs(maxVal - mean);
        const minDeviation = Math.abs(minVal - mean);
        if (maxDeviation > minDeviation) {
          selected.add(maxIdx);
        } else if (minDeviation > maxDeviation) {
          selected.add(minIdx);
        } else {
          selected.add(b % 2 === 0 ? maxIdx : minIdx);
        }
      }
    }
  }

  return [...selected].sort((a, b) => a - b).map((idx) => points[idx]);
}
