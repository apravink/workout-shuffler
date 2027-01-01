# Specification: Dynamicism Freshness, Low-Dynamicism Badges, Trends & Bodyweight Onboarding (`05b-dynamicism-freshness-trends`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec ID** | `05b-dynamicism-freshness-trends` |
| **Phase** | `P1` Fast-Follow Feature Module |
| **Status** | In Implementation |
| **Authoring Date** | `2027-01-01` |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.6.0`) |
| **Research & Architecture ADRs** | [`docs/research/dynamicism-metric-design.md`](../../docs/research/dynamicism-metric-design.md) (`RES-003 §3.2–§4.4`) · [`docs/architecture/ADR-003-dynamicism-engine-and-prng.md`](../../docs/architecture/ADR-003-dynamicism-engine-and-prng.md) (`ADR-003`) · [`docs/architecture/ADR-001-platform-navigation-storage-backend-seam.md`](../../docs/architecture/ADR-001-platform-navigation-storage-backend-seam.md) (`ADR-001`) |
| **Upstream Specs** | [`specs/00-foundation-platform/spec.md`](../00-foundation-platform/spec.md) (`00-foundation-platform`) · [`specs/01a-exercise-detail/spec.md`](../01a-exercise-detail/spec.md) (`01a-exercise-detail`) · [`specs/02-onboarding-preferences/spec.md`](../02-onboarding-preferences/spec.md) (`02-onboarding-preferences`) · [`specs/05-dashboard-dynamicism/spec.md`](../05-dashboard-dynamicism/spec.md) (`05-dashboard-dynamicism`) |
| **Design Kit & Completed Asset Gates** | [`docs/design/design-spec.md`](../../docs/design/design-spec.md) · [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` Theme Kit `v1.2.0`) · `DES-003` (**COMPLETE**) · `DES-004` (**COMPLETE**) |
| **Covered Requirements** | `FR-DYN-003`, `FR-DYN-004`, `FR-DYN-006`, `FR-PRF-001` (`OD-05` `P1` Bodyweight onboarding), `FR-SHF-005` (`swapPriorityWeight` consumer handoff) *(plus supporting `EVAL-DYN-001`, `NFR-SAFE-002`, `NFR-A11Y-001`–`004`, `NFR-PLAT-001`–`004`)* |
| **Verification Layers** | Unit tests (Vitest), Property tests (`fast-check`), `EVAL-DYN-001` `P1` eval gate, CI gates (`pnpm run ci`), Playwright Web E2E, Dark/Light visual QC |

### Reused Wave A & `P0` Foundations

- **Dynamicism `P0` Math (`src/domain/dynamicism/equivalence.ts`, `scoring.ts`)**: Reuses `clamp`, `computeMuscleOverlap`, `computeEffectiveMassKg`, `computeExerciseRawVolumeKg`, `scoreFromEffortRatio`, `round2`, `toScoreBps`, and `REF_BODYWEIGHT_KG = 75.0`.
- **e1RM & Unit Helpers (`src/domain/e1rm.ts`, `src/domain/units.ts`)**: Reuses `estimateDynamicismE1rm` (excluding `loggingUnit !== 'reps'`), `kgToLb`, `lbToKg`, and `roundDisplayWeight` for lossless `kg` / `lb` display conversion (`FR-DAT-002`).
- **Async Service & Store Layer (`src/data/services.ts`, `src/data/LocalDynamicismService.ts`, `src/store/useHistoryStore.ts`, `src/store/usePreferencesStore.ts`)**: Keeps all persistence and scoring behind async transport-agnostic contracts (`NFR-PLAT-004`) with zero SQLite imports in UI or stores.
- **Design Tokens (`src/theme/`)**: Consumes typed theme tokens via `useTheme()` aligned with `docs/design/tokens.json` (`v1.2.0`), zero raw color literals.

---

## 2. Scope & Non-Goals

### In Scope

