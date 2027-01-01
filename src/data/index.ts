// Public barrel export for the transport-agnostic data layer and migration harness.

export * from './repositories';
export * from './services';
export * from './migrations';
export * from './memory/InMemoryExerciseRepository';
export { InMemoryPreferencesRepository } from './memory/InMemoryPreferencesRepository';
export * from './sqlite/SqliteExerciseRepository';
export {
  DEFAULT_APP_PREFERENCES,
  SqlitePreferencesRepository,
  type AppPreferences,
  type ExtendedPreferencesRepository,
} from './sqlite/SqlitePreferencesRepository';
export { DataProvider, useAppData, type AppDataContainer } from './container';
export * from './seedCatalog';
export * from './svgFrames';
