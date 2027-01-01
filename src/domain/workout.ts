// Pure-TS workout logging, PR detection, session initialization, and wall-clock
// rest/elapsed timer helpers (FR-LOG-001..005, FR-DAT-002, NFR-REL-003, DES-002).
// Zero React, Expo, Node I/O, or non-deterministic globals (NFR-PLAT-002, NFR-SAFE-002).

import { estimateE1rm } from './e1rm';
import type {
  Exercise,
  LoggedSet,
  Routine,
  RoutineExercise,
  SessionExercise,
  ShuffleMetadata,
  WorkoutSession,
} from './types';

/** 1 mg tolerance to prevent IEEE 754 kg<->lb roundtrip jitter from triggering phantom PRs. */
const PR_EPSILON_KG = 1e-6;

export interface EarnedPr {
  readonly sessionExerciseId: string;
  readonly exerciseId: string;
  readonly setIndex: number;
  readonly kind: 'weight' | 'reps' | 'e1rm';
  readonly weightKg: number;
  readonly reps: number;
  readonly e1rmKg: number | null;
  readonly previousBestE1rmKg: number | null;
  readonly deltaKg: number | null;
}

export interface ExerciseBaselineBest {
  readonly maxWeightKg: number;
  readonly maxRepsAtMaxWeight: number;
  readonly bestE1rmKg: number | null;
  readonly bestRepsOverall: number;
  readonly hasPriorHistory: boolean;
}

export interface RestTimerState {
  readonly targetEndAtMs: number | null;
  readonly pausedRemainingMs: number | null;
  readonly durationMs: number;
  readonly isRunning: boolean;
}

export interface CreateSessionOptions {
  readonly shuffleMetadata?: ShuffleMetadata;
  readonly itemsOverride?: readonly RoutineExercise[];
  readonly idFactory?: (prefix: string, idx: number) => string;
  readonly priorCompletedSessions?: readonly WorkoutSession[];
}

const EMPTY_BASELINE: ExerciseBaselineBest = {
  maxWeightKg: 0,
  maxRepsAtMaxWeight: 0,
  bestE1rmKg: null,
  bestRepsOverall: 0,
  hasPriorHistory: false,
};

function getLoggingUnit(exercise?: Exercise): 'reps' | 'seconds' | 'meters' {
  return exercise?.equivalenceFactors.loggingUnit ?? 'reps';
}

function isValidCompletedSet(set: LoggedSet): boolean {
  return (
    set.completed &&
    Number.isFinite(set.reps) &&
    set.reps >= 1 &&
    Number.isFinite(set.weightKg) &&
    set.weightKg >= 0
  );
}

function isBetterPr(candidate: EarnedPr, current: EarnedPr): boolean {
  if (candidate.e1rmKg !== null && current.e1rmKg !== null) {
    if (candidate.e1rmKg > current.e1rmKg + PR_EPSILON_KG) {
      return true;
    }
    if (candidate.e1rmKg < current.e1rmKg - PR_EPSILON_KG) {
      return false;
    }
  }
  if (candidate.weightKg > current.weightKg + PR_EPSILON_KG) {
    return true;
  }
  if (candidate.weightKg < current.weightKg - PR_EPSILON_KG) {
    return false;
  }
  if (candidate.reps !== current.reps) {
    return candidate.reps > current.reps;
  }
  return candidate.setIndex < current.setIndex;
}

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Computes prior best strength metrics for `exerciseId` across completed sessions
 * using canonical `weightKg`. Non-rep exercises (`seconds`, `meters`) return an
 * empty baseline so they never emit strength PRs.
 */
export function computeExerciseBaselineBest(
  exerciseId: string,
  priorCompletedSessions: readonly WorkoutSession[],
  exercise?: Exercise,
): ExerciseBaselineBest {
  const loggingUnit = getLoggingUnit(exercise);
  if (loggingUnit !== 'reps') {
    return EMPTY_BASELINE;
  }

  let maxWeightKg = 0;
  let maxRepsAtMaxWeight = 0;
  let bestE1rmKg: number | null = null;
  let bestRepsOverall = 0;
  let hasPriorHistory = false;

  for (const session of priorCompletedSessions) {
    if (session.status !== 'completed') {
      continue;
    }
    for (const sessionExercise of session.exercises) {
      if (sessionExercise.exerciseId !== exerciseId) {
        continue;
      }
      for (const set of sessionExercise.sets) {
        if (!isValidCompletedSet(set)) {
          continue;
        }
        hasPriorHistory = true;

        if (set.weightKg > maxWeightKg + PR_EPSILON_KG) {
          maxWeightKg = set.weightKg;
          maxRepsAtMaxWeight = set.reps;
        } else if (
          Math.abs(set.weightKg - maxWeightKg) <= PR_EPSILON_KG &&
          set.reps > maxRepsAtMaxWeight
        ) {
          maxRepsAtMaxWeight = set.reps;
        }

        if (set.reps > bestRepsOverall) {
          bestRepsOverall = set.reps;
        }

        const e1rmKg = estimateE1rm(set.weightKg, set.reps, loggingUnit);
        if (e1rmKg !== null && (bestE1rmKg === null || e1rmKg > bestE1rmKg + PR_EPSILON_KG)) {
          bestE1rmKg = e1rmKg;
        }
      }
    }
  }

  if (!hasPriorHistory) {
    return EMPTY_BASELINE;
  }

  return {
    maxWeightKg,
    maxRepsAtMaxWeight,
    bestE1rmKg,
    bestRepsOverall,
    hasPriorHistory,
  };
}

