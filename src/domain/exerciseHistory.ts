// Pure-TS exercise personal history builder and display formatter (FR-LIB-004).
// Zero React, Expo, Node I/O, or non-deterministic globals (NFR-PLAT-002).

import { computeEffectiveMassKg } from './dynamicism/equivalence';
import { estimateDynamicismE1rm } from './e1rm';
import type { Exercise, LoggingUnit, Routine, SetSide, UnitSystem, WorkoutSession } from './types';
import { kgToGrams, kgToLb, roundDisplayWeight } from './units';

const MS_PER_DAY = 86_400_000;

export interface ExercisePersonalBest {
  readonly bestE1rmKg: number;
  readonly sourceWeightKg: number;
  readonly sourceReps: number;
  readonly achievedAt: string;
  readonly daysSince: number;
  readonly isBodyweightOnly: boolean;
}

export interface ExerciseHistorySet {
  readonly id: string;
  /** 1-based across all completed sets for this exercise in the session. */
  readonly displayIndex: number;
  readonly weightKg: number;
  readonly weightGrams: number;
  readonly reps: number;
  readonly rpe?: number;
  readonly side?: SetSide;
}

export interface ExerciseHistoryEntry {
  readonly sessionId: string;
  /** `session.completedAt ?? session.startedAt`. */
  readonly performedAt: string;
  readonly routineName: string | null;
  readonly sets: readonly ExerciseHistorySet[];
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

function compareUtf16Desc(a: string, b: string): number {
  return compareUtf16Asc(b, a);
}

/**
 * Builds deterministic newest-first personal history entries for `exerciseId`
 * from completed workout sessions.
 */
export function buildExerciseHistory(
  exerciseId: string,
  sessions: readonly WorkoutSession[],
  routinesById?: Readonly<Record<string, Routine>>,
): readonly ExerciseHistoryEntry[] {
  const ranked: { readonly entry: ExerciseHistoryEntry; readonly startedAt: string }[] = [];

  for (const session of sessions) {
    if (session.status !== 'completed') {
      continue;
    }

    const matchingExercises = session.exercises
      .filter((exercise) => exercise.exerciseId === exerciseId)
      .sort((a, b) => a.orderIndex - b.orderIndex || compareUtf16Asc(a.id, b.id));

    if (matchingExercises.length === 0) {
      continue;
    }

    const sets: ExerciseHistorySet[] = [];
    for (const exercise of matchingExercises) {
      const completedSets = exercise.sets
        .filter((set) => set.completed === true)
        .sort((a, b) => a.setIndex - b.setIndex || compareUtf16Asc(a.id, b.id));

      for (const set of completedSets) {
        sets.push({
          id: set.id,
          displayIndex: sets.length + 1,
          weightKg: set.weightKg,
          weightGrams: set.weightGrams ?? kgToGrams(set.weightKg),
          reps: set.reps,
          ...(set.rpe !== undefined ? { rpe: set.rpe } : {}),
          ...(set.side !== undefined ? { side: set.side } : {}),
        });
      }
    }

    if (sets.length === 0) {
      continue;
    }

    const routineName =
      session.sourceRoutineId &&
      routinesById &&
      Object.hasOwn(routinesById, session.sourceRoutineId)
        ? routinesById[session.sourceRoutineId].name
        : null;

    ranked.push({
      startedAt: session.startedAt,
      entry: {
        sessionId: session.id,
        performedAt: session.completedAt ?? session.startedAt,
        routineName,
        sets,
      },
    });
  }

  ranked.sort(
    (a, b) =>
      compareUtf16Desc(a.entry.performedAt, b.entry.performedAt) ||
      compareUtf16Desc(a.startedAt, b.startedAt) ||
      compareUtf16Desc(a.entry.sessionId, b.entry.sessionId),
  );

  return ranked.map((item) => item.entry);
}

/**
 * Formats a completed history set for compact display in the active unit system
 * without mutating canonical `weightKg`.
 */
export function formatExerciseHistorySet(
  set: Pick<ExerciseHistorySet, 'weightKg' | 'reps' | 'rpe'>,
  unitSystem: UnitSystem,
  loggingUnit: LoggingUnit = 'reps',
): string {
  const displayWeight = String(
    roundDisplayWeight(unitSystem === 'lb' ? kgToLb(set.weightKg) : set.weightKg, 0.1),
  );

  let base: string;
  switch (loggingUnit) {
    case 'seconds':
      base = set.weightKg > 0 ? `${displayWeight} ${unitSystem} × ${set.reps}s` : `${set.reps}s`;
      break;
    case 'meters':
      base = set.weightKg > 0 ? `${displayWeight} ${unitSystem} × ${set.reps}m` : `${set.reps}m`;
      break;
    case 'reps':
    default:
      base = set.weightKg > 0 ? `${displayWeight} ${unitSystem} × ${set.reps}` : `BW × ${set.reps}`;
      break;
  }

  return set.rpe !== undefined ? `${base} · RPE ${set.rpe}` : base;
}

/**
 * Computes the single all-time Personal Best Epley e1RM for `exerciseId` from completed
 * sets across completed sessions. Returns `null` for non-rep exercises or when no
 * positive e1RM set exists.
 */
export function computeExercisePersonalBest(
  exerciseId: string,
  sessions: readonly WorkoutSession[],
  nowIso: string,
  exercise?: Exercise,
  bodyweightKg?: number,
): ExercisePersonalBest | null {
  const loggingUnit = exercise?.equivalenceFactors.loggingUnit;
  if (loggingUnit === 'seconds' || loggingUnit === 'meters') {
    return null;
  }

  let best: Omit<ExercisePersonalBest, 'daysSince'> | null = null;

  for (const session of sessions) {
    if (session.status !== 'completed') {
      continue;
    }

    const performedAt = session.completedAt ?? session.startedAt;

    for (const block of session.exercises) {
      if (block.exerciseId !== exerciseId) {
        continue;
      }

      for (const set of block.sets) {
        if (set.completed !== true || !Number.isFinite(set.reps) || set.reps < 1) {
          continue;
        }

        const isBodyweightOnly = !Number.isFinite(set.weightKg) || set.weightKg <= 0;
        const rawEffectiveWeightKg = isBodyweightOnly
          ? exercise
            ? computeEffectiveMassKg(exercise, set, bodyweightKg)
            : 0
          : set.weightKg;
        const isUnilateralSingleSide =
          exercise?.laterality === 'unilateral' && (set.side ?? 'both') !== 'both';
        const effectiveWeightKg = isUnilateralSingleSide
          ? rawEffectiveWeightKg * 2
          : rawEffectiveWeightKg;
        const e1rmKg =
          effectiveWeightKg > 0
            ? estimateDynamicismE1rm(effectiveWeightKg, set.reps, 'reps')
            : null;

        if (e1rmKg === null || !Number.isFinite(e1rmKg) || e1rmKg <= 0) {
          continue;
        }

        const sourceWeightKg = isBodyweightOnly ? 0 : set.weightKg;

        const isBetter =
          best === null ||
          e1rmKg > best.bestE1rmKg ||
          (e1rmKg === best.bestE1rmKg && sourceWeightKg > best.sourceWeightKg) ||
          (e1rmKg === best.bestE1rmKg &&
            sourceWeightKg === best.sourceWeightKg &&
            set.reps > best.sourceReps) ||
          (e1rmKg === best.bestE1rmKg &&
            sourceWeightKg === best.sourceWeightKg &&
            set.reps === best.sourceReps &&
            compareUtf16Desc(performedAt, best.achievedAt) < 0);

        if (isBetter) {
          best = {
            bestE1rmKg: e1rmKg,
            sourceWeightKg,
            sourceReps: set.reps,
            achievedAt: performedAt,
            isBodyweightOnly,
          };
        }
      }
    }
  }

  if (best === null) {
    return null;
  }

  const nowMs = Date.parse(nowIso);
  const achievedMs = Date.parse(best.achievedAt);
  const daysSince =
    Number.isFinite(nowMs) && Number.isFinite(achievedMs)
      ? Math.max(0, Math.floor((nowMs - achievedMs) / MS_PER_DAY))
      : 0;

  return {
    ...best,
    daysSince,
  };
}
