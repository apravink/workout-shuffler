# Specification: Active Workout Logging, Rest Timer & PR Celebrations (`04-workout-logging`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec ID** | `04-workout-logging` |
| **Phase** | `P0` Active Workout Logger, Crash-Safe Write-Through Store, Wall-Clock Rest Timer, PR Detection, Skia Option B2 Celebrations & Completion Summary |
| **Status** | Ready for Implementation |
| **Authoring Date** | `2027-01-01` |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0`) |
| **Architecture ADRs** | [`ADR-001`](../../docs/architecture/ADR-001-platform-navigation-storage-backend-seam.md) (§2.2, §2.3, §2.6, §2.7) · [`ADR-002`](../../docs/architecture/ADR-002-exercise-catalog-media-pipeline.md) · [`ADR-003`](../../docs/architecture/ADR-003-dynamicism-engine-and-prng.md) |
| **Research Input** | [`docs/research/dynamicism-metric-design.md`](../../docs/research/dynamicism-metric-design.md) (`RES-003`) |
| **Upstream Specs** | [`00-foundation-platform`](../00-foundation-platform/spec.md) · [`01-exercise-library`](../01-exercise-library/spec.md) · [`02-onboarding-preferences`](../02-onboarding-preferences/spec.md) · [`03-routine-management`](../03-routine-management/spec.md) · [`05-dashboard-dynamicism`](../05-dashboard-dynamicism/spec.md) · [`06a-manual-shuffle`](../06a-manual-shuffle/spec.md) |
| **Design Kit & Approved Mocks** | [`docs/design/design-spec.md`](../../docs/design/design-spec.md) · [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` Theme Kit `v1.2.0`, **B1 — Stealth + Surgical Emerald**) · [`05-active-workout.png`](../../docs/design/mocks/05-active-workout.png) · [`06-summary-history.png`](../../docs/design/mocks/06-summary-history.png) |
| **PR Animation Decision (`OD-08`)** | [`docs/design/pr-animations-task.md`](../../docs/design/pr-animations-task.md) (**`DES-002` — APPROVED Option B / Sub-variant B2: `@shopify/react-native-skia`**, locked `2027-01-01`) |
| **Covered Requirements** | `FR-LOG-001`, `FR-LOG-002`, `FR-LOG-003`, `FR-LOG-004`, `FR-LOG-005`, `FR-LOG-006`, `NFR-REL-003`, `DES-002` *(supporting `FR-DAT-002`, `FR-DYN-001`, `FR-DYN-002`, `FR-DYN-005`, `NFR-PERF-004`, `NFR-PERF-005`, `NFR-REL-001`, `NFR-REL-002`, `NFR-SAFE-002`, `NFR-PLAT-001`–`004`, `NFR-A11Y-001`–`004`, `DES-001`)* |
| **Test Plan** | [`test-plan.md`](test-plan.md) |

### Repository Alignment Notes

This spec builds directly on existing repository primitives with **zero new SQLite migrations**:

- **Existing pure-TS domain primitives reused directly**:
  - [`src/domain/types.ts`](../../src/domain/types.ts): `WorkoutSession`, `SessionExercise`, `LoggedSet`, `SessionStatus`, `Routine`, `RoutineExercise`, `Exercise`, `LoggingUnit`, `ShuffleMetadata`, `DynamicismRecord`, `UnitSystem`, `REF_BODYWEIGHT_KG`.
  - [`src/domain/e1rm.ts`](../../src/domain/e1rm.ts): `estimateE1rm(weightKg, reps, loggingUnit)` (`1 <= reps <= 15`, returns `null` for `seconds`/`meters` or out-of-range reps) and `MAX_EPLEY_PR_REPS` (`15`).
  - [`src/domain/units.ts`](../../src/domain/units.ts): `kgToLb`, `lbToKg`, `kgToGrams`, `gramsToKg`, `roundDisplayWeight`, `formatWeightFromKg` (`FR-DAT-002` lossless canonical mass conversions strictly at the UI boundary).
  - [`src/domain/dynamicism/streak.ts`](../../src/domain/dynamicism/streak.ts): `formatDashboardVolume(totalVolumeKg, unitSystem)`.
- **Existing persistence & service seams reused directly (`NFR-PLAT-004`)**:
  - [`src/data/repositories.ts`](../../src/data/repositories.ts): `SessionRepository` (`getById`, `getActiveSession`, `listCompleted`, `save`, `delete`) and `ExerciseRepository` (`search`, `listAll`).
  - [`src/data/services.ts`](../../src/data/services.ts): `DynamicismService` (`computeSessionScore`).
  - [`src/data/migrations/0001_initial.ts`](../../src/data/migrations/0001_initial.ts): already defines `workout_sessions`, `session_exercises`, and `logged_sets` with integer `weight_grams`, `completed`, `completed_at`, `total_volume_grams`, `dynamicism_score_bps`, `dynamicism_breakdown_json`, and `shuffle_metadata_json`. No schema migration is required; `restTimer` wall-clock state (`targetEndAtMs`) lives in `useActiveWorkoutStore` for background/lock accuracy (`NFR-REL-003`), and persisting `rest_timer_target_ms` across full OS process kills is noted as an optional follow-up migration (see Section 5.2).
