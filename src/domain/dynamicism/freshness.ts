// Pure-TS Dynamicism P1 adaptation-window freshness & stagnation engine (RES-003 §3.2–§4.2).
// Zero React, Expo, Node I/O, non-deterministic globals, or transcendental Math calls.

import { estimateDynamicismE1rm } from '../e1rm';
import {
  type DynamicismBreakdown,
  type DynamicismRecord,
  type Exercise,
  type FreshnessBand,
  type LoggedSet,
  type LowBandReason,
  REF_BODYWEIGHT_KG,
  type Routine,
  type SlotChange,
  type WorkoutSession,
} from '../types';
import {
  clamp,
  computeEffectiveMassKg,
  computeExerciseEffortVolume,
  computeMuscleOverlap,
} from './equivalence';

const MS_PER_DAY = 86_400_000;
const FOUR_WEEKS_MS = 28 * MS_PER_DAY;
const EIGHT_WEEKS_MS = 56 * MS_PER_DAY;
const MAX_APPEARANCE_WINDOW = 12;

const GRACE_FULL_WEEKS = 1.5;
const GRACE_MAX_WEEKS = 3.0;
const GRACE_MAX_SESSIONS = 6;
const FRESHNESS_BONUS_MAX = 8.0;

const STALL_MIN_SESSIONS = 6;
const STALL_ONSET_WEEKS = 4.0;
const STALL_SPAN_WEEKS = 8.0;
const STALL_PENALTY_MAX = 32.0;
const PROGRESS_EXEMPTION_THRESHOLD = 0.025;

const REGRESSION_GRACE_WEEKS = 2.0;
const REGRESSION_TRIGGER = -0.02;
const REGRESSION_PENALTY_MAX = 10.0;

const HIGH_BAND_MIN = 78.0;
const NORMAL_BAND_MIN = 60.0;
const STAGNATION_REASON_MIN = 12.0;
const SWAP_WEIGHT_NORMAL_ONSET_WEEKS = 6.0;
const DEFAULT_COLD_START_EFFORT = 80.0;

export interface FreshnessAdjustmentInput {
  readonly effortScore: number;
  readonly daysSinceLastShuffle: number;
  readonly sessionsSinceLastShuffle: number;
  readonly isShuffledSlot: boolean;
  readonly progressDelta: number;
  readonly preShuffleAppearances12: number;
  readonly swapMuscleOverlap: number;
  readonly consecutiveChurnShuffles: number;
}

export interface FreshnessAdjustmentResult {
  readonly score: number;
  readonly scoreBps: number;
  readonly tauWeeks: number;
  readonly freshnessBonus: number;
  readonly stagnationPenalty: number;
  readonly regressionPenalty: number;
  readonly freshnessBand: FreshnessBand;
  readonly lowBandReason: LowBandReason | null;
  readonly swapPriorityWeight: number;
}

export interface RoutineFreshnessSummary {
  readonly score: number | null;
  readonly freshnessBand: FreshnessBand | null;
  readonly lowBandReason: LowBandReason | null;
  readonly sessionsSinceLastShuffle: number;
}

/** Internal exposure snapshot derived deterministically from completed session history. */
export interface SessionFreshnessExposure {
  readonly daysSinceLastShuffle: number;
  readonly sessionsSinceLastShuffle: number;
  readonly isShuffledSlot: boolean;
  readonly progressDelta: number;
  readonly preShuffleAppearances12: number;
  readonly swapMuscleOverlap: number;
  readonly consecutiveChurnShuffles: number;
}

interface TimestampedFreshnessSession {
  readonly session: WorkoutSession;
  readonly completedMs: number;
  readonly startedMs: number;
}

