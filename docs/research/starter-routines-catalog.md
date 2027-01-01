# Starter Routines & Local Exercise Catalog Research (`RES-001`)

| Field | Value |
| --- | --- |
| **Deliverable ID** | `RES-001` |
| **Status** | **Product-Owner Approved — All OC-01..OC-06 Locked; Ready for ADR-002** |
| **BRD Baseline** | [`docs/BRD.md`](../BRD.md) (`BRD-001 v1.4.0`) |
| **Gates / Consumers** | `FR-RTN-001` (`03-routine-management`), `FR-LIB-001` & `FR-LIB-005` (`01-exercise-library`), `OD-01`, `OD-02`, `OD-05`, `ADR-002` |
| **Design Alignment** | [`docs/design/design-spec.md`](../design/design-spec.md) (`DES-001`: **B1 — Stealth + Surgical Emerald**) |
| **Date** | 2027-01-01 |

---

## 1. Executive Summary

This research deliverable surveys **18 proven lifting and resistance-training routines** (`R01`–`R18`) spanning all **12 cells** of the two-dimensional read-only starter template taxonomy defined in `FR-RTN-001`: **Experience** (`Beginner`, `Intermediate`, `Advanced`) × **Specialization** (`Strength`, `Hypertrophy`, `Endurance`, `Sport-Specific` — explicitly covering **Wrestling / Grappling**, **Field / Court Power**, and **Combat / Boxing Strength**).

### Headline Findings & Recommendation

| Metric | Recommended Value | BRD Constraint / Target |
| --- | --- | --- |
| **Surveyed Routines** | **18** proven programs (`58` total template days) | `10–20` surveyed routines (`RES-001`) |
| **MVP Bundled Shortlist (`P0`)** | **8 complete programs = 20 offline `Routine` template days** (`R01`, `R03`, `R05`, `R06`, `R08`, `R11`, `R16`, `R17`) | Up to `~20` bundled offline starter templates (`FR-RTN-001`) |
| **`P1` Online Catalog Programs** | **10 additional programs = 38 template days** (`R02`, `R04`, `R07`, `R09`, `R10`, `R12`, `R13`, `R14`, `R15`, `R18`) | Delivered via `FR-LIB-005` |
| **Unique Exercises in 20 MVP Days (`U_MVP`)** | **64** unique exercises | Exact programmatic union |
| **Bundled Swap-Only Candidates (`S_swap`)** | **33** unique exercises | Ensures `>= 5` exercises per `movementPattern` (`EVAL-NOV-001`) |
| **Total `P0` Local Catalog (`C_P0 = U_MVP ∪ S_swap`)** | **97** unique exercises (`107` across all 18 routines; `115` total `C_P0 ∪ U_all18`) | Lean offline `P0`; expands to `120+` (`150+`) in `P1` (`FR-LIB-005`) |
| **Recommended `P0` Media Format (`OC-03` Locked)** | **Hybrid (`95/97` vendored)**: `257` free SVGs (`WG ∪ EK`) + `13` `RepDB` `512×512` WebPs (`270` files) | Multi-frame SVG/WebP (`FR-LIB-001`, `NFR-PERF-005`) |
| **`P0` Bundled Media Footprint (`assets/exercises/`)** | **`7.035 MB` (`7,035,388 B` / `6.709 MiB`)** — optional SVGO pass tracked in `ADR-002` | Avoids `~360–480 MB` naive JPEG bloat (`98.0%–98.5%` smaller) |
| **Estimated Total `P0` App Install Size** | **`45.04–70.04 MB`** (`7.035 MB` vendored + `38–63 MB` runtime + JS/fonts/seed) | **`<= 150 MB`** (`NFR-PERF-005`), leaving **`~80–105 MB`** headroom |
| **Locked Media Licensing Path (`OD-01` / `OC-03`)** | **Approved Hybrid Option C** (`assets/exercises/`): `bryllim/workout-guide` (`83`) + `everkinetic/data` (`4`, normalized) [`CC BY-SA 4.0`] + `RepDB` `images/flat/` (`8`) [Free Tier v1.0 w/ credit] | `manifest.json`, `ATTRIBUTION.md`, `LICENSE-ASSETS.md` bundled; `0` scraped JPGs |

---

## 2. BRD v1.4.0 Scope & Compliance Guardrails

Every routine, schema attribute, and media recommendation in this document honors these normative BRD v1.4.0 boundaries:

1. **Read-Only Bundled Template Taxonomy (`FR-RTN-001`)**: `templateMetadata` (`experienceLevel`, `specialization`, optional `sportTag`, optional `programGroupId`) exists **strictly as read-only discovery metadata on pre-created bundled templates**. User-created custom routines MUST NOT prompt for, store as required, or display Experience or Specialization input fields.
2. **Resistance-Logger Compatibility (No Pure Cardio / GPS / `P2` Circuits)**: All 18 routines consist strictly of **sets × reps × load** lifting/resistance movements compatible with the uniform `LoggedSet` model (`FR-LOG-002`). GPS running, steady-state cardio intervals, and timed-round boxing/kettlebell circuit engines (deferred to `P2` Circuit Training per BRD §4.2) are excluded.
3. **Uniform Set Schema**: Traditional programs sometimes label warm-up, AMRAP, drop, or back-off sets; here, every routine is expressed using **uniform `targetSets`, `repRangeMin`, `repRangeMax`, `restSeconds`, and optional `targetRpe`/`targetRir`**, with top-set/back-off progression guidance documented only as plain progression notes (`FR-RTN-002`).
4. **Strict Zero-Removed-Concepts Compliance**:

| Removed / Excluded Concept | Status in `RES-001` |
| --- | --- |
| `EquipmentProfile` / equipment profiles | **Excluded** — `Exercise.equipment` is used solely as a simple catalog search/filter tag (`FR-LIB-002`) |
| Injury or joint-stress exclusions | **Excluded** — zero injury tags, exclusion flags, or contraindication fields |
| `setType` selector (warm-up / drop / failure) | **Excluded** — all prescribed sets are uniform `LoggedSet` rows |
| Tempo or technique-cue fields | **Excluded** — traditional GVT/hypertrophy tempo notations (e.g., eccentric counts) are stripped intentionally |
| User-selected shuffle modes | **Excluded** — compatibility assumes the single unified **Shuffle** button (`FR-SHF-001`) with `Conservative`/`Balanced`/`Adventurous` intensity (`FR-SHF-002`) |
| Per-pair shuffle rationales | **Excluded** — whole-workout diff remains minimal (`FR-SHF-006`) |
| Routine archive / restore | **Excluded** — routines are renamed, duplicated, or permanently deleted (`FR-RTN-004`) |
| End-user BYOK API key toggles | **Excluded** — zero model configuration fields exposed to users |

5. **Visual System Alignment (`DES-001`)**: Monochrome flat-stroke SVG exercise frames adapt cleanly to both **Dark Mode** (`#000000` AMOLED canvas / `#111317` card surface) and **Light Mode** (`#FFFFFF` / `#F5F7FA`) via theme stroke color tokens, avoiding bright rectangular JPEG backdrops.

---

## 3. Two-Dimensional Taxonomy Matrix (`Experience × Specialization`)

All **12 cells** of `Experience × Specialization` are populated across the 18 surveyed routines. Bold entries denote the **Recommended MVP Bundled Shortlist (`20` offline template days)**; italicized entries denote **`P1` Online Catalog (`38` template days)**.

| Experience \ Specialization | Strength | Hypertrophy | Endurance *(Muscular / Work Capacity)* | Sport-Specific *(Resistance Only)* |
| --- | --- | --- | --- | --- |
| **Beginner** | **R01: Novice 5×5 Barbell (2d)**<br>*R02: Tiered Linear Full-Body (4d)* | **R06: Full-Body Hypertrophy Starter (2d)** | **R11: Full-Body Muscular Endurance (2d)** | *R15: Grappling & Wrestling Foundations (2d, `wrestling_grappling`)* |
| **Intermediate** | **R03: Four-Lift Submaximal Wave (4d)**<br>*R04: Heavy/Light/Medium Linear (3d)* | **R08: Push / Pull / Legs (3d)**<br>*R07: Upper / Lower Hypertrophy (4d)* | *R12: Upper/Lower High-Rep Density (4d)*<br>*R13: KB & Barbell Work-Capacity (3d)* | **R16: Wrestling & Grappling Strength (2d, `wrestling_grappling`)**<br>**R17: Field & Court Explosive Power (2d, `field_court_power`)** |
| **Advanced** | **R05: Powerlifting Block 3-Day (3d)** | *R09: Power-Hypertrophy Upper/Lower (5d)*<br>*R10: 5-Day Body-Part Specialization (5d)* | *R14: 10×10 High-Volume Fatigue Resistance (4d)* | *R18: Combat / Boxing Rotational Strength (4d, `combat_boxing`)* |

### Gallery Distribution & Empty-Cell Handling (`P0`)

- **MVP `20` template days by Experience**: `Beginner`: 6 days (3 programs) · `Intermediate`: 11 days (4 programs) · `Advanced`: 3 days (1 program).
- **MVP `20` template days by Specialization**: `Strength`: 9 days (3 programs) · `Hypertrophy`: 5 days (2 programs) · `Endurance`: 2 days (1 program) · `Sport-Specific`: 4 days (2 programs: Wrestling/Grappling + Field/Court Power).
- **`P0` Empty-Combination UX**: Because `P0` ships complete, immediately runnable multi-day programs rather than truncated partial splits, 5 niche cells (`Beginner × Sport-Specific`, `Intermediate × Endurance`, `Advanced × Hypertrophy`, `Advanced × Endurance`, `Advanced × Sport-Specific`) are deferred to `P1`. When a user selects a filter combination with `0` bundled matches in `P0`, the Template Gallery (`02b-starter-templates.png`, dedicated screen opened from `+ New`) SHOULD offer a crisp monochrome empty state showing closest same-Specialization or same-Experience matches (with no clutter or upsell wall). See Section 8 (`OC-01`, `OC-02`) for an optional 22–24-day alternative that fills `Advanced × Hypertrophy`.

---

## 4. Detailed Survey of 18 Proven Lifting/Resistance Routines

> **Notation Key**: Exercise lists use exact canonical catalog IDs (matching Section 5). Prescribed sets, reps, and rest follow `sets × min–max @ rest` (`e.g., 3×8–10 @ 90s`). Isometric holds (`plank`, `side_plank`, `dead_hang`) use `sec-as-reps` (seconds recorded in `reps`), and loaded carries (`farmers_carry`, `suitcase_carry`, `kb_rack_carry`, `trap_bar_carry`, `zercher_carry`) use `trips/meters-as-reps` (see Section 5.5).

### 4.1 Strength (`R01`–`R05`)

#### `R01` — Novice 5×5 Barbell Foundations *(MVP — 2 Template Days)*
- **Read-Only Tags**: `experienceLevel: "beginner"` · `specialization: "strength"` · `programGroupId: "beg-5x5-str"`
- **Days/Week & Split**: 3 days/week alternating `Day A / Day B` (`A/B/A`, then `B/A/B`).
- **Representative Workouts & Prescription**:
  - **Day A**: `barbell_back_squat` (5×5 @ 180s), `barbell_bench_press` (5×5 @ 180s), `barbell_bent_over_row` (5×5 @ 120s), `plank` (3×30–60s @ 60s)
  - **Day B**: `barbell_back_squat` (5×5 @ 180s), `overhead_press` (5×5 @ 180s), `conventional_deadlift` (3×5 @ 180s; *classic 1×5 adapted to 3 uniform working sets or adjustable to 1×5*), `lat_pulldown` (3×8–10 @ 90s)
- **Progression Model**: Linear session-to-session load progression (+2.5 kg / +5 lb upper, +2.5–5 kg / +5–10 lb lower) after completing all target reps across all sets; 10% reset after 3 consecutive stalled sessions.
- **Shuffle Compatibility**: **High** on accessory/secondary slots (`lat_pulldown`, `plank`, `barbell_bent_over_row`); primary barbell lifts are best candidates for default pin (`isLockedByDefault`) or `Conservative` variation swaps (`barbell_front_squat`, `safety_bar_squat`, `trap_bar_deadlift`, `incline_barbell_bench`, `db_shoulder_press`, `t_bar_row`, `pendlay_row`).
- **Licensing / Original Adaptation**: Inspired by public-domain mid-20th-century 5×5 full-body strength principles (Reg Park / Bill Starr lineage) and popularized modern novice barbell programs (StrongLifts 5×5, Starting Strength). Uses original template name, descriptions, and uniform working-set notation; **zero** trademarked titles or copyrighted book text copied.

#### `R02` — Tiered Linear Full-Body (4-Day) *(`P1` Online — 4 Template Days)*
- **Read-Only Tags**: `experienceLevel: "beginner"` · `specialization: "strength"` · `programGroupId: "beg-tiered-str"`
- **Days/Week & Split**: 4 days/week rotating `A1 / B1 / A2 / B2` (can also run 3 days/week on a rolling schedule). Each day pairs 1 heavy compound (Tier 1), 1 secondary compound (Tier 2), and 2 high-rep accessories (Tier 3).
- **Representative Workouts & Prescription**:
  - **A1**: `barbell_back_squat` (5×3 @ 180s), `barbell_bench_press` (3×10 @ 120s), `lat_pulldown` (3×12–15 @ 60s), `leg_extension` (3×12–15 @ 60s)
  - **B1**: `overhead_press` (5×3 @ 180s), `conventional_deadlift` (3×10 @ 150s), `barbell_bent_over_row` (3×12–15 @ 60s), `hammer_curl` (3×12–15 @ 60s)
  - **A2**: `barbell_bench_press` (5×3 @ 180s), `barbell_back_squat` (3×10 @ 120s), `seated_cable_row` (3×12–15 @ 60s), `tricep_rope_pushdown` (3×12–15 @ 60s)
  - **B2**: `conventional_deadlift` (5×3 @ 180s), `overhead_press` (3×10 @ 120s), `pull_up` (3×8–12 @ 90s), `seated_leg_curl` (3×12–15 @ 60s)
