// Lossless mass conversion helpers (FR-DAT-002, OD-05).
// Canonical internal weights remain immutable in kilograms (or integer grams);
// conversions to/from display units occur strictly at the UI boundary.

import type { UnitSystem } from './types';

/** Exact international avoirdupois conversion constant (lb -> kg). */
export const LB_TO_KG = 0.45359237 as const;

/** Exact inverse derived from LB_TO_KG (kg -> lb). */
export const KG_TO_LB = 1 / LB_TO_KG;

function assertNonNegativeFinite(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(
      `${label} must be a non-negative finite number, received ${String(value)}`,
    );
  }
}

function countStepDecimals(step: number): number {
  const text = String(step);
  const dotIndex = text.indexOf('.');
  if (dotIndex === -1) {
    return 0;
  }
  return text.length - dotIndex - 1;
}

/** Converts canonical kilograms into exact rounded integer grams for storage. */
export function kgToGrams(kg: number): number {
  assertNonNegativeFinite(kg, 'kg');
  return Math.round(kg * 1000);
}

/** Converts stored non-negative integer grams back into canonical kilograms. */
export function gramsToKg(grams: number): number {
  assertNonNegativeFinite(grams, 'grams');
  if (!Number.isInteger(grams)) {
    throw new RangeError(`grams must be an integer, received ${String(grams)}`);
  }
  return grams / 1000;
}

/** Converts canonical kilograms to pounds strictly for UI presentation. */
export function kgToLb(kg: number): number {
  assertNonNegativeFinite(kg, 'kg');
  return kg / LB_TO_KG;
}

/** Converts pound input into canonical kilograms at the input boundary. */
export function lbToKg(lb: number): number {
  assertNonNegativeFinite(lb, 'lb');
  return lb * LB_TO_KG;
}

/** Rounds a display weight to the nearest increment `step` without mutating canonical mass. */
export function roundDisplayWeight(value: number, step: number = 0.1): number {
  assertNonNegativeFinite(value, 'value');
  if (!Number.isFinite(step) || step <= 0) {
    throw new RangeError(`step must be a positive finite number, received ${String(step)}`);
  }
  const rounded = Math.round(value / step) * step;
  const decimals = countStepDecimals(step);
  return decimals > 0 ? Number(rounded.toFixed(decimals)) : rounded;
}

/** Formats canonical `kg` into a display string in the active `unit` without mutating `kg`. */
export function formatWeightFromKg(kg: number, unit: UnitSystem, decimals?: number): string {
  assertNonNegativeFinite(kg, 'kg');
  const resolvedDecimals = decimals ?? (unit === 'lb' ? 1 : 2);
  if (!Number.isInteger(resolvedDecimals) || resolvedDecimals < 0 || resolvedDecimals > 6) {
    throw new RangeError(
      `decimals must be an integer between 0 and 6, received ${String(resolvedDecimals)}`,
    );
  }
  const converted = unit === 'lb' ? kgToLb(kg) : kg;
  return converted.toFixed(resolvedDecimals);
}
