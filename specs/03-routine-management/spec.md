# Specification: Routine Management & Bundled Starter Templates (`03-routine-management`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec ID** | `03-routine-management` |
| **Phase** | `P0` Core Routine Builder & Starter Templates (Unblocks `04-workout-logging`, `05-dashboard-dynamicism`, `06a-manual-shuffle`) |
| **Status** | Ready for Implementation |
| **Authoring Date** | `2027-01-01` |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0`) |
| **Architecture ADRs** | [`ADR-001`](../../docs/architecture/ADR-001-platform-navigation-storage-backend-seam.md) · [`ADR-002`](../../docs/architecture/ADR-002-exercise-catalog-media-pipeline.md) (§2.1, §2.2) |
| **Upstream Specs** | [`00-foundation-platform`](../00-foundation-platform/spec.md) · [`01-exercise-library`](../01-exercise-library/spec.md) · [`02-onboarding-preferences`](../02-onboarding-preferences/spec.md) |
| **Design Kit & Approved Mocks** | [`docs/design/design-spec.md`](../../docs/design/design-spec.md) · [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` Theme Kit `v1.2.0`, **B1 — Stealth + Surgical Emerald**) · [`02-routines.png`](../../docs/design/mocks/02-routines.png) · [`02b-starter-templates.png`](../../docs/design/mocks/02b-starter-templates.png) · [`03-routine-editor.png`](../../docs/design/mocks/03-routine-editor.png) |
| **Research Input** | [`docs/research/starter-routines-catalog.md`](../../docs/research/starter-routines-catalog.md) (`RES-001` §3–§4, §7, `OC-01`–`OC-06` locked) |
| **Covered Requirements** | `FR-RTN-001`, `FR-RTN-002`, `FR-RTN-004`, `FR-RTN-005` *(plus supporting `FR-LIB-002`, `FR-SHF-003`, `NFR-REL-001`, `NFR-REL-002`, `NFR-SAFE-002`, `NFR-A11Y-001`–`004`, `NFR-PLAT-002`, `NFR-PLAT-004`, `DES-001`, `DES-004`)* |
| **Test Plan** | [`test-plan.md`](test-plan.md) |

### Repository Alignment Notes

This spec builds strictly on existing repository contracts without altering immutable upstream files:

- **Schema (`0001_initial.ts` immutable)**: Existing tables `routines`, `routine_exercises`, and `workout_sessions` already support every required column: `is_template` (`0`/`1`), `template_metadata_json`, `target_sets` (`CHECK BETWEEN 1 AND 20`), `rep_range_min`/`rep_range_max` (`CHECK BETWEEN 1 AND 100`, `max >= min`), `rest_seconds` (`CHECK BETWEEN 0 AND 600`), `target_rpe` (`1..10`), `target_rir` (`0..5`), `is_locked_by_default`, and `workout_sessions.source_routine_id REFERENCES routines(id) ON DELETE SET NULL`. **Zero new SQLite migrations are required.**
- **Unmodified upstream interfaces**: `src/domain/types.ts` (`Routine`, `RoutineExercise`, `TemplateMetadata`, `WorkoutSession`, `DYNAMICISM_CAUTION_THRESHOLD`) and `src/data/repositories.ts` (`RoutineRepository`, `StarterTemplateFilter`) already define the exact contracts implemented here.
- **Seeded exercise dependency (`01-exercise-library`)**: All `64` unique exercises (`U_MVP`) referenced by the `20` MVP starter template days are verified present in `src/data/catalog.p0.json` (`97` total exercises, `287` SVGs). `seedTemplates` MUST run strictly after `seedCatalog` so `routine_exercises.exercise_id REFERENCES exercises(id)` is satisfied.
- **Cross-spec handoffs**:
  - `SessionRepository` (`04-workout-logging`) is not yet present in `src/data/container.tsx`. Routine domain helpers accept `completedSessions: readonly WorkoutSession[]` (defaulting to `[]` at screen callers until `04-workout-logging` connects `data.sessions`), rendering honest cold-start states (`"Never"`, `"No sessions yet"`, `"—"`).
  - `Shuffle` CTAs route to `/shuffle/[routineId]` (`06a-manual-shuffle`); `Start` / `Start Workout` CTAs route to `/workout/active?routineId=<id>` (`04-workout-logging`).

---

## 2. Scope, Non-Goals & Removed Concepts

### In Scope (`03-routine-management`)

1. **`20` Bundled Offline Starter Template Days (`src/data/templates.p0.json`)** spanning `8` complete programs (`R01`, `R03`, `R05`, `R06`, `R08`, `R11`, `R16`, `R17`), carrying read-only `templateMetadata` and `isLockedByDefault: false` on every slot.
2. **Pure-TS Routine Domain Module (`src/domain/routine.ts`)**: validation (`1..20` sets, `1..100` reps, `0..600s` rest, optional RPE/RIR, unique slots), reordering & slot CRUD helpers, live muscle-group working-set volume summary (`FR-RTN-005`), deep-copy duplication stripping `templateMetadata` and appending `" (Copy)"` (`FR-RTN-004`), consecutive unshuffled session count helper (`FR-RTN-002`), and recency/relative-age summary (`FR-RTN-004`).
3. **Repositories, Seeder & Store**: `SqliteRoutineRepository`, `InMemoryRoutineRepository`, idempotent transactional `seedTemplates.ts`, `AppDataContainer` integration (`src/data/container.tsx`), and repository-mediated `useRoutineStore` (`src/store/useRoutineStore.ts`).
4. **Screens (`app/`)**:
   - `app/(tabs)/routines.tsx` — user routines **only** (zero `Templates` tab or inline templates section, matching `02-routines.png`).
   - `app/routines/new.tsx` — dedicated `New Routine` flow housing `Create Blank Routine` + read-only `Experience`/`Specialization` filter chips + bundled starter templates gallery (matching `02b-starter-templates.png`).
   - `app/routines/[id].tsx` — Routine Editor with live muscle volume summary, reorderable cards, `48×48` animated `ExerciseMediaFrame`, consecutive unshuffled session count, emerald/monochrome lock toggle, `+ Add Exercise` catalog modal, delete confirmation, docked emerald-bordered `Shuffle` + stark white `Start Workout` (matching `03-routine-editor.png`), and **zero** `Experience`/`Specialization` inputs.

