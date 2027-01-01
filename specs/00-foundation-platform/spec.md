# Specification: Foundation & Platform Scaffold (`00-foundation-platform`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec ID** | `00-foundation-platform` |
| **Phase** | `P0` Foundation (Prerequisite for specs `01`–`08`) |
| **Status** | Ready for Implementation |
| **Authoring Date** | `2027-01-01` |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0`) |
| **Design Kit** | [`docs/design/design-spec.md`](../../docs/design/design-spec.md) · [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` Theme Kit `v1.1.0`, **B1 — Stealth + Surgical Emerald**) |
| **PR Animation Lock** | [`docs/design/pr-animations-task.md`](../../docs/design/pr-animations-task.md) (`DES-002` — Approved **Option B: Trophy Stamp + Particle/Confetti Micro-Burst**, implemented in `04-workout-logging`) |
| **Open `P0` Asset Tasks (Non-Blocking)** | [`docs/design/svg-missing-exercises-task.md`](../../docs/design/svg-missing-exercises-task.md) (`DES-003`) · [`docs/design/svg-muscle-highlights-task.md`](../../docs/design/svg-muscle-highlights-task.md) (`DES-004`) — required before `v1.0.0` `01-exercise-library` final media gate; **non-blocking** for `00-foundation-platform` |
| **Research Inputs** | [`docs/research/starter-routines-catalog.md`](../../docs/research/starter-routines-catalog.md) (`RES-001`, `OC-01`–`OC-06` locked) · [`docs/research/model-architecture-eval.md`](../../docs/research/model-architecture-eval.md) (`RES-002`, Node benchmark `1.477 / 4.266 / 5.806 ms`) · [`docs/research/dynamicism-metric-design.md`](../../docs/research/dynamicism-metric-design.md) (`RES-003`) |
| **Architecture ADRs** | `ADR-001` (Expo / SQLite / backend-pivot transport seam, `OD-06`) · `ADR-002` (asset pipeline & SVGO follow-up, `OD-01`) · `ADR-003` (Dynamicism math, PRNG & load conventions, `OD-03`/`OD-05`/`OD-07`) · `ADR-004` (`P0` pure-TS deterministic engine; `P1` advisor `TBD`, `OD-04`) under `docs/architecture/` |
| **Covered Requirements** | `NFR-PERF-001`, `NFR-PERF-005`, `NFR-REL-001`, `NFR-REL-002`, `NFR-SEC-001`, `NFR-A11Y-001`, `NFR-A11Y-002`, `NFR-A11Y-003`, `NFR-A11Y-004`, `NFR-PLAT-001`, `NFR-PLAT-002`, `NFR-PLAT-003`, `NFR-PLAT-004`, `FR-DAT-002` |
| **Test Plan** | [`test-plan.md`](test-plan.md) |

### Architectural Context & Working Baseline

