// Pure async in-memory ExtendedPreferencesRepository adapter for Expo Web fallback and previews.
// Mirrors SqlitePreferencesRepository merge and gram-rounding semantics.

import type { UserPreferences } from '../../domain';
import {
  DEFAULT_APP_PREFERENCES,
  mergeAppPreferences,
  pickUserPreferencesPatch,
  toUserPreferences,
  type AppPreferences,
  type ExtendedPreferencesRepository,
} from '../sqlite/SqlitePreferencesRepository';

/**
 * In-memory implementation of ExtendedPreferencesRepository defaulting to DEFAULT_APP_PREFERENCES.
 */
export class InMemoryPreferencesRepository implements ExtendedPreferencesRepository {
  private state: AppPreferences;

  constructor(initial: Partial<AppPreferences> = {}) {
    this.state = mergeAppPreferences(DEFAULT_APP_PREFERENCES, initial);
  }

  async get(): Promise<UserPreferences> {
    return toUserPreferences(this.state);
  }

  async update(patch: Partial<UserPreferences>): Promise<UserPreferences> {
    const updated = await this.updateAppPreferences(pickUserPreferencesPatch(patch));
    return toUserPreferences(updated);
  }

  async getAppPreferences(): Promise<AppPreferences> {
    return { ...this.state };
  }

  async updateAppPreferences(patch: Partial<AppPreferences>): Promise<AppPreferences> {
    this.state = mergeAppPreferences(this.state, patch);
    return { ...this.state };
  }
}