- **Existing stores & UI primitives reused directly**:
  - [`src/store/useShuffleStore.ts`](../../src/store/useShuffleStore.ts): `consumeAcceptedDraft()` hands off `acceptedOneTimeDraft` (`sourceRoutineId`, `items`, `shuffleMetadata` with `appliedScope: 'one_time'`) staged by `06a-manual-shuffle`.
  - [`src/store/useHistoryStore.ts`](../../src/store/useHistoryStore.ts): `refresh()` syncs Dashboard (`FR-DYN-001`) and History (`FR-DYN-005`) immediately upon session completion.
  - [`src/ui/ExerciseMediaFrame.tsx`](../../src/ui/ExerciseMediaFrame.tsx), [`src/ui/PrimaryButton.tsx`](../../src/ui/PrimaryButton.tsx), [`src/ui/SecondaryButton.tsx`](../../src/ui/SecondaryButton.tsx), [`src/ui/SurfaceCard.tsx`](../../src/ui/SurfaceCard.tsx), [`src/ui/ScreenHeader.tsx`](../../src/ui/ScreenHeader.tsx), and `getDynamicismColor(score, mode)` from [`src/theme/tokens.ts`](../../src/theme/tokens.ts).
- **Installed dependencies (`package.json`)**:
  - `@shopify/react-native-skia` `2.14.0` (locked `DES-002` Sub-variant B2 runtime), `expo-haptics` `~58.0.8`, `react-native-reanimated` `4.7.1`, `react-native-svg` `15.16.2`.
- **Entry-route wiring**:
  - `app/(tabs)/index.tsx` and `app/(tabs)/routines.tsx` route `Start` pills directly to `/workout/active?routineId=<encoded>`.
  - `app/shuffle/[routineId].tsx` routes `Accept` directly to `/workout/active?routineId=<encoded>&fromShuffle=1`.

---

## 2. Scope, Non-Goals & Guardrails

### In Scope (`04-workout-logging`)

1. **Pure-TS Workout Domain (`src/domain/workout.ts`)**: session initialization from routine / accepted shuffle / blank, canonical PR baseline & detection (`weight` / `reps` / Epley `e1rm` strictly `1..15`, cold-start silent baseline, non-rep exclusion, unit-toggle invariance), same-exercise PR deduplication, wall-clock rest timer (`targetEndAtMs`), and clock formatting helpers. Zero React, Expo, Node, `Math.random`, or `Date.now` calls (`NFR-PLAT-002`, `NFR-SAFE-002`).
2. **Crash-Safe Write-Through Store (`src/store/useActiveWorkoutStore.ts`)**: Zustand store mediating every active session read/write through `SessionRepository` and `DynamicismService` with pure-JS Hermes-safe `generateId()`. Every mutation persists immediately and atomically — never delayed behind animation callbacks (`FR-LOG-004`).
3. **Cross-Platform Haptics & Skia Option B2 PR Celebrations (`src/ui/haptics.ts`, `src/ui/pr-celebration/`)**:
   - `expo-haptics` wrapper enforcing `<= 3`-pulse crescendo (`< 300 ms`) and silent CI/Web/unsupported-hardware no-op.
   - `PrBurstCanvas.native.tsx` powered by `@shopify/react-native-skia` `2.14.0` + `react-native-reanimated` `4.7.1` with safe runtime Expo Go fallback.
   - `PrBurstCanvas.web.tsx` powered by `react-native-svg` + RN `Animated` (zero CanvasKit WASM download on web).
   - `PrCelebration.tsx` handling OS `Reduce Motion` static fallback and deduplicated `accessibilityLiveRegion="polite"` / `AccessibilityInfo.announceForAccessibility(...)` announcements.
4. **Active Workout Logger (`app/workout/active.tsx`)**: matching [`05-active-workout.png`](../../docs/design/mocks/05-active-workout.png) — uniform 5-column `SET | BEST | LB/KG | REPS | ✓` table, checkbox-only emerald fill, Track A `★ PR` micro-burst, `+ Add Set`, `+ Add Exercise` catalog search modal, and sticky bottom `REST` + `PAUSE`/`FINISH` dock.
5. **Workout Completion Summary (`app/workout/summary/[sessionId].tsx`)**: matching [`06-summary-history.png`](../../docs/design/mocks/06-summary-history.png) — `DURATION | VOLUME | DYNAMICISM` tray, `1.5px accent.primary` Track B PR Spotlight Card with Skia Trophy Stamp + B1 Particle Burst, unblocked `Done` CTA, and `RECENT HISTORY`.
6. **Start-Button Wiring (`app/(tabs)/index.tsx`, `app/(tabs)/routines.tsx`)**: route `Start` directly to `/workout/active?routineId=<encoded>`.

### Explicit Non-Goals (Deferred)