1. **History-Aware Freshness & Stagnation Tracking (`FR-DYN-003`, `RES-003 §3.2`)**: Adds a pure-TypeScript polynomial `smoothstep` adjustment layer over `P0` effort score `E_score`, producing `D_P1 ∈ [0, 100]`, `freshnessBand` (`'high' | 'normal' | 'low'`), `lowBandReason` (`'stagnation' | 'low_effort' | 'regression' | null`), and continuous `swapPriorityWeight ∈ [0.70, 2.00]` for `ShuffleService` (`FR-SHF-005`).
2. **Actionable Low-Dynamicism Badges (`FR-DYN-004`)**: Renders a neutral monochrome `LowDynamicismBadge` pill using approved understated, non-judgmental copy with a 1-tap Shuffle CTA on Dashboard routine cards, Routines cards, and Workout Completion Summary when `freshnessBand === 'low'`.
3. **Exercise & Routine Progress Trends (`FR-DYN-006`)**: Renders a responsive SVG `ProgressTrendChart` (`Dynamicism`, `Best e1RM`, `Volume` toggle) when `>= 2` completed sessions exist, with monochrome lines/axes, `tabular-nums`, and Surgical Emerald dots strictly on shuffle transition points.
4. **Skippable Bodyweight Onboarding (`FR-PRF-001`, `OD-05`)**: Expands `app/onboarding.tsx` from 2 steps to 3 steps by inserting a skippable **Step 2 / 3 Bodyweight** screen defaulting silently to `REF_BODYWEIGHT_KG` (`75.0 kg`) when skipped.

### Explicit Non-Goals & Guardrails

- **No standalone plateau detector**: Stagnation detection lives exclusively inside Dynamicism (`FR-DYN-003`).
- **No destructive red on badges**: `LowDynamicismBadge` **MUST NEVER** use `status.destructive`; red is restricted to delete confirmations and struck-off replaced Shuffle Diff names. Numeric Dynamicism `< 50` uses `status.caution` orange (`#F97316` Dark / `#B9430B` Light).
- **Minimalism preservation in Exercise Detail (`01a-exercise-detail`)**: Adding `exercise-detail-trends-card` (`FR-DYN-006`) to `ExerciseDetailView` does **not** permit tag walls, cues, exclusion toggles, or swap controls (`FR-LIB-004`).
- **No retroactive rewrite of pruned rollups (`FR-DAT-004`)**: `RetainedRoutineMetrics` snapshots remain immutable when `P1` freshness scoring is enabled.

---

## 3. File Layout

```text
workout-shuffler/
├── specs/05b-dynamicism-freshness-trends/
│   └── spec.md                                   # This specification
├── src/
│   ├── domain/
│   │   ├── dynamicism/
│   │   │   ├── freshness.ts                      # Pure-TS smoothstep curves, bands & badge copy
│   │   │   ├── scoring.ts                        # enableFreshness flag (default false)
│   │   │   ├── index.ts                          # Re-export ./freshness
│   │   │   └── __tests__/
│   │   │       └── freshness.test.ts             # Layer 1/2 unit + fast-check tests (T1..T8)
│   │   ├── exerciseTrends.ts                     # Pure-TS trend series & peak-preserving downsampler
│   │   ├── index.ts                              # Re-export ./exerciseTrends
│   │   └── __tests__/
│   │       └── exerciseTrends.test.ts            # Trend ordering, units & downsampling tests
│   ├── data/
│   │   ├── services.ts                           # Add enableFreshness?: boolean on SessionDynamicismInput
│   │   └── LocalDynamicismService.ts             # Default enableFreshness: input.enableFreshness ?? true
│   ├── store/
│   │   └── useHistoryStore.ts                    # Pass { enableFreshness: true } on recomputeSessionHistory
│   └── ui/
│       ├── LowDynamicismBadge.tsx                # Neutral monochrome pill + 1-tap Shuffle CTA
│       ├── ProgressTrendChart.tsx                # Monochrome SVG trend line + emerald shuffle dots
│       ├── ExerciseDetailView.tsx                # Embed exercise-detail-trends-card when >= 2 sessions
│       └── index.ts                              # Export LowDynamicismBadge & ProgressTrendChart
├── app/
│   ├── onboarding.tsx                            # Step 1/3 Unit -> Step 2/3 Bodyweight -> Step 3/3 Disclaimer
│   ├── (tabs)/
│   │   ├── index.tsx                             # dashboard-low-dynamicism-badge-${id}
│   │   ├── routines.tsx                          # routine-low-dynamicism-badge-${id}
│   │   └── history.tsx                           # history-trends-card
│   └── workout/
│       └── summary/[sessionId].tsx               # summary-low-dynamicism-badge
└── evals/
    ├── datasets/dynamicism-golden.json           # P1 golden freshness trajectories (DYN-G13..G18+)
    └── run-evals.ts                              # EVAL-DYN-001 P1 Precision/Recall >= 95% gate
```