/**
 * Evaluates a single logged set against a prior `ExerciseBaselineBest` using
 * canonical `weightKg`. Enforces the silent cold-start baseline rule (DES-002 §8)
 * and excludes non-rep (`seconds`, `meters`) exercises.
 */
export function evaluateSetPr(
  exercise: Exercise | undefined,
  set: LoggedSet,
  baseline: ExerciseBaselineBest,
): EarnedPr | null {
  if (!baseline.hasPriorHistory) {
    return null;
  }
  const loggingUnit = getLoggingUnit(exercise);
  if (loggingUnit !== 'reps' || !isValidCompletedSet(set)) {
    return null;
  }

  const e1rmKg = estimateE1rm(set.weightKg, set.reps, loggingUnit);
  const isWeightPr = set.weightKg > baseline.maxWeightKg + PR_EPSILON_KG;
  const isE1rmPr =
    e1rmKg !== null && baseline.bestE1rmKg !== null && e1rmKg > baseline.bestE1rmKg + PR_EPSILON_KG;
  const isRepsAtMaxWeightPr =
    Math.abs(set.weightKg - baseline.maxWeightKg) <= PR_EPSILON_KG &&
    set.reps > baseline.maxRepsAtMaxWeight;

  if (!isWeightPr && !isE1rmPr && !isRepsAtMaxWeightPr) {
    return null;
  }

  let kind: EarnedPr['kind'];
  let deltaKg: number | null;
  if (isWeightPr) {
    kind = 'weight';
    deltaKg = set.weightKg - baseline.maxWeightKg;
  } else if (isE1rmPr && baseline.bestE1rmKg !== null && e1rmKg !== null) {
    kind = 'e1rm';
    deltaKg = e1rmKg - baseline.bestE1rmKg;
  } else {
    kind = 'reps';
    deltaKg = null;
  }

  return {
    sessionExerciseId: set.sessionExerciseId,
    exerciseId: exercise?.id ?? '',
    setIndex: set.setIndex,
    kind,
    weightKg: set.weightKg,
    reps: set.reps,
    e1rmKg,
    previousBestE1rmKg: baseline.bestE1rmKg,
    deltaKg,
  };
}

/**
 * Computes earned PRs for a session against prior completed sessions, deduplicating
 * superseded sets on the same exercise so only the winning peak PR is returned.
 */
export function computeSessionEarnedPrs(
  session: WorkoutSession,
  priorCompletedSessions: readonly WorkoutSession[],
  exercisesById: Readonly<Record<string, Exercise>>,
): readonly EarnedPr[] {
  const filteredPriors = priorCompletedSessions.filter((prior) => prior.id !== session.id);
  const baselineByExerciseId = new Map<string, ExerciseBaselineBest>();
  const bestByExerciseId = new Map<string, EarnedPr>();

  for (const sessionExercise of session.exercises) {
    const { exerciseId } = sessionExercise;
    const exercise = Object.hasOwn(exercisesById, exerciseId)
      ? exercisesById[exerciseId]
      : undefined;

    let baseline = baselineByExerciseId.get(exerciseId);
    if (!baseline) {
      baseline = computeExerciseBaselineBest(exerciseId, filteredPriors, exercise);
      baselineByExerciseId.set(exerciseId, baseline);
    }
    if (!baseline.hasPriorHistory) {
      continue;
    }

    for (const set of sessionExercise.sets) {
      const candidate = evaluateSetPr(exercise, set, baseline);
      if (!candidate) {
        continue;
      }
      const normalized: EarnedPr =
        candidate.exerciseId === exerciseId ? candidate : { ...candidate, exerciseId };
      const existing = bestByExerciseId.get(exerciseId);
      if (!existing || isBetterPr(normalized, existing)) {
        bestByExerciseId.set(exerciseId, normalized);
      }
    }
  }

  return Array.from(bestByExerciseId.values());
}

/**
 * Initializes an `in_progress` `WorkoutSession` from a routine (or shuffled
 * `itemsOverride`) with unchecked `weightKg: 0, reps: 0` placeholder rows so the
 * UI can display prior `BEST` values as a reference column.
 */