### Explicit Non-Goals (Deferred)

- **Supersets UI & shuffle grouping (`FR-RTN-003`, `P1`)**: `supersetGroupId` is preserved transparently on DTOs/SQL rows for forward compatibility, but grouping controls are excluded from `P0`.
- **Routine archive / restore**: Permanently excluded from scope (`FR-RTN-004`).
- **Compact metric retention & raw-session pruning on delete (`FR-DAT-004`, `P1`)**: `P0` leaves completed `WorkoutSession` rows intact (`source_routine_id` becomes `NULL`).
- **Shuffle Diff Preview (`06a-manual-shuffle`)** and **Active Workout Logger (`04-workout-logging`)**.
- **`P1` online starter programs (`R02`, `R04`, `R07`, `R09`, `R10`, `R12`, `R13`, `R14`, `R15`, `R18`)**: Deferred to `FR-LIB-005`.

### Zero Removed Concepts (`BRD-001 v1.4.0` Guardrail)

| Prohibited Concept | Enforcement |
| --- | --- |
| Manual `Experience` / `Specialization` inputs on user routines | Strictly read-only `templateMetadata` on bundled templates only (`app/routines/new.tsx`); zero inputs or tags on blank/custom routines or `app/routines/[id].tsx` |
| `Templates` tab / inline template section on `Routines` tab | Forbidden on `app/(tabs)/routines.tsx`; accessible strictly via `+ New` |
| Tempo & technique-cue fields | Excluded from `templates.p0.json`, validators, editor modal, and slot pills |
| `setType` selectors (warm-up, drop, failure) | Excluded; all slots use uniform sets × reps × rest |
| Equipment profiles & injury/joint-stress exclusions | Excluded (`Exercise.equipment` is search/filter tag only inside `+ Add Exercise`) |
| Routine archive / restore | Excluded; lifecycle actions are Rename, Duplicate, Delete |
| User-selected shuffle modes / per-pair rationales / BYOK keys | Excluded |
| Trademarked program names | Original names only (no StrongLifts, Starting Strength, 5/3/1, or Sheiko branding) |

---

## 3. Target File Layout

```text
workout-shuffler/
├── app/
│   ├── _layout.tsx                                 # Register Stack routes: routines/new, routines/[id]
│   ├── (tabs)/
│   │   └── routines.tsx                            # Replace placeholder with user-routines list (02-routines.png)
│   └── routines/
│       ├── new.tsx                                 # Create Blank Routine + read-only filtered templates (02b-starter-templates.png)
│       └── [id].tsx                                # Routine Editor + + Add Exercise modal (03-routine-editor.png)
├── src/
│   ├── domain/
│   │   ├── routine.ts                              # Pure-TS validation, reorder, volume, duplication, unshuffled count, recency
│   │   ├── index.ts                                # Re-export ./routine
│   │   └── __tests__/
│   │       └── routine.test.ts                     # Lean domain unit tests (tests #1–#4)
│   ├── data/
│   │   ├── templates.p0.json                       # 20 bundled offline starter template days (8 programs)
│   │   ├── seedTemplates.ts                        # Idempotent transactional template seeder
│   │   ├── id.ts                                   # Client UUID v4 generator (crypto.randomUUID w/ fallback)
│   │   ├── container.tsx                           # Add routines: RoutineRepository + seedTemplates after seedCatalog
│   │   ├── index.ts                                # Re-export repos, seedTemplates, id helper
│   │   ├── memory/
│   │   │   └── InMemoryRoutineRepository.ts        # Pre-seeded async RoutineRepository for web/fallback
│   │   ├── sqlite/
│   │   │   └── SqliteRoutineRepository.ts          # SqlExecutor-backed RoutineRepository
│   │   └── __tests__/
│   │       ├── sqliteRoutineRepository.test.ts     # Real node:sqlite seeder + CRUD/immutability/delete tests (#5–#6)
│   │       └── inMemoryRoutineRepository.test.ts   # Single InMemory parity smoke test (#7)
│   ├── store/
│   │   ├── useRoutineStore.ts                      # Repository-mediated Zustand store (zero SQLite imports)
│   │   ├── index.ts                                # Re-export useRoutineStore
│   │   └── __tests__/
│   │       └── useRoutineStore.test.ts             # Store mediation & rollback test (#8)
│   └── ui/
│       ├── AddExerciseModal.tsx                    # Search/facet catalog picker reusing ExerciseMediaFrame
│       ├── RoutineSlotEditModal.tsx                # Inline-validated slot editor + accessible move up/down
│       └── __tests__/
│           └── routines.test.tsx                   # Layer 4 RNTL screen & guardrail suite (#9)
└── specs/
    └── 03-routine-management/
        ├── spec.md                                 # This document
        └── test-plan.md                            # Lean 9-test behavioral verification plan
```

*Boundary note*: `eslint.config.mjs` already enforces pure-TS domain rules on `src/domain/**`, bans SQLite/migrations imports in `src/store/**`, `src/ui/**`, and `app/**`, and bans raw color literals outside `src/theme/**`.

---

## 4. Bundled Offline Starter Templates (`src/data/templates.p0.json`)

Aligned verbatim with `RES-001` §4.1–§4.4 and `ADR-002` §2.1 (`OC-01` Option A, `OC-02`, `OC-05`, `OC-06`):