---

## 4. Pure-TS Domain Contract: Freshness & Stagnation (`src/domain/dynamicism/freshness.ts` & `scoring.ts`)

Pure TypeScript module with **zero** React, React Native, Expo, Node I/O, `Math.random()`, `Date.now()`, or transcendental `Math.exp` / `Math.pow` / `Math.log` calls (`NFR-PLAT-002`, `NFR-SAFE-002`). Uses `clamp` from `./equivalence` with zero circular imports (`scoring.ts` imports from `freshness.ts`, not vice versa).

### 4.1 Polynomial `smoothstep` & Exposure Time (`RES-003 §3.2`)

```ts
function smoothstep(u: number): number {
  const c = clamp(u, 0, 1);
  return c * c * (3 - 2 * c);
}
```

Effective exposure time since the last shuffle (`d_same >= 0`, `n_same >= 0`):

$$\tau_{\text{wk}} = \max\!\left(\frac{\max(0, d_{\text{same}})}{7},\;\; \frac{\max(0, n_{\text{same}})}{2}\right)$$

### 4.2 Exact Adjustment Equations

1. **Neuromuscular Adaptation Grace Bonus `B_fresh ∈ [0, 8.0]`**
   Active **iff** `isShuffledSlot === true && tauWeeks <= 3.0 && sessionsSinceLastShuffle <= 6`:

   $$B_{\text{fresh}} = 8.0 \cdot g_{\text{decay}}(\tau_{\text{wk}}) \cdot g_{\text{effort}}(E_{\text{score}}) \cdot h_{\text{novel}}(a_{\text{pre}}) \cdot \nu_{\text{swap}}(\mu) \cdot c_{\text{churn}}$$

   - `gDecay = tauWeeks <= 1.5 ? 1.0 : 1.0 - smoothstep((tauWeeks - 1.5) / 1.5)` (`C1`-continuous taper reaching `0.00` at `tauWeeks = 3.0`).
   - `gEffort = clamp((effortScore - 40) / 30, 0, 1)` (anti-gaming gate: `0.00` for `E <= 40`, `1.00` for `E >= 70`).
   - `hNovel` from frozen pre-shuffle appearances `a_pre` in the `12` sessions strictly prior to the shuffle event: `a <= 0 -> 1.0`, `1 -> 0.6`, `2 -> 0.25`, `>= 3 -> 0.0`.
   - `nuSwap = clamp((1.0 - clamp(swapMuscleOverlap, 0, 1)) / 0.25, 0, 1)` (full credit when `μ <= 0.75`).
   - `cChurn = consecutiveChurnShuffles >= 3 ? 0.0 : clamp(1.0 - 0.3 * max(0, consecutiveChurnShuffles), 0, 1)`.

2. **Stagnation Penalty `P_stall ∈ [0, 32.0]`** (`4`-week onset → `9`-week low-band crossing → `12`-week saturation)
   Active **iff** `sessionsSinceLastShuffle >= 6 && tauWeeks > 4.0` (hiatus/vacation guard):

   $$P_{\text{stall}} = 32.0 \cdot \text{smoothstep}\!\left(\frac{\tau_{\text{wk}} - 4.0}{12.0 - 4.0}\right) \cdot \text{clamp}\!\left(\frac{0.025 - \Delta p}{0.025},\;\; 0,\;\; 1\right)$$

   Trailing 4-week progress trend `Δp >= +2.5%` yields `P_stall = 0.00` (progressive-overload exemption).

3. **Sustained Regression Penalty `P_reg ∈ [0, 10.0]`**
   Disabled when `isShuffledSlot && tauWeeks <= 2.0`; otherwise active when `progressDelta < -0.02`:

   $$P_{\text{reg}} = \text{clamp}\!\left((-\Delta p - 0.02) \cdot 100,\;\; 0,\;\; 10.0\right)$$

4. **Unified `P1` Dynamicism Score**

   $$D_{P1} = \text{clamp}\!\left(E_{\text{score}} + B_{\text{fresh}} - P_{\text{stall}} - P_{\text{reg}},\;\; 0,\;\; 100\right)$$

   Persisted as `score = round2(rawScore)` and exact integer hundredths `scoreBps = toScoreBps(score)` (`0..10000`).

