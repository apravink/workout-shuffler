# Test Plan: Active Workout Logging, Rest Timer & PR Celebrations (`04-workout-logging`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec Reference** | [`spec.md`](spec.md) (`04-workout-logging`) |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0` §8.3 Test Pyramid) |
| **ADRs & Design Tasks** | [`ADR-001`](../../docs/architecture/ADR-001-platform-navigation-storage-backend-seam.md) · [`DES-001`](../../docs/design/design-spec.md) (`v1.2.0`) · [`DES-002`](../../docs/design/pr-animations-task.md) (**Option B / Sub-variant B2 `@shopify/react-native-skia`**) |
| **Reference Mocks** | [`05-active-workout.png`](../../docs/design/mocks/05-active-workout.png) · [`06-summary-history.png`](../../docs/design/mocks/06-summary-history.png) |
| **Covered Requirements** | `FR-LOG-001`, `FR-LOG-002`, `FR-LOG-003`, `FR-LOG-004`, `FR-LOG-005`, `FR-LOG-006`, `FR-DAT-002`, `NFR-REL-003`, `NFR-PERF-004`, `NFR-PERF-005`, `NFR-PLAT-001`–`004`, `NFR-A11Y-001`–`004`, `DES-001`, `DES-002` |
| **Authoring Date** | `2027-01-01` |

**Guiding Principle (PO Lean-Test Rule)**: Keep automated tests crisp at **`8` high-signal behavioral and invariant tests** — zero constant/static-literal tests, zero duplicated `InMemory` vs. `Sqlite` suites (test real `node:sqlite` + 1 smoke check for `InMemorySessionRepository`).

---

## 2. Lean Test Matrix (`8` High-Signal Behavioral & Invariant Tests)