- **Exact bundle size**: **`8` complete programs = `20` offline `Routine` template days** (`Beginner`: 6d, `Intermediate`: 11d, `Advanced`: 3d; `Strength`: 9d, `Hypertrophy`: 5d, `Endurance`: 2d, `Sport-Specific`: 4d).
- **Read-only metadata**: Every template carries `templateMetadata` (`experienceLevel`, `specialization`, `programGroupId`, and `sportTag` for `R16`/`R17`).
- **Default locks (`OC-06`)**: Every slot across all `20` template days MUST set **`isLockedByDefault: false`**.
- **Non-rep logging notes (`OC-05`)**: Slots referencing `plank` (`loggingUnit: 'seconds'`) carry `"Hold duration in seconds (sec-as-reps)"`; slots referencing `farmers_carry` or `suitcase_carry` (`loggingUnit: 'meters'`) carry `"Distance in meters per trip (m-as-reps)"`.
- **Deterministic template IDs**: Templates use stable readable IDs (`tpl-r01-day-a`, slot IDs `tpl-r01-day-a-01`, etc.) so `seedTemplates` is 100% idempotent across installs and updates without duplicating rows. Every user-created or duplicated routine and its `slotId`s MUST use client-generated UUID v4 strings (`generateUuidV4()` in `src/data/id.ts`).

| Program | Name & Read-Only Tags (`programGroupId`) | Days | Day Title & Exact Prescriptions (`sets×min–max @ rest`) |
| :---: | --- | :---: | --- |
| **`R01`** | Novice 5×5 Barbell Foundations<br>`beginner` · `strength` · `beg-5x5-str` | `2` | **Day A** (`tpl-r01-day-a`): `barbell_back_squat` 5×5 @ 180s, `barbell_bench_press` 5×5 @ 180s, `barbell_bent_over_row` 5×5 @ 120s, `plank` 3×30–60 @ 60s (`sec-as-reps`)<br>**Day B** (`tpl-r01-day-b`): `barbell_back_squat` 5×5 @ 180s, `overhead_press` 5×5 @ 180s, `conventional_deadlift` 3×5 @ 180s, `lat_pulldown` 3×8–10 @ 90s |
| **`R03`** | Four-Lift Submaximal Wave<br>`intermediate` · `strength` · `int-wave-str` | `4` | **Squat Day** (`tpl-r03-squat`): `barbell_back_squat` 4×5 @ 180s (RPE 7.5), `romanian_deadlift` 4×8–10 @ 120s, `leg_press` 3×10–12 @ 90s, `seated_leg_curl` 3×12–15 @ 60s, `hanging_leg_raise` 3×10–15 @ 60s<br>**Bench Day** (`tpl-r03-bench`): `barbell_bench_press` 4×5 @ 180s (RPE 7.5), `incline_db_bench` 4×8–10 @ 90s, `chest_supported_row` 4×10–12 @ 90s, `tricep_rope_pushdown` 3×12–15 @ 60s, `cable_face_pull` 3×15–20 @ 60s<br>**Deadlift Day** (`tpl-r03-deadlift`): `conventional_deadlift` 4×5 @ 180s (RPE 7.5), `barbell_front_squat` 4×6–8 @ 120s, `barbell_hip_thrust` 3×10–12 @ 90s, `ab_wheel_rollout` 3×8–12 @ 60s<br>**OHP Day** (`tpl-r03-ohp`): `overhead_press` 4×5 @ 180s (RPE 7.5), `close_grip_bench` 4×8–10 @ 90s, `pull_up` 4×6–10 @ 120s, `db_lateral_raise` 3×12–15 @ 60s, `barbell_curl` 3×10–12 @ 60s |
| **`R05`** | Powerlifting Block 3-Day<br>`advanced` · `strength` · `adv-pl-str` | `3` | **Day 1 — Squat / Bench** (`tpl-r05-day-1`): `barbell_back_squat` 5×3 @ 210s (RPE 8), `pause_bench_press` 5×4 @ 180s, `barbell_front_squat` 4×4–6 @ 150s, `seated_cable_row` 4×8–10 @ 90s, `cable_chest_press` 3×10–12 @ 90s<br>**Day 2 — Deadlift / OHP** (`tpl-r05-day-2`): `sumo_deadlift` 5×3 @ 210s (RPE 8), `overhead_press` 4×4–6 @ 180s, `deficit_deadlift` 4×4 @ 180s, `dip` 3×8–12 @ 90s, `back_extension` 3×12–15 @ 60s<br>**Day 3 — Comp Variants** (`tpl-r05-day-3`): `high_bar_pause_squat` 4×3–5 @ 180s, `barbell_bench_press` 6×3 @ 180s (RPE 8.5), `good_morning` 4×6–8 @ 120s, `weighted_pull_up` 4×5–8 @ 150s, `skull_crusher` 3×8–12 @ 90s |
| **`R06`** | Full-Body Hypertrophy Starter<br>`beginner` · `hypertrophy` · `beg-fb-hyp` | `2` | **Day A** (`tpl-r06-day-a`): `goblet_squat` 3×10–12 @ 90s, `db_bench_press` 3×8–12 @ 90s, `seated_cable_row` 3×10–12 @ 90s, `db_romanian_deadlift` 3×10–12 @ 90s, `db_lateral_raise` 3×12–15 @ 60s, `barbell_curl` 3×10–12 @ 60s<br>**Day B** (`tpl-r06-day-b`): `leg_press` 3×10–12 @ 90s, `incline_db_bench` 3×8–12 @ 90s, `lat_pulldown` 3×10–12 @ 90s, `seated_leg_curl` 3×12–15 @ 60s, `tricep_rope_pushdown` 3×12–15 @ 60s, `standing_calf_raise` 3×12–15 @ 60s |
| **`R08`** | Push / Pull / Legs Hypertrophy<br>`intermediate` · `hypertrophy` · `int-ppl-hyp` | `3` | **Push** (`tpl-r08-push`): `barbell_bench_press` 4×6–8 @ 150s, `incline_db_bench` 3×8–12 @ 90s, `db_shoulder_press` 3×8–12 @ 90s, `cable_fly` 3×12–15 @ 60s, `db_lateral_raise` 4×12–15 @ 60s, `tricep_rope_pushdown` 3×12–15 @ 60s<br>**Pull** (`tpl-r08-pull`): `pull_up` 3×6–10 @ 120s, `barbell_bent_over_row` 4×8–10 @ 120s, `seated_cable_row` 3×10–12 @ 90s, `cable_face_pull` 3×15–20 @ 60s, `rear_delt_fly` 3×12–15 @ 60s, `db_curl` 3×10–12 @ 60s, `hammer_curl` 3×10–12 @ 60s<br>**Legs** (`tpl-r08-legs`): `barbell_back_squat` 4×6–8 @ 180s, `romanian_deadlift` 4×8–10 @ 120s, `leg_press` 3×10–12 @ 90s, `lying_leg_curl` 3×12–15 @ 60s, `leg_extension` 3×12–15 @ 60s, `standing_calf_raise` 4×12–15 @ 60s |
| **`R11`** | Full-Body Muscular Endurance<br>`beginner` · `endurance` · `beg-fb-end` | `2` | **Endure A** (`tpl-r11-day-a`): `goblet_squat` 3×15–20 @ 45s, `push_up` 3×12–20 @ 45s, `inverted_row` 3×12–15 @ 45s, `db_romanian_deadlift` 3×15–20 @ 45s, `standing_db_press` 3×12–15 @ 45s, `plank` 3×30–60 @ 45s (`sec-as-reps`)<br>**Endure B** (`tpl-r11-day-b`): `bodyweight_reverse_lunge` 3×12–16 @ 45s, `machine_chest_press` 3×15–20 @ 45s, `lat_pulldown` 3×15–20 @ 45s, `back_extension` 3×15–20 @ 45s, `db_lateral_raise` 3×15–20 @ 45s, `dead_bug` 3×12–16 @ 45s |
| **`R16`** | Wrestling & Grappling Strength<br>`intermediate` · `sport_specific` (`wrestling_grappling`) · `int-wrestling-sport` | `2` | **Mat Strength A** (`tpl-r16-day-a`): `trap_bar_deadlift` 4×5 @ 180s, `weighted_pull_up` 4×5–8 @ 150s, `single_arm_db_row` 3×8–10 @ 90s, `bulgarian_split_squat` 3×8–10 @ 90s, `cable_face_pull` 3×15 @ 60s, `pallof_press` 3×12 @ 60s<br>**Mat Strength B** (`tpl-r16-day-b`): `zercher_squat` 4×5–6 @ 180s, `landmine_press` 4×6–8 @ 90s, `pendlay_row` 4×5–6 @ 120s, `barbell_hip_thrust` 3×8–10 @ 90s, `farmers_carry` 4×30–40 @ 75s (`m-as-reps`), `hanging_leg_raise` 3×10–15 @ 60s |
| **`R17`** | Field & Court Explosive Power<br>`intermediate` · `sport_specific` (`field_court_power`) · `int-field-sport` | `2` | **Power Lower** (`tpl-r17-lower`): `hang_power_clean` 4×3 @ 180s, `barbell_back_squat` 4×5 @ 180s, `bulgarian_split_squat` 3×6–8 @ 90s, `nordic_hamstring_curl` 3×5–8 @ 120s, `standing_calf_raise` 3×12–15 @ 60s, `med_ball_rotational_slam` 3×8–10 @ 60s<br>**Power Upper** (`tpl-r17-upper`): `push_press` 4×4–5 @ 150s, `incline_db_bench` 4×6–8 @ 120s, `chest_supported_row` 4×8–10 @ 90s, `chin_up` 3×6–10 @ 120s, `suitcase_carry` 3×30 @ 60s (`m-as-reps`), `ab_wheel_rollout` 3×8–12 @ 60s |

