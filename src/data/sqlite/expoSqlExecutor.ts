// Driver-agnostic adapter mapping an expo-sqlite SQLiteDatabase to SqlExecutor (NFR-PLAT-004).
// Uses type-only imports from expo-sqlite so Node/Vitest environments never load native bindings.

import type { SQLiteBindParams, SQLiteDatabase } from 'expo-sqlite';
import type { SqlExecutor, SqlParam, SqlRunResult } from '../migrations/types';

function toBindParams(params: readonly SqlParam[]): SQLiteBindParams {
  return [...params] as SQLiteBindParams;
}

function createTransactionScopedExecutor(db: SQLiteDatabase, depth: number): SqlExecutor {
  return {
    async exec(sql: string): Promise<void> {
      await db.execAsync(sql);
    },

    async getAll<T extends Record<string, SqlParam>>(
      sql: string,
      params: readonly SqlParam[] = [],
    ): Promise<readonly T[]> {
      return db.getAllAsync<T>(sql, toBindParams(params));
    },

    async run(sql: string, params: readonly SqlParam[] = []): Promise<SqlRunResult> {
      const result = await db.runAsync(sql, toBindParams(params));
      return { changes: result.changes };
    },

    async withTransaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      const savepointName = `sp_${String(depth)}`;
      await db.execAsync(`SAVEPOINT ${savepointName};`);
      try {
        const result = await fn(createTransactionScopedExecutor(db, depth + 1));
        await db.execAsync(`RELEASE SAVEPOINT ${savepointName};`);
        return result;
      } catch (error) {
        await db.execAsync(
          `ROLLBACK TO SAVEPOINT ${savepointName}; RELEASE SAVEPOINT ${savepointName};`,
        );
        throw error;
      }
    },
  };
}

/**
 * Wraps an opened expo-sqlite database in the transport-agnostic SqlExecutor contract.
 */
export function createExpoSqlExecutor(db: SQLiteDatabase): SqlExecutor {
  return {
    async exec(sql: string): Promise<void> {
      await db.execAsync(sql);
    },

    async getAll<T extends Record<string, SqlParam>>(
      sql: string,
      params: readonly SqlParam[] = [],
    ): Promise<readonly T[]> {
      return db.getAllAsync<T>(sql, toBindParams(params));
    },

    async run(sql: string, params: readonly SqlParam[] = []): Promise<SqlRunResult> {
      const result = await db.runAsync(sql, toBindParams(params));
      return { changes: result.changes };
    },

    async withTransaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      let result!: T;
      await db.withExclusiveTransactionAsync(async (txn) => {
        result = await fn(createTransactionScopedExecutor(txn, 1));
      });
      return result;
    },
  };
}
