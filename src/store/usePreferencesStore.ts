// Repository-mediated Zustand preferences store (NFR-PLAT-004).
// All persistence flows through ExtendedPreferencesRepository; zero SQLite imports.

import { create } from 'zustand';

import {
  DEFAULT_APP_PREFERENCES,
  type AppPreferences,
  type ExtendedPreferencesRepository,
} from '../data';
import type { UnitSystem } from '../domain';
import type { ThemeMode } from '../theme';

export interface PreferencesStoreState {
  readonly preferences: AppPreferences;
  readonly hydrated: boolean;
  readonly repo: ExtendedPreferencesRepository | null;
  readonly hydrate: (repo: ExtendedPreferencesRepository) => Promise<AppPreferences>;
  readonly updatePreferences: (patch: Partial<AppPreferences>) => Promise<AppPreferences>;
  readonly completeOnboarding: (patch?: Partial<AppPreferences>) => Promise<AppPreferences>;
  readonly setThemeMode: (mode: ThemeMode) => Promise<AppPreferences>;
  readonly setUnitSystem: (unit: UnitSystem) => Promise<AppPreferences>;
}

export const usePreferencesStore = create<PreferencesStoreState>()((set, get) => {
  // Guards async hydrate/update completions against overwriting newer in-flight state.
  let activeRequestId = 0;

  return {
    preferences: DEFAULT_APP_PREFERENCES,
    hydrated: false,
    repo: null,

    async hydrate(repo) {
      const requestId = ++activeRequestId;
      set({ repo });
      const fetched = await repo.getAppPreferences();
      if (get().repo === repo) {
        if (requestId === activeRequestId) {
          set({ preferences: fetched, hydrated: true });
        } else if (!get().hydrated) {
          set({ hydrated: true });
        }
      }
      return fetched;
    },

    async updatePreferences(patch) {
      const previous = get().preferences;
      const optimistic: AppPreferences = { ...previous, ...patch };
      const requestId = ++activeRequestId;
      set({ preferences: optimistic });

      const repo = get().repo;
      if (!repo) {
        return optimistic;
      }

      try {
        const persisted = await repo.updateAppPreferences(patch);
        if (requestId === activeRequestId) {
          set({ preferences: persisted });
        }
        return persisted;
      } catch (error) {
        if (requestId === activeRequestId) {
          set({ preferences: previous });
        }
        throw error;
      }
    },

    completeOnboarding(patch) {
      return get().updatePreferences({ ...patch, onboardingCompleted: true });
    },

    setThemeMode(mode) {
      return get().updatePreferences({ themeMode: mode });
    },

    setUnitSystem(unit) {
      return get().updatePreferences({ unitSystem: unit });
    },
  };
});
