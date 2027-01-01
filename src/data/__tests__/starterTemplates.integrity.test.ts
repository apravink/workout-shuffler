import { describe, expect, it } from 'vitest';
import type { Exercise, ExperienceLevel, Specialization } from '../../domain/types';
import catalogRaw from '../catalog.p0.json';
import { STARTER_TEMPLATES } from '../seedTemplates';

const EXPECTED_PROGRAM_COUNTS: Readonly<Record<string, number>> = {
  R01: 2,
  R03: 4,
  R05: 3,
  R06: 2,
  R08: 3,
  R11: 2,
  R16: 2,
  R17: 2,
};

const VALID_EXPERIENCE = new Set<ExperienceLevel>(['beginner', 'intermediate', 'advanced']);
const VALID_SPECIALIZATION = new Set<Specialization>([
  'strength',
  'hypertrophy',
  'endurance',
  'sport_specific',
]);

describe('starterTemplates.p0.json integrity', () => {
  it('ships 20 unlocked templates across 8 programs with valid catalog references and prescriptions', () => {
    const catalogIds = new Set((catalogRaw as unknown as readonly Exercise[]).map((e) => e.id));
    expect(STARTER_TEMPLATES).toHaveLength(20);

    const templateIds = new Set<string>();
    const slotIds = new Set<string>();
    const programCounts: Record<string, number> = {};
    const usedExercises = new Set<string>();

    for (const template of STARTER_TEMPLATES) {
      expect(templateIds.has(template.id)).toBe(false);
      templateIds.add(template.id);
      expect(template.name.trim().length).toBeGreaterThan(0);
      expect(template.description.trim().length).toBeGreaterThan(0);
      expect(template.createdAt).toBeTruthy();
      expect(template.updatedAt).toBeTruthy();

      const meta = template.templateMetadata;
      expect(meta).toBeDefined();
      expect(VALID_EXPERIENCE.has(meta!.experienceLevel)).toBe(true);
      expect(VALID_SPECIALIZATION.has(meta!.specialization)).toBe(true);
      expect(meta!.programGroupId).toBeTruthy();
      if (meta!.specialization === 'sport_specific') {
        expect(meta!.sportTag).toBeTruthy();
      }
      programCounts[meta!.programGroupId!] = (programCounts[meta!.programGroupId!] ?? 0) + 1;

      expect(template.items.length).toBeGreaterThan(0);
      const dayExercises = new Set<string>();

      template.items.forEach((item, index) => {
        expect(slotIds.has(item.slotId)).toBe(false);
        slotIds.add(item.slotId);
        expect(catalogIds.has(item.exerciseId)).toBe(true);
        expect(dayExercises.has(item.exerciseId)).toBe(false);
        dayExercises.add(item.exerciseId);
        usedExercises.add(item.exerciseId);

        expect(item.orderIndex).toBe(index);
        expect(item.isLockedByDefault).toBe(false);
        expect(Number.isInteger(item.targetSets)).toBe(true);
        expect(item.targetSets).toBeGreaterThanOrEqual(1);
        expect(item.targetSets).toBeLessThanOrEqual(20);
        expect(Number.isInteger(item.repRangeMin)).toBe(true);
        expect(Number.isInteger(item.repRangeMax)).toBe(true);
        expect(item.repRangeMin).toBeGreaterThanOrEqual(1);
        expect(item.repRangeMax).toBeGreaterThanOrEqual(item.repRangeMin);
        expect(item.repRangeMax).toBeLessThanOrEqual(100);
        expect(Number.isInteger(item.restSeconds)).toBe(true);
        expect(item.restSeconds).toBeGreaterThanOrEqual(0);
        expect(item.restSeconds).toBeLessThanOrEqual(600);
        if (item.targetRpe !== undefined) {
          expect(item.targetRpe).toBeGreaterThanOrEqual(1);
          expect(item.targetRpe).toBeLessThanOrEqual(10);
        }
        if (item.targetRir !== undefined) {
          expect(Number.isInteger(item.targetRir)).toBe(true);
          expect(item.targetRir).toBeGreaterThanOrEqual(0);
          expect(item.targetRir).toBeLessThanOrEqual(5);
        }
      });
    }

    expect(programCounts).toEqual(EXPECTED_PROGRAM_COUNTS);
    expect(usedExercises.size).toBe(64);
  });
});