- **Mid-workout single-exercise Quick Swap (`FR-SHF-008`, `P2`)**: users use `+ Add Exercise` (`FR-LOG-006`) in `P0`.
- **Update Routine Template / Save as New after shuffle (`FR-SHF-007`, `P1`)**: accepted shuffles run strictly `one_time` (`appliedScope: 'one_time'`); saved `Routine` records are never altered by active logging or `+ Add Exercise`.
- **Push / OS Local Rest Notifications**: permission-optional local notifications degrade cleanly to in-app visual + haptic cues (`FR-LOG-003` AC #2); native notification scheduling can layer atop `targetEndAtMs` without changing timer math.
- **Lottie (`Sub-variant B1`) runtime**: superseded by locked `Sub-variant B2` (`@shopify/react-native-skia`).
- **History editor & deletion UI (`FR-DYN-005`)**: owned by `app/(tabs)/history.tsx` and `app/history/[sessionId].tsx` (`05-dashboard-dynamicism`).

### Zero Removed Concepts (`BRD-001 v1.4.0` Guardrail)

| Prohibited Concept | Enforcement |
| --- | --- |
| `setType` selectors (warmup / drop / failure / working badges) | Excluded from `LoggedSet`, `useActiveWorkoutStore`, and `app/workout/active.tsx` (`SET \| BEST \| LB/KG \| REPS \| ✓` uniform rows only) |
| `tempo` or technique-cue fields | Excluded from domain, store, and UI |
| Injury / contraindication / exercise exclusion lists | Excluded from logger and `+ Add Exercise` search modal |
| Pure cardio / GPS running tracking | Excluded (resistance lifting plus `seconds`/`meters` holds & carries without GPS or PR e1RM fabrication) |
| Solid emerald CTA fills or green/orange full-row backgrounds | Prohibited; primary CTAs (`PAUSE`, `Done`) use `cta.primaryBg` / `cta.primaryText`; completed sets use **checkbox-only** `accent.primary` circle fill |
| Neon, rainbow, or gold confetti particles | Prohibited (`DES-002` §1.1); particles strictly use `accent.primary`, `text.primary`, and `text.muted` within `accentBudget <= 10%` |
| `status.destructive` red outside destructive confirmation dialogs | Prohibited; used strictly for `Cancel Workout` / abandon confirmation actions (and Shuffle Diff struck-off names in `06a`) |
| Blocking modals or CTA timers gating logging or `Done` | Prohibited (`DES-002` §2); set inputs, `+ Add Set`, dock controls, and `Done` stay immediately interactive |
| Raw `#hex`, `rgb()`, `rgba()`, `hsl()`, `hsla()` literals or SQLite imports | Blocked mechanically by ESLint (`no-raw-color-literals`, `NFR-PLAT-004`) |

---

## 3. Target File Layout

```text
workout-shuffler/
├── app/
│   ├── (tabs)/
│   │   ├── index.tsx                                  # Route Start -> /workout/active?routineId=...
│   │   └── routines.tsx                               # Route Start -> /workout/active?routineId=...
│   └── workout/
│       ├── active.tsx                                 # Active Workout Logger (05-active-workout.png)
│       └── summary/
│           └── [sessionId].tsx                        # Completion Summary & PR Spotlight (06-summary-history.png)
├── src/
│   ├── domain/
│   │   ├── index.ts                                   # Re-export ./workout
│   │   ├── workout.ts                                 # Pure-TS PR detection, session factory, wall-clock timer
│   │   └── __tests__/
│   │       └── workout.test.ts                        # Lean unit + fast-check behavioral tests
│   ├── store/
│   │   ├── index.ts                                   # Export useActiveWorkoutStore & ActiveWorkoutStoreState
│   │   └── useActiveWorkoutStore.ts                   # Crash-safe write-through active workout store
│   └── ui/
│       ├── index.ts                                   # Re-export haptics & pr-celebration
│       ├── haptics.ts                                 # Cross-platform expo-haptics crescendo helper
│       └── pr-celebration/
│           ├── types.ts                               # Shared PR burst & celebration props
│           ├── PrBurstCanvas.native.tsx               # @shopify/react-native-skia B2 + Expo Go fallback
│           ├── PrBurstCanvas.web.tsx                  # react-native-svg + Animated fallback (zero WASM)
│           ├── PrCelebration.tsx                      # Reduce Motion static fallback + live-region dedupe
│           └── index.ts                               # Barrel exports
└── specs/
    └── 04-workout-logging/
        ├── spec.md                                    # This document
        └── test-plan.md                               # Lean 8-test + visual/E2E verification plan
```

---

## 4. Pure-TS Workout Logging & PR Detection (`src/domain/workout.ts`)

Strictly pure TypeScript (`NFR-PLAT-002`, `NFR-SAFE-002`): zero React/Expo/Node/SQLite imports, zero `Math.random()`, zero `Date.now()` (all timestamps passed explicitly as `nowMs` or ISO-8601 UTC strings), and immutable outputs.

### 4.1 Canonical Exported Contracts

```ts
export interface EarnedPr {
  readonly sessionExerciseId: string;
  readonly exerciseId: string;
  readonly setIndex: number;
  readonly kind: 'weight' | 'reps' | 'e1rm';
  readonly weightKg: number;
  readonly reps: number;
  readonly e1rmKg: number | null;
  readonly previousBestE1rmKg: number | null;
  readonly deltaKg: number | null;
}

export interface ExerciseBaselineBest {
  readonly maxWeightKg: number;
  readonly maxRepsAtMaxWeight: number;
  readonly bestE1rmKg: number | null;
  readonly bestRepsOverall: number;
  readonly hasPriorHistory: boolean;
}

export interface RestTimerState {
  readonly targetEndAtMs: number | null;
  readonly pausedRemainingMs: number | null;
  readonly durationMs: number;
  readonly isRunning: boolean;
}
```

### 4.2 PR Detection Rules (`FR-LOG-002`, `FR-LOG-005`, `FR-DAT-002`, `DES-002` §7)

All comparisons evaluate **canonical `weightKg`** (never display-rounded `lb` strings), so toggling `kg ↔ lb` repeatedly never creates phantom PRs (`FR-DAT-002`).

1. **`computeExerciseBaselineBest(exerciseId, priorCompletedSessions, exercise?)`**:
   - Scans strictly `priorCompletedSessions` where `status === 'completed'` and `set.completed === true && set.reps >= 1`.
   - Excludes non-rep exercises (`exercise?.equivalenceFactors.loggingUnit` equal to `'seconds'` or `'meters'`) from Epley e1RM strength baselines; `bestE1rmKg` remains `null`.
   - Computes `estimateE1rm(set.weightKg, set.reps, loggingUnit)` strictly for `1 <= reps <= 15`:
     - `e1RM(w, r) = w` when `r = 1`
     - `e1RM(w, r) = w × (1 + r / 30)` when `2 <= r <= 15`
   - Tracks `maxWeightKg`, `maxRepsAtMaxWeight`, `bestE1rmKg`, `bestRepsOverall`, and `hasPriorHistory` (`true` once at least one valid completed set for `exerciseId` exists in `priorCompletedSessions`).
2. **`evaluateSetPr(exercise, set, baseline): EarnedPr | null`**:
   - **Cold-start silent baseline (`DES-002` §8)**: when `!baseline.hasPriorHistory`, returns `null` so the user's first-ever session on an exercise silently establishes `BEST` with zero false Day-1 PR spam.
   - **Incomplete or invalid set**: when `!set.completed || !Number.isFinite(set.reps) || set.reps < 1`, returns `null`.
   - **Non-rep exclusion**: when `loggingUnit === 'seconds' || loggingUnit === 'meters'`, returns `null` (strength PRs apply solely to `'reps'` movements).
   - **Qualifying PR conditions** (evaluated on canonical `weightKg`, strict inequality):
     - **e1RM PR (`kind: 'e1rm'`)**: `1 <= set.reps <= 15` and `candidateE1rmKg > baseline.bestE1rmKg` (when `baseline.bestE1rmKg !== null`).
     - **Weight PR (`kind: 'weight'`)**: `set.weightKg > baseline.maxWeightKg`.
     - **Rep PR at equal max load (`kind: 'reps'`)**: `set.weightKg === baseline.maxWeightKg && set.reps > baseline.maxRepsAtMaxWeight`.
     - Precedence when multiple conditions trigger on the same set prefers `'weight'` (when `weightKg > maxWeightKg`), `'reps'` (when `weightKg === maxWeightKg && reps > maxRepsAtMaxWeight`), or `'e1rm'` (when `e1rmKg` strictly exceeds `previousBestE1rmKg` without beating peak load). `deltaKg` stores `weightKg - baseline.maxWeightKg` (for weight PRs) or `e1rmKg - previousBestE1rmKg` (for e1RM PRs) or `null` when unavailable.
3. **`computeSessionEarnedPrs(session, priorCompletedSessions, exercisesById): readonly EarnedPr[]`**:
   - Computes baseline strictly against `priorCompletedSessions` (excluding `session.id` itself).
   - Evaluates each completed set in `(orderIndex ASC, setIndex ASC)` order, advancing a working comparison peak as qualifying PRs occur within the session.
   - **Same-exercise deduplication (`DES-002` §7.2)**: if set 2 beats prior `BEST` and set 3 beats set 2, Track A may celebrate each qualifying peak check-off inline while Track B's `computeSessionEarnedPrs` emits **one winning peak row per `exerciseId`** (no duplicate rows for superseded sets).
   - When historical sessions are edited or deleted (`FR-DYN-005`), re-running `computeSessionEarnedPrs` derives updated PRs deterministically without re-firing celebrations.

### 4.3 Session Factory (`FR-LOG-001`, `FR-SHF-006`)

```ts
export function createSessionFromRoutine(
  routine: Routine,
  sessionId: string,
  startedAtIso: string,
  options?: {
    shuffleMetadata?: ShuffleMetadata;
    itemsOverride?: readonly RoutineExercise[];
    idFactory?: (prefix: string, idx: number) => string;
    priorCompletedSessions?: readonly WorkoutSession[];
  },
): WorkoutSession;
```

- Creates an independent `WorkoutSession` with `status: 'in_progress'`, `sourceRoutineId: routine.id`, `startedAt: startedAtIso`, `completedAt: null`, `totalVolumeKg: 0`, `dynamicismScore: null`, and `shuffleMetadata: options?.shuffleMetadata ?? null`.
- Copies ordered items from `options?.itemsOverride ?? routine.items` (`orderIndex ASC`) so editing the saved `Routine` later never mutates the active session.
- Initializes `targetSets` unchecked `LoggedSet` rows per exercise (`weightKg: 0`, `reps: 0`, `completed: false`, `completedAt: null`, `notes: ''`). Prior best values populate the read-only `BEST` reference column and input placeholders rather than silently fabricating logged mass.
- Uses injected `idFactory` (deterministic in tests; Hermes-safe pure-JS `generateId()` in store).

### 4.4 Wall-Clock Rest Timer & Session Clock (`FR-LOG-003`, `NFR-REL-003`)

Interval ticks exist solely to repaint the UI — **never** to decrement authoritative counters:

- `startRestTimer(durationSeconds: number, nowMs: number): RestTimerState`: clamps `durationMs = Math.max(0, Math.round(durationSeconds * 1000))`; sets `targetEndAtMs: nowMs + durationMs`, `pausedRemainingMs: null`, `isRunning: durationMs > 0`.
- `pauseRestTimer(state: RestTimerState, nowMs: number): RestTimerState`: if running, freezes `pausedRemainingMs = Math.max(0, (state.targetEndAtMs ?? nowMs) - nowMs)`, `targetEndAtMs: null`, `isRunning: false`.
- `resumeRestTimer(state: RestTimerState, nowMs: number): RestTimerState`: if paused with `pausedRemainingMs > 0`, restores `targetEndAtMs = nowMs + pausedRemainingMs`, `pausedRemainingMs: null`, `isRunning: true`.
- `getRemainingRestSeconds(state: RestTimerState, nowMs: number): number`: returns `0` when inactive, `Math.ceil(pausedRemainingMs / 1000)` when paused, or `Math.max(0, Math.ceil((targetEndAtMs - nowMs) / 1000))` when running. Advancing `nowMs` by `300_000` (5 minutes) yields `<= ±1 s` drift (`NFR-REL-003`).
- `adjustRestTimer` behavior for `-15s` / `+15s` controls: shifts `targetEndAtMs` (running) or `pausedRemainingMs` (paused) by `deltaSeconds * 1000`, clamping remaining duration at `>= 0` (stopping timer when clamped to `0`).
- `formatClockSeconds(totalSeconds: number): string`: clamps non-negative integer seconds and outputs `MM:SS` under 1 hour (e.g., `01:15`, `24:17`) and `H:MM:SS` at `>= 3600` seconds.
- `getElapsedSessionSeconds(startedAtIso: string, nowMs: number, endAtIso?: string | null): number`: computes `Math.max(0, Math.floor((endMs - startMs) / 1000))` where `endMs = endAtIso ? Date.parse(endAtIso) : nowMs`.

---

## 5. Crash-Safe Active Workout Store (`src/store/useActiveWorkoutStore.ts`)

Strictly repository- and service-mediated (`NFR-PLAT-004`): zero SQLite imports, zero React Native imports, zero raw color literals. Uses a pure-JS UUID-v4-like `generateId()` safe on Hermes and Android API 26 without `crypto.randomUUID`. Re-exported alongside `ActiveWorkoutStoreState` from [`src/store/index.ts`](../../src/store/index.ts).

### 5.1 State & Actions (`ActiveWorkoutStoreState`)

- **State**:
  - `activeSession: WorkoutSession | null`
  - `restTimer: RestTimerState` (initial `{ targetEndAtMs: null, pausedRemainingMs: null, durationMs: 0, isRunning: false }`)
  - `hydrated: boolean`
  - `sessionRepo: SessionRepository | null`
  - `dynamicismService: DynamicismService | null`
  - `lastPrHit: { readonly key: string; readonly pr: EarnedPr } | null`
- **Actions** (every session mutation writes through atomically via `await sessionRepo.save(updated)` immediately — **never** delayed behind PR animations or timers, `FR-LOG-004`, `DES-002` §2):
  1. `hydrateActiveSession(sessionRepo, dynamicismService): Promise<WorkoutSession | null>` — loads `sessionRepo.getActiveSession()` and marks `hydrated: true`.
  2. `startFromRoutine(routine, options?): Promise<WorkoutSession>` — calls `createSessionFromRoutine` (passing optional `shuffleMetadata` and `itemsOverride` from `useShuffleStore.consumeAcceptedDraft()`), persists via `sessionRepo.save(session)`, resets `restTimer` and `lastPrHit`.
  3. `updateSet(sessionExerciseId, setId, patch: { weightKg?: number; weightGrams?: number; reps?: number }): Promise<void>` — updates canonical `weightKg` (deriving exact integer `weightGrams` via `kgToGrams` when omitted, or `gramsToKg` when `weightGrams` is provided) and `reps`, updates live `totalVolumeKg` if set is completed, persists immediately via `sessionRepo.save`.
  4. `toggleSetComplete(sessionExerciseId, setId, ctx: { exercise?: Exercise; priorCompletedSessions: readonly WorkoutSession[]; restSeconds: number }): Promise<EarnedPr | null>`:
     - On `false -> true`: sets `completed: true`, `completedAt: new Date().toISOString()`, recalculates `totalVolumeKg`, starts `startRestTimer(ctx.restSeconds, Date.now())`, computes baseline (`computeExerciseBaselineBest` against `priorCompletedSessions` plus earlier completed sets in the active session for the same exercise) and `evaluateSetPr`, sets `lastPrHit` strictly on qualifying `false -> true` transitions (unique `key`), and persists immediately via `sessionRepo.save`.
     - On `true -> false`: clears `completed: false`, `completedAt: null`, clears `lastPrHit` if matching that set, never starts rest timer or celebratory haptics, and persists immediately via `sessionRepo.save`.
  5. `addSet(sessionExerciseId): Promise<void>` — appends a new unchecked set row (`setIndex = sets.length`) copying the previous set's `weightKg` / `reps` if present (`0` / `0` otherwise), persists immediately.
  6. `deleteSet(sessionExerciseId, setId): Promise<void>` — removes the set, re-indexes remaining sets `0..n-1`, updates `totalVolumeKg`, persists immediately.
  7. `addExercise(exerciseId, defaultSets = 1): Promise<void>` — appends a new `SessionExercise` (`orderIndex = exercises.length`) with `defaultSets` unchecked set rows strictly on the active `WorkoutSession` (never altering any saved `Routine`), persists immediately.
  8. `startRest(durationSeconds)`, `pauseRest()`, `resumeRest()`, `clearRest()` — update wall-clock `restTimer` state synchronously (adjustments for `-15s`/`+15s` update `targetEndAtMs` or `pausedRemainingMs` clamped at `>= 0`).
  9. `finishWorkout(ctx: { exercisesById; priorCompletedSessions; referenceBodyweightKg }): Promise<WorkoutSession | null>` — records `completedAt`, sets `status: 'completed'`, sums exact `totalVolumeKg` over completed sets, computes `DynamicismRecord` via `dynamicismService.computeSessionScore(...)`, persists atomically via `sessionRepo.save(completed)`, clears `activeSession`, `restTimer`, and `lastPrHit`, awaits `useHistoryStore.getState().refresh()`, and returns `completed`.
  10. `abandonWorkout(): Promise<void>` — calls `sessionRepo.delete(activeSession.id)`, clears `activeSession`, `restTimer`, and `lastPrHit`.
  11. `clearLastPrHit(): void` — clears transient Track A toast/burst key without mutating persisted session data.

### 5.2 Crash-Recovery & Write Ordering Note

- `sessionRepo.save(updated)` runs inside a single SQLite transaction (`SqliteSessionRepository.save` replaces `session_exercises` and `logged_sets` atomically with `PRAGMA foreign_keys = ON`). Reopening after force-kill restores the exact `in_progress` session including `startedAt`, sets, checks, and added exercises (`FR-LOG-004`).
- `restTimer.targetEndAtMs` survives OS backgrounding and device lock with `<= ±1 s` drift (`NFR-REL-003`). Because `0001_initial.ts` has no `rest_timer_target_ms` column (and zero new migration is introduced in `04-workout-logging`), full OS process kill clears only the transient in-memory rest countdown while preserving the full workout session and elapsed `startedAt` clock. A future schema migration can optionally persist `rest_timer_target_ms` if cross-kill countdown restore is requested.
- Save calls are strictly serialized or ordered so rapid edits/toggles cannot commit stale snapshots over newer ones.

---

## 6. Haptics & Skia Option B2 PR Celebrations (`src/ui/`)

### 6.1 Cross-Platform Haptics (`src/ui/haptics.ts`)

Single helper wrapping **lazy** `expo-haptics` imports (`NFR-PLAT-001`, `DES-002` §5). Silently no-ops on Web (`Platform.OS === 'web'`), headless Jest/Vitest/Node CI, disabled OS haptics, or hardware lacking tactile motors — never throws.

| Function | iOS (`expo-haptics`) | Android Fallback | Cadence & Ceiling |
| --- | --- | --- | --- |
| `triggerSetCheckHaptic()` | `impactAsync(Light)` | `impactAsync(Light)` | 1 light click (non-PR check-off only) |
| `triggerPrHitHaptic()` | `notificationAsync(Success)` | `notificationAsync(Success)` | 1 crisp success cue on qualifying `false -> true` PR |
| `triggerSummaryPrHaptic(prCount)` | `1–2` PRs: `notificationAsync(Success)`; `3+` PRs: `impactAsync(Medium)` (`0 ms`) → `impactAsync(Heavy)` (`110 ms`) → `notificationAsync(Success)` (`240 ms`) | Distinct 2-pulse ceiling (`Medium` → `Success`) to avoid muddy buzz on budget motors | Strictly `<= 3` pulses total, `< 300 ms` total duration |

Unchecking or editing a completed set **never** fires celebratory haptics.

### 6.2 `src/ui/pr-celebration/` (Locked `DES-002` Option B / Sub-variant B2)

- **Zero raw `#hex`/`rgb`/`rgba` literals**: every fill and stroke reads `useTheme()` (`colors.accent.primary`, `colors.accent.onPrimary`, `colors.accent.subtleBg`, `colors.text.primary`, `colors.text.muted`). Zero neon, rainbow, or gold confetti.
- **Asset & frame-rate budget (`NFR-PERF-004`, `NFR-PERF-005`)**: `0 KB` external JSON assets; `@shopify/react-native-skia` `2.14.0` (`~3–6 MB` native runtime delta inside `<= 150 MB` `P0` ceiling); hardware-accelerated `>= 60 fps` burst with particle caps:
  - **Track A (`variant: 'inline'`)**: `<= 20` particles rendered (hard cap `<= 24`), `300–600 ms` burst tightly clipped around the inline `★ PR` badge without obscuring numeric inputs.
  - **Track B (`variant: 'spotlight'`)**: `<= 48` particles rendered (hard cap `<= 60`), Trophy Stamp overshoot (`scale: 1.35 -> 1.0`, `~350 ms`) + directional B1 particle fan (`900–1,200 ms`) playing once on entry (tap trophy to replay).
- **Platform & runtime splits**:
  1. `types.ts`: shared `PrCelebrationProps` (`variant: 'inline' | 'spotlight'`, `triggerKey: string`, `announcement: string`, `badgeLabel?: string`, `replayable?: boolean`, `testID?: string`, `onReplay?: () => void`).
  2. `PrBurstCanvas.native.tsx`: hardware-accelerated `@shopify/react-native-skia` (`Canvas`, `Circle`, `Path`, `Group`) driven by `react-native-reanimated` (`useSharedValue`, `withTiming`, `Easing`). **Mandatory Expo Go safety guard**: checks native Skia availability at runtime (never crashing at module import time when the JSI/TurboModule binding is absent, plus a local `ErrorBoundary`), seamlessly falling back to `PrBurstCanvas.web.tsx` when unavailable.
  3. `PrBurstCanvas.web.tsx`: crisp `react-native-svg` + RN `Animated` Trophy Stamp & B1 particle burst (zero Skia CanvasKit WASM download on Expo Web; instant zero-error web E2E rendering).
  4. `PrCelebration.tsx`: wraps `PrBurstCanvas`, monitors OS `Reduce Motion` (`AccessibilityInfo.isReduceMotionEnabled()` + `reduceMotionChanged` listener), renders a static crisp `★ PR` badge / Trophy emblem at `opacity: 1` when `Reduce Motion` is enabled (zero overshoot, zero particles), announces `announcement` **once per unique `triggerKey`** via `accessibilityLiveRegion="polite"` and `AccessibilityInfo.announceForAccessibility(...)` (deduplicated via ref so scrolling or re-renders never repeat), and cancels active timers/animations cleanly on unmount or backgrounding.
  5. `index.ts` & `src/ui/index.ts`: barrel exports preserving all existing `src/ui/` exports.

---

## 7. Active Workout Logger Screen (`app/workout/active.tsx`)

Layout, hierarchy, spacing, and token bindings strictly match [`docs/design/mocks/05-active-workout.png`](../../docs/design/mocks/05-active-workout.png) and [`DES-001`](../../docs/design/design-spec.md) (`v1.2.0`). Zero raw color literals, zero SQLite imports, `maxFontSizeMultiplier={1.5}` (`NFR-A11Y-004`), `>= 44×44 pt` (iOS) / `>= 48×48 dp` (Android) hit targets (`NFR-A11Y-001`), WCAG 2.1 AA Dark (default) & Light (`NFR-A11Y-002`), and `accessibilityLabel` / `accessibilityRole` / `testID` on every interactive control (`NFR-A11Y-003`).

### 7.1 Mount & Session Resolution Logic (`FR-LOG-001`, `FR-LOG-004`)

On mount, hydrate `useActiveWorkoutStore`, `useRoutineStore`, `useHistoryStore`, and `exercisesById` (via `data.exercises.listAll()`):

1. **`?fromShuffle=1`**: consume `useShuffleStore.getState().consumeAcceptedDraft()`. If no conflicting active session is kept, start session via `startFromRoutine(routine, { itemsOverride: draft.items, shuffleMetadata: draft.shuffleMetadata })` (`appliedScope: 'one_time'`; saved `Routine` untouched).
2. **`?routineId=<id>`** (without `fromShuffle=1`): if an `in_progress` session already exists with a **different** `sourceRoutineId`, prompt **Resume Existing** vs. **Discard & Start New** (`FR-LOG-001`; destructive choice styled with `status.destructive`). If matching, resume it; if none exists, start from that routine.
3. **No query params (or cold relaunch)**: automatically resume the persisted `in_progress` session (`FR-LOG-004` crash recovery) with exact `startedAt`, sets, checks, and added exercises. If none exists, display a clean empty state with a CTA back to `Routines`.

### 7.2 Vertical Visual Structure (Top to Bottom)

1. **Header Row**:
   - Leading circular icon badge (`border.strong` / `bg.surface`), routine title (`screenTitle`, `text.primary`), subtitle (e.g., `Upper Strength` or `Ad-hoc Workout`, `text.muted`), trailing outlined monochrome `Shuffled` pill when `shuffleMetadata !== null`, and subtle abandon/cancel control opening a `Cancel Workout` confirmation modal (`status.destructive` confirm action only).
2. **Segmented `WORKOUT PROGRESS` Bar**:
   - Left `microLabel`: `WORKOUT PROGRESS`; right `tabular-nums`: `<completedSets> / <totalSets>`.
   - Pill segments (`height: 5 pt`, `gap: 4 pt`): filled segments in `colors.accent.primary` (`progressFill`), remaining in `colors.track.inactive`.
3. **Hero Elapsed Session Clock**:
   - Centered `typography.scale.heroTimer` (`64 / 800`, `tabular-nums`, `text.primary`) driven by `getElapsedSessionSeconds(session.startedAt, nowMs)` (plus paused duration handling when session pause is toggled), above `ELAPSED TIME` `microLabel`.
4. **Compact 3-Column Stats Tray** (`SurfaceCard`, vertical `1px border.hairline` dividers):
   - `VOLUME`: live sum of completed sets converted to active `unitSystem` (`formatDashboardVolume`, monochrome `icon.default` + `text.primary`).
   - `SETS`: completed set count (`tabular-nums`, monochrome).
   - `DYNAMICISM`: numeric score (`getDynamicismColor(score, mode)` emerald `>= 50` / caution orange `< 50`; `"—"` when insufficient prior completed data).
5. **Scrollable Exercise Cards (`SurfaceCard`)**:
   - Card header: `48×48 pt` animated `ExerciseMediaFrame` (`autoPlay`, `showFrameDots`, `highlightPrimaryMuscle`), bold `cardTitle` exercise name, and subtle neutral cue (`"New exercise — start conservative"`) when `!baseline.hasPriorHistory` (`FR-LOG-002` AC #2).
   - **Uniform 5-column table** (**NO `setType` selector**):
     - Header (`microLabel`, `text.muted`): **`SET | BEST | LB/KG | REPS | ✓`** (`LB` or `KG` from `unitSystem`; fourth column automatically switches to `SEC` when `loggingUnit === 'seconds'` or `M` when `loggingUnit === 'meters'`).
     - Rows (`minHeight: 48 dp`, transparent/matte surface — **NEVER** green or orange full-row background tints!):
       - `SET`: 1-based `setIndex + 1` (`tabular-nums`, `text.muted`).
       - `BEST`: prior best formatted in active `unitSystem` (e.g., `60×10`), or `"—"` on cold start.
       - `LB/KG`: numeric `TextInput` (`tabular-nums`, decimal-pad, converts input at UI boundary via `lbToKg` / canonical `weightKg`).
       - `REPS`/`SEC`/`M`: numeric `TextInput` (`tabular-nums`, number-pad).
       - `✓`: circular toggle (`>= 44×44 pt` / `>= 48×48 dp` hit area via `hitSlop`): unchecked `icon.muted` ring → checked filled `colors.accent.primary` circle with `colors.accent.onPrimary` checkmark (**Checkbox-Only Highlight**).
     - Track A PR feedback: when `toggleSetComplete` returns an `EarnedPr`, fire `triggerPrHitHaptic()` and render inline `PrCelebration` (`variant="inline"`, `★ PR` badge in `accent.subtleBg` / `accent.primary`, `testID="set-pr-badge-<sessionExerciseId>-<setIndex>"`); non-PR check-offs fire `triggerSetCheckHaptic()`.
     - Row removal affordance (delete set) calls `deleteSet(...)` cleanly.
   - Footer inside card: subtle monochrome **`+ Add Set`** button (`>= 48 dp` height) calling `addSet(sessionExerciseId)`.
6. **`+ Add Exercise` Action (`FR-LOG-006`)**:
   - Monochrome outlined pill beneath the last exercise card, separated by an open canvas gap above the sticky dock.
   - Opens an in-screen catalog search modal querying `data.exercises.search({ text })` with `48×48` `ExerciseMediaFrame` thumbnails and `>= 48 dp` rows; tapping an exercise calls `addExercise(exercise.id, 1)` appending strictly to the active session.
7. **Unified Sticky Bottom Dock** (`bg.surfaceElevated`, `1px border.strong` top border, bottom safe-area inset):
   - **Rest Timer Row (`FR-LOG-003`)**: left `REST` `microLabel` + `formatClockSeconds(remaining)` (`tabular-nums`, `text.primary`); right compact monochrome pills **`-15s`**, **`+15s`**, **`Skip`** (matching [`05-active-workout.png`](../../docs/design/mocks/05-active-workout.png); step deltas adjust `targetEndAtMs` / `pausedRemainingMs` clamped `>= 0`).
   - `1px border.hairline` horizontal divider.
   - **Action Row**: stark primary **`PAUSE`** (or `RESUME` when paused; `cta.primaryBg` / `cta.primaryText`, toggles pause/resume rest timer when active or session pause state) | monochrome outlined **`FINISH`** (`border.strong`, `text.primary`).
   - Tapping **`FINISH`** checks for unchecked sets: if any remain, prompts **Mark All Complete** vs. **Discard Unchecked** (`FR-LOG-005`), then calls `finishWorkout(...)` and navigates via `router.replace('/workout/summary/' + completed.id)`.

---

## 8. Workout Completion Summary Screen (`app/workout/summary/[sessionId].tsx`)

Layout, hierarchy, spacing, and token bindings strictly match [`docs/design/mocks/06-summary-history.png`](../../docs/design/mocks/06-summary-history.png) and [`DES-001`](../../docs/design/design-spec.md) (`v1.2.0`). Zero raw color literals, zero SQLite imports, `maxFontSizeMultiplier={1.5}`, `>= 48 dp` hit targets, and WCAG 2.1 AA Dark/Light parity.

### 8.1 Hydration & Data Derivation

- Hydrates `useHistoryStore`, `useRoutineStore`, and `exercisesById` (falling back to `data.sessions.getById(sessionId)` for deep links).
- Computes `earnedPrs = computeSessionEarnedPrs(session, strictlyPriorCompletedSessions, exercisesById)` where `strictlyPriorCompletedSessions` contains only completed sessions ordered strictly before `session.completedAt` (excluding `session.id`).
- If `session` is missing, renders a clean monochrome `"Workout not found"` state with `Back to Dashboard`.

### 8.2 Vertical Visual Structure (Top to Bottom)

1. **Header**:
   - Title: `Workout Complete` (`screenTitle`, `text.primary`).
   - Subtitle: `<Routine Name or "Ad-hoc Workout"> · <Formatted Date>` (`text.muted`).
   - Trailing outlined monochrome `Shuffled` pill when `session.shuffleMetadata !== null`.
2. **3-Column Summary Tray** (`SurfaceCard`, vertical `1px border.hairline` dividers):
   - `DURATION`: `formatClockSeconds(getElapsedSessionSeconds(session.startedAt, 0, session.completedAt))` (`text.primary`, `tabular-nums`).
   - `VOLUME`: `formatDashboardVolume(session.totalVolumeKg, unitSystem)` (`text.primary`, `tabular-nums`).
   - `DYNAMICISM`: numeric score (`getDynamicismColor(score, mode)` emerald `>= 50` / caution orange `< 50`; `"—"` if `null`).
3. **Prominent PR Spotlight Card (`FR-LOG-005`, `DES-002` Option B2 Skia)**:
   - Rendered **only when `earnedPrs.length >= 1`**; sessions with `0` PRs omit the card cleanly with zero empty celebratory chrome.
   - `bg.surface` container with **`1.5px` `colors.accent.primary` border** (`borderWidth.focus`, `radius.card`), `testID="summary-pr-spotlight"`.
   - Top banner hosts **`PrCelebration` (`variant="spotlight"`)** Skia Trophy Stamp + B1 Particle Burst playing once on mount (tap trophy icon to replay; static crisp Trophy emblem under OS `Reduce Motion`), header text `<N> NEW PERSONAL RECORD(S)` (`microLabel`, `text.primary`), and invokes `triggerSummaryPrHaptic(earnedPrs.length)` once on mount.
   - Lists every winning PR row (`testID="summary-pr-row-<index>"`): `48×48` `ExerciseMediaFrame` thumbnail, exercise name (`text.primary`), right-aligned winning set (`65 lb × 10` / converted via `kgToLb` in `tabular-nums`, `accent.primary`) above concise delta badge (`+5 lb PR`, `+2.5 kg PR`, or `New Best e1RM`).
   - Announcement fires once per mount: `"Workout complete. <N> new personal record(s) earned."`
4. **Primary `Done` CTA**:
   - Full-width stark white/obsidian pill (`PrimaryButton label="Done"`, `cta.primaryBg` / `cta.primaryText` — **never** solid emerald, **never** gated behind animation completion) routing via `router.replace('/(tabs)')`.
5. **`RECENT HISTORY` Section**:
   - Uppercase `microLabel` header: `RECENT HISTORY`.
   - Compact monochrome list of the last `3–5` completed sessions (excluding or clearly distinguishing current session per `06-summary-history.png`): routine name, short date, duration, volume, optional `Shuffled` pill, right-aligned Dynamicism score (`getDynamicismColor`) + `DYN`. Tapping a row navigates to `/history/[id]`.

---

## 9. Accessibility & Test Hook Summary (`NFR-A11Y-001`–`004`)

| Control / Element | `testID` | Role & Live-Region / Behavior |
| --- | --- | --- |
| Set completion checkbox | `set-check-<sessionExerciseId>-<setIndex>` | `checkbox` / `button`, `>= 44×44 pt` / `>= 48×48 dp` via `hitSlop`, `accessibilityState.checked` |
| Track A inline PR badge | `set-pr-badge-<sessionExerciseId>-<setIndex>` | `accessibilityLiveRegion="polite"` (deduplicated once per `triggerKey`), `maxFontSizeMultiplier={1.5}` |
| `+ Add Set` / `+ Add Exercise` | `add-set-<sessionExerciseId>` / `add-exercise-btn` | `button`, `>= 48 dp` min height |
| Sticky dock rest pills | `rest-minus-15` / `rest-plus-15` / `rest-skip` | `button`, `>= 44×44 pt` / `>= 48×48 dp` |
| Sticky dock `PAUSE` / `FINISH` | `workout-pause-btn` / `workout-finish-btn` | `button`, `>= 48 dp` min height |
| Track B PR Spotlight Card | `summary-pr-spotlight` | Deduplicated mount announcement once per session summary |
| Track B PR Row | `summary-pr-row-<index>` | Wraps cleanly at `150%` font scale without clipping `tabular-nums` |
| Summary `Done` pill | `summary-done-btn` | `button`, always immediately enabled |
