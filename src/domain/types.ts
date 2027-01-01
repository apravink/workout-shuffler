// Canonical pure-TypeScript domain entities aligned with BRD-001 v1.4.0 §5.1,
// RES-003 §4.3, ADR-003, and ADR-004. All DTOs are JSON-serializable with
// client-generated UUID v4 identifiers and ISO-8601 UTC timestamps.

/** Silent sex-neutral reference bodyweight default (kg) for P0 (OD-05). */
export const REF_BODYWEIGHT_KG = 75.0 as const;

/** Dynamicism threshold separating Surgical Emerald (>= 50) and Caution Orange (< 50) (DES-001). */
export const DYNAMICISM_CAUTION_THRESHOLD = 50 as const;

export type UnitSystem = 'kg' | 'lb';

export type ShuffleIntensity = 'conservative' | 'balanced' | 'adventurous';

export type MovementPattern =
  | 'squat'
  | 'hinge'
  | 'horizontal_push'
  | 'horizontal_pull'
  | 'vertical_push'
  | 'vertical_pull'
  | 'lunge'
  | 'carry'
  | 'core'
  | 'isolation';

export type Mechanics = 'compound' | 'isolation';

export type Laterality = 'bilateral' | 'unilateral';

export type LoadType = 'external' | 'bodyweight' | 'assisted';

export type SetSide = 'both' | 'left' | 'right';

export type LoggingUnit = 'reps' | 'seconds' | 'meters';

export type MediaFormat = 'svg' | 'webp' | 'png';

export type SubstitutionRelationship = 'variation' | 'equivalent' | 'regression' | 'progression';

export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';

export type Specialization = 'strength' | 'hypertrophy' | 'endurance' | 'sport_specific';

export type SessionStatus = 'in_progress' | 'completed' | 'abandoned';

export type EngineSource = 'deterministic' | 'model_assisted' | 'deterministic_fallback';

export type SlotChangeType = 'kept' | 'locked' | 'swapped' | 'reordered' | 'superset_swap';

export type DynamicismScope = 'session' | 'exercise' | 'routine';

export type FreshnessBand = 'high' | 'normal' | 'low';

export type LowBandReason = 'stagnation' | 'low_effort' | 'regression';

export type AppliedScope = 'one_time' | 'update_template' | 'save_as_new';

export type AdvisorFallbackReason =
  | 'disabled_by_config'
  | 'offline'
  | 'timeout'
  | 'http_error'
  | 'rate_limited'
  | 'malformed_response'
  | 'out_of_allowlist'
  | 'constraint_violation';

export interface MediaFrame {
  readonly frameIndex: number;
  readonly uri: string;
  readonly format: MediaFormat;
  readonly width?: number;
  readonly height?: number;
}

export interface EquivalenceFactors {
  /** Inverse leverage / force-line disadvantage vs. movement-pattern anchor [0.50, 2.20]. */
  readonly leverageLoadFactor: number;
  /** Systemic and local stabilization demand vs. pattern anchor [0.80, 1.45]. */
  readonly stabilizationFactor: number;
  /** Neuromuscular asymmetry / anti-rotation tax [1.00, 1.15]. */
  readonly unilateralFactor: number;
  /** Normalized mechanical ROM / arc work factor [0.70, 1.30]. */
  readonly romWorkFactor: number;
  /** 1 for single-implement / machine / barbell; 2 for per-hand DB/KB/dual-cable. */
  readonly loadMultiplier: 1 | 2;
  /** Fraction of user bodyweight moved (0 for external-only lifts). */
  readonly bodyweightRatio: number;
  /** Unit stored in LoggedSet.reps ('reps' default; 'seconds' holds; 'meters' carries). */
  readonly loggingUnit?: LoggingUnit;
}

export interface SubstitutionEdge {
  readonly targetExerciseId: string;
  readonly similarityScore: number;
  readonly relationship: SubstitutionRelationship;
}

export interface Exercise {
  readonly id: string;
  readonly name: string;
  readonly aliases: readonly string[];
  readonly primaryMuscles: readonly string[];
  readonly secondaryMuscles: readonly string[];
  readonly movementPattern: MovementPattern;
  /** Search and filter tag only. */
  readonly equipment: string;
  readonly mechanics: Mechanics;
  readonly laterality: Laterality;
  readonly loadType: LoadType;
  readonly mediaFrames: readonly MediaFrame[];
  readonly isBundled: boolean;
  /** Reserved for P2 custom exercises. */
  readonly isCustom?: boolean;
  readonly equivalenceFactors: EquivalenceFactors;
  readonly substitutionEdges: readonly SubstitutionEdge[];
}

export interface UserPreferences {
  readonly unitSystem: UnitSystem;
  readonly defaultRestSeconds: number;
  readonly defaultShuffleIntensity: ShuffleIntensity;
  /** Optional override for REF_BODYWEIGHT_KG (75.0 kg default in P0). */
  readonly referenceBodyweightKg?: number;
}

export interface TemplateMetadata {
  readonly experienceLevel: ExperienceLevel;
  readonly specialization: Specialization;
  readonly sportTag?: string;
  readonly programGroupId?: string;
}

