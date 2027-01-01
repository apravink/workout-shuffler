# Complete `97/97` Exercise SVG Suite Task Tracker (`DES-003`)

**Deliverable ID**: `DES-003`  
**Priority**: **`P0`** (`v1.0.0` MVP Launch Gate)  
**Status**: `OPEN — Task Only for Now (Required before P0 v1.0.0 launch / 01-exercise-library final media gate; does NOT block ADR-001..004 or 00-foundation-platform scaffolding while the vendored Hybrid 95/97 pack in assets/exercises/ serves as the working baseline)`  
**Date Opened**: `2027-01-01`  
**Owner**: Design / Asset Pipeline · Frontend Engineering (`01-exercise-library`)

---

## 1. Purpose & Linked Traceability

The vendored Hybrid `95/97` pack in [`assets/exercises/`](../../assets/exercises/manifest.json) (`83` `bryllim/workout-guide` SVGs + `4` normalized `everkinetic/data` SVGs + `8` temporary `RepDB` flat WebP fills; `270` files, `7,035,388 B` / `7.035 MB` decimal) unblocks `ADR-001`–`004` and `00-foundation-platform` immediately. However, to ship a **100% uniform, transparent, dark/light-themeable `97/97` SVG catalog** with zero raster background-box mismatches and simplified licensing (retiring the temporary `RepDB` Free Tier fills), **`DES-003` MUST be completed before `v1.0.0` launch (`01-exercise-library` final media gate).**

| Linked ID | Role / Constraint |
| --- | --- |
| `FR-LIB-001` | Size-budgeted local `P0` exercise catalog (`C_P0 = 97`, `>= 2` instructional frames per exercise in `svg`/`webp` format). |
| `OD-01` | Media asset pipeline decision in [`docs/BRD.md`](../BRD.md) §10.2 (Hybrid `95/97` working baseline → `97/97` pure SVG launch target). |
| `RES-001` | Surveyed catalog & live library audit in [`docs/research/starter-routines-catalog.md`](../research/starter-routines-catalog.md) (§6.5, `OC-03`). |
| `NFR-PERF-005` | Total `P0` app install size MUST remain **`<= 150 MB`** on iOS/Android; `assets/exercises/` directory MUST stay **`<= 10 MB`**. |
| `DES-001` | Theme Kit `v1.1.0` ([`tokens.json`](tokens.json), [`design-spec.md`](design-spec.md)) — Dark (`#181B21`) and Light (`#F5F7FA`) surface rendering parity. |
| `DES-004` | Surgical Emerald major-muscle highlight task ([`svg-muscle-highlights-task.md`](svg-muscle-highlights-task.md)) — consumes the `10` SVGs authored here alongside the `87` vendored `WG ∪ EK` SVGs. |

---

## 2. Exact Scope: `10` Missing `WG ∪ EK` Exercises

Author or generate **`3`-frame `512×512` transparent single-style SVGs** (`frame-1.svg`, `frame-2.svg`, `frame-3.svg`) matching the visual weight, stroke clarity, and minimalist silhouette language of **`bryllim/workout-guide`** for the **exact `10` exercises missing from `WG ∪ EK`** (cross-verified against [`assets/exercises/manifest.json`](../../assets/exercises/manifest.json) and `coverage_97.json`):

| # | Canonical Slug | Group | Movement Pattern | Current Working State in `assets/exercises/` | Target Deliverable |
| --- | --- | --- | --- | --- | --- |
| 1 | `cable_chest_press` | `u_mvp` | `horizontal_push` | Temporary `RepDB` WebP (`2f`, `cable-chest-press`) | `3f` `512×512` transparent SVG |
| 2 | `hang_power_clean` | `u_mvp` | `hinge` | Temporary `RepDB` WebP (`2f`, `hang-power-clean`) | `3f` `512×512` transparent SVG |
| 3 | `kb_rack_carry` | `s_swap` | `carry` | Temporary `RepDB` WebP (`1f`, `kettlebell-rack-hold`) | `3f` `512×512` transparent SVG |
| 4 | `med_ball_rotational_slam` | `u_mvp` | `core` | Temporary `RepDB` WebP (`2f`, `medicine-ball-slam` shared) | `3f` `512×512` transparent SVG |
| 5 | `med_ball_slam` | `s_swap` | `core` | Temporary `RepDB` WebP (`2f`, `medicine-ball-slam` shared) | `3f` `512×512` transparent SVG |
| 6 | `safety_bar_squat` | `s_swap` | `squat` | Missing (`null`, `0f`) | `3f` `512×512` transparent SVG |
| 7 | `stiff_leg_deadlift` | `s_swap` | `hinge` | Temporary `RepDB` WebP (`2f`, `stiff-leg-deadlift`) | `3f` `512×512` transparent SVG |
| 8 | `suitcase_carry` | `u_mvp` | `carry` | Temporary `RepDB` WebP (`1f`, `suitcase-carry`) | `3f` `512×512` transparent SVG |
| 9 | `trap_bar_carry` | `s_swap` | `carry` | Missing (`null`, `0f`) | `3f` `512×512` transparent SVG |
| 10 | `zercher_carry` | `s_swap` | `carry` | Temporary `RepDB` WebP (`1f`, `barbell-zercher-hold`) | `3f` `512×512` transparent SVG |

