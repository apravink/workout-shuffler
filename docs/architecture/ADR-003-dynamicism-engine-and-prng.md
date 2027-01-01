# ADR-003: Dynamicism Effort-Equivalence Engine, Freshness Model & Seeded PRNG

---

## 0. Document Control & Traceability

| Field | Value |
| --- | --- |
| **ADR ID** | `ADR-003` |
| **Title** | Dynamicism Effort-Equivalence Engine, Freshness Model & Seeded PRNG |
| **Status** | Accepted |
| **Date** | 2027-01-01 |
| **Resolves** | `OD-03`, `OD-05`, `OD-07` |
| **Primary Research** | `RES-003` ([`docs/research/dynamicism-metric-design.md`](../research/dynamicism-metric-design.md)) |
| **Related Specs & Docs** | [`docs/BRD.md`](../BRD.md) (`v1.4.0`), `RES-001` ([`docs/research/starter-routines-catalog.md`](../research/starter-routines-catalog.md)), `DES-001` Theme Kit `v1.1.0` ([`docs/design/design-spec.md`](../design/design-spec.md), [`docs/design/tokens.json`](../design/tokens.json)) |
| **Governs** | `FR-DYN-001`, `FR-DYN-002`, `FR-DYN-003`, `FR-DYN-004`, `FR-DYN-005`, `FR-RTN-003`, `FR-DAT-002`, `FR-DAT-004`, `NFR-SAFE-002`, `EVAL-DYN-001` |
| **Related Constraints** | `FR-LOG-006`, `FR-SHF-004`, `FR-SHF-005`, `NFR-PLAT-002`, `NFR-PLAT-004`, `NFR-REL-002` |
| **Target Implementation** | `specs/00-foundation-platform/`, `specs/05-dashboard-dynamicism/`, `specs/06a-manual-shuffle/`, `specs/08-data-portability/` |

---

## 1. Context & Architectural Drivers

Workout Shuffler rotates exercises across sessions while expecting users to trust that their progress metric reflects genuine effort rather than raw tonnage artifacts. Four drivers shape this decision:

1. **Cross-shuffle effort comparison (`P0`, `FR-DYN-002`)**: Raw volume (`weight × reps`) breaks when shuffling between high-leverage bilateral barbell lifts and lower-load, higher-stabilization variations. For example, shuffling from `1,000 lb` total volume on Incline Barbell Bench Press to `500 lb` total volume on Single-Arm Landmine Press appears as a `-50%` regression under naive tonnage despite nearly identical neuromuscular effort.
2. **Adaptation-window freshness vs. stagnation (`P1`, `FR-DYN-003`, `FR-DYN-004`)**: Naive plateau detectors conflate a **3-month unshuffled stall** (diminishing returns — should gently invite a shuffle) with a **1-week post-shuffle dip** (healthy motor-learning and stabilizer ramp-up — should keep the score `high` without alarming the lifter).
3. **Zero `setType` selector (`BRD v1.4.0`)**: Every completed set (`completed === true && reps >= 1`) enters the engine uniformly. Warm-up sets must be naturally down-weighted by continuous load/intensity math rather than manual warm-up/working tags.
4. **Byte-identical cross-engine reproducibility (`NFR-SAFE-002`, `NFR-PLAT-002`)**: The pure-TypeScript domain core (`src/domain/`) carries zero React Native, Expo, SQLite, or Node-native dependencies and must execute in `<= 25 ms` per session (`FR-DYN-002` AC #1) with identical outputs across Node V8 CI, iOS Hermes, Android Hermes, and a future `v2.0` TypeScript/Node backend (`NFR-PLAT-004`).

### Strict `BRD v1.4.0` Scope Boundaries

This architecture deliberately excludes all removed concepts: there is no `setType` field on `LoggedSet`, no `EquipmentProfile`, no injury or joint-stress exclusions, no tempo/technique-cue fields, no user-selected shuffle modes, no per-pair rationale prose, no routine archive/restore, no cardio/GPS tracking, and no end-user BYOK API-key settings.

---

## 2. Decisions

### 2.1 `OD-03` — Dynamicism Scale, Pure Rational Math & `O(N)` Effort Equivalence (`P0`)

#### A. Bounded Scale, Integer Rollup Precision & Visual Anchors
- **Range & storage**: Dynamicism spans `[0, 100]`. Every computed session score is stored internally as exact integer hundredths (`scoreBps = Math.round(score × 100)`, range `0..10000`) and displayed on screen as a crisp integer with `tabular-nums`.
- **Parity anchor**: Effort ratio `R = 1.00` maps to **`80`** (avoiding `50` feeling like a failing grade, aligning with approved `DES-001` mocks displaying `79–87`, and preserving `81–100` headroom for progressive overload and PRs).
- **Lossless `FR-DAT-004` rollups**: Dashboard Average Dynamicism aggregates integer `scoreBps` directly across live sessions and `RetainedRoutineMetrics` slices:

```text
avgDashboard = null (rendered "—")                                     if N_total == 0
             = (sum(live.scoreBps) + sum(retained.scoreSumBps))
               / (100 * N_total)                                       if N_total > 0

where N_total = |S_live| + sum(retained.dynamicismScoreCount)
```

  Deleting a routine with 50 completed sessions atomically accumulates `dynamicismScoreSumBps`, `dynamicismScoreCount`, `totalVolumeKg`, and `bestE1rmByExercise` into `RetainedRoutineMetrics` before removing raw session/set rows inside a single SQLite transaction (`NFR-REL-002`). Verified in `RES-003` (50 deleted + 5 live sessions): `avgBefore = 76.941818`, `avgAfter = 76.941818`, **`diff = 0.00e+00`**. Historical edits or deletes (`FR-DYN-005`) deterministically recompute live `DynamicismRecord` rows without mutating already-pruned `RetainedRoutineMetrics`.

#### B. Pure Rational Hill Scoring Curve (`Math.pow` / `Math.exp` / `Math.log` Banned)
For session effort ratio `R = EV_session / EV_baseline`:

```text
E_score(R) = 0                               if R <= 0
           = 100 * R * R / (R * R + 0.25)    if R > 0
```

- Requires only 2 multiplications, 1 addition, and 1 division — eliminating transcendental libm divergence across Node V8 and Hermes (`NFR-SAFE-002`).
- Key anchors: `R = 0.00 → 0.00`, `R = 0.50 → 50.00`, **`R = 1.00 → 80.00`**, `R = 1.50 → 90.00`, `R = 2.00 → 94.12` (natural upper saturation dampens junk-volume stacking).
- ESLint enforces zero `Math.pow`, `Math.exp`, or `Math.log` calls inside `src/domain/dynamicism/`.

#### C. `O(N)` Per-Exercise Decomposed Multiplier (`κ_e`)
Each catalog exercise stores four static, orthogonal, reviewable `EquivalenceFactors` anchored at `1.00` on each movement pattern's canonical bilateral barbell lift (e.g., Flat Barbell Bench Press, Barbell Back Squat, Standing Barbell OHP, Barbell Bent-Over Row):

```text
κ_e = clamp(λ_lev * σ_stab * ν_uni * ρ_rom, 0.40, 3.00)
```

| Factor | Bounds | Meaning (Zero Double-Counting) |
| --- | --- | --- |
| `λ_lev` (`leverageLoadFactor`) | `[0.50, 2.20]` | Force-line angle, moment-arm disadvantage, machine/sled mechanical advantage (e.g., 45° leg press ≈ `0.71`), and prime-mover load ratio vs. anchor. |
| `σ_stab` (`stabilizationFactor`) | `[0.80, 1.45]` | Trunk/core, scapular, and joint stabilizer tax vs. anchor (machine `0.80–0.90`, supine bench `1.00`, free DB/standing `1.10–1.22`, single-arm anti-rotation `1.25–1.35`). |
| `ν_uni` (`unilateralFactor`) | `[1.00, 1.15]` | Anti-lateral-flexion/anti-rotation control and asymmetric motor demand (`1.00` bilateral, `1.08–1.12` unilateral; never doubles reps — `sideFactor` handles rep count). |
| `ρ_rom` (`romWorkFactor`) | `[0.70, 1.30]` | Normalized load displacement / arc work vs. anchor (partial `0.75`, standard barbell `1.00`, deep DB stretch / landmine arc `1.05–1.15`). |

- **Strictly `O(N)` scaling**: Effort-equivalence scoring reads `κ_e` directly per exercise — **zero `m × n` pairwise lookup matrix** is maintained or queried.
- **Muscle overlap `μ(a, b) ∈ [0, 1]`**: Weighted Jaccard similarity over primary (`1.0`) and secondary (`0.4`) muscles, consumed by cross-shuffle transfer, `P1` novelty magnitude, and `FR-RTN-003` superset pairing.
- **Illustrative sanity check (not a special-case heuristic)**: Comparing `1,000 lb` Incline Barbell Bench Press (`incline_barbell_bench`, `κ = 1.1200`, `EV = 1,120.00 lb-eq`, `E = 80.00`) against `500 lb` Single-Arm Landmine Press (`half_kneeling_landmine_press`, `κ = 1.40 × 1.32 × 1.10 × 1.10 = 2.2361`, `μ = 0.5625`) yields `E = 79.92` (no RPE) / `79.94` (`RPE 8` / `RIR 2`), under-effort `350 lb → 58.49`, and progressive `600 lb → 87.39`. Two-Hand Landmine Press (`landmine_press`, `κ = 1.8940`) scores `70.89` at `500 lb` and `79.97` at `591 lb`. Perturbing `κ` by `±10%` moves `E` from `76.35` to `82.83` (strictly within `±5.0 pt` around `80.0`). Both Landmine Press variants exist as distinct catalog entries in `RES-001`.

#### D. Relative Intensity Factor (`φ_int ∈ [0.50, 1.15]`) & Set EV
```text
// Priority 1: Optional RPE (1..10) or RIR (0..5) logged on the set
RPE_eff = rpe ?? (10 - rir)
φ_int   = clamp(1.00 + 0.075 * (RPE_eff - 8.0), 0.55, 1.15)

// Priority 2: No RPE/RIR logged (default gym case; exercises with loggingUnit === 'reps')
m_rep(r) = 1.0                           if r <= 1
         = 1.0 + r / 30                  if 2 <= r <= 15
         = 1.5 + (min(r, 30) - 15) / 60  if r > 15
e1RM_eff = m_bilat * m_rep(r)
φ_int    = clamp(0.50 + 0.50 * min(e1RM_eff / e1RM_ref, 1.30), 0.50, 1.15)

// Per-set and per-exercise Effort-Equivalent Volume (kg-eq)
EV(s) = m_eff(e, s) * repEquiv(e, s) * κ_e * φ_int(s)
EV_e  = sum(EV(s) for s in S_e where s.completed && s.reps >= 1)
```

- **Warm-up auto-dampening**: A light warm-up at `50%` of baseline e1RM receives `φ_int = 0.750`; combined with `0.5×` mass, it contributes only `37.5%` of a working set — zero `setType` toggle needed.
- **PR boundary preserved**: Endurance tapering (`r > 15`, capped flat at `30` reps → `m_rep = 1.7500`) applies strictly to internal Dynamicism intensity estimation; Personal Record (`PR`) detection retains the `1 <= reps <= 15` Epley rule from `BRD` §5.2.
- **Non-rep logging units**: When `loggingUnit !== 'reps'` (§2.3), Epley e1RM is skipped and `φ_int` defaults to `1.00` unless `rpe`/`rir` is explicitly logged.

#### E. Baseline Resolution, Cold-Start Tiers & `+ Add Exercise` Bonus Cap
Baseline history strictly queries prior completed sessions (`completedAt < S.completedAt`), bounded to the last **`90 days` or `12` matching sessions** (capped at `12`):

1. **Tier 1 (`n_e >= 2`)**: EWMA (`α = 0.35`, newest weighted highest) of prior `EV_e` values.
2. **Tier 2 (`n_e < 2`, pattern/swap history exists)**: Transfer `EV_base(a)` from `swappedFromExerciseId = a` (blending `0.5 × EV_e_prior + 0.5 × EV_base(a)` if `n_e === 1`); otherwise use the median `EV_base` across prior exercises sharing `movementPattern`.
3. **Tier 3 — Cold Start**:
   - **Session `0` (`S0`)**: `totalSessions = 0`, `totalVolumeKg = 0`, `avgDynamicism = null` (UI renders `"—"`).
   - **Session `1` (`S1`)**: Calibration baseline (`isColdStartBaseline = true`), scaled for substance: `E_cold(1) = round2(80.0 × min(1.0, totalCompletedSets / 3))` → `1 set: 26.67`, `2 sets: 53.33`, **`3+ sets: 80.00`**.
   - **Session `2` (`S2`)**: Uses `S1` with `0.75` calibration damping: `R_damped = max(0, 1.0 + 0.75 × (R_raw − 1.0))` (softens noisy day-1 swings, e.g., raw `0.70 → 70.61` vs. `66.22` undamped).
4. **Mid-session `+ Add Exercise` (`FR-LOG-006`) & additivity**: Session aggregation uses **ratio-of-sums** (preserving exact additivity for `FR-RTN-003`). Skipped planned exercises stay in the denominator (`den_plan = EV_plan_base`). Voluntary extras with Tier 1/2 history join both numerator and denominator; brand-new unmatched extras (`EV_bonus_unmatched`) are capped at **`<= 0.15 × den_plan`**:

```text
R_session = (sum_{plan ∪ matched} EV_e + min(EV_bonus_unmatched, 0.15 * EV_plan_base))
          /  sum_{plan ∪ matched} EV_base(e)
```

  Skipping half of a `4,000 EV` squat day and adding `1,000 EV` of unmatched curls yields `R = 0.650` (`E = 62.83`) instead of uncapped `0.750` (`69.23`).

---

### 2.2 `OD-03` — `P1` Freshness, Stagnation Curve & Superset Equivalence (`FR-DYN-003`, `FR-DYN-004`, `FR-RTN-003`)

#### A. C1-Continuous Polynomial Freshness & Stagnation Equations
Using only polynomial `smoothstep(u) = 3u² − 2u³` (clamped to `u ∈ [0, 1]`, zero `Math.exp`) and exposure time `τ_wk = max(d_same / 7, n_same / 2)`:

```text
// Grace Bonus: active iff isShuffledSlot && τ_wk <= 3.0 && n_same <= 6
g_decay  = 1.0 if τ_wk <= 1.5 else 1.0 - smoothstep((τ_wk - 1.5) / 1.5)
g_effort = clamp((E_score - 40) / 30, 0, 1)
h_novel  = [1.00, 0.60, 0.25, 0.00][min(a_pre, 3)]     // frozen pre-shuffle 12-session count
ν_swap   = clamp((1.0 - μ(e_new, e_old)) / 0.25, 0, 1)
c_churn  = 0.0 if consecutiveChurnShuffles >= 3 else clamp(1.0 - 0.30 * consecutiveChurnShuffles, 0, 1)
B_fresh  = 8.0 * g_decay * g_effort * h_novel * ν_swap * c_churn   // ∈ [0, +8.0]

// Stagnation Penalty (PO-approved 4–12 wk curve): active iff n_same >= 6 && τ_wk > 4.0
P_stall  = 32.0 * smoothstep((τ_wk - 4.0) / 8.0)
                * clamp((0.025 - Δp) / 0.025, 0, 1)                // ∈ [0, 32.0]

// Sustained Regression Penalty: disabled during first 2.0 wk of shuffle grace window
P_reg    = clamp((-Δp - 0.02) * 100, 0, 10.0)                      // ∈ [0, 10.0]

// Unified P1 Score
D_P1     = clamp(E_score + B_fresh - P_stall - P_reg, 0, 100)
```

- **Approved `4–12 wk` stall onset**: For flat trend (`E = 80.0`, `2×/wk`, `Δp = 0%`), `P_stall` begins after Week `4.0` (`80.00`), crosses into `low` at Week `9.0` (`58.13`), and saturates at Week `12.0` (`48.00`).
- **Hiatus safeguard**: Requiring **`n_same >= 6`** prevents returning after a 90-day vacation (`n_same = 2`) from triggering a false stall (`T8`: `P_stall = 0.00`, `D_P1 = 78.31`, `high`).
- **Progress exemption**: Trailing 4-week progress **`Δp >= +2.5%`** sets `P_stall = 0.00` identically (`T4`: `82.35`, `high`).
- **Anti-gaming defenses**: `g_effort = 0` for token sessions (`E <= 40`, `T5`); frozen `a_pre >= 3 → 0` blocks `A ↔ B` ping-pong (`T6`); `consecutiveChurnShuffles >= 3 → 0` blocks chronic hopping (`T7`); `ν_swap` damps near-duplicate swaps (`μ = 0.95 → 80%` penalty); `0.15 × den_plan` caps unmatched bonus padding; `n_same >= 6` blocks false hiatus stalls.
- **Separation proof**: `T3` (1-week post-shuffle `-15%` dip: **`82.29`**, `high`) beats `T1` (3-month unshuffled stall: **`48.00`**, `low`) by **`+34.29 pts`**.
- **`P0 → P1` rollup continuity**: `P0` writes `dynamicismScore = E_score` and `breakdown.effortScore = E_score`. `P1` writes `D_P1` into `dynamicismScore` while storing `effortScore`, `freshnessBonus`, `stagnationPenalty`, `regressionPenalty`, `freshnessBand`, and `lowBandReason` in `breakdown`. Already-pruned `RetainedRoutineMetrics` rollups are never retroactively rewritten.

#### B. Freshness Bands, Theme Kit `v1.1.0` Styling & Approved Badge Copy
| Band | Score Range | `lowBandReason` | Approved Understated Copy (`FR-DYN-004`) | `swapPriorityWeight` (`FR-SHF-005`) |
| --- | --- | --- | --- | --- |
| **`high`** | `>= 78.00` | `null` | *(no badge clutter)* | `0.70` (if `inGrace && B_fresh > 0`) else `1.00` |
| **`normal`** | `60.00 – 77.99` | `null` | *(no stall alert)* | `1.00 + 0.25 × ((78 − D) / 18)` (if `τ_wk >= 6.0`) else `1.00` |
| **`low`** | `< 60.00` | `'stagnation'` (`P_stall >= 12`) | **`"Steady for a while · Try a shuffle"`** (+ 1-tap Shuffle CTA) | `1.25 + 0.75 × ((60 − D) / 60)` (`1.25 → 2.00`) |
| **`low`** | `< 60.00` | `'low_effort'` (`E < 60`) | **`"Lighter than usual"`** | `1.00` |
| **`low`** | `< 60.00` | `'regression'` *(else)* | **`"Slightly off recent pace"`** | `1.00` |

- **Numeral color (`DES-001` Theme Kit `v1.1.0`, `tokens.json`)**: Numeric Dynamicism **`>= 50`** renders in **`accent.primary`** Surgical Emerald (`#22C55E` Dark / `#147538` Light); **`< 50`** switches to **`status.caution`** orange (`#F97316` Dark / `#B9430B` Light).
- **Badge pill styling (never destructive red)**: `Low Dynamicism` badges render as neutral monochrome pills (`bg.surfaceElevated`, `border.strong`, `text.secondary`). **`status.destructive`** (`#EF4444` Dark / `#C81E1E` Light) is reserved strictly for delete confirmations and struck-off replaced exercise names in Shuffle Diff Preview.
- **Immediate clearance**: Completing one shuffled session after a 3-month rut clears the badge immediately (`48.00 [low] → 83.60 [high]`).

#### C. `P1` Superset Equivalence (`FR-RTN-003`)
When `ShuffleService` replaces a single lift `A` with a superset `{B, C}` (or vice versa), `ConstraintValidator` applies an additive EV formula scaled by a bounded compressed-rest density factor `γ_ss ∈ [1.00, 1.10]`:

```text
c_μ         = 0.10 if μ(B, C) >= 0.25 (agonist) else 0.05 (antagonist)
γ_ss        = clamp(1.00 + c_μ * clamp((90 - t_intra) / 90, 0, 1), 1.00, 1.10)
EV_superset = γ_ss * (EV(B) + EV(C))
```

- **Validator tolerance (`FR-SHF-004` #5)**: Pass when `|EV_proposed − EV_original| / EV_original <= 0.15` (**`±15%`**); emit soft warning / reject otherwise. At `t_intra >= 90 s`, `γ_ss = 1.00` (zero bonus for full rest).
- **Verified examples (`BW = 75 kg`)**: `4×8` Flat BB Bench `60 kg` (`1,920.0 kg-eq`) vs. `2×10` Push-Up + `3×10` DB Fly `6 kg/hand` → `0s: 1,987.7 (+3.53% PASS)`, `45s: 1,897.4 (−1.18% PASS)`, `90s: 1,807.0 (−5.88% PASS)`. Antagonist `15s`: `3,370.5 vs. 3,542.9 (−4.86% PASS)`; undersized `2×8`: `1,692.0 (−52.24% WARN/REJECT)`.

---

### 2.3 `OD-05` — Load, Unit, Logging-Unit & Bodyweight Conventions (`FR-DAT-002`)

1. **Canonical internal mass (`kg`)**: Store every weight internally in kilograms (exact canonical decimal `weightKg` or integer grams) using the exact international avoirdupois constant **`LB_TO_KG = 0.45359237`**. UI `kg ↔ lb` toggles convert strictly at the input/presentation boundary and never mutate stored `weightKg` → **`0.000000` drift across `10×` consecutive unit toggles**.
2. **Per-hand dumbbell/kettlebell entry (`loadMultiplier = 2`)**: For bilateral DB, KB, and independent dual-cable lifts, users log the weight of **one implement** (`loadMultiplier = 2`), matching Strong/Hevy mental models (`25 kg/hand × 10 → m_eff = 50 kg, rawVol = 500 kg`, matching a `50 kg` barbell). Single-implement bilateral lifts (barbell, EZ-bar, Smith machine, machine stack, two-hand landmine) use `loadMultiplier = 1`.
3. **Unilateral limb symmetry invariant (`left + right === both`)**: `side?: 'both' | 'left' | 'right'` (default `'both'`). `sideFactor = 2` iff `laterality === 'unilateral' && (side ?? 'both') === 'both'`, else `1`. Logging separate `'left'` and `'right'` rows produces identical `rawVol` and `EV` to one `'both'` row at equal weight/reps. Cross-shuffle transfer evaluates `e1RM_eff` on the bilateral-equivalent basis (`side = 'both'`).
4. **Holds & loaded carries (`loggingUnit: 'reps' | 'seconds' | 'meters'`, `RES-001` §5.5)**: `LoggedSet.reps` stores seconds for holds (`plank`, `side_plank`, `dead_hang`) and meters for carries (`farmers_carry`, `suitcase_carry`, `kb_rack_carry`, `trap_bar_carry`, `zercher_carry`). `repEquiv = s.reps` for `'reps'`, and **`s.reps / 10.0`** for `'seconds'` and `'meters'`. Non-rep lifts are **excluded from Epley e1RM and PRs** (`φ_int = 1.00` unless `rpe`/`rir` is logged). Verified: `60s` Plank (`BW = 75 kg, bwRatio = 0.64, κ = 1.00`) → `repEquiv = 6.0`, `EV = 288.0 kg-eq`; `40m` Farmers Carry (`25 kg/hand, lm = 2, κ = 1.05`) → `repEquiv = 4.0`, `EV = 210.0 kg-eq` (eliminating 10× inflation).
5. **Bodyweight & assisted mass formula**:

```text
m_eff(e, s) = sideFactor(e, s) * (
    s.weightKg * e.loadMultiplier                     if loadType === 'external'
  | max(0, e.bodyweightRatio * BW + s.weightKg)       if loadType === 'bodyweight'
  | max(0, e.bodyweightRatio * BW - s.weightKg)       if loadType === 'assisted'
)
```

   Over-assistance (`assistKg >= bwRatio × BW`) clamps cleanly to `0.0 kg` with zero `NaN`. Dashboard Total Volume (`FR-DYN-001`) sums `m_eff × reps` so calisthenics-heavy sessions never render `0`.
6. **Literature-grounded `bodyweightRatio` priors**:
   - Full Floor Push-Up (`bodyweight`): **`0.64`** (Ebben et al., 2011; Suprak et al., 2011 static `~69–75%` BM).
   - Pull-Up / Chin-Up (`bodyweight` / `assisted`): **`0.93`** (de Leva, 1996 segment inertia minus hands/forearms).
   - Parallel-Bar Dip (`bodyweight` / `assisted`): **`0.90`**.
   - Supporting heuristic priors: Inverted Row `0.60`, Bodyweight Squat / Lunge `0.78`.
7. **PO-confirmed Bodyweight input placement**:
   - **`P0` (`v1.0.0`)**: Silent sex-neutral default **`REF_BODYWEIGHT_KG = 75.0 kg`** (`165.3 lb`) plus an optional `Bodyweight` field in Settings — zero onboarding friction (`FR-PRF-001`).
   - **`P1` (`v1.1.0`)**: Add a lightweight, skippable **Bodyweight onboarding screen** for optional personalization.

---

### 2.4 `OD-07` — Cross-Engine Seeded PRNG (`NFR-SAFE-002`)

Every randomized decision inside `src/domain/` (shuffle candidate sampling, tie-breaking, *Shuffle Again* exploration) must produce bit-identical sequences across Node V8, iOS Hermes, Android Hermes, and a future `v2.0` Node backend.

We standardize on **FNV-1a 32-bit UTF-8 hashing** (`fnv1a32`) feeding **`mulberry32`**, implemented strictly with `Math.imul` and unsigned 32-bit shifts (`>>> 0`) — zero `BigInt`, zero `TextEncoder` runtime assumptions, zero `Math.random()`, and zero `Date.now()` inside `src/domain/`.

```ts
// src/domain/prng.ts
// Implements: OD-07, NFR-SAFE-002, NFR-PLAT-002

/** Deterministic FNV-1a 32-bit hash over UTF-8 bytes of `seedString` (returns uint32). */
export function fnv1a32(seedString: string): number {
  let hash = 0x811c9dc5;
  const mix = (byte: number): void => {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193);
  };
  for (let i = 0; i < seedString.length; i++) {
    let code = seedString.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < seedString.length) {
      const next = seedString.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = ((code - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
        i++;
      }
    }
    if (code <= 0x7f) {
      mix(code);
    } else if (code <= 0x7ff) {
      mix(0xc0 | (code >> 6));
      mix(0x80 | (code & 0x3f));
    } else if (code <= 0xffff) {
      mix(0xe0 | (code >> 12));
      mix(0x80 | ((code >> 6) & 0x3f));
      mix(0x80 | (code & 0x3f));
    } else {
      mix(0xf0 | (code >> 18));
      mix(0x80 | ((code >> 12) & 0x3f));
      mix(0x80 | ((code >> 6) & 0x3f));
      mix(0x80 | (code & 0x3f));
    }
  }
  return hash >>> 0;
}

/** Deterministic 32-bit PRNG yielding floats uniformly in [0, 1). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

- **Canonical seed strings**: Callers compose explicit, replayable seeds (e.g., `routineId:sessionCounter:shuffleAttempt`). Timestamps are injected as ISO-8601 UTC strings from outside `src/domain/`.
- **Verified Node `v22` golden vectors**:
  - `fnv1a32("") === 0x811c9dc5`
  - `fnv1a32("foobar") === 0xbf9cf968`
  - `fnv1a32("workout-shuffler:v1:seed") === 0x29d3ab28` (`701737768`), first 3 `mulberry32` outputs: `[0.1577230147086084, 0.17998701822943985, 0.23468970437534153]`
- **Lint boundary**: ESLint bans `Math.random`, `Date.now`, and zero-arg `new Date()` anywhere under `src/domain/`.

---

## 3. Alternatives Considered & Trade-offs

| Decision Area | Rejected Alternative | Why Rejected |
| --- | --- | --- |
| **Scoring Curve** | Linear clipping (`clamp(R × 80, 0, 100)`) | Hard cliff at `R = 1.25` loses PR differentiation and encourages junk-volume saturation. |
| **Scoring Curve** | Z-score normalization | Unbounded, unintuitive negatives, sensitive to tiny cold-start sample variance. |
| **Scoring Curve** | `Math.exp` / logistic sigmoid | Introduces transcendental libm rounding variance between Node V8 and iOS/Android Hermes (`NFR-SAFE-002`). |
| **Cross-Exercise Scaling** | `m × n` pairwise exercise lookup matrix | Scales `O(N²)` (~`4,700+` pairs at `C = 97`, `> 110K` at `C = 500`), impossible to audit or expand safely for `FR-LIB-005`. Decomposed `κ_e` scales `O(N)`. |
| **DB/KB Logging** | Total combined dumbbell weight entry | Forces mental doubling (`2 × 27.5 → 55 lb`), causes gym logging errors, and breaks Hevy/Strong muscle memory. |
| **Warm-Up Handling** | Explicit `setType` toggle (`warm-up` / `working`) | Excluded from `BRD v1.4.0`; adds logging friction when continuous `φ_int` already dampens light warm-ups to `~37.5%` EV. |
| **PRNG** | `Math.random()` / `crypto.getRandomValues()` | Non-seedable; fails `NFR-SAFE-002` reproducible shuffles and golden tests. |
| **PRNG** | `PCG64` using `BigInt` | Slow/heap-allocating on Hermes mobile JS engines and unnecessary for bounded shuffle candidate selection (`B = 32`, `K <= 10`). |
| **Bodyweight Input** | Mandatory `P0` onboarding bodyweight step | Adds first-run friction conflicting with `FR-PRF-001`; silent `75.0 kg` default + optional Settings (`P0`) and skippable onboarding (`P1`) balances accuracy and UX. |

---

## 4. Consequences, Risks & Verification

### Consequences
- **Positive**: Exact `O(N)` catalog extensibility (including `P1` online CDN expansion `FR-LIB-005`); zero-drift `FR-DAT-004` rollups (`scoreBps`); single pure-TS domain module shared across Node CI, Hermes, and `v2.0` backend; zero-friction warm-up and bodyweight handling; clear `+34.29 pt` separation between healthy adaptation dips and 3-month plateaus.
- **Accepted Trade-offs**: `κ_e` priors and `bodyweightRatio` defaults (`0.64`/`0.93`/`0.90`) are population averages that may be off by `±10%` for individual limb lengths — mitigated by the Hill curve's `±5.0 pt` drift cushion (`76.35–82.83`) and future `v2.0` opt-in telemetry recalibration.
- **Risks & Mitigations**: *Gaming `P1` freshness* is mitigated by the 6-layer anti-gaming matrix (§2.2A). *Cross-engine float drift* is mitigated by pure rational math, integer `scoreBps`, and `Math.imul`/`>>> 0` PRNG primitives.

### Verification Gates (`EVAL-DYN-001` — Hard CI Blocker)

Per `docs/BRD.md` §8.4 and `RES-003` §4.4, `evals/` enforces **`>= 95%` calibration accuracy** on `P0` cross-shuffle effort-equivalence pairs and **`>= 95%` Precision / `>= 95%` Recall** on `P1` freshness band classification.

| Gate Range | Phase | Coverage (`DYN-G01..G20`) |
| --- | --- | --- |
| `DYN-G01..G06` | `P0` | `IBP 1,000 lb` anchor (`80.00`); `LMP_1A 500 lb` no-RPE (`79.92`) & `RPE 8 === RIR 2` (`79.94`); under-effort `350 lb` (`58.49`); progressive `600 lb` (`87.39`); `LMP_2H 500 lb` (`70.89`) & `591 lb` (`79.97`). |
| `DYN-G07..G09` | `P0` | Unilateral `left + right === both` symmetry; over-assisted pull-up clamps cleanly to `0.0` with zero `NaN`; `10×` `kg ↔ lb` toggle yields `0` drift in `weightKg` and `scoreBps` (`FR-DAT-002`). |
| `DYN-G10..G12` | `P0` | Cold start (`S0 → null`, `S1(1) < 35`, `S1(12) === 80.00`, `S2` damped); `+ Add Exercise` unmatched cap (`R <= 0.650`, `score <= 63.00`); `FR-DAT-004` 50-session pruning exact (`abs(avgAfter - avgBefore) === 0`). |
| `DYN-G13..G18` | `P1` | `T1` 3-mo stall (`48.00`, `low`, `'stagnation'`, `swap_w = 1.40`); `T2`/`T3` 1-wk post-shuffle (`88.00`/`82.29`, `high`, `T3 − T1 >= 30.0`); `T4` `+3.5%` progressing exemption (`P_stall === 0`); `T5` zero-effort (`'low_effort'`); `T6`/`T7` ping-pong & hopper (`B_fresh === 0`); `T8` 90-day hiatus (`P_stall === 0`). |
| `DYN-G19` | `P1` | `FR-RTN-003` agonist `45s` superset passes `±15%` (`−1.18%`); undersized `2×8` warns/rejects (`−52.24%`). |
| `DYN-G20` | `P0` | `loggingUnit` (`60s` Plank → `repEquiv = 6.0`, `EV = 288.0 kg-eq`; `40m` Farmers Carry → `repEquiv = 4.0`, `EV = 210.0 kg-eq`), excluded from Epley e1RM / PRs. |

**Property-Based Tests (`fast-check`, `>= 1,000` runs each)** in `pnpm run ci`:
1. **Boundedness & finiteness**: `0 <= score <= 100`, `Number.isInteger(scoreBps)`, zero `NaN`/`Infinity`.
2. **Monotonicity**: Increasing `weightKg`, `reps` (up to `30`), or `rpe` never decreases `EV` or `E_score`.
3. **Determinism (`NFR-SAFE-002`)**: Identical input snapshots yield deeply equal `DynamicismRecordDTO`; identical `seedString` yields identical `fnv1a32` + `mulberry32` sequences across Node CI and Hermes smoke checks.
4. **Monotonic `swapPriorityWeight`**: Non-decreasing across flat-trend `Weeks 0..14` (continuous at `D = 60.0 → 1.25`).
5. **Unit round-trip (`FR-DAT-002`)**: `10×` `kg ↔ lb` UI toggles preserve stored `weightKg` and `scoreBps` bit-identically.
