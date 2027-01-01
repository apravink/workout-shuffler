// Public barrel export for repository-mediated Zustand stores.

export { usePreferencesStore } from './usePreferencesStore';
export type { PreferencesStoreState } from './usePreferencesStore';
export { useRoutineStore } from './useRoutineStore';
export type { RoutineStoreState } from './useRoutineStore';
export {
  useHistoryStore,
  selectTotalVolumeKg,
  selectTotalSessions,
  selectAverageDynamicism,
  selectWeeklyStreakDays,
} from './useHistoryStore';
export type { HistoryStoreState } from './useHistoryStore';
export { useShuffleStore } from './useShuffleStore';
export type { ShuffleStoreState } from './useShuffleStore';
export { useActiveWorkoutStore } from './useActiveWorkoutStore';
export type { ActiveWorkoutStoreState } from './useActiveWorkoutStore';