export interface RoutineExercise {
  readonly slotId: string;
  readonly exerciseId: string;
  readonly orderIndex: number;
  readonly targetSets: number;
  readonly repRangeMin: number;
  readonly repRangeMax: number;
  readonly restSeconds: number;
  readonly targetRpe?: number;
  readonly targetRir?: number;
  /** Reserved for P1 superset grouping. */
  readonly supersetGroupId?: string;
  readonly isLockedByDefault: boolean;
  readonly notes: string;
}

export interface Routine {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly items: readonly RoutineExercise[];
  /** Read-only metadata present strictly on bundled starter templates. */
  readonly templateMetadata?: TemplateMetadata;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LoggedSet {
  readonly id: string;
  readonly sessionExerciseId: string;
  readonly setIndex: number;
  /** Canonical mass in kilograms (never mutated when switching UI display units). */
  readonly weightKg: number;
  /** Optional exact integer-gram mass representation for lossless persistence. */
  readonly weightGrams?: number;
  /** Repetition count, or seconds/meters when exercise loggingUnit is non-reps. */
  readonly reps: number;
  readonly rpe?: number;
  readonly rir?: number;
  readonly side?: SetSide;
  readonly completed: boolean;
  readonly completedAt: string | null;
  readonly notes: string;
}

export interface SessionExercise {
  readonly id: string;
  readonly exerciseId: string;
  readonly orderIndex: number;
  readonly sets: readonly LoggedSet[];
  /** Reserved for P1 superset grouping. */
  readonly supersetGroupId?: string;
  readonly notes: string;
}

export interface SlotChange {
  readonly slotId: string;
  readonly originalExerciseId: string;
  readonly proposedExerciseId: string;
  readonly changeType: SlotChangeType;
}

export interface ShuffleMetadata {
  readonly intensity: ShuffleIntensity;
  readonly seed: string;
  readonly engineSource: EngineSource;
  readonly appliedScope: AppliedScope;
  readonly changes: readonly SlotChange[];
}

export interface DynamicismBreakdown {
  readonly effortScore: number;
  readonly effortRatio: number;
  readonly effortEquivalentVolumeKg: number;
  readonly baselineEquivalentVolumeKg: number;
  readonly isColdStartBaseline: boolean;
  readonly coldStartTier: 1 | 2 | 3;
  // P1 freshness and stagnation components (optional in P0 outputs).
  readonly tauWeeks?: number;
  readonly freshnessBonus?: number;
  readonly stagnationPenalty?: number;
  readonly regressionPenalty?: number;
  readonly freshnessBand?: FreshnessBand;
  readonly lowBandReason?: LowBandReason | null;
  readonly swapPriorityWeight?: number;
}

export interface WorkoutSession {
  readonly id: string;
  readonly sourceRoutineId: string | null;
  readonly status: SessionStatus;
  readonly startedAt: string;
  readonly completedAt: string | null;
  readonly exercises: readonly SessionExercise[];
  readonly totalVolumeKg: number;
  readonly dynamicismScore: number | null;
  readonly dynamicismBreakdown?: DynamicismBreakdown;
  readonly shuffleMetadata: ShuffleMetadata | null;
  readonly notes: string;
}

export interface DynamicismRecord {
  readonly id: string;
  readonly scope: DynamicismScope;
  readonly targetId: string;
  /** Bounded [0, 100], rounded to 2 decimal places. */
  readonly score: number;
  /** Exact integer hundredths [0, 10000] for drift-free rollups (FR-DAT-004). */
  readonly scoreBps: number;
  readonly effortEquivalentVolumeKg?: number;
  readonly noveltyComponent?: number;
  readonly progressionComponent?: number;
  readonly freshnessBand?: FreshnessBand;
  readonly lowBandReason?: LowBandReason | null;
  readonly sessionsSinceLastShuffle?: number;
  readonly computedAt: string;
  readonly breakdown?: DynamicismBreakdown;
}

export interface RetainedRoutineMetrics {
  readonly id: string;
  readonly deletedRoutineName: string;
  readonly totalSessions: number;
  readonly totalVolumeKg: number;
  readonly dynamicismScoreSumBps: number;
  readonly dynamicismScoreCount: number;
  readonly bestE1rmByExercise: Readonly<Record<string, number>>;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly prunedAt: string;
}

export interface ShuffleSafetyReport {
  readonly passed: boolean;
  readonly violations: readonly string[];
  readonly warnings: readonly string[];
}

export interface ShuffleRequest {
  readonly routineSnapshot: Routine;
  readonly historyWindow: readonly WorkoutSession[];
  readonly dynamicismSignals?: readonly DynamicismRecord[];
  readonly intensity: ShuffleIntensity;
  readonly lockedSlotIds: readonly string[];
  readonly seed: string | number;
  readonly avoidProposalFingerprints: readonly string[];
}

export interface ShuffleProposal {
  readonly proposalId: string;
  readonly requestSeed: string;
  readonly engineSource: EngineSource;
  readonly advisorModelId?: string;
  readonly fallbackReason?: AdvisorFallbackReason;
  readonly proposedItems: readonly RoutineExercise[];
  readonly changes: readonly SlotChange[];
  readonly muscleVolumeBefore: Readonly<Record<string, number>>;
  readonly muscleVolumeAfter: Readonly<Record<string, number>>;
  readonly estimatedEffortDeltaPct: number;
  readonly safetyReport: ShuffleSafetyReport;
  readonly proposalFingerprint: string;
}
