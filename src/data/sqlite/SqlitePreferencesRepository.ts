// Driver-agnostic SQLite PreferencesRepository backed by SqlExecutor (NFR-PLAT-004).
// Persists the singleton user_preferences row (id = 1) introduced in 0001_initial and extended
// with onboarding_completed and theme_mode in 0002_onboarding_flag.

import {
  REF_BODYWEIGHT_KG,
  type ShuffleIntensity,
  type UnitSystem,
  type UserPreferences,
} from '../../domain';
import type { SqlExecutor } from '../migrations/types';
import type { PreferencesRepository } from '../repositories';

export interface AppPreferences extends UserPreferences {
  readonly onboardingCompleted: boolean;
  readonly themeMode: 'dark' | 'light';
}

export interface ExtendedPreferencesRepository extends PreferencesRepository {
  getAppPreferences(): Promise<AppPreferences>;
  updateAppPreferences(patch: Partial<AppPreferences>): Promise<AppPreferences>;
}

/**
 * Default preferences aligned with approved DES-001 mocks (LB | REPS, Dark AMOLED).
 */
export const DEFAULT_APP_PREFERENCES: AppPreferences = Object.freeze({
  unitSystem: 'lb',
  defaultRestSeconds: 90,
  defaultShuffleIntensity: 'balanced',
  referenceBodyweightKg: REF_BODYWEIGHT_KG,
  onboardingCompleted: false,
  themeMode: 'dark',
});

type PreferencesRow = {
  unit_system: string;
  default_rest_seconds: number;
  default_shuffle_intensity: string;
  reference_bodyweight_grams: number;
  onboarding_completed: number;
  theme_mode: string;
};

const SELECT_PREFERENCES_SQL = `
SELECT
  unit_system,
  default_rest_seconds,
  default_shuffle_intensity,
  reference_bodyweight_grams,
  onboarding_completed,
  theme_mode
FROM user_preferences
WHERE id = 1;
`.trim();

const UPSERT_PREFERENCES_SQL = `
INSERT INTO user_preferences (
  id,
  unit_system,
  default_rest_seconds,
  default_shuffle_intensity,
  reference_bodyweight_grams,
  onboarding_completed,
  theme_mode,
  updated_at
) VALUES (1, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  unit_system = excluded.unit_system,
  default_rest_seconds = excluded.default_rest_seconds,
  default_shuffle_intensity = excluded.default_shuffle_intensity,
  reference_bodyweight_grams = excluded.reference_bodyweight_grams,
  onboarding_completed = excluded.onboarding_completed,
  theme_mode = excluded.theme_mode,
  updated_at = excluded.updated_at;
`.trim();

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/** Rounds kg to integer grams and back so in-memory and SQLite values match identically. */
export function normalizeBodyweightKg(kg: number): number {
  return Math.round(kg * 1000) / 1000;
}

export function toUserPreferences(prefs: AppPreferences): UserPreferences {
  return {
    unitSystem: prefs.unitSystem,
    defaultRestSeconds: prefs.defaultRestSeconds,
    defaultShuffleIntensity: prefs.defaultShuffleIntensity,
    referenceBodyweightKg: prefs.referenceBodyweightKg,
  };
}

export function pickUserPreferencesPatch(patch: Partial<UserPreferences>): Partial<AppPreferences> {
  const clean: {
    unitSystem?: UnitSystem;
    defaultRestSeconds?: number;
    defaultShuffleIntensity?: ShuffleIntensity;
    referenceBodyweightKg?: number;
  } = {};

  if (hasOwn(patch, 'unitSystem') && patch.unitSystem !== undefined) {
    clean.unitSystem = patch.unitSystem;
  }
  if (hasOwn(patch, 'defaultRestSeconds') && patch.defaultRestSeconds !== undefined) {
    clean.defaultRestSeconds = patch.defaultRestSeconds;
  }
  if (hasOwn(patch, 'defaultShuffleIntensity') && patch.defaultShuffleIntensity !== undefined) {
    clean.defaultShuffleIntensity = patch.defaultShuffleIntensity;
  }
  if (hasOwn(patch, 'referenceBodyweightKg')) {
    clean.referenceBodyweightKg = patch.referenceBodyweightKg;
  }

  return clean;
}

