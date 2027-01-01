import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  getCatalogFilterOptions,
  isNonRepExercise,
  searchExercises,
  validateCatalogIntegrity,
  type CatalogManifestParity,
  type CatalogSearchFilter,
  type CatalogValidationErrorCode,
  type ValidateCatalogOptions,
} from '../catalog';
import type { Exercise, Mechanics, MovementPattern } from '../types';

function makeExercise(overrides: Partial<Exercise> & Pick<Exercise, 'id'>): Exercise {
  const { id, ...rest } = overrides;
  return {
    id,
    name: `Exercise ${id}`,
    aliases: [],
    primaryMuscles: ['quads'],
    secondaryMuscles: ['glutes'],
    movementPattern: 'squat',
    equipment: 'barbell',
    mechanics: 'compound',
    laterality: 'bilateral',
    loadType: 'external',
    mediaFrames: [
      { frameIndex: 1, uri: `${id}/frame-1.svg`, format: 'svg', width: 512, height: 512 },
      { frameIndex: 2, uri: `${id}/frame-2.svg`, format: 'svg', width: 512, height: 512 },
    ],
    isBundled: true,
    equivalenceFactors: {
      leverageLoadFactor: 1,
      stabilizationFactor: 1,
      unilateralFactor: 1,
      romWorkFactor: 1,
      loadMultiplier: 1,
      bodyweightRatio: 0,
      loggingUnit: 'reps',
    },
    substitutionEdges: [
      {
        targetExerciseId: id === 'a' ? 'b' : 'a',
        similarityScore: 0.85,
        relationship: 'variation',
      },
    ],
    ...rest,
  };
}

function makeBasePair(): [Exercise, Exercise] {
  return [
    makeExercise({
      id: 'a',
      name: 'Romanian Deadlift',
      aliases: ['RDL', 'Barbell RDL'],
      primaryMuscles: ['hamstrings', 'glutes'],
      secondaryMuscles: ['lower_back'],
      movementPattern: 'hinge',
      equipment: 'barbell',
    }),
    makeExercise({
      id: 'b',
      name: 'Pull Up',
      aliases: ['Pull-Up', 'BW Pull_Up'],
      primaryMuscles: ['lats'],
      secondaryMuscles: ['biceps'],
      movementPattern: 'vertical_pull',
      equipment: 'bodyweight',
      loadType: 'bodyweight',
      equivalenceFactors: {
        leverageLoadFactor: 1.0,
        stabilizationFactor: 1.1,
        unilateralFactor: 1.0,
        romWorkFactor: 1.0,
        loadMultiplier: 1,
        bodyweightRatio: 0.93,
        loggingUnit: 'reps',
      },
    }),
  ];
}

