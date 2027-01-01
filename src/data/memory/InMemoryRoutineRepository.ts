// Pure async in-memory RoutineRepository adapter for Expo Web fallback and fast previews.
// Deep-clones and freezes routines so caller mutations cannot corrupt repository state,
// matching SqliteRoutineRepository filtering, ordering, and duplication semantics identically.

import {
  cloneRoutineFromTemplate,
  duplicateRoutine,
  type Routine,
  type RoutineExercise,
  type TemplateMetadata,
} from '../../domain';
import type { RoutineRepository, StarterTemplateFilter } from '../repositories';
import { STARTER_TEMPLATES } from '../seedTemplates';

/** Strict UTF-16 code-unit comparison for cross-engine determinism (NFR-SAFE-002). */
function asciiCompare(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function compareUserRoutines(a: Routine, b: Routine): number {
  const byUpdated = asciiCompare(b.updatedAt, a.updatedAt);
  if (byUpdated !== 0) {
    return byUpdated;
  }
  const byName = asciiCompare(a.name.toLowerCase(), b.name.toLowerCase());
  if (byName !== 0) {
    return byName;
  }
  return asciiCompare(a.id, b.id);
}

function compareStarterTemplates(a: Routine, b: Routine): number {
  const byGroup = asciiCompare(
    a.templateMetadata?.programGroupId ?? '',
    b.templateMetadata?.programGroupId ?? '',
  );
  if (byGroup !== 0) {
    return byGroup;
  }
  const byName = asciiCompare(a.name.toLowerCase(), b.name.toLowerCase());
  if (byName !== 0) {
    return byName;
  }
  return asciiCompare(a.id, b.id);
}

function matchesStarterTemplateFilter(routine: Routine, filter?: StarterTemplateFilter): boolean {
  if (filter === undefined) {
    return true;
  }
  const meta = routine.templateMetadata;
  if (meta === undefined) {
    return false;
  }
  if (filter.experienceLevel !== undefined && meta.experienceLevel !== filter.experienceLevel) {
    return false;
  }
  if (filter.specialization !== undefined && meta.specialization !== filter.specialization) {
    return false;
  }
  if (filter.sportTag !== undefined) {
    const normalizedFilter = filter.sportTag.trim().toLowerCase();
    if (
      normalizedFilter.length > 0 &&
      (meta.sportTag?.trim().toLowerCase() ?? '') !== normalizedFilter
    ) {
      return false;
    }
  }
  return true;
}

function freezeTemplateMetadata(metadata: TemplateMetadata): TemplateMetadata {
  return Object.freeze({
    experienceLevel: metadata.experienceLevel,
    specialization: metadata.specialization,
    ...(metadata.sportTag !== undefined ? { sportTag: metadata.sportTag } : {}),
    ...(metadata.programGroupId !== undefined ? { programGroupId: metadata.programGroupId } : {}),
  });
}

function freezeRoutineExercise(item: RoutineExercise): RoutineExercise {
  return Object.freeze({
    slotId: item.slotId,
    exerciseId: item.exerciseId,
    orderIndex: item.orderIndex,
    targetSets: item.targetSets,
    repRangeMin: item.repRangeMin,
    repRangeMax: item.repRangeMax,
    restSeconds: item.restSeconds,
    ...(item.targetRpe !== undefined ? { targetRpe: item.targetRpe } : {}),
    ...(item.targetRir !== undefined ? { targetRir: item.targetRir } : {}),
    ...(item.supersetGroupId !== undefined ? { supersetGroupId: item.supersetGroupId } : {}),
    isLockedByDefault: item.isLockedByDefault,
    notes: item.notes,
  });
}

function cloneAndFreezeRoutine(routine: Routine): Routine {
  const sortedItems = [...routine.items]
    .sort((a, b) => {
      if (a.orderIndex !== b.orderIndex) {
        return a.orderIndex - b.orderIndex;
      }
      return asciiCompare(a.slotId, b.slotId);
    })
    .map(freezeRoutineExercise);

  return Object.freeze({
    id: routine.id,
    name: routine.name,
    description: routine.description,
    items: Object.freeze(sortedItems),
    ...(routine.templateMetadata !== undefined
      ? { templateMetadata: freezeTemplateMetadata(routine.templateMetadata) }
      : {}),
    createdAt: routine.createdAt,
    updatedAt: routine.updatedAt,
  });
}

function buildSlotIdFactory(newId: string): (index: number) => string {
  return (index: number): string => `${newId}-slot-${index}`;
}

/**
 * In-memory RoutineRepository defaulting to bundled STARTER_TEMPLATES with no user routines.
 */
export class InMemoryRoutineRepository implements RoutineRepository {
  private readonly byId = new Map<string, Routine>();
  private readonly templateIds = new Set<string>();

  constructor(
    starterTemplates: readonly Routine[] = STARTER_TEMPLATES,
    initialUserRoutines: readonly Routine[] = [],
  ) {
    for (const template of starterTemplates) {
      const frozen = cloneAndFreezeRoutine(template);
      this.byId.set(frozen.id, frozen);
      this.templateIds.add(frozen.id);
    }

    for (const routine of initialUserRoutines) {
      const frozen = cloneAndFreezeRoutine(routine);
      this.byId.set(frozen.id, frozen);
      this.templateIds.delete(frozen.id);
    }
  }

  async getById(id: string): Promise<Routine | null> {
    return this.byId.get(id) ?? null;
  }

  async listUserRoutines(): Promise<readonly Routine[]> {
    return Array.from(this.byId.values())
      .filter((routine) => !this.templateIds.has(routine.id))
      .sort(compareUserRoutines);
  }

  async listStarterTemplates(filter?: StarterTemplateFilter): Promise<readonly Routine[]> {
    return Array.from(this.byId.values())
      .filter(
        (routine) =>
          this.templateIds.has(routine.id) && matchesStarterTemplateFilter(routine, filter),
      )
      .sort(compareStarterTemplates);
  }

  async save(routine: Routine): Promise<void> {
    const frozen = cloneAndFreezeRoutine(routine);
    this.byId.set(frozen.id, frozen);
    if (frozen.templateMetadata !== undefined) {
      this.templateIds.add(frozen.id);
    } else {
      this.templateIds.delete(frozen.id);
    }
  }

  /**
   * Creates a new user routine with fresh deterministic slot IDs.
   * Starter template sources keep their clean name with templateMetadata stripped and locks
   * reset; existing user routines append " (Copy)" and preserve user locks.
   */
  async duplicate(id: string, newId: string, nowIso: string): Promise<Routine> {
    const source = this.byId.get(id);
    if (source === undefined) {
      throw new Error(`Routine not found: ${id}`);
    }

    const idFactory = buildSlotIdFactory(newId);
    const copy = this.templateIds.has(id)
      ? cloneRoutineFromTemplate(source, newId, nowIso, undefined, idFactory)
      : duplicateRoutine(source, newId, nowIso, idFactory);

    const frozen = cloneAndFreezeRoutine(copy);
    this.byId.set(frozen.id, frozen);
    this.templateIds.delete(frozen.id);
    return frozen;
  }

  async delete(id: string): Promise<void> {
    this.byId.delete(id);
    this.templateIds.delete(id);
  }
}