export function createSessionFromRoutine(
  routine: Routine,
  sessionId: string,
  startedAtIso: string,
  options?: CreateSessionOptions,
): WorkoutSession {
  const sourceItems = [...(options?.itemsOverride ?? routine.items)].sort(
    (a, b) => a.orderIndex - b.orderIndex,
  );
  const makeId =
    options?.idFactory ?? ((prefix: string, idx: number) => `${sessionId}-${prefix}-${idx}`);
  let nextSetIdCounter = 0;

  const exercises: SessionExercise[] = sourceItems.map((item, exIdx) => {
    const sessionExerciseId = makeId('ex', exIdx);
    const setCount = Number.isFinite(item.targetSets)
      ? Math.max(0, Math.floor(item.targetSets))
      : 0;
    const sets: LoggedSet[] = Array.from({ length: setCount }, (_, setIndex) => {
      const id = makeId('set', nextSetIdCounter);
      nextSetIdCounter += 1;
      return {
        id,
        sessionExerciseId,
        setIndex,
        weightKg: 0,
        reps: 0,
        completed: false,
        completedAt: null,
        notes: '',
      };
    });

    return {
      id: sessionExerciseId,
      exerciseId: item.exerciseId,
      orderIndex: exIdx,
      sets,
      ...(item.supersetGroupId !== undefined ? { supersetGroupId: item.supersetGroupId } : {}),
      notes: '',
    };
  });

  return {
    id: sessionId,
    sourceRoutineId: routine.id,
    status: 'in_progress',
    startedAt: startedAtIso,
    completedAt: null,
    exercises,
    totalVolumeKg: 0,
    dynamicismScore: null,
    shuffleMetadata: options?.shuffleMetadata ?? null,
    notes: '',
  };
}

/** Starts a wall-clock rest countdown anchored to `nowMs`. */
export function startRestTimer(durationSeconds: number, nowMs: number): RestTimerState {
  const durationMs =
    Number.isFinite(durationSeconds) && durationSeconds > 0
      ? Math.round(durationSeconds * 1000)
      : 0;
  if (durationMs === 0 || !Number.isFinite(nowMs)) {
    return {
      targetEndAtMs: null,
      pausedRemainingMs: null,
      durationMs,
      isRunning: false,
    };
  }
  return {
    targetEndAtMs: nowMs + durationMs,
    pausedRemainingMs: null,
    durationMs,
    isRunning: true,
  };
}

/** Pauses a running rest timer, capturing exact remaining milliseconds. */
export function pauseRestTimer(state: RestTimerState, nowMs: number): RestTimerState {
  if (!state.isRunning || state.targetEndAtMs === null || !Number.isFinite(nowMs)) {
    return state;
  }
  const remainingMs = Math.max(0, state.targetEndAtMs - nowMs);
  return {
    targetEndAtMs: null,
    pausedRemainingMs: remainingMs,
    durationMs: state.durationMs,
    isRunning: false,
  };
}

/** Resumes a paused rest timer from its exact captured remaining milliseconds. */
export function resumeRestTimer(state: RestTimerState, nowMs: number): RestTimerState {
  if (state.isRunning || !Number.isFinite(nowMs)) {
    return state;
  }
  const remainingMs = state.pausedRemainingMs !== null ? Math.max(0, state.pausedRemainingMs) : 0;
  if (remainingMs === 0) {
    return state;
  }
  return {
    targetEndAtMs: nowMs + remainingMs,
    pausedRemainingMs: null,
    durationMs: state.durationMs,
    isRunning: true,
  };
}

/** Returns remaining whole rest seconds (rounded up, clamped to `>= 0`). */
export function getRemainingRestSeconds(state: RestTimerState, nowMs: number): number {
  if (state.isRunning && state.targetEndAtMs !== null) {
    if (!Number.isFinite(nowMs)) {
      return 0;
    }
    const remainingMs = state.targetEndAtMs - nowMs;
    return remainingMs <= 0 ? 0 : Math.ceil(remainingMs / 1000);
  }
  if (state.pausedRemainingMs !== null && state.pausedRemainingMs > 0) {
    return Math.ceil(state.pausedRemainingMs / 1000);
  }
  return 0;
}

/** Formats non-negative seconds as `MM:SS` or `H:MM:SS` (when >= 1 hour). */
export function formatClockSeconds(totalSeconds: number): string {
  const safeSeconds =
    Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0;
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  if (hours > 0) {
    return `${hours}:${padTwoDigits(minutes)}:${padTwoDigits(seconds)}`;
  }
  return `${padTwoDigits(minutes)}:${padTwoDigits(seconds)}`;
}

/** Returns elapsed whole session seconds between `startedAtIso` and `endAtIso ?? nowMs`. */
export function getElapsedSessionSeconds(
  startedAtIso: string,
  nowMs: number,
  endAtIso?: string | null,
): number {
  const startMs = Date.parse(startedAtIso);
  if (!Number.isFinite(startMs)) {
    return 0;
  }
  const endMs = endAtIso ? Date.parse(endAtIso) : nowMs;
  if (!Number.isFinite(endMs) || endMs <= startMs) {
    return 0;
  }
  return Math.floor((endMs - startMs) / 1000);
}
