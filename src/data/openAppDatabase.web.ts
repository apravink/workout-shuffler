// Web stub avoiding expo-sqlite WASM worker bundling; DataProvider falls back to InMemory.

import type { AppDataContainer } from './container';

export interface OpenedSqliteContainer {
  readonly container: AppDataContainer;
  readonly close: () => Promise<void>;
}

/**
 * Web builds run on seeded in-memory repositories without loading expo-sqlite WASM.
 */
export async function openNativeSqliteContainer(
  _isActive: () => boolean,
): Promise<OpenedSqliteContainer | null> {
  return null;
}