- **Progression Model**: Tiered linear step-loading (Tier 1: 5×3 → 6×2 → 10×1 before resetting; Tier 2: 3×10 → 3×8 → 3×6; Tier 3: double progression across 12–15 reps).
- **Shuffle Compatibility**: **Very High** — Tier 2 and Tier 3 slots map cleanly across 5–15 bundled `variation` and `equivalent` candidates per movement pattern; Tier 1 barbell anchors remain lockable.
- **Licensing / Original Adaptation**: Inspired by open community tiered-linear programming concepts (GZCLP). Original naming, simplified uniform sets (no AMRAP `setType`), zero verbatim spreadsheet/blog text.

#### `R03` — Four-Lift Submaximal Wave (4-Day) *(MVP — 4 Template Days)*
- **Read-Only Tags**: `experienceLevel: "intermediate"` · `specialization: "strength"` · `programGroupId: "int-wave-str"`
- **Days/Week & Split**: 4 days/week anchored on one primary barbell lift per day (`Squat`, `Bench`, `Deadlift`, `OHP`) plus complementary compound and accessory volume.
- **Representative Workouts & Prescription**:
  - **Squat Day**: `barbell_back_squat` (4×5 @ 180s, RPE 7–8), `romanian_deadlift` (4×8–10 @ 120s), `leg_press` (3×10–12 @ 90s), `seated_leg_curl` (3×12–15 @ 60s), `hanging_leg_raise` (3×10–15 @ 60s)
  - **Bench Day**: `barbell_bench_press` (4×5 @ 180s, RPE 7–8), `incline_db_bench` (4×8–10 @ 90s), `chest_supported_row` (4×10–12 @ 90s), `tricep_rope_pushdown` (3×12–15 @ 60s), `cable_face_pull` (3×15–20 @ 60s)
  - **Deadlift Day**: `conventional_deadlift` (4×5 @ 180s, RPE 7–8), `barbell_front_squat` (4×6–8 @ 120s), `barbell_hip_thrust` (3×10–12 @ 90s), `ab_wheel_rollout` (3×8–12 @ 60s)
  - **OHP Day**: `overhead_press` (4×5 @ 180s, RPE 7–8), `close_grip_bench` (4×8–10 @ 90s), `pull_up` (4×6–10 @ 120s), `db_lateral_raise` (3×12–15 @ 60s), `barbell_curl` (3×10–12 @ 60s)
- **Progression Model**: 4-week wave cycling moderate/heavy/top-end RPE (7 → 8 → 9 → deload 6) and adding +2.5 kg upper / +5 kg lower per completed cycle. Note: percentages are expressed as optional `targetRpe` (no proprietary training-max calculator required in `P0`).
- **Shuffle Compatibility**: **Very High** — 3–4 assistance slots per day shuffle smoothly across `C_P0` equivalents (`hack_squat`, `safety_bar_squat`, `stiff_leg_deadlift`, `floor_press`, `arnold_press`, `t_bar_row`, `neutral_grip_pulldown`, `overhead_tricep_ext`, `incline_db_curl`), preserving muscle balance (`EVAL-BAL-001`).
- **Licensing / Original Adaptation**: Inspired by submaximal four-lift wave periodization principles popularized in programs like 5/3/1 (boring-but-big / first-set-last concepts). Contains **zero** trademarked program names, percentage tables, or book prose.

#### `R04` — Heavy / Light / Medium Linear Periodization *(`P1` Online — 3 Template Days)*
- **Read-Only Tags**: `experienceLevel: "intermediate"` · `specialization: "strength"` · `programGroupId: "int-hlm-str"`
- **Days/Week & Split**: 3 days/week (`Volume`, `Light`, `Intensity`) driving weekly progression rather than session-to-session progression.
- **Representative Workouts & Prescription**:
  - **Volume**: `barbell_back_squat` (5×5 @ 180s), `barbell_bench_press` (5×5 @ 180s), `barbell_bent_over_row` (5×5 @ 150s)
  - **Light**: `barbell_front_squat` (3×5 @ 120s), `overhead_press` (3×5 @ 150s), `chin_up` (3×6–10 @ 120s), `back_extension` (3×10–12 @ 60s)
  - **Intensity**: `barbell_back_squat` (2×3–5 @ 240s, RPE 8.5–9.5), `barbell_bench_press` (2×3–5 @ 240s, RPE 8.5–9.5), `conventional_deadlift` (2×5 @ 240s, RPE 8.5–9)
- **Progression Model**: Weekly top-end progression (+2.5 kg / +5 lb on Intensity day), with Volume day maintained at ~80–85% of Intensity working load.
- **Shuffle Compatibility**: **Moderate** — intentionally compact 3–4 lift structure; `Light` day slots (`barbell_front_squat`, `chin_up`, `back_extension`) offer the broadest swap latitude (`safety_bar_squat`, `assisted_pull_up`, `neutral_grip_pulldown`, `cable_pull_through`). High-intensity days typically benefit from user locks (`FR-SHF-003`).
- **Licensing / Original Adaptation**: Inspired by classic Bill Starr Heavy/Light/Medium and Texas Method weekly-periodization principles. Original copy, zero verbatim tables.

#### `R05` — Powerlifting Block (3-Day Competition Prep) *(MVP — 3 Template Days)*
- **Read-Only Tags**: `experienceLevel: "advanced"` · `specialization: "strength"` · `programGroupId: "adv-pl-str"`
- **Days/Week & Split**: 3 days/week high-specificity block pairing primary competition-style lifts with targeted weak-point barbell variations (pause squat, pause bench, deficit deadlift, good morning).
- **Representative Workouts & Prescription**:
  - **Day 1 — Squat / Bench**: `barbell_back_squat` (5×3 @ 210s, RPE 8), `pause_bench_press` (5×4 @ 180s), `barbell_front_squat` (4×4–6 @ 150s), `seated_cable_row` (4×8–10 @ 90s), `cable_chest_press` (3×10–12 @ 90s)
  - **Day 2 — Deadlift / OHP**: `sumo_deadlift` (5×3 @ 210s, RPE 8), `overhead_press` (4×4–6 @ 180s), `deficit_deadlift` (4×4 @ 180s), `dip` (3×8–12 @ 90s), `back_extension` (3×12–15 @ 60s)
  - **Day 3 — Comp Variants**: `high_bar_pause_squat` (4×3–5 @ 180s), `barbell_bench_press` (6×3 @ 180s, RPE 8.5), `good_morning` (4×6–8 @ 120s), `weighted_pull_up` (4×5–8 @ 150s), `skull_crusher` (3×8–12 @ 90s)
- **Progression Model**: Block periodization across 4–6 weeks (accumulation 4–6 reps → intensification 2–4 reps → optional peak); autoregulated load increments via `targetRpe`.
- **Shuffle Compatibility**: **High** — secondary barbell variations swap naturally along `variation` edges (`floor_press`, `close_grip_bench`, `incline_barbell_bench`, `safety_bar_squat`, `stiff_leg_deadlift`, `conventional_deadlift`, `trap_bar_deadlift`, `t_bar_row`, `overhead_tricep_ext`).
- **Licensing / Original Adaptation**: Inspired by high-frequency Eastern-bloc powerlifting specificity (Sheiko) and daily undulating block principles. Original exercise pairings and rep schemes — **zero** proprietary spreadsheets or Russian/commercial cycle tables reproduced.

---

### 4.2 Hypertrophy (`R06`–`R10`)

#### `R06` — Full-Body Hypertrophy Starter *(MVP — 2 Template Days)*
- **Read-Only Tags**: `experienceLevel: "beginner"` · `specialization: "hypertrophy"` · `programGroupId: "beg-fb-hyp"`
- **Days/Week & Split**: 3 days/week alternating `Day A / Day B` using accessible dumbbell, cable, and machine movements alongside fundamental patterns (higher 8–15 rep hypertrophy range, shorter 60–90s rests).
- **Representative Workouts & Prescription**:
  - **Day A**: `goblet_squat` (3×10–12 @ 90s), `db_bench_press` (3×8–12 @ 90s), `seated_cable_row` (3×10–12 @ 90s), `db_romanian_deadlift` (3×10–12 @ 90s), `db_lateral_raise` (3×12–15 @ 60s), `barbell_curl` (3×10–12 @ 60s)
  - **Day B**: `leg_press` (3×10–12 @ 90s), `incline_db_bench` (3×8–12 @ 90s), `lat_pulldown` (3×10–12 @ 90s), `seated_leg_curl` (3×12–15 @ 60s), `tricep_rope_pushdown` (3×12–15 @ 60s), `standing_calf_raise` (3×12–15 @ 60s)
- **Progression Model**: Double progression — keep weight fixed until hitting `repRangeMax` on all sets, then add the smallest available increment (+1–2.5 kg / +2.5–5 lb) and restart at `repRangeMin`.
- **Shuffle Compatibility**: **Excellent** — zero mandatory barbell technical anchors; ideal showcase for one-tap **Shuffle** (`FR-SHF-001`) across `C_P0` (`hack_squat`, `walking_lunge`, `machine_chest_press`, `machine_row`, `neutral_grip_pulldown`, `cable_lateral_raise`, `incline_db_curl`, `seated_calf_raise`, `overhead_tricep_ext`).
- **Licensing / Original Adaptation**: Original novice bodybuilding A/B routine synthesized from standard evidence-based volume recommendations (10–12 weekly hard sets per major muscle group). No proprietary course text referenced.

#### `R07` — Upper / Lower Hypertrophy (4-Day) *(`P1` Online — 4 Template Days)*
- **Read-Only Tags**: `experienceLevel: "intermediate"` · `specialization: "hypertrophy"` · `programGroupId: "int-ul-hyp"`
- **Days/Week & Split**: 4 days/week (`Upper A`, `Lower A`, `Upper B`, `Lower B`) hitting every major muscle group twice weekly at 12–16 working sets/week.
- **Representative Workouts & Prescription**:
  - **Upper A**: `barbell_bench_press` (4×6–8 @ 150s), `barbell_bent_over_row` (4×6–8 @ 120s), `incline_db_bench` (3×8–12 @ 90s), `lat_pulldown` (3×10–12 @ 90s), `db_lateral_raise` (3×12–15 @ 60s), `db_curl` (3×10–12 @ 60s), `tricep_rope_pushdown` (3×10–12 @ 60s)
  - **Lower A**: `barbell_back_squat` (4×6–8 @ 180s), `romanian_deadlift` (3×8–10 @ 120s), `leg_press` (3×10–12 @ 90s), `lying_leg_curl` (3×12–15 @ 60s), `standing_calf_raise` (4×12–15 @ 60s), `cable_crunch` (3×12–15 @ 60s)
  - **Upper B**: `overhead_press` (4×6–8 @ 150s), `pull_up` (4×6–10 @ 120s), `machine_chest_press` (3×10–12 @ 90s), `seated_cable_row` (3×10–12 @ 90s), `cable_face_pull` (3×15–20 @ 60s), `hammer_curl` (3×10–12 @ 60s), `overhead_tricep_ext` (3×10–12 @ 60s)
  - **Lower B**: `conventional_deadlift` (3×5–6 @ 180s), `bulgarian_split_squat` (3×8–12 @ 90s), `leg_extension` (3×12–15 @ 60s), `seated_leg_curl` (3×12–15 @ 60s), `seated_calf_raise` (4×12–15 @ 60s), `hanging_leg_raise` (3×10–15 @ 60s)
- **Progression Model**: Double progression within rep bands; RIR 1–2 (`targetRir: 2 → 1`) across mesocycle weeks.
- **Shuffle Compatibility**: **Excellent** — every slot has 3–6 compatible substitutes in `C_P0`; `Upper A` / `Upper B` also naturally support `P1` superset swapping (`FR-RTN-003`, e.g., biceps + triceps).
- **Licensing / Original Adaptation**: Inspired by classic Upper/Lower bodybuilding splits (Generic Bulking Routine / PHUL archetypes). Original exercise order, rep bands, and copy.

#### `R08` — Push / Pull / Legs Hypertrophy (3-Day Cycle) *(MVP — 3 Template Days)*
- **Read-Only Tags**: `experienceLevel: "intermediate"` · `specialization: "hypertrophy"` · `programGroupId: "int-ppl-hyp"`
- **Days/Week & Split**: 3 unique template days (`Push`, `Pull`, `Legs`), runnable 1×/week (3d), 2×/week (6d), or rolling `P/P/L/Rest` for 4–5 sessions/week.
- **Representative Workouts & Prescription**:
  - **Push**: `barbell_bench_press` (4×6–8 @ 150s), `incline_db_bench` (3×8–12 @ 90s), `db_shoulder_press` (3×8–12 @ 90s), `cable_fly` (3×12–15 @ 60s), `db_lateral_raise` (4×12–15 @ 60s), `tricep_rope_pushdown` (3×12–15 @ 60s)
  - **Pull**: `pull_up` (3×6–10 @ 120s), `barbell_bent_over_row` (4×8–10 @ 120s), `seated_cable_row` (3×10–12 @ 90s), `cable_face_pull` (3×15–20 @ 60s), `rear_delt_fly` (3×12–15 @ 60s), `db_curl` (3×10–12 @ 60s), `hammer_curl` (3×10–12 @ 60s)
  - **Legs**: `barbell_back_squat` (4×6–8 @ 180s), `romanian_deadlift` (4×8–10 @ 120s), `leg_press` (3×10–12 @ 90s), `lying_leg_curl` (3×12–15 @ 60s), `leg_extension` (3×12–15 @ 60s), `standing_calf_raise` (4×12–15 @ 60s)
