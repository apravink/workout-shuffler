# Specification: Supersets, Effort-Matched Superset Swaps & Priority Shuffle Weighting (`03b-supersets`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec ID** | `03b-supersets` |
| **Phase** | `P1` Fast-Follow Feature Module |
| **Status** | In Implementation |
| **Authoring Date** | `2027-01-01` |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.6.0`) |
| **Research & Architecture ADRs** | [`docs/research/dynamicism-metric-design.md`](../../docs/research/dynamicism-metric-design.md) (`RES-003 §2.9, §3.2`) · [`docs/architecture/ADR-003-dynamicism-engine-and-prng.md`](../../docs/architecture/ADR-003-dynamicism-engine-and-prng.md) (`ADR-003`) · [`docs/architecture/ADR-004-shuffle-engine-and-advisor-boundary.md`](../../docs/architecture/ADR-004-shuffle-engine-and-advisor-boundary.md) (`ADR-004`) |
| **Upstream Specs** | [`specs/00-foundation-platform/spec.md`](../00-foundation-platform/spec.md) (`00-foundation-platform`) · [`specs/03-routine-management/spec.md`](../03-routine-management/spec.md) (`03-routine-management`) · [`specs/04-workout-logging/spec.md`](../04-workout-logging/spec.md) (`04-workout-logging`) · [`specs/06a-manual-shuffle/spec.md`](../06a-manual-shuffle/spec.md) (`06a-manual-shuffle`) |
| **Design Kit & Completed Asset Gates** | [`docs/design/design-spec.md`](../../docs/design/design-spec.md) · [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` Theme Kit `v1.2.0`) · `DES-003` (**COMPLETE**) · `DES-004` (**COMPLETE**) |
| **Covered Requirements** | `FR-RTN-003`, `FR-SHF-004` #5 (`γ_ss` density factor & effort parity), `FR-SHF-005` (`swapPriorityWeight` prioritization) *(plus supporting `FR-RTN-002`, `FR-RTN-005`, `NFR-PERF-002`, `NFR-SAFE-001`, `NFR-SAFE-002`, `NFR-A11Y-001`–`004`, `NFR-PLAT-001`–`004`)* |
| **Verification Layers** | Unit tests (Vitest), Property tests (`fast-check` `>= 1,000` runs), `EVAL-SAFE-001` / `EVAL-BAL-001` / `EVAL-ORD-001` / `EVAL-LAT-001`, `DYN-G19`, CI gates (`pnpm run ci`), Playwright Web E2E, Dark/Light visual QC |

### Reused Wave A & `P0` Foundations

- **Existing DTO Fields (`src/domain/types.ts`)**: `RoutineExercise.supersetGroupId?`, `SessionExercise.supersetGroupId?`, `SlotChangeType` (`'superset_swap'`), and `ShuffleRequest.dynamicismSignals?` are already reserved in the canonical schema.
- **Muscle Overlap & Equivalence (`src/domain/dynamicism/equivalence.ts`)**: Reuses `computeKappa`, `computeMuscleOverlap`, and `evaluateSupersetEquivalence` (`±15%` tolerance, `γ_ss ∈ [1.00, 1.10]`).
- **Deterministic Shuffle Core (`src/domain/shuffle/`)**: Extends `proposeShuffle` (Beam Search `B = 32` + 2-opt) and the shared `ConstraintValidator` (`validateShuffleProposal`, `estimateRoutineEffortProxy`, `computeProposalFingerprint`) without adding any native/Expo dependencies or non-deterministic calls.
- **Design Tokens (`src/theme/`)**: Consumes typed theme tokens from `useTheme()` aligned with `docs/design/tokens.json` (`v1.2.0`), zero raw color literals.

---

## 2. Scope & Non-Goals

### In Scope

