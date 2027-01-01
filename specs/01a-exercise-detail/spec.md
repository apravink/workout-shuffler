# Specification: Streamlined Exercise Detail View (`01a-exercise-detail`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec ID** | `01a-exercise-detail` |
| **Phase** | `P1` Fast-Follow Feature Module |
| **Status** | In Implementation |
| **Authoring Date** | `2027-01-01` |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.6.0`) |
| **Architecture ADR** | [`docs/architecture/ADR-002-exercise-catalog-media-pipeline.md`](../../docs/architecture/ADR-002-exercise-catalog-media-pipeline.md) (`ADR-002`) |
| **Upstream Specs** | [`specs/00-foundation-platform/spec.md`](../00-foundation-platform/spec.md) (`00-foundation-platform`) · [`specs/01-exercise-library/spec.md`](../01-exercise-library/spec.md) (`01-exercise-library`) |
| **Design Kit & Completed Asset Gates** | [`docs/design/design-spec.md`](../../docs/design/design-spec.md) · [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` Theme Kit `v1.2.0`, `exerciseMuscleHighlight` role) · `DES-003` (**COMPLETE**) · `DES-004` (**COMPLETE**) |
| **Covered Requirements** | `FR-LIB-004`, `FR-DYN-006` (exercise e1RM trend) *(plus supporting `NFR-PERF-004`, `NFR-REL-001`, `NFR-SAFE-002`, `NFR-A11Y-001`–`004`, `NFR-PLAT-001`–`004`)* |
| **Verification Layers** | Unit tests (Vitest), CI gates (`pnpm run ci`), Playwright Web E2E, Dark/Light visual QC |

### Reused Wave A & `P0` Foundations

- **`assets/exercises/` & `src/data/svgFrames.ts`**: Uses the `97 / 97` pure-SVG catalog (`287` transparent `512×512` SVGs, `0` WebPs) with `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight">` rendered beneath `<g id="silhouette" fill="currentColor">`, resolved at runtime via `getSvgFrameXml` and `resolveSvgFrameColors`.
- **Repository & Store Layer**: Reads exercises via `data.exercises.getById(exerciseId)` and `data.exercises.listAll()`, completed sessions via `data.sessions.listCompleted({ exerciseId })` (re-fetched when `useHistoryStore((s) => s.completedSessions)` updates), and unit / bodyweight preferences (`unitSystem`, `referenceBodyweightKg`) from `usePreferencesStore`.
- **Domain Helpers**: Uses `buildExerciseTrendSeries` (`src/domain/exerciseTrends.ts`) and `computeExercisePersonalBest` (`src/domain/exerciseHistory.ts`).
- **Design Tokens**: Consumes typed theme tokens from `useTheme()` (`src/theme/`) aligned with `docs/design/tokens.json` (`v1.2.0`), zero raw color literals.

---

## 2. Scope, Streamlined Minimalism & Non-Goals

### In Scope (`FR-LIB-004`, `FR-DYN-006` Streamlined Layout)

Selecting any exercise from supported screens or inline catalog modals opens a streamlined detail view containing **only four elements**:

1. **Header**: Back navigation button + exercise name (`screenTitle`).
2. **Clean Auto-Playing SVG Stage**: Centered square stage auto-cycling bundled `2–3` SVG frames every `900 ms` with tap/swipe stepping and OS `Reduce Motion` compliance. **Zero** frame counter (`FRAME X / Y`), **zero** `Play`/`Pause` button, and **zero** thumbnail preview strip.
3. **`1RM OVER TIME` Graph**: Single-metric `ProgressTrendChart` (no segmented tabs) rendered directly **above** Personal Best whenever at least `1` completed rep-based session yields a positive Epley e1RM. Values convert from canonical `kg` to the active `unitSystem` (`lb` rounded to `1`, `kg` rounded to `0.1`). Surgical Emerald dots highlight shuffle transition points only.
4. **Single `PERSONAL BEST` Card**: One 2-column divided monochrome card displaying **`EST. 1RM`** (with subtle source caption `from <weight> <unit> × <reps>` or `from BW × <reps>`) on the left and **`DAYS SINCE`** on the right, or the exact empty-state copy **`"No workouts logged yet"`** when no positive e1RM exists.

