// Dependency injection composition root providing transport-agnostic repositories (NFR-PLAT-004).
// Uses expo-sqlite lazily on native iOS/Android, falling back cleanly to seeded in-memory
// repositories on web or if native SQLite initialization fails.

import React, { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { getTheme } from '../theme';
import { BackupService } from './BackupService';
import { LocalDynamicismService } from './LocalDynamicismService';
import { LocalShuffleService } from './LocalShuffleService';
import { InMemoryExerciseRepository } from './memory/InMemoryExerciseRepository';
import { InMemoryPreferencesRepository } from './memory/InMemoryPreferencesRepository';
import { InMemoryRoutineRepository } from './memory/InMemoryRoutineRepository';
import { InMemorySessionRepository } from './memory/InMemorySessionRepository';
import { openNativeSqliteContainer } from './openAppDatabase';
import type { ExerciseRepository, RoutineRepository, SessionRepository } from './repositories';
import { STARTER_TEMPLATES } from './seedTemplates';
import type { DynamicismService, ShuffleService } from './services';
import type { ExtendedPreferencesRepository } from './sqlite/SqlitePreferencesRepository';

export interface AppDataContainer {
  readonly mode: 'sqlite' | 'memory';
  readonly exercises: ExerciseRepository;
  readonly routines: RoutineRepository;
  readonly sessions: SessionRepository;
  readonly preferences: ExtendedPreferencesRepository;
  readonly dynamicism: DynamicismService;
  readonly shuffle: ShuffleService;
  readonly backup: BackupService;
  readonly resetForTests?: () => void;
}

const AppDataContext = createContext<AppDataContainer | null>(null);

function createMemoryContainer(onReset: () => void): AppDataContainer {
  const exercises = new InMemoryExerciseRepository();
  const routines = new InMemoryRoutineRepository(STARTER_TEMPLATES);
  const sessions = new InMemorySessionRepository();
  const preferences = new InMemoryPreferencesRepository();
  return {
    mode: 'memory',
    exercises,
    routines,
    sessions,
    preferences,
    dynamicism: new LocalDynamicismService(),
    shuffle: new LocalShuffleService(exercises),
    backup: new BackupService({ exercises, routines, sessions, preferences }),
    resetForTests: onReset,
  };
}

/**
 * Initializes the repository container and renders children once storage is ready.
 * Shows the B1 dark canvas during async bootstrap with zero raw color literals.
 */
export function DataProvider({ children }: { children: ReactNode }) {
  const [container, setContainer] = useState<AppDataContainer | null>(null);
  const [resetTick, setResetTick] = useState(0);

  useEffect(() => {
    let active = true;
    let closeDb: (() => Promise<void>) | null = null;

    const triggerReset = () => {
      setContainer(null);
      setResetTick((tick) => tick + 1);
    };

    async function init(): Promise<void> {
      if (Platform.OS === 'web') {
        if (active) {
          setContainer(createMemoryContainer(triggerReset));
        }
        return;
      }

      try {
        const opened = await openNativeSqliteContainer(() => active);
        if (!active) {
          if (opened !== null) {
            await opened.close().catch(() => undefined);
          }
          return;
        }
        if (opened === null) {
          setContainer(createMemoryContainer(triggerReset));
          return;
        }
        closeDb = opened.close;
        setContainer(opened.container);
      } catch (error) {
        console.warn(
          '[DataProvider] SQLite initialization failed; falling back to in-memory repositories.',
          error,
        );
        if (active) {
          setContainer(createMemoryContainer(triggerReset));
        }
      }
    }

    void init();

    return () => {
      active = false;
      if (closeDb !== null) {
        const close = closeDb;
        closeDb = null;
        void close().catch(() => undefined);
      }
    };
  }, [resetTick]);

  if (container === null) {
    const darkTheme = getTheme('dark');
    return <View style={{ flex: 1, backgroundColor: darkTheme.colors.bg.canvas }} />;
  }

  return <AppDataContext.Provider value={container}>{children}</AppDataContext.Provider>;
}

/**
 * Returns the active AppDataContainer from the nearest DataProvider.
 */
export function useAppData(): AppDataContainer {
  const value = useContext(AppDataContext);
  if (value === null) {
    throw new Error('useAppData must be used within a DataProvider.');
  }
  return value;
}
