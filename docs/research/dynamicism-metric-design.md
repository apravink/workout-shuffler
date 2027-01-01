# Research & Mathematical Specification: Dynamicism Metric (`RES-003`)

---

## 0. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Deliverable ID** | `RES-003` |
| **Title** | Dynamicism Metric — Cross-Shuffle Effort Equivalence & Adaptation-Window Freshness Specification |
| **Status** | Product-Owner Reviewed — Ready for `ADR-003` |
| **Authoring Date** | 2027-01-01 |
| **Target ADR / Spec** | `ADR-003` → `specs/05-dashboard-dynamicism/` |
| **BRD Baseline** | [`docs/BRD.md`](../BRD.md) (`v1.4.0`) |
| **Design Alignment** | [`docs/design/design-spec.md`](../design/design-spec.md) (`DES-001` Theme Kit `v1.1.0`, [`tokens.json`](../design/tokens.json) — `0–100` tabular numerals, monochrome discipline, `status.caution` orange for `< 50`) |
| **Covered Requirements** | `FR-DYN-001`, `FR-DYN-002`, `FR-DYN-003`, `FR-DYN-004`, `FR-DYN-005`, `FR-DYN-006`, `FR-LOG-002`, `FR-LOG-005`, `FR-LOG-006`, `FR-RTN-003`, `FR-SHF-004`, `FR-SHF-005`, `FR-DAT-002`, `FR-DAT-004`, `NFR-SAFE-002`, `NFR-PLAT-002`, `NFR-PLAT-004` |
| **Eval & Decision Gates** | `EVAL-DYN-001`, `OD-03`, `OD-05` *(PO-confirmed: silent `REF_BODYWEIGHT_KG = 75.0 kg` default + optional Settings field in `P0`; skippable Bodyweight onboarding screen in `P1`)* |

### Strict BRD `v1.4.0` Scope Compliance

This specification strictly excludes every concept removed from `BRD v1.4.0`:
- **No `setType` classification**: Every completed set (`completed === true && reps >= 1`) enters the calculation uniformly. Light warm-up sets are naturally down-weighted by continuous load/intensity math rather than manual set-type tags.
- **Zero removed domain concepts**: No `EquipmentProfile` / equipment profiles, no injury or joint-stress exclusions, no tempo or technique-cue fields, no user-selected shuffle modes, no per-pair rationale prose, no routine archive/restore, and no end-user BYOK API-key toggles.
- **Pure, deterministic, transport-agnostic TypeScript**: Zero React Native, Expo, or native dependencies (`NFR-PLAT-002`); zero `Math.random()`, wall-clock `Date.now()`, or transcendental `Math.pow` / `Math.exp` / `Math.log` calls in the scoring core so Node CI, iOS Hermes, Android Hermes, and a future `v2.0` TypeScript/Node backend produce byte-identical outputs (`NFR-SAFE-002`, `NFR-PLAT-004`).

---

## 1. Executive Summary & Architectural Overview

Standard lifting trackers fail under exercise shuffling in two ways (`docs/BRD.md` Section 2.1):

1. **Broken cross-exercise comparison (`P0`)**: Raw tonnage (`weight × reps`) collapses when a lifter shuffles from a high-leverage bilateral barbell lift (e.g., `1,000 lb` total volume on Incline Barbell Bench Press) to a lower-raw-load, higher-stabilization variation (e.g., `500 lb` total volume on Landmine Press), making equal effort look like a `-50%` regression.
2. **Conflated stagnation vs. adaptation (`P1`)**: Naive plateau detectors cannot separate a **3-month unshuffled rut** (diminishing returns — should prompt a shuffle) from a **1-week post-shuffle dip** (healthy neuromuscular and stabilizer ramp-up — should *not* alarm the lifter).

**Dynamicism** solves both problems inside a single bounded **`0–100`** metric displayed as crisp integer tabular numerals (matching the approved `DES-001` hero scores such as `79`, `82`, `84`, `86`, `87`):

- **`P0` (`FR-DYN-002`) — Effort-Equivalence Score** \(E_{\text{score}} \in [0, 100]\): Converts completed sets across biomechanically distinct lifts onto a common **anchor-equivalent volume** scale (`effortEquivalentVolumeKg`, EV), compares it to a rolling personal baseline (`EV_base`), and maps the effort ratio \(R = \text{EV} / \text{EV}_{\text{base}}\) through a smooth, rational Hill curve anchored at **parity = `80`**.
- **`P1` (`FR-DYN-003`, `FR-DYN-004`) — Adaptation-Window Freshness & Stagnation Adjustment**: Adjusts \(E_{\text{score}}\) with a bounded novelty grace bonus \(B_{\text{fresh}} \in [0, +8]\) and a `C1`-continuous stagnation decay penalty \(P_{\text{stall}} \in [0, 32]\) (plus mild regression penalty \(P_{\text{reg}} \in [0, 10]\)), separating a **3-month unshuffled stall (`48.0` → `low` band)** from a **1-week post-shuffle `-15%` dip (`82.29` → `high` band)** by **+34.3 points**, while enforcing multi-layer anti-gaming checks.

```mermaid
flowchart LR
    A["Completed LoggedSet[]<br/>(no setType filter)"] --> B["Effective Mass m_eff<br/>(OD-05: BW / Assisted / DB / Uni)"]
    B --> C["Biomechanical Multiplier kappa_e<br/>(lev × stab × uni × rom)"]
    C --> D["Intensity Factor phi_int<br/>(RPE/RIR or Epley ratio)"]
    D --> E["Normalized EV (kg-eq)<br/>(additive across sets & supersets)"]
    E --> F["Effort Ratio R = EV / EV_base<br/>(Tier 1/2/3 + Cold-Start)"]
    F --> G["P0 Effort Score E_score<br/>100·R² / (R² + 0.25) ∈ [0, 100]"]
    G --> H["P1 Freshness & Stall Layer<br/>+B_fresh − P_stall − P_reg"]
    H --> I["DynamicismRecord<br/>(score, band, lowBandReason, swap_w)"]
    I --> J["Dashboard Rollup (FR-DYN-001 / DAT-004)<br/>& Shuffle Weighting (FR-SHF-005)"]
```

### Summary of Open Decisions Resolved (`OD-03`, `OD-05`)

| Open Decision | Recommended Resolution | Rationale |
| --- | --- | --- |
| **`OD-03` — Scale & Anchors** | Bounded `[0, 100]` scale, stored internally as rounded hundredths (`scoreBps = round(score × 100)`) and displayed as integer (`Math.round`). Baseline parity `R = 1.00` maps to **`80`**. | Intuitive (avoids `50` looking like an "F" grade), matches `DES-001` mocks (`79–87`), leaves headroom (`81–100`) for PRs, and ensures exact zero-drift `sum/count` rollups for `FR-DAT-004`. |
| **`OD-03` — Freshness Bands** | `high`: **`>= 78`** · `normal`: **`60–77.99`** · `low`: **`< 60`** with structured `lowBandReason` (`'stagnation' \| 'low_effort' \| 'regression'`). | Clean separation between fresh post-shuffle dips (`82–88`, `high`) and 3-month unshuffled stalls (`48`, `low`), without mislabeling a brand-new low-effort day as a 3-month plateau. |
| **`OD-05` — Bodyweight & Assisted** | Optional `userBodyweightKg` (fallback `REF_BODYWEIGHT_KG = 75.0 kg` when unset); **Confirmed PO decision**: keep silent `75.0 kg` default (plus optional Settings field) in **`P0`**, and add a lightweight, skippable **Bodyweight onboarding screen in `P1`**. `m_eff = max(0, bwRatio × BW + addedKg)` for `bodyweight`, `max(0, bwRatio × BW − assistKg)` for `assisted`. | Delivers zero onboarding friction in `P0` (`FR-PRF-001`) and optional personalization in `P1`, while preventing bodyweight lifts from registering zero volume; literature-grounded `bwRatio` defaults. |
| **`OD-05` — Dumbbell & Unilateral** | **Per-hand entry** (`loadMultiplier = 2` for bilateral DB/KB/dual-cable implements) + optional `side?: 'both' \| 'left' \| 'right'` (default `'both'`, `sideFactor = 2` for unilateral exercises). | Matches real-world gym logging (Strong/Hevy mental model); proves `left + right === both` identically with zero double-counting. |

---

## 2. Part 1 — `P0` Cross-Shuffle Effort Equivalence (`FR-DYN-002`)

### 2.1 Canonical Units, Completed-Set Rule & Lossless Conversion (`FR-DAT-002`)

1. **Canonical internal mass**: All weights are stored in kilograms (`weightKg`, recommended integer grams `weightGrams` internally or exact canonical decimal `weightKg`). Display conversion uses the exact international avoirdupois constant `LB_TO_KG = 0.45359237`. Because UI toggles (`kg ↔ lb`) convert solely at the input/presentation boundary and **never mutate stored `weightKg`**, 10 consecutive unit toggles yield **`0.000000` drift**.
2. **Included sets**: A set \(s\) participates iff `s.completed === true && s.reps >= 1`. There is **no `setType` filter**. Warm-up sets entered as completed sets contribute reduced credit automatically via the relative-intensity factor \(\phi_{\text{int}}(s)\) (Section 2.4).
3. **Epley e1RM with high-rep endurance taper**: `BRD` Section 5.2 specifies Epley for Personal Record (PR) tracking over `1 <= reps <= 15`. To score muscular endurance sets (`16–30+` reps, e.g., `Endurance` routines from `RES-001`) continuously without Brzycki's hyperbolic blowup, internal Dynamicism intensity estimation uses:

$$
\text{m}_{\text{rep}}(r) = \begin{cases}
1.0 & r \le 1 \\
1.0 + \frac{r}{30} & 2 \le r \le 15 \\
1.5 + \frac{\min(r, 30) - 15}{60} & r > 15
\end{cases}
\qquad
\text{e1RM}_{\text{eff}}(m, r) = m \cdot \text{m}_{\text{rep}}(r)
$$

Check values: `1 rep → 1.0000`, `5 → 1.1667`, `10 → 1.3333`, `15 → 1.5000`, `20 → 1.5833`, `25 → 1.6667`, `30+ → 1.7500` (capped flat beyond 30 reps to prevent junk high-rep inflation). *PR detection strictly retains the `1 <= reps <= 15` Epley rule from `BRD` Section 5.2.*