- **Progression Model**: Double progression on all movements; users repeating PPL twice weekly naturally create variation by running **Shuffle** on the second weekly pass — **the textbook Workout Shuffler core loop**.
- **Shuffle Compatibility**: **Excellent** — ideal showcase for **Balanced** and **Adventurous** shuffles (e.g., swapping `incline_db_bench → incline_barbell_bench`, `cable_fly → pec_deck`, `seated_cable_row → t_bar_row` / `machine_row`, `db_curl → incline_db_curl`, `leg_press → hack_squat`).
- **Licensing / Original Adaptation**: Standard public-domain Push/Pull/Legs bodybuilding split structure. Original copy and prescriptions; no trademarked/community-branded PDF reproduced.

#### `R09` — Power-Hypertrophy Upper/Lower (5-Day) *(`P1` Online — 5 Template Days)*
- **Read-Only Tags**: `experienceLevel: "advanced"` · `specialization: "hypertrophy"` · `programGroupId: "adv-ph-hyp"`
- **Days/Week & Split**: 5 days/week combining 2 heavy low-rep power days (`Upper Power`, `Lower Power`) with 3 high-volume hypertrophy days (`Back/Shoulders Hyp`, `Lower Hyp`, `Chest/Arms Hyp`).
- **Representative Workouts & Prescription**:
  - **Upper Power**: `barbell_bent_over_row` (3×3–5 @ 180s), `barbell_bench_press` (3×3–5 @ 180s), `weighted_pull_up` (3×6–8 @ 120s), `overhead_press` (3×5–8 @ 150s), `weighted_dip` (3×6–10 @ 120s), `barbell_curl` (3×6–10 @ 90s), `skull_crusher` (3×6–10 @ 90s)
  - **Lower Power**: `barbell_back_squat` (3×3–5 @ 180s), `hack_squat` (3×6–8 @ 150s), `leg_extension` (3×8–10 @ 90s), `stiff_leg_deadlift` (3×5–8 @ 150s), `lying_leg_curl` (3×8–10 @ 90s), `standing_calf_raise` (4×8–10 @ 60s)
  - **Back/Shoulders Hyp**: `pendlay_row` (4×6–8 @ 120s), `single_arm_db_row` (3×10–12 @ 90s), `neutral_grip_pulldown` (3×10–12 @ 90s), `db_shoulder_press` (3×8–12 @ 90s), `db_lateral_raise` (4×12–15 @ 60s), `rear_delt_fly` (3×12–15 @ 60s), `db_shrug` (3×12–15 @ 60s)
  - **Lower Hyp**: `barbell_front_squat` (4×8–10 @ 150s), `walking_lunge` (3×10–12 @ 90s), `leg_press` (3×12–15 @ 90s), `romanian_deadlift` (3×10–12 @ 120s), `seated_leg_curl` (3×12–15 @ 60s), `seated_calf_raise` (4×12–15 @ 60s)
  - **Chest/Arms Hyp**: `incline_db_bench` (4×8–12 @ 90s), `db_bench_press` (3×10–12 @ 90s), `pec_deck` (3×12–15 @ 60s), `incline_db_curl` (3×10–12 @ 60s), `preacher_curl` (3×10–12 @ 60s), `overhead_tricep_ext` (3×10–12 @ 60s), `tricep_rope_pushdown` (3×12–15 @ 60s)
- **Progression Model**: Power days progress linearly on 3–5 rep strength targets; Hypertrophy days use double progression with volume accumulation across 4–6 weeks. *(Classic explosive "speed work" sets omitted to keep sets uniform and logger-clean.)*
- **Shuffle Compatibility**: **Excellent** — dense pool coverage (`weighted_dip` and `preacher_curl` arrive in the `P1` online expansion).
- **Licensing / Original Adaptation**: Inspired by hybrid powerbuilding principles (Layne Norton PHAT archetype). Original day structuring, uniform straight sets, zero copyrighted article text.

#### `R10` — 5-Day Body-Part Specialization Split *(`P1` Online — 5 Template Days)*
- **Read-Only Tags**: `experienceLevel: "advanced"` · `specialization: "hypertrophy"` · `programGroupId: "adv-part-hyp"`
- **Days/Week & Split**: 5 days/week dedicating one focused high-volume session each to `Chest`, `Back`, `Legs`, `Shoulders`, and `Arms`.
- **Representative Workouts & Prescription**:
  - **Chest**: `barbell_bench_press` (4×6–8 @ 150s), `incline_barbell_bench` (4×8–10 @ 120s), `db_fly` (3×12–15 @ 60s), `incline_machine_press` (3×10–12 @ 90s), `cable_fly` (3×12–15 @ 60s)
  - **Back**: `pull_up` (4×6–10 @ 120s), `t_bar_row` (4×8–10 @ 120s), `single_arm_db_row` (3×10–12 @ 90s), `straight_arm_pulldown` (3×12–15 @ 60s), `cable_face_pull` (3×15–20 @ 60s)
  - **Legs**: `barbell_back_squat` (4×6–8 @ 180s), `leg_press` (4×10–12 @ 120s), `romanian_deadlift` (4×8–10 @ 120s), `leg_extension` (3×12–15 @ 60s), `lying_leg_curl` (3×12–15 @ 60s), `standing_calf_raise` (4×12–15 @ 60s)
  - **Shoulders**: `overhead_press` (4×6–8 @ 150s), `arnold_press` (3×8–12 @ 90s), `cable_lateral_raise` (4×12–15 @ 60s), `reverse_pec_deck` (4×12–15 @ 60s), `barbell_shrug` (3×10–12 @ 60s)
  - **Arms**: `close_grip_bench` (4×6–8 @ 120s), `barbell_curl` (4×8–10 @ 90s), `skull_crusher` (3×10–12 @ 90s), `incline_db_curl` (3×10–12 @ 60s), `tricep_rope_pushdown` (3×12–15 @ 60s), `hammer_curl` (3×12–15 @ 60s)
- **Progression Model**: Double progression within each day; ideal candidate for `P1` **Low Dynamicism** nudges (`FR-DYN-004`) when an accessory stalls after 8–12 weeks unshuffled.
- **Shuffle Compatibility**: **High** — `Arms` and `Shoulders` days showcase `P1` antagonist supersets (`FR-RTN-003`). Requires `P1` online additions (`db_fly`, `incline_machine_press`, `barbell_shrug`) for full parity.
- **Licensing / Original Adaptation**: Generic classic bodybuilding 5-day body-part split (common domain training taxonomy; no branded/athlete trademarked name used).

---

### 4.3 Endurance — Muscular Endurance & Strength-Conditioning (`R11`–`R14`)

> All Endurance routines operate strictly via **straight sets × reps × load** with shortened rests (`30–75s`) to build muscular fatigue resistance and work capacity. Zero GPS running, pure cardio, or `P2` timed-round circuit engines.

#### `R11` — Full-Body Muscular Endurance Foundations *(MVP — 2 Template Days)*
- **Read-Only Tags**: `experienceLevel: "beginner"` · `specialization: "endurance"` · `programGroupId: "beg-fb-end"`
- **Days/Week & Split**: 3 days/week alternating `Endure A / Endure B`; 15–20 rep range, short `45s` rest intervals, balanced compound/bodyweight/machine mix.
- **Representative Workouts & Prescription**:
  - **Endure A**: `goblet_squat` (3×15–20 @ 45s), `push_up` (3×12–20 @ 45s), `inverted_row` (3×12–15 @ 45s), `db_romanian_deadlift` (3×15–20 @ 45s), `standing_db_press` (3×12–15 @ 45s), `plank` (3×30–60s @ 45s)
  - **Endure B**: `bodyweight_reverse_lunge` (3×12–16 @ 45s), `machine_chest_press` (3×15–20 @ 45s), `lat_pulldown` (3×15–20 @ 45s), `back_extension` (3×15–20 @ 45s), `db_lateral_raise` (3×15–20 @ 45s), `dead_bug` (3×12–16 @ 45s)
- **Progression Model**: Rep progression first (12/15 → 20 reps) while holding `45s` rest fixed, then increase external load +1–2.5 kg (+2.5–5 lb) and reset to bottom of range.
- **Shuffle Compatibility**: **Excellent** — every slot maps to `>= 4` low-skill DB/machine/cable/bodyweight substitutes in `C_P0` (`reverse_lunge`, `step_up`, `cable_pull_through`, `machine_row`, `assisted_pull_up`, `machine_shoulder_press`, `cable_crunch`).
- **Licensing / Original Adaptation**: Built from general NSCA/ACSM muscular-endurance programming ranges (`>= 12–15` reps, `<= 60s` rest). Fully original.

#### `R12` — Upper / Lower High-Rep Density (4-Day) *(`P1` Online — 4 Template Days)*
- **Read-Only Tags**: `experienceLevel: "intermediate"` · `specialization: "endurance"` · `programGroupId: "int-ul-end"`
- **Days/Week & Split**: 4 days/week (`Upper Endure A`, `Lower Endure A`, `Upper Endure B`, `Lower Endure B`), higher volume (4 sets × 12–20 reps) with tight `45–60s` rest for metabolic resistance density.
- **Representative Workouts & Prescription**:
  - **Upper Endure A**: `db_bench_press` (4×12–15 @ 60s), `seated_cable_row` (4×12–15 @ 60s), `push_up` (3×15–20 @ 45s), `lat_pulldown` (3×12–15 @ 60s), `db_lateral_raise` (3×15–20 @ 45s), `pallof_press` (3×12–15 @ 45s)
  - **Lower Endure A**: `goblet_squat` (4×15–20 @ 60s), `db_romanian_deadlift` (4×12–15 @ 60s), `walking_lunge` (3×12–16 @ 60s), `leg_extension` (3×15–20 @ 45s), `seated_leg_curl` (3×15–20 @ 45s), `standing_calf_raise` (4×15–20 @ 45s)
  - **Upper Endure B**: `machine_chest_press` (4×12–15 @ 60s), `chest_supported_row` (4×12–15 @ 60s), `standing_db_press` (3×12–15 @ 60s), `neutral_grip_pulldown` (3×12–15 @ 60s), `cable_face_pull` (3×15–20 @ 45s), `cable_woodchopper` (3×12–15 @ 45s)
  - **Lower Endure B**: `leg_press` (4×15–20 @ 60s), `cable_pull_through` (4×15–20 @ 60s), `step_up` (3×12–16 @ 60s), `lying_leg_curl` (3×15–20 @ 45s), `back_extension` (3×15–20 @ 45s), `hanging_leg_raise` (3×12–15 @ 45s)
- **Progression Model**: Density progression — trim rest from `60s → 45s` or add +1–2 reps per set before nudging weight upward.
- **Shuffle Compatibility**: **Excellent** — 100% covered inside `C_P0` (zero new exercises required!), making it a fast `P1` online addition.
- **Licensing / Original Adaptation**: Original metabolic-resistance straight-set design grounded in public exercise-science principles (no timed-interval clock required).

#### `R13` — Kettlebell & Barbell Work-Capacity Endurance *(`P1` Online — 3 Template Days)*
- **Read-Only Tags**: `experienceLevel: "intermediate"` · `specialization: "endurance"` · `programGroupId: "int-kbbb-end"`
- **Days/Week & Split**: 3 days/week (`KB/BB Day A`, `B`, `C`) combining ballistic hinges, front-loaded squats, presses, pulls, and loaded carries as straight sets.
- **Representative Workouts & Prescription**:
  - **KB/BB Day A**: `kettlebell_swing` (5×15–20 @ 60s), `kettlebell_goblet_squat` (4×10–12 @ 60s), `kb_clean_and_press` (4×6–10 @ 75s), `single_arm_db_row` (4×10–12 @ 60s), `kb_rack_carry` (3×30–40m @ 60s)
  - **KB/BB Day B**: `trap_bar_deadlift` (4×8–10 @ 90s), `barbell_front_squat` (4×8–10 @ 90s), `push_press` (4×8–10 @ 75s), `pull_up` (4×6–10 @ 75s), `farmers_carry` (3×30–40m @ 60s)
  - **KB/BB Day C**: `romanian_deadlift` (4×10–12 @ 75s), `reverse_lunge` (4×10–12 @ 60s), `landmine_press` (4×10–12 @ 60s), `inverted_row` (4×12–15 @ 60s), `med_ball_slam` (4×10–15 @ 60s)
- **Progression Model**: Double progression on reps/distance-as-reps at fixed short rest intervals (`60–90s`); progress kettlebell/barbell weight once top reps are achieved with RPE <= 8.
- **Shuffle Compatibility**: **High** — `kettlebell_goblet_squat` ↔ `goblet_squat` and `kb_clean_and_press` ↔ `half_kneeling_landmine_press` / `standing_db_press`. Note: requires `P1` expansion for `kettlebell_goblet_squat` and `kb_clean_and_press`, plus carry distance-as-reps UI note.
- **Licensing / Original Adaptation**: Inspired by open hardstyle kettlebell and general-physical-preparedness (GPP) traditions (Dan John / classic barbell-complex principles simplified into straight sets). No trademarked programs (e.g., S&S, Armor Building) copied.

