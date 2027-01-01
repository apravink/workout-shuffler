# Complete `97/97` Exercise SVG Suite Task Tracker (`DES-003`)

**Deliverable ID**: `DES-003`  
**Priority**: **`P0`** (`v1.0.0` MVP Launch Gate)  
**Status**: **`COMPLETE (2027-01-01)`** — `97/97` covered, `0` missing, `287` `.svg` files, `0` `.webp` files, `7,189,390 B` (`7.189 MB` decimal / `6.856 MiB`, `2.811 MB` margin under `<= 10 MB` cap); `node scripts/check-assets.mjs --strict-svg-only --require-muscle-layer` PASS.  
**Date Opened**: `2027-01-01`  
**Date Completed**: `2027-01-01`  
**Owner**: Design / Asset Pipeline · Frontend Engineering (`01-exercise-library`)

---

## 1. Purpose & Linked Traceability

The initial Hybrid `95/97` working pack (`83` `bryllim/workout-guide` SVGs + `4` normalized `everkinetic/data` SVGs + `8` temporary `RepDB` flat WebP fills; `270` files, `7,035,388 B` / `7.035 MB` decimal) unblocked `ADR-001`–`004` and `00-foundation-platform` immediately. **`DES-003` is now complete (`2027-01-01`)**: all `10` missing lifts now ship as clean-room `3`-frame `512×512` transparent SVGs (`30` files, `228,117 B`), all `8` temporary `RepDB` WebP fills (`13` `.webp` files) have been deleted (`0` `RepDB` assets remain), and the full **`97/97` catalog (`287` `.svg` files)** is uniformly dark/light-themeable under [`assets/exercises/manifest.json`](../../assets/exercises/manifest.json) (`schemaVersion: "1.1.0"`).

| Linked ID | Role / Constraint |
| --- | --- |
| `FR-LIB-001` | Size-budgeted local `P0` exercise catalog (`C_P0 = 97`, `>= 2` instructional frames per exercise in `svg`/`webp` format). |
| `OD-01` | Media asset pipeline decision in [`docs/BRD.md`](../BRD.md) §10.2 (Hybrid `95/97` working baseline → `97/97` pure SVG launch target — achieved `2027-01-01`). |
| `RES-001` | Surveyed catalog & live library audit in [`docs/research/starter-routines-catalog.md`](../research/starter-routines-catalog.md) (§6.5, `OC-03`). |
| `NFR-PERF-005` | Total `P0` app install size MUST remain **`<= 150 MB`** on iOS/Android; `assets/exercises/` directory MUST stay **`<= 10 MB`** (`7.189 MB` verified). |
| `DES-001` | Theme Kit `v1.2.0` ([`tokens.json`](tokens.json), [`design-spec.md`](design-spec.md)) — Dark (`#181B21`) and Light (`#F5F7FA`) surface rendering parity. |
| `DES-004` | Surgical Emerald major-muscle highlight task ([`svg-muscle-highlights-task.md`](svg-muscle-highlights-task.md)) — **complete (`2027-01-01`)** across all `97` SVGs (`87` `WG ∪ EK` + `10` `original_clean`). |

---

## 2. Exact Scope & Finalized Deliverables: `10` Clean-Room `original_clean` Exercises

Authored **`3`-frame `512×512` transparent single-style SVGs** (`frame-1.svg`, `frame-2.svg`, `frame-3.svg`) matching the visual clarity and minimalist silhouette language of **`bryllim/workout-guide`** for the **exact `10` exercises missing from `WG ∪ EK`** (cross-verified against [`assets/exercises/manifest.json`](../../assets/exercises/manifest.json)):

| # | Canonical Slug | Group | Movement Pattern | Previous Baseline | Finalized Deliverable (`original_clean`) |
| --- | --- | --- | --- | --- | --- |
| 1 | `cable_chest_press` | `u_mvp` | `horizontal_push` | Retired `RepDB` WebP (`2f`) | `3f` `512×512` transparent SVG (`23,251 B`) |
| 2 | `hang_power_clean` | `u_mvp` | `hinge` | Retired `RepDB` WebP (`2f`) | `3f` `512×512` transparent SVG (`31,705 B`) |
| 3 | `kb_rack_carry` | `s_swap` | `carry` | Retired `RepDB` WebP (`1f`) | `3f` `512×512` transparent SVG (`28,087 B`) |
| 4 | `med_ball_rotational_slam` | `u_mvp` | `core` | Retired `RepDB` WebP (`2f`, shared) | `3f` `512×512` transparent SVG (`21,842 B`) |
| 5 | `med_ball_slam` | `s_swap` | `core` | Retired `RepDB` WebP (`2f`, shared) | `3f` `512×512` transparent SVG (`13,623 B`) |
| 6 | `safety_bar_squat` | `s_swap` | `squat` | Missing (`null`, `0f`) | `3f` `512×512` transparent SVG (`22,447 B`) |
| 7 | `stiff_leg_deadlift` | `s_swap` | `hinge` | Retired `RepDB` WebP (`2f`) | `3f` `512×512` transparent SVG (`12,258 B`) |
| 8 | `suitcase_carry` | `u_mvp` | `carry` | Retired `RepDB` WebP (`1f`) | `3f` `512×512` transparent SVG (`19,876 B`) |
| 9 | `trap_bar_carry` | `s_swap` | `carry` | Missing (`null`, `0f`) | `3f` `512×512` transparent SVG (`29,181 B`) |
| 10 | `zercher_carry` | `s_swap` | `carry` | Retired `RepDB` WebP (`1f`) | `3f` `512×512` transparent SVG (`25,847 B`) |

