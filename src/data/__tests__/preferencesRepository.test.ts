import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { REF_BODYWEIGHT_KG } from '../../domain';
import { InMemoryPreferencesRepository } from '../memory/InMemoryPreferencesRepository';
import { runMigrations, type SqlExecutor, type SqlParam } from '../migrations';
import {
  DEFAULT_APP_PREFERENCES,
  SqlitePreferencesRepository,
} from '../sqlite/SqlitePreferencesRepository';

interface SqliteTestHandle {
  readonly executor: SqlExecutor;
  readonly close: () => void;
}

function createInMemorySqlExecutor(): SqliteTestHandle {
  const db = new DatabaseSync(':memory:');
  let txDepth = 0;

  const executor: SqlExecutor = {
    async exec(sql: string): Promise<void> {
      db.exec(sql);
    },

    async getAll<T extends Record<string, SqlParam>>(
      sql: string,
      params: readonly SqlParam[] = [],
    ): Promise<readonly T[]> {
      return db.prepare(sql).all(...params) as unknown as readonly T[];
    },

    async run(sql: string, params: readonly SqlParam[] = []): Promise<{ changes: number }> {
      const result = db.prepare(sql).run(...params);
      return { changes: Number(result.changes) };
    },

    async withTransaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      const savepointName = `sp_${String(txDepth)}`;
      const isOuter = txDepth === 0;
      txDepth += 1;

      db.exec(isOuter ? 'BEGIN IMMEDIATE;' : `SAVEPOINT ${savepointName};`);
      try {
        const result = await fn(executor);
        db.exec(isOuter ? 'COMMIT;' : `RELEASE SAVEPOINT ${savepointName};`);
        return result;
      } catch (error) {
        db.exec(
          isOuter
            ? 'ROLLBACK;'
            : `ROLLBACK TO SAVEPOINT ${savepointName}; RELEASE SAVEPOINT ${savepointName};`,
        );
        throw error;
      } finally {
        txDepth -= 1;
      }
    },
  };

  return { executor, close: () => db.close() };
}

describe('preferences repositories', () => {
  const handles: SqliteTestHandle[] = [];

  const createMigratedDb = async (): Promise<SqlExecutor> => {
    const handle = createInMemorySqlExecutor();
    handles.push(handle);
    await runMigrations(handle.executor);
    return handle.executor;
  };

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
  });

  it('returns default preferences on an empty v2 database', async () => {
    const executor = await createMigratedDb();
    const repo = new SqlitePreferencesRepository(executor);

    await expect(repo.getAppPreferences()).resolves.toEqual(DEFAULT_APP_PREFERENCES);
    await expect(repo.get()).resolves.toEqual({
      unitSystem: 'lb',
      defaultRestSeconds: 90,
      defaultShuffleIntensity: 'balanced',
      referenceBodyweightKg: REF_BODYWEIGHT_KG,
    });
  });

  it('persists full updates and stores reference bodyweight as integer grams', async () => {
    const executor = await createMigratedDb();
    const repo = new SqlitePreferencesRepository(executor, () => '2027-01-01T12:00:00.000Z');

    const updated = await repo.updateAppPreferences({
      unitSystem: 'kg',
      defaultRestSeconds: 120,
      defaultShuffleIntensity: 'adventurous',
      referenceBodyweightKg: 82.3456,
      onboardingCompleted: true,
      themeMode: 'light',
    });

    expect(updated).toEqual({
      unitSystem: 'kg',
      defaultRestSeconds: 120,
      defaultShuffleIntensity: 'adventurous',
      referenceBodyweightKg: 82.346,
      onboardingCompleted: true,
      themeMode: 'light',
    });
    await expect(repo.getAppPreferences()).resolves.toEqual(updated);

    const rows = await executor.getAll<{
      reference_bodyweight_grams: number;
      onboarding_completed: number;
      theme_mode: string;
      updated_at: string;
    }>(
      'SELECT reference_bodyweight_grams, onboarding_completed, theme_mode, updated_at FROM user_preferences WHERE id = 1;',
    );
    expect(rows).toEqual([
      {
        reference_bodyweight_grams: 82346,
        onboarding_completed: 1,
        theme_mode: 'light',
        updated_at: '2027-01-01T12:00:00.000Z',
      },
    ]);
  });

  it('preserves untouched fields on partial update and updateAppPreferences patches', async () => {
    const executor = await createMigratedDb();
    const repo = new SqlitePreferencesRepository(executor, () => '2027-01-01T12:00:00.000Z');

    await repo.updateAppPreferences({
      unitSystem: 'kg',
      defaultRestSeconds: 180,
      defaultShuffleIntensity: 'conservative',
      referenceBodyweightKg: 70.5,
      onboardingCompleted: true,
      themeMode: 'light',
    });

    await expect(repo.updateAppPreferences({ themeMode: 'dark' })).resolves.toEqual({
      unitSystem: 'kg',
      defaultRestSeconds: 180,
      defaultShuffleIntensity: 'conservative',
      referenceBodyweightKg: 70.5,
      onboardingCompleted: true,
      themeMode: 'dark',
    });

    await expect(repo.update({ defaultRestSeconds: 60 })).resolves.toEqual({
      unitSystem: 'kg',
      defaultRestSeconds: 60,
      defaultShuffleIntensity: 'conservative',
      referenceBodyweightKg: 70.5,
    });
    await expect(repo.getAppPreferences()).resolves.toMatchObject({
      defaultRestSeconds: 60,
      onboardingCompleted: true,
      themeMode: 'dark',
    });

    await expect(repo.update({ referenceBodyweightKg: undefined })).resolves.toMatchObject({
      referenceBodyweightKg: REF_BODYWEIGHT_KG,
    });
  });

  it('supports InMemoryPreferencesRepository default read and partial updates', async () => {
    const repo = new InMemoryPreferencesRepository();

    await expect(repo.getAppPreferences()).resolves.toEqual(DEFAULT_APP_PREFERENCES);

    await repo.updateAppPreferences({ onboardingCompleted: true, themeMode: 'light' });
    await expect(
      repo.update({ unitSystem: 'kg', referenceBodyweightKg: 68.1234 }),
    ).resolves.toEqual({
      unitSystem: 'kg',
      defaultRestSeconds: 90,
      defaultShuffleIntensity: 'balanced',
      referenceBodyweightKg: 68.123,
    });
    await expect(repo.getAppPreferences()).resolves.toEqual({
      unitSystem: 'kg',
      defaultRestSeconds: 90,
      defaultShuffleIntensity: 'balanced',
      referenceBodyweightKg: 68.123,
      onboardingCompleted: true,
      themeMode: 'light',
    });
  });
});