4. **Isometric Holds & Loaded Carries (`RES-001` §5.5 Compatibility)**: Because `P0` keeps `LoggedSet` uniform (`weightKg`, `reps`, optional `rpe`/`rir`) without a `setType` selector or per-set timer mode, `RES-001` stores hold duration in **seconds** (`plank`, `side_plank`, `dead_hang`) and carry distance in **meters** (`farmers_carry`, `suitcase_carry`, `kb_rack_carry`, `trap_bar_carry`, `zercher_carry`) inside `LoggedSet.reps`. Each catalog exercise declares `loggingUnit: 'reps' | 'seconds' | 'meters'` (default `'reps'`) so a `60s` plank or `40m` carry **never** scores as `60` or `40` dynamic repetitions:
   - **`repEquiv(e, s)`**: `s.reps` for `'reps'`, **`s.reps / 10.0`** for `'seconds'` (`10s` isometric ≈ `1` rep-equivalent), and **`s.reps / 10.0`** for `'meters'` (`10m` loaded carry ≈ `1` rep-equivalent).
   - **Epley e1RM exclusion**: Exercises with `loggingUnit !== 'reps'` are **excluded** from Epley e1RM and PR e1RM calculation; `φ_int(s)` defaults to `1.00` unless `rpe` or `rir` is explicitly logged.
   - *Python-verified examples*: `60s` Plank (`BW = 75 kg`, `bwRatio = 0.64`, `κ = 1.00`) → `repEquiv = 6.0`, **`EV = 288.0 kg-eq`** (preventing naive `2,880.0 kg-eq` 10× inflation); `40m` Farmers Carry (`25 kg/hand`, `lm = 2`, `κ = 1.05`) → `repEquiv = 4.0`, **`EV = 210.0 kg-eq`** (preventing naive `2,100.0 kg-eq` 10× inflation). Progress tracking compares `EV` directly against prior `EV` on the same lift/unit.

---

### 2.2 Effective Physical Mass & `OD-05` Load Conventions

For completed set \(s\) on exercise \(e\) with user bodyweight \(\text{BW}\) (defaulting to sex-neutral reference `REF_BODYWEIGHT_KG = 75.0 kg` / `165.3 lb` when omitted — **confirmed `OD-05` decision**: silent `75.0 kg` default plus optional Settings field in **`P0`**, and a lightweight, skippable **Bodyweight onboarding screen in `P1`**):

$$
\text{sideFactor}(e, s) = \begin{cases}
2 & e.\text{laterality} = \text{'unilateral'} \;\land\; (s.\text{side} \text{ ?? 'both'}) = \text{'both'} \\
1 & \text{otherwise}
\end{cases}
$$

$$
m_{\text{eff}}(e, s) = \text{sideFactor}(e, s) \cdot \begin{cases}
s.\text{weightKg} \cdot e.\text{loadMultiplier} & e.\text{loadType} = \text{'external'} \\
\max(0,\; e.\text{bodyweightRatio} \cdot \text{BW} + s.\text{weightKg}) & e.\text{loadType} = \text{'bodyweight'} \\
\max(0,\; e.\text{bodyweightRatio} \cdot \text{BW} - s.\text{weightKg}) & e.\text{loadType} = \text{'assisted'}
\end{cases}
$$

**Per-hand vs. total dumbbell convention**:
- **Recommended default (`per_hand`)**: For bilateral dumbbell, kettlebell, or independent dual-cable lifts (`Flat Dumbbell Bench Press`, `Seated DB Overhead Press`, `Flat DB Fly`, `Bent-Over DB Row`), the lifter logs the **weight of one implement** and `e.loadMultiplier = 2`. Entering `25 kg × 10 reps` records `m_eff = 50 kg` and `rawVol = 500 kg` — matching a barbell bench press of `50 kg × 10 reps`.
- **Single-implement bilateral lifts** (barbell, EZ-bar, Smith machine, selectorized stack, two-hand landmine): `e.loadMultiplier = 1`.
- **Alternative rejected (`total` entry)**: Requiring lifters to mentally double `2 × 27.5 lb` into `55 lb` causes gym logging errors and diverges from dominant apps (Hevy, Strong). If `weightInputConvention` is ever exposed, conversion stays at the input boundary.
- **Unilateral limb symmetry invariant**: Logging 1 row with `side = 'both'` (`sideFactor = 2`) produces bit-identical `rawVol` and `EV` to logging separate `'left'` and `'right'` rows (`sideFactor = 1` each) with equal weight and reps.
- **Bilateral-equivalent e1RM basis**: When computing \(\text{e1RM}_{\text{eff}}\) for cross-shuffle transfer on a unilateral lift, we evaluate at `side = 'both'` (`m_1rm = 2 × m_arm`), so a single-arm press of `25 lb/arm × 10` (`e1RM_bilat = 66.67 lb`) and a two-hand press of `50 lb × 10` (`e1RM = 66.67 lb`) share the exact same basis.

**Literature-grounded `bodyweightRatio` priors** (vertical ground-reaction / segment-inertia mass moved):

| Exercise Class | `loadType` | `bodyweightRatio` | Grounding & Notes |
| --- | --- | --- | --- |
| Full Floor Push-Up | `bodyweight` | `0.64` | Ebben et al. (2011) peak floor share `~64%` BM (Suprak et al., 2011 static `69%` up / `75%` down); `0.64` is a conservative dynamic average. |
| Pull-Up / Chin-Up (Strict) | `bodyweight` | `0.93` | Total BM minus hands/forearms (`~4–4.5%` BM per de Leva, 1996) and small shoulder-girdle segment offset (`~0.93–0.95` moved). |
| Parallel-Bar Dip | `bodyweight` | `0.90` | Total BM minus forearms/hands and slight wrist-pivot support (~`0.90–0.92`). |
| Assisted Pull-Up / Dip Machine | `assisted` | `0.93` / `0.90` | `s.weightKg` stores counterweight assistance; over-assistance (`assistKg >= bwRatio × BW`) clamps cleanly to `0.0 kg` with zero `NaN`. |
| Inverted Row (feet on floor) | `bodyweight` | `0.60` | Similar lever angle to floor push-up (initial heuristic prior). |
| Bodyweight Squat / Lunge | `bodyweight` | `0.78` | Excludes lower-leg/foot mass (~`0.10–0.12` BM) + reduced CoM lift fraction (initial heuristic prior). |

*Python verification (`BW = 75 kg` baseline vs. `90 kg`, weighted, assisted, over-assisted, DB vs. BB):*

| Test Case | `m_eff` (kg) | `rawVol` (kg) | \(\kappa_e\) | `EV` (kg-eq) |
| --- | --- | --- | --- | --- |
| Push-Up (`BW = 75 kg`, 15 reps) | `48.00` | `720.0` | `1.1200` | `806.4` |
| Push-Up (`BW = 90 kg`, 15 reps) | `57.60` | `864.0` | `1.1200` | `967.7` |
| Push-Up (`BW = 75 kg + 20 kg` plate, 10 reps) | `68.00` | `680.0` | `1.1200` | `761.6` |
| Pull-Up (`BW = 75 kg`, 8 reps) | `69.75` | `558.0` | `1.1000` | `613.8` |
| Pull-Up (`BW = 75 kg + 15 kg` belt, 6 reps) | `84.75` | `508.5` | `1.1000` | `559.4` |
| Assisted Pull-Up (`BW = 75 kg − 25 kg`, 10 reps) | `44.75` | `447.5` | `0.8550` | `382.6` |
| Assisted Pull-Up over-assist (`−80 kg`, 10 reps) | `0.00` | `0.0` | `0.8550` | `0.0` |
| DB Bench (`25 kg/hand × 10`, `loadMultiplier = 2`) | `50.00` | `500.0` | `1.2701` | `635.0` |
| Flat BB Bench (`50 kg × 10`, `loadMultiplier = 1`) | `50.00` | `500.0` | `1.0000` | `500.0` |

*Note on `FR-DYN-001` Total Volume Lifted*: Display Total Volume sums `m_eff × reps` (or external-only `weightKg × reps` — recommended: **`m_eff × reps`** so calisthenics-heavy sessions never show `0` volume; disclose bodyweight default `75.0 kg` / optional Settings field in **`P0`** with zero onboarding friction, followed by a lightweight, skippable **Bodyweight onboarding screen in `P1`**).

---

### 2.3 Multi-Dimensional Biomechanical Equivalence Multiplier (\(\kappa_e\)) & Muscle Overlap (\(\mu\))

Each catalog exercise carries a static, validated `equivalenceFactors` struct anchored at **`1.00`** for the canonical bilateral barbell compound lift of each movement pattern (`Flat Barbell Bench Press`, `Barbell Back Squat`, `Standing Barbell Overhead Press`, `Barbell Bent-Over Row`, etc.):

$$
\kappa_e = \text{clamp}\!\left(\lambda_{\text{lev}, e} \cdot \sigma_{\text{stab}, e} \cdot \nu_{\text{uni}, e} \cdot \rho_{\text{rom}, e},\;\; 0.40,\;\; 3.00\right)
$$

| Dimension | Symbol | Bounds | Physical / Neuromuscular Meaning (No Double-Counting) |
| --- | --- | --- | --- |
| **Biomechanical Leverage & Prime-Mover Load Ratio** | \(\lambda_{\text{lev}, e}\) | `[0.50, 2.20]` | Force-line angle, moment-arm disadvantage, machine/sled mechanical advantage (e.g., `45°` leg press \(\sin 45^\circ \approx 0.71\)), and prime-mover cross-sectional recruitment relative to the pattern anchor. |
| **Stabilization Demand** | \(\sigma_{\text{stab}, e}\) | `[0.80, 1.45]` | Trunk/core, scapular, and joint stabilizer tax relative to anchor (machine/chest-supported `0.80–0.90`, supine bench/rack `1.00`, free DB/standing `1.10–1.22`, half-kneeling/single-arm anti-rotation `1.25–1.35`). |
| **Unilateral Neuromuscular Coordination** | \(\nu_{\text{uni}, e}\) | `[1.00, 1.15]` | Anti-lateral-flexion / anti-rotation control and asymmetric motor demand (`1.00` bilateral, `1.08–1.12` unilateral). Does **not** double reps (handled by `sideFactor`) and accounts for the net balance against minor bilateral-deficit load offsets (cf. PMC9331349, PMC10133687). |
| **ROM / Mechanical Work Factor** | \(\rho_{\text{rom}, e}\) | `[0.70, 1.30]` | Normalized load displacement / arc length relative to anchor (partial/board press `0.75`, standard barbell `1.00`, deep DB stretch or continuous scapular-protraction landmine arc `1.05–1.15`). |

