# Exercise Asset Licenses (`assets/exercises/`)

This file governs **only** the visual media assets stored inside `assets/exercises/` (`97/97` exercises, `287` `.svg` files, `0` `.webp` files, `7,189,390 B` / `7.189 MB` decimal / `6.856 MiB`, indexed in [`manifest.json`](manifest.json) `schemaVersion: "1.1.0"`). It does **not** alter the license of the application's own source code, architecture, or documentation.

For per-exercise attribution, upstream IDs, and the list of modified files, see [`ATTRIBUTION.md`](ATTRIBUTION.md).

---

## A. Adapted Upstream Vector SVG Artwork (`257` files: `workout_guide` + `everkinetic`)

- **License**: **Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)**
- **Legal Code & Deed**:
  - Summary Deed: <https://creativecommons.org/licenses/by-sa/4.0/>
  - Full Legal Text: <https://creativecommons.org/licenses/by-sa/4.0/legalcode>
- **Applies to**:
  - All `249` adapted SVG files from [`bryllim/workout-guide`](https://github.com/bryllim/workout-guide) (`83` exercises, `6,878,804 B`, `modified: true` — hardcoded `fill="#fff"` stripped and silhouette wrapped in `<g id="silhouette" fill="currentColor">`; `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight" fill="var(--exercise-muscle-accent, currentColor)">` added for primary muscles only), including upstream first-pose traces derived from Everkinetic. *(Note: Bryl Lim's software/package code is MIT-licensed separately; only the artwork is CC BY-SA 4.0.)*
  - All `8` adapted SVG files from [`everkinetic/data`](https://github.com/everkinetic/data) (`4` exercises: `barbell_curl`, `floor_press`, `neutral_grip_pulldown`, `zercher_squat`, `82,469 B`, `modified: true` — opaque white Potrace background layer `<g fill="#FFF">` removed, dark foreground `#333` normalized to `currentColor` inside `<g id="silhouette" fill="currentColor">`, and `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight" fill="var(--exercise-muscle-accent, currentColor)">` added for primary muscles only).
- **Key Obligations**:
  1. **Attribution**: Retain credits to **Bryl Lim** (`bryllim.com`) and **Everkinetic** (`github.com/everkinetic/data`), link to CC BY-SA 4.0, and indicate the modifications documented in `ATTRIBUTION.md`.
  2. **ShareAlike**: All adapted or derivative SVG artwork (`87` exercises / `257` `.svg` files) must remain distributed under **CC BY-SA 4.0** (or a compatible license). Independent application source code packaged alongside these assets in a compilation is **not** required to be licensed under CC BY-SA 4.0.
  3. **No DRM / TPM**: Do not apply effective technological measures or DRM that block recipients from extracting or exercising CC BY-SA 4.0 rights over the adapted SVG files.
  4. **No Warranty**: Provided "as-is" without warranty of any kind.

---

## B. Original Clean-Room Vector SVG Artwork (`30` files: `original_clean`)

- **License**: **Original (Workout Shuffler)** (`modified: false`, `upstreamId: null` in `manifest.json`)
- **Applies to**: The `30` `512 × 512` transparent `.svg` files (`228,117 B`) listed with `"source": "original_clean"` in `manifest.json` (`10` exercises: `cable_chest_press`, `hang_power_clean`, `kb_rack_carry`, `med_ball_rotational_slam`, `med_ball_slam`, `safety_bar_squat`, `stiff_leg_deadlift`, `suitcase_carry`, `trap_bar_carry`, `zercher_carry`).
- **Provenance (`DES-003`, Option 1A)**: Authored strictly from written biomechanical cues with zero `RepDB` image access, reference, tracing, or AI conditioning. These original assets are separate from the CC BY-SA 4.0 upstream vector artwork in Section A.
- **No Warranty**: Provided "as-is" without warranty of any kind; exercise imagery is informational only.

---

## Historical Retirement Notice

The `8` temporary `RepDB` Free Tier License v1.0 flat WebP gap fills (`13` `.webp` files) used during early scaffolding were permanently deleted on `2027-01-01` upon completion of `DES-003`. **`0` `RepDB` assets remain in this repository**, and no active `RepDB` attribution obligation applies.
