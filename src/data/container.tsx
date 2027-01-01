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
import { runMigrations } from './migrations';
import type { ExerciseRepository, RoutineRepository, SessionRepository } from './repositories';
import { seedCatalog } from './seedCatalog';
import { seedStarterTemplates, STARTER_TEMPLATES } from './seedTemplates';
import type { DynamicismService, ShuffleService } from './services';
import { SqliteExerciseRepository } from './sqlite/SqliteExerciseRepository';
import {
  SqlitePreferencesRepository,
  type ExtendedPreferencesRepository,
} from './sqlite/SqlitePreferencesRepository';
import { SqliteRoutineRepository } from './sqlite/SqliteRoutineRepository';
import { SqliteSessionRepository } from './sqlite/SqliteSessionRepository';

const DATABASE_NAME = 'workout_shuffler.db';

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
    let openedDb: { closeAsync(): Promise<void> } | null = null;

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
        const [sqlite, { createExpoSqlExecutor }] = await Promise.all([
          import('expo-sqlite'),
          import('./sqlite/expoSqlExecutor'),
        ]);
        const db = await sqlite.openDatabaseAsync(DATABASE_NAME);
        if (!active) {
          await db.closeAsync().catch(() => undefined);
          return;
        }
        openedDb = db;

        await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
        const executor = createExpoSqlExecutor(db);
        await runMigrations(executor);
        await seedCatalog(executor);
        await seedStarterTemplates(executor);

        if (!active) {
          await db.closeAsync().catch(() => undefined);
          openedDb = null;
          return;
        }

        const exercises = new SqliteExerciseRepository(executor);
        const routines = new SqliteRoutineRepository(executor);
        const sessions = new SqliteSessionRepository(executor);
        const preferences = new SqlitePreferencesRepository(executor);
        setContainer({
          mode: 'sqlite',
          exercises,
          routines,
          sessions,
          preferences,
          dynamicism: new LocalDynamicismService(),
          shuffle: new LocalShuffleService(exercises),
          backup: new BackupService({ exercises, routines, sessions, preferences, executor }),
        });
      } catch (error) {
        if (openedDb !== null) {
          const dbToClose = openedDb;
          openedDb = null;
          await dbToClose.closeAsync().catch(() => undefined);
        }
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
      if (openedDb !== null) {
        const dbToClose = openedDb;
        openedDb = null;
        void dbToClose.closeAsync().catch(() => undefined);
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