#### `R14` — 10×10 High-Volume Fatigue Resistance *(`P1` Online — 4 Template Days)*
- **Read-Only Tags**: `experienceLevel: "advanced"` · `specialization: "endurance"` · `programGroupId: "adv-10x10-end"`
- **Days/Week & Split**: 4 days/week (`Upper Density`, `Lower Density`, `Arms/Shoulders`, `Posterior/Core`) pairing two primary `10×10` fatigue-resistance blocks with concise secondary work. *(Traditional tempo prescriptions omitted per `FR-RTN-002`.)*
- **Representative Workouts & Prescription**:
  - **Upper Density**: `barbell_bench_press` (10×10 @ 75s), `barbell_bent_over_row` (10×10 @ 75s), `incline_db_bench` (3×10–12 @ 60s), `lat_pulldown` (3×10–12 @ 60s), `cable_face_pull` (3×15 @ 60s)
  - **Lower Density**: `barbell_back_squat` (10×10 @ 90s), `lying_leg_curl` (10×10 @ 75s), `leg_extension` (3×12–15 @ 60s), `hanging_leg_raise` (3×12–15 @ 60s), `standing_calf_raise` (3×15 @ 60s)
  - **Arms/Shoulders**: `dip` (5×10 @ 75s), `chin_up` (5×10 @ 75s), `db_shoulder_press` (4×10–12 @ 60s), `rear_delt_fly` (3×12–15 @ 60s), `cable_curl` (3×12–15 @ 60s)
  - **Posterior/Core**: `romanian_deadlift` (6×10 @ 90s), `t_bar_row` (6×10 @ 75s), `walking_lunge` (3×12 @ 60s), `ab_wheel_rollout` (3×10–12 @ 60s), `farmers_carry` (3×30–40m @ 60s)
- **Progression Model**: Start at ~60% estimated 1RM for `10×10`; add +2.5–5% load only after completing all 100 reps within prescribed rest windows.
- **Shuffle Compatibility**: **High** — note high-volume `targetSets: 10` sits comfortably inside `FR-RTN-002`'s `1–20` sets limit; Dynamicism effort normalization (`RES-003`) accounts cleanly for high total volume × moderate relative intensity.
- **Licensing / Original Adaptation**: Inspired by historic mid-century 10×10 high-volume training popularized as German Volume Training (Vince Gironda / Rolf Feser lineage). Original pairings, zero tempo cues, zero copyrighted books/brand names copied.

---

### 4.4 Sport-Specific — Resistance & Strength-Conditioning (`R15`–`R18`)

> Covers **Wrestling / Grappling** (Beginner `R15` & Intermediate `R16`), **Field / Court Explosive Power** (`R17`), and **Combat / Boxing Rotational Strength** (`R18`). Every exercise logs natively via sets × reps × load.

#### `R15` — Grappling & Wrestling Foundations *(`P1` Online — 2 Template Days)*
- **Read-Only Tags**: `experienceLevel: "beginner"` · `specialization: "sport_specific"` · `sportTag: "wrestling_grappling"` · `programGroupId: "beg-wrestling-sport"`
- **Days/Week & Split**: 2–3 days/week alternating `Foundations A / Foundations B` (designed to sit alongside mat/sparring practices without excessive fatigue). Emphasizes hip hinge, grip, pulling, unilateral stability, and anti-rotation core.
- **Representative Workouts & Prescription**:
  - **Foundations A**: `goblet_squat` (3×8–10 @ 90s), `push_up` (3×10–15 @ 60s), `inverted_row` (3×10–12 @ 75s), `db_romanian_deadlift` (3×8–10 @ 90s), `farmers_carry` (3×30m @ 60s), `plank` (3×30–60s @ 45s)
  - **Foundations B**: `reverse_lunge` (3×8–10 @ 90s), `standing_db_press` (3×8–10 @ 90s), `lat_pulldown` (3×10–12 @ 75s), `db_hip_thrust` (3×10–12 @ 75s), `dead_hang` (3×20–45s @ 60s), `dead_bug` (3×10–12 @ 45s)
- **Progression Model**: Double progression across rep/time/distance bands; keep `targetRir: 2–3` in-season so strength work reinforces mat training.
- **Shuffle Compatibility**: **High** — `dead_hang` ↔ `farmers_carry` / grip accessories; all other slots swap cleanly in `C_P0`.
- **Licensing / Original Adaptation**: Original youth/novice grappling GPP plan drawn from collegiate wrestling and BJJ strength-conditioning principles. No copyrighted coaching manual text; avoids unsafe neck-bridge prescriptions.

#### `R16` — Wrestling & Grappling Strength & Pulling Capacity *(MVP — 2 Template Days)*
- **Read-Only Tags**: `experienceLevel: "intermediate"` · `specialization: "sport_specific"` · `sportTag: "wrestling_grappling"` · `programGroupId: "int-wrestling-sport"`
- **Days/Week & Split**: 2 unique days (`Mat Strength A`, `Mat Strength B`), runnable 2×/week in-season or 3–4×/week off-season (`A/B/A` or `A/B/A/B`). Built around **isometric/pulling dominance, hip-hinge drive, Zercher posture strength, anti-rotation core, and heavy carries**.
- **Representative Workouts & Prescription**:
  - **Mat Strength A**: `trap_bar_deadlift` (4×5 @ 180s), `weighted_pull_up` (4×5–8 @ 150s), `single_arm_db_row` (3×8–10 @ 90s), `bulgarian_split_squat` (3×8–10 @ 90s), `cable_face_pull` (3×15 @ 60s), `pallof_press` (3×12 @ 60s)
  - **Mat Strength B**: `zercher_squat` (4×5–6 @ 180s), `landmine_press` (4×6–8 @ 90s), `pendlay_row` (4×5–6 @ 120s), `barbell_hip_thrust` (3×8–10 @ 90s), `farmers_carry` (4×30–40m @ 75s), `hanging_leg_raise` (3×10–15 @ 60s)
- **Progression Model**: Double progression on pulls/unilaterals/core; +2.5–5 kg (+5–10 lb) linear wave on `trap_bar_deadlift`, `zercher_squat`, and `weighted_pull_up` across 3-week build / 1-week moderate rotation.
- **Shuffle Compatibility**: **High** — `zercher_squat` ↔ `barbell_front_squat` / `safety_bar_squat`; `trap_bar_deadlift` ↔ `conventional_deadlift` / `sumo_deadlift`; `landmine_press` ↔ `half_kneeling_landmine_press` / `incline_db_bench`; `farmers_carry` ↔ `trap_bar_carry` / `zercher_carry` / `suitcase_carry`; `weighted_pull_up` ↔ `chin_up` / `neutral_grip_pulldown`.
- **Licensing / Original Adaptation**: Original strength-and-conditioning template informed by collegiate wrestling, judo, and BJJ S&C literature (focusing on grip/pulling, Zercher framing, hip extension, and anti-rotation). Zero proprietary team playbooks or copyrighted manuals used.

#### `R17` — Field & Court Explosive Power *(MVP — 2 Template Days)*
- **Read-Only Tags**: `experienceLevel: "intermediate"` · `specialization: "sport_specific"` · `sportTag: "field_court_power"` · `programGroupId: "int-field-sport"`
- **Days/Week & Split**: 2 unique days (`Power Lower`, `Power Upper`), runnable 2–4×/week (ideal off-season/pre-season for basketball, soccer, football, tennis, and lacrosse athletes). Prioritizes **triple extension, unilateral force production, eccentric hamstring strength, overhead drive, and lateral core stability**.
- **Representative Workouts & Prescription**:
  - **Power Lower**: `hang_power_clean` (4×3 @ 180s), `barbell_back_squat` (4×5 @ 180s), `bulgarian_split_squat` (3×6–8 @ 90s), `nordic_hamstring_curl` (3×5–8 @ 120s), `standing_calf_raise` (3×12–15 @ 60s), `med_ball_rotational_slam` (3×8–10 @ 60s)
  - **Power Upper**: `push_press` (4×4–5 @ 150s), `incline_db_bench` (4×6–8 @ 120s), `chest_supported_row` (4×8–10 @ 90s), `chin_up` (3×6–10 @ 120s), `suitcase_carry` (3×30m @ 60s), `ab_wheel_rollout` (3×8–12 @ 60s)
- **Progression Model**: Keep explosive lifts (`hang_power_clean`, `push_press`) crisp at RPE 7–8 (no grind); add +2.5 kg when bar speed/form remains solid across all sets. Double progression on unilateral/eccentric/core slots.
- **Shuffle Compatibility**: **High** — `hang_power_clean` swaps in `C_P0` with `kettlebell_swing` / `trap_bar_deadlift` (`equivalent` explosive/hinge edges; `power_clean` arrives in `P1`); `nordic_hamstring_curl` ↔ `seated_leg_curl` / `lying_leg_curl` / `single_leg_rdl`; `suitcase_carry` ↔ `kb_rack_carry` / `farmers_carry`; `med_ball_rotational_slam` ↔ `med_ball_slam` / `cable_woodchopper`.
- **Licensing / Original Adaptation**: Original athletic template reflecting general NSCA CSCS-aligned field/court strength-power principles. Zero copyrighted athletic academy programs reproduced.

#### `R18` — Combat / Boxing Rotational Strength & Conditioning *(`P1` Online — 4 Template Days)*
- **Read-Only Tags**: `experienceLevel: "advanced"` · `specialization: "sport_specific"` · `sportTag: "combat_boxing"` · `programGroupId: "adv-combat-sport"`
- **Days/Week & Split**: 4 days/week (`Lower Power`, `Upper Drive`, `Core & Rotational`, `Endurance Strength`). Expresses punch-chain force transfer (ground → hip → rotational trunk → single-arm press) and anaerobic-glycolytic muscular endurance strictly via **sets × reps × load** (*timed bag/shadowboxing rounds belong to `P2` Circuit Training per BRD §4.2*).
- **Representative Workouts & Prescription**:
  - **Lower Power**: `trap_bar_deadlift` (4×4 @ 180s), `bulgarian_split_squat` (3×6–8 @ 90s), `power_clean` (4×3 @ 180s), `glute_ham_raise` (3×8–10 @ 90s), `standing_calf_raise` (3×12–15 @ 60s), `med_ball_rotational_slam` (4×8 @ 60s)
  - **Upper Drive**: `landmine_press` (4×6–8 @ 90s), `weighted_pull_up` (4×5–8 @ 120s), `push_press` (4×5 @ 150s), `single_arm_db_row` (3×8–10 @ 90s), `cable_face_pull` (3×15 @ 60s), `cable_woodchopper` (3×10–12 @ 60s)
  - **Core & Rotational**: `zercher_carry` (4×30m @ 75s), `barbell_split_squat` (3×6–8 @ 120s), `half_kneeling_landmine_press` (4×6–8 @ 90s), `towel_pull_up` (3×6–10 @ 120s), `russian_twist` (3×16–20 @ 60s), `med_ball_slam` (4×8–10 @ 60s)
  - **Endurance Strength**: `kettlebell_swing` (5×15–20 @ 60s), `db_push_press` (4×10–12 @ 60s), `db_bench_press` (3×12–15 @ 60s), `seal_row` (3×12–15 @ 60s), `suitcase_carry` (3×30–40m @ 60s), `side_plank` (3×30–45s @ 45s)
- **Progression Model**: 3-week load-and-velocity build + 1-week deload aligned around fight/sparring load (RPE 7.5–8.5 on power days; density/rep progression on Endurance Strength day).
- **Shuffle Compatibility**: **High** — unilateral press/pull and carry clusters enjoy deep equivalence edges; requires `P1` expansion (`power_clean`, `glute_ham_raise`, `barbell_split_squat`, `towel_pull_up`, `russian_twist`, `db_push_press`, `seal_row`, `side_plank`).
- **Licensing / Original Adaptation**: Original boxing/MMA S&C resistance split synthesized from open combat-sport biomechanics literature. Strictly excludes timed round circuits (`P2`).

---

## 5. Exact Unique Exercise Catalog Union & Swap-Pool Audit

All counts below were programmatically computed and verified for **zero duplicate IDs within any routine day**, **zero missing catalog references**, and **disjoint set arithmetic** (`U_MVP ∩ S_swap = ∅`).

### 5.1 Set-Union Summary

| Set | Definition | Exact Count | Notes |
| --- | --- | :---: | --- |
| **`U_MVP`** | Unique exercises across the **20 MVP starter routine days** (`8` programs) | **`64`** | Guaranteed offline on cold start (`FR-LIB-001`) |
| **`S_swap`** | Additional swap-only candidate exercises bundled locally in `P0` | **`33`** | Guarantees `>= 5` total candidates per `movementPattern` |
| **`C_P0`** | **Total `P0` Local Bundled Catalog (`U_MVP ∪ S_swap`)** | **`97`** | Drives the `NFR-PERF-005` media footprint audit |
| **`U_all18`** | Unique exercises across **all 18 surveyed routines** (`58` days) | **`107`** | `89` already in `C_P0` + `18` added in `P1` |
| `C_P0 \ U_all18` | Pure swap-pool breadth exercises in `P0` not used directly in `R01`–`R18` | `8` | `assisted_pull_up`, `band_pull_apart`, `floor_press`, `machine_row`, `machine_shoulder_press`, `safety_bar_squat`, `single_leg_rdl`, `trap_bar_carry` |
| **`U_all18 \ C_P0`** | Additional exercises introduced by the **10 `P1` online programs** | **`18`** | Delivered via `FR-LIB-005` CDN expansion |
| `C_P0 ∪ U_all18` | Combined union of `P0` local + all 18 surveyed routines | **`115`** | Remaining `~35–65` slots in `FR-LIB-005` (`150–180+`) cover long-tail gym machines, cables, and `P2` circuit prep |