*Display helper*: `src/data/templates.p0.json` stores `Routine` DTOs matching `src/domain/types.ts` verbatim (no extra frequency fields added to the persisted schema). UI displays a concise derived summary on `02b-starter-templates.png` (e.g., `"2-day program · 4 exercises"` or program-group label map in `app/routines/new.tsx` mapping `programGroupId` → `"3 days/week"` / `"2–4 days/week"` per `RES-001` §4).

---

## 5. Pure-TS Routine Domain Module (`src/domain/routine.ts`)

Zero imports from React, React Native, Expo, Node built-ins, `src/data/**`, `src/theme/**`, or `src/ui/**` (`NFR-PLAT-002`). Zero calls to `Math.random()` or `Date.now()` (`NFR-SAFE-002`) — timestamps and slot-ID factories are injected explicitly. Re-exported from `src/domain/index.ts`.

### 5.1 Validation Contract (`FR-RTN-001`, `FR-RTN-002`)

```ts
export const ROUTINE_LIMITS = {
  minTargetSets: 1,
  maxTargetSets: 20,
  minReps: 1,
  maxReps: 100,
  minRestSeconds: 0,
  maxRestSeconds: 600,
  minRpe: 1,
  maxRpe: 10,
  minRir: 0,
  maxRir: 5,
} as const;

export type RoutineValidationErrorCode =
  | 'EMPTY_NAME'
  | 'DUPLICATE_SLOT_ID'
  | 'UNKNOWN_EXERCISE'
  | 'INVALID_ORDER_INDEX'
  | 'INVALID_TARGET_SETS'
  | 'INVALID_REP_RANGE_MIN'
  | 'INVALID_REP_RANGE_MAX'
  | 'REP_RANGE_INVERTED'
  | 'INVALID_REST_SECONDS'
  | 'INVALID_TARGET_RPE'
  | 'INVALID_TARGET_RIR'
  | 'INVALID_LOCK_FLAG'
  | 'FORBIDDEN_CONCEPT';

export interface RoutineValidationError {
  readonly code: RoutineValidationErrorCode;
  readonly field: string;
  readonly slotId?: string;
  readonly message: string;
}

export interface RoutineValidationResult {
  readonly valid: boolean;
  readonly errors: readonly RoutineValidationError[];
}

export interface ValidateRoutineOptions {
  readonly validExerciseIds?: ReadonlySet<string>;
}

export function validateRoutineItem(
  item: RoutineExercise,
  options?: ValidateRoutineOptions,
): readonly RoutineValidationError[];

export function validateRoutine(
  routine: Routine,
  options?: ValidateRoutineOptions,
): RoutineValidationResult;
```