| # | Test File | Layer | Behavioral / Invariant Check | Covered IDs |
| :---: | --- | --- | --- | --- |
| 1 | `src/domain/__tests__/workout.test.ts` | Layer 1 | **PR detection thresholds, cold-start silent baseline & non-rep exclusion**: confirms first-ever session (`!hasPriorHistory`) returns `null` (zero Day-1 PR spam); detects strict `weight`, `reps` (at equal max load), and Epley `e1rm` (`1 <= reps <= 15`) PRs on canonical `weightKg`; returns `null` for `reps > 15` Epley PRs and for `seconds` / `meters` exercises. | `FR-LOG-002`, `FR-LOG-005`, `DES-002` |
| 2 | `src/domain/__tests__/workout.test.ts` | Layer 1 | **Same-exercise PR deduplication & baseline recompute**: when set 2 beats prior `BEST` and set 3 beats set 2 in the same session, `computeSessionEarnedPrs` emits one winning peak row per `exerciseId` (zero duplicate rows for superseded sets), returns `[]` for `0`-PR sessions, and reflects edits/deletions in `priorCompletedSessions` without stale peaks. | `FR-LOG-005`, `FR-DYN-005`, `DES-002` |
| 3 | `src/domain/__tests__/workout.test.ts` | Layer 1 | **Wall-clock rest timer & elapsed session clock (`<= ±1 s` drift)**: `startRestTimer` → jump `nowMs` forward `+300_000 ms` (5 min) yields `0` drift on `getRemainingRestSeconds`; verifies `pauseRestTimer` / `resumeRestTimer`, clamp at `0`, `formatClockSeconds` (`MM:SS` / `H:MM:SS`), and `getElapsedSessionSeconds` from `startedAt` to `completedAt`. | `FR-LOG-003`, `NFR-REL-003` |
| 4 | `src/domain/__tests__/workout.test.ts` | Layer 1 | **Routine snapshot & shuffled one-time override**: `createSessionFromRoutine` produces an independent `in_progress` session with `targetSets` unchecked rows (`weightKg: 0`, `reps: 0`, `completed: false`), attaches `itemsOverride` and `shuffleMetadata` (`appliedScope: 'one_time'`) when shuffled, and leaves the source `Routine` unmutated. | `FR-LOG-001`, `FR-SHF-006`, `FR-LOG-006` |
| 5 | `src/domain/__tests__/workout.test.ts` | Layer 2 (`fast-check`) | **Canonical mass & timer monotonicity (`>= 1,000` runs)**: round-tripping arbitrary valid `weightKg` through `kgToLb` / `lbToKg` never triggers phantom PRs against identical baselines; `getRemainingRestSeconds` is monotonically non-increasing in `nowMs`, and pausing then advancing `nowMs` preserves remaining rest seconds identically. | `FR-DAT-002`, `FR-LOG-003`, `NFR-REL-003`, `NFR-SAFE-002` |
| 6 | `src/data/__tests__/activeWorkoutPersistence.test.ts` | Layer 3 (real `node:sqlite` + 1 `InMemory` smoke) | **Crash-safe atomic write-through & cold restart recovery**: runs `useActiveWorkoutStore` against `SqliteSessionRepository` (`0001_initial`); mutates via `startFromRoutine`, `updateSet`, `toggleSetComplete` (verifying `lastPrHit` fires strictly on qualifying `false -> true` transitions and not on uncheck/re-check of unchanged load), `addSet`, `deleteSet`, and `addExercise`; discards store state and calls `hydrateActiveSession` confirming exact `startedAt`, sets, checks, and added exercises survive (with saved `Routine` untouched). Includes 1 smoke check against `InMemorySessionRepository`. | `FR-LOG-002`, `FR-LOG-004`, `FR-LOG-006`, `NFR-PLAT-004`, `NFR-REL-002` |
| 7 | `src/data/__tests__/activeWorkoutPersistence.test.ts` | Layer 3 (real `node:sqlite`) | **Session completion, Dynamicism sync & abandon cleanup**: `finishWorkout` persists `status: 'completed'`, `completedAt`, `totalVolumeKg`, and `DynamicismRecord` via `LocalDynamicismService`, clears `activeSession` / `restTimer`, and refreshes `useHistoryStore`; `abandonWorkout` removes the `in_progress` row cleanly with zero orphaned `session_exercises` / `logged_sets`. | `FR-LOG-001`, `FR-LOG-005`, `FR-DYN-001`, `FR-DYN-002` |
| 8 | `src/ui/__tests__/prCelebration.test.ts` | Layer 4 (mocked Skia / haptics) | **Haptics crescendo, platform fallbacks, `Reduce Motion` & live-region dedupe**: verifies `haptics.ts` silently no-ops in Node/Web CI and caps `triggerSummaryPrHaptic(3+)` at `<= 3` pulses `< 300 ms`; confirms `PrBurstCanvas.native.tsx` falls back cleanly to `PrBurstCanvas.web.tsx` when native Skia is absent (Expo Go guard); verifies `Reduce Motion` renders static `★ PR` / Trophy emblem at `opacity: 1` and `accessibilityLiveRegion="polite"` / `announceForAccessibility` fires strictly once per `triggerKey`. | `DES-002`, `NFR-PLAT-001`, `NFR-A11Y-003`, `NFR-A11Y-004` |

---

## 3. Existing CI Gates & Static Checks

- **`pnpm run ci`**: executes `tsc --noEmit`, `eslint .` (enforcing pure-TS `src/domain/workout.ts` with zero RN/Expo/Node/`Math.random`/`Date.now`, zero SQLite imports in `src/store/` and `app/`, and `workout-shuffler/no-raw-color-literals` outside `src/theme/`), `prettier --check .`, `vitest run`, `check:assets`, and `eval`.
- **Bundle & install-size budget (`NFR-PERF-005`)**: `@shopify/react-native-skia` `2.14.0` adds `0 KB` external JSON assets and `~3–6 MB` native runtime delta, keeping total `P0` install size well under `<= 150 MB`.

---

## 4. Visual, Accessibility & Deferred E2E Checklist

### Visual & Token Compliance (`DES-001`, `DES-002`, `NFR-A11Y-001`–`004`)

