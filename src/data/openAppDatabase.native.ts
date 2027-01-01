// Native iOS/Android SQLite composition helper (NFR-PLAT-004).
// Isolated in .native.ts so Metro never analyzes expo-sqlite's WASM worker on web.

import * as sqlite from 'expo-sqlite';

import { BackupService } from './BackupService';
import type { AppDataContainer } from './container';
import { LocalDynamicismService } from './LocalDynamicismService';
import { LocalShuffleService } from './LocalShuffleService';
import { runMigrations } from './migrations';
import { seedCatalog } from './seedCatalog';
import { seedStarterTemplates } from './seedTemplates';
import { createExpoSqlExecutor } from './sqlite/expoSqlExecutor';
import { SqliteExerciseRepository } from './sqlite/SqliteExerciseRepository';
import { SqlitePreferencesRepository } from './sqlite/SqlitePreferencesRepository';
import { SqliteRoutineRepository } from './sqlite/SqliteRoutineRepository';
import { SqliteSessionRepository } from './sqlite/SqliteSessionRepository';

const DATABASE_NAME = 'workout_shuffler.db';

export interface OpenedSqliteContainer {
  readonly container: AppDataContainer;
  readonly close: () => Promise<void>;
}

/**
 * Opens the native SQLite database, runs migrations and P0 seeds, and wires repositories.
 * Returns null if the caller unmounted during async bootstrap.
 */
export async function openNativeSqliteContainer(
  isActive: () => boolean,
): Promise<OpenedSqliteContainer | null> {
  const db = await sqlite.openDatabaseAsync(DATABASE_NAME);
  if (!isActive()) {
    await db.closeAsync().catch(() => undefined);
    return null;
  }

  try {
    await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    const executor = createExpoSqlExecutor(db);
    await runMigrations(executor);
    await seedCatalog(executor);
    await seedStarterTemplates(executor);

    if (!isActive()) {
      await db.closeAsync().catch(() => undefined);
      return null;
    }

    const exercises = new SqliteExerciseRepository(executor);
    const routines = new SqliteRoutineRepository(executor);
    const sessions = new SqliteSessionRepository(executor);
    const preferences = new SqlitePreferencesRepository(executor);

    return {
      container: {
        mode: 'sqlite',
        exercises,
        routines,
        sessions,
        preferences,
        dynamicism: new LocalDynamicismService(),
        shuffle: new LocalShuffleService(exercises),
        backup: new BackupService({ exercises, routines, sessions, preferences, executor }),
      },
      close: () => db.closeAsync(),
    };
  } catch (error) {
    await db.closeAsync().catch(() => undefined);
    throw error;
  }
}