### Explicit Non-Goals & Prohibited Elements

The detail view **MUST NOT** render or introduce:

- Tag walls (no muscle, movement-pattern, equipment, mechanics, or laterality chips/badges).
- Form cues, setup notes, tempo guidance, or instructional prose essays.
- Exercise exclusion, ban, or joint-stress toggles.
- Frame counters, playback controls, or thumbnail preview strips.
- Multi-card session-by-session history logs (full session logs live in the History tab).
- Substitution recommendations, shuffle previews, or quick-swap controls (`FR-SHF-008`, `P2`).
- Custom exercise creation or editing (`FR-LIB-003`, `P2`).

*Not-Found Handling*: Navigating to an unknown `exerciseId` displays a clean Back header and monochrome card reading `"Exercise not found"` without crashing.

---

## 3. File Layout

```text
workout-shuffler/
├── specs/01a-exercise-detail/
│   └── spec.md                                   # This specification
├── src/
│   ├── domain/
│   │   ├── exerciseHistory.ts                    # Pure-TS history helpers + computeExercisePersonalBest
│   │   ├── exerciseTrends.ts                     # Pure-TS trend series & peak-preserving downsampler
│   │   ├── index.ts                              # Re-exports domain modules
│   │   └── __tests__/
│   │       └── exerciseHistory.test.ts           # Layer 1 unit tests
│   └── ui/
│       ├── ExerciseMediaFrame.tsx                # Optional interactive?: boolean (default true)
│       ├── ProgressTrendChart.tsx                # Shared monochrome B1 trend chart
│       ├── ExerciseDetailView.tsx                # Shared streamlined detail component
│       └── index.ts                              # Barrel exports
└── app/
    └── exercises/
        └── [id].tsx                              # Expo Router detail route
```

Entry-point wiring updates live in the existing screen modules listed in Section 8.

---

## 4. Pure-TS Domain Helper Contract (`src/domain/exerciseHistory.ts`)

Pure TypeScript module with **zero** React, React Native, Expo, Node built-in, `src/data/*`, `src/theme/*`, or `src/ui/*` imports (`NFR-PLAT-002`) and **zero** `Math.random()` / `Date.now()` calls (`NFR-SAFE-002`). Existing `buildExerciseHistory` and `formatExerciseHistorySet` remain untouched and exported.

### 4.1 `ExercisePersonalBest` & `computeExercisePersonalBest`

```ts
export interface ExercisePersonalBest {
  readonly bestE1rmKg: number;
  readonly sourceWeightKg: number;
  readonly sourceReps: number;
  readonly achievedAt: string;
  readonly daysSince: number;
  readonly isBodyweightOnly: boolean;
}

export function computeExercisePersonalBest(
  exerciseId: string,
  sessions: readonly WorkoutSession[],
  nowIso: string,
  exercise?: Exercise,
  bodyweightKg?: number,
): ExercisePersonalBest | null;
```

Behavior:

- Filters strictly to `session.status === 'completed'` and completed sets (`set.completed === true && Number.isFinite(set.reps) && set.reps >= 1`) matching `exerciseId`.
- Returns `null` for non-rep exercises (`exercise?.equivalenceFactors.loggingUnit === 'seconds' || 'meters'`).
- Computes `rawEffectiveWeightKg = set.weightKg > 0 ? set.weightKg : (exercise ? computeEffectiveMassKg(exercise, set, bodyweightKg) : 0)`, doubling for unilateral single-side sets (`exercise?.laterality === 'unilateral' && (set.side ?? 'both') !== 'both'`) for bilateral e1RM consistency.
- Evaluates `e1rmKg = effectiveWeightKg > 0 ? estimateDynamicismE1rm(effectiveWeightKg, set.reps, 'reps') : null`.
- Tracks `isBodyweightOnly = set.weightKg <= 0` for the winning set (with `sourceWeightKg = 0` when bodyweight-only).
- Selects the highest `e1rmKg`, tie-breaking by highest `sourceWeightKg`, highest `reps`, and newest `performedAt = session.completedAt ?? session.startedAt` (strict UTF-16 comparison).
- Computes `daysSince = Number.isFinite(nowMs) && Number.isFinite(achievedMs) ? Math.max(0, Math.floor((nowMs - achievedMs) / 86_400_000)) : 0`.
- Returns `null` when no valid positive `e1rmKg` set exists.