### 4.3 Freshness Bands, Understated Copy & `swapPriorityWeight` (`FR-DYN-004`, `FR-SHF-005`)

Evaluated against rounded 2-dp `score`:

| Freshness Band | Score Range | `lowBandReason` Rule | `getLowDynamicismBadgeCopy(reason)` | `swapPriorityWeight ∈ [0.70, 2.00]` |
| --- | --- | --- | --- | --- |
| `'high'` | `>= 78.00` | `null` | *(no badge)* | `0.70` if `isShuffledSlot && freshnessBonus > 0`, else `1.00` |
| `'normal'` | `60.00 .. 77.99` | `null` | *(no badge)* | `1.00 + 0.25 * ((78 - score) / 18)` if `tauWeeks >= 6.0`, else `1.00` |
| `'low'` | `< 60.00` | `'stagnation'` if `P_stall >= 12`; else `'low_effort'` if `E_score < 60`; else `'regression'` | `'stagnation'` → `"Steady for a while · Try a shuffle"`<br>`'low_effort'` → `"Lighter than usual"`<br>`'regression'` → `"Slightly off recent pace"` | `1.25 + 0.75 * ((60 - score) / 60)` if `'stagnation'`, else `1.00` |

`swapPriorityWeight` is `C0`-continuous across `normal -> low` (`1.25` from both sides at `D = 60.0`) and monotonically non-decreasing across flat-trend exposure `Weeks 0..14`.

### 4.4 Verified `RES-003 §4.1` Reference Trajectories (`T1`–`T8`)

| ID | Scenario | `E_score` | `B_fresh` | `P_stall` | `P_reg` | `D_P1` | Band | `lowBandReason` | `swapPriorityWeight` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `T1` | 3-month unshuffled stall (`d=84, n=24, Δp=0`) | `80.00` | `0.00` | `32.00` | `0.00` | `48.00` | `'low'` | `'stagnation'` | `1.40` |
| `T2` | 1-wk post-shuffle flat (`d=7, n=2, Δp=0`) | `80.00` | `8.00` | `0.00` | `0.00` | `88.00` | `'high'` | `null` | `0.70` |
| `T3` | 1-wk post-shuffle `-15%` dip (`d=7, n=2`) | `74.29` | `8.00` | `0.00` | `0.00` | `82.29` | `'high'` | `null` | `0.70` |
| `T4` | 3-month unshuffled progressing (`Δp=+3.5%`) | `82.35` | `0.00` | `0.00` | `0.00` | `82.35` | `'high'` | `null` | `1.00` |
| `T5` | Zero-effort shuffle gaming (`R=0.25`) | `20.00` | `0.00` | `0.00` | `0.00` | `20.00` | `'low'` | `'low_effort'` | `1.00` |
| `T6` | `A ↔ B` ping-pong (`a_pre=4`) | `76.42` | `0.00` | `0.00` | `0.00` | `76.42` | `'normal'` | `null` | `1.00` |
| `T7` | Chronic hopper (`consecutiveChurnShuffles=4`) | `74.29` | `0.00` | `0.00` | `0.00` | `74.29` | `'normal'` | `null` | `1.00` |
| `T8` | 90-day hiatus (`d=90, n=2`) | `78.31` | `0.00` | `0.00` | `0.00` | `78.31` | `'high'` | `null` | `1.00` |