- **Active Workout (`app/workout/active.tsx` vs. [`05-active-workout.png`](../../docs/design/mocks/05-active-workout.png))**:
  - `WORKOUT PROGRESS` emerald segmented bar (`completedSets / totalSets`) + `tabular-nums` elapsed clock + 3-col tray (`VOLUME`, `SETS`, `DYNAMICISM` emerald `>= 50` / caution orange `< 50`).
  - Uniform **`SET | BEST | LB/KG | REPS | ✓`** rows (`SEC`/`M` automatically for non-rep exercises), **NO `setType` selector**, **checkbox-only** emerald highlight (zero green/orange row backgrounds), inline Track A `★ PR` micro-burst (`<= 20` particles, strict B1 palette), `+ Add Set`, `+ Add Exercise` modal with `48×48` SVG thumbnails.
  - Sticky bottom dock (`bg.surfaceElevated`, `1px` top border): `REST` timer (`-15s` / `+15s` / `Skip`) above stark primary `PAUSE` | outlined `FINISH` pills.
  - Touch targets `>= 44×44 pt` (iOS) / `>= 48×48 dp` (Android); `maxFontSizeMultiplier={1.5}` wrapping without clipping `tabular-nums`.
- **Completion Summary (`app/workout/summary/[sessionId].tsx` vs. [`06-summary-history.png`](../../docs/design/mocks/06-summary-history.png))**:
  - `DURATION | VOLUME | DYNAMICISM` tray with `1px border.hairline` dividers.
  - `1.5px accent.primary` PR Spotlight Card shown only for `>= 1` earned PRs (omitted cleanly at `0` PRs); Track B Skia Trophy Stamp + B1 Particle Burst (`<= 48` particles, zero neon/rainbow/gold confetti, tap trophy to replay).
  - Full-width stark primary `Done` CTA immediately tappable (never blocked by animation timer) above `RECENT HISTORY`.
- **Dark (default) & Light themes**: WCAG 2.1 AA contrast verified across both modes (`accent.primary` `#22C55E` Dark / `#147538` Light; `status.caution` `#F97316` / `#B9430B`; `status.destructive` `#EF4444` / `#C81E1E` strictly on `Cancel Workout` confirm dialog).
- **Platform verification**: confirm iOS/Android dev-build Skia `>= 60 fps` burst (`NFR-PERF-004`), Expo Go absent-native-Skia fallback (zero crash), and Expo Web `.web.tsx` zero-error rendering (no CanvasKit WASM download).

### Deferred Layer 5 Maestro E2E Journey

1. Launch app → Dashboard `Start` routes to `/workout/active?routineId=...` → edit weight/reps and check off sets 1–2 → verify emerald checkbox-only highlight, rest timer countdown, and Track A `★ PR` on qualifying lift.
2. Force-kill app mid-workout → reopen → verify active session resumes with sets 1–2 checked and accurate elapsed `startedAt` clock (`FR-LOG-004`).
3. Tap `+ Add Set` and `+ Add Exercise` → add lift from catalog modal → log 1 set → tap `FINISH` → resolve unchecked sets → verify `/workout/summary/[sessionId]` displays `DURATION | VOLUME | DYNAMICISM`, Track B PR Spotlight Card (if `>= 1` PR), and immediately tappable `Done` updating Dashboard and History.
4. Repeat from Shuffle Preview `Accept` → verify `Shuffled` pill on active workout & summary and saved `Routine` left unchanged (`appliedScope: 'one_time'`).

---

## 5. Exit Criteria

1. `pnpm run ci` exits `0` with zero regressions across `typecheck`, `lint`, `format:check`, `test`, `check:assets`, and `eval`.
2. All `8` lean behavioral/invariant tests pass with zero skipped tests, zero constant tests, and `>= 1,000` `fast-check` runs.
3. Zero new SQLite migrations, zero raw color literals outside `src/theme/`, zero SQLite imports outside `src/data/sqlite/` & `container.tsx`, zero neon/rainbow/gold PR particles, and zero removed `BRD-001 v1.4.0` concepts (`setType`, `tempo`, injury exclusions, pure cardio/GPS).