*Optional Follow-Up (Non-Blocking)*: The `4` vendored `everkinetic/data` exercises (`barbell_curl`, `floor_press`, `neutral_grip_pulldown`, `zercher_squat`) currently ship `2` frames (`relaxation` / `tension`). Expanding those `4` lifts to `3` frames for uniform frame pacing MAY be done later, but `2` frames already satisfies `FR-LIB-001` (`>= 2` frames).

---

## 3. Mandatory Legal Guardrail (Option 1A — `RepDB` Term 5 Compliance)

> [!CAUTION]
> **STRICT PROHIBITION (`RepDB Free Tier License v1.0`, Term 5)**: **ZERO `RepDB` images MAY be used as generative-AI input, image-to-image reference, tracing source, style conditioning, or training material.** Do NOT feed any file from `RepDB/exercise-dataset` (or any temporary `.webp` inside `assets/exercises/`) into an image model, vector tracer, or artist brief derived from `RepDB` screenshots.

**Approved Clean Reference Sources (Option 1A)**:
1. **Written biomechanical & coaching posture descriptions** (joint angles, bar/implement path, start/midpoint/end phases).
2. **Original human pose photography / public-domain (`CC0`) references** authored cleanly from scratch.
3. **MIT-licensed 3D kinematic pose models** rendered offline solely for clean 2D silhouette/keyframe projection (never bundled raw into the mobile app):
   - [`cihataykas/talktofit-3d-exercises`](https://github.com/cihataykas/talktofit-3d-exercises) (MIT)
   - [`devteamdrew/gym3d`](https://github.com/devteamdrew/gym3d) (MIT)

**Post-Completion Retirement of Temporary `RepDB` Assets**:
- Once all `10` SVG sets (`30` new `.svg` files) pass §4 verification:
  1. **Delete** the `8` temporary `RepDB` WebP exercise fills (`13` `.webp` files total across `cable_chest_press`, `hang_power_clean`, `kb_rack_carry`, `med_ball_rotational_slam`, `med_ball_slam`, `stiff_leg_deadlift`, `suitcase_carry`, `zercher_carry`).
  2. Update [`assets/exercises/manifest.json`](../../assets/exercises/manifest.json) to reflect **`97/97` covered, `0` missing, `287` uniform transparent SVGs** (`249` WG + `8` EK + `30` authored; `0` `.webp`), recording exact `totalBytes` and provenance (`source: "original_clean"` / clean license metadata).
  3. Simplify [`assets/exercises/ATTRIBUTION.md`](../../assets/exercises/ATTRIBUTION.md) and [`assets/exercises/LICENSE-ASSETS.md`](../../assets/exercises/LICENSE-ASSETS.md) to remove the `RepDB Free Tier License v1.0` credit requirement (leaving **CC BY-SA 4.0** attribution for `bryllim/workout-guide` and `everkinetic/data`, plus our original-asset notice).

---

## 4. Acceptance Criteria & Verification Checklist

- [ ] **Exact `10 × 3 = 30` SVGs Created**: All `10` slugs listed in §2 contain `frame-1.svg`, `frame-2.svg`, `frame-3.svg` (`viewBox="0 0 512 512"`, transparent background, distinct biomechanical start / mid / peak phases — especially `med_ball_rotational_slam` visibly distinguished from `med_ball_slam`).
- [ ] **Clean Provenance Attested (Option 1A)**: Author logs written source/method for each of the `10` exercises confirming **zero `RepDB` image reference or AI conditioning** (strictly biomechanical text, original/CC0 poses, or MIT `talktofit-3d-exercises` / `gym3d`).
- [ ] **XML & Security Hygiene**: Every `.svg` parses cleanly via `xml.etree.ElementTree`, contains **`0` `<script>`** tags, **`0` embedded base64 `<image>`** tags, and **`0` opaque white background `<rect>`** elements.
- [ ] **Dynamic Dark/Light Themeing**: Base silhouette/equipment paths use `currentColor` (zero hardcoded `#000`/`#333`/`#FFF` backdrop fills) so icons tint cleanly on both Dark (`#181B21` / `#111317`) and Light (`#F5F7FA` / `#ECEFF4`) surfaces.
- [ ] **Visual QC (`full` & `48×48` thumbnail)**: Render all `10 × 3 = 30` SVGs side-by-side against `bryllim/workout-guide` samples on Dark (`#181B21`) and Light (`#F5F7FA`) backgrounds at both full size and `48×48` Routine Editor thumbnail scale (`03-routine-editor.png`); visually confirm clear pose legibility, zero clipped limbs, and stylistic harmony.
- [ ] **Budget Check (`NFR-PERF-005`)**: Entire `assets/exercises/` directory stays strictly **`<= 10 MB`** decimal after retiring the `13` `.webp` files and adding the `30` new `.svg` files (optional SVGO pass tracked in `ADR-002` if targeting `<= 20 KB/frame`).
- [ ] **Manifest & License Sync**: `manifest.json` passes 100% 1:1 bijection with disk (`97` covered, `0` missing, exact byte totals); `ATTRIBUTION.md` and `LICENSE-ASSETS.md` updated cleanly; `13` `RepDB` WebPs removed.
- [ ] **Handoff to `DES-004`**: All `10` finalized SVGs handed off to [`DES-004`](svg-muscle-highlights-task.md) for primary-muscle Surgical Emerald highlight layering across the full `97/97` catalog.
