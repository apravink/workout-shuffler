# Exercise Media Assets — Attribution & Credits

This directory (`assets/exercises/`) bundles **97 of 97** local `P0` exercise illustrations (**287** `.svg` files, **0** `.webp` files, `7,189,390` bytes / `7.189 MB` decimal / `6.856 MiB`, `2.811 MB` margin under the `<= 10 MB` cap), indexed in [`manifest.json`](manifest.json) (`schemaVersion: "1.1.0"`).

Two source categories govern these visual media assets (see [`LICENSE-ASSETS.md`](LICENSE-ASSETS.md)): **CC BY-SA 4.0** for the `87` adapted upstream exercises (`257` `.svg` files) and **Original (Workout Shuffler)** for the `10` clean-room exercises (`30` `.svg` files). **App source code remains independent** from the CC BY-SA 4.0 visual asset collection.

> **Historical Retirement Note**: All `8` temporary `RepDB` flat WebP gap fills (`13` `.webp` files) used during early scaffolding were permanently deleted on `2027-01-01` upon completion of `DES-003`; **`0` `RepDB` assets remain in this repository** and no active `RepDB` attribution obligation applies.

---

## 1. Bryl Lim (`bryllim/workout-guide`) — CC BY-SA 4.0 *(Modified)*

- **Coverage in this directory**: **83 exercises** (**249** `.svg` files, `6,878,804 B` / `6.879 MB` decimal, `frame-1.svg` through `frame-3.svg`, `512 × 512` transparent SVGs; max file: `sumo_deadlift/frame-3.svg` at `118.66 KB`).
- **Creator & Source**: [Bryl Lim](https://bryllim.com) — [`github.com/bryllim/workout-guide`](https://github.com/bryllim/workout-guide) (`packages/workout-guide/assets/`).
- **Upstream Derivation Notice**: Per upstream [`ATTRIBUTION.md`](https://github.com/bryllim/workout-guide/blob/main/ATTRIBUTION.md), seventy-six first-pose frames in `bryllim/workout-guide` are vector-traced adaptations of rasterized [Everkinetic](https://github.com/everkinetic/data) SVGs (also licensed under CC BY-SA 4.0). Exact per-frame source URLs and modification notes are retained in upstream `packages/workout-guide/manifest.json`.
- **License**: [Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/).
- **Modifications Made Here (`modified: true` in `manifest.json`)**:
  - Stripped hardcoded `fill="#fff"` from base silhouette paths and wrapped original path geometry (preserved verbatim with `fill-rule="evenodd"`) inside `<g id="silhouette" fill="currentColor">` for dynamic Dark/Light theme tinting (`DES-004`).
  - Inserted `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight" fill="var(--exercise-muscle-accent, currentColor)">` behind the silhouette layer highlighting strictly each exercise's primary muscle group(s) (`Exercise.primaryMuscles[]`, `DES-004`).
- **Share-Alike & Extraction Notice**: These adapted SVGs remain licensed under **CC BY-SA 4.0**. No DRM or effective technological measure (TPM) is applied to restrict users or downstream recipients from accessing or extracting the adapted SVG files.

---

## 2. Everkinetic (`everkinetic/data`) — CC BY-SA 4.0 *(Modified)*

- **Coverage in this directory**: **4 exercises** (**8** `.svg` files, `82,469 B` / `0.082 MB` decimal, `frame-1.svg` = `relaxation`, `frame-2.svg` = `tension`).
- **Creator & Source**: [Everkinetic](https://github.com/everkinetic/data) (`dist/svg/`).
- **License**: [Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/).
- **Modifications Made Here (`modified: true` in `manifest.json`)**:
  The following **4 Everkinetic exercises (8 SVGs)** were normalized for transparent Dark & Light theme rendering and updated with primary-muscle highlight layers:
  1. **`barbell_curl`** ← `dist/svg/0211-relaxation.svg`, `dist/svg/0211-tension.svg`
  2. **`floor_press`** ← `dist/svg/0070-relaxation.svg`, `dist/svg/0070-tension.svg` *(close visual equivalent: one-arm barbell floor press)*
  3. **`neutral_grip_pulldown`** ← `dist/svg/0096-relaxation.svg`, `dist/svg/0096-tension.svg` *(v-bar pull-down)*
  4. **`zercher_squat`** ← `dist/svg/0161-relaxation.svg`, `dist/svg/0161-tension.svg` *(upstream title: "Zecher [sic] Squats")*
  - **Exact changes**: Removed the opaque white Potrace background layer (`<g fill="#FFF">`) so the canvas is fully transparent with no white-box artifact; normalized dark foreground fills (`#333`) to `currentColor` inside `<g id="silhouette" fill="currentColor">` for native Dark/Light theme tinting; and inserted `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight" fill="var(--exercise-muscle-accent, currentColor)">` strictly for primary muscle group(s) (`DES-004`). Original silhouette geometry paths were not redrawn.
- **Share-Alike & Extraction Notice**: These adapted SVGs remain licensed under **CC BY-SA 4.0**. No DRM or effective technological measure (TPM) is applied to restrict users or downstream recipients from accessing or extracting the adapted SVG files.

---

## 3. Workout Shuffler Original Clean-Room SVGs (`original_clean`)

- **Coverage in this directory**: **10 exercises** (**30** `.svg` files, `228,117 B` / `0.228 MB` decimal, `frame-1.svg` through `frame-3.svg`, `512 × 512` transparent SVGs with `currentColor` silhouettes and `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight" fill="var(--exercise-muscle-accent, currentColor)">` primary-muscle layers):
  1. `cable_chest_press` (`u_mvp`, `horizontal_push`)
  2. `hang_power_clean` (`u_mvp`, `hinge`)
  3. `kb_rack_carry` (`s_swap`, `carry`)
  4. `med_ball_rotational_slam` (`u_mvp`, `core`)
  5. `med_ball_slam` (`s_swap`, `core`)
  6. `safety_bar_squat` (`s_swap`, `squat`)
  7. `stiff_leg_deadlift` (`s_swap`, `hinge`)
  8. `suitcase_carry` (`u_mvp`, `carry`)
  9. `trap_bar_carry` (`s_swap`, `carry`)
  10. `zercher_carry` (`s_swap`, `carry`)
- **License**: `Original (Workout Shuffler)` (`modified: false`, `upstreamId: null` in `manifest.json`).
- **Clean-Room Provenance (`DES-003`, Option 1A)**: Authored strictly from written biomechanical cues (joint angles, implement paths, start/midpoint/end phases) with **zero** `RepDB` image access, reference, tracing, or AI conditioning.

---

## 4. Uncovered `P0` Catalog Slugs (`0 / 97`)

**None** (`missingCount: 0`, `missingSlugs: []` in [`manifest.json`](manifest.json)). All `97` `P0` exercises are covered by transparent, theme-bindable SVGs (`287` files total) passing `node scripts/check-assets.mjs --strict-svg-only --require-muscle-layer`.
