// Pure-TS exercise personal history builder and display formatter (FR-LIB-004).
// Zero React, Expo, Node I/O, or non-deterministic globals (NFR-PLAT-002).

import type { LoggingUnit, Routine, SetSide, UnitSystem, WorkoutSession } from './types';
import { kgToGrams, kgToLb, roundDisplayWeight } from './units';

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