> **Arithmetic Verification**: `|U_all18 ∩ C_P0| = 89` · `|C_P0 \ U_all18| = 8` (`89 + 8 = 97 = |C_P0|`) · `|U_all18 \ C_P0| = 18` (`89 + 18 = 107 = |U_all18|`, `97 + 18 = 115 = |C_P0 ∪ U_all18|`).
> The exact 8 exercises in `C_P0 \ U_all18` are: `assisted_pull_up`, `band_pull_apart`, `floor_press`, `machine_row`, `machine_shoulder_press`, `safety_bar_squat`, `single_leg_rdl`, and `trap_bar_carry`.

### 5.2 Movement-Pattern Swap Depth (`C_P0 = 97`, All 10 BRD §5.1 Enums)

To satisfy `EVAL-NOV-001` (`>= 90%` novel slots vs. prior 2 sessions and mean Jaccard distance `>= 0.50` across 3 consecutive *Shuffle Again* calls) without excessive silent retention (`FR-SHF-010`), **every movement pattern has at least `5` distinct exercises** in `C_P0`:

| `movementPattern` | In `U_MVP` | Added in `S_swap` | **Total in `C_P0`** | Shuffle Sufficiency Assessment |
| --- | :---: | :---: | :---: | --- |
| `squat` | 6 | +2 | **8** | Strong (barbell, front, pause, zercher, SSB, goblet, leg press, hack) |
| `hinge` | 11 | +4 | **15** | Deep (conv, sumo, trap bar, deficit, RDL, SLDL, DB RDL, single-leg RDL, good morning, hip thrust, pull-through, KB swing, hang clean, back ext, nordic) |
| `horizontal_push` | 10 | +2 | **12** | Deep (BB/DB flat & incline, pause, close-grip, floor press, dip, push-up, machine, cable, landmine) |
| `horizontal_pull` | 7 | +3 | **10** | Strong (bent-over, Pendlay, T-bar, cable, machine, chest-supported, 1-arm DB, inverted, face pull, band pull-apart) |
| `vertical_push` | 4 | +3 | **7** | Strong (OHP, push press, seated/standing DB, Arnold, machine, half-kneeling landmine) |
| `vertical_pull` | 4 | +3 | **7** | Strong (pull-up, chin-up, weighted, assisted, wide/neutral pulldown, straight-arm pulldown) |
| `lunge` | 2 | +3 | **5** | Adequate (Bulgarian split, walking, DB reverse, BW reverse, step-up) |
| `carry` | 2 | +3 | **5** | Adequate (farmer's, suitcase, KB rack, trap bar, Zercher) |
| `core` | 6 | +3 | **9** | Strong (plank, dead bug, ab wheel, hanging leg raise, cable crunch, Pallof, woodchopper, med-ball slam & rotational slam) |
| `isolation` | 12 | +7 | **19** | Strong across arms/delts/legs (4 biceps, 3 triceps + close-grip, 4 delts, 2 chest flys, 3 quad/ham, 2 calves, 1 traps) |
| **Total** | **64** | **+33** | **97** | **Min pool depth = `5` per movement pattern** |

### 5.3 Primary-Muscle & Structural Tag Breakdown (`C_P0 = 97`)

- **Primary Muscles (`FR-RTN-005` coverage)**: `lats` (16), `shoulders` (15), `chest` (15), `hamstrings` (15), `quads` (14), `upper_back` (13), `core` (12), `glutes` (9), `triceps` (6), `biceps` (5), `forearms` (4), `traps` (3), `calves` (2), `lower_back` (1). *(Note: counts sum > 97 because multi-primary compounds like `conventional_deadlift` credit both `hamstrings` and `glutes`.)*
- **Mechanics**: `compound`: `70` (72.2%) · `isolation`: `27` (27.8%)
- **Laterality**: `bilateral`: `81` (83.5%) · `unilateral`: `16` (16.5%)
- **Load Type**: `external`: `84` (86.6%) · `bodyweight`: `12` (12.4%) · `assisted`: `1` (1.0%)
- **Equipment Filter Tag (`FR-LIB-002`)**: `barbell` (30), `dumbbell` (22), `cable` (14), `machine` (13), `bodyweight` (12), `other` (3: ab wheel, med balls), `kettlebell` (2), `band` (1).

### 5.4 Complete Enumerated Catalog Lists (Seed Input for `01-exercise-library`)

**`U_MVP` (64 exercises referenced directly by the 20 MVP template days)**:
- `squat` (6): `barbell_back_squat`, `barbell_front_squat`, `goblet_squat`, `high_bar_pause_squat`, `leg_press`, `zercher_squat`
- `hinge` (11): `back_extension`, `barbell_hip_thrust`, `conventional_deadlift`, `db_romanian_deadlift`, `deficit_deadlift`, `good_morning`, `hang_power_clean`, `nordic_hamstring_curl`, `romanian_deadlift`, `sumo_deadlift`, `trap_bar_deadlift`
- `horizontal_push` (10): `barbell_bench_press`, `cable_chest_press`, `close_grip_bench`, `db_bench_press`, `dip`, `incline_db_bench`, `landmine_press`, `machine_chest_press`, `pause_bench_press`, `push_up`
- `horizontal_pull` (7): `barbell_bent_over_row`, `cable_face_pull`, `chest_supported_row`, `inverted_row`, `pendlay_row`, `seated_cable_row`, `single_arm_db_row`
- `vertical_push` (4): `db_shoulder_press`, `overhead_press`, `push_press`, `standing_db_press`
- `vertical_pull` (4): `chin_up`, `lat_pulldown`, `pull_up`, `weighted_pull_up`
- `lunge` (2): `bodyweight_reverse_lunge`, `bulgarian_split_squat`
- `carry` (2): `farmers_carry`, `suitcase_carry`
- `core` (6): `ab_wheel_rollout`, `dead_bug`, `hanging_leg_raise`, `med_ball_rotational_slam`, `pallof_press`, `plank`
- `isolation` (12): `barbell_curl`, `cable_fly`, `db_curl`, `db_lateral_raise`, `hammer_curl`, `leg_extension`, `lying_leg_curl`, `rear_delt_fly`, `seated_leg_curl`, `skull_crusher`, `standing_calf_raise`, `tricep_rope_pushdown`

**`S_swap` (33 swap-only local `P0` exercises)**:
- `squat` (2): `hack_squat`, `safety_bar_squat`
- `hinge` (4): `cable_pull_through`, `kettlebell_swing`, `single_leg_rdl`, `stiff_leg_deadlift`
- `horizontal_push` (2): `floor_press`, `incline_barbell_bench`
- `horizontal_pull` (3): `band_pull_apart`, `machine_row`, `t_bar_row`
- `vertical_push` (3): `arnold_press`, `half_kneeling_landmine_press`, `machine_shoulder_press`
- `vertical_pull` (3): `assisted_pull_up`, `neutral_grip_pulldown`, `straight_arm_pulldown`
- `lunge` (3): `reverse_lunge`, `step_up`, `walking_lunge`
- `carry` (3): `kb_rack_carry`, `trap_bar_carry`, `zercher_carry`
- `core` (3): `cable_crunch`, `cable_woodchopper`, `med_ball_slam`
- `isolation` (7): `cable_lateral_raise`, `db_shrug`, `incline_db_curl`, `overhead_tricep_ext`, `pec_deck`, `reverse_pec_deck`, `seated_calf_raise`

**`U_all18 \ C_P0` (18 `P1` online additions needed by deferred routines `R02`–`R18`)**:
`barbell_shrug`, `barbell_split_squat`, `cable_curl`, `db_fly`, `db_hip_thrust`, `db_push_press`, `dead_hang`, `glute_ham_raise`, `incline_machine_press`, `kb_clean_and_press`, `kettlebell_goblet_squat`, `power_clean`, `preacher_curl`, `russian_twist`, `seal_row`, `side_plank`, `towel_pull_up`, `weighted_dip`.

### 5.5 Special Logging Conventions (`FR-LOG-002` / `OD-05`)

To keep `LoggedSet` uniform (`weightKg`, `reps`, optional `rpe`/`rir`) without adding a `setType` selector or bespoke timer-per-set mode in `P0`:
- **Isometric Holds** (`plank`, `side_plank`, `dead_hang`): Store hold duration in seconds inside `reps` (e.g., `45` = 45s hold), clearly noted in the exercise `name`/slot `notes` (`sec-as-reps`), and exclude isometric holds from Epley e1RM calculation.
- **Loaded Carries** (`farmers_carry`, `suitcase_carry`, `kb_rack_carry`, `trap_bar_carry`, `zercher_carry`): Store carried distance in meters (or standard trip units) inside `reps` (e.g., `30` = 30m trip), with load per hand vs. total clarified via `OD-05`. Note: Dynamicism (`RES-003`) should flag `isometric` / `carry` units appropriately so a `40m` carry does not look like a 40-rep squat.

---

## 6. Multi-Frame Media Asset Footprint & `NFR-PERF-005` Compliance

### 6.1 Exercise Data & Artwork Licensing Options (`OD-01`)

Per Product-Owner direction, `P0` prioritizes **existing free open-source workout SVG/vector libraries (or free commercial WebP fallback)** rather than commissioning or generating custom exercise artwork. See §6.5 for the full programmatic `C_P0 = 97` audit and real measured asset weights.

| Source Option | Coverage & Format (`C_P0 = 97` Audited) | Commercial License Terms | Key Risks / Notes |
| --- | --- | --- | --- |
| **`bryllim/workout-guide ∪ everkinetic/data`** *(Recommended Pure-SVG)* | **`87/97` matched** (`81` exact + `6` close, `10` missing); `3f` transparent `512×512` single-`<path>` SVGs + `2f` EK fills (`7.73 MB` proj97 unminified) | Code **MIT** (`workout-guide`); artwork **`CC BY-SA 4.0`** (credit Bryl Lim + Everkinetic, note modifications, no extraction DRM on adapted art) | Zero custom-art generation for `~90%` of `C_P0`; `4` `U_MVP` + `6` `S_swap` gaps handled cleanly via alias/swap or `RepDB` pairing (§6.5); native Dark/Light tinting |
| **`RepDB` (`RepDB/exercise-dataset`)** *(Recommended Max-Coverage Fallback)* | **`94/97` matched** (`85` exact + `9` close, `3` missing; **`0` `U_MVP` missing!**); `512×512` flat RGB **WebP** (`1,231` frames / `708` ex, `3.25 MB` proj97 measured) | RepDB Free Tier License v1.0: commercial in-app OK with visible `"Exercise data by RepDB (repdb.co)"` credit; Term 3 no dataset redistribution; Term 5 no generative-AI derivation | Highest off-the-shelf athletic coverage (incl. dynamic 2f `zercher-squat`); solid `#D6F1FD` no-alpha raster backdrop needs card framing on AMOLED `#000000`; `5` matched lifts are `1f` holds |
| **`AlexMollard/Open-Exercise-Art`** | **`86/97` matched** (`77` exact + `9` close, `11` missing); `562` live transparent **`1f`-only** SVGs (`2.54 MB` proj97) | Artwork **`CC BY-SA 4.0`**; offline build scripts `GPL-3.0-or-later`; AI-generated Ironvellum base PNGs | **Fails `FR-LIB-001` (`>= 2` frames/ex)** standalone; useful only as static reference fallback |
| **`wger` Open API (`wger-project/wger`)** | `979–988` exercises, `402` images, `178` videos (partial, mixed PNG/JPG/GIF) | App code AGPL-3.0; individual images CC-BY 4 / CC-BY-SA 3–4 (per-asset attribution & share-alike checks) | Inconsistent styles; `< 45%` image coverage; unsuitable as cohesive primary frame library |
| **`yuhonas/free-exercise-db`** | `876` exercises (Unlicense JSON + paired JPG stills) | JSON metadata is public domain (Unlicense), **but upstream `wrkout/exercises.json` warns JPG photos were scraped without copyright clearance** | **Do NOT bundle JPG stills commercially** without independent legal clearance; safe only for structural reference metadata |
| **AscendAPI / ExerciseDB Packs** | `1,500+` exercises (PNG/GIF packs; RapidAPI V2 offers MP4/WebP) | One-time pack purchase: USD 300 (`180p/360p`), USD 500 (`720p`), USD 600 (`1080p`); API free URLs rotate weekly | GIF format bloats app size vs. SVG/WebP; caching restricted on free API plans |

### 6.2 `P0` Bundled Media Size Comparison (`N_P0 = 97` Exercises)

All sizes below use **decimal MB (`1,000 KB = 1 MB`)**, consistent with mobile store size reporting. Note binary MiB conversion: `1 MB ≈ 0.954 MiB` (`1,455 KB` = `1.46 MB` decimal `≈ 1.39 MiB`, whereas `1,455 KiB ≈ 1.42 MiB`).

**Expo / React Native Release Runtime Overhead Assumption**:
- Per Expo SDK release-build documentation and 2026 RN/Hermes production benchmarks, a minimal release app ranges from `~28 MB` to `~62 MB` on Android/iOS (universal APK vs. thin-sliced store AAB/IPA with Hermes bytecode, `expo-sqlite`, navigation, vector icons, and React Native New Architecture).
- We model two bands, adding **`~3 MB`** for JS bytecode bundle, fonts, app icons, and JSON catalog seed (`97 × ~1.2 KB + 20 × ~2.0 KB ≈ 156 KB` catalog/template JSON alone):
  - **Typical store-delivered install**: **`38 MB`** (`35 MB` runtime + `3 MB` JS/fonts/seed)
  - **Conservative release ceiling**: **`63 MB`** (`60 MB` runtime + `3 MB` JS/fonts/seed)

| Media Format & Assumption (`KB/frame`) | `2` Frames/Ex (`194` files) | `3` Frames/Ex (`291` files) | `4` Frames/Ex (`388` files) | Total `P0` Install Size (`3f` / Typ–Cons) | Total `P0` Install Size (`4f` / Typ–Cons) | `NFR-PERF-005` (`<= 150 MB`) |
| --- | ---: | ---: | ---: | ---: | ---: | :---: |
| **SVG minified line-art** (`5 KB` typ) | `0.97 MB` (`970 KB`) | **`1.46 MB`** (`1,455 KB`) | `1.94 MB` (`1,940 KB`) | **`39.46–64.46 MB`** | **`39.94–64.94 MB`** | **PASS** (`~86 MB` margin) |
| **SVG detailed vector** (`12 KB` upper) | `2.33 MB` (`2,328 KB`) | `3.49 MB` (`3,492 KB`) | `4.66 MB` (`4,656 KB`) | `41.49–66.49 MB` | `42.66–67.66 MB` | **PASS** (`~82 MB` margin) |
| **WebP lossy 512×512 q75** (`18 KB` typ) | `3.49 MB` (`3,492 KB`) | **`5.24 MB`** (`5,238 KB`) | `6.98 MB` (`6,984 KB`) | **`43.24–68.24 MB`** | **`44.98–69.98 MB`** | **PASS** (`~80 MB` margin) |
| **WebP lossy 512×512 q85** (`28 KB`, prior est.) | `5.43 MB` (`5,432 KB`) | `8.15 MB` (`8,148 KB`) | `10.86 MB` (`10,864 KB`) | `46.15–71.15 MB` | `48.86–73.86 MB` | **PASS** (`~76 MB` margin) |
| **WebP lossless 512×512 flat art** (`45 KB`) | `8.73 MB` (`8,730 KB`) | `13.10 MB` (`13,095 KB`) | `17.46 MB` (`17,460 KB`) | `51.10–76.10 MB` | `55.46–80.46 MB` | **PASS** (`~70 MB` margin) |
| **JPEG 512×512 compressed** (`55 KB`) | `10.67 MB` (`10,670 KB`) | `16.01 MB` (`16,005 KB`) | `21.34 MB` (`21,340 KB`) | `54.01–79.01 MB` | `59.34–84.34 MB` | **PASS** *(no alpha / poor dark mode)* |
| **JPEG 1080p unoptimized photo** (`1,000 KB` naive) | `194.00 MB` | `291.00 MB` | `388.00 MB` | `329.00–354.00 MB` | `426.00–451.00 MB` | **FAIL** *(+179 to +301 MB over cap)* |

> **Live Measurement Calibration (§6.5)**: Actual GitHub-tree byte measurements refine two rows above: (1) **`bryllim/workout-guide` unminified Potrace SVGs** average **`26.89 KB/frame`** (median `17.61 KB`, max `117.88 KB`) → **`7.73 MB` (`union`)–`7.83 MB` (`WG`)** projected for `97` exercises (`45.73–70.83 MB` total install), heavier than theoretical `5 KB` hand-drawn line art *but* still well under `<= 10 MB` `assets/exercises/` before SVGO optimization; (2) **`RepDB/exercise-dataset` flat `512×512` WebPs** average **`17.23 KB/frame`** (median `16.41 KB`, max `38.04 KB`) → **`3.25 MB`** projected for `97` exercises (`41.25–66.25 MB` total install), substantially lighter than the prior `28 KB / 5.43 MB` estimate!

> **BRD Reference Cross-Check**: Naive `120` exercises × `3–4` unoptimized `1,000 KB` JPEGs equals **`360–480 MB`** of media alone — matching BRD `FR-LIB-001` (`~360–480 MB`). Switching to `97` lean `P0` exercises in **real open SVGs** (`3.92–7.83 MB`) or **`RepDB` WebP** (`3.25 MB`) eliminates **`97.8%–99.1%`** of media bloat and keeps total install size comfortably under **`150 MB`** (and under half of Hevy `~337 MB` / JEFIT `~319 MB`, well below Strong `~156 MB` cited in `NFR-PERF-005`).

### 6.3 `P1` Online Catalog Disk Cache Headroom (`FR-LIB-005`)

Scaling the full remote catalog to **`150` exercises** (`97` local + `18` from `P1` routines + `35` long-tail machines/cables/variants) stays tiny even under full local LRU caching:
- **SVG (`5–12 KB/frame` minified / `~27 KB/frame` unminified Potrace)**: `2.25–5.40 MB` (`3f` min) · `~12.1 MB` (`3f` unminified)
- **WebP lossy 512×512 (`17–28 KB/frame`)**: `5.10–12.60 MB` (`2–3f`) · `10.80–16.80 MB` (`4f`)
- Headroom vs. `FR-LIB-005` / `NFR-PERF-005` **`<= 100 MB` LRU cache cap**: **`> 83%` unused headroom** (even scaling to `500+` exercises in `v2.0` stays under `~42 MB` in WebP q85 `3f` or `~26 MB` at measured `RepDB` `17.23 KB/frame` × `3f`).

### 6.4 Recommended CI Asset-Budget Gate (`ADR-002` / `00-foundation-platform`)

Enforce automated build-time checks inside CI (`NFR-PERF-005`, `NFR-PLAT-003`):
1. `assets/exercises/` total bundled size **`<= 10 MB`** (fails PR if raw photos sneak in; locked Hybrid vendored pack passes at **`7.035 MB` / `7,035,388 B`**, `~2.96 MB` margin).
2. Per-frame cap: **`<= 20 KB`** for `.svg` *target after SVGO minification* (no embedded `<image>` base64 data URIs). **Current vendored status**: upstream `bryllim/workout-guide` Potrace SVGs (`83` ex, `249` files) are vendored **unmodified** (`max 117.88 KB` on `sumo_deadlift/frame-3.svg`; normalized EK SVGs `7.94–12.72 KB`); an optional SVGO pass is tracked for `ADR-002` / `00-foundation-platform` if desired to enforce `<= 20 KB/frame` strictly. For `.webp`: **`<= 40 KB`** (`512×512` max dimension; vendored `RepDB` max is **`19.91 KB`** on `cable_chest_press/frame-2.webp`).
3. Zero `.jpg`/`.jpeg`/`.gif` files permitted inside `assets/exercises/`.
4. Every covered exercise in `assets/exercises/manifest.json` declares verified file existence (`95/97` covered; remaining `2` `S_swap` gaps tracked in `ADR-002`), and `src/data/catalog.p0.json` enforces zero broken `substitutionEdges`.

### 6.5 Live Programmatic Audit of Open & Free Exercise Media Libraries (`C_P0 = 97`)

Per Product-Owner preference to **reuse existing free open-source workout SVG/vector libraries rather than generating custom artwork ourselves**, we audited live GitHub repository trees and manifests (2027-01-01) programmatically against the exact **`C_P0 = 97`** canonical catalog (`U_MVP = 64`, `S_swap = 33`), classifying every slug into exactly one disjoint bucket (`exact`, `close` visual substitute, or `missing`) and measuring **actual byte sizes** from each repository tree in decimal units (`1,000 B = 1 KB`, `1,000 KB = 1 MB`). All 4 primary repositories plus the pure-SVG union were manually reviewed to eliminate false positives (e.g., never matching `zercher_squat` to `back_squat` or `incline_barbell_bench` to `flat_bench`).

#### Exact Programmatic `C_P0 = 97` Coverage & Real Byte-Size Audit

| Library / Union (Verified Tree) | `C_P0 = 97` (`Exact / Close / Missing`) | `U_MVP = 64` (`Ex / Cl / Mi`) | `S_swap = 33` (`Ex / Cl / Mi`) | Frames/Ex & Measured Size (`mean / median / max`) | Matched MB / `proj97` MB (`Total P0` Install) | Verbatim `missing` Slugs |
| --- | :---: | :---: | :---: | :---: | :---: | --- |
| **[`bryllim/workout-guide`](https://github.com/bryllim/workout-guide)** (`302` ex × `3f` = `906` SVGs) | **`78 / 7 / 12`** (`85/97` matched) | `54 / 5 / 5` | `24 / 2 / 7` | **`3f`** · `26.89 / 17.61 / 117.88 KB` *(all-repo: `28.59 / 18.38 / 173.3 KB`)* | `6.858 MB` / **`7.83 MB`** (`45.83–70.83 MB`) | **U_MVP (5)**: `cable_chest_press`, `hang_power_clean`, `med_ball_rotational_slam`, `suitcase_carry`, `zercher_squat` · **S_swap (7)**: `floor_press`, `kb_rack_carry`, `med_ball_slam`, `safety_bar_squat`, `stiff_leg_deadlift`, `trap_bar_carry`, `zercher_carry` |
| **[`everkinetic/data`](https://github.com/everkinetic/data)** (`269` IDs: `268×2f + 1×1f` = `537` SVGs) | **`37 / 17 / 43`** (`54/97` matched) | `28 / 13 / 23` | `9 / 4 / 20` | **`2f`** · `20.21 / 20.31 / 27.99 KB` *(all-repo: `19.84 / 20.04 / 32.19 KB`)* | `2.183 MB` / **`3.92 MB`** (`41.92–66.92 MB`) | **U_MVP (23)**: `barbell_hip_thrust`, `bulgarian_split_squat`, `cable_chest_press`, `cable_face_pull`, `chest_supported_row`, `db_romanian_deadlift`, `dead_bug`, `farmers_carry`, `goblet_squat`, `hang_power_clean`, `hanging_leg_raise`, `landmine_press`, `med_ball_rotational_slam`, `nordic_hamstring_curl`, `pallof_press`, `pendlay_row`, `plank`, `push_press`, `single_arm_db_row`, `standing_db_press`, `suitcase_carry`, `sumo_deadlift`, `trap_bar_deadlift` · **S_swap (20)**: `arnold_press`, `assisted_pull_up`, `band_pull_apart`, `cable_lateral_raise`, `cable_pull_through`, `cable_woodchopper`, `half_kneeling_landmine_press`, `kb_rack_carry`, `kettlebell_swing`, `machine_row`, `machine_shoulder_press`, `med_ball_slam`, `pec_deck`, `reverse_pec_deck`, `safety_bar_squat`, `single_leg_rdl`, `step_up`, `stiff_leg_deadlift`, `trap_bar_carry`, `zercher_carry` |
| **Pure-SVG Union: `workout-guide ∪ everkinetic`** (`83` WG + `4` EK upgrades) | **`81 / 6 / 10`** (`87/97` matched) | **`56 / 4 / 4`** | **`25 / 2 / 6`** | **`2.95f` avg** · `26.97 / 17.86 / 117.88 KB` | `6.931 MB` / **`7.73 MB`** (`45.73–70.73 MB`) | **U_MVP (4)**: `cable_chest_press`, `hang_power_clean`, `med_ball_rotational_slam`, `suitcase_carry` · **S_swap (6)**: `kb_rack_carry`, `med_ball_slam`, `safety_bar_squat`, `stiff_leg_deadlift`, `trap_bar_carry`, `zercher_carry` |
| **[`AlexMollard/Open-Exercise-Art`](https://github.com/AlexMollard/Open-Exercise-Art)** (`562` live SVGs; desc says `561`) | **`77 / 9 / 11`** (`86/97`, **1f only**) | `53 / 6 / 5` | `24 / 3 / 6` | **`1f only`** · `26.18 / 22.23 / 91.9 KB` *(all-repo: `23.66 / 21.38 / 91.9 KB`)* | `2.251 MB` / **`2.54 MB`** (`40.54–65.54 MB` — *fails `>= 2f`*) | **U_MVP (5)**: `cable_chest_press`, `farmers_carry`, `hang_power_clean`, `med_ball_rotational_slam`, `suitcase_carry` · **S_swap (6)**: `kb_rack_carry`, `med_ball_slam`, `safety_bar_squat`, `stiff_leg_deadlift`, `trap_bar_carry`, `zercher_carry` |
| **[`RepDB/exercise-dataset`](https://github.com/RepDB/exercise-dataset)** (`708` ex: `523×2f + 185×1f` = `1,231` WebPs) | **`85 / 9 / 3`** (`94/97` matched) | **`60 / 4 / 0`** | `25 / 5 / 3` | **`1.95f` avg** (`1–2f`) · `17.23 / 16.41 / 38.04 KB` *(all-repo: `16.47 / 15.19 / 39.33 KB`)* | `3.154 MB` / **`3.25 MB`** (`41.25–66.25 MB`) | **U_MVP (0)**: *(none!)* · **S_swap (3)**: `cable_woodchopper`, `safety_bar_squat`, `trap_bar_carry` |

> **Audit Notes & Athletic-Lift Findings**:
> - **Surprise Wins vs. Prior Estimates**: Live tree inspection proved **`bryllim/workout-guide` DOES include** `farmer-carry`, `landmine-press`, `pallof-press`, `pendlay-row`, `trap-bar-deadlift`, and `nordic-hamstring-curl` (all `3f` SVGs; note `farmer-carry/frame-3.svg` is `~69 KB` pre-SVGO). **`RepDB` DOES include dynamic `2f` `zercher-squat`** (`start`/`peak`, `29.95 KB` combined) — not just the static hold!
> - **4 Verified `everkinetic/data` Upgrades in the Pure-SVG Union**: `zercher_squat` ← `0161` (`zecher-squats`, typo in EK), `barbell_curl` ← `0211` (`biceps-curls-with-barbell`), `neutral_grip_pulldown` ← `0096` (`v-bar-pull-down`), and `floor_press` ← `0070` (`one-arm-floor-press`, unilateral `close` substitute).
> - **Single-Frame (`1f`) Caveats**: All `86` matched `Open-Exercise-Art` assets are `1f` stills (failing `FR-LIB-001 >= 2f` standalone). Inside `RepDB`, **`5` matched lifts are `1f` `main`-only**: `farmers_carry`, `plank`, `suitcase_carry` (`exact`), plus `kb_rack_carry` and `zercher_carry` (`close` static holds).
> - **Other Audited Sources (Not Primary Candidates)**:
>   - **[`wger-project/wger`](https://github.com/wger-project/wger)** (Issue [`#2196`](https://github.com/wger-project/wger/issues/2196)): AGPL-3.0 code; per-asset CC-BY/CC-BY-SA mixed PNG/JPG/GIF stills (`979–988` ex, `402` images, `178` videos — `< 45%` coverage, inconsistent styles). *(Separate UI muscle-map libs: [`react-native-body-highlighter`](https://github.com/HichamELBSI/react-native-body-highlighter), [`anatome`](https://github.com/Rippy1911/anatome) — body heatmaps only, not pose frames.)*
>   - **Openclipart / FreeSVG / SVG Repo** ([Barbell](https://openclipart.org/detail/321149/barbell-silhouette), [Weight training](https://openclipart.org/detail/283150/weight-training), [FreeSVG](https://freesvg.org/exercise), [SVG Repo `Exercise Pictograms`](https://www.svgrepo.com/svg/87238/exercise), [Weightlifting](https://www.svgrepo.com/svg/152647/weightlifting)): CC0 single static icons only (inconsistent strokes; suitable solely for UI category/equipment icons).
>   - **[`yuhonas/free-exercise-db`](https://github.com/yuhonas/free-exercise-db)** (Issue [`#13`](https://github.com/yuhonas/free-exercise-db/issues/13)) & **[`Cawlumm/open-exercise-db`](https://github.com/Cawlumm/open-exercise-db)**: **DO NOT bundle JPGs commercially** — `free-exercise-db` warns upstream `wrkout/exercises.json` photos lack copyright clearance, and `open-exercise-db` claims CC0 yet imports those same images `"as-is"`.
>   - **Wikimedia Commons ([`Category:Weight_training_diagrams`](https://commons.wikimedia.org/wiki/Category:Weight_training_diagrams)) & [`opentraining-exercises`](https://github.com/chaosbastler/opentraining-exercises)**: Older mirrors of Everkinetic (`CC BY-SA 3.0`), superseded by `everkinetic/data` (`CC BY-SA 4.0`) + `bryllim/workout-guide`.
>   - **`everkinetic/data` Data Quirks**: `exercises.json` contains a duplicate `id_num 0020` (`tate-press` / `back-flys-exercise-band`, unused in `C_P0`) and `23` JSON items without `dist/svg/` files; `0244-tension.svg` is `1f` only.

#### Real Free Library Aesthetic & Technical Comparison

| Library | Actual Artwork Style | Dark / Light AMOLED Tinting | Frames/Ex & Weight | License & Attribution Obligations | Practical Role / Gap-Handling Notes |
| --- | --- | --- | :---: | --- | --- |
| **`bryllim/workout-guide`** | Crisp monochrome **outline contour** (`single <path>`, Everkinetic lineage; uniform `512×512` `viewBox`) | **Native `currentColor` / fill tinting** on transparent bg — drops cleanly onto `#000000` / `#181B21` Dark & `#FFFFFF` Light | `3f` · `26.89 KB` mean (`7.83 MB` proj97 pre-SVGO) | **MIT** (code) + **`CC BY-SA 4.0`** (assets; 76 first poses traced from Everkinetic). Credit Bryl Lim + Everkinetic, link license, note edits, no DRM/TPM on adapted SVGs. App code stays proprietary. | Primary **pure-SVG** foundation (`85/97`, `54/5/5` on `U_MVP`). Run SVGO pass to shrink Potrace paths below `20 KB/frame` where feasible. |
| **`everkinetic/data`** | Clean classic 2010–2016 gym-diagram line art (consistent anatomy across `269` IDs) | **Raw SVGs embed solid `#FFF` backdrop rect + `#333` foreground** — requires build-time strip/recolor to `#E5E7EB` on transparent bg for Dark Mode | `2f` · `20.21 KB` mean (`3.92 MB` proj97) | **`CC BY-SA 4.0`** ([deed](https://creativecommons.org/licenses/by-sa/4.0/deed.en)). Same share-alike/no-DRM rules on **adapted SVGs** only (not app code). | Best **gap-filler** for `workout-guide`: upgrades **`zercher_squat`**, **`barbell_curl`**, **`neutral_grip_pulldown`**, and **`floor_press`** (`+2` matched, `+3` exact → **`87/97`**). |
| **`AlexMollard/Open-Exercise-Art`** | Clean white/silver hollow **contour ribbons** (`fill="currentColor"`, `fill-rule="evenodd"`, tight padded `viewBox`) | **Native `currentColor`** on transparent bg (never use `fill="none"` or drawing disappears); crisp on dark `#181B21` cards | **`1f only`** · `26.18 KB` mean (`2.54 MB` proj97) | **`CC BY-SA 4.0`** (art) + `GPL-3.0-or-later` (offline build scripts only). AI-generated Ironvellum base PNGs (human-reviewed). | **Not viable standalone** (`FR-LIB-001 >= 2f`). Still lacks `10` of the exact same `WG ∪ EK` gaps plus `farmers_carry`. |
| **`RepDB/exercise-dataset`** | Polished **flat-shaded 2D color illustration** (`512×512` RGB WebP; consistent character & equipment) | **Solid `#D6F1FD` sky-blue background, NO alpha channel** — sits as a bright rounded tile inside dark `#111317` AMOLED cards unless clipped/framed | `1.95f` avg · `17.23 KB` mean (`3.25 MB` proj97) | **RepDB Free Tier License v1.0**: free commercial in-app w/ visible `"Exercise data by RepDB (repdb.co)"` credit (`rel="nofollow"` OK). **Term 3**: no dataset redistribution. **Term 5**: **no generative-AI derivation**. `premium-samples/` eval-only. | **Highest coverage (`94/97`, `0` `U_MVP` missing)** & smallest multi-frame size (`3.25 MB`). Best zero-gap fallback for `v1.0` *if* bright `#D6F1FD` tile framing is acceptable (paid Standard `USD 499` once removes bg/attribution & adds animations; Stills `USD 299`). |

#### Practical Gap-Handling Strategies (Without Custom Artwork Generation)

Because **neither** pure-SVG union (`10` missing) **nor** `RepDB` (`3` missing) hits `97/97` exact multi-frame SVGs alone, teams have three pragmatic **zero-illustration** options:
1. **Pure-SVG Consolidation (`workout-guide ∪ everkinetic`, `87/97` = `81` exact + `6` close)**:
   - For the **`6` missing `S_swap` candidates** (`kb_rack_carry`, `med_ball_slam`, `safety_bar_squat`, `stiff_leg_deadlift`, `trap_bar_carry`, `zercher_carry`), either map `close` visual references inside the same family (note `carry` would shrink from `5` to `1` without fallback assets, so keep `carry` slots covered!) or **substitute covered `C_P0` equivalents** during `ADR-002` catalog curation.
   - For the **`4` missing `U_MVP` lifts** (`cable_chest_press`, `hang_power_clean`, `med_ball_rotational_slam`, `suitcase_carry`), either (a) pair **`RepDB` WebP** *only* for the `8` covered gaps (**Hybrid**: `87/97` dark-mode SVGs + `8` RepDB tiles = **`95/97` covered, `0` `U_MVP` missing**; only `2` `S_swap` slots remain missing), or (b) swap `cable_chest_press` → `cable_fly`/`db_bench_press`, `suitcase_carry` → `farmers_carry` visual badge, etc.
2. **All-`RepDB` Free WebP (`94/97`, `0` `U_MVP` missing)**:
   - Zero `U_MVP` gaps and smallest multi-frame bundle (`3.25 MB`), requiring only `3` `S_swap` adjustments (`cable_woodchopper`, `safety_bar_squat`, `trap_bar_carry`) — or pull `cable-woodchop` (`3f` SVG) from `workout-guide`. Trade-off: solid `#D6F1FD` raster tiles violate strict `DES-001` B1 monochrome stealth unless framed neutrally or upgraded later.
3. **Hybrid `WG ∪ EK` + `RepDB` Gap Fill — APPROVED (`OC-03` / `OD-01`, `95/97` Vendored in-repo)**:
   - **Now vendored under `assets/exercises/`** ([`manifest.json`](../../assets/exercises/manifest.json), [`ATTRIBUTION.md`](../../assets/exercises/ATTRIBUTION.md), [`LICENSE-ASSETS.md`](../../assets/exercises/LICENSE-ASSETS.md)): **`270` media files** (`257` `.svg` + `13` `.webp`), exact **`7,035,388 B` (`7.035 MB` decimal / `6.709 MiB`)** on disk (down from `7.114 MB` raw upstream after stripping opaque white `#FFF` backdrop layers from the 4 Everkinetic SVGs).
     - `workout_guide` (`bryllim/workout-guide`, CC BY-SA 4.0, unmodified): `83` ex · `249` `.svg` · `6,773,144 B` (`6.773 MB`)
     - `everkinetic` (`everkinetic/data`, CC BY-SA 4.0, `modified: true` — `#FFF` backdrop stripped, `#333` → `currentColor`): `4` ex · `8` `.svg` · `79,438 B` (`0.079 MB`; `barbell_curl`, `floor_press`, `neutral_grip_pulldown`, `zercher_squat`; `7.94–12.72 KB`/frame)
     - `repdb` (`RepDB/exercise-dataset` `images/flat/` ONLY, Free Tier License v1.0, unmodified): `8` ex · `13` `512×512` `.webp` · `182,806 B` (`0.183 MB`; `cable_chest_press`, `hang_power_clean`, `kb_rack_carry` [1f], `med_ball_rotational_slam` & `med_ball_slam` [shared `upstreamId: "medicine-ball-slam"`], `stiff_leg_deadlift`, `suitcase_carry` [1f], `zercher_carry` [1f])
   - **Remaining `2` `S_swap` gaps** (`safety_bar_squat`, `trap_bar_carry`): track in `ADR-002` — either keep minimal monochrome fallback placeholders or swap to `2` already-covered `bryllim/workout-guide` lifts for `97/97` (`100%`) coverage.
   - **Attribution Requirement**: Display both CC BY-SA 4.0 credits (Bryl Lim + Everkinetic + 4 modified EK SVGs notice) and the required RepDB credit line **`"Exercise data by RepDB (repdb.co)"`** visibly in the app's About/Credits screen and root `README.md`.

> **Footprint Check (`NFR-PERF-005 <= 150 MB`)**: The locked vendored Hybrid pack is **`7.035 MB` decimal** (`6.709 MiB`), yielding **`45.04–70.04 MB`** total projected `P0` install size (`38–63 MB` runtime + JS/fonts/seed) — **`~80–105 MB` headroom** below `150 MB` and **`~2.96 MB` margin** under the §6.4 `<= 10 MB` `assets/exercises/` CI gate even before optional SVGO minification.

---

## 7. Recommended MVP Bundled Shortlist vs. `P1` Online Catalog

| Routine ID | Original Template Family Name | Read-Only Tags (`Exp × Spec`, `sportTag`) | Template Days | Weekly Freq. | Target Phase | Rationale |
| :---: | --- | --- | :---: | :---: | :---: | --- |
| **`R01`** | Novice 5×5 Barbell Foundations | `Beginner × Strength` | **2** (A, B) | 3d/wk | **`P0` MVP** | Canonical linear barbell entry point; universal recognition |
| **`R06`** | Full-Body Hypertrophy Starter | `Beginner × Hypertrophy` | **2** (A, B) | 3d/wk | **`P0` MVP** | Low-skill DB/machine/cable mix; best **Shuffle** onboarding showcase |
| **`R11`** | Full-Body Muscular Endurance | `Beginner × Endurance` | **2** (A, B) | 3d/wk | **`P0` MVP** | Straight-set high-rep conditioning; zero cardio/GPS dependency |
| **`R03`** | Four-Lift Submaximal Wave | `Intermediate × Strength` | **4** (S/B/D/O) | 4d/wk | **`P0` MVP** | Most requested intermediate strength archetype; strong accessory swap pool |
| **`R08`** | Push / Pull / Legs Hypertrophy | `Intermediate × Hypertrophy` | **3** (P/P/L) | 3–6d/wk | **`P0` MVP** | Flagship bodybuilding split; shuffling pass #2 showcases core value loop |
| **`R05`** | Powerlifting Block 3-Day | `Advanced × Strength` | **3** (D1–D3) | 3d/wk | **`P0` MVP** | Serves Persona **P1** (Structured Progressive Lifter) with competition variants & heavy RPE work |
| **`R16`** | Wrestling & Grappling Strength | `Intermediate × Sport-Specific` (`wrestling_grappling`) | **2** (A, B) | 2–4d/wk | **`P0` MVP** | Core grappling specialization (hinge, pull, Zercher, grip, anti-rotation) |
| **`R17`** | Field & Court Explosive Power | `Intermediate × Sport-Specific` (`field_court_power`) | **2** (Lower, Upper) | 2–4d/wk | **`P0` MVP** | Broadest non-grappling athletic specialization (explosive + unilateral) |
| *Total `P0`* | **8 Complete Programs** | **Covers 3/3 Exp & 4/4 Spec** | **20 Days** | — | **`P0` MVP** | Exact `FR-RTN-001` `~20`-template target; `64` routine + `33` swap = **`97` local exercises** |
| `R02` | Tiered Linear Full-Body (4-Day) | `Beginner × Strength` | 4 | 3–4d/wk | `P1` Online | Strong complement to `R01` once online catalog ships (0 new exercises needed) |
| `R04` | Heavy/Light/Medium Linear | `Intermediate × Strength` | 3 | 3d/wk | `P1` Online | Niche barbell-only classic (0 new exercises needed) |
| `R07` | Upper / Lower Hypertrophy | `Intermediate × Hypertrophy` | 4 | 4d/wk | `P1` Online | Top `P1` release #1 — 0 new exercises needed; great 4-day alternative to `R08` |
| `R09` | Power-Hypertrophy Upper/Lower | `Advanced × Hypertrophy` | 5 | 5d/wk | `P1` Online | Fills `Advanced × Hypertrophy` cell (+`weighted_dip`, `preacher_curl`) |
| `R10` | 5-Day Body-Part Specialization | `Advanced × Hypertrophy` | 5 | 5d/wk | `P1` Online | Ideal showcase for `P1` Low-Dynamicism nudges & supersets (`FR-RTN-003`; +`db_fly`, `incline_machine_press`, `barbell_shrug`) |
| `R12` | Upper/Lower High-Rep Density | `Intermediate × Endurance` | 4 | 4d/wk | `P1` Online | Fills `Intermediate × Endurance` cell (0 new exercises needed) |
| `R13` | KB & Barbell Work-Capacity | `Intermediate × Endurance` | 3 | 3d/wk | `P1` Online | Expands kettlebell variety (+`kettlebell_goblet_squat`, `kb_clean_and_press`) |
| `R14` | 10×10 Fatigue Resistance | `Advanced × Endurance` | 4 | 4d/wk | `P1` Online | Fills `Advanced × Endurance` cell (+`cable_curl`) |
| `R15` | Grappling & Wrestling Foundations | `Beginner × Sport-Specific` (`wrestling_grappling`) | 2 | 2–3d/wk | `P1` Online | Fills `Beginner × Sport-Specific` cell (+`db_hip_thrust`, `dead_hang`) |
| `R18` | Combat / Boxing Rotational Strength | `Advanced × Sport-Specific` (`combat_boxing`) | 4 | 4d/wk | `P1` Online | Bridges `P1` lifting to `P2` timed-round Combat Circuit Training (+8 exercises listed in `R18`) |

*Bonus Fast-Follow Observation*: `R02`, `R04`, `R07`, and `R12` (`15` extra template days) require **zero additional exercises** beyond `C_P0 = 97`! Only **`~30 KB`** of template JSON (`15 × ~2.0 KB/template`) stands between them and shipping whenever desired.

---

## 8. Open Choices for Product-Owner Sign-Off

| Choice ID | Linked BRD / OD | Options | Approved Decision | Status / Downstream Gate |
| :---: | --- | --- | --- | --- |
| **`OC-01`** | `OD-02` / `FR-RTN-001` | **Bundle Size Variant**: **(A)** 8 programs = **20 days** *(above)* vs. **(B)** 9 programs = **24 days** (swapping in `R07` Upper/Lower 4d or adding `R09` 4d trimmed — zero extra assets needed for `R07`). | **APPROVED — Option A: 8 programs = 20 MVP days** — honors `FR-RTN-001` `~20`-template ceiling strictly; ship `R07`/`R02`/`R12` first in `P1` (zero new media). | **Locked** (`2027-01-01`; `03-routine-management` spec) |
| **`OC-02`** | `OD-02` / `FR-RTN-001` | **2nd `P0` Sport-Specific Template**: **`R17` Field & Court Power** vs. **`R18` Combat / Boxing Strength** (trimmed to 2d) alongside `R16` Wrestling / Grappling. | **APPROVED — `R17` Field & Court Power in `P0`; `R18` in `P1`** — broader athlete reach in `P0` alongside `R16` Wrestling / Grappling; ship full 4-day `R18` in `P1` bridging toward `P2` Circuit Training. | **Locked** (`2027-01-01`; `03-routine-management` spec) |
| **`OC-03`** | `OD-01` / `ADR-002` | **Exercise Media Selection — APPROVED: Option C (Hybrid, `95/97` Vendored)**: Compared **(A)** Pure-SVG `bryllim/workout-guide ∪ everkinetic/data` (`87/97`, `7.73 MB` proj97) vs. **(B)** `RepDB/exercise-dataset` WebP (`94/97`, `3.25 MB` proj97) vs. **(C)** **Hybrid** (`WG ∪ EK` SVGs for `87` + `RepDB` `images/flat/` WebPs for `8` covered gaps = **`95/97`, `0` `U_MVP` missing**). *(Note: `AlexMollard/Open-Exercise-Art` is `1f` only.)* | **APPROVED — Option C (Hybrid), vendored under `assets/exercises/`** ([`manifest.json`](../../assets/exercises/manifest.json), [`ATTRIBUTION.md`](../../assets/exercises/ATTRIBUTION.md), [`LICENSE-ASSETS.md`](../../assets/exercises/LICENSE-ASSETS.md)): **`270` files** (`257` `.svg` + `13` `.webp`), **`7,035,388 B` (`7.035 MB` decimal / `6.709 MiB`)**. Remaining `2` `S_swap` gaps (`safety_bar_squat`, `trap_bar_carry`) and replacement of the `8` temporary `RepDB` WebPs are queued in [`DES-003`](../design/svg-missing-exercises-task.md) (Option 1A). | **Locked** (`ADR-002` for optional SVGO; `DES-003` & `DES-004` queued `P0`) |
| **`OC-04`** | `OD-01` | **Default Bundled Frame Count (`FR-LIB-001`)**: `2` frames (start/end) vs. `3` frames (start/mid/end) vs. `4` frames. | **APPROVED — `2–3` frames/ex** (`2` frames for simple isolations / `3` frames for compounds, or native library counts: `WG 3f` / `EK 2f` / `RepDB 1–2f`; `DES-003` authors `3` frames/ex for the `10` missing lifts) — stays `<= 7.8 MB` unminified open SVG or `<= 3.3 MB` `RepDB` WebP. | **Locked** (`2027-01-01`; `ADR-002`) |
| **`OC-05`** | `OD-05` / `FR-LOG-002` | **Isometric Holds & Loaded Carries**: Keep `sec-as-reps` / `meters-as-reps` inside uniform `LoggedSet.reps` with slot notes, OR exclude carries/isometrics from `P0` bundled templates? | **APPROVED — `sec-as-reps` / `m-as-reps` excluded from Epley e1RM** — keep inside uniform `LoggedSet.reps` with `unitHint` note (`sec-as-reps` / `m-as-reps`); preserves authentic Wrestling/Endurance programming without altering `LoggedSet` schema. | **Locked** (`2027-01-01`; `ADR-003` (`RES-003`) & `03-routine-management`) |
| **`OC-06`** | `FR-RTN-001` / `FR-SHF-003` | **Default Lock States (`isLockedByDefault`) on Starter Templates**: Lock the primary lift on Strength templates (`R01`, `R03`, `R05`) by default vs. leave **all slots unlocked** so first-time **Shuffle** produces a dramatic diff. | **APPROVED — All slots unlocked by default on starter templates** — users can pin any lift directly inside Shuffle Preview (`FR-SHF-003`); avoids surprising new users with frozen primaries on first tap. | **Locked** (`2027-01-01`; `06a-manual-shuffle` spec) |

> **Queued `P0` Open Asset Tasks (Non-Blocking for `ADR-002` / Scaffolding)**: The vendored Hybrid `95/97` pack serves as the working baseline for `ADR-001`–`ADR-004` and `00-foundation-platform`. Two `P0` asset tasks remain open prior to `v1.0.0` launch (`01-exercise-library` final media gate):
> - **`DES-003`** ([`docs/design/svg-missing-exercises-task.md`](../design/svg-missing-exercises-task.md)): **Option 1A** clean non-`RepDB` SVGs (`3` frames/ex, `512×512` transparent) for the `10` missing `WG ∪ EK` lifts, retiring the temporary `RepDB` WebPs for `97/97` pure-SVG coverage.
> - **`DES-004`** ([`docs/design/svg-muscle-highlights-task.md`](../design/svg-muscle-highlights-task.md)): Surgical Emerald primary-muscle highlight layers across all `97` `P0` SVGs (`87` vendored `WG ∪ EK` + `10` authored in `DES-003`).

---

## 9. References & Sources

- **Internal Baselines**: [`docs/BRD.md`](../BRD.md) (`BRD-001 v1.4.0`), [`docs/design/design-spec.md`](../design/design-spec.md) (`DES-001` — B1 Stealth + Surgical Emerald).
- **Expo / React Native App Size**: [Expo Documentation — Understanding App Size](https://docs.expo.dev/distribution/app-size/) (minimal release APK/AAB benchmarks, Aug 2026); [72Technologies — React Native App Size Audit 2026](https://www.72technologies.com/blog/react-native-app-size-bloat-audit-2026).
- **Image Format Benchmarks**: [Strapi — Image File Format Guide](https://strapi.io/blog/image-file-format-guide) (WebP 25–34% smaller than JPEG, Nov 2025); [Contentful — Creator Guide to Image File Formats](https://www.contentful.com/blog/creator-guide-to-image-file-formats-and-why-they-are-important/) (SVG vs. raster thresholds, Jul 2026).
- **Open Exercise Dataset, SVG Artwork & Licensing Audits (2026–2027)**:
  - [MoveKit — Exercise Animation Libraries and Video APIs Compared (Dec 2026)](https://huggingface.co/blog/movekit/exercise-animation-libraries-compared) (licensing audit of `free-exercise-db` / `wrkout`, `wger`, and AscendAPI/ExerciseDB packs).
  - [Mochi Factory — Free Gym Exercise Datasets: Why an MIT Label Is Not Enough (Dec 2026)](https://mochi-factory.com/blog/free-gym-exercise-datasets-licence-check/) (upstream provenance audit across `free-exercise-db`, `wger`, `RepDB`, `talktofit-3d-exercises`, and `gym3d`).
  - [RepDB — Free Exercise Dataset with 512 px WebP Images (Nov 2026)](https://huggingface.co/blog/RepDB/free-exercise-dataset-with-images), [`RepDB/exercise-dataset`](https://github.com/RepDB/exercise-dataset), [`LICENSE-DATA.md`](https://github.com/RepDB/exercise-dataset/blob/main/LICENSE-DATA.md), and [live catalog (`exercise-dataset.com`)](https://exercise-dataset.com/) (708 ex / 1,231 flat RGB WebP frames; `94/97` `C_P0` coverage, `3.25 MB` proj97; Free Tier v1.0 w/ attribution & no-AI-derivation term).
  - [`bryllim/workout-guide`](https://github.com/bryllim/workout-guide) ([gallery](https://bryllim.github.io/workout-guide/), [`LICENSES.md`](https://github.com/bryllim/workout-guide/blob/main/LICENSES.md), [`ATTRIBUTION.md`](https://github.com/bryllim/workout-guide/blob/main/ATTRIBUTION.md)) (`302` ex × `3f` = `906` transparent `512×512` single-`<path>` SVGs; `85/97` `C_P0` coverage, `7.83 MB` proj97; MIT code + CC BY-SA 4.0 assets).
  - [`everkinetic/data`](https://github.com/everkinetic/data) (`269` `dist/svg/` IDs = `537` SVGs; `54/97` `C_P0` coverage, `3.92 MB` proj97; CC BY-SA 4.0), [`chaosbastler/opentraining-exercises`](https://github.com/chaosbastler/opentraining-exercises) (CC BY-SA 3.0 Unported mirror), and Wikimedia Commons ([`Category:Weight_training_diagrams`](https://commons.wikimedia.org/wiki/Category:Weight_training_diagrams), [`File:Squats.svg`](https://commons.wikimedia.org/wiki/File:Squats.svg), [`File:Squats-2.png`](https://commons.wikimedia.org/wiki/File:Squats-2.png)).
  - [`AlexMollard/Open-Exercise-Art`](https://github.com/AlexMollard/Open-Exercise-Art) (`562` live single-frame SVGs, `86/97` `C_P0` `1f`-only, `2.54 MB` proj97; CC BY-SA 4.0 artwork + GPL-3.0-or-later toolchain; AI-generated Ironvellum base PNGs).
  - Downstream CC BY-SA 4.0 vector-pipeline references: [`InlitX/GymMane` (`CREDITS.md`)](https://github.com/InlitX/GymMane/blob/main/CREDITS.md) and [`NathanP278/openLyft` (`CREDITS.md`)](https://github.com/NathanP278/openLyft/blob/main/CREDITS.md).
  - [`wger-project/wger`](https://github.com/wger-project/wger) and Issue [`#2196`](https://github.com/wger-project/wger/issues/2196) (AGPL-3.0 code; per-asset CC-BY/CC-BY-SA media; image-gap discussion).
  - CC0 icon/clipart references: Openclipart ([Barbell silhouette](https://openclipart.org/detail/321149/barbell-silhouette), [Weight training](https://openclipart.org/detail/283150/weight-training)), [FreeSVG (`Exercise`)](https://freesvg.org/exercise), and SVG Repo `Exercise Pictograms` ([Exercise](https://www.svgrepo.com/svg/87238/exercise), [Weightlifting](https://www.svgrepo.com/svg/152647/weightlifting)).
  - [`yuhonas/free-exercise-db`](https://github.com/yuhonas/free-exercise-db) (Issue [`#13`](https://github.com/yuhonas/free-exercise-db/issues/13)) and [`Cawlumm/open-exercise-db`](https://github.com/Cawlumm/open-exercise-db) (scraped-photo provenance warnings).
  - Anatomical body-map SVG references (distinct from exercise pose frames): [`HichamELBSI/react-native-body-highlighter`](https://github.com/HichamELBSI/react-native-body-highlighter) and [`Rippy1911/anatome`](https://github.com/Rippy1911/anatome).
  - Creative Commons legal deeds: [CC BY-SA 3.0 Unported](https://creativecommons.org/licenses/by-sa/3.0/deed.en) and [CC BY-SA 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/deed.en).