- **Pure-TS Compute Decision (`RES-002` §3.2.1 / `ADR-004`)**: Worst-case combinatorial shuffling (`15` slots, `500` exercises, `1,000` sessions) benchmarked at `p50 = 1.477 ms`, `p95 = 4.266 ms`, `p99 = 5.806 ms` in Node.js `v22` V8 (`35.2×` headroom vs. `NFR-PERF-002`'s `150 ms` p95 budget). No Rust/native solver, no bundled SLM, and no runtime compute offload are included in `00-foundation-platform`.
- **Vendored Media Working Baseline (`RES-001` `OC-03` / `OD-01`)**: [`assets/exercises/manifest.json`](../../assets/exercises/manifest.json) already holds `95/97` covered `P0` exercises (`270` files: `257` `.svg` + `13` `.webp`, `7,035,388 B` / `7.035 MB` decimal / `6.709 MiB`; `2` missing `S_swap` slugs: `safety_bar_squat`, `trap_bar_carry`). Both `DES-003` (Option 1A clean non-`RepDB` SVGs retiring the `8` temporary `RepDB` WebPs → `97/97` SVGs) and `DES-004` (Surgical Emerald primary-muscle layers on all `97` SVGs) run independently before `v1.0.0` launch and **do not block** this scaffold.
- **Strict Scope Hygiene (`BRD-001 v1.4.0`)**: Domain types, DDL, contracts, and tests strictly omit every concept removed in [`docs/BRD.md`](../../docs/BRD.md) §1.2 and §5.1. All starter template slots default to unlocked (`OC-06`), isometric holds and loaded carries use `loggingUnit: 'seconds' | 'meters'` inside uniform `LoggedSet.reps` (`OC-05`), and `P0` uses silent `REF_BODYWEIGHT_KG = 75.0` (`OD-05`).

---

## 2. Scope & Non-Goals

### In Scope (`00-foundation-platform`)

1. **Repository Scaffold & Tooling**: `package.json` (`pnpm`, Node `22`), `tsconfig.json` (`strict: true`), Prettier config, Vitest + `fast-check` config, `app.json` (iOS `>= 15.0`, Android `>= API 26`, `NFR-PLAT-001`), and zero ad/analytics/tracking SDKs (`NFR-SEC-001`).
2. **Pure-TS Domain Core Primitives (`src/domain/`)**: Zero-RN, zero-Expo, JSON-serializable entities (`types.ts`), deterministic seeded PRNG (`prng.ts`), lossless unit conversion (`units.ts`, `FR-DAT-002`), and Epley e1RM + endurance taper (`e1rm.ts`).
3. **Async Data & Service Contracts + SQLite Migration Harness (`src/data/`)**: Transport-agnostic repository/service interfaces (`NFR-PLAT-004`), driver-agnostic `SqlExecutor`, versioned `MigrationRunner` with rollback-safe `preMigrationSnapshot` hook (`NFR-REL-002`), and `0001_initial.ts` DDL.
4. **Typed Theme Wrapper (`src/theme/`)**: Runtime-safe TypeScript theme generated/loaded directly from [`docs/design/tokens.json`](../../docs/design/tokens.json) (`v1.1.0`), `getTheme(mode)`, `getDynamicismColor(score, mode)`, and `ThemeProvider` / `useTheme()` (`DES-001`, `NFR-A11Y-001`–`004`).
5. **ESLint Boundary Rules (`eslint.config.mjs`)**: Domain purity (`NFR-PLAT-002`), no direct SQLite in UI/features/app (`NFR-PLAT-004`), and custom `workout-shuffler/no-raw-color-literals` rule outside `src/theme/**` (`DES-001`).
6. **Asset-Budget & Integrity Gate (`scripts/check-assets.mjs`)**: Headless CI validator enforcing `manifest.json` 1:1 disk/byte bijection, `<= 10 MB` cap (`NFR-PERF-005`), SVG XML hygiene, WebP magic bytes, zero `.jpg`/`.gif`, and attribution files.
7. **Eval Harness Skeleton (`evals/run-evals.ts`)**: Runnable Node CI entry point executing foundation smoke gates (`PRNG`, `units`, `e1rm`) with an extensible `evals/datasets/` layout ready for specs `05` and `06a`.
8. **Minimal Expo Router Shell (`app/`)**: Placeholder tabbed navigation skeleton (`Dashboard`, `Routines`, `History`, `Settings`) wired solely to `src/theme/` tokens with zero login wall, zero network calls (`NFR-REL-001`), and lazy route loading (`NFR-PERF-001`).
9. **Root `README.md` & CI Pipeline (`.github/workflows/ci.yml`)**: Developer setup, mandatory `RepDB` and CC BY-SA 4.0 credits, and `pnpm run ci` PR gate (`NFR-PLAT-003`).

### Explicit Non-Goals (Owned by Later Specs)

- Feature UI screens, mock-aligned layouts, exercise catalog JSON seeding (`01-exercise-library`), onboarding flow (`02-onboarding-preferences`), routine CRUD/templates (`03-routine-management`), active workout logger, rest timer, and `DES-002` Option B PR celebration animations (`04-workout-logging`).
- Full Dynamicism scoring formula execution & Dashboard rollups (`05-dashboard-dynamicism`), full deterministic shuffle solver, beam search, 2-opt, & `ConstraintValidator` (`06a-manual-shuffle`), `P1` remote advisor proxy (`07-model-intelligence-layer`), and JSON export/import UI (`08-data-portability`).
- Authoring missing SVGs (`DES-003`), adding primary-muscle highlight layers (`DES-004`), or running optional SVGO optimization (`ADR-002`).
- Concrete `expo-sqlite` production repository adapters beyond the shared `SqlExecutor` interface contract (concrete adapters land per entity in specs `01`–`08` and share `0001_initial.ts`).

---

## 3. Exact Repository Directory Tree

Existing documentation and vendored media (`docs/`, `assets/exercises/`, `GEMINI.md`) remain unchanged. `00-foundation-platform` introduces the following scaffold:

```text
workout-shuffler/
├── .github/
│   └── workflows/
│       └── ci.yml                          # PR/main CI pipeline running `pnpm run ci`
├── .prettierrc.json                        # Formatting config checked by `prettier --check .`
├── app.json                                # Expo config (iOS >= 15.0, Android API >= 26, zero tracking SDKs)
├── eslint.config.mjs                       # Flat ESLint config + boundary rules + custom color-literal rule
├── package.json                            # Scripts (`typecheck`, `lint`, `format:check`, `test`, `check:assets`, `eval`, `ci`)
├── README.md                               # Setup guide + mandatory RepDB & CC BY-SA 4.0 attribution credits
├── tsconfig.json                           # Strict TypeScript config + path aliases (`@domain/*`, `@data/*`, `@theme/*`)
├── vitest.config.ts                        # Node-only headless Vitest runner + coverage threshold (`>= 90%` branch on domain)
├── app/                                    # Minimal Expo Router shell (NO expo-sqlite, NO domain math, NO raw hex)
│   ├── _layout.tsx                         # Root ThemeProvider + StatusBar + SafeAreaProvider (zero network on mount)
│   └── (tabs)/
│       ├── _layout.tsx                     # Monochrome bottom tabs: Dashboard | Routines | History | Settings
│       ├── index.tsx                       # Placeholder Dashboard tab (spec 05 implements UI)
│       ├── routines.tsx                    # Placeholder Routines tab (spec 03 implements UI)
│       ├── history.tsx                     # Placeholder History tab (spec 05 implements UI)
│       └── settings.tsx                    # Placeholder Settings tab (spec 02 / 08 implement UI + credits screen)
├── assets/
│   └── exercises/                          # READ-ONLY in spec 00; validated by `scripts/check-assets.mjs`
│       ├── manifest.json                   # Working baseline: 95/97 covered, 270 files, 7,035,388 B
│       ├── ATTRIBUTION.md                  # Bryl Lim + Everkinetic (4 modified) + RepDB credits
│       ├── LICENSE-ASSETS.md               # CC BY-SA 4.0 + RepDB Free Tier License v1.0
│       └── <exercise_slug>/frame-*.{svg,webp}
├── docs/                                   # Existing BRD, research, design kit & ADRs
├── evals/
│   ├── datasets/                           # Empty `.gitkeep` placeholder (populated in specs 05 / 06a)
│   └── run-evals.ts                        # Foundation smoke gates (PRNG, units, e1rm) + JSON summary output
├── scripts/
│   ├── check-assets.mjs                    # Node 22 ESM asset-size, bijection, SVG XML & WebP header validator
│   └── eslint-rules/
│       └── no-raw-color-literals.mjs       # Custom ESLint rule enforcing DES-001 outside `src/theme/**`
├── specs/
│   └── 00-foundation-platform/
│       ├── spec.md                         # This document
│       └── test-plan.md                    # Verification & test matrix
└── src/
    ├── domain/                             # PURE TypeScript ONLY (NFR-PLAT-002; zero RN/Expo/IO imports)
    │   ├── index.ts                        # Public barrel export
    │   ├── types.ts                        # All BRD §5.1 entities + RES-001/RES-003 supporting types
    │   ├── prng.ts                         # `fnv1a32`, `mulberry32`, deterministic integer helper
    │   ├── units.ts                        # `LB_TO_KG = 0.45359237`, integer grams, lossless kg <-> lb
    │   ├── e1rm.ts                         # Epley 1..15 + endurance taper 16..30+ + non-reps exclusion
    │   └── __tests__/                      # Layer 1 unit + Layer 2 fast-check suites
    ├── data/                               # Async transport-agnostic contracts + SQLite migration harness
    │   ├── index.ts                        # Public barrel export
    │   ├── contracts.ts                    # Repositories, ShuffleService, DynamicismService, ShuffleAdvisor
    │   ├── sqlite/
    │   │   └── sqlExecutor.ts              # Minimal driver-agnostic SQL interface (`exec`, `getAll`, `run`, `transaction`)
    │   ├── migrations/
    │   │   ├── types.ts                    # `Migration`, `PreMigrationSnapshotHook`, `MigrationResult`
    │   │   ├── runner.ts                   # Versioned `MigrationRunner` w/ snapshot + atomic rollback
    │   │   ├── 0001_initial.ts             # Initial normalized SQLite DDL matching BRD §5.1
    │   │   └── index.ts                    # Ordered `MIGRATIONS` registry
    │   └── __tests__/                      # Layer 3 in-memory SQL migration & rollback tests
    └── theme/                              # Single authorized owner of raw color literals (DES-001)
        ├── index.ts                        # Public barrel export
        ├── tokens.ts                       # Typed wrapper imported from `docs/design/tokens.json` v1.1.0
        ├── getTheme.ts                     # `getTheme(mode)`, `getDynamicismColor(score, mode)`
        ├── ThemeProvider.tsx               # React context (dark default, OS light/dark support, Reduce Motion helper)
        └── __tests__/
            └── tokens.contrast.test.ts     # Automated WCAG 2.1 AA + Dynamicism threshold suite
```

*Note*: `src/features/` and `src/components/` are reserved for specs `01`–`08` and are already covered by ESLint boundary globs in `eslint.config.mjs`.

---

## 4. Module Contracts

### 4.1 Pure-TS Domain Core (`src/domain/`)

All modules inside `src/domain/` MUST have **zero** imports from `react`, `react-native`, `expo`, `expo-*`, Node built-ins (`node:*`), `src/data/*`, `src/theme/*`, `src/features/*`, or `app/*` (`NFR-PLAT-002`). Calls to `Math.random()` and `Date.now()` are prohibited (`NFR-SAFE-002`).

#### `src/domain/types.ts` — Canonical Entities (`BRD-001` §5.1)

All persisted and transferred DTOs use client-generated **UUID v4** strings (`id`), **ISO-8601 UTC** timestamp strings (`createdAt`, `updatedAt`, `startedAt`, `completedAt`, `computedAt`, `prunedAt`), and plain JSON-serializable values (`NFR-PLAT-004`).

- **Constants**: `REF_BODYWEIGHT_KG = 75.0` (`OD-05`), `DYNAMICISM_CAUTION_THRESHOLD = 50` (`DES-001` Theme Kit `v1.1.0`).
- **Enumerations**:
  - `UnitSystem`: `'kg' | 'lb'`
  - `ShuffleIntensity`: `'conservative' | 'balanced' | 'adventurous'`
  - `MovementPattern`: `'squat' | 'hinge' | 'horizontal_push' | 'horizontal_pull' | 'vertical_push' | 'vertical_pull' | 'lunge' | 'carry' | 'core' | 'isolation'`
  - `Mechanics`: `'compound' | 'isolation'`
  - `Laterality`: `'bilateral' | 'unilateral'`
  - `LoadType`: `'external' | 'bodyweight' | 'assisted'`
  - `SetSide`: `'both' | 'left' | 'right'`
  - `LoggingUnit`: `'reps' | 'seconds' | 'meters'` (`RES-001` §5.5 / `OC-05`)
  - `MediaFormat`: `'svg' | 'webp' | 'png'`
  - `SubstitutionRelationship`: `'variation' | 'equivalent' | 'regression' | 'progression'`
  - `ExperienceLevel`: `'beginner' | 'intermediate' | 'advanced'`
  - `Specialization`: `'strength' | 'hypertrophy' | 'endurance' | 'sport_specific'`
  - `SessionStatus`: `'in_progress' | 'completed' | 'abandoned'`
  - `EngineSource`: `'deterministic' | 'model_assisted' | 'deterministic_fallback'`
  - `SlotChangeType`: `'kept' | 'locked' | 'swapped' | 'reordered' | 'superset_swap'`
  - `DynamicismScope`: `'session' | 'exercise' | 'routine'`
  - `FreshnessBand`: `'high' | 'normal' | 'low'`
  - `LowBandReason`: `'stagnation' | 'low_effort' | 'regression'`
  - `AppliedScope`: `'one_time' | 'update_template' | 'save_as_new'`
- **Core Entities (Exact `BRD` §5.1 Parity)**:
  1. `Exercise`: `id`, `name`, `aliases: readonly string[]`, `primaryMuscles: readonly string[]`, `secondaryMuscles: readonly string[]`, `movementPattern`, `equipment: string` (search/filter tag only), `mechanics`, `laterality`, `loadType`, `mediaFrames: readonly MediaFrame[]` (`{ frameIndex, uri, format, width?, height? }`), `isBundled: boolean`, `isCustom?: boolean` *(P2)*, `equivalenceFactors: EquivalenceFactors` (`leverageLoadFactor`, `stabilizationFactor`, `unilateralFactor`, `romWorkFactor`, `loadMultiplier: 1 | 2`, `bodyweightRatio`, `loggingUnit?: LoggingUnit`), `substitutionEdges: readonly SubstitutionEdge[]` (`{ targetExerciseId, similarityScore, relationship }`).
  2. `UserPreferences`: `unitSystem`, `defaultRestSeconds`, `defaultShuffleIntensity`, `referenceBodyweightKg?: number` *(optional override for `REF_BODYWEIGHT_KG = 75.0`, `OD-05`)*.
  3. `Routine`: `id`, `name`, `description`, `items: readonly RoutineExercise[]`, `templateMetadata?: TemplateMetadata` *(read-only, bundled starter templates only: `{ experienceLevel, specialization, sportTag?, programGroupId? }`)*, `createdAt`, `updatedAt`.
  4. `RoutineExercise`: `slotId`, `exerciseId`, `orderIndex`, `targetSets`, `repRangeMin`, `repRangeMax`, `restSeconds`, `targetRpe?: number` (`1–10`), `targetRir?: number` (`0–5`), `supersetGroupId?: string` *(P1)*, `isLockedByDefault: boolean` (`false` across all bundled starter templates per `OC-06`), `notes: string`.
  5. `SessionExercise`: `id`, `exerciseId`, `orderIndex`, `sets: readonly LoggedSet[]`, `supersetGroupId?: string` *(P1)*, `notes: string`.
  6. `WorkoutSession`: `id`, `sourceRoutineId: string | null`, `status`, `startedAt`, `completedAt: string | null`, `exercises: readonly SessionExercise[]`, `totalVolumeKg: number`, `dynamicismScore: number | null`, `dynamicismBreakdown?: DynamicismBreakdown`, `shuffleMetadata: ShuffleMetadata | null` (`{ intensity, seed, engineSource, appliedScope, changes: readonly SlotChange[] }`), `notes: string`.
  7. `LoggedSet`: `id`, `sessionExerciseId`, `setIndex`, `weightKg: number` (canonical; derived from exact integer grams when persisted), `weightGrams?: number` (exact integer gram representation), `reps: number` (holds seconds/meters when `loggingUnit !== 'reps'`), `rpe?: number`, `rir?: number`, `side?: SetSide`, `completed: boolean`, `completedAt: string | null`, `notes: string`.
  8. `DynamicismRecord`: `id`, `scope`, `targetId`, `score: number` (`0..100`, 2 dp), `scoreBps: number` (`0..10000`, integer hundredths for drift-free `FR-DAT-004` rollups), `effortEquivalentVolumeKg?: number`, `noveltyComponent?: number` *(P1)*, `progressionComponent?: number` *(P1)*, `freshnessBand?: FreshnessBand` *(P1)*, `lowBandReason?: LowBandReason | null` *(P1)*, `sessionsSinceLastShuffle?: number` *(P1)*, `computedAt`.
  9. `RetainedRoutineMetrics` *(P1)*: `id`, `deletedRoutineName`, `totalSessions`, `totalVolumeKg`, `dynamicismScoreSumBps`, `dynamicismScoreCount`, `bestE1rmByExercise: Readonly<Record<string, number>>`, `periodStart`, `periodEnd`, `prunedAt`.
  10. `ShuffleRequest`: `routineSnapshot: Routine`, `historyWindow: readonly WorkoutSession[]`, `dynamicismSignals?: readonly DynamicismRecord[]` *(P1)*, `intensity`, `lockedSlotIds: readonly string[]`, `seed: string | number`, `avoidProposalFingerprints: readonly string[]`.
  11. `ShuffleProposal`: `proposalId`, `requestSeed: string`, `engineSource`, `advisorModelId?: string`, `fallbackReason?: AdvisorFallbackReason`, `proposedItems: readonly RoutineExercise[]`, `changes: readonly SlotChange[]` (`{ slotId, originalExerciseId, proposedExerciseId, changeType }`), `muscleVolumeBefore: Readonly<Record<string, number>>`, `muscleVolumeAfter: Readonly<Record<string, number>>`, `estimatedEffortDeltaPct: number`, `safetyReport: { passed: boolean; violations: readonly string[]; warnings: readonly string[] }`, `proposalFingerprint: string`.

#### `src/domain/prng.ts` — Cross-Engine Deterministic PRNG (`NFR-SAFE-002`, `OD-07`)

Uses pure 32-bit unsigned integer arithmetic (`Math.imul` and `>>> 0`), producing byte-identical outputs across Node V8, iOS Hermes, and Android Hermes:

```ts
export type Uint32 = number;
export type Prng = () => number; // Uniform in [0, 1)

export function fnv1a32(input: string): Uint32;
export function normalizeSeed(seed: string | number): Uint32;
export function mulberry32(seed: Uint32): Prng;
export function nextInt(rng: Prng, maxExclusive: number): number; // Integer in [0, maxExclusive), throws if <= 0 or non-integer
```

- `fnv1a32`: Offset basis `0x811c9dc5`, prime `0x01000193`, iterated over UTF-8 byte sequence (manual surrogate-pair-safe encoding; zero `TextEncoder` dependency so Hermes parity is exact).
- `mulberry32`: Standard 32-bit generator advancing state by `0x6d2b79f5`, returning `(t >>> 0) / 4294967296` strictly in `[0, 1)`.
- `normalizeSeed`: Strings hash via `fnv1a32`; finite numbers coerce via `seed >>> 0`; non-finite inputs throw `RangeError`.

#### `src/domain/units.ts` — Lossless Mass Conversion (`FR-DAT-002`)

```ts
export const LB_TO_KG = 0.45359237 as const;
export const KG_TO_LB = 1 / LB_TO_KG; // Derived from exact international avoirdupois constant

export function kgToGrams(kg: number): number;             // Math.round(kg * 1000), rejects NaN/Infinity/negative
export function gramsToKg(grams: number): number;          // integer grams / 1000
export function lbToGrams(lb: number): number;             // Math.round(lb * LB_TO_KG * 1000)
export function gramsToLb(grams: number): number;          // (grams / 1000) / LB_TO_KG
export function toDisplayWeight(grams: number, unit: UnitSystem, precision?: number): number; // Default 1 dp lb, 2 dp kg (0.05/0.1 clean display)
export function fromInputWeight(value: number, unit: UnitSystem): number; // Returns canonical integer grams
```

- **Lossless invariant**: Canonical storage uses integer grams (`weightGrams`) with `weightKg = gramsToKg(weightGrams)`. Switching `unitSystem` (`kg ↔ lb`) occurs **strictly at input/presentation boundaries** and MUST never mutate stored `weightGrams` / `weightKg`, guaranteeing `0` drift across arbitrary toggle sequences (`FR-DAT-002`).
- Rejects negative, `NaN`, or `±Infinity` values with `RangeError`.

#### `src/domain/e1rm.ts` — Epley e1RM & Endurance Taper (`BRD` §5.2, `RES-003` §2.1, `OC-05`)

```ts
export const MAX_EPLEY_PR_REPS = 15 as const;
export const MAX_TAPER_REPS = 30 as const;

export function repMultiplier(reps: number): number;
export function computePrE1rm(
  weightKg: number,
  reps: number,
  loggingUnit?: LoggingUnit, // defaults to 'reps'
): number | null;
export function computeEffectiveE1rm(
  weightKg: number,
  reps: number,
  loggingUnit?: LoggingUnit, // defaults to 'reps'
): number | null;
export function computeRepEquivalent(reps: number, loggingUnit?: LoggingUnit): number;
```

- **`loggingUnit !== 'reps'` exclusion (`OC-05`, `RES-003` §2.1)**: Both `computePrE1rm` and `computeEffectiveE1rm` return `null` when `loggingUnit` is `'seconds'` or `'meters'`, ensuring isometric holds (`plank`) and loaded carries (`farmers_carry`) never produce Epley PRs. `computeRepEquivalent` returns `reps` for `'reps'` and `reps / 10` for `'seconds'` or `'meters'`.
- **`computePrE1rm` (exact `BRD` §5.2 rule)**: Returns `null` if `reps < 1`, `reps > 15`, `weightKg <= 0`, or non-finite inputs. Returns `weightKg` when `reps === 1`; `weightKg * (1 + reps / 30)` when `2 <= reps <= 15`.
- **`computeEffectiveE1rm` (continuous `RES-003` §2.1 taper)**: Uses `repMultiplier(reps)`:
  - `reps <= 1` → `1.0`
  - `2 <= reps <= 15` → `1.0 + reps / 30` (`15 → 1.5000`)
  - `reps > 15` → `1.5 + (Math.min(reps, 30) - 15) / 60` (`20 → 1.5833`, `25 → 1.6667`, `30+ → 1.7500` flat cap)
  - Returns `null` if `reps < 1`, `weightKg <= 0`, non-finite, or `loggingUnit !== 'reps'`.
- Zero `Math.pow` / `Math.exp` / `Math.log` calls (`NFR-SAFE-002`).

### 4.2 Async Data Contracts & SQLite Migration Harness (`src/data/`)

#### `src/data/contracts.ts` — Transport-Agnostic Interfaces (`NFR-PLAT-004`)

All methods return `Promise<...>` and accept/return strictly JSON-serializable DTOs from `src/domain/types.ts` (zero SQLite handles, zero HTTP `Response` objects, zero React hooks):

- **`ExerciseRepository`**:
  - `getById(id: string): Promise<Exercise | null>`
  - `getManyByIds(ids: readonly string[]): Promise<readonly Exercise[]>`
  - `search(query: ExerciseSearchQuery): Promise<readonly Exercise[]>` (case-insensitive name/alias + AND facets: `primaryMuscle?`, `movementPattern?`, `equipment?`, `mechanics?`)
  - `listAll(): Promise<readonly Exercise[]>`
- **`RoutineRepository`**:
  - `getById(id: string): Promise<Routine | null>`
  - `listUserRoutines(): Promise<readonly Routine[]>` (excludes bundled read-only templates)
  - `listStarterTemplates(filter?: StarterTemplateFilter): Promise<readonly Routine[]>` (`experienceLevel?`, `specialization?`, `sportTag?`)
  - `save(routine: Routine): Promise<void>` (atomic upsert of routine + ordered slots)
  - `duplicate(id: string, newId: string, nowIso: string): Promise<Routine>`
  - `delete(id: string): Promise<void>` (`P0` keeps sessions intact; `P1` rollup/prune hook handled atomically in spec `08`)
- **`SessionRepository`**:
  - `getById(id: string): Promise<WorkoutSession | null>`
  - `getActiveSession(): Promise<WorkoutSession | null>` (`status === 'in_progress'`)
  - `listCompleted(options?: { routineId?: string; exerciseId?: string; limit?: number; offset?: number }): Promise<readonly WorkoutSession[]>`
  - `save(session: WorkoutSession): Promise<void>` (atomic transaction across session, exercises, and sets)
  - `delete(id: string): Promise<void>`
  - `listRetainedMetrics(): Promise<readonly RetainedRoutineMetrics[]>` *(P1)*
- **`PreferencesRepository`**:
  - `get(): Promise<UserPreferences>`
  - `update(patch: Partial<UserPreferences>): Promise<UserPreferences>`
- **`ShuffleService`**:
  - `propose(request: ShuffleRequest): Promise<ShuffleProposal>`
- **`DynamicismService`** (aligned with `RES-003` §4.3):
  - `computeSessionScore(input: SessionDynamicismInput): Promise<DynamicismRecord>`
  - `computeDashboardAverage(liveSessionScoresBps: readonly number[], retainedSlices: readonly RetainedRollupSlice[]): Promise<number | null>`
  - `evaluateSupersetEquivalence(input: SupersetEquivalenceInput): Promise<SupersetEquivalenceResult>`
- **`ShuffleAdvisor`** (aligned with `RES-002` §7.1):
  - `readonly id: string`
  - `advise(input: AdvisorInput, signal: AbortSignal): Promise<AdvisorOutput>`
  - Defines `AdvisorEngineSource`, `SlotCandidateSet`, `AdvisorInput`, `SlotProbabilityDecision`, and `AdvisorOutput` (reusing `AdvisorFallbackReason` from `src/domain/types.ts`) with zero provider-specific fields.

#### `src/data/sqlite/sqlExecutor.ts` — Driver-Agnostic SQL Seam

```ts
export type SqlParam = string | number | null;

export interface SqlExecutor {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlParam[]): Promise<{ changes: number }>;
  getAll<T extends Record<string, SqlParam>>(sql: string, params?: readonly SqlParam[]): Promise<readonly T[]>;
  transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T>;
}
```

#### `src/data/migrations/runner.ts` — Versioned Migration Runner (`NFR-REL-002`)

```ts
export interface Migration {
  readonly version: number;          // Strictly positive integer, strictly ascending
  readonly name: string;             // e.g., '0001_initial'
  up(tx: SqlExecutor): Promise<void>;
}

export interface SnapshotContext {
  readonly currentVersion: number;
  readonly targetVersion: number;
  readonly pendingVersions: readonly number[];
}

export type PreMigrationSnapshotHook = (ctx: SnapshotContext) => Promise<{ snapshotId: string }>;

export interface MigrationResult {
  readonly previousVersion: number;
  readonly appliedVersions: readonly number[];
  readonly currentVersion: number;
  readonly snapshotId: string | null;
}

export async function runMigrations(
  executor: SqlExecutor,
  migrations: readonly Migration[],
  options?: { preMigrationSnapshot?: PreMigrationSnapshotHook },
): Promise<MigrationResult>;
```

**Guaranteed Semantics**:
1. Validates `migrations` have unique, strictly ascending positive integer `version`s before touching the database (throws immediately on duplicates or unsorted order).
2. Enables `PRAGMA foreign_keys = ON;`.
3. Ensures `schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)` exists.
4. Queries applied versions and computes `pending = migrations.filter(m => m.version > currentVersion)`.
5. If `pending.length === 0`, returns immediately without invoking `preMigrationSnapshot` (idempotent no-op).
6. If `pending.length > 0`, **invokes `preMigrationSnapshot` BEFORE executing any DDL**; if the snapshot hook throws, zero migrations run and the error propagates cleanly.
7. Executes each pending migration inside `executor.transaction(...)`, inserting its row into `schema_migrations` inside the **same transaction** as `migration.up(tx)`. Any failure rolls back the failing migration completely, leaves previously committed migrations intact, and rethrows with the migration `version` and `name`.

#### `src/data/migrations/0001_initial.ts` — Initial Normalized SQLite Schema

Creates the following tables with `STRICT`-compatible SQLite types, `PRIMARY KEY`, `FOREIGN KEY ... ON DELETE CASCADE` (except `workout_sessions.source_routine_id` using `ON DELETE SET NULL` so `P0` routine deletion preserves completed workout logs per `FR-RTN-004`), `CHECK` constraints, and lookup indexes:

| Table | Key Columns & Constraints |
| --- | --- |
| `exercises` | `id TEXT PRIMARY KEY`, `name TEXT NOT NULL`, `aliases_json TEXT NOT NULL`, `primary_muscles_json TEXT NOT NULL`, `secondary_muscles_json TEXT NOT NULL`, `movement_pattern TEXT NOT NULL`, `equipment TEXT NOT NULL`, `mechanics TEXT NOT NULL CHECK (mechanics IN ('compound','isolation'))`, `laterality TEXT NOT NULL CHECK (laterality IN ('bilateral','unilateral'))`, `load_type TEXT NOT NULL CHECK (load_type IN ('external','bodyweight','assisted'))`, `logging_unit TEXT NOT NULL DEFAULT 'reps' CHECK (logging_unit IN ('reps','seconds','meters'))`, `equivalence_factors_json TEXT NOT NULL`, `is_bundled INTEGER NOT NULL CHECK (is_bundled IN (0,1))`, `is_custom INTEGER NOT NULL DEFAULT 0 CHECK (is_custom IN (0,1))` |
| `exercise_media_frames` | `exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE`, `frame_index INTEGER NOT NULL`, `uri TEXT NOT NULL`, `format TEXT NOT NULL CHECK (format IN ('svg','webp','png'))`, `width INTEGER`, `height INTEGER`, `PRIMARY KEY (exercise_id, frame_index)` |
| `exercise_substitution_edges` | `source_exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE`, `target_exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE`, `similarity_score REAL NOT NULL CHECK (similarity_score >= 0 AND similarity_score <= 1)`, `relationship TEXT NOT NULL CHECK (relationship IN ('variation','equivalent','regression','progression'))`, `PRIMARY KEY (source_exercise_id, target_exercise_id)` |
| `user_preferences` | `id INTEGER PRIMARY KEY CHECK (id = 1)`, `unit_system TEXT NOT NULL CHECK (unit_system IN ('kg','lb'))`, `default_rest_seconds INTEGER NOT NULL CHECK (default_rest_seconds BETWEEN 0 AND 600)`, `default_shuffle_intensity TEXT NOT NULL CHECK (default_shuffle_intensity IN ('conservative','balanced','adventurous'))`, `reference_bodyweight_grams INTEGER NOT NULL DEFAULT 75000 CHECK (reference_bodyweight_grams > 0)`, `updated_at TEXT NOT NULL` |
| `routines` | `id TEXT PRIMARY KEY`, `name TEXT NOT NULL`, `description TEXT NOT NULL DEFAULT ''`, `is_template INTEGER NOT NULL DEFAULT 0 CHECK (is_template IN (0,1))`, `template_metadata_json TEXT`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL` |
| `routine_exercises` | `slot_id TEXT PRIMARY KEY`, `routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE`, `exercise_id TEXT NOT NULL REFERENCES exercises(id)`, `order_index INTEGER NOT NULL CHECK (order_index >= 0)`, `target_sets INTEGER NOT NULL CHECK (target_sets BETWEEN 1 AND 20)`, `rep_range_min INTEGER NOT NULL CHECK (rep_range_min BETWEEN 1 AND 100)`, `rep_range_max INTEGER NOT NULL CHECK (rep_range_max BETWEEN rep_range_min AND 100)`, `rest_seconds INTEGER NOT NULL CHECK (rest_seconds BETWEEN 0 AND 600)`, `target_rpe REAL`, `target_rir INTEGER`, `superset_group_id TEXT`, `is_locked_by_default INTEGER NOT NULL DEFAULT 0 CHECK (is_locked_by_default IN (0,1))`, `notes TEXT NOT NULL DEFAULT ''` |
| `workout_sessions` | `id TEXT PRIMARY KEY`, `source_routine_id TEXT REFERENCES routines(id) ON DELETE SET NULL`, `status TEXT NOT NULL CHECK (status IN ('in_progress','completed','abandoned'))`, `started_at TEXT NOT NULL`, `completed_at TEXT`, `total_volume_grams INTEGER NOT NULL DEFAULT 0`, `dynamicism_score_bps INTEGER CHECK (dynamicism_score_bps IS NULL OR (dynamicism_score_bps BETWEEN 0 AND 10000))`, `dynamicism_breakdown_json TEXT`, `shuffle_metadata_json TEXT`, `notes TEXT NOT NULL DEFAULT ''` |
| `session_exercises` | `id TEXT PRIMARY KEY`, `session_id TEXT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE`, `exercise_id TEXT NOT NULL REFERENCES exercises(id)`, `order_index INTEGER NOT NULL CHECK (order_index >= 0)`, `superset_group_id TEXT`, `notes TEXT NOT NULL DEFAULT ''` |
| `logged_sets` | `id TEXT PRIMARY KEY`, `session_exercise_id TEXT NOT NULL REFERENCES session_exercises(id) ON DELETE CASCADE`, `set_index INTEGER NOT NULL CHECK (set_index >= 0)`, `weight_grams INTEGER NOT NULL CHECK (weight_grams >= 0)`, `reps INTEGER NOT NULL CHECK (reps >= 0)`, `rpe REAL`, `rir INTEGER`, `side TEXT CHECK (side IS NULL OR side IN ('both','left','right'))`, `completed INTEGER NOT NULL CHECK (completed IN (0,1))`, `completed_at TEXT`, `notes TEXT NOT NULL DEFAULT ''` |
| `dynamicism_records` | `id TEXT PRIMARY KEY`, `scope TEXT NOT NULL CHECK (scope IN ('session','exercise','routine'))`, `target_id TEXT NOT NULL`, `score_bps INTEGER NOT NULL CHECK (score_bps BETWEEN 0 AND 10000)`, `effort_equivalent_volume_grams INTEGER`, `novelty_component REAL`, `progression_component REAL`, `freshness_band TEXT CHECK (freshness_band IS NULL OR freshness_band IN ('high','normal','low'))`, `low_band_reason TEXT CHECK (low_band_reason IS NULL OR low_band_reason IN ('stagnation','low_effort','regression'))`, `sessions_since_last_shuffle INTEGER`, `computed_at TEXT NOT NULL` |
| `retained_routine_metrics` | `id TEXT PRIMARY KEY`, `deleted_routine_name TEXT NOT NULL`, `total_sessions INTEGER NOT NULL CHECK (total_sessions >= 0)`, `total_volume_grams INTEGER NOT NULL CHECK (total_volume_grams >= 0)`, `dynamicism_score_sum_bps INTEGER NOT NULL CHECK (dynamicism_score_sum_bps >= 0)`, `dynamicism_score_count INTEGER NOT NULL CHECK (dynamicism_score_count >= 0)`, `best_e1rm_by_exercise_json TEXT NOT NULL`, `period_start TEXT NOT NULL`, `period_end TEXT NOT NULL`, `pruned_at TEXT NOT NULL` |

Indexes: `idx_routine_exercises_routine_order (routine_id, order_index)`, `idx_workout_sessions_status_started (status, started_at DESC)`, `idx_session_exercises_session_order (session_id, order_index)`, `idx_logged_sets_exercise_idx (session_exercise_id, set_index)`, `idx_dynamicism_target_scope (scope, target_id, computed_at DESC)`.

### 4.3 Typed Theme Wrapper (`src/theme/`)

Derived strictly from [`docs/design/tokens.json`](../../docs/design/tokens.json) (`$schemaVersion: "1.1.0"`) with **zero duplicated color values**.

- **`tokens.ts`**: Imports `docs/design/tokens.json` via JSON import (`resolveJsonModule: true`) and exports strongly typed structs (`ColorPalette`, `TypographyScale`, `SpacingTokens`, `RadiusTokens`, `BorderWidthTokens`, `AccessibilityTokens`, `AccentBudgetTokens`, `themeTokens`).
- **`getTheme.ts`**:
  ```ts
  export type ThemeMode = 'dark' | 'light';
  export function getTheme(mode: ThemeMode = 'dark'): Theme;
  export function getDynamicismColor(score: number, mode: ThemeMode = 'dark'): string;
  ```
  - `getTheme('dark')` resolves Dark tokens (`bg.canvas = #000000`, `accent.primary = #22C55E`, `status.caution = #F97316`, `status.destructive = #EF4444`, etc.); `getTheme('light')` resolves Light AA pair (`bg.canvas = #FFFFFF`, `accent.primary = #147538`, `status.caution = #B9430B`, `status.destructive = #C81E1E`, etc.).
  - `getDynamicismColor(score, mode)` returns `theme.colors.accent.primary` strictly when `score >= 50` and `theme.colors.status.caution` strictly when `score < 50` (never `status.destructive`).
- **`ThemeProvider.tsx`**:
  - Defaults to `'dark'` (`tokens.defaultMode`); exposes `{ mode, theme, setMode, isReduceMotionEnabled }` (`NFR-A11Y-002`, `NFR-A11Y-004`).
  - Reads OS `AccessibilityInfo.isReduceMotionEnabled()` + subscribes to `reduceMotionChanged` so downstream `DES-002` Option B PR celebration animations can fall back cleanly to static rendering in `04-workout-logging`.
  - Exports touch-target helper constant referencing `tokens.accessibility.minTouchTargetPt` (`44`) / `minTouchTargetDp` (`48`) (`NFR-A11Y-001`) and `maxFontScaleSupport` (`1.5`, `NFR-A11Y-004`).

### 4.4 ESLint Architectural Boundary Rules (`eslint.config.mjs`)

Uses ESLint 9 flat config with TypeScript ESLint parser:

1. **Domain Purity (`src/domain/**/*.ts`, `NFR-PLAT-002`, `NFR-SAFE-002`)**:
   - `no-restricted-imports`: Bans `react`, `react-native`, `expo`, `expo-*`, `@expo/*`, `node:*`, `**/data/**`, `**/theme/**`, `**/features/**`, `**/app/**`.
   - `no-restricted-properties`: Bans `Math.random` and `Date.now` (deterministic tests/domain purity).
2. **No Direct SQLite in UI/Features/App (`app/**`, `src/features/**`, `src/components/**`, `src/theme/**`, `NFR-PLAT-004`)**:
   - `no-restricted-imports`: Bans `expo-sqlite`, `better-sqlite3`, `sql.js`, `**/data/sqlite/**`, `**/data/migrations/**`.
3. **Custom Rule `workout-shuffler/no-raw-color-literals` (`scripts/eslint-rules/no-raw-color-literals.mjs`, `DES-001`)**:
   - Enabled across `app/**/*.{ts,tsx}` and `src/**/*.{ts,tsx}` **excluding** `src/theme/**` and `**/*.test.{ts,tsx}`.
   - Flags `Literal` strings and `TemplateElement` chunks matching hex (`/#[0-9a-fA-F]{3,8}\b/`), `rgb(`, `rgba(`, `hsl(`, or `hsla(`.
   - Clear error message directs authors to import typed tokens from `@theme/getTheme`.
4. **Accessibility Hint (`NFR-A11Y-003`)**: Enables `jsx-a11y` / custom interactive-control convention checks requiring `accessibilityLabel`, `accessibilityRole`, and `testID` on `Pressable`/`TouchableOpacity` elements in `app/**` and `src/features/**` (enforced strictly as screens are built in `01`–`08`).

### 4.5 Asset-Size & Media Integrity Gate (`scripts/check-assets.mjs`)

Zero-dependency Node.js 22 ESM script (`node scripts/check-assets.mjs`):

1. Loads `assets/exercises/manifest.json` and validates required top-level fields (`schemaVersion`, `catalogSize`, `coveredCount`, `missingCount`, `missingSlugs`, `totalMediaFiles`, `totalBytes`, `exercises`).
2. Recursively lists all media files on disk under `assets/exercises/` (excluding `manifest.json`, `ATTRIBUTION.md`, `LICENSE-ASSETS.md`).
3. **1:1 Bijection & Byte Equality**: Every frame listed in `manifest.json` exists on disk with exact matching `stat.size === frame.bytes`; zero unlisted orphan files exist; `coveredCount + missingCount === catalogSize`; summed file count matches `totalMediaFiles`; summed bytes match `totalBytes`.
4. **Size Budget (`NFR-PERF-005`)**: Asserts `totalBytes <= 10_000_000` (`10 MB` decimal; baseline `7,035,388 B` leaves `2.96 MB` headroom).
5. **Format Allowlist**: Rejects any `.jpg`, `.jpeg`, `.gif`, or `.png` file inside `assets/exercises/`. Only `.svg` and `.webp` media files are allowed.
6. **SVG Security & XML Check**: Parses/validates well-formed XML rooted at `<svg` with balanced tags (using strict check / error on malformed syntax), asserts **`0` `<script>` tags**, **`0` `on<event>=` inline attributes**, and **`0` embedded base64 `<image>` / `data:image/` strings**. Emits informational warnings for unminified SVGs `> 20,000 B` (`100` pre-SVGO files; baseline max is `117,877 B` on `sumo_deadlift/frame-3.svg`, optional SVGO pass tracked in `ADR-002`) and hard-fails if any single SVG exceeds `200,000 B`.
7. **WebP Header Check**: Reads first 12 bytes of every `.webp` and verifies ASCII `RIFF` (`0..3`) and `WEBP` (`8..11`) plus `bytes <= 40,000` (`40 KB` cap; current `RepDB` max is `19,914 B` on `cable_chest_press/frame-2.webp`).
8. **Licensing & Attribution Presence**: Asserts `assets/exercises/ATTRIBUTION.md` and `assets/exercises/LICENSE-ASSETS.md` exist, are non-empty, and contain `CC BY-SA 4.0`. While any manifest entry has `source === "repdb"`, asserts `"Exercise data by RepDB (repdb.co)"` appears verbatim in both `assets/exercises/ATTRIBUTION.md` and root `README.md`.
9. **Optional Future Launch-Gate Flags** (not turned on until `DES-003` / `DES-004` close): `--strict-svg-only` (asserts `0` `.webp` & `missingCount === 0`) and `--require-muscle-layer` (asserts `<g id="primary-muscle-highlight">` present on every SVG).

### 4.6 Eval Harness Skeleton (`evals/run-evals.ts`)

Runnable headlessly via `tsx evals/run-evals.ts` with zero network access:

- Executes foundation smoke checks verifying deterministic primitives:
  1. `prng`: golden `fnv1a32` vectors, repeatable `mulberry32` sequence, and uniform bounds `[0, 1)`.
  2. `units`: exact `LB_TO_KG = 0.45359237`, `10×` `kg ↔ lb` toggle zero-drift check, and integer-gram round-trip.
  3. `e1rm`: exact Epley `1..15`, endurance taper `16..30+` flat cap, and `loggingUnit !== 'reps'` exclusion returning `null`.
- Emits structured JSON summary to stdout (or `--out <path>`) conforming to `{ suite: 'foundation-smoke', passed: boolean, gates: Array<{ id, passed, detail }> }`, exiting `0` on full pass or `1` on any failure.
- Reserves `evals/datasets/` for specs `05-dashboard-dynamicism` (`EVAL-DYN-001`) and `06a-manual-shuffle` (`EVAL-SAFE-001`, `EVAL-BAL-001`, `EVAL-NOV-001`, `EVAL-ORD-001`, `EVAL-LAT-001`).

### 4.7 Root `README.md` Contract

Root `README.md` MUST contain:
1. Concise product summary & architecture principles (`BRD-001 v1.4.0`).
2. Local setup & verification commands (`pnpm install`, `pnpm run ci`, `npx expo start`).
3. Mandatory **Exercise Artwork & Data Credits** section:
   - Verbatim line: **`Exercise data by RepDB (repdb.co)`** (RepDB Free Tier License v1.0 Term 2 — required while the `8` temporary `RepDB` WebP fills remain prior to `DES-003` completion; also to be displayed in the app's About / Credits screen).
   - **CC BY-SA 4.0** attribution to **Bryl Lim** (`github.com/bryllim/workout-guide`) and **Everkinetic** (`github.com/everkinetic/data`), explicitly noting modifications to `4` Everkinetic exercises (`barbell_curl`, `floor_press`, `neutral_grip_pulldown`, `zercher_squat` — white background removed, dark foreground converted to `currentColor`).
   - Direct links to [`assets/exercises/ATTRIBUTION.md`](../../assets/exercises/ATTRIBUTION.md) and [`assets/exercises/LICENSE-ASSETS.md`](../../assets/exercises/LICENSE-ASSETS.md).

### 4.8 Expo Shell & Platform Baseline (`app/`, `app.json`)

- `app.json`: Targets iOS `deploymentTarget: "15.0"` and Android `minSdkVersion: 26` (`NFR-PLAT-001`); `userInterfaceStyle: "automatic"`; zero ad, analytics, or tracking SDK plugins (`NFR-SEC-001`).
- `app/_layout.tsx` & `app/(tabs)/*`: Monochrome 4-tab shell (`Dashboard`, `Routines`, `History`, `Settings`) consuming `useTheme()` strictly with `accessibilityLabel`, `accessibilityRole`, and `testID` on every tab button (`NFR-A11Y-003`). Zero blocking network calls or catalog parses on initial mount to preserve cold-start budget `<= 2.0s` (`NFR-PERF-001`) and full offline operation (`NFR-REL-001`).

---

## 5. CI Pipeline Contract (`.github/workflows/ci.yml` & `package.json`)

`package.json` defines the single authoritative verification command:

```json
{
  "scripts": {
    "typecheck": "tsc --noEmit",
    "lint": "eslint .",
    "format:check": "prettier --check .",
    "test": "vitest run --coverage",
    "check:assets": "node scripts/check-assets.mjs",
    "eval": "tsx evals/run-evals.ts",
    "ci": "pnpm run typecheck && pnpm run lint && pnpm run format:check && pnpm run test && pnpm run check:assets && pnpm run eval"
  }
}
```

- **Workflow Triggers**: `pull_request` and `push` to `main` (with `concurrency` cancel-in-progress).
- **Environment**: `ubuntu-latest`, Node `22.x`, pinned `pnpm`, `pnpm install --frozen-lockfile`, **zero secrets**, **zero outbound network** required after install.
- **Coverage Gate**: `vitest.config.ts` enforces **`>= 90%` branch coverage** across `src/domain/**` (`BRD.md` §8.3).
- **Dependency Hygiene (`NFR-SEC-001`)**: Zero third-party advertising, analytics, tracking, crash-telemetry, or mobile SLM/ONNX packages permitted in `dependencies`.
