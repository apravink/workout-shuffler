// Pure-TS catalog integrity validation, alias/facet search, and filter helpers (01-exercise-library).
// Zero React, Expo, Node I/O, or non-deterministic globals (NFR-PLAT-002, NFR-SAFE-002).

import type {
  Exercise,
  Laterality,
  LoadType,
  LoggingUnit,
  Mechanics,
  MediaFormat,
  MovementPattern,
  SubstitutionRelationship,
} from './types';

const MOVEMENT_PATTERNS: readonly MovementPattern[] = [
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

const MOVEMENT_PATTERN_SET = new Set<string>(MOVEMENT_PATTERNS);
const MECHANICS_SET = new Set<string>(['compound', 'isolation'] satisfies readonly Mechanics[]);
const LATERALITY_SET = new Set<string>(['bilateral', 'unilateral'] satisfies readonly Laterality[]);
const LOAD_TYPE_SET = new Set<string>([
  'external',
  'bodyweight',
  'assisted',
] satisfies readonly LoadType[]);
const MEDIA_FORMAT_SET = new Set<string>(['svg', 'webp', 'png'] satisfies readonly MediaFormat[]);
const SUBSTITUTION_RELATIONSHIP_SET = new Set<string>([
  'variation',
  'equivalent',
  'regression',
  'progression',
] satisfies readonly SubstitutionRelationship[]);
const LOGGING_UNIT_SET = new Set<string>([
  'reps',
  'seconds',
  'meters',
] satisfies readonly LoggingUnit[]);

// Normalized (lowercase, hyphens/underscores stripped) keys for BRD-001 v1.4.0 removed concepts.
const FORBIDDEN_KEY_NORMALIZED = new Set<string>([
  'equipmentprofile',
  'equipmentprofiles',
  'gymprofile',
  'gymprofiles',
  'injuries',
  'injuryexclusions',
  'jointstress',
  'contraindications',
  'excludedexercises',
  'avoidjoints',
  'settype',
  'settypes',
  'warmup',
  'dropset',
  'failureset',
  'tempo',
  'eccentricseconds',
  'concentricseconds',
  'techniquecues',
  'formcues',
  'instructions',
  'shufflemode',
  'shufflemodes',
  'rationale',
  'rationaleprose',
  'pairrationale',
  'archived',
  'archivedat',
  'isarchived',
  'apikey',
  'byokapikey',
  'openaiapikey',
  'geminiapikey',
  'cardio',
  'gps',
  'gpstrack',
  'routepolyline',
  'heartrate',
  'pace',
]);

// RES-003 §2.1–§2.3 bounds for EquivalenceFactors.
const LEVERAGE_LOAD_RANGE = [0.5, 2.2] as const;
const STABILIZATION_RANGE = [0.8, 1.45] as const;
const UNILATERAL_RANGE = [1.0, 1.15] as const;
const ROM_WORK_RANGE = [0.7, 1.3] as const;
const BODYWEIGHT_RATIO_RANGE = [0.0, 1.0] as const;

export type CatalogValidationErrorCode =
  | 'DUPLICATE_ID'
  | 'MISSING_FIELD'
  | 'INVALID_ENUM'
  | 'EMPTY_PRIMARY_MUSCLES'
  | 'OVERLAPPING_MUSCLES'
  | 'DUPLICATE_MUSCLE'
  | 'INVALID_MEDIA_FRAMES'
  | 'INVALID_EQUIVALENCE_FACTORS'
  | 'INVALID_LOGGING_UNIT'
  | 'EMPTY_SUBSTITUTION_EDGES'
  | 'SELF_LOOP_EDGE'
  | 'DUPLICATE_EDGE'
  | 'BROKEN_EDGE'
  | 'INVALID_SIMILARITY'
  | 'PATTERN_UNDERREPRESENTED'
  | 'MANIFEST_PARITY_MISMATCH'
  | 'FORBIDDEN_CONCEPT';

export interface CatalogValidationError {
  readonly code: CatalogValidationErrorCode;
  readonly exerciseId: string | null;
  readonly field?: string;
  readonly message: string;
}

export interface CatalogManifestParity {
  readonly slugs: readonly string[];
  readonly patternsBySlug: Readonly<Record<string, MovementPattern>>;
  readonly frameCountsBySlug: Readonly<Record<string, number>>;
}

export interface ValidateCatalogOptions {
  readonly minPerPattern?: number;
  readonly minMediaFrames?: number;
  readonly requiredMediaFormat?: MediaFormat;
  readonly manifest?: CatalogManifestParity;
}

export interface CatalogStats {
  readonly totalExercises: number;
  readonly totalMediaFrames: number;
  readonly totalSubstitutionEdges: number;
  readonly countsByPattern: Readonly<Record<MovementPattern, number>>;
}

export interface CatalogValidationResult {
  readonly valid: boolean;
  readonly errors: readonly CatalogValidationError[];
  readonly stats: CatalogStats;
}

export interface CatalogSearchFilter {
  readonly text?: string;
  readonly primaryMuscle?: string;
  readonly movementPattern?: MovementPattern;
  readonly equipment?: string;
  readonly mechanics?: Mechanics;
}

export interface CatalogFilterOptions {
  readonly primaryMuscles: readonly string[];
  readonly movementPatterns: readonly MovementPattern[];
  readonly equipmentTags: readonly string[];
  readonly mechanics: readonly Mechanics[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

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

function normalizeSearchText(raw: string): string {
  return raw.toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeOptionalFacet(raw: string | undefined): string | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const normalized = raw.trim().toLowerCase();
  return normalized.length > 0 ? normalized : undefined;
}

function createEmptyPatternCounts(): Record<MovementPattern, number> {
  return {
    squat: 0,
    hinge: 0,
    horizontal_push: 0,
    horizontal_pull: 0,
    vertical_push: 0,
    vertical_pull: 0,
    lunge: 0,
    carry: 0,
    core: 0,
    isolation: 0,
  };
}

function scanForbiddenConcepts(
  value: unknown,
  exerciseId: string | null,
  errors: CatalogValidationError[],
  visited: Set<object>,
  prefix: string,
): void {
  if (typeof value !== 'object' || value === null || visited.has(value)) {
    return;
  }
  visited.add(value);
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      scanForbiddenConcepts(value[i], exerciseId, errors, visited, `${prefix}[${i}]`);
    }
    return;
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const field = prefix.length > 0 ? `${prefix}.${key}` : key;
    const normalizedKey = key.toLowerCase().replace(/[-_]+/g, '');
    if (FORBIDDEN_KEY_NORMALIZED.has(normalizedKey)) {
      errors.push({
        code: 'FORBIDDEN_CONCEPT',
        exerciseId,
        field,
        message: `Forbidden BRD-001 removed concept property "${field}".`,
      });
    }
    scanForbiddenConcepts(record[key], exerciseId, errors, visited, field);
  }
}

function validateMuscles(
  record: Record<string, unknown>,
  exerciseId: string | null,
  errors: CatalogValidationError[],
): void {
  const primarySet = new Set<string>();
  const primaryRaw = record.primaryMuscles;
  if (!Array.isArray(primaryRaw) || primaryRaw.length === 0) {
    errors.push({
      code: 'EMPTY_PRIMARY_MUSCLES',
      exerciseId,
      field: 'primaryMuscles',
      message: 'primaryMuscles must be a non-empty array.',
    });
  } else {
    for (const muscle of primaryRaw) {
      if (!isNonEmptyString(muscle)) {
        errors.push({
          code: 'MISSING_FIELD',
          exerciseId,
          field: 'primaryMuscles',
          message: 'primaryMuscles entries must be non-empty strings.',
        });
        continue;
      }
      const normalized = muscle.trim().toLowerCase();
      if (primarySet.has(normalized)) {
        errors.push({
          code: 'DUPLICATE_MUSCLE',
          exerciseId,
          field: 'primaryMuscles',
          message: `Duplicate primary muscle "${normalized}".`,
        });
      } else {
        primarySet.add(normalized);
      }
    }
  }

  const secondaryRaw = record.secondaryMuscles;
  if (!Array.isArray(secondaryRaw)) {
    errors.push({
      code: 'MISSING_FIELD',
      exerciseId,
      field: 'secondaryMuscles',
      message: 'secondaryMuscles must be an array.',
    });
    return;
  }

  const secondarySet = new Set<string>();
  for (const muscle of secondaryRaw) {
    if (!isNonEmptyString(muscle)) {
      errors.push({
        code: 'MISSING_FIELD',
        exerciseId,
        field: 'secondaryMuscles',
        message: 'secondaryMuscles entries must be non-empty strings.',
      });
      continue;
    }
    const normalized = muscle.trim().toLowerCase();
    if (secondarySet.has(normalized)) {
      errors.push({
        code: 'DUPLICATE_MUSCLE',
        exerciseId,
        field: 'secondaryMuscles',
        message: `Duplicate secondary muscle "${normalized}".`,
      });
    } else {
      secondarySet.add(normalized);
    }
    if (primarySet.has(normalized)) {
      errors.push({
        code: 'OVERLAPPING_MUSCLES',
        exerciseId,
        field: 'secondaryMuscles',
        message: `Muscle "${normalized}" appears in both primaryMuscles and secondaryMuscles.`,
      });
    }
  }
}

function validateMediaFrames(
  rawFrames: unknown,
  exerciseId: string | null,
  minMediaFrames: number,
  requiredMediaFormat: MediaFormat | undefined,
  errors: CatalogValidationError[],
): number {
  if (!Array.isArray(rawFrames)) {
    errors.push({
      code: 'INVALID_MEDIA_FRAMES',
      exerciseId,
      field: 'mediaFrames',
      message: 'mediaFrames must be an array.',
    });
    return 0;
  }

  if (rawFrames.length < minMediaFrames) {
    errors.push({
      code: 'INVALID_MEDIA_FRAMES',
      exerciseId,
      field: 'mediaFrames',
      message: `Expected at least ${minMediaFrames} mediaFrames, found ${rawFrames.length}.`,
    });
  }

  let prevFrameIndex = -1;
  for (let i = 0; i < rawFrames.length; i += 1) {
    const frame = rawFrames[i];
    if (!isRecord(frame)) {
      errors.push({
        code: 'INVALID_MEDIA_FRAMES',
        exerciseId,
        field: `mediaFrames[${i}]`,
        message: 'Media frame must be an object.',
      });
      continue;
    }
    if (
      typeof frame.frameIndex !== 'number' ||
      !Number.isInteger(frame.frameIndex) ||
      frame.frameIndex < 0 ||
      frame.frameIndex <= prevFrameIndex
    ) {
      errors.push({
        code: 'INVALID_MEDIA_FRAMES',
        exerciseId,
        field: `mediaFrames[${i}].frameIndex`,
        message: 'frameIndex must be a non-negative integer in strictly ascending order.',
      });
    } else {
      prevFrameIndex = frame.frameIndex;
    }
    if (!isNonEmptyString(frame.uri)) {
      errors.push({
        code: 'INVALID_MEDIA_FRAMES',
        exerciseId,
        field: `mediaFrames[${i}].uri`,
        message: 'Media frame uri must be a non-empty string.',
      });
    }
    if (typeof frame.format !== 'string' || !MEDIA_FORMAT_SET.has(frame.format)) {
      errors.push({
        code: 'INVALID_ENUM',
        exerciseId,
        field: `mediaFrames[${i}].format`,
        message: `Invalid MediaFormat "${String(frame.format)}".`,
      });
    } else if (requiredMediaFormat !== undefined && frame.format !== requiredMediaFormat) {
      errors.push({
        code: 'INVALID_MEDIA_FRAMES',
        exerciseId,
        field: `mediaFrames[${i}].format`,
        message: `Expected MediaFormat "${requiredMediaFormat}", found "${frame.format}".`,
      });
    }
  }

  return rawFrames.length;
}

function validateEquivalenceFactors(
  rawFactors: unknown,
  loadType: unknown,
  exerciseId: string | null,
  errors: CatalogValidationError[],
): void {
  if (!isRecord(rawFactors)) {
    errors.push({
      code: 'INVALID_EQUIVALENCE_FACTORS',
      exerciseId,
      field: 'equivalenceFactors',
      message: 'equivalenceFactors must be an object.',
    });
    return;
  }

  const rangeChecks: readonly (readonly [string, readonly [number, number]])[] = [
    ['leverageLoadFactor', LEVERAGE_LOAD_RANGE],
    ['stabilizationFactor', STABILIZATION_RANGE],
    ['unilateralFactor', UNILATERAL_RANGE],
    ['romWorkFactor', ROM_WORK_RANGE],
  ];
  for (const [field, [min, max]] of rangeChecks) {
    if (!isFiniteInRange(rawFactors[field], min, max)) {
      errors.push({
        code: 'INVALID_EQUIVALENCE_FACTORS',
        exerciseId,
        field: `equivalenceFactors.${field}`,
        message: `${field} must be a finite number in [${min}, ${max}].`,
      });
    }
  }

  if (rawFactors.loadMultiplier !== 1 && rawFactors.loadMultiplier !== 2) {
    errors.push({
      code: 'INVALID_EQUIVALENCE_FACTORS',
      exerciseId,
      field: 'equivalenceFactors.loadMultiplier',
      message: 'loadMultiplier must be 1 or 2.',
    });
  }

  const bwRatio = rawFactors.bodyweightRatio;
  if (!isFiniteInRange(bwRatio, BODYWEIGHT_RATIO_RANGE[0], BODYWEIGHT_RATIO_RANGE[1])) {
    errors.push({
      code: 'INVALID_EQUIVALENCE_FACTORS',
      exerciseId,
      field: 'equivalenceFactors.bodyweightRatio',
      message: 'bodyweightRatio must be a finite number in [0, 1].',
    });
  } else if (loadType === 'external' && bwRatio !== 0) {
    errors.push({
      code: 'INVALID_EQUIVALENCE_FACTORS',
      exerciseId,
      field: 'equivalenceFactors.bodyweightRatio',
      message: 'bodyweightRatio must be 0 when loadType is "external".',
    });
  } else if ((loadType === 'bodyweight' || loadType === 'assisted') && bwRatio <= 0) {
    errors.push({
      code: 'INVALID_EQUIVALENCE_FACTORS',
      exerciseId,
      field: 'equivalenceFactors.bodyweightRatio',
      message: `bodyweightRatio must be > 0 when loadType is "${loadType}".`,
    });
  }

  if (
    rawFactors.loggingUnit !== undefined &&
    (typeof rawFactors.loggingUnit !== 'string' || !LOGGING_UNIT_SET.has(rawFactors.loggingUnit))
  ) {
    errors.push({
      code: 'INVALID_LOGGING_UNIT',
      exerciseId,
      field: 'equivalenceFactors.loggingUnit',
      message: `Invalid LoggingUnit "${String(rawFactors.loggingUnit)}".`,
    });
  }
}

function validateSubstitutionEdges(
  rawEdges: unknown,
  exerciseId: string | null,
  knownIds: ReadonlySet<string>,
  errors: CatalogValidationError[],
): number {
  if (!Array.isArray(rawEdges) || rawEdges.length === 0) {
    errors.push({
      code: 'EMPTY_SUBSTITUTION_EDGES',
      exerciseId,
      field: 'substitutionEdges',
      message: 'substitutionEdges must contain at least 1 outbound edge.',
    });
    return 0;
  }

  const seenTargets = new Set<string>();
  for (let i = 0; i < rawEdges.length; i += 1) {
    const edge = rawEdges[i];
    if (!isRecord(edge)) {
      errors.push({
        code: 'MISSING_FIELD',
        exerciseId,
        field: `substitutionEdges[${i}]`,
        message: 'Substitution edge must be an object.',
      });
      continue;
    }

    const targetId = edge.targetExerciseId;
    if (!isNonEmptyString(targetId)) {
      errors.push({
        code: 'MISSING_FIELD',
        exerciseId,
        field: `substitutionEdges[${i}].targetExerciseId`,
        message: 'targetExerciseId must be a non-empty string.',
      });
    } else if (exerciseId !== null && targetId === exerciseId) {
      errors.push({
        code: 'SELF_LOOP_EDGE',
        exerciseId,
        field: `substitutionEdges[${i}].targetExerciseId`,
        message: `Exercise "${exerciseId}" cannot reference itself.`,
      });
    } else {
      if (seenTargets.has(targetId)) {
        errors.push({
          code: 'DUPLICATE_EDGE',
          exerciseId,
          field: `substitutionEdges[${i}].targetExerciseId`,
          message: `Duplicate substitution edge target "${targetId}".`,
        });
      } else {
        seenTargets.add(targetId);
      }
      if (!knownIds.has(targetId)) {
        errors.push({
          code: 'BROKEN_EDGE',
          exerciseId,
          field: `substitutionEdges[${i}].targetExerciseId`,
          message: `Substitution edge target "${targetId}" does not exist in catalog.`,
        });
      }
    }

    if (!isFiniteInRange(edge.similarityScore, 0, 1)) {
      errors.push({
        code: 'INVALID_SIMILARITY',
        exerciseId,
        field: `substitutionEdges[${i}].similarityScore`,
        message: 'similarityScore must be a finite number in [0, 1].',
      });
    }

    if (
      typeof edge.relationship !== 'string' ||
      !SUBSTITUTION_RELATIONSHIP_SET.has(edge.relationship)
    ) {
      errors.push({
        code: 'INVALID_ENUM',
        exerciseId,
        field: `substitutionEdges[${i}].relationship`,
        message: `Invalid SubstitutionRelationship "${String(edge.relationship)}".`,
      });
    }
  }

  return rawEdges.length;
}

/**
 * Validates an exercise catalog deterministically without throwing on malformed entries.
 * Checks schema fields, enums, muscle disjointness, SVG/media frames, RES-003 bounds,
 * substitution graph integrity, removed BRD concepts, pattern minimums, and optional manifest parity.
 */
export function validateCatalogIntegrity(
  exercises: readonly Exercise[],
  options?: ValidateCatalogOptions,
): CatalogValidationResult {
  const errors: CatalogValidationError[] = [];
  const countsByPattern = createEmptyPatternCounts();
  const minPerPattern = options?.minPerPattern ?? 0;
  const minMediaFrames = options?.minMediaFrames ?? 2;
  const requiredMediaFormat = options?.requiredMediaFormat;
  const knownIds = new Set<string>();

  // Pass 1: collect valid unique IDs so Pass 2 can validate outbound substitution targets.
  for (const entry of exercises) {
    if (!isRecord(entry)) {
      continue;
    }
    const id = entry.id;
    if (!isNonEmptyString(id)) {
      continue;
    }
    if (knownIds.has(id)) {
      errors.push({
        code: 'DUPLICATE_ID',
        exerciseId: id,
        field: 'id',
        message: `Duplicate exercise id "${id}".`,
      });
    } else {
      knownIds.add(id);
    }
  }

  let totalMediaFrames = 0;
  let totalSubstitutionEdges = 0;

  // Pass 2: validate each entry completely.
  for (const entry of exercises) {
    if (!isRecord(entry)) {
      errors.push({
        code: 'MISSING_FIELD',
        exerciseId: null,
        message: 'Catalog entry must be an object.',
      });
      continue;
    }

    const exerciseId = isNonEmptyString(entry.id) ? entry.id : null;
    if (exerciseId === null) {
      errors.push({
        code: 'MISSING_FIELD',
        exerciseId: null,
        field: 'id',
        message: 'id must be a non-empty string.',
      });
    }
    if (!isNonEmptyString(entry.name)) {
      errors.push({
        code: 'MISSING_FIELD',
        exerciseId,
        field: 'name',
        message: 'name must be a non-empty string.',
      });
    }
    if (!isNonEmptyString(entry.equipment)) {
      errors.push({
        code: 'MISSING_FIELD',
        exerciseId,
        field: 'equipment',
        message: 'equipment must be a non-empty string.',
      });
    }
    if (!Array.isArray(entry.aliases) || !entry.aliases.every(isNonEmptyString)) {
      errors.push({
        code: 'MISSING_FIELD',
        exerciseId,
        field: 'aliases',
        message: 'aliases must be an array of non-empty strings.',
      });
    }
    if (typeof entry.isBundled !== 'boolean') {
      errors.push({
        code: 'MISSING_FIELD',
        exerciseId,
        field: 'isBundled',
        message: 'isBundled must be a boolean.',
      });
    }

    if (
      typeof entry.movementPattern !== 'string' ||
      !MOVEMENT_PATTERN_SET.has(entry.movementPattern)
    ) {
      errors.push({
        code: 'INVALID_ENUM',
        exerciseId,
        field: 'movementPattern',
        message: `Invalid MovementPattern "${String(entry.movementPattern)}".`,
      });
    } else {
      countsByPattern[entry.movementPattern as MovementPattern] += 1;
    }
    if (typeof entry.mechanics !== 'string' || !MECHANICS_SET.has(entry.mechanics)) {
      errors.push({
        code: 'INVALID_ENUM',
        exerciseId,
        field: 'mechanics',
        message: `Invalid Mechanics "${String(entry.mechanics)}".`,
      });
    }
    if (typeof entry.laterality !== 'string' || !LATERALITY_SET.has(entry.laterality)) {
      errors.push({
        code: 'INVALID_ENUM',
        exerciseId,
        field: 'laterality',
        message: `Invalid Laterality "${String(entry.laterality)}".`,
      });
    }
    if (typeof entry.loadType !== 'string' || !LOAD_TYPE_SET.has(entry.loadType)) {
      errors.push({
        code: 'INVALID_ENUM',
        exerciseId,
        field: 'loadType',
        message: `Invalid LoadType "${String(entry.loadType)}".`,
      });
    }

    validateMuscles(entry, exerciseId, errors);
    totalMediaFrames += validateMediaFrames(
      entry.mediaFrames,
      exerciseId,
      minMediaFrames,
      requiredMediaFormat,
      errors,
    );
    validateEquivalenceFactors(entry.equivalenceFactors, entry.loadType, exerciseId, errors);
    totalSubstitutionEdges += validateSubstitutionEdges(
      entry.substitutionEdges,
      exerciseId,
      knownIds,
      errors,
    );
    scanForbiddenConcepts(entry, exerciseId, errors, new Set<object>(), '');
  }

  if (minPerPattern > 0) {
    for (const pattern of MOVEMENT_PATTERNS) {
      if (countsByPattern[pattern] < minPerPattern) {
        errors.push({
          code: 'PATTERN_UNDERREPRESENTED',
          exerciseId: null,
          field: 'movementPattern',
          message: `Movement pattern "${pattern}" has ${countsByPattern[pattern]} exercises (minimum ${minPerPattern}).`,
        });
      }
    }
  }

  if (options?.manifest !== undefined) {
    const { slugs, patternsBySlug, frameCountsBySlug } = options.manifest;
    const manifestSlugSet = new Set(slugs);
    for (const slug of slugs) {
      if (!knownIds.has(slug)) {
        errors.push({
          code: 'MANIFEST_PARITY_MISMATCH',
          exerciseId: slug,
          field: 'id',
          message: `Manifest slug "${slug}" is missing from catalog.`,
        });
      }
    }
    for (const entry of exercises) {
      if (!isRecord(entry) || !isNonEmptyString(entry.id)) {
        continue;
      }
      const id = entry.id;
      if (!manifestSlugSet.has(id)) {
        errors.push({
          code: 'MANIFEST_PARITY_MISMATCH',
          exerciseId: id,
          field: 'id',
          message: `Catalog exercise "${id}" is missing from manifest.`,
        });
        continue;
      }
      if (hasOwn(patternsBySlug, id) && entry.movementPattern !== patternsBySlug[id]) {
        errors.push({
          code: 'MANIFEST_PARITY_MISMATCH',
          exerciseId: id,
          field: 'movementPattern',
          message: `Catalog pattern "${String(entry.movementPattern)}" differs from manifest "${patternsBySlug[id]}".`,
        });
      }
      if (
        hasOwn(frameCountsBySlug, id) &&
        Array.isArray(entry.mediaFrames) &&
        entry.mediaFrames.length !== frameCountsBySlug[id]
      ) {
        errors.push({
          code: 'MANIFEST_PARITY_MISMATCH',
          exerciseId: id,
          field: 'mediaFrames',
          message: `Catalog frame count ${entry.mediaFrames.length} differs from manifest ${frameCountsBySlug[id]}.`,
        });
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    stats: {
      totalExercises: exercises.length,
      totalMediaFrames,
      totalSubstitutionEdges,
      countsByPattern,
    },
  };
}

function computeSearchRank(
  exercise: Exercise,
  lowerName: string,
  normalizedQuery: string,
  tokens: readonly string[],
): number {
  const normalizedName = normalizeSearchText(lowerName);
  if (normalizedName === normalizedQuery) {
    return 0;
  }

  let bestAliasRank = 99;
  const normalizedAliases: string[] = [];
  for (let i = 0; i < exercise.aliases.length; i += 1) {
    const normalizedAlias = normalizeSearchText(exercise.aliases[i]);
    normalizedAliases.push(normalizedAlias);
    if (normalizedAlias === normalizedQuery) {
      return 1;
    }
    if (bestAliasRank > 3 && normalizedAlias.startsWith(normalizedQuery)) {
      bestAliasRank = 3;
    } else if (bestAliasRank > 5 && normalizedAlias.includes(normalizedQuery)) {
      bestAliasRank = 5;
    }
  }

  if (normalizedName.startsWith(normalizedQuery)) {
    return 2;
  }
  if (bestAliasRank === 3) {
    return 3;
  }
  if (normalizedName.includes(normalizedQuery)) {
    return 4;
  }
  if (bestAliasRank === 5) {
    return 5;
  }

  const nameAndAliasesText =
    normalizedAliases.length > 0
      ? `${normalizedName} ${normalizedAliases.join(' ')}`
      : normalizedName;
  let allInPrimary = true;
  for (let i = 0; i < tokens.length; i += 1) {
    if (!nameAndAliasesText.includes(tokens[i])) {
      allInPrimary = false;
      break;
    }
  }
  if (allInPrimary) {
    return 6;
  }

  const metadataText = normalizeSearchText(
    `${exercise.equipment} ${exercise.primaryMuscles.join(' ')} ${exercise.secondaryMuscles.join(' ')}`,
  );
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!nameAndAliasesText.includes(token) && !metadataText.includes(token)) {
      return -1;
    }
  }
  return 7;
}

/**
 * Searches and filters exercises with normalized case-insensitive alias/name/equipment/muscle
 * matching, AND multi-facet filters, and cross-engine deterministic UTF-16 sorting.
 */
export function searchExercises(
  exercises: readonly Exercise[],
  query?: CatalogSearchFilter,
): readonly Exercise[] {
  const normalizedQuery = query?.text !== undefined ? normalizeSearchText(query.text) : '';
  const hasText = normalizedQuery.length > 0;
  const tokens = hasText ? normalizedQuery.split(' ') : [];

  const muscleFilter = normalizeOptionalFacet(query?.primaryMuscle);
  const equipmentFilter = normalizeOptionalFacet(query?.equipment);
  const patternFilter = query?.movementPattern;
  const mechanicsFilter = query?.mechanics;

  const matches: Array<{ exercise: Exercise; rank: number; lowerName: string }> = [];

  for (let i = 0; i < exercises.length; i += 1) {
    const exercise = exercises[i];
    if (patternFilter !== undefined && exercise.movementPattern !== patternFilter) {
      continue;
    }
    if (mechanicsFilter !== undefined && exercise.mechanics !== mechanicsFilter) {
      continue;
    }
    if (equipmentFilter !== undefined && exercise.equipment.toLowerCase() !== equipmentFilter) {
      continue;
    }
    if (
      muscleFilter !== undefined &&
      !exercise.primaryMuscles.some((muscle) => muscle.toLowerCase() === muscleFilter)
    ) {
      continue;
    }

    const lowerName = exercise.name.toLowerCase();
    if (!hasText) {
      matches.push({ exercise, rank: 0, lowerName });
      continue;
    }

    const rank = computeSearchRank(exercise, lowerName, normalizedQuery, tokens);
    if (rank >= 0) {
      matches.push({ exercise, rank, lowerName });
    }
  }

  matches.sort((a, b) => {
    if (hasText && a.rank !== b.rank) {
      return a.rank - b.rank;
    }
    const byName = asciiCompare(a.lowerName, b.lowerName);
    if (byName !== 0) {
      return byName;
    }
    return asciiCompare(a.exercise.id, b.exercise.id);
  });

  return matches.map((item) => item.exercise);
}

/** Returns deduplicated, deterministically sorted facet chip values from a catalog slice. */
export function getCatalogFilterOptions(exercises: readonly Exercise[]): CatalogFilterOptions {
  const muscles = new Set<string>();
  const patterns = new Set<MovementPattern>();
  const equipment = new Set<string>();
  const mechanics = new Set<Mechanics>();

  for (let i = 0; i < exercises.length; i += 1) {
    const exercise = exercises[i];
    for (let j = 0; j < exercise.primaryMuscles.length; j += 1) {
      muscles.add(exercise.primaryMuscles[j].trim().toLowerCase());
    }
    patterns.add(exercise.movementPattern);
    equipment.add(exercise.equipment.trim().toLowerCase());
    mechanics.add(exercise.mechanics);
  }

  return {
    primaryMuscles: Array.from(muscles).sort(asciiCompare),
    movementPatterns: Array.from(patterns).sort(asciiCompare),
    equipmentTags: Array.from(equipment).sort(asciiCompare),
    mechanics: Array.from(mechanics).sort(asciiCompare),
  };
}

/** Returns true for non-repetition logging units ('seconds' holds, 'meters' carries) (OC-05). */
export function isNonRepExercise(exercise: Exercise): boolean {
  return (exercise.equivalenceFactors.loggingUnit ?? 'reps') !== 'reps';
}