function round2Local(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function toScoreBpsLocal(score: number): number {
  return clamp(Math.round(clamp(score, 0, 100) * 100), 0, 10_000);
}

function parseIsoMsLocal(iso: string | null): number {
  if (iso === null) {
    return Number.NaN;
  }
  return Date.parse(iso);
}

function compareStringsAsc(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function compareTimestampedAsc(
  a: TimestampedFreshnessSession,
  b: TimestampedFreshnessSession,
): number {
  if (a.completedMs !== b.completedMs) {
    return a.completedMs - b.completedMs;
  }
  if (a.startedMs !== b.startedMs) {
    return a.startedMs - b.startedMs;
  }
  return compareStringsAsc(a.session.id, b.session.id);
}

function resolveBodyweightKg(bodyweightKg?: number): number {
  if (bodyweightKg !== undefined && Number.isFinite(bodyweightKg) && bodyweightKg >= 0) {
    return bodyweightKg;
  }
  return REF_BODYWEIGHT_KG;
}

function computeMedian(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function isSwapChange(change: SlotChange): boolean {
  return change.changeType === 'swapped' || change.changeType === 'superset_swap';
}

function getSwapChanges(session: WorkoutSession): readonly SlotChange[] {
  if (session.shuffleMetadata === null) {
    return [];
  }
  return session.shuffleMetadata.changes.filter(isSwapChange);
}

function sessionHasSwap(session: WorkoutSession): boolean {
  return getSwapChanges(session).length > 0;
}

function sessionPerformedExercise(session: WorkoutSession, exerciseId: string): boolean {
  for (const se of session.exercises) {
    if (se.exerciseId !== exerciseId) {
      continue;
    }
    for (const set of se.sets) {
      if (set.completed && Number.isFinite(set.reps) && set.reps >= 1) {
        return true;
      }
    }
  }
  return false;
}

function getSetsForExercise(session: WorkoutSession, exerciseId: string): LoggedSet[] {
  const sets: LoggedSet[] = [];
  for (const se of session.exercises) {
    if (se.exerciseId !== exerciseId) {
      continue;
    }
    for (const set of se.sets) {
      sets.push(set);
    }
  }
  return sets;
}

function collectCompletedSessionsAsc(
  sessions: readonly WorkoutSession[],
  maxMs?: number,
  routineIdFilter?: string | null,
): TimestampedFreshnessSession[] {
  const entries: TimestampedFreshnessSession[] = [];
  for (const session of sessions) {
    if (session.status !== 'completed') {
      continue;
    }
    if (
      routineIdFilter !== undefined &&
      routineIdFilter !== null &&
      session.sourceRoutineId !== routineIdFilter
    ) {
      continue;
    }
    const completedMs = parseIsoMsLocal(session.completedAt ?? session.startedAt);
    if (!Number.isFinite(completedMs)) {
      continue;
    }
    if (maxMs !== undefined && Number.isFinite(maxMs) && completedMs > maxMs) {
      continue;
    }
    const startedMs = parseIsoMsLocal(session.startedAt);
    entries.push({
      session,
      completedMs,
      startedMs: Number.isFinite(startedMs) ? startedMs : completedMs,
    });
  }
  entries.sort(compareTimestampedAsc);
  return entries;
}

function computeExercisePerformanceMetric(
  exercise: Exercise,
  sets: readonly LoggedSet[],
  bodyweightKg: number,
): number | null {
  const unit = exercise.equivalenceFactors.loggingUnit ?? 'reps';
  if (unit === 'reps') {
    let best: number | null = null;
    for (const set of sets) {
      if (!set.completed || !Number.isFinite(set.reps) || set.reps < 1) {
        continue;
      }
      const mEffKg = computeEffectiveMassKg(exercise, set, bodyweightKg);
      const mBilatKg =
        exercise.laterality === 'unilateral' && (set.side ?? 'both') !== 'both'
          ? mEffKg * 2
          : mEffKg;
      const e1rm = estimateDynamicismE1rm(mBilatKg, set.reps, unit);
      if (e1rm !== null && e1rm > 0 && (best === null || e1rm > best)) {
        best = e1rm;
      }
    }
    return best;
  }

  const ev = computeExerciseEffortVolume(exercise, sets, bodyweightKg, null);
  return Number.isFinite(ev) && ev > 0 ? ev : null;
}

function computeExerciseTrailingProgressDelta(
  exercise: Exercise,
  chronologicalAsc: readonly TimestampedFreshnessSession[],
  referenceMs: number,
  bodyweightKg: number,
  currentSessionSets?: readonly LoggedSet[],
): number {
  if (!Number.isFinite(referenceMs)) {
    return 0;
  }
  const recentStartMs = referenceMs - FOUR_WEEKS_MS;
  const priorStartMs = referenceMs - EIGHT_WEEKS_MS;
  const recentValues: number[] = [];
  const priorValues: number[] = [];

  for (const entry of chronologicalAsc) {
    if (entry.completedMs <= priorStartMs || entry.completedMs > referenceMs) {
      continue;
    }
    const sets = getSetsForExercise(entry.session, exercise.id);
    if (sets.length === 0) {
      continue;
    }
    const metric = computeExercisePerformanceMetric(exercise, sets, bodyweightKg);
    if (metric === null) {
      continue;
    }
    if (entry.completedMs > recentStartMs) {
      recentValues.push(metric);
    } else {
      priorValues.push(metric);
    }
  }

  if (currentSessionSets !== undefined && currentSessionSets.length > 0) {
    const currentMetric = computeExercisePerformanceMetric(
      exercise,
      currentSessionSets,
      bodyweightKg,
    );
    if (currentMetric !== null) {
      recentValues.push(currentMetric);
    }
  }

  if (recentValues.length === 0 || priorValues.length === 0) {
    return 0;
  }
  const recentMedian = computeMedian(recentValues);
  const priorMedian = computeMedian(priorValues);
  if (!Number.isFinite(priorMedian) || priorMedian <= 0) {
    return 0;
  }
  const delta = (recentMedian - priorMedian) / priorMedian;
  return Number.isFinite(delta) ? delta : 0;
}

function computeMedianProgressDelta(
  exerciseIds: readonly string[],
  exercisesById: Readonly<Record<string, Exercise>>,
  chronologicalAsc: readonly TimestampedFreshnessSession[],
  referenceMs: number,
  bodyweightKg: number,
  currentSession?: WorkoutSession,
): number {
  if (!Number.isFinite(referenceMs)) {
    return 0;
  }
  const recentStartMs = referenceMs - FOUR_WEEKS_MS;
  const priorStartMs = referenceMs - EIGHT_WEEKS_MS;
  const deltas: number[] = [];
  const seen = new Set<string>();

  for (const exerciseId of exerciseIds) {
    if (seen.has(exerciseId)) {
      continue;
    }
    seen.add(exerciseId);
    const exercise = exercisesById[exerciseId];
    if (exercise === undefined) {
      continue;
    }

    const recentValues: number[] = [];
    const priorValues: number[] = [];
    for (const entry of chronologicalAsc) {
      if (entry.completedMs <= priorStartMs || entry.completedMs > referenceMs) {
        continue;
      }
      const sets = getSetsForExercise(entry.session, exerciseId);
      if (sets.length === 0) {
        continue;
      }
      const metric = computeExercisePerformanceMetric(exercise, sets, bodyweightKg);
      if (metric === null) {
        continue;
      }
      if (entry.completedMs > recentStartMs) {
        recentValues.push(metric);
      } else {
        priorValues.push(metric);
      }
    }

    if (currentSession !== undefined) {
      const currentSets = getSetsForExercise(currentSession, exerciseId);
      if (currentSets.length > 0) {
        const currentMetric = computeExercisePerformanceMetric(exercise, currentSets, bodyweightKg);
        if (currentMetric !== null) {
          recentValues.push(currentMetric);
        }
      }
    }

    if (recentValues.length > 0 && priorValues.length > 0) {
      const priorMedian = computeMedian(priorValues);
      if (priorMedian > 0) {
        const delta = (computeMedian(recentValues) - priorMedian) / priorMedian;
        if (Number.isFinite(delta)) {
          deltas.push(delta);
        }
      }
    }
  }

  return deltas.length > 0 ? computeMedian(deltas) : 0;
}

function countAppearancesInPriorWindow(
  priorAsc: readonly TimestampedFreshnessSession[],
  exerciseId: string,
): number {
  const start = Math.max(0, priorAsc.length - MAX_APPEARANCE_WINDOW);
  let count = 0;
  for (let i = start; i < priorAsc.length; i += 1) {
    if (sessionPerformedExercise(priorAsc[i].session, exerciseId)) {
      count += 1;
    }
  }
  return count;
}

function computeSwapStats(
  changes: readonly SlotChange[],
  priorAsc: readonly TimestampedFreshnessSession[],
  exercisesById: Readonly<Record<string, Exercise>>,
): { readonly preShuffleAppearances12: number; readonly swapMuscleOverlap: number } {
  if (changes.length === 0) {
    return { preShuffleAppearances12: 0, swapMuscleOverlap: 0 };
  }
  let appearancesSum = 0;
  let overlapSum = 0;
  for (const change of changes) {
    appearancesSum += countAppearancesInPriorWindow(priorAsc, change.proposedExerciseId);
    const orig = exercisesById[change.originalExerciseId];
    const proposed = exercisesById[change.proposedExerciseId];
    if (orig !== undefined && proposed !== undefined) {
      overlapSum += computeMuscleOverlap(orig, proposed);
    }
  }
  return {
    preShuffleAppearances12: Math.round(appearancesSum / changes.length),
    swapMuscleOverlap: overlapSum / changes.length,
  };
}

function computeConsecutiveChurnCount(
  sessionsAsc: readonly WorkoutSession[],
  isFlatTrend: boolean,
  isSwapEvent: (session: WorkoutSession) => boolean = sessionHasSwap,
): number {
  if (!isFlatTrend) {
    return 0;
  }
  let churnCount = 0;
  let seenPriorShuffle = false;
  let sessionsOnConfig = 0;

  for (const session of sessionsAsc) {
    if (isSwapEvent(session)) {
      if (seenPriorShuffle && sessionsOnConfig < 2) {
        churnCount += 1;
      } else {
        churnCount = 0;
      }
      seenPriorShuffle = true;
      sessionsOnConfig = 1;
    } else {
      sessionsOnConfig += 1;
    }
  }

  return churnCount;
}

function computeNoveltyFactor(preShuffleAppearances12: number): number {
  const appearances = Math.floor(Math.max(0, preShuffleAppearances12));
  if (appearances <= 0) {
    return 1.0;
  }
  if (appearances === 1) {
    return 0.6;
  }
  if (appearances === 2) {
    return 0.25;
  }
  return 0.0;
}

/** C1-continuous cubic polynomial smoothstep on clamped `[0, 1]` (zero `Math.exp`). */
export function smoothstep(u: number): number {
  const c = clamp(u, 0, 1);
  return c * c * (3 - 2 * c);
}

/**
 * Pure P1 freshness & stagnation adjustment implementing `RES-003` §3.2–§4.1.
 * Maps P0 `effortScore` plus exposure and trend metrics into bounded `D_P1 ∈ [0, 100]`,
 * freshness band, `lowBandReason`, and `swapPriorityWeight`.
 */
export function computeFreshnessAdjustment(
  input: FreshnessAdjustmentInput,
): FreshnessAdjustmentResult {
  const effortScore = clamp(Number.isFinite(input.effortScore) ? input.effortScore : 0, 0, 100);
  const daysSinceLastShuffle = Number.isFinite(input.daysSinceLastShuffle)
    ? Math.max(0, input.daysSinceLastShuffle)
    : 0;
  const sessionsSinceLastShuffle = Number.isFinite(input.sessionsSinceLastShuffle)
    ? Math.max(0, input.sessionsSinceLastShuffle)
    : 0;
  const progressDelta = Number.isFinite(input.progressDelta) ? input.progressDelta : 0;
  const preShuffleAppearances12 = Number.isFinite(input.preShuffleAppearances12)
    ? Math.max(0, input.preShuffleAppearances12)
    : 0;
  const swapMuscleOverlap = Number.isFinite(input.swapMuscleOverlap)
    ? clamp(input.swapMuscleOverlap, 0, 1)
    : 0;
  const consecutiveChurnShuffles = Number.isFinite(input.consecutiveChurnShuffles)
    ? Math.max(0, input.consecutiveChurnShuffles)
    : 0;

  const tauWeeks = Math.max(daysSinceLastShuffle / 7, sessionsSinceLastShuffle / 2);

  let freshnessBonus = 0;
  if (
    input.isShuffledSlot &&
    tauWeeks <= GRACE_MAX_WEEKS &&
    sessionsSinceLastShuffle <= GRACE_MAX_SESSIONS
  ) {
    const gDecay =
      tauWeeks <= GRACE_FULL_WEEKS
        ? 1.0
        : 1.0 - smoothstep((tauWeeks - GRACE_FULL_WEEKS) / (GRACE_MAX_WEEKS - GRACE_FULL_WEEKS));
    const gEffort = clamp((effortScore - 40) / 30, 0, 1);
    const hNovel = computeNoveltyFactor(preShuffleAppearances12);
    const nuSwap = clamp((1.0 - swapMuscleOverlap) / 0.25, 0, 1);
    const cChurn =
      consecutiveChurnShuffles >= 3 ? 0.0 : clamp(1.0 - 0.3 * consecutiveChurnShuffles, 0, 1);
    freshnessBonus = FRESHNESS_BONUS_MAX * gDecay * gEffort * hNovel * nuSwap * cChurn;
  }

  let stagnationPenalty = 0;
  if (sessionsSinceLastShuffle >= STALL_MIN_SESSIONS && tauWeeks > STALL_ONSET_WEEKS) {
    stagnationPenalty =
      STALL_PENALTY_MAX *
      smoothstep((tauWeeks - STALL_ONSET_WEEKS) / STALL_SPAN_WEEKS) *
      clamp((PROGRESS_EXEMPTION_THRESHOLD - progressDelta) / PROGRESS_EXEMPTION_THRESHOLD, 0, 1);
  }

  let regressionPenalty = 0;
  if (
    !(input.isShuffledSlot && tauWeeks <= REGRESSION_GRACE_WEEKS) &&
    progressDelta < REGRESSION_TRIGGER
  ) {
    regressionPenalty = clamp((-progressDelta - 0.02) * 100, 0, REGRESSION_PENALTY_MAX);
  }

  const rawScore = clamp(
    effortScore + freshnessBonus - stagnationPenalty - regressionPenalty,
    0,
    100,
  );
  const score = round2Local(rawScore);
  const scoreBps = toScoreBpsLocal(score);

  let freshnessBand: FreshnessBand;
  let lowBandReason: LowBandReason | null;
  let swapPriorityWeight: number;

  if (score >= HIGH_BAND_MIN) {
    freshnessBand = 'high';
    lowBandReason = null;
    swapPriorityWeight = input.isShuffledSlot && freshnessBonus > 0 ? 0.7 : 1.0;
  } else if (score >= NORMAL_BAND_MIN) {
    freshnessBand = 'normal';
    lowBandReason = null;
    swapPriorityWeight =
      tauWeeks >= SWAP_WEIGHT_NORMAL_ONSET_WEEKS
        ? 1.0 + 0.25 * ((HIGH_BAND_MIN - score) / 18)
        : 1.0;
  } else {
    freshnessBand = 'low';
    lowBandReason =
      stagnationPenalty >= STAGNATION_REASON_MIN
        ? 'stagnation'
        : effortScore < NORMAL_BAND_MIN
          ? 'low_effort'
          : 'regression';
    swapPriorityWeight =
      lowBandReason === 'stagnation'
        ? 1.25 + 0.75 * ((NORMAL_BAND_MIN - score) / NORMAL_BAND_MIN)
        : 1.0;
  }

  return {
    score,
    scoreBps,
    tauWeeks,
    freshnessBonus,
    stagnationPenalty,
    regressionPenalty,
    freshnessBand,
    lowBandReason,
    swapPriorityWeight,
  };
}

/** Approved understated copy for `Low Dynamicism` pills (`RES-003` §3.2.D, `FR-DYN-004`). */
export function getLowDynamicismBadgeCopy(reason: LowBandReason): string {
  switch (reason) {
    case 'stagnation':
      return 'Steady for a while · Try a shuffle';
    case 'low_effort':
      return 'Lighter than usual';
    case 'regression':
      return 'Slightly off recent pace';
  }
}

/**
 * Derives deterministic exposure inputs for `scoreSessionDynamicism` when `enableFreshness` is true.
 * Shared here so `scoring.ts` imports `freshness.ts` cleanly with zero circular dependency.
 */
export function deriveSessionFreshnessExposure(
  session: WorkoutSession,
  priorSessions: readonly WorkoutSession[],
  exercisesById: Readonly<Record<string, Exercise>>,
  bodyweightKg: number,
): SessionFreshnessExposure {
  const currentMs = parseIsoMsLocal(session.completedAt ?? session.startedAt);
  const matchingPriorAsc = collectCompletedSessionsAsc(
    priorSessions,
    undefined,
    session.sourceRoutineId !== null ? session.sourceRoutineId : undefined,
  );
  const exerciseIds = session.exercises.map((se) => se.exerciseId);
  const progressDelta = computeMedianProgressDelta(
    exerciseIds,
    exercisesById,
    matchingPriorAsc,
    currentMs,
    bodyweightKg,
    session,
  );
  const isFlatTrend = progressDelta < PROGRESS_EXEMPTION_THRESHOLD;

  const currentSwapChanges = getSwapChanges(session);
  if (currentSwapChanges.length > 0) {
    const { preShuffleAppearances12, swapMuscleOverlap } = computeSwapStats(
      currentSwapChanges,
      matchingPriorAsc,
      exercisesById,
    );
    const consecutiveChurnShuffles = computeConsecutiveChurnCount(
      [...matchingPriorAsc.map((e) => e.session), session],
      isFlatTrend,
    );
    return {
      daysSinceLastShuffle: 0,
      sessionsSinceLastShuffle: 0,
      isShuffledSlot: true,
      progressDelta,
      preShuffleAppearances12,
      swapMuscleOverlap,
      consecutiveChurnShuffles,
    };
  }

  let lastShuffleIdx = -1;
  for (let i = matchingPriorAsc.length - 1; i >= 0; i -= 1) {
    if (sessionHasSwap(matchingPriorAsc[i].session)) {
      lastShuffleIdx = i;
      break;
    }
  }

  if (lastShuffleIdx !== -1) {
    const shuffleEntry = matchingPriorAsc[lastShuffleIdx];
    const sessionsSinceLastShuffle = matchingPriorAsc.length - lastShuffleIdx;
    const daysSinceLastShuffle = Number.isFinite(currentMs)
      ? Math.max(0, (currentMs - shuffleEntry.completedMs) / MS_PER_DAY)
      : 0;
    const tauWeeks = Math.max(daysSinceLastShuffle / 7, sessionsSinceLastShuffle / 2);
    const isShuffledSlot =
      sessionsSinceLastShuffle <= GRACE_MAX_SESSIONS && tauWeeks <= GRACE_MAX_WEEKS;
    const { preShuffleAppearances12, swapMuscleOverlap } = computeSwapStats(
      getSwapChanges(shuffleEntry.session),
      matchingPriorAsc.slice(0, lastShuffleIdx),
      exercisesById,
    );
    const consecutiveChurnShuffles = computeConsecutiveChurnCount(
      matchingPriorAsc.slice(0, lastShuffleIdx + 1).map((e) => e.session),
      isFlatTrend,
    );
    return {
      daysSinceLastShuffle,
      sessionsSinceLastShuffle,
      isShuffledSlot,
      progressDelta,
      preShuffleAppearances12,
      swapMuscleOverlap,
      consecutiveChurnShuffles,
    };
  }

  const sessionsSinceLastShuffle = matchingPriorAsc.length;
  const daysSinceLastShuffle =
    matchingPriorAsc.length > 0 && Number.isFinite(currentMs)
      ? Math.max(0, (currentMs - matchingPriorAsc[0].completedMs) / MS_PER_DAY)
      : 0;

  return {
    daysSinceLastShuffle,
    sessionsSinceLastShuffle,
    isShuffledSlot: false,
    progressDelta,
    preShuffleAppearances12: 0,
    swapMuscleOverlap: 0,
    consecutiveChurnShuffles: 0,
  };
}

/**
 * Produces one `scope: 'exercise'` `DynamicismRecord` per unique exercise in `routine.items`
 * with deterministic freshness band, reason, and `swapPriorityWeight` for `ShuffleService`.
 */
export function computeExerciseFreshnessSignals(
  routine: Routine,
  completedSessions: readonly WorkoutSession[],
  exercisesById: Readonly<Record<string, Exercise>>,
  nowIso: string,
  bodyweightKg: number = REF_BODYWEIGHT_KG,
): readonly DynamicismRecord[] {
  const bw = resolveBodyweightKg(bodyweightKg);
  const nowMs = parseIsoMsLocal(nowIso);
  const chronologicalAsc = collectCompletedSessionsAsc(completedSessions, nowMs);

  const orderedItems = [...routine.items].sort((a, b) => {
    if (a.orderIndex !== b.orderIndex) {
      return a.orderIndex - b.orderIndex;
    }
    return compareStringsAsc(a.slotId, b.slotId);
  });

  const seenExerciseIds = new Set<string>();
  const records: DynamicismRecord[] = [];

  for (const item of orderedItems) {
    const { exerciseId } = item;
    if (seenExerciseIds.has(exerciseId)) {
      continue;
    }
    seenExerciseIds.add(exerciseId);

    const exercise = exercisesById[exerciseId];
    const exerciseSessions = chronologicalAsc.filter((entry) =>
      sessionPerformedExercise(entry.session, exerciseId),
    );

    if (exerciseSessions.length === 0) {
      const adj = computeFreshnessAdjustment({
        effortScore: DEFAULT_COLD_START_EFFORT,
        daysSinceLastShuffle: 0,
        sessionsSinceLastShuffle: 0,
        isShuffledSlot: false,
        progressDelta: 0,
        preShuffleAppearances12: 0,
        swapMuscleOverlap: 0,
        consecutiveChurnShuffles: 0,
      });
      const breakdown: DynamicismBreakdown = {
        effortScore: DEFAULT_COLD_START_EFFORT,
        effortRatio: 1.0,
        effortEquivalentVolumeKg: 0,
        baselineEquivalentVolumeKg: 0,
        isColdStartBaseline: true,
        coldStartTier: 1,
        tauWeeks: adj.tauWeeks,
        freshnessBonus: adj.freshnessBonus,
        stagnationPenalty: adj.stagnationPenalty,
        regressionPenalty: adj.regressionPenalty,
        freshnessBand: adj.freshnessBand,
        lowBandReason: adj.lowBandReason,
        swapPriorityWeight: adj.swapPriorityWeight,
      };
      records.push({
        id: `fresh-${routine.id}-${exerciseId}`,
        scope: 'exercise',
        targetId: exerciseId,
        score: adj.score,
        scoreBps: adj.scoreBps,
        noveltyComponent: adj.freshnessBonus,
        progressionComponent: 0,
        freshnessBand: adj.freshnessBand,
        lowBandReason: adj.lowBandReason,
        sessionsSinceLastShuffle: 0,
        computedAt: nowIso,
        breakdown,
      });
      continue;
    }

    const latestEntry = exerciseSessions[exerciseSessions.length - 1];
    const latestBreakdown = latestEntry.session.dynamicismBreakdown;
    const effortScore =
      latestBreakdown?.effortScore ??
      latestEntry.session.dynamicismScore ??
      DEFAULT_COLD_START_EFFORT;
    const progressDelta =
      exercise !== undefined
        ? computeExerciseTrailingProgressDelta(exercise, chronologicalAsc, nowMs, bw)
        : 0;
    const isFlatTrend = progressDelta < PROGRESS_EXEMPTION_THRESHOLD;

    const matchesExerciseSwap = (session: WorkoutSession): boolean =>
      getSwapChanges(session).some((c) => c.proposedExerciseId === exerciseId);

    let lastShufflePos = -1;
    for (let i = exerciseSessions.length - 1; i >= 0; i -= 1) {
      if (matchesExerciseSwap(exerciseSessions[i].session)) {
        lastShufflePos = i;
        break;
      }
    }

    let daysSinceLastShuffle = 0;
    let sessionsSinceLastShuffle = 0;
    let isShuffledSlot = false;
    let preShuffleAppearances12 = 0;
    let swapMuscleOverlap = 0;
    let consecutiveChurnShuffles = 0;

    if (lastShufflePos !== -1) {
      const shuffleEntry = exerciseSessions[lastShufflePos];
      sessionsSinceLastShuffle = exerciseSessions.length - 1 - lastShufflePos;
      daysSinceLastShuffle = Number.isFinite(nowMs)
        ? Math.max(0, (nowMs - shuffleEntry.completedMs) / MS_PER_DAY)
        : 0;
      const tauWeeks = Math.max(daysSinceLastShuffle / 7, sessionsSinceLastShuffle / 2);
      isShuffledSlot =
        sessionsSinceLastShuffle <= GRACE_MAX_SESSIONS && tauWeeks <= GRACE_MAX_WEEKS;

      const globalShuffleIdx = chronologicalAsc.indexOf(shuffleEntry);
      const priorAsc = globalShuffleIdx > 0 ? chronologicalAsc.slice(0, globalShuffleIdx) : [];
      preShuffleAppearances12 = countAppearancesInPriorWindow(priorAsc, exerciseId);

      const matchingChanges = getSwapChanges(shuffleEntry.session).filter(
        (c) => c.proposedExerciseId === exerciseId,
      );
      if (matchingChanges.length > 0 && exercise !== undefined) {
        let overlapSum = 0;
        for (const change of matchingChanges) {
          const orig = exercisesById[change.originalExerciseId];
          if (orig !== undefined) {
            overlapSum += computeMuscleOverlap(orig, exercise);
          }
        }
        swapMuscleOverlap = overlapSum / matchingChanges.length;
      }

      consecutiveChurnShuffles = computeConsecutiveChurnCount(
        exerciseSessions.slice(0, lastShufflePos + 1).map((e) => e.session),
        isFlatTrend,
        matchesExerciseSwap,
      );
    } else {
      sessionsSinceLastShuffle = exerciseSessions.length;
      daysSinceLastShuffle = Number.isFinite(nowMs)
        ? Math.max(0, (nowMs - exerciseSessions[0].completedMs) / MS_PER_DAY)
        : 0;
      isShuffledSlot = false;
    }

    const adj = computeFreshnessAdjustment({
      effortScore,
      daysSinceLastShuffle,
      sessionsSinceLastShuffle,
      isShuffledSlot,
      progressDelta,
      preShuffleAppearances12,
      swapMuscleOverlap,
      consecutiveChurnShuffles,
    });

    const breakdown: DynamicismBreakdown = {
      effortScore,
      effortRatio: latestBreakdown?.effortRatio ?? 1.0,
      effortEquivalentVolumeKg: latestBreakdown?.effortEquivalentVolumeKg ?? 0,
      baselineEquivalentVolumeKg: latestBreakdown?.baselineEquivalentVolumeKg ?? 0,
      isColdStartBaseline: false,
      coldStartTier: latestBreakdown?.coldStartTier ?? 3,
      tauWeeks: adj.tauWeeks,
      freshnessBonus: adj.freshnessBonus,
      stagnationPenalty: adj.stagnationPenalty,
      regressionPenalty: adj.regressionPenalty,
      freshnessBand: adj.freshnessBand,
      lowBandReason: adj.lowBandReason,
      swapPriorityWeight: adj.swapPriorityWeight,
    };

    records.push({
      id: `fresh-${routine.id}-${exerciseId}`,
      scope: 'exercise',
      targetId: exerciseId,
      score: adj.score,
      scoreBps: adj.scoreBps,
      noveltyComponent: adj.freshnessBonus,
      progressionComponent: progressDelta,
      freshnessBand: adj.freshnessBand,
      lowBandReason: adj.lowBandReason,
      sessionsSinceLastShuffle,
      computedAt: nowIso,
      breakdown,
    });
  }

  return records;
}

/**
 * Computes routine-level freshness summary from completed sessions with `sourceRoutineId === routine.id`.
 * Re-evaluates stagnation against `nowIso` if elapsed time has crossed `sessions >= 6 && tauWeeks > 4.0`.
 */
export function computeRoutineFreshnessSummary(
  routine: Routine,
  completedSessions: readonly WorkoutSession[],
  exercisesById: Readonly<Record<string, Exercise>>,
  nowIso: string,
  bodyweightKg: number = REF_BODYWEIGHT_KG,
): RoutineFreshnessSummary {
  const bw = resolveBodyweightKg(bodyweightKg);
  const nowMs = parseIsoMsLocal(nowIso);
  const routineSessions = collectCompletedSessionsAsc(completedSessions, nowMs, routine.id);
  if (routineSessions.length === 0) {
    return {
      score: null,
      freshnessBand: null,
      lowBandReason: null,
      sessionsSinceLastShuffle: 0,
    };
  }

  const latest = routineSessions[routineSessions.length - 1];
  let lastShuffleIdx = -1;
  for (let i = routineSessions.length - 1; i >= 0; i -= 1) {
    if (sessionHasSwap(routineSessions[i].session)) {
      lastShuffleIdx = i;
      break;
    }
  }

  const sessionsSinceLastShuffle =
    lastShuffleIdx !== -1 ? routineSessions.length - 1 - lastShuffleIdx : routineSessions.length;
  const anchorMs =
    lastShuffleIdx !== -1
      ? routineSessions[lastShuffleIdx].completedMs
      : routineSessions[0].completedMs;
  const daysSinceLastShuffle = Number.isFinite(nowMs)
    ? Math.max(0, (nowMs - anchorMs) / MS_PER_DAY)
    : 0;
  const tauWeeks = Math.max(daysSinceLastShuffle / 7, sessionsSinceLastShuffle / 2);

  const exerciseIds = routine.items.map((item) => item.exerciseId);
  const latestBreakdown = latest.session.dynamicismBreakdown;
  const baseEffortScore =
    latestBreakdown?.effortScore ?? latest.session.dynamicismScore ?? DEFAULT_COLD_START_EFFORT;

  if (latestBreakdown?.freshnessBand !== undefined && latest.session.dynamicismScore !== null) {
    if (sessionsSinceLastShuffle >= STALL_MIN_SESSIONS && tauWeeks > STALL_ONSET_WEEKS) {
      const progressDelta = computeMedianProgressDelta(
        exerciseIds,
        exercisesById,
        routineSessions,
        nowMs,
        bw,
      );
      const adj = computeFreshnessAdjustment({
        effortScore: baseEffortScore,
        daysSinceLastShuffle,
        sessionsSinceLastShuffle,
        isShuffledSlot: false,
        progressDelta,
        preShuffleAppearances12: 0,
        swapMuscleOverlap: 0,
        consecutiveChurnShuffles: 0,
      });
      return {
        score: adj.score,
        freshnessBand: adj.freshnessBand,
        lowBandReason: adj.lowBandReason,
        sessionsSinceLastShuffle,
      };
    }

    return {
      score: round2Local(latest.session.dynamicismScore),
      freshnessBand: latestBreakdown.freshnessBand,
      lowBandReason: latestBreakdown.lowBandReason ?? null,
      sessionsSinceLastShuffle,
    };
  }

  const progressDelta = computeMedianProgressDelta(
    exerciseIds,
    exercisesById,
    routineSessions,
    nowMs,
    bw,
  );
  const isFlatTrend = progressDelta < PROGRESS_EXEMPTION_THRESHOLD;
  let isShuffledSlot = false;
  let preShuffleAppearances12 = 0;
  let swapMuscleOverlap = 0;
  let consecutiveChurnShuffles = 0;

  if (lastShuffleIdx !== -1) {
    isShuffledSlot = sessionsSinceLastShuffle <= GRACE_MAX_SESSIONS && tauWeeks <= GRACE_MAX_WEEKS;
    const stats = computeSwapStats(
      getSwapChanges(routineSessions[lastShuffleIdx].session),
      routineSessions.slice(0, lastShuffleIdx),
      exercisesById,
    );
    preShuffleAppearances12 = stats.preShuffleAppearances12;
    swapMuscleOverlap = stats.swapMuscleOverlap;
    consecutiveChurnShuffles = computeConsecutiveChurnCount(
      routineSessions.slice(0, lastShuffleIdx + 1).map((e) => e.session),
      isFlatTrend,
    );
  }

  const adj = computeFreshnessAdjustment({
    effortScore: baseEffortScore,
    daysSinceLastShuffle,
    sessionsSinceLastShuffle,
    isShuffledSlot,
    progressDelta,
    preShuffleAppearances12,
    swapMuscleOverlap,
    consecutiveChurnShuffles,
  });

  return {
    score: adj.score,
    freshnessBand: adj.freshnessBand,
    lowBandReason: adj.lowBandReason,
    sessionsSinceLastShuffle,
  };
}