**Why we decompose instead of using one opaque constant**: A common error in fitness apps is multiplying an empirical strength-standard ratio (e.g., `Incline / Landmine = 1.8×`) *on top of* stabilization and unilateral factors — double-counting the same handicap and yielding inflated `3.0×+` multipliers. Decomposing \(\kappa_e\) into orthogonal physical/neural factors prevents double-counting and remains auditable in catalog reviews (`FR-LIB-001`).

**Muscle Recruitment Overlap** \(\mu(a, b) \in [0, 1]\) (used for cross-shuffle transfer gating, `P1` novelty magnitude, and `FR-RTN-003` superset grouping):

Using primary muscles weighted `1.0` and secondary muscles weighted `0.4`, define weighted Jaccard similarity:

$$
\mu(a, b) = \frac{\sum_{m \in M} \min(w_{a, m},\; w_{b, m})}{\sum_{m \in M} \max(w_{a, m},\; w_{b, m})}
$$

**Honest Biomechanical Physics Check — Why Landmine Press Looks Half as Heavy as Incline Bench**:
A floor-pivoted barbell (`L ≈ 2.2 m`) actually reduces vertical static force at the sleeve to roughly `0.5 × M_bar + 0.9 × M_plates` times \(\cos\theta\) as the bar arcs upward — meaning raw vertical load is *smaller*, not larger! Lifters still work just as hard at ~`50–60%` of Incline Bench volume (`StrengthLevel` benchmarks: Beginner `41 lb vs 96 lb` [`0.43×`], Novice `77 lb vs 138 lb` [`0.56×`], Intermediate `126 lb vs 190 lb` [`0.66×`]) because of: (1) **missing bench support** shifting load into anterior-core / oblique / serratus anti-extension and anti-rotation stabilization (\(\sigma_{\text{stab}}\)), (2) **anterior-deltoid / upper-clavicular-pec line of force** with smaller sternal-pec leverage and loss of stretch-shortening rebound (\(\lambda_{\text{lev}}\)), (3) **unilateral asymmetry** in single-arm execution (\(\nu_{\text{uni}}\)), and (4) **longer upward-protraction arc ROM** (\(\rho_{\text{rom}}\)).

#### Sample Anchored `EquivalenceFactors` Reference Catalog (19 Core Lifts)

*Note: Anchors (`κ = 1.0000`) are calibrated priors; `v2.0` backend telemetry can empirically refit individual factors while preserving the exact contract.*

| Exercise | Pattern | `loadType` | `laterality` | `lm` | `bwRatio` | \(\lambda_{\text{lev}}\) | \(\sigma_{\text{stab}}\) | \(\nu_{\text{uni}}\) | \(\rho_{\text{rom}}\) | \(\kappa_e\) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Flat Barbell Bench Press *(anchor)* | `horizontal_push` | `external` | `bilateral` | `1` | `0.00` | `1.00` | `1.00` | `1.00` | `1.00` | **`1.0000`** |
| Incline Barbell Bench Press (30°) | `horizontal_push` | `external` | `bilateral` | `1` | `0.00` | `1.12` | `1.00` | `1.00` | `1.00` | **`1.1200`** |
| Flat Dumbbell Bench Press | `horizontal_push` | `external` | `bilateral` | `2` | `0.00` | `1.05` | `1.12` | `1.00` | `1.08` | **`1.2701`** |
| Two-Hand Landmine Press | `horizontal_push` | `external` | `bilateral` | `1` | `0.00` | `1.35` | `1.22` | `1.00` | `1.15` | **`1.8940`** |
| **Single-Arm Landmine Press** | `horizontal_push` | `external` | `unilateral` | `1` | `0.00` | `1.40` | `1.32` | `1.10` | `1.10` | **`2.2361`** |
| Push-Up (Floor) | `horizontal_push` | `bodyweight` | `bilateral` | `1` | `0.64` | `1.00` | `1.12` | `1.00` | `1.00` | **`1.1200`** |
| Barbell Back Squat *(anchor)* | `squat` | `external` | `bilateral` | `1` | `0.00` | `1.00` | `1.00` | `1.00` | `1.00` | **`1.0000`** |
| 45° Leg Press | `squat` | `external` | `bilateral` | `1` | `0.00` | `0.71` | `0.80` | `1.00` | `0.95` | **`0.5396`** |
| Bulgarian Split Squat (DB) | `lunge` | `external` | `unilateral` | `2` | `0.00` | `1.15` | `1.28` | `1.10` | `1.10` | **`1.7811`** |
| Barbell Romanian Deadlift | `hinge` | `external` | `bilateral` | `1` | `0.00` | `1.00` | `1.05` | `1.00` | `1.00` | **`1.0500`** |
| Standing Barbell OHP *(anchor)* | `vertical_push` | `external` | `bilateral` | `1` | `0.00` | `1.00` | `1.00` | `1.00` | `1.00` | **`1.0000`** |
| Seated DB Overhead Press | `vertical_push` | `external` | `bilateral` | `2` | `0.00` | `1.05` | `0.95` | `1.00` | `1.05` | **`1.0474`** |
| Barbell Bent-Over Row *(anchor)* | `horizontal_pull` | `external` | `bilateral` | `1` | `0.00` | `1.00` | `1.00` | `1.00` | `1.00` | **`1.0000`** |
| Bent-Over Dumbbell Row | `horizontal_pull` | `external` | `bilateral` | `2` | `0.00` | `1.05` | `1.15` | `1.00` | `1.05` | **`1.2679`** |
| Chest-Supported Machine Row | `horizontal_pull` | `external` | `bilateral` | `1` | `0.00` | `0.95` | `0.82` | `1.00` | `1.00` | **`0.7790`** |
| Pull-Up (Strict) | `vertical_pull` | `bodyweight` | `bilateral` | `1` | `0.93` | `1.00` | `1.10` | `1.00` | `1.00` | **`1.1000`** |
| Assisted Pull-Up Machine | `vertical_pull` | `assisted` | `bilateral` | `1` | `0.93` | `0.95` | `0.90` | `1.00` | `1.00` | **`0.8550`** |
| Flat Dumbbell Fly | `isolation` | `external` | `bilateral` | `2` | `0.00` | `1.65` | `1.10` | `1.00` | `1.12` | **`2.0328`** |
| Dumbbell Lateral Raise | `isolation` | `external` | `bilateral` | `2` | `0.00` | `1.95` | `1.10` | `1.00` | `1.05` | **`2.2523`** |

*Cross-pattern note*: Comparisons occur strictly via each user's **same-pattern / swapped-from baseline EV**, so high-\(\kappa\) isolation lifts (`Dumbbell Lateral Raise`) never masquerade as compound heavy lifts in raw tonnage comparisons.

---

### 2.4 Relative Intensity Factor (\(\phi_{\text{int}}\)) & Effort-Equivalent Volume (EV)

Pure tonnage rewards sloppy sub-maximal sets (`30% 1RM × 20`) equally with hard working sets (`75% 1RM × 10`). Grounded in RIR-based RPE autoregulation (Helms et al., 2016; Zourdos et al., 2016), \(\phi_{\text{int}}(s) \in [0.50, 1.15]\) scales each completed set by proximity to failure:

1. **Priority 1 — Optional `rpe` (`1–10`) or `rir` (`0–5`) logged on `LoggedSet`**:
   Define \(\text{RPE}_{\text{eff}} = s.\text{rpe} \text{ ?? } (10 - s.\text{rir})\), anchored at a standard hard working set (`RPE 8 / RIR 2 → 1.00`):

$$
\phi_{\text{int}}^{\text{RPE}}(s) = \text{clamp}\!\left(1.00 + 0.075 \cdot (\text{RPE}_{\text{eff}} - 8.0),\;\; 0.55,\;\; 1.15\right)
$$

   Key points: `RPE 10 (0 RIR) → 1.150` · `RPE 9 (1 RIR) → 1.075` · `RPE 8 (2 RIR) → 1.000` · `RPE 7 (3 RIR) → 0.925` · `RPE 6 (4 RIR) → 0.850` · `RPE 5 (5 RIR) → 0.775` · `RPE ≤ 2 → 0.550` floor.

2. **Priority 2 — No `rpe`/`rir` logged (most common gym case)**:
   Compare the set's bilateral-equivalent \(\text{e1RM}_{\text{eff}}(s)\) to the exercise's reference \(\text{e1RM}_{\text{ref}}(e)\) (using transferred baseline \(\text{e1RM}_{\text{ref}}(a) \cdot \kappa_a / \kappa_e\) when shuffling into a new exercise \(e\) from \(a\); `1.00` during cold start):

$$
\phi_{\text{int}}^{\text{noRPE}}(s) = \text{clamp}\!\left(0.50 + 0.50 \cdot \min\!\left(\frac{\text{e1RM}_{\text{eff}}(s)}{\text{e1RM}_{\text{ref}}(e)},\;\; 1.30\right),\;\; 0.50,\;\; 1.15\right)
$$

   - Matching baseline (`ratio = 1.00`) → `1.000`
   - Progressive `+5%` set (`ratio = 1.05`) → `1.025`
   - Light warm-up at `50%` of baseline (`ratio = 0.50`) → `0.750` (and combined with `0.5×` mass, contributes only `37.5%` of a working set — automatically dampening warm-ups with **zero `setType` toggle**!).

3. **Set & Exercise Effort-Equivalent Volume (EV, units: `kg-eq`)**:

$$
\text{EV}(s) = m_{\text{eff}}(e, s) \cdot \text{repEquiv}(e, s) \cdot \kappa_e \cdot \phi_{\text{int}}(s)
\qquad\qquad
\text{EV}_e(S) = \sum_{s \in S_e,\; s.\text{completed}} \text{EV}(s)
$$

---

### 2.5 Bounded `0–100` Session Dynamicism Score (`E_score`)

Let \(R = \text{EV}_{\text{session}} / \text{EV}_{\text{baseline}} \ge 0\). We map \(R\) to **`[0, 100]`** via a **rational Hill function** of order 2 (`K = 0.5`, `K² = 0.25`):

$$
E_{\text{score}}(R) = \begin{cases}
0 & R \le 0 \\
100 \cdot \frac{R^2}{R^2 + 0.25} & R > 0
\end{cases}
$$