---

## 5. `ExerciseMediaFrame` Extension (`src/ui/ExerciseMediaFrame.tsx`)

`ExerciseMediaFrameProps` supports `readonly interactive?: boolean` (default `true`). When `interactive === false`, the component renders the non-interactive `<View>` branch even when `frameCount > 1`, preventing nested `<Pressable>` capture conflicts inside tappable card headers.

---

## 6. Shared Component Contract (`src/ui/ExerciseDetailView.tsx`)

Exported from `src/ui/ExerciseDetailView.tsx` and re-exported from `src/ui/index.ts`.

### 6.1 Props

```ts
export interface ExerciseDetailViewProps {
  readonly exerciseId: string;
  readonly onBack: () => void;
}
```

### 6.2 Data Loading & Reactivity

- Loads exercise definition via `data.exercises.getById(exerciseId)` and catalog lookup map via `data.exercises.listAll()` (for `buildExerciseTrendSeries`).
- Loads completed sessions via `data.sessions.listCompleted({ exerciseId })`, re-running whenever `useHistoryStore((s) => s.completedSessions)` changes.
- Reads `unitSystem` and `referenceBodyweightKg` (default `REF_BODYWEIGHT_KG`) from `usePreferencesStore`.
- Reads active palette, spacing, radii, typography, and accessibility constants from `useTheme()`.
- Guards all async effects with mounted flags and cleans up intervals and `AccessibilityInfo` subscriptions on unmount.

### 6.3 Layout & Interaction Behavior

1. **Top Header**:
   - Back chevron button (`testID="exercise-detail-back"`, `>= 48×48 dp`, `accessibilityRole="button"`, `accessibilityLabel="Go back"`).
   - Exercise name (`testID="exercise-detail-name"`, `accessibilityRole="header"`, `screenTitle`, `maxFontSizeMultiplier={accessibility.maxFontScaleSupport}`).
2. **Illustration Stage (`SurfaceCard`, `testID="exercise-detail-media-card"`)**:
   - Centered responsive square stage: `stageSize = Math.min(Math.max(200, windowWidth - 64), 280)`, `aspectRatio: 1`, `bg.surfaceElevated`, `borderWidth.hairline`, `colors.border.hairline`, `radius.card`.
   - Renders the active SVG frame via `getSvgFrameXml(currentFrame.uri)` and `resolveSvgFrameColors(rawXml, colors.text.primary, colors.accent.primary)` inside `<SvgXml>` (monochrome dumbbell `<Svg>` fallback if XML is unavailable).
   - **Auto-Cycle & OS `Reduce Motion` (`NFR-A11Y-004`)**: Cycles every `900 ms` when `!osReduceMotion && sortedFrames.length > 1`. Honors `AccessibilityInfo.isReduceMotionEnabled()` and `reduceMotionChanged`.
   - **Tap & Swipe Stepping**: Tapping or horizontally swiping (`PanResponder`, `Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy) * 1.5`) immediately advances/retreats the active frame while keeping auto-cycle active (resetting the interval timer so the stage never dead-ends without a Play button).
   - **Removed chrome**: No `FRAME X / Y` counter, no `Play`/`Pause` pill, and no bottom frame thumbnail strip.