export function mergeAppPreferences(
  current: AppPreferences,
  patch: Partial<AppPreferences>,
): AppPreferences {
  const rawBodyweightKg = hasOwn(patch, 'referenceBodyweightKg')
    ? (patch.referenceBodyweightKg ?? REF_BODYWEIGHT_KG)
    : (current.referenceBodyweightKg ?? REF_BODYWEIGHT_KG);

  return {
    unitSystem: patch.unitSystem ?? current.unitSystem,
    defaultRestSeconds: patch.defaultRestSeconds ?? current.defaultRestSeconds,
    defaultShuffleIntensity: patch.defaultShuffleIntensity ?? current.defaultShuffleIntensity,
    referenceBodyweightKg: normalizeBodyweightKg(rawBodyweightKg),
    onboardingCompleted: patch.onboardingCompleted ?? current.onboardingCompleted,
    themeMode: patch.themeMode ?? current.themeMode,
  };
}

function mapPreferencesRow(row: PreferencesRow): AppPreferences {
  return {
    unitSystem: row.unit_system as UnitSystem,
    defaultRestSeconds: row.default_rest_seconds,
    defaultShuffleIntensity: row.default_shuffle_intensity as ShuffleIntensity,
    referenceBodyweightKg: row.reference_bodyweight_grams / 1000,
    onboardingCompleted: row.onboarding_completed === 1,
    themeMode: row.theme_mode as 'dark' | 'light',
  };
}

/**
 * SQLite-backed implementation of ExtendedPreferencesRepository operating over SqlExecutor.
 */
export class SqlitePreferencesRepository implements ExtendedPreferencesRepository {
  private readonly executor: SqlExecutor;
  private readonly nowIso: () => string;

  constructor(executor: SqlExecutor, nowIso: () => string = () => new Date().toISOString()) {
    this.executor = executor;
    this.nowIso = nowIso;
  }

  async get(): Promise<UserPreferences> {
    const prefs = await this.getAppPreferences();
    return toUserPreferences(prefs);
  }

  async update(patch: Partial<UserPreferences>): Promise<UserPreferences> {
    const updated = await this.updateAppPreferences(pickUserPreferencesPatch(patch));
    return toUserPreferences(updated);
  }

  async getAppPreferences(): Promise<AppPreferences> {
    const rows = await this.executor.getAll<PreferencesRow>(SELECT_PREFERENCES_SQL);
    const row = rows[0];
    if (row === undefined) {
      return { ...DEFAULT_APP_PREFERENCES };
    }
    return mapPreferencesRow(row);
  }

  async updateAppPreferences(patch: Partial<AppPreferences>): Promise<AppPreferences> {
    return this.executor.withTransaction(async (tx) => {
      const rows = await tx.getAll<PreferencesRow>(SELECT_PREFERENCES_SQL);
      const current = rows[0] === undefined ? DEFAULT_APP_PREFERENCES : mapPreferencesRow(rows[0]);
      const next = mergeAppPreferences(current, patch);
      const bodyweightGrams = Math.round((next.referenceBodyweightKg ?? REF_BODYWEIGHT_KG) * 1000);

      await tx.run(UPSERT_PREFERENCES_SQL, [
        next.unitSystem,
        next.defaultRestSeconds,
        next.defaultShuffleIntensity,
        bodyweightGrams,
        next.onboardingCompleted ? 1 : 0,
        next.themeMode,
        this.nowIso(),
      ]);

      return {
        ...next,
        referenceBodyweightKg: bodyweightGrams / 1000,
      };
    });
  }
}