**Subtotal (`original_clean`)**: `10` exercises (`4` `u_mvp`, `6` `s_swap`), `30` `.svg` files, **`228,117 B`** (`0.228 MB` decimal), `modified: false`, `license: "Original (Workout Shuffler)"`, `upstreamId: null`, `matchQuality: "exact"`.

*Optional Follow-Up (Non-Blocking)*: The `4` vendored `everkinetic/data` exercises (`barbell_curl`, `floor_press`, `neutral_grip_pulldown`, `zercher_squat`) currently ship `2` frames (`relaxation` / `tension`). Expanding those `4` lifts to `3` frames for uniform frame pacing MAY be done later, but `2` frames already satisfies `FR-LIB-001` (`>= 2` frames).

---

## 3. Mandatory Legal Guardrail (Option 1A — `RepDB` Term 5 Compliance)

> [!CAUTION]
> **STRICT PROHIBITION (`RepDB Free Tier License v1.0`, Term 5)**: **ZERO `RepDB` images MAY be used as generative-AI input, image-to-image reference, tracing source, style conditioning, or training material.**

**Clean-Room Provenance Used (`Option 1A`)**:
- All `10` `original_clean` exercises (`30` `.svg` files) were authored **strictly from written biomechanical cues** (joint angles, implement paths, start/midpoint/end phases) with **zero `RepDB` image access, reference, tracing, or AI conditioning**.

**Completed Retirement of Temporary `RepDB` Assets (`2027-01-01`)**:
1. **Deleted** all `8` temporary `RepDB` WebP exercise fills (`13` `.webp` files total across `cable_chest_press`, `hang_power_clean`, `kb_rack_carry`, `med_ball_rotational_slam`, `med_ball_slam`, `stiff_leg_deadlift`, `suitcase_carry`, `zercher_carry`); **`0` `.webp` files remain on disk**.
2. Updated [`assets/exercises/manifest.json`](../../assets/exercises/manifest.json) to `schemaVersion: "1.1.0"` reflecting **`97/97` covered, `0` missing, `287` uniform transparent SVGs** (`249` `workout_guide` + `8` `everkinetic` + `30` `original_clean`; `0` `.webp`), total **`7,189,390 B` (`7.189 MB` decimal / `6.856 MiB`)**.
3. Updated [`assets/exercises/ATTRIBUTION.md`](../../assets/exercises/ATTRIBUTION.md), [`assets/exercises/LICENSE-ASSETS.md`](../../assets/exercises/LICENSE-ASSETS.md), and root [`README.md`](../../README.md) to remove the active `RepDB` credit requirement while retaining full **CC BY-SA 4.0** attribution for `bryllim/workout-guide` and `everkinetic/data` plus the `original_clean` notice.

---

## 4. Acceptance Criteria & Verification Checklist

- [x] **Exact `10 × 3 = 30` SVGs Created**: All `10` slugs listed in §2 contain `frame-1.svg`, `frame-2.svg`, `frame-3.svg` (`viewBox="0 0 512 512"`, transparent background, distinct biomechanical start / mid / peak phases, including `med_ball_rotational_slam` distinct from `med_ball_slam`; subtotal `228,117 B`).
- [x] **Clean Provenance Attested (Option 1A)**: All `10` `original_clean` exercises authored strictly from written biomechanical cues with **zero `RepDB` image access, reference, tracing, or AI conditioning** (`source: "original_clean"`, `upstreamId: null`, `license: "Original (Workout Shuffler)"`).
- [x] **XML & Security Hygiene**: Every `.svg` passes `node scripts/check-assets.mjs --strict-svg-only --require-muscle-layer` (well-formed XML, `0` `<script>` tags, `0` embedded base64 `<image>` / `data:image/` URIs, `0` inline event handlers, `0` opaque white background `<rect>` elements).
- [x] **Dynamic Dark/Light Themeing**: Base silhouette/equipment paths use `currentColor` (`0` raw hex colors, `0` `rgb()`/`rgba()`/`hsl()`/`hsla()`, `0` `<style>`/`style=` across all `287` SVGs) so icons tint cleanly on both Dark (`#181B21` / `#111317`) and Light (`#F5F7FA` / `#ECEFF4`) surfaces.
- [x] **Visual QC (`full` & `48×48` thumbnail)**: Completed Dark (`#181B21`) and Light (`#F5F7FA`) rendering checks confirming clear pose legibility, zero clipped limbs, and stylistic harmony alongside `bryllim/workout-guide` silhouettes.
- [x] **Budget Check (`NFR-PERF-005`)**: Entire `assets/exercises/` directory is **`7,189,390 B` (`7.189 MB` decimal / `6.856 MiB`)**, strictly **`<= 10 MB`** (`2.811 MB` margin) after retiring all `13` `.webp` files and adding all `30` new `.svg` files (`maxSvg = 118.66 KB` on `sumo_deadlift/frame-3.svg`).
- [x] **Manifest & License Sync**: `manifest.json` (`schemaVersion: "1.1.0"`) passes 100% 1:1 bijection with disk (`97` covered, `0` missing, `287` SVGs, `0` WebPs, exact byte totals); `ATTRIBUTION.md`, `LICENSE-ASSETS.md`, and `README.md` updated cleanly; all `13` `RepDB` WebPs deleted.
- [x] **Handoff to `DES-004`**: All `10` finalized SVGs carry `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight" fill="var(--exercise-muscle-accent, currentColor)">` and completed [`DES-004`](svg-muscle-highlights-task.md) on `2027-01-01`.
