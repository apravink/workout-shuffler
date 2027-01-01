# Specification: Simplified Exercise Detail View (`01a-exercise-detail`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec ID** | `01a-exercise-detail` |
| **Phase** | `P1` Fast-Follow Feature Module |
| **Status** | In Implementation |
| **Authoring Date** | `2027-01-01` |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.5.0`) |
| **Architecture ADR** | [`docs/architecture/ADR-002-exercise-catalog-media-pipeline.md`](../../docs/architecture/ADR-002-exercise-catalog-media-pipeline.md) (`ADR-002`) |
| **Upstream Specs** | [`specs/00-foundation-platform/spec.md`](../00-foundation-platform/spec.md) (`00-foundation-platform`) · [`specs/01-exercise-library/spec.md`](../01-exercise-library/spec.md) (`01-exercise-library`) |
| **Design Kit & Completed Asset Gates** | [`docs/design/design-spec.md`](../../docs/design/design-spec.md) · [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` Theme Kit `v1.2.0`, `exerciseMuscleHighlight` role) · `DES-003` (**COMPLETE**) · `DES-004` (**COMPLETE**) |
| **Covered Requirements** | `FR-LIB-004` *(plus supporting `NFR-PERF-004`, `NFR-REL-001`, `NFR-SAFE-002`, `NFR-A11Y-001`–`004`, `NFR-PLAT-001`–`004`)* |
| **Verification Layers** | Unit tests (Vitest), CI gates (`pnpm run ci`), Playwright Web E2E, Dark/Light visual QC |

### Reused Wave A & `P0` Foundations

- **`assets/exercises/` & `src/data/svgFrames.ts`**: Uses the `97 / 97` pure-SVG catalog (`287` transparent `512×512` SVGs, `0` WebPs) with `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight">` rendered beneath `<g id="silhouette" fill="currentColor">`, resolved at runtime via `getSvgFrameXml` and `resolveSvgFrameColors`.
- **Repository & Store Layer**: Reads exercises through `data.exercises.getById(exerciseId)`, completed sessions through `data.sessions.listCompleted({ exerciseId })`, routine labels from `useRoutineStore` (falling back to `data.routines.listUserRoutines()`), and active unit preference (`kg` / `lb`) from `usePreferencesStore`.
- **Design Tokens**: Consumes typed theme tokens from `useTheme()` (`src/theme/`) aligned with `docs/design/tokens.json` (`v1.2.0`), zero raw color literals.

---

## 2. Scope, Strict Minimalism & Non-Goals

### In Scope (`FR-LIB-004` — Strictly Minimal)

Selecting any exercise from supported screens or inline catalog modals opens a minimal detail view containing **ONLY** three elements:

1. **Header**: Back navigation button + exercise name (`screenTitle`).
2. **Instructional SVG Image Frames**: Interactive square media stage displaying the exercise's bundled `2–3` SVG frames with:
   - Horizontal **swipe** gesture (left = next frame, right = previous frame).
   - **Tap** on stage to advance to the next frame.
   - Clickable **thumbnail selector strip** (`52×52`) to jump directly to any frame.
   - **Play / Pause** auto-cycle toggle (`900 ms` interval), automatically honoring OS `Reduce Motion` (holding frame 1 statically and pausing auto-cycle when enabled).
3. **Personal Workout History**: Chronological **newest-first** list of completed workout sessions containing completed sets for that exercise (session date, optional routine name, and formatted per-set values converted to the active `unitSystem`), or the exact empty-state copy **`"No workouts logged yet"`** when no history exists.

### Explicit Non-Goals & Prohibited Elements (`FR-LIB-004` Guardrail)

The detail view **MUST NOT** render or introduce:

- Tag walls (no muscle, movement-pattern, equipment, mechanics, or laterality chips/badges).
- Form cues, setup notes, tempo guidance, or instructional prose essays.
- Exercise exclusion, ban, or joint-stress toggles.
- Progress trend charts, e1RM graphs, or Dynamicism analytics (tracked separately in `FR-DYN-006`).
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
│   │   ├── exerciseHistory.ts                    # Pure-TS history projection & set formatter
│   │   ├── index.ts                              # Re-export ./exerciseHistory
│   │   └── __tests__/
│   │       └── exerciseHistory.test.ts           # Layer 1 unit tests
│   └── ui/
│       ├── ExerciseMediaFrame.tsx                # Add optional interactive?: boolean (default true)
│       ├── ExerciseDetailView.tsx                # Shared minimal detail component
│       └── index.ts                              # Export ExerciseDetailView & ExerciseDetailViewProps
└── app/
    └── exercises/
        └── [id].tsx                              # Expo Router detail route
```

Entry-point wiring updates live in the existing screen modules listed in Section 8.

---

## 4. Pure-TS Domain Helper Contract (`src/domain/exerciseHistory.ts`)

Pure TypeScript module with **zero** React, React Native, Expo, Node built-in, `src/data/*`, `src/theme/*`, or `src/ui/*` imports (`NFR-PLAT-002`) and **zero** `Math.random()` / `Date.now()` calls (`NFR-SAFE-002`). Re-exported from `src/domain/index.ts`. Reuses `kgToGrams`, `kgToLb`, and `roundDisplayWeight` from `./units` and types from `./types`.

### 4.1 Exported Types

```ts
export interface ExerciseHistorySet {
  readonly id: string;
  readonly displayIndex: number; // 1-based across all completed sets for this exercise in the session
  readonly weightKg: number;
  readonly weightGrams: number;
  readonly reps: number;
  readonly rpe?: number;
  readonly side?: SetSide;
}

export interface ExerciseHistoryEntry {
  readonly sessionId: string;
  readonly performedAt: string; // session.completedAt ?? session.startedAt
  readonly routineName: string | null;
  readonly sets: readonly ExerciseHistorySet[];
}
```

### 4.2 `buildExerciseHistory`

```ts
export function buildExerciseHistory(
  exerciseId: string,
  sessions: readonly WorkoutSession[],
  routinesById?: Readonly<Record<string, Routine>>,
): readonly ExerciseHistoryEntry[];
```

Behavior:

- Filters strictly to `session.status === 'completed'` (excludes `'in_progress'` and `'abandoned'`).
- Collects all `SessionExercise` entries matching `exerciseId` within a session, ordered by `orderIndex ASC`, tie-breaking by strict UTF-16 `id ASC`.
- Extracts only sets with `set.completed === true` ordered by `setIndex ASC`, tie-breaking by strict UTF-16 `id ASC`. Assigns sequential 1-based `displayIndex` (`1..N`) across all matching `SessionExercise` blocks in that session (so duplicate blocks for the same exercise merge cleanly).
- Normalizes `weightGrams = set.weightGrams ?? kgToGrams(set.weightKg)`. Preserves optional `rpe` and `side` only when defined.
- Skips any session yielding `0` completed sets for `exerciseId`.
- Resolves `routineName` safely via `session.sourceRoutineId && routinesById && Object.hasOwn(routinesById, session.sourceRoutineId) ? routinesById[session.sourceRoutineId].name : null` (prototype-key safe).
- Sorts entries deterministically **newest-first** by `performedAt DESC` (`session.completedAt ?? session.startedAt`), tie-breaking by `startedAt DESC`, then `sessionId DESC`, using strict UTF-16 `<` / `>` comparisons (never `localeCompare`, matching `SqliteSessionRepository`).
- Returns `[]` when no matching completed history exists.

### 4.3 `formatExerciseHistorySet`

```ts
export function formatExerciseHistorySet(
  set: Pick<ExerciseHistorySet, 'weightKg' | 'reps' | 'rpe'>,
  unitSystem: UnitSystem,
  loggingUnit?: LoggingUnit,
): string;
```

Formatting rules (`displayWeight = roundDisplayWeight(unitSystem === 'lb' ? kgToLb(set.weightKg) : set.weightKg, 0.1)`, omitting trailing `.0`):

| `loggingUnit` | `weightKg > 0` | `weightKg <= 0` |
| --- | --- | --- |
| `'seconds'` | `` `${displayWeight} ${unitSystem} × ${set.reps}s` `` | `` `${set.reps}s` `` |
| `'meters'` | `` `${displayWeight} ${unitSystem} × ${set.reps}m` `` | `` `${set.reps}m` `` |
| `'reps'` (default) | `` `${displayWeight} ${unitSystem} × ${set.reps}` `` | `` `BW × ${set.reps}` `` |

Appends `` ` · RPE ${set.rpe}` `` whenever `set.rpe !== undefined`.

---

## 5. `ExerciseMediaFrame` Extension (`src/ui/ExerciseMediaFrame.tsx`)

Add one optional prop to `ExerciseMediaFrameProps` (preserving backward compatibility with all existing callers):

```ts
readonly interactive?: boolean; // default: true
```

- Renders the `<Pressable>` tap-to-advance branch only when `canAdvance && interactive`.
- When `interactive === false`, renders the non-interactive `<View>` branch even when `frameCount > 1`, preventing nested `<Pressable>` capture conflicts inside tappable card headers across Routine Editor, Shuffle Diff, Active Workout, and History Detail.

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

- Loads exercise definition via `data.exercises.getById(exerciseId)`.
- Loads completed sessions via `data.sessions.listCompleted({ exerciseId })`, re-running whenever `useHistoryStore((s) => s.completedSessions)` changes so newly completed, edited, or deleted sessions reflect immediately without manual refresh.
- Resolves routine names from `useRoutineStore((s) => s.userRoutines)`, falling back to `data.routines.listUserRoutines()` when the store slice is empty and unhydrated.
- Reads display unit (`kg` / `lb`) from `usePreferencesStore((s) => s.preferences.unitSystem)`.
- Reads active palette, spacing, radii, typography, and accessibility constants from `useTheme()`.
- Guards all async effects with mounted flags and cleans up timers and `AccessibilityInfo` subscriptions on unmount.

### 6.3 Layout & Interaction Behavior

1. **Top Header**:
   - Back chevron button (`testID="exercise-detail-back"`, `>= 48×48 dp`, `accessibilityRole="button"`, `accessibilityLabel="Go back"`).
   - Exercise name (`testID="exercise-detail-name"`, `accessibilityRole="header"`, `screenTitle`, `maxFontSizeMultiplier={accessibility.maxFontScaleSupport}`, wraps cleanly at `150%` Dynamic Type).
2. **Frames Stage Card (`SurfaceCard`, `testID="exercise-detail-media-card"`)**:
   - Responsive square stage: `stageSize = Math.min(Math.max(200, windowWidth - 64), 280)`, `aspectRatio: 1`, `bg.surfaceElevated`, `borderWidth.hairline`, `colors.border.hairline`, `radius.card`, centered.
   - Renders the active SVG frame via `getSvgFrameXml(currentFrame.uri)` and `resolveSvgFrameColors(rawXml, colors.text.primary, colors.accent.primary)` inside `<SvgXml>` (or a monochrome dumbbell `<Svg>` fallback if XML is missing).
   - **Horizontal Swipe (`PanResponder`)**: Uses refs for current `frameCount` / state setters so closures never go stale; activates when `Math.abs(gesture.dx) > 24 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5`. Swipe left advances `(prev + 1) % frameCount`; swipe right retreats `(prev - 1 + frameCount) % frameCount`. Both pause auto-play.
   - **Stage Tap**: Advances to the next frame and pauses auto-play.
   - **Auto-Cycle & OS `Reduce Motion` (`NFR-A11Y-004`)**: Advances every `900 ms` when `isPlaying && !osReduceMotion && sortedFrames.length > 1`. Subscribes to `AccessibilityInfo.isReduceMotionEnabled()` and `reduceMotionChanged`; holds frame `0` statically when enabled.
   - **Controls Row** *(shown when `sortedFrames.length > 1`)*:
     - Left: `` `FRAME ${activeIndex + 1} / ${sortedFrames.length}` `` (`microLabel`, `tabular-nums`, `colors.text.muted`, `testID="exercise-detail-frame-counter"`).
     - Right: Compact monochrome Play/Pause toggle (`testID="exercise-detail-play-toggle"`, `minHeight: accessibility.minTouchTargetPt`, `bg.surfaceElevated`, `borderWidth.hairline`, `colors.border.strong`, `radius.pill`, label `Pause` / `Play` in `colors.text.primary` — zero emerald fill or border).
   - **Thumbnail Selector Strip** *(shown when `sortedFrames.length > 1`)*: Centered row of static `52×52` clickable thumbnails (`testID="exercise-detail-thumb-${idx}"`, `accessibilityRole="button"`, ``accessibilityLabel={`View frame ${idx + 1} of ${sortedFrames.length}`}``, `accessibilityState={{ selected: idx === activeIndex }}`). Active border uses monochrome `borderWidth.focus` `colors.text.primary`; inactive uses `borderWidth.hairline` `colors.border.hairline`. Tapping selects frame `idx` and pauses auto-play.
3. **Personal History Section (`testID="exercise-detail-history-section"`)**:
   - Tracked uppercase section header: `PERSONAL HISTORY` (`microLabel`, `colors.text.muted`).
   - Loading state: subtle `<ActivityIndicator color={colors.text.primary} />`.
   - Empty state (`entries.length === 0`): `<SurfaceCard testID="exercise-detail-empty-history">` containing centered exact copy **`"No workouts logged yet"`** (`body`, `colors.text.secondary`).
   - Populated state: newest-first `<SurfaceCard testID="exercise-history-session-${index}">` cards (`gap: spacing.sm`), each containing:
     - Header row: formatted date (`Mon D` in current year, else `Mon D, YYYY`, matching `app/(tabs)/history.tsx`) in `colors.text.primary` + optional routine label (`entry.routineName ?? 'Workout'`) in `colors.text.muted`.
     - `1px` `colors.border.hairline` divider.
     - Set rows (`testID="exercise-history-session-${index}-set-${setIdx}"`): left `` `Set ${set.displayIndex}` `` (`colors.text.muted`, `tabular-nums`) and right `formatExerciseHistorySet(set, unitSystem, loggingUnit)` (`colors.text.primary`, `tableValue`, `tabular-nums`).
4. **Not-Found State (`testID="exercise-detail-not-found"`)**:
   - Clean Back header + monochrome card reading `"Exercise not found"`.

---

## 7. Route Contract (`app/exercises/[id].tsx`)

- Extracts `id` via `useLocalSearchParams<{ id?: string | string[] }>()`, normalizing array values to the first string element (empty string fallback if missing).
- Renders `<SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: theme.colors.bg.canvas }}>` wrapping `<ExerciseDetailView exerciseId={normalizedId} onBack={...} />`.
- `onBack` executes `router.canGoBack() ? router.back() : router.replace('/(tabs)/routines')`, safely supporting both stack navigation and direct deep links / web refreshes.

---

## 8. Entry Points & Navigation Wiring

Every exercise entry point navigates to `/exercises/${exerciseId}` (or displays `ExerciseDetailView` inline inside an existing modal so iOS/Web modal stacking never hides the detail view behind an open picker modal):

| Source Screen / Context | Presentation | `testID` Pattern |
| --- | --- | --- |
| Routine Editor (`app/routines/[id].tsx`) — slot header | Route `/exercises/[id]` | `` `routine-slot-detail-${index}` `` |
| Routine Editor — inline catalog picker modal | Inline `ExerciseDetailView` | `` `catalog-exercise-info-${id}` `` |
| Shuffle Diff Preview (`app/shuffle/[routineId].tsx`) | Route `/exercises/[id]` | `` `shuffle-diff-detail-${index}` `` |
| Active Workout (`app/workout/active.tsx`) — exercise header | Route `/exercises/[id]` | `` `active-exercise-detail-${id}` `` |
| Active Workout — inline `+ Add Exercise` modal | Inline `ExerciseDetailView` | `` `add-exercise-info-${id}` `` |
| History Detail (`app/history/[sessionId].tsx`) | Route `/exercises/[id]` | `` `history-exercise-detail-${index}` `` |
| Completion Summary (`app/workout/summary/[sessionId].tsx`) — PR rows | Route `/exercises/[id]` | `` `summary-pr-row-${index}` `` |

Parent cards housing thumbnails pass `interactive={false}` to `<ExerciseMediaFrame />` where appropriate so tapping anywhere on the header navigates reliably to detail.

---

## 9. B1 Design System Guardrails & `testID` Registry

### 9.1 B1 — Stealth + Surgical Emerald (`DES-001` Theme Kit `v1.2.0`)

- **Zero raw color literals**: All colors come strictly from `useTheme()` tokens (`#hex`, `rgb()`, `rgba()`, `hsl()` forbidden by ESLint).
- **95/5 Monochrome Rule (`<= 10%` chromatic coverage)**:
  - Header, back icon, card chrome, Play/Pause toggle pill, active thumbnail border, frame counter, section label, and history rows stay **100% monochrome**.
  - **Surgical Emerald (`colors.accent.primary`: `#22C55E` Dark / `#147538` Light)** appears **STRICTLY** inside `<g id="primary-muscle-highlight">` of the bundled exercise SVGs (`exerciseMuscleHighlight` role — never on buttons, active borders, frame counters, or history text).
- **Tabular Numerals**: `fontVariant: ['tabular-nums']` is mandatory on the frame counter (`FRAME 1 / 3`), set labels (`Set 1`), and formatted set values (`weight`, `reps`, `RPE`).
- **Touch Targets (`NFR-A11Y-001`)**: Back button, Play/Pause toggle, and `52×52` thumbnails meet `>= 44×44 pt` (iOS) / `>= 48×48 dp` (Android).
- **Dynamic Type (`NFR-A11Y-004`)**: All `<Text>` elements apply `maxFontSizeMultiplier={accessibility.maxFontScaleSupport}` (`1.5`) without clipping or hiding controls.
- **WCAG 2.1 AA Contrast (`NFR-A11Y-002`)**: Verified across both Dark (default) and Light themes (`text.primary` / `text.secondary` / `text.muted` on `bg.canvas` / `bg.surface` / `bg.surfaceElevated`).

### 9.2 Theme Token Bindings

| Visual Element | Token Path | Dark | Light |
| --- | --- | --- | --- |
| Screen canvas | `colors.bg.canvas` | `#000000` | `#FFFFFF` |
| Media & history cards | `colors.bg.surface` / `colors.bg.surfaceElevated` | `#111317` / `#181B21` | `#F5F7FA` / `#ECEFF4` |
| Structural dividers / inactive borders | `colors.border.hairline` (`borderWidth.hairline`) | `#23272E` | `#DCE1E8` |
| Control pill border | `colors.border.strong` | `#343A44` | `#B8C1CE` |
| Active thumbnail border | `colors.text.primary` (`borderWidth.focus`) | `#FFFFFF` | `#0B0D11` |
| SVG silhouette (`currentColor`) | `colors.text.primary` | `#FFFFFF` | `#0B0D11` |
| SVG primary muscle highlight | `colors.accent.primary` (`exerciseMuscleHighlight`) | `#22C55E` | `#147538` |
| Empty history text | `colors.text.secondary` | `#C5CBD3` | `#3F4756` |
| Micro-labels / set index / routine subtitle | `colors.text.muted` | `#8A93A2` | `#596373` |

### 9.3 Complete `testID` Registry

| `testID` | Element | Role / Notes |
| --- | --- | --- |
| `exercise-detail-back` | Back chevron `<Pressable>` | `accessibilityRole="button"`, `accessibilityLabel="Go back"` |
| `exercise-detail-name` | Exercise title `<Text>` | `accessibilityRole="header"` |
| `exercise-detail-media-card` | Frames stage `<SurfaceCard>` | Houses main SVG stage, controls row, thumbnail strip |
| `exercise-detail-frame-counter` | `FRAME X / Y` `<Text>` | `tabular-nums`, rendered when `frames.length > 1` |
| `exercise-detail-play-toggle` | `Play` / `Pause` `<Pressable>` | Monochrome pill, rendered when `frames.length > 1` |
| `` `exercise-detail-thumb-${idx}` `` | `52×52` frame thumbnail `<Pressable>` | `accessibilityState={{ selected: idx === activeIndex }}` |
| `exercise-detail-history-section` | Personal History section container | Houses `PERSONAL HISTORY` header + empty or session list |
| `exercise-detail-empty-history` | Empty history `<SurfaceCard>` | Contains exact copy `"No workouts logged yet"` |
| `` `exercise-history-session-${index}` `` | Session `<SurfaceCard>` | Ordered newest-first (`index` starts at `0`) |
| `` `exercise-history-session-${index}-set-${setIdx}` `` | Individual completed set row | Left `Set N`, right `formatExerciseHistorySet(...)` |
| `exercise-detail-not-found` | Unknown exercise fallback state | Clean Back header + `"Exercise not found"` card |

---

## 10. Verification Layers & Exit Gate

1. **Layer 1 — Unit Tests (`src/domain/__tests__/exerciseHistory.test.ts`)**:
   - Newest-first sorting and deterministic tie-breaking (`performedAt` → `startedAt` → `sessionId`).
   - Filtering out `in_progress` / `abandoned` sessions, uncompleted sets, and sessions with `0` completed sets for the target exercise.
   - Merging duplicate `SessionExercise` blocks within a session using sequential 1-based `displayIndex`.
   - Safe `routineName` resolution (including `null`, unknown IDs, and prototype keys like `__proto__`).
   - Empty `[]` return on zero matching history.
   - `formatExerciseHistorySet` across `kg`, `lb`, bodyweight (`0 kg`), `seconds`, `meters`, and optional `rpe`.
2. **CI Gate (`pnpm run ci`)**:
   - `typecheck` (`tsc --noEmit`), `lint` (domain purity, SQLite boundary, `no-raw-color-literals`), `format:check` (`prettier --check .`), `test` (`vitest run`), `check:assets` (`--strict-svg-only --require-muscle-layer`), and `eval` must all exit `0`.
3. **Playwright Web E2E**:
   - Verify opening Exercise Detail from entry points (Routine Editor, inline catalog modal, Shuffle Diff, Active Workout, `+ Add Exercise` modal, History Detail, Summary PR rows), asserting only name + SVG stage + history render (no tag walls/cues/charts/exclusions).
   - Verify `"No workouts logged yet"` empty state before logging, then newest-first session ordering and unit-converted values (`lb` / `kg`) after logging.
   - Verify thumbnail selection, stage tap/swipe frame switching (`exercise-detail-frame-counter`), Play/Pause toggle (`exercise-detail-play-toggle`), unknown `id` not-found fallback, and Back navigation.
4. **Visual QC**:
   - Capture and inspect Dark (default) and Light mode screenshots confirming B1 95/5 monochrome restraint (emerald exclusively on SVG primary-muscle highlights), crisp `tabular-nums`, readable `150%` font scaling, and unobstructed touch targets.