**Why this exact curve beats linear clipping, z-scores, or `Math.exp` sigmoids**:
- **Zero transcendental functions**: Purely 2 multiplications, 1 addition, and 1 division — eliminates cross-engine floating-point drift between Node V8 and iOS/Android Hermes (`NFR-SAFE-002`).
- **Exact, memorable anchors**: `R = 0.00 → 0.00` · `R = 0.50 → 50.00` · **`R = 1.00 → 80.00`** · `R = 1.50 → 90.00`.
- **Natural upper saturation**: Smoothly approaches `100` without hard clipping, imposing diminishing marginal returns against junk-volume stacking (`R = 2.0 → 94.12`).
- **Visual alignment**: Steady-to-progressing sessions land in `79–88`, matching the approved `DES-001` static mocks (`01-dashboard.png`, `05-active-workout.png`, `06-summary-history.png`).

---

### 2.6 Illustrative Sanity Check: `1,000 lb` Incline Bench Press vs. `500 lb` Landmine Press

> **Architectural Scope Clarification (Resolved)**: This worked comparison is **purely an illustrative sanity check** — *not* a special-case pairwise heuristic or hardcoded exercise-pair rule. Dynamicism stores decomposed per-exercise `EquivalenceFactors` (\(\kappa_e\)) once per catalog entry, so effort-equivalence scoring scales **`O(N)` per exercise** across the catalog with **zero `m × n` pairwise lookup matrix** required. Both Single-Arm (`half_kneeling_landmine_press`) and Two-Hand (`landmine_press`) variants ship as distinct catalog entries in `RES-001`, each with its own static \(\kappa_e\).

**Setup**:
- **Baseline Session (`IBP`, `RES-001` slug: `incline_barbell_bench`)**: Incline Barbell Bench Press (30°), `100 lb × 10 reps` (`rawVol = 1,000.0 lb`, `e1RM = 133.33 lb`), `κ_IBP = 1.12 × 1.00 × 1.00 × 1.00 = 1.1200`, `ϕ_int = 1.0000`.
  - \(\text{EV}_{\text{IBP}} = 1{,}000 \times 1.1200 \times 1.0000 = \mathbf{1{,}120.00\text{ lb-eq}}\) (`508.02 kg-eq`), \(E_{\text{score}} = \mathbf{80.00}\).
  - *(Scale invariance: a 4-set workout of `4,000 lb` IBP vs. `2,000 lb` Landmine Press produces the exact same `R = 0.9974` and `E_score = 79.92`.)*
- **Shuffled Session — Primary Case (`LMP_1A`, `RES-001` slug: `half_kneeling_landmine_press`)**: **Single-Arm Standing/Half-Kneeling Landmine Press**, `laterality = 'unilateral'`, `side = 'both'` (or separate left/right rows summed identically — verified in Python). Muscle overlap with IBP: `IBP = {upper_chest: 1.0, mid_chest: 0.4, front_delt: 0.4, triceps: 0.4}`, `LMP_1A = {upper_chest: 1.0, front_delt: 1.0, triceps: 0.4, core: 0.4}` → \(\mu = 1.8 / 3.2 = \mathbf{0.5625}\).
  - \(\kappa_{\text{LMP\_1A}} = 1.40 \times 1.32 \times 1.10 \times 1.10 = \mathbf{2.2361}\) (`ratio vs. IBP = 1.9965×`).
  - Transferred baseline e1RM (bilateral-equiv): `133.33 × (1.1200 / 2.2361) = 66.78 lb` (`33.39 lb/arm`).
  - Exact raw parity volume matching `1,000 lb` IBP: **`500.88 lb`** (`500 lb` = `99.83%` of IBP).

| Case (`LMP_1A`, 10 reps/arm × 2 arms) | Load / Arm (lb) | Raw Vol (lb) | \(\phi_{\text{int}}\) | EV (lb-eq) | Ratio \(R\) | `E_score` | Interpretation |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Baseline: `IBP` (100 lb × 10)** | `50.0` *(bilat)* | **`1,000.0`** | `1.0000` | **`1,120.00`** | `1.0000` | **`80.00`** | Personal anchor |
| Under-effort (no RPE) | `17.5` | **`350.0`** | `0.8494` | `664.75` | `0.5935` | **`58.49`** | Clearly below parity (`−21.5 pts`) |
| Under-effort (`RPE 6` / `RIR 4`) | `17.5` | **`350.0`** | `0.8500` | `665.23` | `0.5940` | **`58.53`** | Matches inferred effort |
| **Equivalent-effort (no RPE)** | **`25.0`** | **`500.0`** | `0.9991` | **`1,117.06`** | **`0.9974`** | **`79.92`** | **Apples-to-apples parity (`−0.08 pts`)** |
| **Equivalent-effort (`RPE 8` / `RIR 2`)** | **`25.0`** | **`500.0`** | `1.0000` | **`1,118.04`** | **`0.9983`** | **`79.94`** | **Parity confirmed by RPE/RIR** |
| Equivalent raw load, pushed harder (`RPE 9`) | `25.0` | `500.0` | `1.0750` | `1,201.89` | `1.0731` | **`82.16`** | Rewards proximity to failure |
| Equivalent raw load, maximal (`RPE 10`) | `25.0` | `500.0` | `1.1500` | `1,285.75` | `1.1480` | **`84.05`** | Near-failure effort bump |
| Equivalent raw load, easy (`RPE 5`) | `25.0` | `500.0` | `0.7750` | `866.48` | `0.7736` | **`70.54`** | Penalizes easy effort transparently |
| **Progressive-effort (no RPE)** | **`30.0`** | **`600.0`** | `1.0990` | **`1,474.40`** | **`1.3164`** | **`87.39`** | **Rewards genuine overload (`+7.4 pts`)** |
| Progressive-effort (`RPE 9`) | `30.0` | `600.0` | `1.0750` | `1,442.27` | `1.2877` | **`86.90`** | Consistent progressive gain |

*(Note on rounding: exact unrounded `φ_int` for `Progressive-effort (no RPE)` is `1.098950`, displayed half-up as `1.0990`; `EV = 1,474.40 lb-eq` uses full precision.)*

**Variant Sensitivity — Two-Hand Standing Landmine Press (`LMP_2H`, `RES-001` slug: `landmine_press`)**:
Because a two-hand Landmine Press removes unilateral asymmetry (\(\nu_{\text{uni}} = 1.00\)) and lowers trunk anti-rotation demand (\(\sigma_{\text{stab}} = 1.22\), \(\lambda_{\text{lev}} = 1.35\), \(\rho_{\text{rom}} = 1.15\)), \(\kappa_{\text{LMP\_2H}} = \mathbf{1.8940}\) (`ratio vs. IBP = 1.6911×`, matching Novice `StrengthLevel` ratio `138/77 = 1.79×` closely):
- `350 lb` (`35 lb × 10`): `EV = 527.65`, `R = 0.4711`, **`E = 47.03`**
- `500 lb` (`50 lb × 10`): `EV = 873.89`, `R = 0.7803`, **`E = 70.89`** (`84.56%` of IBP — honestly lower than single-arm!)
- **`591 lb`** (`59.1 lb × 10`, exact parity `591.33 lb`): `EV = 1,119.08`, `R = 0.9992`, **`E = 79.97`**
- `600 lb` (`60 lb × 10`): `EV = 1,144.77`, `R = 1.0221`, **`E = 80.69`**

**Parameter Perturbation Sensitivity (`κ_LMP_1A` varied ±10%)**:
Even if catalog calibration for `LMP_1A` is off by `±10%`, the Hill curve cushions score drift cleanly:
- `-10%` → `R = 0.8984`, `E = 76.35` (`−3.65 pts`)
- `-5%` → `R = 0.9483`, `E = 78.25` (`−1.75 pts`)
- `0%` → `R = 0.9983`, `E = 79.94` (`−0.06 pts`)
- `+5%` → `R = 1.0482`, `E = 81.46` (`+1.46 pts`)
- `+10%` → `R = 1.0981`, `E = 82.83` (`+2.83 pts`)

All values remain strictly inside a `±5.0 pt` calibration band around `80.0` (`EVAL-DYN-001`).

---

### 2.7 Baseline Resolution, Cold-Start Behavior & `+ Add Exercise` Rules

For every session \(S\), baseline history is queried strictly from **prior completed sessions** (`completedAt < S.completedAt`, rolling window: last `90 days` or last `12` matching sessions, capped at `12`):

1. **Tier 1 — Direct history (`n_e >= 2`)**: `EV_base(e)` = exponentially weighted moving average (`α = 0.35`, newest weighted highest) of completed-session `EV_e` values for exercise `e`.
2. **Tier 2 — Shuffled / unfamiliar exercise (`n_e < 2`, pattern/slot history exists)**:
   - If `shuffleMetadata.changes` links `e` from `swappedFromExerciseId = a` with prior baseline: `EV_base_transfer(e) = EV_base(a)` (if `n_e === 1`, blend `0.5 × EV_e_prior + 0.5 × EV_base(a)`).
   - Otherwise, use the median `EV_base` across prior exercises sharing `e.movementPattern`.
3. **Tier 3 — Cold start (Sessions `0`, `1`, `2`)**:
   - **Session `0`** (Dashboard empty state, `FR-DYN-001`): `totalSessions = 0`, `totalVolumeKg = 0`, `avgDynamicism = null` (rendered `"—"`).
   - **Session `1`** (First-ever workout, zero prior history): Calibration baseline (`isColdStartBaseline = true`, `R = 1.00`), with a minimum-substance guard preventing 1-set test logs from earning `80`:
     `E_cold(1) = round2(80.0 × min(1.0, totalCompletedSets / 3))` → `1 set: 26.67` · `2 sets: 53.33` · **`3+ sets: 80.00`**.
   - **Session `2`** (`n = 1` prior session): Uses Session 1 directly with `0.75` calibration damping to soften noisy day-1 swings:
     `R_damped = max(0, 1.0 + 0.75 × (R_raw − 1.0))` → raw `0.70 → 70.61` (vs. `66.22` undamped), raw `0.90 → 77.39`, raw `1.00 → 80.00`, raw `1.15 → 83.20`.

**Session Aggregation & Mid-Session `+ Add Exercise` (`FR-LOG-006`)**:
Let \(S_{\text{plan}}\) be the planned/shuffled exercises in the session snapshot (skipped planned exercises stay in the denominator, preventing users from gaming higher scores by deleting hard lifts). For voluntary extra exercises added mid-session (`FR-LOG-006`):
- If `e` has Tier 1/2 history, add `EV_e` to numerator and `EV_base(e)` to denominator.
- If `e` is brand-new with zero prior history (`bonus_unmatched`), cap total unmatched bonus credit at **`0.15 × den_plan`** so adding 20 trivial curl sets cannot mask a skipped squat workout:

