// Pure-TS effort-equivalence primitives for Dynamicism P0 (ADR-003 §2.1, §2.2.C, §2.3).
// Zero React, Expo, Node I/O, non-deterministic globals, or transcendental Math calls.

import { estimateDynamicismE1rm } from '../e1rm';
import {
  type EquivalenceFactors,
  type Exercise,
  type LoggedSet,
  REF_BODYWEIGHT_KG,
} from '../types';

const KAPPA_MIN = 0.4;
const KAPPA_MAX = 3.0;
const RPE_ANCHOR = 8.0;
const RPE_SLOPE = 0.075;
const PHI_RPE_MIN = 0.55;
const PHI_EPLEY_MIN = 0.5;
const PHI_MAX = 1.15;
const EPLEY_RATIO_CAP = 1.3;
const NON_REP_DIVISOR = 10;
const PRIMARY_MUSCLE_WEIGHT = 1.0;
const SECONDARY_MUSCLE_WEIGHT = 0.4;
const AGONIST_OVERLAP_THRESHOLD = 0.25;
const SUPERSET_FULL_REST_SECONDS = 90;
const SUPERSET_TOLERANCE_RATIO = 0.15;

export interface SupersetCandidateItem {
  readonly exercise: Exercise;
  readonly targetSets: number;
  readonly reps: number;
  readonly weightKg: number;
}

export interface SupersetEquivalenceInput {
  readonly originalExercise: Exercise;
  readonly originalTargetSets: number;
  readonly originalReps: number;
  readonly originalWeightKg: number;
  readonly pairedExercises: readonly [SupersetCandidateItem, SupersetCandidateItem];
  readonly intraSetRestSeconds: number;
  readonly referenceBodyweightKg: number;
}

export interface SupersetEquivalenceResult {
  readonly passed: boolean;
  readonly originalEffortVolumeKg: number;
  readonly proposedEffortVolumeKg: number;
  /** Percentage difference relative to original EV (e.g., `-1.18` means `-1.18%`). */
  readonly deltaPct: number;
  readonly densityMultiplier: number;
}

/** Clamps `value` to `[min, max]`, mapping `NaN` safely to `min`. */
export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value) || value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
}

/** Computes the clamped O(N) biomechanical equivalence multiplier `κ_e ∈ [0.40, 3.00]`. */
export function computeKappa(factors: EquivalenceFactors): number {
  const product =
    factors.leverageLoadFactor *
    factors.stabilizationFactor *
    factors.unilateralFactor *
    factors.romWorkFactor;
  if (!Number.isFinite(product)) {
    return 1.0;
  }
  return clamp(product, KAPPA_MIN, KAPPA_MAX);
}

function resolveBodyweightKg(bodyweightKg?: number): number {
  if (bodyweightKg !== undefined && Number.isFinite(bodyweightKg) && bodyweightKg >= 0) {
    return bodyweightKg;
  }
  return REF_BODYWEIGHT_KG;
}

function isUnilateralSingleSide(exercise: Exercise, set: LoggedSet): boolean {
  const side = set.side ?? 'both';
  return exercise.laterality === 'unilateral' && side !== 'both';
}

/**
 * Computes effective physical mass moved for a set (kg), accounting for per-hand
 * `loadMultiplier`, bodyweight/assisted ratios (clamped >= 0), and unilateral `sideFactor`.
 */
export function computeEffectiveMassKg(
  exercise: Exercise,
  set: LoggedSet,
  bodyweightKg: number = REF_BODYWEIGHT_KG,
): number {
  const bw = resolveBodyweightKg(bodyweightKg);
  const weightKg = Number.isFinite(set.weightKg) && set.weightKg >= 0 ? set.weightKg : 0;
  const factors = exercise.equivalenceFactors;
  const sideFactor =
    exercise.laterality === 'unilateral' && (set.side ?? 'both') === 'both' ? 2 : 1;

  let baseMassKg = 0;
  if (exercise.loadType === 'external') {
    baseMassKg = weightKg * factors.loadMultiplier;
  } else if (exercise.loadType === 'bodyweight') {
    baseMassKg = Math.max(0, factors.bodyweightRatio * bw + weightKg);
  } else {
    baseMassKg = Math.max(0, factors.bodyweightRatio * bw - weightKg);
  }

  return Number.isFinite(baseMassKg) ? sideFactor * baseMassKg : 0;
}

