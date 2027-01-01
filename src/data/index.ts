// Public barrel export for the transport-agnostic data layer and migration harness.

export * from './repositories';
export * from './services';
export * from './migrations';
export * from './memory/InMemoryExerciseRepository';
export * from './memory/InMemoryRoutineRepository';
export * from './memory/InMemorySessionRepository';
export { InMemoryPreferencesRepository } from './memory/InMemoryPreferencesRepository';
export * from './sqlite/SqliteExerciseRepository';
export * from './sqlite/SqliteRoutineRepository';
export * from './sqlite/SqliteSessionRepository';
export {
  DEFAULT_APP_PREFERENCES,
  SqlitePreferencesRepository,
  type AppPreferences,
  type ExtendedPreferencesRepository,
} from './sqlite/SqlitePreferencesRepository';
export {
  BackupService,
  type BackupDryRunResult,
  type BackupImportMode,
  type BackupImportResult,
  type BackupServiceOptions,
} from './BackupService';
export * from './LocalDynamicismService';
export * from './LocalShuffleService';
export { DataProvider, useAppData, type AppDataContainer } from './container';
export * from './seedCatalog';
export * from './seedTemplates';
export * from './svgFrames';