$$
R_{\text{session}}(S) = \frac{\sum_{e \in S_{\text{plan}} \cup S_{\text{matched}}} \text{EV}_e(S) + \min\!\left(\text{EV}_{\text{bonus\_unmatched}},\; 0.15 \cdot \text{EV}_{\text{plan\_base}}\right)}{\sum_{e \in S_{\text{plan}} \cup S_{\text{matched}}} \text{EV}_{\text{base}}(e)}
$$

*Python check*: Skipping half of a `4,000 EV` squat day (`2,000 EV` done) and adding `1,000 EV` of unmatched light curls yields `R = 0.750 (E = 69.23)` uncapped, but **`R = 0.650 (E = 62.83)`** under the `15%` cap.

*Why ratio-of-sums over mean of per-exercise scores*: Ratio-of-sums preserves exact **additivity** — making `FR-RTN-003` single-lift ↔ superset equivalence mathematically exact and ensuring every logged kg-eq maps transparently from set → exercise → session.

---

### 2.8 Dashboard Rollup & `FR-DAT-004` Routine-Deletion Compatibility

Per `FR-DYN-001` and `FR-DAT-004`, Dashboard **Average Workout Dynamicism** MUST remain lossless when a user deletes a routine and prunes its raw session rows into `RetainedRoutineMetrics`.

- Store each completed session's score as **exact integer hundredths** (`scoreBps = Math.round(score × 100)`, range `0..10000`), avoiding IEEE-754 summation drift over thousands of workouts.
- Dashboard aggregation:

$$
\overline{D}_{\text{dashboard}} = \begin{cases}
\text{null} \;\;(\text{display } \text{"—"}) & N_{\text{total}} = 0 \\
\frac{\sum_{i \in \mathcal{S}_{\text{live}}} D_{\text{bps}, i} + \sum_{r \in \mathcal{R}_{\text{retained}}} r.\text{dynamicismScoreSumBps}}{100 \cdot N_{\text{total}}} & N_{\text{total}} > 0
\end{cases}
$$

where \(N_{\text{total}} = |\mathcal{S}_{\text{live}}| + \sum_{r \in \mathcal{R}_{\text{retained}}} r.\text{dynamicismScoreCount}\). *(If persisting float `dynamicismScoreSum` in JSON backups per `BRD` Section 5.1, serialize `sumBps / 100` rounded to 2 decimals on export.)*

- **Atomic pruning invariant (`NFR-REL-002`)**: Deleting a routine with 50 completed sessions accumulates its `scoreBps` sum, count `50`, `totalVolumeKg`, and `bestE1rmByExercise` into `RetainedRoutineMetrics` before deleting the 50 raw session rows in one SQLite transaction. *Python verified*: 50 deleted + 5 live sessions yielded `avg_before = 76.941818`, `avg_after = 76.941818`, **`diff = 0.00e+00`**.
- **Historical edit/delete (`FR-DYN-005`)**: Editing or deleting a live session recomputes affected live `DynamicismRecord` values deterministically without mutating already-pruned `RetainedRoutineMetrics`.

---

### 2.9 `FR-RTN-003` (`P1`) Single-Lift ↔ Superset Effort Equivalence

When `ShuffleService` replaces a single exercise \(A\) with a superset \(\{B, C\}\) (or collapses \(\{B, C\}\) into \(A\)), `ConstraintValidator` evaluates additive effort adjusted by a bounded **metabolic/density factor** \(\gamma_{\text{ss}} \in [1.00, 1.10]\) capturing compressed intra-pair rest:

$$
\text{EV}_{\text{superset}}(\{B, C\}) = \gamma_{\text{ss}} \cdot \left(\text{EV}(B) + \text{EV}(C)\right),
\qquad
\gamma_{\text{ss}} = \text{clamp}\!\left(1.00 + c_{\mu} \cdot \text{clamp}\!\left(\frac{90 - t_{\text{intra}}}{90},\; 0,\; 1\right),\; 1.00,\; 1.10\right)
$$

where \(c_{\mu} = 0.10\) for **agonist / compound supersets** (\(\mu(B, C) \ge 0.25\), local pre-fatigue) and \(c_{\mu} = 0.05\) for **antagonist / non-competing supersets** (\(\mu(B, C) < 0.25\), systemic cardiorespiratory load). When \(t_{\text{intra}} \ge 90\text{ s}\), \(\gamma_{\text{ss}} = 1.00\) (zero artificial bonus for full rest).