/** Converts `LoggedSet.reps` into rep-equivalents (`reps / 10` for holds and carries). */
export function computeRepEquiv(exercise: Exercise, set: LoggedSet): number {
  if (!Number.isFinite(set.reps) || set.reps <= 0) {
    return 0;
  }
  const unit = exercise.equivalenceFactors.loggingUnit ?? 'reps';
  return unit === 'seconds' || unit === 'meters' ? set.reps / NON_REP_DIVISOR : set.reps;
}

/**
 * Relative intensity factor `φ_int ∈ [0.50, 1.15]`:
 * - Priority 1: `rpe` (or `10 - rir`) -> `clamp(1 + 0.075 * (rpeEff - 8), 0.55, 1.15)`
 * - Priority 2: for `loggingUnit === 'reps'` with positive `refE1rmKg`, compares
 *   bilateral-equivalent `estimateDynamicismE1rm` against `refE1rmKg`
 * - Fallback: `1.00`
 */
export function computeIntensityFactor(
  exercise: Exercise,
  set: LoggedSet,
  mEffKg: number,
  refE1rmKg: number | null,
): number {
  const hasRpe = set.rpe !== undefined && Number.isFinite(set.rpe);
  const hasRir = set.rir !== undefined && Number.isFinite(set.rir);
  if (hasRpe || hasRir) {
    const rpeEff = hasRpe ? (set.rpe as number) : 10 - (set.rir as number);
    return clamp(1.0 + RPE_SLOPE * (rpeEff - RPE_ANCHOR), PHI_RPE_MIN, PHI_MAX);
  }

  const unit = exercise.equivalenceFactors.loggingUnit ?? 'reps';
  if (unit !== 'reps') {
    return 1.0;
  }
  if (refE1rmKg === null || !Number.isFinite(refE1rmKg) || refE1rmKg <= 0) {
    return 1.0;
  }
  if (!Number.isFinite(mEffKg) || mEffKg <= 0) {
    return 1.0;
  }

  // Evaluate e1RM on a bilateral-equivalent basis so left+right matches both.
  const mBilatKg = isUnilateralSingleSide(exercise, set) ? mEffKg * 2 : mEffKg;
  const e1rmEff = estimateDynamicismE1rm(mBilatKg, set.reps, unit);
  if (e1rmEff === null) {
    return 1.0;
  }

  const ratio = Math.min(e1rmEff / refE1rmKg, EPLEY_RATIO_CAP);
  return clamp(0.5 + 0.5 * ratio, PHI_EPLEY_MIN, PHI_MAX);
}

/** Computes Effort-Equivalent Volume (kg-eq) for one set (`0` if incomplete or `reps < 1`). */
export function computeSetEffortVolume(
  exercise: Exercise,
  set: LoggedSet,
  bodyweightKg: number = REF_BODYWEIGHT_KG,
  refE1rmKg: number | null = null,
): number {
  if (!set.completed || !Number.isFinite(set.reps) || set.reps < 1) {
    return 0;
  }
  const mEffKg = computeEffectiveMassKg(exercise, set, bodyweightKg);
  const repEquiv = computeRepEquiv(exercise, set);
  const kappa = computeKappa(exercise.equivalenceFactors);
  const phiInt = computeIntensityFactor(exercise, set, mEffKg, refE1rmKg);
  const ev = mEffKg * repEquiv * kappa * phiInt;
  return Number.isFinite(ev) && ev > 0 ? ev : 0;
}

/** Sums raw effective volume (`mEffKg * reps`) over completed sets with `reps >= 1`. */
export function computeExerciseRawVolumeKg(
  exercise: Exercise,
  sets: readonly LoggedSet[],
  bodyweightKg: number = REF_BODYWEIGHT_KG,
): number {
  let total = 0;
  for (const set of sets) {
    if (!set.completed || !Number.isFinite(set.reps) || set.reps < 1) {
      continue;
    }
    const mEffKg = computeEffectiveMassKg(exercise, set, bodyweightKg);
    const setVol = mEffKg * set.reps;
    if (Number.isFinite(setVol) && setVol > 0) {
      total += setVol;
    }
  }
  return total;
}

/** Sums Effort-Equivalent Volume (kg-eq) over all sets of an exercise. */
export function computeExerciseEffortVolume(
  exercise: Exercise,
  sets: readonly LoggedSet[],
  bodyweightKg: number = REF_BODYWEIGHT_KG,
  refE1rmKg: number | null = null,
): number {
  let total = 0;
  for (const set of sets) {
    total += computeSetEffortVolume(exercise, set, bodyweightKg, refE1rmKg);
  }
  return total;
}