Rules:
- Never throws; collects all violations deterministically and returns `{ valid: errors.length === 0, errors }`.
- `name.trim().length === 0` → `EMPTY_NAME`.
- `items: []` is **valid** (supports `Create Blank Routine` per `FR-RTN-001` AC #4).
- Per slot: integer `targetSets ∈ [1, 20]`, integer `repRangeMin ∈ [1, 100]`, integer `repRangeMax ∈ [1, 100]`, `repRangeMax >= repRangeMin`, integer `restSeconds ∈ [0, 600]`, integer `orderIndex >= 0`, optional finite `targetRpe ∈ [1, 10]`, optional integer `targetRir ∈ [0, 5]`, boolean `isLockedByDefault`, unique `slotId`, optional `validExerciseIds.has(item.exerciseId)`.
- `FORBIDDEN_CONCEPT`: rejects own properties matching removed-concept keys (`tempo`, `eccentricSeconds`, `concentricSeconds`, `techniqueCues`, `formCues`, `setType`, `setTypes`, `equipmentProfile`, `injuries`, `jointStress`, `archivedAt`, `isArchived`) anywhere on the routine or its slots.

### 5.2 Reordering & Immutable Slot Helpers (`FR-RTN-002`)

```ts
export function normalizeOrderIndices(items: readonly RoutineExercise[]): readonly RoutineExercise[];
export function reorderRoutineItems(
  items: readonly RoutineExercise[],
  fromIndex: number,
  toIndex: number,
): readonly RoutineExercise[];
export function moveRoutineItem(
  items: readonly RoutineExercise[],
  slotId: string,
  direction: 'up' | 'down',
): readonly RoutineExercise[];
export function removeRoutineItem(
  items: readonly RoutineExercise[],
  slotId: string,
): readonly RoutineExercise[];
```

- All helpers are pure and always reassign contiguous `orderIndex = 0..n-1` after mutation.
- Out-of-bounds indices or unknown `slotId` return a normalized copy without throwing.

### 5.3 Live Muscle-Group Working-Set Volume Summary (`FR-RTN-005`)

```ts
export interface MuscleSetCount {
  readonly muscle: string;
  readonly sets: number;
}

export interface MuscleVolumeSummary {
  readonly primarySets: Readonly<Record<string, number>>;
  readonly secondarySets: Readonly<Record<string, number>>;
  readonly totalWorkingSets: number;
  readonly orderedPrimary: readonly MuscleSetCount[];
}

export function computePrimaryMuscleVolumeMap(
  items: readonly RoutineExercise[],
  exercisesById: ReadonlyMap<string, Exercise>,
): Readonly<Record<string, number>>;

export function computeMuscleVolumeSummary(
  items: readonly RoutineExercise[],
  exercisesById: ReadonlyMap<string, Exercise>,
): MuscleVolumeSummary;
```

- For each slot: resolves `exercise = exercisesById.get(slot.exerciseId)` (skips gracefully if absent during hydration).
- Sums `slot.targetSets` into every unique muscle in `exercise.primaryMuscles` and `slot.targetSets * 0.5` into every unique muscle in `exercise.secondaryMuscles`.
- `orderedPrimary` sorts deterministically by `(b.sets - a.sets, asciiCompare(a.muscle, b.muscle))` using UTF-16 code-unit order (never `localeCompare`, `NFR-SAFE-002`).
- `computePrimaryMuscleVolumeMap` returns the exact map shape consumable by `06a-manual-shuffle` (`muscleVolumeBefore` / `muscleVolumeAfter`).

### 5.4 Deep-Copy Duplication (`FR-RTN-001`, `FR-RTN-004`)

```ts
export interface DuplicateRoutineOptions {
  /** Defaults to true (FR-RTN-004 appends " (Copy)"); pass false when instantiating a starter template (FR-RTN-001). */
  readonly appendCopySuffix?: boolean;
  /** Injected slot-ID generator (no Math.random() in src/domain, NFR-SAFE-002). */
  readonly createSlotId: (index: number, sourceSlot: RoutineExercise) => string;
}

export function duplicateRoutine(
  source: Routine,
  newId: string,
  nowIso: string,
  options: DuplicateRoutineOptions,
): Routine;
```

- **Always strips `templateMetadata`** (omitted completely from the returned object — compatible with `exactOptionalPropertyTypes: true`).
- Appends `" (Copy)"` to `source.name` when `appendCopySuffix !== false`.
- Deep-copies `items` sorted by `orderIndex` with fresh `slotId`s, contiguous `orderIndex = 0..n-1`, and exact copies of `exerciseId`, `targetSets`, `repRangeMin`, `repRangeMax`, `restSeconds`, `isLockedByDefault`, `notes`, and optional `targetRpe`/`targetRir`/`supersetGroupId` (when defined).
- Sets `createdAt = updatedAt = nowIso`. Never mutates `source`. Copies zero workout history.

### 5.5 Consecutive Unshuffled Session Count & Recency (`FR-RTN-002`, `FR-RTN-004`)

```ts
export interface ExerciseUnshuffledStatus {
  readonly consecutiveSessions: number;
  readonly wasShuffledIn: boolean;
  readonly label: string;
}

export interface RoutineRecencySummary {
  readonly lastSessionAt: string | null;
  readonly lastShuffledAt: string | null;
  readonly lastSessionLabel: string;
  readonly lastShuffledLabel: string;
  readonly latestDynamicismScore: number | null;
}

export function computeConsecutiveUnshuffledSessions(
  exerciseId: string,
  routineId: string,
  completedSessions: readonly WorkoutSession[],
): ExerciseUnshuffledStatus;

export function formatRelativeAge(isoTimestamp: string | null, nowIso: string): string;

export function getRoutineRecencySummary(
  routineId: string,
  completedSessions: readonly WorkoutSession[],
  nowIso: string,
): RoutineRecencySummary;
```

- **`computeConsecutiveUnshuffledSessions`**:
  - Filters to `status === 'completed' && sourceRoutineId === routineId && completedAt !== null`, sorted newest-first by `(completedAt desc, startedAt desc, id desc)`.
  - Walks newest-first:
    - If session contains `exerciseId`: increments `consecutiveSessions`. If that session's `shuffleMetadata?.changes` has `proposedExerciseId === exerciseId` with `changeType === 'swapped' | 'superset_swap'`, marks `wasShuffledIn = true` and **stops** (the current run began on that shuffle).
    - If session does **not** contain `exerciseId`: stops. If `consecutiveSessions > 0` and that session's `shuffleMetadata?.changes` records `originalExerciseId === exerciseId` with `changeType === 'swapped' | 'superset_swap'`, marks `wasShuffledIn = true`.
  - Labels matching `03-routine-editor.png`:
    - `consecutiveSessions === 0` → `"No sessions yet"`
    - `wasShuffledIn === true && consecutiveSessions === 1` → `"1 session since shuffle"`
    - `wasShuffledIn === true && consecutiveSessions > 1` → `"{N} sessions since shuffle"`
    - `wasShuffledIn === false && consecutiveSessions === 1` → `"1 session · unshuffled"`
    - `wasShuffledIn === false && consecutiveSessions > 1` → `"{N} consecutive sessions · unshuffled"`
- **`formatRelativeAge(isoTimestamp, nowIso)`**: `null` or invalid → `"Never"`; `< 24h` → `"Today"`; `1..6d` → `"{d}d ago"`; `>= 7d` → `"{Math.floor(d / 7)}w ago"` (matches `2d ago`, `2w ago`, `11w ago` in `02-routines.png`).
- **`getRoutineRecencySummary`**: derives `lastSessionAt` (newest completed session for `routineId`), `lastShuffledAt` (newest completed session for `routineId` where `shuffleMetadata !== null && shuffleMetadata.changes.some(c => c.changeType === 'swapped' || c.changeType === 'superset_swap')`), their relative labels, and `latestDynamicismScore` (newest non-null `dynamicismScore` or `null`).

---

## 6. Repositories, Seeder, Container & Store

### 6.1 Client UUID v4 Helper (`src/data/id.ts`)

Exports `generateUuidV4(): string` using `globalThis.crypto?.randomUUID()` when available (Node 22, modern Hermes/Web), with a deterministic-format RFC-4122 v4 byte fallback via `crypto.getRandomValues` (falling back to byte-masked random only if Web Crypto is unavailable in constrained test shims). Lives in `src/data/` so `src/domain/` stays pure (`NFR-SAFE-002`).

### 6.2 Idempotent Template Seeder (`src/data/seedTemplates.ts`)

```ts
export interface SeedTemplatesResult {
  readonly insertedCount: number;
  readonly updatedCount: number;
  readonly totalTemplates: number;
}

export async function seedTemplates(
  executor: SqlExecutor,
  templates?: readonly Routine[], // defaults to src/data/templates.p0.json
): Promise<SeedTemplatesResult>;
```

- Pre-flight check before opening transaction: verifies every template passes `validateRoutine(tpl, { validExerciseIds })` (queried from `exercises` table inside pre-flight or transaction), carries defined `templateMetadata`, has `isLockedByDefault === false` on every slot, and has zero duplicate template IDs.
- Executes atomically inside `executor.withTransaction`:
  - Refuses to overwrite any existing row with `is_template = 0` (safety guard against ID collision).
  - Upserts `routines` with `is_template = 1` and `template_metadata_json = JSON.stringify(tpl.templateMetadata)`.
  - Replaces `routine_exercises` rows for that template ID (`DELETE` then `INSERT` ordered `0..n-1`).
- **Idempotency**: Running `seedTemplates` multiple times produces `insertedCount === 0` on subsequent runs, zero duplicate rows, and zero mutations to user routines (`is_template = 0`).

### 6.3 `SqliteRoutineRepository` & `InMemoryRoutineRepository`

Both implement `RoutineRepository` from [`src/data/repositories.ts`](../../src/data/repositories.ts) with zero `expo-sqlite` leaks (`NFR-PLAT-004`):

- `getById(id)`: returns cloned `Routine` (with `items` sorted by `orderIndex ASC`) or `null`; omits `templateMetadata` when `template_metadata_json` is `null` or `is_template === 0`.
- `listUserRoutines()`: queries `WHERE is_template = 0 ORDER BY updated_at DESC, LOWER(name) ASC, id ASC`.
- `listStarterTemplates(filter?)`: queries `WHERE is_template = 1 ORDER BY id ASC`; applies logical-AND filter on `filter.experienceLevel`, `filter.specialization`, and `filter.sportTag` (case-insensitive exact match).
- `save(routine)`:
  1. Validates via `validateRoutine(routine)`; throws descriptive error on invalid input.
  2. Inside `withTransaction`, checks existing row for `routine.id`: if `is_template === 1`, throws `"Cannot modify read-only starter template"`.
  3. Upserts `routines` forcing `is_template = 0` and `template_metadata_json = NULL` (never persists `templateMetadata` on user routines).
  4. Replaces `routine_exercises` for `routine.id` with normalized `order_index` `0..n-1`.
- `duplicate(id, newId, nowIso)`: fetches source (works for both user routines and starter templates), throws if missing, calls `duplicateRoutine(source, newId, nowIso, { appendCopySuffix: true, createSlotId: () => generateUuidV4() })`, persists atomically as `is_template = 0` with `template_metadata_json = NULL` (0 linked sessions), and returns the saved copy.
- `delete(id)`: refuses to delete bundled templates (`is_template === 1`, throws explicit error). Deletes `WHERE id = ? AND is_template = 0` (`ON DELETE CASCADE` removes `routine_exercises`; `ON DELETE SET NULL` preserves all completed `workout_sessions` intact per `FR-RTN-004`).

`InMemoryRoutineRepository` accepts `(initialTemplates = templatesP0, initialUserRoutines = [])`, stores defensive deep clones, and mirrors every validation/immutability/filter/delete rule verbatim for Expo Web and SQLite-fallback mode.

### 6.4 `AppDataContainer` (`src/data/container.tsx`)

- Add `readonly routines: RoutineRepository` to `AppDataContainer`.
- On native SQLite startup: call `await seedTemplates(executor)` strictly **after** `await seedCatalog(executor)`, then expose `new SqliteRoutineRepository(executor)`.
- On Expo Web / fallback: expose `new InMemoryRoutineRepository()`.

### 6.5 Zustand Store (`src/store/useRoutineStore.ts`)

Strictly repository-mediated — zero SQLite or migration imports (`NFR-PLAT-004`):

```ts
export interface RoutineStoreState {
  readonly userRoutines: readonly Routine[];
  readonly starterTemplates: readonly Routine[];
  readonly hydrated: boolean;
  readonly repo: RoutineRepository | null;
  readonly hydrate: (repo: RoutineRepository) => Promise<void>;
  readonly createBlankRoutine: (name: string, nowIso?: string) => Promise<Routine>;
  readonly createFromTemplate: (template: Routine, nowIso?: string) => Promise<Routine>;
  readonly saveRoutine: (routine: Routine) => Promise<Routine>;
  readonly renameRoutine: (id: string, name: string, nowIso?: string) => Promise<Routine>;
  readonly duplicateRoutine: (id: string, nowIso?: string) => Promise<Routine>;
  readonly deleteRoutine: (id: string) => Promise<void>;
}
```

- `createBlankRoutine(name, nowIso)`: trims name, constructs empty routine (`id: generateUuidV4()`, `items: []`, no `templateMetadata`), persists via `repo.save(...)`, updates `userRoutines`.
- `createFromTemplate(template, nowIso)`: calls pure `duplicateRoutine(template, generateUuidV4(), nowIso, { appendCopySuffix: false, createSlotId: () => generateUuidV4() })`, persists via `repo.save(...)` (never mutates template), prepends to `userRoutines`.
- `duplicateRoutine(id, nowIso)`: calls `repo.duplicate(id, generateUuidV4(), nowIso)` (always appends `" (Copy)"` and strips `templateMetadata`), updates `userRoutines`.
- **Optimistic rollback**: `saveRoutine`, `renameRoutine`, and `deleteRoutine` snapshot prior `userRoutines`; if the injected repository rejects, roll back state cleanly and rethrow.

---

## 7. Screens, User Flows & B1 Design Contract (`DES-001`)

All UI code MUST source colors, typography, spacing, radii, and touch bounds exclusively from `useTheme()` (zero raw hex/rgba literals). Every interactive control MUST declare `accessibilityRole`, `accessibilityLabel`, stable `testID`, `maxFontSizeMultiplier={1.5}`, and hit area `>= 44×44 pt` (iOS) / `>= 48×48 dp` (Android).

### 7.1 `app/(tabs)/routines.tsx` — Routines Tab ([`02-routines.png`](../../docs/design/mocks/02-routines.png))

- **User routines ONLY**: NO `My Routines | Templates` segmented tab, NO inline Starter Templates section (`FR-RTN-001`).
- **Header**: `ScreenHeader` (`title="Routines"`) + right stark primary `PrimaryButton` (`label="+ New"`, `testID="routines-new-button"`) pushing `/routines/new`.
- **Empty state** (0 user routines): monochrome `SurfaceCard` (`"No routines yet"`) + stark primary `Create Routine` button pushing `/routines/new`.
- **Routine Card List (`FlatList`)**: Each card (`SurfaceCard`, tappable → `/routines/[id]`) renders:
  - Title (`cardTitle`, `text.primary`).
  - Trailing Dynamicism readout: numeric `tabular-nums` score above `"DYN"` `microLabel` — colored via `getDynamicismColor(score, mode)` (`accent.primary` when `>= 50`, `status.caution` when `< 50`; `"—"` in `text.muted` when null). **Never** `status.destructive`.
  - Trailing `•••` button (`>= 48×48`, `hitSlop`) opening a B1 action menu: **Edit**, **Rename** (modal validating non-empty name), **Duplicate** (`" (Copy)"`, `0` linked sessions), **Delete** (confirmation modal with `SecondaryButton variant="destructive"` — approved `status.destructive` role #1; clearly notes past workout logs are kept).
  - Row 1 subtitle: `"{N} exercises · {Top Primary Muscles}"` (title-cased canonical muscle names).
  - Row 2 subtitle: `"Last session {lastSessionLabel} · Shuffled {lastShuffledLabel}"` (`"Never"` on cold start).
  - Bottom-right action pair: emerald-bordered surface `ShuffleButton` (`label="Shuffle"`, never solid green fill) + stark primary `PrimaryButton` (`label="Start"`, never emerald).

### 7.2 `app/routines/new.tsx` — Dedicated New Routine & Starter Templates ([`02b-starter-templates.png`](../../docs/design/mocks/02b-starter-templates.png))

- **Pure monochrome screen** (zero Surgical Emerald accents, matching `02b-starter-templates.png`).
- **Header**: Back chevron (`>= 48` target) + `"New Routine"` (`screenTitle`).
- **Top Card — `Create Blank Routine`**: `SurfaceCard` with monochrome `+` circle icon (`icon.default`), subtitle `"Start from scratch with your own exercises"`, chevron right. Opens a single-field name modal (**ZERO** Experience or Specialization inputs!) validating non-empty name, calling `createBlankRoutine(name)`, and routing via `router.replace('/routines/' + created.id)`.
- **`STARTER TEMPLATES` Filter Chips** (`microLabel` header, wrapping monochrome pills, `minHeight: 44–48`):
  - Experience row: `All` | `Beginner` | `Intermediate` | `Advanced`.
  - Specialization row: `Strength` | `Hypertrophy` | `Endurance` | `Sport` (maps to `sport_specific`).
  - Logical AND across active Experience + Specialization filters; `All` resets filters; tapping an active chip toggles it off.
- **Template Gallery (`FlatList`)**: Shows matching bundled templates from all `20` days (`8` programs). Each card displays title, derived program summary (`"{freq} · {N} exercises"`), read-only monochrome pill badges (`Beginner`/`Intermediate`/`Advanced`, `Strength`/`Hypertrophy`/`Endurance`/`Sport`, optional sport tag label), and trailing `+` circle button (`>= 48` hit target). Selecting instantiates an independent copy (stripping `templateMetadata`, never mutating the template) and routes via `router.replace('/routines/' + created.id)`.
- **Empty Filter Combination State** (`RES-001` §3): For the 5 `P0` empty cells (e.g., `Beginner × Sport`), shows a monochrome empty card with `Clear Filters` plus closest same-Specialization or same-Experience matches.

### 7.3 `app/routines/[id].tsx` — Routine Editor ([`03-routine-editor.png`](../../docs/design/mocks/03-routine-editor.png))

- **ZERO Experience / Specialization inputs, pickers, or read-only tags** anywhere on custom routines (`FR-RTN-001`).
- **Header**: Back chevron (warns cleanly if unsaved edits exist), editable routine title (tapping opens rename input), `•••` menu (**Rename**, **Duplicate**, **Delete**), and stark primary `PrimaryButton` (`label="Save"`).
- **Live Muscle-Group Volume Bar (`FR-RTN-005`)**: `microLabel` `"PLANNED SETS BY MUSCLE"` above a `SurfaceCard` divided by `1px border.hairline` vertical rules showing `tabular-nums` working-set counts above uppercase primary muscle labels (`9 / CHEST`, `6 / SHOULDERS`, `6 / TRICEPS`). Updates synchronously on every slot add, remove, reorder, or `targetSets` change.
- **Exercise Cards List**: Each card (`SurfaceCard`) displays:
  - Far-left 6-dot drag handle (`icon.muted`, `>= 48` hit target via `hitSlop`) supporting drag reorder **plus** accessible `Move Up` / `Move Down` actions (`accessibilityActions` + inside slot editor modal).
  - Immediately right of drag handle: **`48×48` animated `ExerciseMediaFrame`** (`frames`, `exerciseName`, `size={48}`, `autoPlay`, `showFrameDots`, `highlightPrimaryMuscle`, `themeMode={mode}` — honors OS `Reduce Motion` automatically; `DES-004` primary-muscle emerald highlight stays `<= 10%` screen coverage).
  - Bold exercise title (`cardTitle`, `text.primary`).
  - **Consecutive unshuffled session count** (`text.muted`, from `computeConsecutiveUnshuffledSessions`).
  - Compact monochrome target pills (zero tempo, zero set-type): `"{sets} sets"` | `"{min}–{max} {reps|sec|m}"` (adapting via `loggingUnit` per `OC-05`) | `"{rest}s rest"` (optional `"RPE {val}"` only when set).
  - Trailing **Lock toggle** (`>= 48×48` hit target via `hitSlop`, `accessibilityRole="switch"`): **filled `accent.primary` closed padlock** when locked (`lockedExerciseIcon`) vs. **monochrome open padlock outline** (`icon.muted`) when unlocked.
  - Tapping card body opens `RoutineSlotEditModal`: inline-validated `targetSets` (`1..20`), `repRangeMin`/`repRangeMax` (`1..100`, `min <= max`; labeled `Seconds`/`Meters` for non-rep lifts), `restSeconds` (`0..600`), optional `targetRpe` (`1..10`), optional `targetRir` (`0..5`), plain `notes`, `Move Up`/`Move Down`, and `Remove Exercise`. Invalid inputs show inline error messages and cannot be applied or saved.
- **`+ Add Exercise` Catalog Modal (`AddExerciseModal`)**: Triggered by full-width monochrome `SecondaryButton` (`label="+ Add Exercise"`). Uses `data.exercises.search(...)` (`FR-LIB-002`): case-insensitive alias search input (`"RDL"`, `"OHP"`), facet filter chips (`primaryMuscle`, `movementPattern`, `equipment`, `mechanics`) with 1-tap `Clear`, virtualized `FlatList` with `48×48` `ExerciseMediaFrame`, name, primary muscle summary, and `+` button. Appends slot with valid defaults (`3×8–12 @ defaultRestSeconds`, `isLockedByDefault: false`) and immediately refreshes the muscle-volume bar.
- **Delete Routine Confirmation**: Uses `SecondaryButton variant="destructive"` (`status.destructive` `#EF4444` Dark / `#C81E1E` Light), confirms permanent deletion while noting past completed sessions stay intact (`FR-RTN-004`), and navigates back to `/(tabs)/routines`.
- **Docked Bottom Action Bar** (`bg.surfaceElevated`, `1px border.strong` top border, bottom safe-area inset):
  - Left: dark/surface-fill **emerald-bordered `ShuffleButton`** (`label="Shuffle"`, never solid green fill) → saves dirty draft then pushes `/shuffle/[routineId]`.
  - Right: stark primary **`PrimaryButton`** (`label="Start Workout"`, never emerald) → saves dirty draft then pushes `/workout/active?routineId=[id]`.
  - Both disabled with accessible hint when `items.length === 0`.

---

## 8. CI Gates & Exit Criteria

1. `pnpm run ci` exits `0` (`typecheck`, `lint` incl. domain purity, SQLite bans, `no-raw-color-literals`, `format:check`, `test`, `check:assets`, `eval`).
2. Zero new SQLite migrations (`0001_initial.ts` and `0002_onboarding_flag.ts` untouched).
3. All `20` bundled starter template days validate cleanly against `src/data/catalog.p0.json` with `isLockedByDefault: false` and zero removed concepts.
4. Routine screens match `02-routines.png`, `02b-starter-templates.png`, and `03-routine-editor.png` across Dark (default) and Light themes (`<= 10%` emerald coverage, Dynamic Type `150%`, `>= 48` touch targets).