3. **`1RM OVER TIME` Chart (`testID="exercise-detail-1rm-chart"`)**:
   - Rendered directly **above** Personal Best whenever `!sessionsLoading && e1rmPoints.length >= 1`.
   - Single-metric `<ProgressTrendChart title="1RM OVER TIME" />` (tabs omitted automatically when `metrics.length === 1`), converting `bestE1rmKg` to active `unitSystem` (`lb` rounded to nearest `1`, `kg` rounded to nearest `0.1`).
   - Monochrome line and axes (`tabular-nums`), Surgical Emerald dots strictly on shuffle transitions (with a monochrome `"Shuffled"` legend when present).
4. **`PERSONAL BEST` Section (`testID="exercise-detail-history-section"`)**:
   - Tracked uppercase section header: `PERSONAL BEST` (`microLabel`, `colors.text.muted`).
   - Loading state: subtle `<ActivityIndicator color={colors.text.primary} />`.
   - Empty state (`personalBest === null`): `<SurfaceCard testID="exercise-detail-empty-history">` containing centered exact copy **`"No workouts logged yet"`**.
   - Populated state: single 2-column divided `<SurfaceCard testID="exercise-detail-pr-card">`:
     - Left column: `EST. 1RM` microLabel + bold `screenTitle` `tabular-nums` value (`testID="exercise-detail-pr-1rm"`) + subtle caption (`from <weight> <unit> × <reps>` or `from BW × <reps>`).
     - Vertical `1px` `colors.border.hairline` divider.
     - Right column: `DAYS SINCE` microLabel + bold `screenTitle` `tabular-nums` value (`testID="exercise-detail-pr-days"`, e.g. `0 days`, `1 day`, `14 days`).
5. **Not-Found State (`testID="exercise-detail-not-found"`)**:
   - Clean Back header + monochrome card reading `"Exercise not found"`.

---

## 7. Route Contract (`app/exercises/[id].tsx`)

- Extracts `id` via `useLocalSearchParams<{ id?: string | string[] }>()`, normalizing array values to the first string element (empty string fallback if missing).
- Renders `<SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: theme.colors.bg.canvas }}>` wrapping `<ExerciseDetailView exerciseId={normalizedId} onBack={...} />`.
- `onBack` executes `router.canGoBack() ? router.back() : router.replace('/(tabs)/routines')`.

---

## 8. Entry Points & Navigation Wiring

| Source Screen / Context | Presentation | `testID` Pattern |
| --- | --- | --- |
| Routine Editor (`app/routines/[id].tsx`) — slot header | Route `/exercises/[id]` | `` `routine-slot-detail-${index}` `` |
| Routine Editor — inline catalog picker modal | Inline `ExerciseDetailView` | `` `catalog-exercise-info-${id}` `` |
| Shuffle Diff Preview (`app/shuffle/[routineId].tsx`) | Route `/exercises/[id]` | `` `shuffle-diff-detail-${index}` `` |
| Active Workout (`app/workout/active.tsx`) — exercise header | Route `/exercises/[id]` | `` `active-exercise-detail-${id}` `` |
| Active Workout — inline `+ Add Exercise` modal | Inline `ExerciseDetailView` | `` `add-exercise-info-${id}` `` |
| History Detail (`app/history/[sessionId].tsx`) | Route `/exercises/[id]` | `` `history-exercise-detail-${index}` `` |
| Completion Summary (`app/workout/summary/[sessionId].tsx`) — PR rows | Route `/exercises/[id]` | `` `summary-pr-row-${index}` `` |

---

## 9. B1 Design System Guardrails & `testID` Registry

### 9.1 B1 — Stealth + Surgical Emerald (`DES-001` Theme Kit `v1.2.0`)