1. **Consecutive Superset Grouping & Normalization (`FR-RTN-003`)**: Link/unlink adjacent routine slots via shared `supersetGroupId` in the Routine Editor, normalizing orphans/non-adjacent runs deterministically on every link, unlink, ungroup, and reorder operation.
2. **Monochrome Superset Visual Connectors**: Display subtle monochrome group badges (`Superset A`, `Superset B`, ...) and vertical link connectors consistently across **Routine Editor**, **Active Workout**, **Shuffle Diff Preview**, and **History Detail**.
3. **Shuffle Effort Parity (`FR-SHF-004` #5, `RES-003 §2.9`)**: Extend `estimateRoutineEffortProxy` and `ConstraintValidator` with the bounded superset density factor `γ_ss ∈ [1.00, 1.10]` and validate single-lift ↔ superset swaps within `±15%` effort parity.
4. **Companion Slot Lineage (`::ss`), Breaking & `adventurous` `superset_swap`**: Support freely breaking unlocked supersets during shuffle and introducing up to `1` effort-matched agonist superset under `adventurous` intensity using `::ss` companion slots.
5. **Dynamicism-Driven Shuffle Prioritization (`FR-SHF-005`)**: Consume `swapPriorityWeight ∈ [0.70, 2.00]` from `ShuffleRequest.dynamicismSignals` to prioritize stagnant lifts while protecting freshly shuffled lifts.

### Explicit Non-Goals & Guardrails

- **No mandatory superset preservation**: Per `FR-RTN-003`, Shuffle is **not** required to preserve unlocked supersets.
- **No non-adjacent linking**: Only contiguous runs of length `>= 2` may share a `supersetGroupId`.
- **No multi-exercise circuits / giant-set timers**: Timed rounds and circuit training remain `P2`.
- **No chromatic badge/connector drift**: Superset connectors and `Superset A` badges stay strictly monochrome (`border.strong`, `bg.surfaceElevated`, `text.secondary`). Surgical Emerald and Destructive Red retain their exact `DES-001` roles.

---

## 3. File Layout

```text
workout-shuffler/
├── specs/03b-supersets/
│   └── spec.md                                   # This specification
├── src/
│   └── domain/
│       ├── routine.ts                            # Superset normalization, toggle, ungroup, labels & reorder
│       ├── __tests__/
│       │   └── routine.test.ts                   # Superset helper unit tests
│       └── shuffle/
│           ├── validator.ts                      # ::ss lineage, γ_ss effort proxy & hard/soft invariants
│           ├── engine.ts                         # swapPriorityWeight, break supersets & adventurous superset_swap
│           └── __tests__/
│               └── shuffle.test.ts               # 1,000-run property fuzzing + superset & priority tests
└── app/
    ├── routines/[id].tsx                         # Link/unlink toggle & badge connectors
    ├── shuffle/[routineId].tsx                   # Superset diff badges & companion rows
    ├── workout/active.tsx                        # Active workout superset badge & connector
    └── history/[sessionId].tsx                   # History detail superset badge & connector
```

---

## 4. Pure-TS Routine Superset Contracts (`src/domain/routine.ts`)

Pure TypeScript with **zero** React, Expo, Node I/O, or non-deterministic globals (`NFR-PLAT-002`, `NFR-SAFE-002`). Re-exported from `src/domain/index.ts`.

### 4.1 Exported Helper Signatures

```ts
export function normalizeSupersetGroups(
  items: readonly RoutineExercise[],
): readonly RoutineExercise[];

export function toggleSupersetLinkWithNext(
  items: readonly RoutineExercise[],
  index: number,
  createGroupId: () => string,
): readonly RoutineExercise[];

export function ungroupSupersetSlot(
  items: readonly RoutineExercise[],
  slotId: string,
): readonly RoutineExercise[];

export function getSupersetGroupLabels(
  items: readonly { readonly supersetGroupId?: string }[],
): Readonly<Record<string, string>>;
```

### 4.2 Normalization & Mutation Rules

- **`normalizeSupersetGroups(items)`**:
  - Scans `items` in array order and re-indexes `orderIndex` contiguously (`0..N-1`).
  - Retains `supersetGroupId` **strictly** on contiguous runs of length `>= 2` sharing the exact same non-empty, non-whitespace `supersetGroupId`.
  - Strips `supersetGroupId` (omitting the property key, never leaving `supersetGroupId: undefined`) on singleton orphans and empty/whitespace IDs.
  - When the same `supersetGroupId` appears in multiple separated contiguous runs of length `>= 2`, preserves the first run's ID unchanged and suffixes subsequent runs deterministically (`${gid}-b`, `${gid}-c`, ..., advancing if a collision already exists).
- **`toggleSupersetLinkWithNext(items, index, createGroupId)`**:
  - Out-of-bounds `index < 0 || index >= items.length - 1`: returns `normalizeSupersetGroups(items)`.
  - **Already linked** (`items[index].supersetGroupId` non-empty and equal to `items[index + 1].supersetGroupId`): splits the run at the boundary between `index` and `index + 1`. If the suffix run starting at `index + 1` still has length `>= 2`, assigns it a fresh `createGroupId()`. Singleton halves are stripped automatically by `normalizeSupersetGroups`.
  - **Not linked**: assigns shared `groupId = items[index].supersetGroupId ?? items[index + 1].supersetGroupId ?? createGroupId()`, merging the entire contiguous run of `items[index + 1]` into `items[index]`'s group when both had distinct IDs, then calls `normalizeSupersetGroups`.
- **`ungroupSupersetSlot(items, slotId)`**: Strips `supersetGroupId` from the matching slot and returns `normalizeSupersetGroups(...)`.
- **`getSupersetGroupLabels(items)`**: Scans contiguous runs of length `>= 2` in array order and maps each `supersetGroupId` to `'Superset A'`, `'Superset B'`, ..., `'Superset Z'`, `'Superset 27'`, ...
- **`reorderRoutineItems(items, fromIndex, toIndex)`**: Routes its re-indexed output through `normalizeSupersetGroups(...)` so dragging a slot out of a superset never leaves an orphaned singleton or duplicated non-adjacent group ID.

---

## 5. Shuffle Engine, `::ss` Lineage & `ConstraintValidator` Contracts

### 5.1 Superset Density Factor `γ_ss` & Effort Parity (`FR-SHF-004` #5, `RES-003 §2.9`)

For any consecutive run of length `>= 2` sharing a non-empty `supersetGroupId`:

$$\text{EV}_{\text{superset}}(\{B, C\}) = \gamma_{\text{ss}} \cdot \left(\text{EV}(B) + \text{EV}(C)\right), \qquad \gamma_{\text{ss}} = \text{clamp}\!\left(1.00 + c_{\mu} \cdot \text{clamp}\!\left(\frac{90 - t_{\text{intra}}}{90},\; 0,\; 1\right),\; 1.00,\; 1.10\right)$$

- `maxOverlap`: maximum pairwise weighted Jaccard muscle overlap `computeMuscleOverlap(ex_a, ex_b)` across pairs in the run.
- `c_μ = 0.10` for **agonist / compound supersets** (`maxOverlap >= 0.25`, local pre-fatigue); `c_μ = 0.05` for **antagonist / non-competing supersets** (`maxOverlap < 0.25`, systemic cardiorespiratory load).
- `t_intra`: minimum `restSeconds` among non-final members of the run (or first member's `restSeconds`). When `t_intra >= 90s`, `γ_ss = 1.00`.
- **Effort parity tolerance (`±15%`)**: `evaluateSupersetEquivalence` and `superset_swap` acceptance require `|effortAfter - effortBefore| / effortBefore <= 0.15` (`RES-003 §2.9`). Non-superset slots keep the exact bit-identical `P0` formula inside `estimateRoutineEffortProxy`. General whole-routine Soft #2 warning in `validateShuffleProposal` continues using its `±20%` threshold with the `γ_ss`-aware effort proxy.

| Scenario (`RES-003 §2.9`, `BW = 75 kg`) | `μ(B, C)` | `t_intra` | `γ_ss` | `Δ%` | Pass `±15%`? |
| --- | --- | --- | --- | --- | --- |
| Agonist (`2×10` Push-Up + `3×10` DB Fly vs `4×8` BB Bench) | `0.64` | `0s` | `1.100` | `+3.53%` | **PASS** |
| Agonist (same pair, moderate intra-rest) | `0.64` | `45s` | `1.050` | `-1.18%` | **PASS** |
| Agonist (same pair, full rest) | `0.64` | `90s` | `1.000` | `-5.88%` | **PASS** |
| Antagonist (DB Bench + DB Row, matched volume) | `0.00` | `15s` | `1.042` | `-4.86%` | **PASS** |
| Antagonist (undersized `2×8` + `2×8` volume) | `0.00` | `15s` | `1.042` | `-52.24%` | **REJECT** |

### 5.2 Companion Slot Lineage (`::ss`) & `validateShuffleProposal` (`src/domain/shuffle/validator.ts`)

```ts
export const SUPERSET_COMPANION_SUFFIX = '::ss' as const;
export function getBaseSlotId(slotId: string): string; // strips trailing '::ss' if present
```

Hard invariants enforced inside `validateShuffleProposal` (`passed = violations.length === 0`):

1. **Allowed extra slots**: An extra slot not in `origBySlotId` is valid **iff** ALL of the following hold:
   - `item.slotId.endsWith('::ss')`.
   - `baseSlotId = getBaseSlotId(item.slotId)` exists in `origBySlotId` **and** is NOT in `lockedSlotSet`.
   - Both `baseSlotId` and `${baseSlotId}::ss` appear in `orderedProposed` (sorted by `orderIndex ASC, slotId ASC`), are **adjacent** (`Math.abs(posA - posB) === 1`), and share the exact same non-empty `supersetGroupId`.
2. **All other invariants unchanged (`100%` hard gate)**: Unknown non-companion `slotId`, invalid `::ss` companion, missing original `slotId`, duplicate `slotId`, unknown `exerciseId`, any mutation to a locked slot, or any duplicate `exerciseId` across unlocked slots (including companion slots!) or colliding with a locked exercise push a hard `violation` (`passed = false`).
3. **Soft #3 (compound before isolation)**: Preserves `EVAL-ORD-001` cleanly for non-superset slots and handles companion pairs sharing mechanics (or compound→isolation boundary) without false ordering regressions.

*(Implementation note: `validator.ts` keeps a self-contained pure helper `normalizeProposedSupersetGroups` / reuses existing `computeMuscleOverlap` to avoid circular/import ordering hazards across domain modules.)*

### 5.3 Breaking Unlocked Supersets & `adventurous` `superset_swap` (`src/domain/shuffle/engine.ts`)

1. **Breaking unlocked supersets freely**:
   - In `buildProposedItemsFromAssignment`, when an unlocked slot is swapped (`nextId !== orig.exerciseId`), `supersetGroupId` is omitted from that slot.
   - A local `stripSingletonSupersets(items, lockedSlotSet)` pass clears any orphaned `1`-slot `supersetGroupId` so kept unlocked slots lose dangling tags while adjacent locked slots remain linked if length `>= 2`.
2. **`adventurous` `superset_swap` (at most `1` introduced pair)**:
   - Runs **only** when `request.intensity === 'adventurous'`, after Beam Search + 2-opt + `applyCompoundFirstOrdering`.
   - Eligible host slots: unlocked, swapped, `targetSets >= 3`, not already in a `supersetGroupId`, and `loggingUnit === 'reps'`. Ordered preferring highest `swapPriorityWeight`, then `slotPos`.
   - Partner selection for host exercise `B`: unused catalog exercise `C` (`C.id !== B.id`, absent from proposed routine and locked slots), `loggingUnit === 'reps'`, sharing `>= 1` primary muscle with `B`, agonist overlap `computeMuscleOverlap(B, C) >= 0.25`, preferring non-recent-2 and matching `C.mechanics === B.mechanics` (`EVAL-ORD-001`). Caps candidate scan (top `12` sharing primary muscle) to protect `EVAL-LAT-001` (`p95 <= 150ms`).
   - Slot split preserving planned working sets:
     - `setsB = Math.ceil(origSlot.targetSets / 2)`
     - `setsC = Math.floor(origSlot.targetSets / 2)`
     - `groupId = \`ss-${origSlot.slotId}\``
     - `B`: `targetSets: setsB`, `restSeconds: 15`, `supersetGroupId: groupId`
     - Companion `C` (inserted immediately after `B`): `slotId: \`${origSlot.slotId}::ss\``, `exerciseId: C.id`, `targetSets: setsC`, `repRangeMin: B.repRangeMin`, `repRangeMax: B.repRangeMax`, `restSeconds: origSlot.restSeconds`, `supersetGroupId: groupId`, `isLockedByDefault: false`, `notes: ''`
     - Re-index `orderIndex` contiguously `0..N-1`.
   - **Strict acceptance gate** (otherwise retain the single-slot swap):
     - `validateShuffleProposal(request, candidateItems, exercisesById).passed === true`
     - `|effortAfter - effortBefore| / effortBefore <= 0.15` (when `effortBefore > 0`)
     - `!avoidSet.has(computeProposalFingerprint(candidateItems))`
     - `candidateReport.warnings.length <= baselineReport.warnings.length`
   - **Lineage metadata**: Both `origSlot.slotId` and `${origSlot.slotId}::ss` are emitted in `changes[]` with `changeType: 'superset_swap'` and `originalExerciseId: origSlot.exerciseId`. `proposalFingerprint`, `muscleVolumeAfter`, and `estimatedEffortDeltaPct` are recomputed over the final `proposedItems`.

### 5.4 `FR-SHF-005` `swapPriorityWeight` Prioritization (`engine.ts`)

- Reads optional `request.dynamicismSignals`; for signals where `scope === 'exercise'` (or matching a routine exercise ID), maps `targetId -> clamp(signal.breakdown?.swapPriorityWeight ?? 1.0, 0.7, 2.0)`.
- Inside Beam Search for slot `pos`:
  - `weight > 1.0`: adds `(weight - 1.0) * 14` to `keepPenalty` (prioritizes swapping stagnant lifts).
  - `weight < 1.0`: subtracts `(1.0 - weight) * 10` from `keepPenalty` (protects freshly shuffled lifts during adaptation window).
- When `dynamicismSignals` is omitted or empty, scoring is bit-identical to `P0`.

---

## 6. Visual Connectors & Screen Integration

| Screen | Connector & Control Behavior | Accessibility |
| --- | --- | --- |
| **Routine Editor** (`app/routines/[id].tsx`) | Monochrome `Superset A` pill badge on linked slots, vertical `border.strong` spine connector joining adjacent members, and compact `Link` / `Unlink` toggle between consecutive slots calling `toggleSupersetLinkWithNext` (`>= 48dp` hit target). | `accessibilityRole="button"`, dynamic label `"Link with next exercise"` / `"Unlink superset"` |
| **Shuffle Diff Preview** (`app/shuffle/[routineId].tsx`) | Monochrome `Superset` badge on paired slots and `::ss` companion rows; retains `status.destructive` strikethrough strictly on replaced original names and `accent.primary` left stripe/`Swapped` dot on changed rows. | Descriptive row label noting superset grouping |
| **Active Workout** (`app/workout/active.tsx`) | Monochrome `Superset A` badge and vertical spine indicator on consecutive exercises sharing `supersetGroupId`; preserves 5-column set grid and checkbox-only highlight. | Announced in exercise card header context |
| **History Detail** (`app/history/[sessionId].tsx`) | Monochrome `Superset A` badge and vertical spine indicator on logged sessions retaining `supersetGroupId`. | Announced in exercise card header context |

---

## 7. B1 Design System Guardrails & `testID` Registry

### 7.1 B1 — Stealth + Surgical Emerald (`DES-001` Theme Kit `v1.2.0`)

- **Zero raw color literals**: Strict `useTheme()` token consumption (`#hex`, `rgb()`, `rgba()`, `hsl()` forbidden).
- **95/5 Monochrome Rule**: Superset link toggles, pill badges (`Superset A`), and vertical spine connectors are **100% monochrome**. Surgical Emerald stays strictly within its `8` approved `DES-001` roles (`lockedExerciseIcon`, `shuffleSwappedMarker`, `shuffleButtonBorder`, `setCheckmark`, `exerciseMuscleHighlight`, etc.).
- **Touch Targets (`NFR-A11Y-001`) & Dynamic Type (`NFR-A11Y-004`)**: Superset toggle buttons meet `>= 44×44 pt` / `>= 48×48 dp`; badge text applies `maxFontSizeMultiplier={accessibility.maxFontScaleSupport}` (`1.5`).

### 7.2 Theme Token Bindings

| Visual Element | Token Path | Dark | Light |
| --- | --- | --- | --- |
| Superset badge pill fill | `colors.bg.surfaceElevated` | `#181B21` | `#ECEFF4` |
| Superset badge pill border / spine | `colors.border.strong` | `#343A44` | `#B8C1CE` |
| Superset badge label | `colors.text.secondary` | `#C5CBD3` | `#3F4756` |
| Link / Unlink toggle icon | `colors.icon.default` / `colors.icon.muted` | `#C5CBD3` / `#6B7280` | `#3F4756` / `#7A8596` |
| Hairline divider | `colors.border.hairline` | `#23272E` | `#DCE1E8` |

### 7.3 Complete `testID` Registry

| `testID` | Element | Screen |
| --- | --- | --- |
| `` `routine-slot-superset-badge-${i}` `` | Monochrome `Superset X` badge pill on slot `i` | `app/routines/[id].tsx` |
| `` `routine-superset-toggle-${i}` `` | Link / Unlink toggle `<Pressable>` between slot `i` and `i + 1` | `app/routines/[id].tsx` |
| `` `shuffle-diff-superset-${i}` `` | Monochrome `Superset` badge on proposed row `i` | `app/shuffle/[routineId].tsx` |
| `` `active-superset-badge-${id}` `` | Monochrome `Superset X` badge on active `SessionExercise` `id` | `app/workout/active.tsx` |
| `` `history-superset-badge-${i}` `` | Monochrome `Superset X` badge on history exercise index `i` | `app/history/[sessionId].tsx` |

---

## 8. Verification Layers & Exit Gate

1. **Layer 1 — Unit Tests**:
   - `src/domain/__tests__/routine.test.ts`: Adjacent link/merge/unlink boundary splitting, `reorderRoutineItems` stripping orphaned singletons and suffixing split non-adjacent runs, `ungroupSupersetSlot`, and `getSupersetGroupLabels`.
   - `src/domain/shuffle/__tests__/shuffle.test.ts`: `swapPriorityWeight` (`1.4` vs `0.7`) prioritizing stagnant lift under `conservative`; breaking an unlocked superset clearing orphan `supersetGroupId`; `adventurous` `superset_swap` producing a valid `::ss` companion sharing `supersetGroupId` with `|estimatedEffortDeltaPct| <= 15` and `safetyReport.passed === true`; `estimateRoutineEffortProxy` reflecting `γ_ss` density bonus (`RES-003 §2.9`).
2. **Layer 2 — Property Tests (`fast-check`, `>= 1,000` runs)**:
   - Accepts valid `::ss` superset companions while strictly asserting `proposedItems.length >= items.length`, base slot exists & is unlocked & adjacent with matching `supersetGroupId`, zero duplicate `exerciseId` across unlocked slots (including companions), catalog validity, locked-slot immutability, and `safetyReport.passed === true`.
3. **Eval Harness Gates (`evals/run-evals.ts`)**:
   - `EVAL-SAFE-001` (`100%`), `EVAL-BAL-001` (`>= 95%`), `EVAL-ORD-001` (`>= 95%`), `EVAL-LAT-001` (`p95 <= 150ms` on 15 slots × 500 exercises × 1,000 sessions), and `DYN-G19` superset equivalence pass/fail checks.
4. **CI Gate (`pnpm run ci`)**:
   - `typecheck`, `lint`, `format:check`, `test`, `check:assets`, and `eval` must all exit `0`.
5. **Playwright Web E2E & Visual QC**:
   - Verify linking/unlinking two adjacent slots in Routine Editor, persistence across reload, connector rendering in Active Workout and History Detail, Shuffle Diff Preview breaking/introducing supersets cleanly, and monochrome B1 fidelity across Dark and Light themes.
