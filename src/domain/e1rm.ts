// Epley e1RM and Dynamicism endurance taper helpers (BRD-001 §5.2, RES-003 §2.1, OC-05).
// Pure rational arithmetic only: zero transcendental calls (NFR-SAFE-002).

import type { LoggingUnit } from './types';

/** Upper repetition boundary for Personal Record Epley e1RM calculation. */
export const MAX_EPLEY_PR_REPS = 15 as const;

/** Repetition cap where Dynamicism endurance taper flattens to 1.75. */
export const MAX_TAPER_REPS = 30 as const;

/**
 * Continuous repetition multiplier used by Dynamicism effort estimation:
 * - `reps <= 1`: `1.0`
 * - `2 <= reps <= 15`: `1.0 + reps / 30` (1.5000 at 15)
 * - `reps > 15`: `1.5 + (min(reps, 30) - 15) / 60` (capped flat at 1.7500 from 30+)
 */
export function dynamicismRepMultiplier(reps: number): number {
  if (!Number.isFinite(reps) || reps <= 1) {
    return 1.0;
  }
  if (reps <= MAX_EPLEY_PR_REPS) {
    return 1.0 + reps / 30;
  }
  const cappedReps = reps < MAX_TAPER_REPS ? reps : MAX_TAPER_REPS;
  return 1.5 + (cappedReps - MAX_EPLEY_PR_REPS) / 60;
}

/**
 * Strict Epley e1RM for Personal Records (`1 <= reps <= 15`, `loggingUnit === 'reps'`).
 * Returns `null` for non-reps logging units (`seconds`, `meters`), invalid weights,
 * or out-of-range reps.
 */
export function estimateE1rm(
  weightKg: number,
  reps: number,
  loggingUnit: LoggingUnit = 'reps',
): number | null {
  if (loggingUnit !== 'reps') {
    return null;
  }
  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    return null;
  }
  if (!Number.isFinite(reps) || reps < 1 || reps > MAX_EPLEY_PR_REPS) {
    return null;
  }
  if (reps === 1) {
    return weightKg;
  }
  return weightKg * (1 + reps / 30);
}

/**
 * Dynamicism internal e1RM incorporating the continuous endurance taper for `reps > 15`.
 * Returns `null` for non-reps logging units (`seconds`, `meters`), non-positive weights,
 * or `reps < 1`.
 */
export function estimateDynamicismE1rm(
  weightKg: number,
  reps: number,
  loggingUnit: LoggingUnit = 'reps',
): number | null {
  if (loggingUnit !== 'reps') {
    return null;
  }
  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    return null;
  }
  if (!Number.isFinite(reps) || reps < 1) {
    return null;
  }
  return weightKg * dynamicismRepMultiplier(reps);
}
