// Pure-TS weekly streak calculation and Dashboard volume formatting (DES-001, FR-DYN-001).
// Zero React, Expo, Node I/O, locale-dependent formatting, or non-deterministic globals.

import { type UnitSystem, type WorkoutSession } from '../types';
import { kgToLb } from '../units';

const MS_PER_DAY = 86_400_000;

export interface WeeklyStreakSummary {
  /** 7 booleans ordered Monday (`[0]`) through Sunday (`[6]`) in the UTC week of `nowIso`. */
  readonly activeDays: readonly boolean[];
  /** Total completed sessions occurring within that UTC week. */
  readonly completedCount: number;
}

/**
 * Computes the UTC Monday–Sunday streak indicator flags and completed session count
 * for the week containing `nowIso`.
 */
export function computeWeeklyStreakDays(
  completedSessions: readonly WorkoutSession[],
  nowIso: string,
): WeeklyStreakSummary {
  const activeDays: boolean[] = [false, false, false, false, false, false, false];
  const nowDate = new Date(nowIso);
  if (Number.isNaN(nowDate.getTime())) {
    return { activeDays, completedCount: 0 };
  }

  const utcDay = nowDate.getUTCDay();
  const mondayOffset = (utcDay + 6) % 7;
  const weekStartMs = Date.UTC(
    nowDate.getUTCFullYear(),
    nowDate.getUTCMonth(),
    nowDate.getUTCDate() - mondayOffset,
  );
  const weekEndMs = weekStartMs + 7 * MS_PER_DAY;

  let completedCount = 0;
  for (const session of completedSessions) {
    if (session.status !== 'completed' || session.completedAt === null) {
      continue;
    }
    const completedMs = Date.parse(session.completedAt);
    if (!Number.isFinite(completedMs) || completedMs < weekStartMs || completedMs >= weekEndMs) {
      continue;
    }
    const dayIndex = Math.floor((completedMs - weekStartMs) / MS_PER_DAY);
    activeDays[dayIndex] = true;
    completedCount += 1;
  }

  return { activeDays, completedCount };
}

function formatIntegerWithCommas(value: number): string {
  const digits = String(Math.round(value));
  let formatted = '';
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) {
      formatted += ',';
    }
    formatted += digits[i];
  }
  return formatted;
}

/**
 * Formats cumulative Dashboard volume with deterministic ASCII comma separators
 * and the active unit suffix (e.g., `"142,800 lb"`, `"0 kg"`).
 */
export function formatDashboardVolume(totalVolumeKg: number, unitSystem: UnitSystem): string {
  if (!Number.isFinite(totalVolumeKg) || totalVolumeKg <= 0) {
    return `0 ${unitSystem}`;
  }
  const converted = unitSystem === 'lb' ? kgToLb(totalVolumeKg) : totalVolumeKg;
  return `${formatIntegerWithCommas(converted)} ${unitSystem}`;
}
