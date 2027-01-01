// Pure-TS Dynamicism P0 scoring, baseline resolution, rollups, and history replay (ADR-003 §2.1).
// Zero React, Expo, Node I/O, non-deterministic globals, or transcendental Math calls.

import { estimateDynamicismE1rm } from '../e1rm';
import {
  type DynamicismBreakdown,
  type DynamicismRecord,
  type Exercise,
  type LoggedSet,
  type MovementPattern,
  REF_BODYWEIGHT_KG,
  type WorkoutSession,
} from '../types';
import {
  clamp,
  computeEffectiveMassKg,
  computeExerciseEffortVolume,
  computeExerciseRawVolumeKg,
  computeKappa,
} from './equivalence';
import { computeFreshnessAdjustment, deriveSessionFreshnessExposure } from './freshness';

const HILL_K_SQUARED = 0.25;
const COLD_START_BASE_SCORE = 80.0;
const COLD_START_FULL_SETS = 3;
const S2_DAMPING = 0.75;
const EWMA_ALPHA = 0.35;
const EWMA_DECAY = 1 - EWMA_ALPHA;
const MAX_HISTORY_SESSIONS = 12;
const MAX_HISTORY_DAYS = 90;
const MS_PER_DAY = 86_400_000;
const MAX_HISTORY_WINDOW_MS = MAX_HISTORY_DAYS * MS_PER_DAY;
const UNMATCHED_BONUS_CAP_RATIO = 0.15;

export interface RetainedRollupSlice {
  readonly dynamicismScoreSumBps: number;
  readonly dynamicismScoreCount: number;
}

export interface ScoreSessionDynamicismInput {
  readonly recordId: string;
  readonly session: WorkoutSession;
  readonly exercisesById: Readonly<Record<string, Exercise>>;
  readonly historyWindow: readonly WorkoutSession[];
  readonly referenceBodyweightKg?: number;
  readonly computedAt: string;
  readonly enableFreshness?: boolean;
}

interface DirectBaseline {
  readonly exercise: Exercise;
  readonly evBase: number;
  readonly refE1rmKg: number | null;
}

interface ResolvedBaseline {
  readonly evBase: number;
  readonly refE1rmKg: number | null;
}

interface TimestampedSession {
  readonly session: WorkoutSession;
  readonly completedMs: number;
  readonly startedMs: number;
}

/** Rational Hill curve mapping effort ratio `R` to `[0, 100]` (`R = 1.0 -> 80.0`). */
export function scoreFromEffortRatio(ratio: number): number {
  if (!Number.isFinite(ratio) || ratio <= 0) {
    return 0;
  }
  const rSquared = ratio * ratio;
  if (!Number.isFinite(rSquared)) {
    return 100;
  }
  // Complement form keeps the numerator constant (25) so IEEE-754 rounding stays strictly monotonic.
  return clamp(100 - (100 * HILL_K_SQUARED) / (rSquared + HILL_K_SQUARED), 0, 100);
}