- **Zero raw color literals**: All colors come strictly from `useTheme()` tokens (`#hex`, `rgb()`, `rgba()`, `hsl()` forbidden by ESLint).
- **95/5 Monochrome Rule (`<= 10%` chromatic coverage)**:
  - Header, back icon, card chrome, chart line/axes, `PERSONAL BEST` values/captions, and empty state stay **100% monochrome**.
  - **Surgical Emerald (`colors.accent.primary`: `#22C55E` Dark / `#147538` Light)** appears **strictly** inside `<g id="primary-muscle-highlight">` of bundled exercise SVGs (`exerciseMuscleHighlight`) and on shuffle transition dots in `ProgressTrendChart`.
- **Tabular Numerals**: `fontVariant: ['tabular-nums']` is mandatory on chart readouts/axes, `EST. 1RM`, source caption, and `DAYS SINCE`.
- **Touch Targets (`NFR-A11Y-001`)**: Back button meets `>= 44×44 pt` (iOS) / `>= 48×48 dp` (Android).
- **Dynamic Type (`NFR-A11Y-004`)**: All `<Text>` elements apply `maxFontSizeMultiplier={accessibility.maxFontScaleSupport}` (`1.5`) without clipping.
- **WCAG 2.1 AA Contrast (`NFR-A11Y-002`)**: Verified across both Dark (default) and Light themes.

### 9.2 Complete `testID` Registry

| `testID` | Element | Role / Notes |
| --- | --- | --- |
| `exercise-detail-back` | Back chevron `<Pressable>` | `accessibilityRole="button"`, `accessibilityLabel="Go back"` |
| `exercise-detail-name` | Exercise title `<Text>` | `accessibilityRole="header"` |
| `exercise-detail-media-card` | Stage `<SurfaceCard>` | Clean container housing centered SVG stage only |
| `exercise-detail-stage` | Square SVG stage (`<Pressable>` / `<View>`) | Tap or swipe to step when `frames.length > 1` |
| `exercise-detail-1rm-chart` | `1RM OVER TIME` `<ProgressTrendChart>` | Rendered above Personal Best when `e1rmPoints.length >= 1` |
| `exercise-detail-history-section` | `PERSONAL BEST` section container | Houses header + loading, empty, or PR card |
| `exercise-detail-pr-card` | 2-column divided `<SurfaceCard>` | Rendered when `personalBest !== null` |
| `exercise-detail-pr-1rm` | `EST. 1RM` numeral `<Text>` | `screenTitle`, `tabular-nums`, active unit system |
| `exercise-detail-pr-days` | `DAYS SINCE` numeral `<Text>` | `screenTitle`, `tabular-nums`, singular/plural day label |
| `exercise-detail-empty-history` | Empty state `<SurfaceCard>` | Contains exact copy `"No workouts logged yet"` |
| `exercise-detail-not-found` | Unknown exercise fallback state | Clean Back header + `"Exercise not found"` card |

---

## 10. Verification Layers & Exit Gate

1. **Layer 1 — Unit Tests (`src/domain/__tests__/exerciseHistory.test.ts`)**:
   - Existing `buildExerciseHistory` and `formatExerciseHistorySet` tests remain green.
   - `computeExercisePersonalBest` tests cover highest Epley 1RM across sessions, tie-breaking (`sourceWeightKg` → `reps` → newest `performedAt`), unilateral single-side doubling, bodyweight-only calculation, `daysSince` calculation & clamping, and empty / non-rep `null` returns.
2. **CI Gate (`pnpm run ci`)**:
   - `typecheck`, `lint`, `format:check`, `test`, `check:assets`, and `eval` must all exit `0`.
3. **Playwright Web E2E**:
   - Verify streamlined Exercise Detail renders clean auto-playing stage (no counter/play-pause/thumbnails), `1RM OVER TIME` chart above `PERSONAL BEST` (`EST. 1RM` + `DAYS SINCE`), `"No workouts logged yet"` empty state when unlogged, unknown `id` fallback, and Back navigation.
4. **Visual QC**:
   - Inspect Dark (default) and Light mode screenshots confirming B1 95/5 monochrome discipline, readable `tabular-nums`, and clean `150%` Dynamic Type wrapping.
