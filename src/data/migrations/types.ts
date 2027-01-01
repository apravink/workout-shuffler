// Driver-agnostic SQL execution and versioned migration runner types (NFR-REL-002).
// Keeps src/data/ decoupled from expo-sqlite so migrations execute headlessly in Node CI.

export type SqlParam = string | number | null;

export interface SqlRunResult {
  readonly changes: number;
}

export interface SqlExecutor {
  exec(sql: string): Promise<void>;
  getAll<T extends Record<string, SqlParam>>(
    sql: string,
    params?: readonly SqlParam[],
  ): Promise<readonly T[]>;
  run(sql: string, params?: readonly SqlParam[]): Promise<SqlRunResult>;
  withTransaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T>;
}

export interface Migration {
  readonly version: number;
  readonly name: string;
  readonly upSql: string;
}

export interface PreMigrationSnapshotContext {
  readonly currentVersion: number;
  readonly targetVersion: number;
  readonly pendingVersions: readonly number[];
}

export type PreMigrationSnapshotFn = (
  context: PreMigrationSnapshotContext,
) => Promise<{ readonly snapshotId: string } | void>;

export interface MigrationRunnerOptions {
  readonly preMigrationSnapshot?: PreMigrationSnapshotFn;
  readonly nowIso?: () => string;
}

export interface MigrationResult {
  readonly previousVersion: number;
  readonly appliedVersions: readonly number[];
  readonly currentVersion: number;
  readonly snapshotId: string | null;
}