*Badge-clear lifecycle*: Completing the first shuffled workout after a 3-month rut transitions immediately from `48.00 ('low')` to `83.60 ('high')`, clearing the badge synchronously (`FR-DYN-004` AC #3).

### 4.5 Exported Types & Functions (`freshness.ts`)

```ts
export interface FreshnessAdjustmentInput {
  readonly effortScore: number;
  readonly daysSinceLastShuffle: number;
  readonly sessionsSinceLastShuffle: number;
  readonly isShuffledSlot: boolean;
  readonly progressDelta: number;
  readonly preShuffleAppearances12: number;
  readonly swapMuscleOverlap: number;
  readonly consecutiveChurnShuffles: number;
}

export interface FreshnessAdjustmentResult {
  readonly score: number;
  readonly scoreBps: number;
  readonly tauWeeks: number;
  readonly freshnessBonus: number;
  readonly stagnationPenalty: number;
  readonly regressionPenalty: number;
  readonly freshnessBand: FreshnessBand;
  readonly lowBandReason: LowBandReason | null;
  readonly swapPriorityWeight: number;
}

export interface RoutineFreshnessSummary {
  readonly score: number | null;
  readonly freshnessBand: FreshnessBand | null;
  readonly lowBandReason: LowBandReason | null;
  readonly sessionsSinceLastShuffle: number;
}

export function computeFreshnessAdjustment(
  input: FreshnessAdjustmentInput,
): FreshnessAdjustmentResult;
export function getLowDynamicismBadgeCopy(reason: LowBandReason): string;
export function computeExerciseFreshnessSignals(
  routine: Routine,
  completedSessions: readonly WorkoutSession[],
  exercisesById: Readonly<Record<string, Exercise>>,
  nowIso: string,
  bodyweightKg?: number,
): readonly DynamicismRecord[];
export function computeRoutineFreshnessSummary(
  routine: Routine,
  completedSessions: readonly WorkoutSession[],
  exercisesById: Readonly<Record<string, Exercise>>,
  nowIso: string,
  bodyweightKg?: number,
): RoutineFreshnessSummary;
```

- `computeExerciseFreshnessSignals` emits one `scope: 'exercise'` `DynamicismRecord` per unique exercise in `routine.items` (`id: \`fresh-${routine.id}-${item.exerciseId}\``, `targetId: item.exerciseId`), defaulting cold-start exercises to `effortScore = 80`, `freshnessBand = 'high'`, and `swapPriorityWeight = 1.0`.
- `computeRoutineFreshnessSummary` filters to `session.sourceRoutineId === routine.id`; returns `{ score: null, freshnessBand: null, lowBandReason: null, sessionsSinceLastShuffle: 0 }` when none exist. When elapsed time up to `nowIso` crosses `sessionsSinceLastShuffle >= 6 && tauWeeks > 4.0`, re-runs `computeFreshnessAdjustment` against the latest session's `effortScore` and trailing `progressDelta`.

### 4.6 `enableFreshness` Feature Flag (`scoring.ts`, `LocalDynamicismService`, `useHistoryStore`)

| Call Site | Default / Value | Behavior |
| --- | --- | --- |
| `scoreSessionDynamicism(input)` | `enableFreshness = false` | Preserves exact `P0` `E_score` for existing `P0` unit/eval tests |
| `recomputeSessionHistory(sessions, exercisesById, bw, options)` | `options?.enableFreshness ?? false` | Forwards flag to `scoreSessionDynamicism` |
| `LocalDynamicismService.computeSessionScore(input)` | `input.enableFreshness ?? true` | Live app sessions store `D_P1`, `freshnessBand`, `lowBandReason`, `swapPriorityWeight` |
| `useHistoryStore` (`recomputeAndPersist`) | `enableFreshness: true` | Historical edits/deletions recompute live freshness deterministically |
| `evals/run-evals.ts` (`EVAL-DYN-001` `P1` suite) | `enableFreshness: true` | Validates `P1` freshness Precision/Recall `>= 95%` |

---

## 5. Pure-TS Domain Contract: Trend Series (`src/domain/exerciseTrends.ts`)

Zero React/Expo/Node I/O imports; re-exported from `src/domain/index.ts`.

```ts
export interface ExerciseTrendPoint {
  readonly sessionId: string;
  readonly performedAt: string;
  readonly bestE1rmKg: number | null;
  readonly totalVolumeKg: number;
  readonly dynamicismScore: number | null;
  readonly isShuffleTransition: boolean;
}

export interface RoutineTrendPoint {
  readonly sessionId: string;
  readonly performedAt: string;
  readonly totalVolumeKg: number;
  readonly dynamicismScore: number | null;
  readonly isShuffleTransition: boolean;
}

export function buildExerciseTrendSeries(
  exerciseId: string,
  sessions: readonly WorkoutSession[],
  exercisesById: Readonly<Record<string, Exercise>>,
  bodyweightKg?: number,
): readonly ExerciseTrendPoint[];

export function buildRoutineTrendSeries(
  sessions: readonly WorkoutSession[],
  routineId?: string | null,
): readonly RoutineTrendPoint[];

export function downsampleTrendPoints<T extends { readonly isShuffleTransition: boolean }>(
  points: readonly T[],
  maxPoints: number,
  valueSelector: (point: T) => number | null,
): readonly T[];
```

- **Ordering**: Strictly chronological **oldest-to-newest** (`performedAt ASC` using `completedAt ?? startedAt`, tie-break `startedAt ASC`, then strict UTF-16 `sessionId ASC`).
- **Exercise metrics**: Filters to `status === 'completed'` with `>= 1` completed set (`reps >= 1` finite). `bestE1rmKg` uses `computeEffectiveMassKg` (doubled when `unilateral` and `side !== 'both'`) + `estimateDynamicismE1rm` (`null` for `loggingUnit !== 'reps'`). `totalVolumeKg` uses `computeExerciseRawVolumeKg`.
- **Shuffle markers**: `isShuffleTransition` is `true` iff `shuffleMetadata?.changes` contains an entry with `changeType === 'swapped' || changeType === 'superset_swap'` (scoped to `proposedExerciseId === exerciseId || originalExerciseId === exerciseId` for exercise series; any matching change for routine series).
- **Downsampling (`100+` sessions)**: Returns `points` unchanged when `points.length <= maxPoints`; returns `[]` when `maxPoints <= 0`. Always preserves index `0`, index `length - 1`, and shuffle transitions (evenly subsampled if transitions alone exceed `maxPoints`), filling remaining slots from evenly spaced buckets picking the extremum deviating most from the bucket mean, strictly in original chronological order with zero duplicates.

---

## 6. UI Components & Route Integration

### 6.1 `LowDynamicismBadge` (`src/ui/LowDynamicismBadge.tsx`)

- Renders strictly when `freshnessBand === 'low'` and `lowBandReason !== null`.
- **Neutral monochrome pill styling** (`bg.surfaceElevated`, `borderWidth.hairline`, `colors.border.strong`, `radius.pill`, `colors.text.secondary` copy) with copy sourced from `getLowDynamicismBadgeCopy(reason)`.
- When tappable (e.g., launching `/shuffle/${routineId}`), provides `>= 48dp` minimum hit area (via `minHeight` or `hitSlop`), `accessibilityRole="button"`, and descriptive `accessibilityLabel`.
- **NEVER** uses `status.destructive` red or solid emerald fill.

### 6.2 `ProgressTrendChart` (`src/ui/ProgressTrendChart.tsx`)

- Rendered **strictly when `points.length >= 2`** (omitted gracefully on `0` or `1` completed sessions).
- Metric selector pills (monochrome active/inactive state): `Dynamicism`, `Best e1RM` *(exercise scope only, omitted when all values are `null`)*, and `Volume` (converted losslessly to active `unitSystem`).
- Renders monochrome SVG polyline (`colors.text.primary`), subtle `1px` `colors.border.hairline` axes/gridlines, `tabular-nums` min/max/latest readout labels (`colors.text.muted` / `colors.text.primary`), and **Surgical Emerald dots (`colors.accent.primary`) strictly on points with `isShuffleTransition === true`** (monochrome neutral dots or line-only elsewhere).
- Handles sparse (`2` points) and dense (`100+` points via `downsampleTrendPoints`) series cleanly across Dark and Light themes without clipping axis labels, respecting `maxFontSizeMultiplier={accessibility.maxFontScaleSupport}` (`1.5`).

### 6.3 Skippable Bodyweight Onboarding (`app/onboarding.tsx`, `FR-PRF-001`, `OD-05`)

Expands onboarding to 3 steps (`Step 1 / 3` → `Step 2 / 3` → `Step 3 / 3`):

1. **Step 1 / 3 — Weight Unit** *(existing)*: Select `lb` or `kg`.
2. **Step 2 / 3 — Bodyweight (Optional)**:
   - Renders `SurfaceCard` (`testID="onboarding-bodyweight-card"`) with a numeric input (`testID="onboarding-bodyweight-input"`, `keyboardType="decimal-pad"`, `tabular-nums`) pre-filled/placeholder showing `REF_BODYWEIGHT_KG` (`75.0 kg` or converted `165.3 lb`).
   - Brief non-judgmental note explaining bodyweight refines Dynamicism for bodyweight and assisted exercises; editable anytime in Settings.
   - Primary CTA `Continue` (`testID="onboarding-bodyweight-continue"`): validates positive finite input (within sane bounds `20..350 kg` equivalent), converts to canonical `kg` if entered in `lb`, stores draft `referenceBodyweightKg`, and advances to Step 3.
   - Secondary `Skip for now` (`testID="onboarding-bodyweight-skip"`): keeps canonical `REF_BODYWEIGHT_KG` (`75.0 kg`) default and advances immediately to Step 3.
3. **Step 3 / 3 — Safety & Non-Medical Disclaimer** *(existing Step 2)*: Persists `unitSystem`, `referenceBodyweightKg` (when provided, else `75.0 kg` default), and `onboardingCompleted: true`.

*Header Skip*: Global top-right `Skip` continues finishing onboarding in 1 tap retaining defaults (`75.0 kg`).

### 6.4 Screen Integration Map

| Screen / Component | Element | Condition | Action / Behavior |
| --- | --- | --- | --- |
| Dashboard (`app/(tabs)/index.tsx`) | `LowDynamicismBadge` | Routine `freshnessBand === 'low'` | Navigates to `/shuffle/${routine.id}` |
| Routines (`app/(tabs)/routines.tsx`) | `LowDynamicismBadge` | Routine `freshnessBand === 'low'` | Navigates to `/shuffle/${routine.id}` |
| Completion Summary (`app/workout/summary/[sessionId].tsx`) | `LowDynamicismBadge` | Completed session `freshnessBand === 'low'` | Navigates to `/shuffle/${sourceRoutineId}` (when routine-backed) |
| History (`app/(tabs)/history.tsx`) | `ProgressTrendChart` card | Filtered/all sessions `>= 2` | Shows `Dynamicism` & `Volume` trends with emerald shuffle markers |
| Exercise Detail (`src/ui/ExerciseDetailView.tsx`) | `ProgressTrendChart` card | Exercise entries `>= 2` | Shows `Dynamicism`, `Best e1RM` (if reps-based), & `Volume` trends |

---

## 7. B1 Design System Guardrails & `testID` Registry

### 7.1 B1 — Stealth + Surgical Emerald (`DES-001` Theme Kit `v1.2.0`)

- **Zero raw color literals**: Strict `useTheme()` token consumption (`#hex`, `rgb()`, `rgba()`, `hsl()` forbidden).
- **95/5 Monochrome Rule (`<= 10%` chromatic coverage)**:
  - `LowDynamicismBadge`, chart lines, axes, gridlines, metric toggle chips, and Bodyweight onboarding card/inputs remain **100% monochrome**.
  - **Surgical Emerald (`colors.accent.primary`: `#22C55E` Dark / `#147538` Light)** is limited to existing `DES-001` roles (`dynamicismMetric >= 50`, `progressFill`, `shuffleButtonBorder`, `exerciseMuscleHighlight`) plus compact chart dots marking **shuffle transitions only** (`shuffleSwappedMarker` semantics).
  - **Caution Orange (`colors.status.caution`: `#F97316` Dark / `#B9430B` Light)** applies **strictly** to numeric Dynamicism scores `< 50`.
  - **Destructive Red (`colors.status.destructive`)** is **never** used in this module.
- **Tabular Numerals**: Mandatory `fontVariant: ['tabular-nums']` on step indicator, bodyweight input, badge-adjacent scores, and all chart values/axes.
- **Touch Targets (`NFR-A11Y-001`) & Dynamic Type (`NFR-A11Y-004`)**: All interactive controls `>= 44×44 pt` / `>= 48×48 dp`; `<Text>` nodes apply `maxFontSizeMultiplier={accessibility.maxFontScaleSupport}` (`1.5`).

### 7.2 Theme Token Bindings

| Visual Element | Token Path | Dark | Light |
| --- | --- | --- | --- |
| `LowDynamicismBadge` pill fill | `colors.bg.surfaceElevated` | `#181B21` | `#ECEFF4` |
| `LowDynamicismBadge` pill border | `colors.border.strong` | `#343A44` | `#B8C1CE` |
| `LowDynamicismBadge` copy | `colors.text.secondary` | `#C5CBD3` | `#3F4756` |
| Dynamicism numeral (`>= 50` / `< 50`) | `colors.accent.primary` / `colors.status.caution` | `#22C55E` / `#F97316` | `#147538` / `#B9430B` |
| Trend line & active metric chip | `colors.text.primary` | `#FFFFFF` | `#0B0D11` |
| Trend axes / grid / dividers | `colors.border.hairline` | `#23272E` | `#DCE1E8` |
| Trend axis & caption labels | `colors.text.muted` | `#8A93A2` | `#596373` |
| Shuffle transition dot on chart | `colors.accent.primary` | `#22C55E` | `#147538` |
| Bodyweight card / input surface | `colors.bg.surface` / `colors.bg.surfaceElevated` | `#111317` / `#181B21` | `#F5F7FA` / `#ECEFF4` |

### 7.3 Complete `testID` Registry

| `testID` | Element | Screen / Component |
| --- | --- | --- |
| `onboarding-bodyweight-card` | Step 2/3 Bodyweight `<SurfaceCard>` | `app/onboarding.tsx` |
| `onboarding-bodyweight-input` | Numeric bodyweight `<TextInput>` | `app/onboarding.tsx` |
| `onboarding-bodyweight-continue` | `Continue` `<PrimaryButton>` | `app/onboarding.tsx` |
| `onboarding-bodyweight-skip` | `Skip for now` `<SecondaryButton>` / `<Pressable>` | `app/onboarding.tsx` |
| `` `dashboard-low-dynamicism-badge-${id}` `` | `LowDynamicismBadge` on routine card | `app/(tabs)/index.tsx` |
| `` `routine-low-dynamicism-badge-${id}` `` | `LowDynamicismBadge` on routine card | `app/(tabs)/routines.tsx` |
| `summary-low-dynamicism-badge` | `LowDynamicismBadge` on session summary | `app/workout/summary/[sessionId].tsx` |
| `history-trends-card` | `ProgressTrendChart` wrapper card | `app/(tabs)/history.tsx` |
| `exercise-detail-trends-card` | `ProgressTrendChart` wrapper card | `src/ui/ExerciseDetailView.tsx` |

---

## 8. Verification Layers & Exit Gate

1. **Layer 1 — Unit Tests**:
   - `src/domain/dynamicism/__tests__/freshness.test.ts`: Exact `T1`–`T8` outputs from `RES-003 §4.1`, 18-week rut-to-shuffle immediate badge clearing (`48.00 low -> 83.60 high`), `scoreSessionDynamicism` `enableFreshness: true` vs. default `false` compatibility, and `getLowDynamicismBadgeCopy` exact copy strings.
   - `src/domain/__tests__/exerciseTrends.test.ts`: Chronological oldest-to-newest sorting, `isShuffleTransition` tagging, `loggingUnit !== 'reps'` yielding `bestE1rmKg = null`, routine filtering, and `120`-session downsampling preserving first/last/shuffle transitions/peaks.
2. **Layer 2 — Property Tests (`fast-check`)**:
   - Monotonic non-decreasing `swapPriorityWeight` across flat-trend exposure `Weeks 0..14`.
   - Boundedness (`0 <= score <= 100`, integer `scoreBps`, zero `NaN`/`Infinity`) and determinism (`NFR-SAFE-002`).
3. **Layer 3 — `EVAL-DYN-001` `P1` Gate (`evals/run-evals.ts`)**:
   - Evaluates `P1` freshness golden trajectories (`DYN-G13`–`DYN-G18` + expanded fixtures) with `enableFreshness: true`, enforcing **Precision `>= 95%` AND Recall `>= 95%`** as a hard CI blocker.
4. **CI Gate (`pnpm run ci`)**:
   - `typecheck`, `lint`, `format:check`, `test`, `check:assets`, and `eval` must all exit `0`.
5. **Playwright Web E2E & Visual QC**:
   - Verify Step 2/3 Bodyweight onboarding input and 1-tap skip retaining `75.0 kg`.
   - Verify `LowDynamicismBadge` monochrome appearance, understated copy, 1-tap Shuffle navigation, and clearing after completing a shuffled workout.
   - Verify `history-trends-card` and `exercise-detail-trends-card` stay hidden at `< 2` sessions, render cleanly at `2` and `100+` sessions with emerald dots strictly on shuffle transitions, and preserve WCAG 2.1 AA contrast across Dark and Light themes at up to `150%` font scaling.