describe('catalog domain', () => {
  it('validates clean catalogs and reports all negative error codes deterministically without throwing', () => {
    const validPair = makeBasePair();
    const validManifest: CatalogManifestParity = {
      slugs: ['a', 'b'],
      patternsBySlug: { a: 'hinge', b: 'vertical_pull' },
      frameCountsBySlug: { a: 2, b: 2 },
    };
    const ok = validateCatalogIntegrity(validPair, {
      minMediaFrames: 2,
      requiredMediaFormat: 'svg',
      manifest: validManifest,
    });
    expect(ok.valid).toBe(true);
    expect(ok.errors).toEqual([]);
    expect(ok.stats.totalExercises).toBe(2);
    expect(ok.stats.totalMediaFrames).toBe(4);
    expect(ok.stats.totalSubstitutionEdges).toBe(2);
    expect(ok.stats.countsByPattern.hinge).toBe(1);

    const cyclic = makeBasePair();
    const cyclicNode: Record<string, unknown> = { tempo: '3-1-1-0' };
    cyclicNode.self = cyclicNode;
    (cyclic[0] as unknown as Record<string, unknown>).extra = cyclicNode;

    const cases: Array<{
      label: string;
      build: () => Exercise[];
      options?: ValidateCatalogOptions;
      expectedCode: CatalogValidationErrorCode;
    }> = [
      {
        label: 'duplicate id',
        build: () => [makeBasePair()[0], makeExercise({ id: 'a' })],
        expectedCode: 'DUPLICATE_ID',
      },
      {
        label: 'missing required fields and non-object entry',
        build: () => [
          null as unknown as Exercise,
          {
            ...makeBasePair()[0],
            id: '',
            name: ' ',
            equipment: '',
            aliases: ['ok', ''],
            isBundled: 'yes' as unknown as boolean,
            primaryMuscles: ['' as unknown as string],
            secondaryMuscles: 'bad' as unknown as string[],
            substitutionEdges: [null as unknown as Exercise['substitutionEdges'][number]],
          },
          {
            ...makeBasePair()[1],
            secondaryMuscles: [''],
          },
        ],
        expectedCode: 'MISSING_FIELD',
      },
      {
        label: 'invalid enums',
        build: () => [
          {
            ...makeBasePair()[0],
            movementPattern: 'crawl' as MovementPattern,
            mechanics: 'hybrid' as Mechanics,
            laterality: 'tri' as Exercise['laterality'],
            loadType: 'magic' as Exercise['loadType'],
            mediaFrames: [
              { frameIndex: 1, uri: 'a/1.gif', format: 'gif' as 'svg' },
              { frameIndex: 2, uri: 'a/2.svg', format: 'svg' },
            ],
            substitutionEdges: [
              {
                targetExerciseId: 'b',
                similarityScore: 0.5,
                relationship: 'clone' as 'variation',
              },
            ],
          },
          makeBasePair()[1],
        ],
        expectedCode: 'INVALID_ENUM',
      },
      {
        label: 'empty primary muscles',
        build: () => [makeExercise({ id: 'a', primaryMuscles: [] }), makeBasePair()[1]],
        expectedCode: 'EMPTY_PRIMARY_MUSCLES',
      },
      {
        label: 'duplicate muscle',
        build: () => [
          makeExercise({
            id: 'a',
            primaryMuscles: ['quads', 'Quads'],
            secondaryMuscles: ['glutes', 'glutes'],
          }),
          makeBasePair()[1],
        ],
        expectedCode: 'DUPLICATE_MUSCLE',
      },
      {
        label: 'overlapping muscles',
        build: () => [
          makeExercise({
            id: 'a',
            primaryMuscles: ['quads'],
            secondaryMuscles: ['QUADS'],
          }),
          makeBasePair()[1],
        ],
        expectedCode: 'OVERLAPPING_MUSCLES',
      },
      {
        label: 'invalid media frames (count, order, uri, non-object, wrong format)',
        build: () => [
          {
            ...makeBasePair()[0],
            mediaFrames: [
              null as unknown as Exercise['mediaFrames'][number],
              { frameIndex: 2, uri: 'a/2.webp', format: 'webp' },
              { frameIndex: 1, uri: ' ', format: 'svg' },
            ],
          },
          { ...makeBasePair()[1], mediaFrames: 'nope' as unknown as Exercise['mediaFrames'] },
        ],
        options: { minMediaFrames: 2, requiredMediaFormat: 'svg' },
        expectedCode: 'INVALID_MEDIA_FRAMES',
      },
      {
        label: 'too few media frames',
        build: () => [
          makeExercise({
            id: 'a',
            mediaFrames: [{ frameIndex: 1, uri: 'a/1.svg', format: 'svg' }],
          }),
          makeBasePair()[1],
        ],
        options: { minMediaFrames: 2 },
        expectedCode: 'INVALID_MEDIA_FRAMES',
      },
      {
        label: 'invalid equivalence factors',
        build: () => [
          {
            ...makeBasePair()[0],
            equivalenceFactors: {
              leverageLoadFactor: 3,
              stabilizationFactor: 0.5,
              unilateralFactor: 1.5,
              romWorkFactor: 0.2,
              loadMultiplier: 3 as 1,
              bodyweightRatio: 0.5,
            },
          },
          {
            ...makeBasePair()[1],
            equivalenceFactors: {
              ...makeBasePair()[1].equivalenceFactors,
              bodyweightRatio: 0,
            },
          },
          {
            ...makeExercise({ id: 'c' }),
            equivalenceFactors: null as unknown as Exercise['equivalenceFactors'],
          },
          {
            ...makeExercise({ id: 'd' }),
            equivalenceFactors: {
              ...makeBasePair()[0].equivalenceFactors,
              bodyweightRatio: 1.5,
            },
          },
        ],
        expectedCode: 'INVALID_EQUIVALENCE_FACTORS',
      },
      {
        label: 'invalid logging unit',
        build: () => [
          makeExercise({
            id: 'a',
            equivalenceFactors: {
              ...makeBasePair()[0].equivalenceFactors,
              loggingUnit: 'minutes' as 'reps',
            },
          }),
          makeBasePair()[1],
        ],
        expectedCode: 'INVALID_LOGGING_UNIT',
      },
      {
        label: 'empty substitution edges',
        build: () => [makeExercise({ id: 'a', substitutionEdges: [] }), makeBasePair()[1]],
        expectedCode: 'EMPTY_SUBSTITUTION_EDGES',
      },
      {
        label: 'self-loop edge',
        build: () => [
          makeExercise({
            id: 'a',
            substitutionEdges: [
              { targetExerciseId: 'a', similarityScore: 1, relationship: 'variation' },
            ],
          }),
          makeBasePair()[1],
        ],
        expectedCode: 'SELF_LOOP_EDGE',
      },
      {
        label: 'duplicate edge',
        build: () => [
          makeExercise({
            id: 'a',
            substitutionEdges: [
              { targetExerciseId: 'b', similarityScore: 0.9, relationship: 'variation' },
              { targetExerciseId: 'b', similarityScore: 0.8, relationship: 'equivalent' },
            ],
          }),
          makeBasePair()[1],
        ],
        expectedCode: 'DUPLICATE_EDGE',
      },
      {
        label: 'broken edge',
        build: () => [
          makeExercise({
            id: 'a',
            substitutionEdges: [
              { targetExerciseId: 'missing', similarityScore: 0.7, relationship: 'variation' },
            ],
          }),
          makeBasePair()[1],
        ],
        expectedCode: 'BROKEN_EDGE',
      },
      {
        label: 'invalid edge similarity',
        build: () => [
          makeExercise({
            id: 'a',
            substitutionEdges: [
              { targetExerciseId: 'b', similarityScore: 1.2, relationship: 'variation' },
            ],
          }),
          makeBasePair()[1],
        ],
        expectedCode: 'INVALID_SIMILARITY',
      },
      {
        label: 'pattern underrepresented',
        build: () => makeBasePair(),
        options: { minPerPattern: 1 },
        expectedCode: 'PATTERN_UNDERREPRESENTED',
      },
      {
        label: 'manifest parity mismatch (missing slug, extra id, pattern, frame count)',
        build: () => [
          makeBasePair()[0],
          makeBasePair()[1],
          makeExercise({
            id: 'extra',
            substitutionEdges: [
              { targetExerciseId: 'a', similarityScore: 0.5, relationship: 'equivalent' },
            ],
          }),
          makeExercise({ id: '' }),
        ],
        options: {
          manifest: {
            slugs: ['a', 'b', 'ghost'],
            patternsBySlug: { a: 'squat', b: 'vertical_pull', ghost: 'core' },
            frameCountsBySlug: { a: 3, b: 2, ghost: 2 },
          },
        },
        expectedCode: 'MANIFEST_PARITY_MISMATCH',
      },
      {
        label: 'forbidden removed concept (including cyclic object)',
        build: () => cyclic,
        expectedCode: 'FORBIDDEN_CONCEPT',
      },
    ];

    for (const tc of cases) {
      const result = validateCatalogIntegrity(tc.build(), tc.options);
      expect(result.valid, tc.label).toBe(false);
      expect(
        result.errors.some((err) => err.code === tc.expectedCode),
        tc.label,
      ).toBe(true);
    }
  });

  it('classifies non-rep exercises via isNonRepExercise', () => {
    const base = makeBasePair()[0];
    expect(
      isNonRepExercise({
        ...base,
        equivalenceFactors: { ...base.equivalenceFactors, loggingUnit: 'seconds' },
      }),
    ).toBe(true);
    expect(
      isNonRepExercise({
        ...base,
        equivalenceFactors: { ...base.equivalenceFactors, loggingUnit: 'meters' },
      }),
    ).toBe(true);
    expect(
      isNonRepExercise({
        ...base,
        equivalenceFactors: { ...base.equivalenceFactors, loggingUnit: 'reps' },
      }),
    ).toBe(false);
    expect(
      isNonRepExercise({
        ...base,
        equivalenceFactors: { ...base.equivalenceFactors, loggingUnit: undefined },
      }),
    ).toBe(false);
  });

  it('extracts deduplicated deterministically sorted filter options', () => {
    const catalog = [
      makeExercise({
        id: 'x',
        primaryMuscles: ['Hamstrings', 'glutes'],
        movementPattern: 'hinge',
        equipment: 'Barbell',
        mechanics: 'compound',
      }),
      makeExercise({
        id: 'y',
        primaryMuscles: ['glutes', 'biceps'],
        movementPattern: 'isolation',
        equipment: 'barbell',
        mechanics: 'isolation',
      }),
      makeExercise({
        id: 'z',
        primaryMuscles: ['lats'],
        movementPattern: 'hinge',
        equipment: 'cable',
        mechanics: 'compound',
      }),
    ];

    expect(getCatalogFilterOptions(catalog)).toEqual({
      primaryMuscles: ['biceps', 'glutes', 'hamstrings', 'lats'],
      movementPatterns: ['hinge', 'isolation'],
      equipmentTags: ['barbell', 'cable'],
      mechanics: ['compound', 'isolation'],
    });
  });

  it('ranks exact name and alias matches ahead of prefix, substring, multi-token, and metadata hits', () => {
    const catalog: Exercise[] = [
      makeExercise({
        id: 'meta',
        name: 'Good Morning',
        aliases: [],
        equipment: 'barbell',
        primaryMuscles: ['hamstrings'],
        secondaryMuscles: ['rdl_adjacent'],
      }),
      makeExercise({
        id: 'multi',
        name: 'Hip Hinge Drill',
        aliases: ['Backside Lift'],
        primaryMuscles: ['hamstrings'],
      }),
      makeExercise({
        id: 'alias_sub',
        name: 'Single Leg Lift',
        aliases: ['Modified RDL Hold'],
      }),
      makeExercise({
        id: 'name_sub',
        name: 'Dumbbell RDL Variation',
        aliases: [],
      }),
      makeExercise({
        id: 'alias_prefix',
        name: 'Kettlebell Hinge',
        aliases: ['RDL Lite'],
      }),
      makeExercise({
        id: 'name_prefix',
        name: 'RDL Tempo',
        aliases: [],
      }),
      makeExercise({
        id: 'alias_exact',
        name: 'Romanian Deadlift',
        aliases: ['RDL', 'Barbell RDL'],
      }),
      makeExercise({
        id: 'name_exact',
        name: 'RDL',
        aliases: [],
      }),
      makeExercise({
        id: 'pull_a',
        name: 'Pull Up',
        aliases: ['BW Pull-Up'],
        movementPattern: 'vertical_pull',
        equipment: 'bodyweight',
      }),
      makeExercise({
        id: 'pull_b',
        name: 'Pull-Up Negative',
        aliases: [],
        movementPattern: 'vertical_pull',
        equipment: 'bodyweight',
      }),
      makeExercise({
        id: 'multi_hit',
        name: 'Overhead Press',
        aliases: ['OHP', 'Strict Barbell Press'],
        movementPattern: 'vertical_push',
        equipment: 'barbell',
        primaryMuscles: ['shoulders'],
      }),
      makeExercise({
        id: 'kb_hit',
        name: 'Goblet Swing',
        aliases: [],
        equipment: 'kettlebell',
        primaryMuscles: ['glutes'],
        secondaryMuscles: ['hamstrings'],
      }),
    ];

    expect(searchExercises(catalog, { text: 'RDL' }).map((e) => e.id)).toEqual([
      'name_exact',
      'alias_exact',
      'name_prefix',
      'alias_prefix',
      'name_sub',
      'alias_sub',
      'meta',
    ]);

    expect(searchExercises(catalog, { text: 'ohp' }).map((e) => e.id)).toEqual(['multi_hit']);
    expect(searchExercises(catalog, { text: 'overhead strict' }).map((e) => e.id)).toEqual([
      'multi_hit',
    ]);
    expect(searchExercises(catalog, { text: 'hip backside' }).map((e) => e.id)).toEqual(['multi']);
    expect(searchExercises(catalog, { text: 'kettlebell' }).map((e) => e.id)).toEqual([
      'alias_prefix',
      'kb_hit',
    ]);
    expect(searchExercises(catalog, { text: 'hamstrings' }).map((e) => e.id)).toEqual([
      'kb_hit',
      'meta',
      'multi',
    ]);

    const hyphen = searchExercises(catalog, { text: 'pull-up' }).map((e) => e.id);
    const underscore = searchExercises(catalog, { text: 'pull_up' }).map((e) => e.id);
    const spaced = searchExercises(catalog, { text: '  PULL   up  ' }).map((e) => e.id);
    expect(hyphen).toEqual(['pull_a', 'pull_b']);
    expect(underscore).toEqual(hyphen);
    expect(spaced).toEqual(hyphen);
  });

  it('applies AND multi-facet filters, ignores blank facets, sorts empty queries deterministically, and returns [] on unsatisfiable filters', () => {
    const catalog = [
      makeExercise({
        id: 'b2',
        name: 'Beta Press',
        movementPattern: 'horizontal_push',
        equipment: 'dumbbell',
        primaryMuscles: ['chest'],
        mechanics: 'compound',
      }),
      makeExercise({
        id: 'b1',
        name: 'Beta Press',
        movementPattern: 'horizontal_push',
        equipment: 'barbell',
        primaryMuscles: ['chest'],
        mechanics: 'compound',
      }),
      makeExercise({
        id: 'a1',
        name: 'Alpha Curl',
        movementPattern: 'isolation',
        equipment: 'dumbbell',
        primaryMuscles: ['biceps'],
        mechanics: 'isolation',
      }),
    ];

    expect(searchExercises(catalog).map((e) => e.id)).toEqual(['a1', 'b1', 'b2']);
    expect(
      searchExercises(catalog, { text: '---', equipment: '   ', primaryMuscle: ' ' }).map(
        (e) => e.id,
      ),
    ).toEqual(['a1', 'b1', 'b2']);
    expect(
      searchExercises(catalog, {
        primaryMuscle: 'CHEST',
        movementPattern: 'horizontal_push',
        equipment: 'Dumbbell',
        mechanics: 'compound',
      }).map((e) => e.id),
    ).toEqual(['b2']);
    expect(
      searchExercises(catalog, {
        primaryMuscle: 'chest',
        equipment: 'kettlebell',
      }),
    ).toEqual([]);
  });

  it('completes alias and multi-facet searches across 500 exercises in under 50 ms', () => {
    const patterns: MovementPattern[] = [
      'squat',
      'hinge',
      'horizontal_push',
      'horizontal_pull',
      'vertical_push',
      'vertical_pull',
      'lunge',
      'carry',
      'core',
      'isolation',
    ];
    const equipment = ['barbell', 'dumbbell', 'cable', 'machine', 'kettlebell'];
    const muscles = ['quads', 'hamstrings', 'chest', 'lats', 'shoulders', 'biceps'];

    const synthetic: Exercise[] = Array.from({ length: 500 }, (_, i) =>
      makeExercise({
        id: `ex_${String(i).padStart(3, '0')}`,
        name: `Movement ${i} Press Lift`,
        aliases: [`AL${i}`, i % 10 === 0 ? 'RDL Variant' : `Short-${i}`],
        movementPattern: patterns[i % patterns.length],
        equipment: equipment[i % equipment.length],
        primaryMuscles: [muscles[i % muscles.length]],
        secondaryMuscles: [muscles[(i + 1) % muscles.length]],
        mechanics: i % 3 === 0 ? 'isolation' : 'compound',
      }),
    );

    const queries: CatalogSearchFilter[] = [
      { text: 'rdl' },
      { text: 'movement press', equipment: 'barbell', mechanics: 'compound' },
      { text: 'hamstrings', movementPattern: 'hinge' },
      { primaryMuscle: 'chest', equipment: 'dumbbell' },
    ];

    // Warm up once before timing.
    for (const query of queries) {
      searchExercises(synthetic, query);
    }

    let worstMs = 0;
    for (const query of queries) {
      const start = performance.now();
      searchExercises(synthetic, query);
      const elapsed = performance.now() - start;
      if (elapsed > worstMs) {
        worstMs = elapsed;
      }
    }

    expect(worstMs).toBeLessThan(50);
  });

  const exercisePool: Exercise[] = [
    makeExercise({
      id: 'ex_rdl',
      name: 'Romanian Deadlift',
      aliases: ['RDL', 'Barbell-RDL'],
      primaryMuscles: ['hamstrings', 'glutes'],
      movementPattern: 'hinge',
      equipment: 'barbell',
      mechanics: 'compound',
    }),
    makeExercise({
      id: 'ex_ohp',
      name: 'Overhead Press',
      aliases: ['OHP', 'Military_Press'],
      primaryMuscles: ['shoulders'],
      movementPattern: 'vertical_push',
      equipment: 'barbell',
      mechanics: 'compound',
    }),
    makeExercise({
      id: 'ex_pull',
      name: 'Pull Up',
      aliases: ['Pull-Up'],
      primaryMuscles: ['lats'],
      movementPattern: 'vertical_pull',
      equipment: 'bodyweight',
      mechanics: 'compound',
    }),
    makeExercise({
      id: 'ex_curl',
      name: 'Dumbbell Curl',
      aliases: ['DB Curl'],
      primaryMuscles: ['biceps'],
      movementPattern: 'isolation',
      equipment: 'dumbbell',
      mechanics: 'isolation',
    }),
    makeExercise({
      id: 'ex_row',
      name: 'Cable Row',
      aliases: ['Seated_Row'],
      primaryMuscles: ['upper_back', 'lats'],
      movementPattern: 'horizontal_pull',
      equipment: 'cable',
      mechanics: 'compound',
    }),
  ];

  it('satisfies subset, monotonicity, and idempotence invariants (property)', () => {
    const queryArb = fc.record<CatalogSearchFilter>({
      text: fc.option(fc.constantFrom('rdl', 'press', 'barbell', 'pull up', 'lats', 'xyz'), {
        nil: undefined,
      }),
      primaryMuscle: fc.option(fc.constantFrom('hamstrings', 'shoulders', 'lats', 'biceps'), {
        nil: undefined,
      }),
      movementPattern: fc.option(
        fc.constantFrom<MovementPattern>(
          'hinge',
          'vertical_push',
          'vertical_pull',
          'horizontal_pull',
          'isolation',
        ),
        { nil: undefined },
      ),
      equipment: fc.option(fc.constantFrom('barbell', 'dumbbell', 'cable', 'bodyweight'), {
        nil: undefined,
      }),
      mechanics: fc.option(fc.constantFrom<Mechanics>('compound', 'isolation'), { nil: undefined }),
    });

    fc.assert(
      fc.property(queryArb, fc.constantFrom<Mechanics>('compound', 'isolation'), (query, extra) => {
        const result = searchExercises(exercisePool, query);
        const resultIds = result.map((ex) => ex.id);
        const poolIds = new Set(exercisePool.map((ex) => ex.id));

        for (const ex of result) {
          expect(poolIds.has(ex.id)).toBe(true);
          if (query.primaryMuscle !== undefined) {
            expect(ex.primaryMuscles.map((m) => m.toLowerCase())).toContain(
              query.primaryMuscle.toLowerCase(),
            );
          }
          if (query.movementPattern !== undefined) {
            expect(ex.movementPattern).toBe(query.movementPattern);
          }
          if (query.equipment !== undefined) {
            expect(ex.equipment.toLowerCase()).toBe(query.equipment.toLowerCase());
          }
          if (query.mechanics !== undefined) {
            expect(ex.mechanics).toBe(query.mechanics);
          }
        }

        if (query.mechanics === undefined) {
          const narrowed = searchExercises(exercisePool, { ...query, mechanics: extra });
          expect(narrowed.length).toBeLessThanOrEqual(result.length);
        } else if (query.equipment === undefined) {
          const narrowed = searchExercises(exercisePool, { ...query, equipment: 'barbell' });
          expect(narrowed.length).toBeLessThanOrEqual(result.length);
        }
        expect(searchExercises(result, query).map((ex) => ex.id)).toEqual(resultIds);
      }),
      { numRuns: 1000 },
    );
  });

  it('produces identical ordered IDs under separator/case changes and shuffled inputs (property)', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('pull up', 'barbell rdl', 'db curl', 'military press', 'seated row'),
        fc.constantFrom('-', '_', '   '),
        fc.boolean(),
        fc.shuffledSubarray(exercisePool, {
          minLength: exercisePool.length,
          maxLength: exercisePool.length,
        }),
        (baseText, sep, upper, shuffled) => {
          const variant = (upper ? baseText.toUpperCase() : baseText).replace(/ /g, sep);
          const baselineIds = searchExercises(exercisePool, { text: baseText }).map((ex) => ex.id);
          const variantIds = searchExercises(shuffled, { text: variant }).map((ex) => ex.id);
          expect(variantIds).toEqual(baselineIds);
        },
      ),
      { numRuns: 1000 },
    );
  });
});