function buildMuscleWeightMap(exercise: Exercise): Map<string, number> {
  const weights = new Map<string, number>();
  for (const muscle of exercise.secondaryMuscles) {
    const key = muscle.trim().toLowerCase();
    if (key.length > 0) {
      weights.set(key, SECONDARY_MUSCLE_WEIGHT);
    }
  }
  for (const muscle of exercise.primaryMuscles) {
    const key = muscle.trim().toLowerCase();
    if (key.length > 0) {
      weights.set(key, PRIMARY_MUSCLE_WEIGHT);
    }
  }
  return weights;
}

/** Computes weighted Jaccard muscle overlap `μ(a, b) ∈ [0, 1]` (primary `1.0`, secondary `0.4`). */
export function computeMuscleOverlap(a: Exercise, b: Exercise): number {
  const weightsA = buildMuscleWeightMap(a);
  const weightsB = buildMuscleWeightMap(b);
  const allMuscles = new Set<string>([...weightsA.keys(), ...weightsB.keys()]);
  let intersection = 0;
  let union = 0;
  for (const muscle of allMuscles) {
    const wA = weightsA.get(muscle) ?? 0;
    const wB = weightsB.get(muscle) ?? 0;
    intersection += Math.min(wA, wB);
    union += Math.max(wA, wB);
  }
  if (union <= 0) {
    return 0;
  }
  return clamp(intersection / union, 0, 1);
}

function computePrescribedEffortVolume(item: SupersetCandidateItem, bodyweightKg: number): number {
  if (
    !Number.isFinite(item.targetSets) ||
    item.targetSets <= 0 ||
    !Number.isFinite(item.reps) ||
    item.reps < 1
  ) {
    return 0;
  }
  const syntheticSet: LoggedSet = {
    id: '',
    sessionExerciseId: '',
    setIndex: 0,
    weightKg: item.weightKg,
    reps: item.reps,
    completed: true,
    completedAt: null,
    notes: '',
  };
  return item.targetSets * computeSetEffortVolume(item.exercise, syntheticSet, bodyweightKg, null);
}

/** Evaluates single-lift to superset EV equivalence within the `±15%` tolerance (ADR-003 §2.2.C). */
export function evaluateSupersetEquivalence(
  input: SupersetEquivalenceInput,
): SupersetEquivalenceResult {
  const bw = resolveBodyweightKg(input.referenceBodyweightKg);
  const originalEffortVolumeKg = computePrescribedEffortVolume(
    {
      exercise: input.originalExercise,
      targetSets: input.originalTargetSets,
      reps: input.originalReps,
      weightKg: input.originalWeightKg,
    },
    bw,
  );
  const [itemB, itemC] = input.pairedExercises;
  const evB = computePrescribedEffortVolume(itemB, bw);
  const evC = computePrescribedEffortVolume(itemC, bw);
  const overlap = computeMuscleOverlap(itemB.exercise, itemC.exercise);
  const overlapCoeff = overlap >= AGONIST_OVERLAP_THRESHOLD ? 0.1 : 0.05;
  const restSeconds = Number.isFinite(input.intraSetRestSeconds)
    ? input.intraSetRestSeconds
    : SUPERSET_FULL_REST_SECONDS;
  const restFactor = clamp(
    (SUPERSET_FULL_REST_SECONDS - restSeconds) / SUPERSET_FULL_REST_SECONDS,
    0,
    1,
  );
  const densityMultiplier = clamp(1.0 + overlapCoeff * restFactor, 1.0, 1.1);
  const proposedEffortVolumeKg = densityMultiplier * (evB + evC);

  if (originalEffortVolumeKg <= 0) {
    const exactZero = proposedEffortVolumeKg === 0;
    return {
      passed: exactZero,
      originalEffortVolumeKg: 0,
      proposedEffortVolumeKg,
      deltaPct: exactZero ? 0 : 100,
      densityMultiplier,
    };
  }

  const deltaRatio = (proposedEffortVolumeKg - originalEffortVolumeKg) / originalEffortVolumeKg;
  return {
    passed: Math.abs(deltaRatio) <= SUPERSET_TOLERANCE_RATIO,
    originalEffortVolumeKg,
    proposedEffortVolumeKg,
    deltaPct: deltaRatio * 100,
    densityMultiplier,
  };
}