/** Rounds a finite number to 2 decimal places without returning `-0`. */
export function round2(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

/** Converts a `[0, 100]` score into exact integer hundredths (`0..10000`). */
export function toScoreBps(score: number): number {
  return clamp(Math.round(clamp(score, 0, 100) * 100), 0, 10_000);
}

/**
 * Lossless Dashboard Average Dynamicism across live integer `scoreBps` and pruned
 * `RetainedRoutineMetrics` slices (FR-DAT-004). Returns `null` when total count is `0`.
 */
export function computeAverageDynamicism(
  liveScoresBps: readonly number[],
  retainedSlices: readonly RetainedRollupSlice[] = [],
): number | null {
  let totalBps = 0;
  let totalCount = 0;

  for (const bps of liveScoresBps) {
    if (Number.isFinite(bps)) {
      totalBps += Math.round(bps);
      totalCount += 1;
    }
  }
  for (const slice of retainedSlices) {
    if (
      Number.isFinite(slice.dynamicismScoreSumBps) &&
      Number.isFinite(slice.dynamicismScoreCount) &&
      slice.dynamicismScoreCount > 0
    ) {
      totalBps += Math.round(slice.dynamicismScoreSumBps);
      totalCount += Math.round(slice.dynamicismScoreCount);
    }
  }

  if (totalCount === 0) {
    return null;
  }
  return totalBps / (100 * totalCount);
}

/** Sums raw effective volume (`mEffKg * reps`) across all completed sets in a session. */
export function computeSessionTotalVolumeKg(
  session: WorkoutSession,
  exercisesById: Readonly<Record<string, Exercise>>,
  bodyweightKg: number = REF_BODYWEIGHT_KG,
): number {
  let total = 0;
  for (const sessionExercise of session.exercises) {
    const exercise = exercisesById[sessionExercise.exerciseId];
    if (exercise === undefined) {
      continue;
    }
    total += computeExerciseRawVolumeKg(exercise, sessionExercise.sets, bodyweightKg);
  }
  return total;
}

function parseIsoMs(iso: string | null): number {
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

function compareTimestampedDesc(a: TimestampedSession, b: TimestampedSession): number {
  if (a.completedMs !== b.completedMs) {
    return b.completedMs - a.completedMs;
  }
  if (a.startedMs !== b.startedMs) {
    return b.startedMs - a.startedMs;
  }
  return compareStringsAsc(b.session.id, a.session.id);
}

function compareTimestampedAsc(a: TimestampedSession, b: TimestampedSession): number {
  return compareTimestampedDesc(b, a);
}

function computeExerciseBestE1rm(
  exercise: Exercise,
  sets: readonly LoggedSet[],
  bodyweightKg: number,
): number | null {
  const unit = exercise.equivalenceFactors.loggingUnit ?? 'reps';
  if (unit !== 'reps') {
    return null;
  }
  let best: number | null = null;
  for (const set of sets) {
    if (!set.completed || !Number.isFinite(set.reps) || set.reps < 1) {
      continue;
    }
    const mEffKg = computeEffectiveMassKg(exercise, set, bodyweightKg);
    const mBilatKg =
      exercise.laterality === 'unilateral' && (set.side ?? 'both') !== 'both' ? mEffKg * 2 : mEffKg;
    const e1rm = estimateDynamicismE1rm(mBilatKg, set.reps, unit);
    if (e1rm !== null && (best === null || e1rm > best)) {
      best = e1rm;
    }
  }
  return best;
}

/** Normalized EWMA over newest-first values (`w_i = (1 - α)^i`, zero `Math.pow`). */
function computeEwmaNewestFirst(values: readonly number[]): number {
  let weight = 1.0;
  let weightedSum = 0;
  let weightTotal = 0;
  for (const value of values) {
    weightedSum += value * weight;
    weightTotal += weight;
    weight *= EWMA_DECAY;
  }
  return weightTotal > 0 ? weightedSum / weightTotal : 0;
}

function computeMedian(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function groupSetsByExerciseId(session: WorkoutSession): Map<string, LoggedSet[]> {
  const grouped = new Map<string, LoggedSet[]>();
  for (const se of session.exercises) {
    let bucket = grouped.get(se.exerciseId);
    if (bucket === undefined) {
      bucket = [];
      grouped.set(se.exerciseId, bucket);
    }
    for (const set of se.sets) {
      bucket.push(set);
    }
  }
  return grouped;
}

function countCompletedSets(
  session: WorkoutSession,
  exercisesById: Readonly<Record<string, Exercise>>,
): number {
  let count = 0;
  for (const se of session.exercises) {
    if (exercisesById[se.exerciseId] === undefined) {
      continue;
    }
    for (const set of se.sets) {
      if (set.completed && Number.isFinite(set.reps) && set.reps >= 1) {
        count += 1;
      }
    }
  }
  return count;
}

function computeTransferredE1rm(source: DirectBaseline, targetExercise: Exercise): number | null {
  const sourceUnit = source.exercise.equivalenceFactors.loggingUnit ?? 'reps';
  const targetUnit = targetExercise.equivalenceFactors.loggingUnit ?? 'reps';
  if (sourceUnit !== 'reps' || targetUnit !== 'reps' || source.refE1rmKg === null) {
    return null;
  }
  const targetKappa = computeKappa(targetExercise.equivalenceFactors);
  if (targetKappa <= 0) {
    return null;
  }
  const sourceKappa = computeKappa(source.exercise.equivalenceFactors);
  return source.refE1rmKg * (sourceKappa / targetKappa);
}

function buildColdStartRecord(
  recordId: string,
  sessionId: string,
  computedAt: string,
  totalCompletedSets: number,
  totalEffortVolumeKg: number,
  enableFreshness: boolean,
): DynamicismRecord {
  const score = round2(
    COLD_START_BASE_SCORE * Math.min(1.0, totalCompletedSets / COLD_START_FULL_SETS),
  );
  const effortRatio = totalCompletedSets > 0 ? 1.0 : 0;
  if (!enableFreshness) {
    const breakdown: DynamicismBreakdown = {
      effortScore: score,
      effortRatio,
      effortEquivalentVolumeKg: totalEffortVolumeKg,
      baselineEquivalentVolumeKg: totalEffortVolumeKg,
      isColdStartBaseline: true,
      coldStartTier: 1,
    };
    return {
      id: recordId,
      scope: 'session',
      targetId: sessionId,
      score,
      scoreBps: toScoreBps(score),
      effortEquivalentVolumeKg: totalEffortVolumeKg,
      computedAt,
      breakdown,
    };
  }

  const freshnessBand = totalCompletedSets >= COLD_START_FULL_SETS ? 'high' : 'normal';
  const breakdown: DynamicismBreakdown = {
    effortScore: score,
    effortRatio,
    effortEquivalentVolumeKg: totalEffortVolumeKg,
    baselineEquivalentVolumeKg: totalEffortVolumeKg,
    isColdStartBaseline: true,
    coldStartTier: 1,
    tauWeeks: 0,
    freshnessBonus: 0,
    stagnationPenalty: 0,
    regressionPenalty: 0,
    freshnessBand,
    lowBandReason: null,
    swapPriorityWeight: 1.0,
  };
  return {
    id: recordId,
    scope: 'session',
    targetId: sessionId,
    score,
    scoreBps: toScoreBps(score),
    effortEquivalentVolumeKg: totalEffortVolumeKg,
    noveltyComponent: 0,
    progressionComponent: 0,
    freshnessBand,
    lowBandReason: null,
    sessionsSinceLastShuffle: 0,
    computedAt,
    breakdown,
  };
}

/**
 * Scores one session under the Dynamicism P0 engine (ADR-003 §2.1):
 * - Queries strictly prior completed sessions (`completedAt < session.completedAt`),
 *   bounded to the last 90 days and at most 12 matching sessions per exercise.
 * - Applies S1 cold-start calibration, S2 `0.75` damping, Tier 1 EWMA (`α = 0.35`),
 *   Tier 2 swap transfer / movement-pattern median, and `+15%` unmatched bonus cap.
 */
export function scoreSessionDynamicism(input: ScoreSessionDynamicismInput): DynamicismRecord {
  const { recordId, session, exercisesById, historyWindow, computedAt } = input;
  const enableFreshness = input.enableFreshness === true;
  const bw =
    input.referenceBodyweightKg !== undefined &&
    Number.isFinite(input.referenceBodyweightKg) &&
    input.referenceBodyweightKg >= 0
      ? input.referenceBodyweightKg
      : REF_BODYWEIGHT_KG;

  const sessionCompletedMs = parseIsoMs(session.completedAt ?? session.startedAt);
  const priorInWindow: TimestampedSession[] = [];
  if (Number.isFinite(sessionCompletedMs)) {
    for (const candidate of historyWindow) {
      if (candidate.id === session.id || candidate.status !== 'completed') {
        continue;
      }
      const completedMs = parseIsoMs(candidate.completedAt);
      if (!Number.isFinite(completedMs) || completedMs >= sessionCompletedMs) {
        continue;
      }
      if (sessionCompletedMs - completedMs > MAX_HISTORY_WINDOW_MS) {
        continue;
      }
      const startedMs = parseIsoMs(candidate.startedAt);
      priorInWindow.push({
        session: candidate,
        completedMs,
        startedMs: Number.isFinite(startedMs) ? startedMs : completedMs,
      });
    }
    priorInWindow.sort(compareTimestampedDesc);
  }

  const currentSetsByExercise = groupSetsByExerciseId(session);
  // Ensure skipped planned exercises listed in shuffle metadata remain in the denominator.
  const swappedFromByExerciseId = new Map<string, string>();
  if (session.shuffleMetadata !== null) {
    for (const change of session.shuffleMetadata.changes) {
      if (change.originalExerciseId !== change.proposedExerciseId) {
        swappedFromByExerciseId.set(change.proposedExerciseId, change.originalExerciseId);
      }
      if (!currentSetsByExercise.has(change.proposedExerciseId)) {
        currentSetsByExercise.set(change.proposedExerciseId, []);
      }
    }
  }

  const totalCompletedSets = countCompletedSets(session, exercisesById);

  if (priorInWindow.length === 0) {
    let coldStartEv = 0;
    for (const [exerciseId, sets] of currentSetsByExercise.entries()) {
      const exercise = exercisesById[exerciseId];
      if (exercise === undefined) {
        continue;
      }
      const selfRefE1rm = computeExerciseBestE1rm(exercise, sets, bw);
      coldStartEv += computeExerciseEffortVolume(exercise, sets, bw, selfRefE1rm);
    }
    return buildColdStartRecord(
      recordId,
      session.id,
      computedAt,
      totalCompletedSets,
      coldStartEv,
      enableFreshness,
    );
  }

  // Collect up to 12 most recent matching occurrences per exercise within the 90-day window.
  const evHistoryByExercise = new Map<string, number[]>();
  const e1rmHistoryByExercise = new Map<string, number[]>();
  for (const entry of priorInWindow) {
    const priorGrouped = groupSetsByExerciseId(entry.session);
    for (const [exerciseId, sets] of priorGrouped.entries()) {
      const exercise = exercisesById[exerciseId];
      if (exercise === undefined) {
        continue;
      }
      const existingEvs = evHistoryByExercise.get(exerciseId);
      if (existingEvs !== undefined && existingEvs.length >= MAX_HISTORY_SESSIONS) {
        continue;
      }
      const bestE1rm = computeExerciseBestE1rm(exercise, sets, bw);
      const priorEv = computeExerciseEffortVolume(exercise, sets, bw, bestE1rm);
      if (priorEv <= 0) {
        continue;
      }
      if (existingEvs === undefined) {
        evHistoryByExercise.set(exerciseId, [priorEv]);
      } else {
        existingEvs.push(priorEv);
      }
      if (bestE1rm !== null && bestE1rm > 0) {
        const existingE1rms = e1rmHistoryByExercise.get(exerciseId);
        if (existingE1rms === undefined) {
          e1rmHistoryByExercise.set(exerciseId, [bestE1rm]);
        } else if (existingE1rms.length < MAX_HISTORY_SESSIONS) {
          existingE1rms.push(bestE1rm);
        }
      }
    }
  }

  const directBaselineByExercise = new Map<string, DirectBaseline>();
  const patternEvLists = new Map<MovementPattern, number[]>();
  const patternE1rmKappaLists = new Map<MovementPattern, number[]>();

  for (const [exerciseId, evList] of evHistoryByExercise.entries()) {
    const exercise = exercisesById[exerciseId];
    if (exercise === undefined) {
      continue;
    }
    const evBase = computeEwmaNewestFirst(evList);
    const e1rmList = e1rmHistoryByExercise.get(exerciseId);
    const refE1rmKg =
      e1rmList !== undefined && e1rmList.length > 0 ? computeEwmaNewestFirst(e1rmList) : null;
    directBaselineByExercise.set(exerciseId, { exercise, evBase, refE1rmKg });

    let patternEvs = patternEvLists.get(exercise.movementPattern);
    if (patternEvs === undefined) {
      patternEvs = [];
      patternEvLists.set(exercise.movementPattern, patternEvs);
    }
    patternEvs.push(evBase);

    if (refE1rmKg !== null && (exercise.equivalenceFactors.loggingUnit ?? 'reps') === 'reps') {
      let patternProducts = patternE1rmKappaLists.get(exercise.movementPattern);
      if (patternProducts === undefined) {
        patternProducts = [];
        patternE1rmKappaLists.set(exercise.movementPattern, patternProducts);
      }
      patternProducts.push(refE1rmKg * computeKappa(exercise.equivalenceFactors));
    }
  }

  const resolveBaseline = (exercise: Exercise): ResolvedBaseline | null => {
    const evHistory = evHistoryByExercise.get(exercise.id) ?? [];
    const direct = directBaselineByExercise.get(exercise.id);
    const swappedFromId = swappedFromByExerciseId.get(exercise.id);
    const sourceDirect =
      swappedFromId !== undefined ? directBaselineByExercise.get(swappedFromId) : undefined;

    if (evHistory.length >= 2 && direct !== undefined) {
      return { evBase: direct.evBase, refE1rmKg: direct.refE1rmKg };
    }

    if (evHistory.length === 1 && direct !== undefined) {
      if (sourceDirect !== undefined) {
        const transferredE1rm = computeTransferredE1rm(sourceDirect, exercise);
        const blendedE1rm =
          direct.refE1rmKg !== null && transferredE1rm !== null
            ? 0.5 * direct.refE1rmKg + 0.5 * transferredE1rm
            : (direct.refE1rmKg ?? transferredE1rm);
        return {
          evBase: 0.5 * direct.evBase + 0.5 * sourceDirect.evBase,
          refE1rmKg: blendedE1rm,
        };
      }
      return { evBase: direct.evBase, refE1rmKg: direct.refE1rmKg };
    }

    if (sourceDirect !== undefined) {
      return {
        evBase: sourceDirect.evBase,
        refE1rmKg: computeTransferredE1rm(sourceDirect, exercise),
      };
    }

    const patternEvs = patternEvLists.get(exercise.movementPattern);
    if (patternEvs !== undefined && patternEvs.length > 0) {
      const unit = exercise.equivalenceFactors.loggingUnit ?? 'reps';
      const patternProducts = patternE1rmKappaLists.get(exercise.movementPattern);
      const kappa = computeKappa(exercise.equivalenceFactors);
      const refE1rmKg =
        unit === 'reps' && patternProducts !== undefined && patternProducts.length > 0 && kappa > 0
          ? computeMedian(patternProducts) / kappa
          : null;
      return { evBase: computeMedian(patternEvs), refE1rmKg };
    }

    return null;
  };

  let planMatchedEv = 0;
  let planBaseEv = 0;
  let unmatchedBonusEv = 0;

  for (const [exerciseId, sets] of currentSetsByExercise.entries()) {
    const exercise = exercisesById[exerciseId];
    if (exercise === undefined) {
      continue;
    }
    const baseline = resolveBaseline(exercise);
    if (baseline !== null) {
      planMatchedEv += computeExerciseEffortVolume(exercise, sets, bw, baseline.refE1rmKg);
      planBaseEv += baseline.evBase;
    } else {
      const selfRefE1rm = computeExerciseBestE1rm(exercise, sets, bw);
      unmatchedBonusEv += computeExerciseEffortVolume(exercise, sets, bw, selfRefE1rm);
    }
  }

  const totalEffortVolumeKg = planMatchedEv + unmatchedBonusEv;
  if (planBaseEv <= 0) {
    return buildColdStartRecord(
      recordId,
      session.id,
      computedAt,
      totalCompletedSets,
      totalEffortVolumeKg,
      enableFreshness,
    );
  }

  const cappedBonusEv = Math.min(unmatchedBonusEv, UNMATCHED_BONUS_CAP_RATIO * planBaseEv);
  const rawEffortRatio = (planMatchedEv + cappedBonusEv) / planBaseEv;
  const isS2 = priorInWindow.length === 1;
  const effortRatio = isS2
    ? Math.max(0, 1.0 + S2_DAMPING * (rawEffortRatio - 1.0))
    : rawEffortRatio;
  const effortScore = round2(scoreFromEffortRatio(effortRatio));
  const coldStartTier: 2 | 3 = isS2 ? 2 : 3;

  if (!enableFreshness) {
    const breakdown: DynamicismBreakdown = {
      effortScore,
      effortRatio,
      effortEquivalentVolumeKg: totalEffortVolumeKg,
      baselineEquivalentVolumeKg: planBaseEv,
      isColdStartBaseline: false,
      coldStartTier,
    };

    return {
      id: recordId,
      scope: 'session',
      targetId: session.id,
      score: effortScore,
      scoreBps: toScoreBps(effortScore),
      effortEquivalentVolumeKg: totalEffortVolumeKg,
      computedAt,
      breakdown,
    };
  }

  const exposure = deriveSessionFreshnessExposure(
    session,
    priorInWindow.map((entry) => entry.session),
    exercisesById,
    bw,
  );
  const adjusted = computeFreshnessAdjustment({
    effortScore,
    daysSinceLastShuffle: exposure.daysSinceLastShuffle,
    sessionsSinceLastShuffle: exposure.sessionsSinceLastShuffle,
    isShuffledSlot: exposure.isShuffledSlot,
    progressDelta: exposure.progressDelta,
    preShuffleAppearances12: exposure.preShuffleAppearances12,
    swapMuscleOverlap: exposure.swapMuscleOverlap,
    consecutiveChurnShuffles: exposure.consecutiveChurnShuffles,
  });

  const breakdown: DynamicismBreakdown = {
    effortScore,
    effortRatio,
    effortEquivalentVolumeKg: totalEffortVolumeKg,
    baselineEquivalentVolumeKg: planBaseEv,
    isColdStartBaseline: false,
    coldStartTier,
    tauWeeks: adjusted.tauWeeks,
    freshnessBonus: adjusted.freshnessBonus,
    stagnationPenalty: adjusted.stagnationPenalty,
    regressionPenalty: adjusted.regressionPenalty,
    freshnessBand: adjusted.freshnessBand,
    lowBandReason: adjusted.lowBandReason,
    swapPriorityWeight: adjusted.swapPriorityWeight,
  };

  return {
    id: recordId,
    scope: 'session',
    targetId: session.id,
    score: adjusted.score,
    scoreBps: adjusted.scoreBps,
    effortEquivalentVolumeKg: totalEffortVolumeKg,
    noveltyComponent: adjusted.freshnessBonus,
    progressionComponent: exposure.progressDelta,
    freshnessBand: adjusted.freshnessBand,
    lowBandReason: adjusted.lowBandReason,
    sessionsSinceLastShuffle: exposure.sessionsSinceLastShuffle,
    computedAt,
    breakdown,
  };
}

/**
 * Chronologically replays completed sessions (oldest to newest), refreshing
 * `totalVolumeKg`, `dynamicismScore`, and `dynamicismBreakdown` (FR-DYN-005).
 * Preserves the input array ordering in the returned list.
 */
export function recomputeSessionHistory(
  sessions: readonly WorkoutSession[],
  exercisesById: Readonly<Record<string, Exercise>>,
  bodyweightKg: number = REF_BODYWEIGHT_KG,
  options?: { readonly enableFreshness?: boolean },
): readonly WorkoutSession[] {
  const enableFreshness = options?.enableFreshness ?? false;
  const completedEntries: TimestampedSession[] = [];
  for (const session of sessions) {
    if (session.status !== 'completed' || session.completedAt === null) {
      continue;
    }
    const completedMs = parseIsoMs(session.completedAt);
    const startedMs = parseIsoMs(session.startedAt);
    completedEntries.push({
      session,
      completedMs: Number.isFinite(completedMs) ? completedMs : 0,
      startedMs: Number.isFinite(startedMs) ? startedMs : 0,
    });
  }
  completedEntries.sort(compareTimestampedAsc);

  const priorCompleted: WorkoutSession[] = [];
  const recomputedById = new Map<string, WorkoutSession>();

  for (const entry of completedEntries) {
    const { session } = entry;
    const totalVolumeKg = computeSessionTotalVolumeKg(session, exercisesById, bodyweightKg);
    const record = scoreSessionDynamicism({
      recordId: session.id,
      session,
      exercisesById,
      historyWindow: priorCompleted,
      referenceBodyweightKg: bodyweightKg,
      computedAt: session.completedAt as string,
      enableFreshness,
    });
    const updated: WorkoutSession = {
      ...session,
      totalVolumeKg,
      dynamicismScore: record.score,
      dynamicismBreakdown: record.breakdown,
    };
    priorCompleted.push(updated);
    recomputedById.set(updated.id, updated);
  }

  return sessions.map((session) => recomputedById.get(session.id) ?? session);
}
