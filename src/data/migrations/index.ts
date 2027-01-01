// Ordered migration registry and forward-only transactional runner (NFR-REL-002).

import { initialMigration } from './0001_initial';
import { onboardingFlagMigration } from './0002_onboarding_flag';
import type { Migration, MigrationResult, MigrationRunnerOptions, SqlExecutor } from './types';

export { initialMigration } from './0001_initial';
export { onboardingFlagMigration } from './0002_onboarding_flag';
export type {
  Migration,
  MigrationResult,
  MigrationRunnerOptions,
  PreMigrationSnapshotContext,
  PreMigrationSnapshotFn,
  SqlExecutor,
  SqlParam,
  SqlRunResult,
} from './types';

export const MIGRATIONS: readonly Migration[] = [initialMigration, onboardingFlagMigration];

const ENSURE_SCHEMA_MIGRATIONS_SQL = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY CHECK (version > 0),
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);
`.trim();

/**
 * Validates that migrations have unique, strictly ascending positive integer versions
 * and non-empty names and SQL payloads before any database state is mutated.
 */
export function validateMigrations(migrations: readonly Migration[]): void {
  const seenVersions = new Set<number>();
  let previousVersion = 0;

  for (const migration of migrations) {
    if (!Number.isInteger(migration.version) || migration.version <= 0) {
      throw new Error(
        `Invalid migration version ${String(migration.version)} (${migration.name}): version must be a positive integer.`,
      );
    }

    if (seenVersions.has(migration.version)) {
      throw new Error(
        `Duplicate migration version ${String(migration.version)} (${migration.name}).`,
      );
    }

    if (migration.version <= previousVersion) {
      throw new Error(
        `Out-of-order migration version ${String(migration.version)} (${migration.name}): expected version > ${String(previousVersion)}.`,
      );
    }

    if (migration.name.trim().length === 0) {
      throw new Error(`Migration version ${String(migration.version)} has an empty name.`);
    }

    if (migration.upSql.trim().length === 0) {
      throw new Error(
        `Migration version ${String(migration.version)} (${migration.name}) has empty upSql.`,
      );
    }

    seenVersions.add(migration.version);
    previousVersion = migration.version;
  }
}

/**
 * Executes pending forward-only migrations atomically via the injected SqlExecutor.
 * Invokes `preMigrationSnapshot` strictly when at least one migration is pending and
 * aborts without modifying the database if snapshot creation fails.
 */
export async function runMigrations(
  executor: SqlExecutor,
  migrations: readonly Migration[] = MIGRATIONS,
  options: MigrationRunnerOptions = {},
): Promise<MigrationResult> {
  validateMigrations(migrations);

  await executor.exec('PRAGMA foreign_keys = ON;');
  await executor.exec(ENSURE_SCHEMA_MIGRATIONS_SQL);

  const rows = await executor.getAll<{ version: number }>(
    'SELECT version FROM schema_migrations ORDER BY version ASC;',
  );
  const lastAppliedRow = rows[rows.length - 1];
  const currentVersion = lastAppliedRow === undefined ? 0 : lastAppliedRow.version;

  const pending = migrations.filter((migration) => migration.version > currentVersion);
  if (pending.length === 0) {
    return {
      previousVersion: currentVersion,
      appliedVersions: [],
      currentVersion,
      snapshotId: null,
    };
  }

  const lastPending = pending[pending.length - 1];
  if (lastPending === undefined) {
    return {
      previousVersion: currentVersion,
      appliedVersions: [],
      currentVersion,
      snapshotId: null,
    };
  }

  let snapshotId: string | null = null;
  if (options.preMigrationSnapshot !== undefined) {
    const snapshotResult = await options.preMigrationSnapshot({
      currentVersion,
      targetVersion: lastPending.version,
      pendingVersions: pending.map((migration) => migration.version),
    });
    snapshotId = snapshotResult?.snapshotId ?? null;
  }

  const nowIso = options.nowIso ?? (() => new Date().toISOString());
  const appliedVersions: number[] = [];

  for (const migration of pending) {
    try {
      await executor.withTransaction(async (tx) => {
        await tx.exec(migration.upSql);
        await tx.run(
          'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?);',
          [migration.version, migration.name, nowIso()],
        );
      });
      appliedVersions.push(migration.version);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Migration v${String(migration.version)} (${migration.name}) failed and was rolled back: ${detail}`,
        { cause: error },
      );
    }
  }

  return {
    previousVersion: currentVersion,
    appliedVersions,
    currentVersion: lastPending.version,
    snapshotId,
  };
}
