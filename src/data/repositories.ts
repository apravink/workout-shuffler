// Transport-agnostic async repository contracts (NFR-PLAT-004).
// All inputs and outputs are strictly JSON-serializable DTOs from src/domain/
// using client-generated UUID v4 identifiers and ISO-8601 UTC timestamps.

import type {
  Exercise,
  ExperienceLevel,
  Mechanics,
  MovementPattern,
  RetainedRoutineMetrics,
  Routine,
  Specialization,
  UserPreferences,
  WorkoutSession,
} from '../domain';

export interface ExerciseSearchQuery {
  readonly text?: string;
  readonly primaryMuscle?: string;
  readonly movementPattern?: MovementPattern;
  readonly equipment?: string;
  readonly mechanics?: Mechanics;
}

export interface ExerciseRepository {
  getById(id: string): Promise<Exercise | null>;
  getManyByIds(ids: readonly string[]): Promise<readonly Exercise[]>;
  search(query: ExerciseSearchQuery): Promise<readonly Exercise[]>;
  listAll(): Promise<readonly Exercise[]>;
}

export interface StarterTemplateFilter {
  readonly experienceLevel?: ExperienceLevel;
  readonly specialization?: Specialization;
  readonly sportTag?: string;
}

export interface RoutineRepository {
  getById(id: string): Promise<Routine | null>;
  listUserRoutines(): Promise<readonly Routine[]>;
  listStarterTemplates(filter?: StarterTemplateFilter): Promise<readonly Routine[]>;
  save(routine: Routine): Promise<void>;
  duplicate(id: string, newId: string, nowIso: string): Promise<Routine>;
  delete(id: string): Promise<void>;
}

export interface CompletedSessionsQuery {
  readonly routineId?: string;
  readonly exerciseId?: string;
  readonly limit?: number;
  readonly offset?: number;
}

export interface SessionRepository {
  getById(id: string): Promise<WorkoutSession | null>;
  getActiveSession(): Promise<WorkoutSession | null>;
  listCompleted(query?: CompletedSessionsQuery): Promise<readonly WorkoutSession[]>;
  save(session: WorkoutSession): Promise<void>;
  delete(id: string): Promise<void>;
  listRetainedMetrics(): Promise<readonly RetainedRoutineMetrics[]>;
}

export interface PreferencesRepository {
  get(): Promise<UserPreferences>;
  update(patch: Partial<UserPreferences>): Promise<UserPreferences>;
}
