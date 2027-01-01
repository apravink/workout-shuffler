import { describe, expect, it } from 'vitest';

import {
  BACKUP_SCHEMA_VERSION,
  parseAndValidateBackup,
  serializeBackup,
  type BackupPayload,
} from '../backup';
import { kgToLb, lbToKg } from '../units';

function createValidPayload(overrides?: Partial<BackupPayload>): BackupPayload {
  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: '2027-01-01T10:00:00.000Z',
    preferences: {
      unitSystem: 'kg',
      defaultRestSeconds: 90,
      defaultShuffleIntensity: 'balanced',
      referenceBodyweightKg: 75,
      onboardingCompleted: true,
      themeMode: 'dark',
    },
    routines: [
      {
        id: 'rtn-1',
        name: 'Upper A',
        description: 'Balanced upper body session',
        items: [
          {
            slotId: 'slot-1',
            exerciseId: 'ex-bench',
            orderIndex: 0,
            targetSets: 3,
            repRangeMin: 6,
            repRangeMax: 10,
            restSeconds: 120,
            targetRpe: 8,
            isLockedByDefault: false,
            notes: '',
          },
        ],
        createdAt: '2026-12-20T08:00:00.000Z',
        updatedAt: '2026-12-25T08:00:00.000Z',
      },
    ],
    sessions: [
      {
        id: 'sess-1',
        sourceRoutineId: 'rtn-1',
        status: 'completed',
        startedAt: '2026-12-30T09:00:00.000Z',
        completedAt: '2026-12-30T09:45:00.000Z',
        exercises: [
          {
            id: 'sex-1',
            exerciseId: 'ex-bench',
            orderIndex: 0,
            sets: [
              {
                id: 'set-1',
                sessionExerciseId: 'sex-1',
                setIndex: 0,
                weightKg: 82.5,
                weightGrams: 82500,
                reps: 8,
                rpe: 8,
                side: 'both',
                completed: true,
                completedAt: '2026-12-30T09:10:00.000Z',
                notes: '',
              },
            ],
            notes: '',
          },
        ],
        totalVolumeKg: 660,
        dynamicismScore: 72.5,
        shuffleMetadata: {
          intensity: 'balanced',
          seed: 'seed-42',
          engineSource: 'deterministic',
          appliedScope: 'one_time',
          changes: [
            {
              slotId: 'slot-1',
              originalExerciseId: 'ex-bench',
              proposedExerciseId: 'ex-bench',
              changeType: 'kept',
            },
          ],
        },
        notes: '',
      },
    ],
    retainedMetrics: [
      {
        id: 'ret-1',
        deletedRoutineName: 'Legacy Full Body',
        totalSessions: 4,
        totalVolumeKg: 4200,
        dynamicismScoreSumBps: 28000,
        dynamicismScoreCount: 4,
        bestE1rmByExercise: { 'ex-bench': 102.5 },
        periodStart: '2026-11-01T00:00:00.000Z',
        periodEnd: '2026-11-30T00:00:00.000Z',
        prunedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    ...overrides,
  };
}

describe('backup domain', () => {
  const validExerciseIds = new Set(['ex-bench', 'ex-squat']);

  it('deterministically serializes and round-trips a valid payload with trailing newline', () => {
    const payload = createValidPayload();
    const reordered: BackupPayload = {
      retainedMetrics: payload.retainedMetrics,
      sessions: payload.sessions,
      routines: payload.routines,
      preferences: {
        themeMode: payload.preferences.themeMode,
        onboardingCompleted: payload.preferences.onboardingCompleted,
        defaultShuffleIntensity: payload.preferences.defaultShuffleIntensity,
        defaultRestSeconds: payload.preferences.defaultRestSeconds,
        unitSystem: payload.preferences.unitSystem,
        referenceBodyweightKg: payload.preferences.referenceBodyweightKg,
      },
      exportedAt: payload.exportedAt,
      schemaVersion: payload.schemaVersion,
    };

    const jsonA = serializeBackup(payload);
    const jsonB = serializeBackup(reordered);

    expect(jsonA.endsWith('\n')).toBe(true);
    expect(jsonB).toBe(jsonA);

    const parsed = parseAndValidateBackup(jsonA, validExerciseIds);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.payload).toEqual(payload);
    expect(parsed.summary).toEqual({
      valid: true,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      routineCount: 1,
      sessionCount: 1,
      retainedMetricCount: 1,
      missingExerciseIds: [],
      errors: [],
    });
  });

  it('rejects malformed JSON, non-object root, unsupported schemaVersion, negative values, duplicate IDs, and dangling exerciseIds', () => {
    const badJson = parseAndValidateBackup('{not json');
    expect(badJson.ok).toBe(false);
    expect(badJson.summary.valid).toBe(false);
    expect(badJson.summary.errors.length).toBeGreaterThan(0);

    const arrayRoot = parseAndValidateBackup('[]');
    expect(arrayRoot.ok).toBe(false);
    expect(arrayRoot.summary.errors[0]).toContain('object');

    const wrongVersion = parseAndValidateBackup(
      JSON.stringify({ ...createValidPayload(), schemaVersion: '2.0.0' }),
    );
    expect(wrongVersion.ok).toBe(false);
    expect(wrongVersion.summary.schemaVersion).toBe('2.0.0');

    const base = createValidPayload();
    const invalidRelations = {
      ...base,
      routines: [
        base.routines[0],
        {
          ...base.routines[0],
          items: [{ ...base.routines[0].items[0], exerciseId: 'ex-missing' }],
        },
      ],
      sessions: [
        {
          ...base.sessions[0],
          exercises: [
            {
              ...base.sessions[0].exercises[0],
              sets: [{ ...base.sessions[0].exercises[0].sets[0], weightKg: -5, reps: -1 }],
            },
          ],
        },
        base.sessions[0],
      ],
    };

    const rejected = parseAndValidateBackup(JSON.stringify(invalidRelations), validExerciseIds);
    expect(rejected.ok).toBe(false);
    expect(rejected.summary.missingExerciseIds).toEqual(['ex-missing']);
    expect(rejected.summary.errors.some((e) => e.includes('Duplicate routine id'))).toBe(true);
    expect(rejected.summary.errors.some((e) => e.includes('Duplicate slotId'))).toBe(true);
    expect(rejected.summary.errors.some((e) => e.includes('Duplicate session id'))).toBe(true);
    expect(rejected.summary.errors.some((e) => e.includes('weightKg'))).toBe(true);
    expect(rejected.summary.errors.some((e) => e.includes('reps'))).toBe(true);
  });

  it('rejects removed concepts anywhere in the payload tree', () => {
    const base = createValidPayload();
    const contaminated = {
      ...base,
      equipmentProfiles: ['home'],
      preferences: { ...base.preferences, jointStressTags: ['shoulder'] },
      sessions: [
        {
          ...base.sessions[0],
          exercises: [
            {
              ...base.sessions[0].exercises[0],
              sets: [
                {
                  ...base.sessions[0].exercises[0].sets[0],
                  setType: 'working',
                  tempo: '3-1-1-0',
                },
              ],
            },
          ],
        },
      ],
    };

    const result = parseAndValidateBackup(JSON.stringify(contaminated), validExerciseIds);
    expect(result.ok).toBe(false);
    for (const key of ['equipmentProfiles', 'jointStressTags', 'setType', 'tempo']) {
      expect(result.summary.errors.some((e) => e.includes(key))).toBe(true);
    }
  });

  it('preserves canonical weightKg losslessly across 10x kg <-> lb unit toggles and export/import', () => {
    const initialKg = 102.5;
    let payload = createValidPayload({
      sessions: [
        {
          ...createValidPayload().sessions[0],
          exercises: [
            {
              ...createValidPayload().sessions[0].exercises[0],
              sets: [
                {
                  ...createValidPayload().sessions[0].exercises[0].sets[0],
                  weightKg: initialKg,
                },
              ],
            },
          ],
        },
      ],
    });

    for (let i = 0; i < 10; i += 1) {
      const toggledUnit = i % 2 === 0 ? 'lb' : 'kg';
      const exported = serializeBackup({
        ...payload,
        preferences: { ...payload.preferences, unitSystem: toggledUnit },
      });
      const imported = parseAndValidateBackup(exported, validExerciseIds);
      expect(imported.ok).toBe(true);
      if (!imported.ok) {
        return;
      }
      payload = imported.payload;
      const setWeightKg = payload.sessions[0].exercises[0].sets[0].weightKg;
      expect(setWeightKg).toBe(initialKg);
      expect(lbToKg(kgToLb(setWeightKg))).toBeCloseTo(initialKg, 12);
    }
  });
});