**Validator Tolerance (`FR-SHF-004` #5)**: Accept without warning when \(|\text{EV}_{\text{proposed}} - \text{EV}_{\text{original}}| / \text{EV}_{\text{original}} \le \tau_{\text{effort}}\) with recommended **`τ_effort = 0.15` (±15%)**.

*Python-verified worked examples (`BW = 75 kg`)*:

| Swap Scenario | Original EV (kg-eq) | Proposed Superset & Intra-Rest | \(\mu(B, C)\) | \(\gamma_{\text{ss}}\) | Proposed EV | \(\Delta\)% | Pass `±15%`? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Agonist (0s rest)** | `4×8` Flat BB Bench `60 kg` (`1,920.0`) | `2×10` Push-Up + `3×10` DB Fly `6 kg/hand`, `0s` | `0.64` | `1.100` | `1,987.7` | **`+3.53%`** | **PASS** |
| **Agonist (45s rest)** | `4×8` Flat BB Bench `60 kg` (`1,920.0`) | `2×10` Push-Up + `3×10` DB Fly `6 kg/hand`, `45s` | `0.64` | `1.050` | `1,897.4` | **`−1.18%`** | **PASS** |
| **Agonist (90s rest)** | `4×8` Flat BB Bench `60 kg` (`1,920.0`) | `2×10` Push-Up + `3×10` DB Fly `6 kg/hand`, `90s` | `0.64` | `1.000` | `1,807.0` | **`−5.88%`** | **PASS** |
| **Antagonist (PASS)** | `4×8` BB Bench `60 kg` + `4×8` DB Row `20 kg` (`3,542.9`) | `3×10` DB Bench `20 kg` + `3×10` DB Row `22.5 kg`, `15s` | `0.00` | `1.042` | `3,370.5` | **`−4.86%`** | **PASS** |
| **Antagonist (FAIL)** | `4×8` BB Bench `60 kg` + `4×8` DB Row `20 kg` (`3,542.9`) | `2×8` DB Bench `20 kg` + `2×8` DB Row `20 kg`, `15s` | `0.00` | `1.042` | `1,692.0` | **`−52.24%`** | **WARN / REJECT** |

*Inline factor check*: Per §2.3, `Bent-Over Dumbbell Row` uses `lm = 2` (per-hand entry) and `κ = 1.05 × 1.15 × 1.00 × 1.05 = 1.2679`, so `4×8 × (20×2) × 1.2679 = 1,622.9 kg-eq`; adding `4×8 × 60 × 1.00 = 1,920.0 kg-eq` gives `3,542.9 kg-eq` (`3,542.88` exact).

---

## 3. Part 2 — `P1` Adaptation-Window Freshness & Stagnation Curve (`FR-DYN-003`, `FR-DYN-004`)

### 3.1 Sports-Science Motivation

Resistance-training literature highlights two opposing time scales:
- **Short-term neuromuscular & stabilizer adaptation (`1–3 weeks`)**: Following a new exercise variation, early strength/load dips reflect motor-learning and stabilizer recruitment rather than lost fitness (repeated-bout / neural-adaptation window; Kassiano et al., 2022).
- **Habituation, monotony & diminishing returns (`8–12 weeks`)**: Repeating identical exercises with flat e1RM/EV across ~8–12+ weeks yields high training monotony (Foster, 1998) and plateaued hypertrophy/neural stimulus (cf. neural plateau ~8–12+ sessions, PMC8834821).

Crucially, **progressive overload MUST exempt a lifter from stagnation penalties**: a disciplined lifter still adding `+2.5%+` per 4 weeks on an unshuffled program is *not* plateauing and MUST NOT see a `Low Dynamicism` warning.

### 3.2 Exact Deterministic Freshness & Stagnation Equations

Using only polynomial `smoothstep(u) = 3u² − 2u³` (clamped to `u ∈ [0, 1]`, zero `Math.exp`!), define effective exposure time since the last meaningful shuffle:

$$
\tau_{\text{wk}} = \max\!\left(\frac{d_{\text{same}}}{7},\;\; \frac{n_{\text{same}}}{2}\right)
$$

where \(d_{\text{same}}\) is calendar days since last shuffle and \(n_{\text{same}}\) is consecutive sessions performing this exercise/routine configuration (`0` on the shuffle session itself).

#### A. Neuromuscular Adaptation Grace Bonus \(B_{\text{fresh}} \in [0, +8.0]\)

Active iff `isShuffledSlot === true && tau_wk <= 3.0 && n_same <= 6`:

$$
B_{\text{fresh}} = 8.0 \cdot g_{\text{decay}}(\tau_{\text{wk}}) \cdot g_{\text{effort}}(E_{\text{score}}) \cdot h_{\text{novel}}(a_{\text{pre}}) \cdot \nu_{\text{swap}}(\mu) \cdot c_{\text{churn}}
$$

- **C1-continuous grace taper**: `g_decay = 1.0` for `τ_wk <= 1.5`, else `1.0 − smoothstep((τ_wk − 1.5) / 1.5)` (reaches `0.00` smoothly at `τ_wk = 3.0` with zero cliff).
- **Effort validity gate** *(anti-gaming)*: `g_effort = clamp((E_score − 40) / 30, 0, 1)`. Full bonus for `E >= 70`; `0.00` for zero/token-effort sessions (`E <= 40`).
- **Frozen pre-shuffle novelty** *(prevents ping-pong gaming without penalizing Week 1's own adaptation sessions!)*: Let \(a_{\text{pre}}\) be the number of times exercise \(e\) appeared in the `12` sessions **strictly prior to the shuffle event** (frozen when the shuffle happens): `0 → 1.00`, `1 → 0.60`, `2 → 0.25`, `>= 3 → 0.00`.
- **Variation magnitude**: `ν_swap = clamp((1.0 − μ(e_new, e_old)) / 0.25, 0, 1)` (full credit when muscle/pattern shifts by `>= 25%`; trivial near-duplicate `μ = 0.95` earns only `0.20×`).
- **Chronic-hopping damper**: `c_churn = 0.0` if `consecutiveChurnShuffles >= 3`, else `clamp(1.0 − 0.30 × consecutiveChurnShuffles, 0, 1)`, where `consecutiveChurnShuffles` counts consecutive flat-trend shuffles performed with `< 2` exposures per variation.

#### B. Stagnation Penalty \(P_{\text{stall}} \in [0, 32.0]\)

Active iff **`n_same >= 6` sessions** (vacation/hiatus safeguard!) **AND** `τ_wk > 4.0 weeks`:

$$
P_{\text{stall}} = 32.0 \cdot \text{smoothstep}\!\left(\frac{\tau_{\text{wk}} - 4.0}{12.0 - 4.0}\right) \cdot \text{clamp}\!\left(\frac{0.025 - \Delta p}{0.025},\; 0,\; 1\right)
$$

where \(\Delta p = (\text{e1RM}_{\text{recent}} - \text{e1RM}_{\text{prior4wk}}) / \text{e1RM}_{\text{prior4wk}}\) is the normalized trailing 4-week progress trend (for routine scope, median across active slots). **Progress exemption**: \(\Delta p \ge +2.5\% \implies P_{\text{stall}} = 0.00\) identically!

#### C. Sustained Regression Penalty \(P_{\text{reg}} \in [0, 10.0]\)

Disabled during the first `2.0 weeks` of a shuffle grace window; otherwise active if \(\Delta p < -2.0\%\):

$$
P_{\text{reg}} = \text{clamp}\!\left((-\Delta p - 0.02) \cdot 100,\;\; 0,\;\; 10.0\right)
$$

#### D. Unified `P1` Dynamicism Score, Freshness Bands & `ShuffleService` Priority

$$
D_{P1} = \text{clamp}\!\left(E_{\text{score}} + B_{\text{fresh}} - P_{\text{stall}} - P_{\text{reg}},\;\; 0,\;\; 100\right)
$$

| Freshness Band | Score Range | `lowBandReason` | UI Behavior (`FR-DYN-004` / `DES-001`) | `swapPriorityWeight` (`FR-SHF-005`) |
| --- | --- | --- | --- | --- |
| **`high`** | `>= 78.00` | `null` | Crisp `accent.primary` emerald score numeral (`>= 50`); zero badge clutter. | **`0.70`** (if `inGrace && B_fresh > 0`) else **`1.00`** |
| **`normal`** | `60.00 – 77.99` | `null` | Standard display (`accent.primary` numeral, since `>= 50`); no stall alert. | **`1.00 + 0.25 × ((78 − D) / 18)`** (if `τ_wk >= 6.0`) else **`1.00`** |
| **`low`** | `< 60.00` | `'stagnation'` if `P_stall >= 12`, else `'low_effort'` if `E < 60`, else `'regression'` | Neutral monochrome pill (`bg.surfaceElevated`, `border.strong`, `text.secondary` — **never** `status.destructive` red) with **approved understated copy**: `'stagnation'` → *"Steady for a while · Try a shuffle"* (+ 1-tap Shuffle CTA); `'low_effort'` → *"Lighter than usual"*; `'regression'` → *"Slightly off recent pace"*. Numeric score remains `accent.primary` for `50–59.99` and switches to `status.caution` orange (`#F97316` Dark / `#B9430B` Light) for `< 50`. | **`1.25 + 0.75 × ((60 − D) / 60)`** (for `'stagnation'`; rises continuously `1.25 → 2.00`) else **`1.00`** |

*Note on `DES-001` Theme Kit `v1.1.0` visual compliance*: Per [`docs/design/design-spec.md`](../design/design-spec.md) Section 2 and [`docs/design/tokens.json`](../design/tokens.json) (`$schemaVersion: "1.1.0"`), **`accent.primary`** Surgical Emerald (`#22C55E` Dark / `#147538` Light) is used for numeric Dynamicism `>= 50`; **`status.caution`** orange (`#F97316` Dark / `#B9430B` Light) is used strictly for numeric Dynamicism `< 50`; and **`status.destructive`** red (`#EF4444` Dark / `#C81E1E` Light) is reserved strictly for delete confirmations and struck-off replaced exercise names in Shuffle Diff Preview (**never** for `Low Dynamicism` badges). `Low Dynamicism` badges in `P1` use neutral monochrome pill styling (`bg.surfaceElevated`, `border.strong`, `text.secondary`) with the approved understated copy tone above.

### 3.3 Week-by-Week Freshness & Stagnation Curve (`E = 80.0`, `2×/week`, Flat Trend)

```mermaid
xychart-beta
    title "P1 Dynamicism Score After Shuffle — Flat Trend (E = 80.0, 2x/wk)"
    x-axis "Weeks Since Last Shuffle" [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14]
    y-axis "Dynamicism Score (0-100)" 40 --> 95
    line [88.0, 88.0, 85.93, 80.0, 80.0, 78.63, 75.0, 69.88, 64.0, 58.13, 53.0, 49.38, 48.0, 48.0]
```

| Week | `n_same` | `B_fresh` | `P_stall` | `D_P1` | Band | `swapPriorityWeight` |
| --- | --- | --- | --- | --- | --- | --- |
| `0.0` | `0` | `8.00` | `0.00` | **`88.00`** | `high` | `0.70` |
| `1.0` | `2` | `8.00` | `0.00` | **`88.00`** | `high` | `0.70` |
| `1.5` | `3` | `8.00` | `0.00` | **`88.00`** | `high` | `0.70` |
| `2.0` | `4` | `5.93` | `0.00` | **`85.93`** | `high` | `0.70` |
| `2.5` | `5` | `2.07` | `0.00` | **`82.07`** | `high` | `0.70` |
| `3.0` | `6` | `0.00` | `0.00` | **`80.00`** | `high` | `1.00` |
| `4.0` | `8` | `0.00` | `0.00` | **`80.00`** | `high` | `1.00` |
| `5.0` | `10` | `0.00` | `1.38` | **`78.63`** | `high` | `1.00` |
| `6.0` | `12` | `0.00` | `5.00` | **`75.00`** | `normal` | `1.04` |
| `7.0` | `14` | `0.00` | `10.13` | **`69.88`** | `normal` | `1.11` |
| `8.0` | `16` | `0.00` | `16.00` | **`64.00`** | `normal` | `1.19` |
| `9.0` | `18` | `0.00` | `21.88` | **`58.13`** | **`low`** | `1.27` |
| `10.0` | `20` | `0.00` | `27.00` | **`53.00`** | **`low`** | `1.34` |
| `11.0` | `22` | `0.00` | `30.63` | **`49.38`** | **`low`** | `1.38` |
| `12.0` | `24` | `0.00` | `32.00` | **`48.00`** | **`low`** | `1.40` |
| `14.0` | `28` | `0.00` | `32.00` | **`48.00`** | **`low`** | `1.40` |

*Verified properties*: `swapPriorityWeight` is **strictly continuous and monotonically non-decreasing** across `Weeks 0..14` (hits `1.25` from both sides at `D = 60.0`), with zero step drop crossing from `normal` to `low`.

### 3.4 Post-Shuffle Adaptation-Dip Tolerance (Week 1, `n_same = 2`)

| Week-1 Relative Effort `R` | `E_score` | `B_fresh` | `D_P1` | Band | Alert? |
| --- | --- | --- | --- | --- | --- |
| `0.75` (`−25%` deep dip) | `69.23` | `7.79` | `77.03` | `normal` | Zero stall alert |
| `0.80` (`−20%` dip) | `71.91` | `8.00` | **`79.91`** | **`high`** | Zero stall alert |
| `0.85` (`−15%` dip) | `74.29` | `8.00` | **`82.29`** | **`high`** | Zero stall alert |
| `0.90` (`−10%` dip) | `76.42` | `8.00` | **`84.42`** | **`high`** | Zero stall alert |
| `0.95` (`−5%` dip) | `78.31` | `8.00` | **`86.31`** | **`high`** | Zero stall alert |
| `1.00` (matched effort) | `80.00` | `8.00` | **`88.00`** | **`high`** | Zero stall alert |

### 3.5 Anti-Gaming Defense Matrix

| Gaming Attempt | Attack Mechanism | Defense Layer | Verified Outcome |
| --- | --- | --- | --- |
| **Zero-effort shuffle spam** | Log `1 × 5 lb` or `R = 0.25` right after shuffling every day | `g_effort(E_score)` = `0.00` when `E <= 40` | `D = 20.00` (`low`, `reason = 'low_effort'`) — zero bonus |
| **`A ↔ B` ping-pong churn** | Alternate two familiar exercises every session | Frozen `a_pre` appearance count in prior 12 sessions (`>= 3 → 0.00`) | `B_fresh = 0.00` → `D = 76.42` (`normal`, below `88.00`) |
| **Chronic random hopping** | Shuffle to new lifts every session at flat effort without progressing | `consecutiveChurnShuffles >= 3 → c_churn = 0.00` | `B_fresh = 0.00` → `D = 74.29` (`normal`, below `82.35` progressive) |
| **Trivial micro-swap** | Swap to near-identical exercise (`μ = 0.95`) | `ν_swap = clamp((1 − μ) / 0.25, 0, 1)` | `B_fresh` damped to `1.60` (`80%` penalty) |
| **Bonus curl padding** | Skip squats, add 20 light curl sets via `+ Add Exercise` | Unmatched bonus cap `<= 0.15 × den_plan` | `R = 0.650` (`E = 62.83`) instead of `0.750` (`69.23`) |
| **Vacation / hiatus false stall** | Return after 90-day break with only `n_same = 2` | `n_same >= 6` required for `P_stall` | `P_stall = 0.00` → `D = 78.31` (`high`) |

### 3.6 Migration Note: `P0` → `P1` Rollup Continuity

`P0` writes `dynamicismScore = E_score` and stores `dynamicismBreakdown.effortScore = E_score`. When `P1` enables freshness scoring, newly completed sessions store `D_P1` in `dynamicismScore` while keeping `effortScore`, `noveltyComponent = B_fresh`, `stagnationPenalty = P_stall + P_reg`, `freshnessBand`, and `lowBandReason` structured inside `dynamicismBreakdown` / `DynamicismRecord`. Historical `RetainedRoutineMetrics` rollups are never retroactively rewritten (`FR-DAT-004`).

---

## 4. Part 3 — Python-Verified Worked Trajectories, Contracts & `EVAL-DYN-001`

*All numerical values in Sections 2–4 were verified end-to-end with an ephemeral read-only Python 3.12 verification script (zero files added to the repository).*

### 4.1 Eight Synthetic Lifter Trajectories (`T1`–`T8`)

| ID | Scenario | `R` | `d_same` | `n_same` | `Δp` | `a_pre` | `churn` | `E_score` | `B_fresh` | `P_stall` | `P_reg` | **`D_P1`** | **Band** | `reason` | `swap_w` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **`T1`** | 3-month unshuffled stall | `1.00` | `84` | `24` | `0.00%` | `12` | `0` | `80.00` | `0.00` | `32.00` | `0.00` | **`48.00`** | **`low`** | `stagnation` | **`1.40`** |
| **`T2`** | 1-wk post-shuffle (flat) | `1.00` | `7` | `2` | `0.00%` | `0` | `0` | `80.00` | `8.00` | `0.00` | `0.00` | **`88.00`** | **`high`** | `null` | **`0.70`** |
| **`T3`** | 1-wk post-shuffle (`−15%` dip) | `0.85` | `7` | `2` | `−15.0%` | `0` | `0` | `74.29` | `8.00` | `0.00` | `0.00` | **`82.29`** | **`high`** | `null` | **`0.70`** |
| **`T4`** | 3-mo unshuffled progressing | `1.08` | `84` | `24` | `+3.5%` | `12` | `0` | `82.35` | `0.00` | `0.00` | `0.00` | **`82.35`** | **`high`** | `null` | **`1.00`** |
| **`T5`** | Zero-effort shuffle (gaming) | `0.25` | `3` | `0` | `0.00%` | `0` | `0` | `20.00` | `0.00` | `0.00` | `0.00` | **`20.00`** | **`low`** | `low_effort` | `1.00` |
| **`T6`** | `A ↔ B` ping-pong (gaming) | `0.90` | `3` | `0` | `0.00%` | `4` | `0` | `76.42` | `0.00` | `0.00` | `0.00` | **`76.42`** | `normal` | `null` | `1.00` |
| **`T7`** | Chronic hopper (`4×` flat) | `0.85` | `3` | `0` | `0.00%` | `0` | `4` | `74.29` | `0.00` | `0.00` | `0.00` | **`74.29`** | `normal` | `null` | `1.00` |
| **`T8`** | 90-day hiatus (`n = 2` only) | `0.95` | `90` | `2` | `0.00%` | `2` | `0` | `78.31` | `0.00` | `0.00` | `0.00` | **`78.31`** | **`high`** | `null` | `1.00` |

### 4.2 End-to-End 18-Week Lifter Lifecycle (Stall → Badge → Shuffle → Ramp → PR)

| Checkpoint | `R` | `E_score` | `B_fresh` | `P_stall` | **`D_P1`** | **Band** | `reason` | `swap_w` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Wk 1 — Fresh IBP baseline | `1.00` | `80.00` | `0.00` | `0.00` | **`80.00`** | `high` | `null` | `1.00` |
| Wk 6 — Mid-cycle flat | `1.00` | `80.00` | `0.00` | `5.00` | **`75.00`** | `normal` | `null` | `1.04` |
| Wk 10 — Entering stall | `1.00` | `80.00` | `0.00` | `27.00` | **`53.00`** | **`low`** | `stagnation` | `1.34` |
| Wk 12 — 3-mo rut (**Badge CTA**) | `1.00` | `80.00` | `0.00` | `32.00` | **`48.00`** | **`low`** | `stagnation` | `1.40` |
| Wk 12 + 1d — Shuffle to `LMP_1A` (`−12%`) | `0.88` | `75.60` | `8.00` | `0.00` | **`83.60`** | **`high`** | `null` | `0.70` |
| Wk 13 — 1-wk post-shuffle (`−10%`) | `0.90` | `76.42` | `8.00` | `0.00` | **`84.42`** | **`high`** | `null` | `0.70` |
| Wk 15 — Adapted, parity | `1.00` | `80.00` | `0.00` | `0.00` | **`80.00`** | `high` | `null` | `1.00` |
| Wk 18 — Progressive overload (`+5%`) | `1.05` | `81.52` | `0.00` | `0.00` | **`81.52`** | `high` | `null` | `1.00` |

*Note*: The `Low Dynamicism` badge clears **immediately** on the first completed shuffled session (`48.00 [low] → 83.60 [high]`), satisfying `FR-DYN-004` AC #2.

---

### 4.3 Pure TypeScript Domain Contracts (`NFR-PLAT-002`, `NFR-PLAT-004`)

Zero React Native, Expo, or native imports; JSON-serializable DTOs using UUID v4 IDs and ISO-8601 UTC timestamps.

```ts
// src/domain/dynamicism/types.ts
// Implements: FR-DYN-001..004, FR-RTN-003, FR-DAT-002, FR-DAT-004, NFR-SAFE-002, NFR-PLAT-002, NFR-PLAT-004

export type LoadType = 'external' | 'bodyweight' | 'assisted';
export type Laterality = 'bilateral' | 'unilateral';
export type SetSide = 'both' | 'left' | 'right';
export type LoggingUnit = 'reps' | 'seconds' | 'meters';
export type FreshnessBand = 'high' | 'normal' | 'low';
export type LowBandReason = 'stagnation' | 'low_effort' | 'regression';

export interface EquivalenceFactors {
  /** Inverse leverage / force-line disadvantage vs. movement-pattern anchor [0.50, 2.20]. */
  readonly leverageLoadFactor: number;
  /** Systemic & local stabilization demand vs. pattern anchor [0.80, 1.45]. */
  readonly stabilizationFactor: number;
  /** Neuromuscular asymmetry / anti-rotation tax [1.00, 1.15]. */
  readonly unilateralFactor: number;
  /** Normalized mechanical ROM / arc work factor [0.70, 1.30]. */
  readonly romWorkFactor: number;
  /** 1 for single-implement / machine / barbell; 2 for per-hand DB/KB/dual-cable. */
  readonly loadMultiplier: 1 | 2;
  /** Fraction of user bodyweight moved (0 for external-only lifts). */
  readonly bodyweightRatio: number;
  /** Unit stored in LoggedSet.reps ('reps' default; 'seconds' holds; 'meters' carries; RES-001 §5.5). */
  readonly loggingUnit?: LoggingUnit;
}

export interface MuscleProfile {
  /** Primary muscles = 1.0, secondary muscles = 0.4. */
  readonly weights: Readonly<Record<string, number>>;
}

export interface DynamicismSetInput {
  readonly completed: boolean;
  readonly weightKg: number;      // Canonical kg (never mutated on UI kg<->lb toggle)
  readonly reps: number;
  readonly rpe?: number;          // Optional 1..10
  readonly rir?: number;          // Optional 0..5
  readonly side?: SetSide;        // Optional, defaults to 'both'
}

export interface DynamicismBreakdown {
  readonly effortScore: number;            // P0 E_score ∈ [0, 100], rounded to 2 dp
  readonly effortRatio: number;            // R = EV_actual / EV_baseline
  readonly effortEquivalentVolumeKg: number;
  readonly baselineEquivalentVolumeKg: number;
  readonly isColdStartBaseline: boolean;
  readonly coldStartTier: 1 | 2 | 3;
  // P1 Freshness fields (optional in P0 outputs)
  readonly tauWeeks?: number;
  readonly freshnessBonus?: number;        // B_fresh ∈ [0, 8]
  readonly stagnationPenalty?: number;     // P_stall ∈ [0, 32]
  readonly regressionPenalty?: number;     // P_reg ∈ [0, 10]
  readonly freshnessBand?: FreshnessBand;
  readonly lowBandReason?: LowBandReason | null;
  readonly swapPriorityWeight?: number;    // Consumed by ShuffleService (FR-SHF-005)
}

export interface DynamicismRecordDTO {
  readonly id: string;                     // UUID v4
  readonly scope: 'session' | 'exercise' | 'routine';
  readonly targetId: string;
  readonly score: number;                  // Bounded [0, 100], 2 dp
  readonly scoreBps: number;               // Exact integer hundredths [0, 10000] for FR-DAT-004
  readonly effortEquivalentVolumeKg: number;
  readonly freshnessBand?: FreshnessBand;
  readonly lowBandReason?: LowBandReason | null;
  readonly sessionsSinceLastShuffle?: number;
  readonly computedAt: string;             // ISO-8601 UTC
  readonly breakdown: DynamicismBreakdown;
}

export interface SupersetEquivalenceInput {
  readonly originalEvKg: number;
  readonly memberEvKg: readonly number[];
  readonly maxPairMuscleOverlap: number;   // weighted Jaccard μ ∈ [0, 1]
  readonly intraPairRestSeconds: number;
}

export interface SupersetEquivalenceResult {
  readonly densityFactor: number;          // gamma_ss ∈ [1.00, 1.10]
  readonly proposedEvKg: number;
  readonly deltaRatio: number;             // (proposed - original) / original
  readonly withinTolerance: boolean;       // |deltaRatio| <= 0.15
}

export interface RetainedRollupSlice {
  readonly dynamicismScoreSumBps: number;
  readonly dynamicismScoreCount: number;
  readonly totalVolumeKg: number;
  readonly totalSessions: number;
}

export interface DynamicismService {
  computeSessionScore(input: SessionDynamicismInput): Promise<DynamicismRecordDTO>;
  computeDashboardAverage(
    liveSessionScoresBps: readonly number[],
    retainedSlices: readonly RetainedRollupSlice[],
  ): Promise<number | null>; // null when total count === 0 (UI renders "—")
  evaluateSupersetEquivalence(input: SupersetEquivalenceInput): Promise<SupersetEquivalenceResult>;
}
```

*(Note: `SessionDynamicismInput` contains strictly the session snapshot, exercise `EquivalenceFactors` + `MuscleProfile`, optional `userBodyweightKg` [default `75.0`], prior completed-session history slice, optional `shuffleMetadata` with frozen `preShuffleAppearances12` and `consecutiveChurnShuffles`, and optional `enableFreshness: boolean` flag (`false` in `P0`, `true` in `P1`).)*

---

### 4.4 Golden Test Assertions for `EVAL-DYN-001`

Per `docs/BRD.md` Section 8.4, `EVAL-DYN-001` enforces **`>= 95%`** calibration accuracy for `P0` cross-shuffle equivalence pairs and **`>= 95%` Precision / `>= 95%` Recall** for `P1` freshness band classification:

| Test ID | Phase | Fixture / Scenario | Required Assertion |
| --- | --- | --- | --- |
| `DYN-G01` | `P0` | `IBP 100×10` (`1,000 lb`) baseline anchor | `abs(score - 80.00) <= 0.01`, `evLb === 1120.00` |
| `DYN-G02` | `P0` | `LMP_1A 25/arm × 10 × 2` (`500 lb`, no RPE) vs `IBP 1,000 lb` | `abs(score - 80.00) <= 5.00` *(actual: `79.92`)* |
| `DYN-G03` | `P0` | `LMP_1A 25/arm × 10 × 2` (`500 lb`, `RPE 8` / `RIR 2`) vs `IBP` | `RPE 8` === `RIR 2` identically; `abs(score - 80.00) <= 1.00` *(actual: `79.94`)* |
| `DYN-G04` | `P0` | `LMP_1A 17.5/arm × 10 × 2` (`350 lb` under-effort) vs `IBP` | `score < 65.00` *(actual: `58.49`)* |
| `DYN-G05` | `P0` | `LMP_1A 30/arm × 10 × 2` (`600 lb` progressive) vs `IBP` | `score > 85.00` *(actual: `87.39`)* |
| `DYN-G06` | `P0` | `LMP_2H 50 × 10` (`500 lb` two-hand) vs `IBP` | `65.00 <= score <= 75.00` *(actual: `70.89`)*; `591 lb` → `abs(score - 80.00) <= 1.00` |
| `DYN-G07` | `P0` | Unilateral `side = 'left' + 'right'` vs `side = 'both'` | `abs(evSplit - evBoth) < 1e-9` and `scoreSplit === scoreBoth` |
| `DYN-G08` | `P0` | Assisted Pull-Up over-assisted (`assistKg > bwRatio × BW`) | `m_eff === 0`, `ev === 0`, finite score, zero `NaN` |
| `DYN-G09` | `P0` | Unit toggle `kg → lb → kg` × 10 (`FR-DAT-002`) | Stored `weightKg` / `scoreBps` delta === `0` |
| `DYN-G10` | `P0` | Cold start Sessions `0`, `1` (`1` set vs `12` sets), `2` | `S0 → null`; `S1(1) < 35`, `S1(12) === 80.00`; `S2` damped within `(undamped, 80]` |
| `DYN-G11` | `P0` | `+ Add Exercise` padding (skip 50% squat + add 1,000 EV curls) | `R <= 0.650`, `score <= 63.00` |
| `DYN-G12` | `P0` | `FR-DAT-004` pruning 50 sessions into `RetainedRoutineMetrics` | `abs(avgAfter - avgBefore) === 0` (`scoreBps` exact) |
| `DYN-G13` | `P1` | `T1` 3-mo unshuffled stall (`d=84, n=24, Δp=0`) | `band === 'low'`, `lowBandReason === 'stagnation'`, `swap_w >= 1.35` *(actual: `48.00`, `1.40`)* |
| `DYN-G14` | `P1` | `T2`/`T3` 1-wk post-shuffle flat & `−15%` dip | `band === 'high'`, `lowBandReason === null`, `D(T3) - D(T1) >= 30.0` *(actual: `34.29`)* |
| `DYN-G15` | `P1` | `T4` 3-mo unshuffled progressing (`Δp = +3.5%`) | `stagnationPenalty === 0`, `band === 'high'` *(actual: `82.35`)* |
| `DYN-G16` | `P1` | `T5` zero-effort shuffle (`R = 0.25`) | `freshnessBonus === 0`, `band === 'low'`, `lowBandReason === 'low_effort'` |
| `DYN-G17` | `P1` | `T6` `A ↔ B` ping-pong (`a_pre = 4`) & `T7` chronic hopper (`churn = 4`) | `freshnessBonus === 0`, `band !== 'high'` |
| `DYN-G18` | `P1` | `T8` 90-day vacation hiatus (`d = 90, n = 2`) | `stagnationPenalty === 0`, `band === 'high'` |
| `DYN-G19` | `P1` | `FR-RTN-003` agonist/antagonist superset vs out-of-tolerance | `45s` agonist `|Δ| <= 0.15` (`PASS`); `2×8` undersized `|Δ| > 0.15` (`WARN`) |
| `DYN-G20` | `P0` | `RES-001` §5.5 `loggingUnit` (`60s` Plank; `40m` Farmers Carry `25 kg/hand`) | Excluded from Epley e1RM / PRs; `repEquiv = 6.0` / `4.0`; `EV = 288.0` / `210.0 kg-eq` (zero 10× inflation) |

**Recommended `fast-check` Property Invariants (`>= 1,000` runs each)**:
1. **Boundedness & finiteness**: For all finite non-negative weights, reps, RPE/RIR, and history arrays, `0 <= score <= 100`, `Number.isInteger(scoreBps)`, zero `NaN`/`Infinity`.
2. **Monotonicity in weight/reps/RPE**: Increasing `weightKg`, `reps` (up to `30`), or `rpe` never decreases `EV` or `E_score`.
3. **Determinism (`NFR-SAFE-002`)**: Identical input snapshots yield deeply equal `DynamicismRecordDTO` across repeated calls with zero global state.
4. **Monotonic `swapPriorityWeight`**: Across flat-trend exposure `Weeks 0..14`, `swapPriorityWeight` is non-decreasing.

---

## 5. Sports-Science & Engineering References

1. **Ebben, W. P., Wurm, B., VanderZanden, T. L., et al. (2011)**. *Kinetic analysis of several variations of push-ups.* Journal of Strength and Conditioning Research, 25(10), 2891–2894. (Floor push-up ground-reaction force share `~64%` BM.)
2. **Suprak, D. N., Dawes, J., & Stephenson, M. D. (2011)**. *The effect of position on the percentage of body mass supported during traditional and modified push-up variants.* JSCR, 25(2), 497–503. (`~69%` up / `~75%` down static push-up BM share.)
3. **de Leva, P. (1996)**. *Adjustments to Zatsiorsky-Seluyanov's segment inertia parameters.* Journal of Biomechanics, 29(9), 1223–1230. (Hands/forearms segment fraction supporting pull-up/dip `bwRatio`.)
4. **Helms, E. R., Cronin, J., Storey, A., & Zourdos, M. C. (2016)**. *Application of the Repetitions in Reserve-Based Rating of Perceived Exertion Scale for Resistance Training.* Strength & Conditioning Journal, 38(4), 42–49.
5. **Foster, C. (1998)**. *Monitoring training in athletes with reference to overtraining syndrome.* Medicine & Science in Sports & Exercise, 30(7), 1164–1168. (Training monotony and diminishing adaptation under unvaried loads.)
6. **Kassiano, W., Nunes, J. P., Costa, B., Ribeiro, A. S., Schoenfeld, B. J., & Cyrino, E. S. (2022)**. *Does Varying Resistance Exercises Promote Superior Muscle Hypertrophy and Strength Gains?* JSCR, 36(6), 1753–1762.
7. **StrengthLevel Empirical Standards (public aggregate norms, accessed 2027-01-01)**. Male Landmine Press vs. Incline Barbell Bench Press 1RM ratios: Beginner `41/96 = 0.43`, Novice `77/138 = 0.56`, Intermediate `126/190 = 0.66`, Advanced `187/251 = 0.75`. *(Used strictly as an external sanity check against our decomposed `κ` multipliers, not copied as app constants.)*
8. **Liao, K. F., Nassis, G. P., Bishop, C., Yang, W., Bian, C., & Li, Y. M. (2022)**. *Effects of unilateral vs. bilateral resistance training interventions on measures of strength, jump, linear and change of direction speed: a systematic review and meta-analysis.* Biology of Sport, 39(3), 485–497. (`PMC9331349`.)
9. **Zhang, W., Chen, X., Xu, K., Xie, H., Li, D., Ding, S., & Sun, J. (2023)**. *Effect of unilateral training and bilateral training on physical performance: A meta-analysis.* Frontiers in Physiology, 14, 1128250. (`PMC10133687`.)
10. **Gelman, R., Berg, M., & Ilan, Y. (2022)**. *A Subject-Tailored Variability-Based Platform for Overcoming the Plateau Effect in Sports Training: A Narrative Review.* Int. J. Environ. Res. Public Health, 19(3), 1722. (`PMC8834821`.)

---

## 6. Product-Owner Sign-Off Decisions (`ADR-003`)

All four review items from the Product-Owner review have been resolved for `ADR-003` ratification:

1. **Optional Bodyweight Input Placement (`OD-05`) — Approved (`P0` + `P1`)**: Keep the silent `REF_BODYWEIGHT_KG = 75.0 kg` default (plus an optional `Bodyweight` field inside Settings) in **`P0`** for zero onboarding friction, **and** add a lightweight, skippable **Bodyweight onboarding screen in `P1`** for optional personalization.
2. **Landmine Press Benchmark Variant — Resolved (`O(N)` Per-Exercise Model)**: The `1,000 lb` Incline Bench Press vs. `500 lb` Landmine Press comparison (§2.6) is **purely an illustrative sanity check**, *not* a special-case pairwise heuristic. Because each catalog entry carries its own decomposed `EquivalenceFactors` (\(\kappa_e\)), scoring scales **`O(N)` per exercise** with **zero `m × n` pairwise lookup matrix** required. Both Single-Arm (`half_kneeling_landmine_press`, `κ = 2.2361`) and Two-Hand (`landmine_press`, `κ = 1.8940`) ship as distinct catalog entries in `RES-001`.
3. **Stall Onset Timing (`P1`) — Approved**: Ship the **`4-week onset → 9-week low-band crossing → 12-week saturation (48.0)`** baseline curve (§3.3); keep thresholds configurable for later tuning from `v2.0` opt-in telemetry.
4. **Badge Copy Tone (`FR-DYN-004`) — Approved (Understated, Low-Effort Neutral Copy)**: Use neutral monochrome pill styling (`bg.surfaceElevated`, `border.strong`, `text.secondary`, respecting the `DES-001` 95/5 rule) with understated, non-judgmental copy: **`"Lighter than usual"`** for `'low_effort'`, **`"Steady for a while · Try a shuffle"`** for `'stagnation'`, and **`"Slightly off recent pace"`** for `'regression'`. Per Theme Kit `v1.1.0`, `status.caution` orange (`#F97316` Dark / `#B9430B` Light) applies strictly to numeric Dynamicism `< 50`, and `status.destructive` red (`#EF4444` Dark / `#C81E1E` Light) is reserved strictly for delete confirmations and struck-off replaced exercise names in Shuffle Diff Preview (never for `Low Dynamicism` badges).
