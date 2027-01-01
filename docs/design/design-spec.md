# Design Specification — Workout Shuffler (`DES-001`)

**Theme**: **B1 — Stealth + Surgical Emerald**  
**Status**: **Approved Baseline — Theme Kit `v1.2.0`, Real Vendored SVGs Embedded in v2 Mocks, `DES-002` Option B Locked** *(Open `P0` asset tasks: [`DES-003`](svg-missing-exercises-task.md) & [`DES-004`](svg-muscle-highlights-task.md))*  
**Machine-Readable Tokens**: [`docs/design/tokens.json`](tokens.json) (`$schemaVersion: "1.2.0"`)  
**Requirements & Task References**: [`docs/BRD.md`](../BRD.md) (`v1.4.0`, `DES-001`–`004`, `NFR-A11Y-001`–`004`) · [`docs/design/pr-animations-task.md`](pr-animations-task.md) (`DES-002`, **Approved — Option B**) · [`docs/design/svg-missing-exercises-task.md`](svg-missing-exercises-task.md) (`DES-003`, Open `P0`) · [`docs/design/svg-muscle-highlights-task.md`](svg-muscle-highlights-task.md) (`DES-004`, Open `P0`)

---

## 1. Brand Identity & Visual Thesis

Workout Shuffler uses a **Minimalist / Utilitarian** athletic aesthetic tuned for dark, distraction-free gym sessions:

- **Surface Mood**: **True Black (AMOLED)** canvas (`#000000`) layered with **matte charcoal hairline-bordered cards** (`#111317` / `1px #23272E`). Zero heavy drop shadows, zero neon glows, zero glassmorphic blur clutter.
- **Primary Visual Voice**: Crisp geometric sans-serif typography with oversized **tabular numerals** for live timers, weights, reps, volume, and the **Dynamicism** score.
- **Default Theme**: **Dark Mode** is the default experience. A full **Light Mode** token pair is maintained in [`tokens.json`](tokens.json) to satisfy WCAG 2.1 AA across both themes (`NFR-A11Y-002`).

---

## 2. The 95/5 Monochrome Rule (Non-Negotiable Accent Discipline)

**90–95%** of every screen remains strictly achromatic (black, charcoal, slate/silver, white). **Exactly ONE chromatic brand accent** — **Surgical Emerald** (`#22C55E` Dark / `#147538` Light) — carries positive/active meaning, capped at `<= 10%` screen area (`accentBudget.maxAccentScreenCoveragePct` in `tokens.json`).

| Permitted Surgical Emerald Uses (`allowedAccentRoles` — 8 Roles) | Strictly Monochrome Elements (NO Emerald) |
| --- | --- |
| `progressFill` — Completed segments of workout progress bars and active completed-day circles on the Dashboard **Weekly Streak** card | Primary pill CTAs (`Start`, `Start Workout`, `Accept`, `PAUSE`, `Save`, `Done`, `+ New`) → stark `#FFFFFF` fill / `#000000` text (Dark) or `#0B0D11` / `#FFFFFF` (Light) |
| `setCheckmark` — Filled circular checkmark badges on logged sets (`Checkbox-Only Highlight`; never full set-row fill) | `Shuffle` / `Shuffle Again` button fills & labels (dark/surface background + crisp white text; **never** solid green fill) |
| `dynamicismMetric` — Dynamicism numeral and kinetic icon when score **`>= 50`** (switches to `status.caution` when `< 50`) | Neutral stats (`TOTAL VOLUME`, `SETS`, `SESSIONS`, `DURATION`) icons & values; incomplete Weekly Streak circles (`track.inactive`) |
| `shuffleSwappedMarker` — Thin `3px` vertical left accent stripe and `Swapped` dot denoting replaced exercises in Shuffle Diff Preview | Exercise names, routine headers, subtitles, `+ Add Set`, `+ Add Exercise`, `Cancel`, `FINISH`, `-15s`/`+15s`/`Skip`, filter chips |
| `shuffleButtonBorder` — Crisp `1–1.5px` emerald outline on `Shuffle` and `Shuffle Again` pills across Dashboard, Routines, Routine Editor, and Shuffle Diff Preview | **Set-row backgrounds** (never tint an entire set row green or orange), bottom tab chrome, inactive icons, card borders (except PR spotlight card) |
| `lockedExerciseIcon` — Filled emerald closed padlock for locked exercises in Routine Editor and Shuffle Diff Preview | **Unlocked** padlock icons (remain monochrome open padlock outlines using `icon.muted` / `text.muted`) |
| `prHighlight` — Prominent PR cues: subtle emerald `PR` badge/sparkle beside a PR-beating set checkmark in Active Workout and emerald-bordered PR spotlight card on Completion Summary (locked to `DES-002` **Option B**; implementation pending under `04-workout-logging`) | Secondary outlined pills (`Cancel`, `FINISH`, `+ Add Exercise`), history metadata, template read-only tags |
| `exerciseMuscleHighlight` — Primary-muscle highlight layer (`<g id="primary-muscle-highlight">`) on bundled `512×512` exercise SVGs bound dynamically to `accent.primary` (`DES-004`; strictly `Exercise.primaryMuscles[]`, never secondary stabilizers or multi-hue heatmaps) | Exercise SVG base silhouettes (monochrome `currentColor`), secondary/stabilizer muscles, and multi-hue anatomy heatmaps |

**Semantic Status Exceptions (Strictly Scoped — NOT General Accent Colors)**:
- **Caution Orange (`status.caution`)**: `#F97316` Dark / `#B9430B` Light (with `onCaution` foreground and `cautionSubtleBg` whisper-subtle pill tint only; never full row fill). Reserved strictly for **low-Dynamicism warning states (`score < 50`)** — e.g., numeric `AVG DYNAMICISM` on Dashboard or a stale routine's Dynamicism score on Routines (`44` on `Leg Day A`).
- **Destructive Red (`status.destructive`)**: `#EF4444` Dark / `#C81E1E` Light. Reserved strictly for **TWO** semantic roles: **(1)** destructive delete confirmation actions/dialogs (e.g., deleting a routine or session) AND **(2)** struck-off replaced exercise names (text + strikethrough line) in Shuffle Diff Preview. It MUST NOT be used decoratively, for general warnings, or for low scores.

---

## 3. Color System & Verified WCAG 2.1 AA Contrast Matrix

All UI components MUST consume typed tokens derived from [`tokens.json`](tokens.json). Hardcoded hex literals inside components are prohibited.

### 3.1 Dark Mode (Default)

| Token | Hex | Role | Verified Contrast (WCAG 2.1) |
| --- | --- | --- | --- |
| `bg.canvas` | `#000000` | Full-screen AMOLED background | Base |
| `bg.surface` | `#111317` | Matte charcoal card surface | Base |
| `bg.surfaceElevated` | `#181B21` | Raised inputs, sticky bottom dock, pressed state | Base |
| `border.hairline` | `#23272E` | `1px` structural borders & dividers | Decorative / structural |
| `border.strong` | `#343A44` | Focused inputs & outlined buttons | Structural |
| `text.primary` | `#FFFFFF` | Hero numerals, titles, primary values | `21.00:1` canvas · `18.59:1` surface · `17.25:1` elevated |
| `text.secondary` | `#C5CBD3` | Subtitles, secondary actions, table cells | `12.86:1` canvas · `11.38:1` surface · `10.56:1` elevated |
| `text.muted` | `#8A93A2` | Tracked uppercase micro-labels, column headers | `6.78:1` canvas · `6.00:1` surface · `5.57:1` elevated |
| `icon.default` | `#C5CBD3` | Neutral monochrome icons (`Volume`, `Sets`, `+`) | `12.86:1` canvas · `11.38:1` surface · `10.56:1` elevated |
| `icon.muted` | `#6B7280` | Unchecked circles, drag handles, unlocked locks | `4.34:1` canvas · `3.85:1` surface · `3.57:1` elevated |
| `track.inactive` | `#262A32` | Unfilled workout progress & Weekly Streak circles | Track fill |
| `cta.primaryBg` / `cta.primaryText` | `#FFFFFF` / `#000000` | Stark white primary pill CTA | `21.00:1` |
| `accent.primary` | `#22C55E` | Surgical Emerald (`allowedAccentRoles` only) | `9.22:1` canvas · `8.16:1` surface · `7.57:1` elevated |
| `accent.onPrimary` | `#000000` | Checkmark glyph inside filled emerald badge | `9.22:1` on `#22C55E` |
| `accent.subtleBg` | `rgba(34, 197, 94, 0.12)` | Whisper-subtle pill tint only (never row fill) | Subtle fill |
| `status.caution` | `#F97316` | Low-Dynamicism warning (`< 50`) only | `7.49:1` canvas · `6.63:1` surface · `6.15:1` elevated |
| `status.onCaution` | `#000000` | Foreground inside filled `status.caution` badge | `7.49:1` on `#F97316` |
| `status.cautionSubtleBg` | `rgba(249, 115, 22, 0.12)` | Whisper-subtle pill tint for `< 50` only (never row fill) | Subtle fill |
| `status.destructive` | `#EF4444` | Delete confirmations & struck-off Shuffle Diff names | `5.58:1` canvas · `4.94:1` surface · `4.58:1` elevated |

*Note: `#8A93A2` was selected for `text.muted` in Dark Mode instead of `#6B7280` so small tracked micro-labels comfortably clear the `4.5:1` WCAG AA text floor on all surfaces.*

### 3.2 Light Mode (`NFR-A11Y-002` Pair)

| Token | Hex | Role | Verified Contrast (WCAG 2.1) |
| --- | --- | --- | --- |
| `bg.canvas` | `#FFFFFF` | Clean light canvas | Base |
| `bg.surface` | `#F5F7FA` | Primary cool-tinted card surface | Base |
| `bg.surfaceElevated` | `#ECEFF4` | Raised inputs, sticky bottom dock, pressed state | Base |
| `border.hairline` | `#DCE1E8` | `1px` structural borders & dividers | Decorative / structural |
| `border.strong` | `#B8C1CE` | Focused inputs & outlined buttons | Structural |
| `text.primary` | `#0B0D11` | Hero numerals, titles, primary values | `19.45:1` canvas · `18.12:1` surface · `16.87:1` elevated |
| `text.secondary` | `#3F4756` | Subtitles, secondary actions, table cells | `9.35:1` canvas · `8.71:1` surface · `8.11:1` elevated |
| `text.muted` | `#596373` | Tracked uppercase micro-labels, column headers | `6.07:1` canvas · `5.66:1` surface · `5.27:1` elevated |
| `icon.default` | `#3F4756` | Neutral monochrome icons | `9.35:1` canvas · `8.71:1` surface · `8.11:1` elevated |
| `icon.muted` | `#7A8596` | Unchecked circles, drag handles, unlocked locks | `3.73:1` canvas · `3.48:1` surface · `3.24:1` elevated |
| `track.inactive` | `#DDE2EA` | Unfilled workout progress & Weekly Streak circles | Track fill |
| `cta.primaryBg` / `cta.primaryText` | `#0B0D11` / `#FFFFFF` | Stark obsidian primary pill CTA | `19.45:1` |
| `accent.primary` | `#147538` | Deep Emerald (`allowedAccentRoles` only) | `5.78:1` canvas · `5.39:1` surface · `5.02:1` elevated |
| `accent.onPrimary` | `#FFFFFF` | Checkmark glyph inside filled emerald badge | `5.78:1` on `#147538` |
| `accent.subtleBg` | `rgba(20, 117, 56, 0.10)` | Whisper-subtle pill tint only (never row fill) | Subtle fill |
| `status.caution` | `#B9430B` | Low-Dynamicism warning (`< 50`) only | `5.43:1` canvas · `5.06:1` surface · `4.71:1` elevated |
| `status.onCaution` | `#FFFFFF` | Foreground inside filled `status.caution` badge | `5.43:1` on `#B9430B` |
| `status.cautionSubtleBg` | `rgba(185, 67, 11, 0.10)` | Whisper-subtle pill tint for `< 50` only (never row fill) | Subtle fill |
| `status.destructive` | `#C81E1E` | Delete confirmations & struck-off Shuffle Diff names | `5.74:1` canvas · `5.35:1` surface · `4.98:1` elevated |

*Note: Light Mode shifts emerald to `#147538`, caution orange to `#B9430B`, and destructive red to `#C81E1E` so all three exceed `4.5:1` AA contrast even on `bg.surfaceElevated` (`#ECEFF4`). Common orange alternatives `#C2410C` (`4.49:1` on `#ECEFF4`) and `#B45309` (`4.36:1` on `#ECEFF4`) fail the `4.5:1` WCAG AA text floor on `bg.surfaceElevated` and are rejected.*

---

## 4. Typography, Tabular Numerals & Dynamic Type

| Style Token | Size / Weight / Line Height | Tracking | Transform / Features | Typical Usage |
| --- | --- | --- | --- | --- |
| `heroTimer` | `64 / 800 / 68` | `-1.5` | `tabular-nums` | Active workout elapsed timer (`24:17`) |
| `heroMetric` | `40 / 700 / 44` | `-0.8` | `tabular-nums` | Oversized spotlight numerals (e.g., future expanded metric views) |
| `screenTitle` | `22 / 700 / 28` | `-0.3` | Standard | Screen headers, active routine title |
| `cardTitle` | `17 / 600 / 22` | `-0.1` | Standard | Exercise names, routine card titles |
| `body` | `15 / 500 / 20` | `0` | Standard | Secondary labels, modal copy, button text |
| `tableValue` | `16 / 500 / 20` | `0` | `tabular-nums` | Set numbers, weights, reps, stat-tray & card readouts |
| `microLabel` | `11 / 600 / 14` | `+0.88` (`+0.08em`) | `UPPERCASE` | `TOTAL VOLUME`, `SESSIONS`, `DYNAMICISM`, `SET / BEST / LB / REPS` |

**Rules**:
- **Tabular Numerals Mandatory**: Every timer, weight, rep count, volume total, and Dynamicism score MUST enable `fontVariant: ["tabular-nums"]` so digits never jitter horizontally while updating.
- **Dynamic Type (`NFR-A11Y-004`)**: Layouts MUST allow vertical growth and flexible wrapping up to `150%` OS font scaling without clipping weights, reps, timers, or hiding bottom CTA buttons. Avoid fixed-height containers around text.

---

## 5. Layout, Spacing, Geometry & Touch-Target Floors

- **Spacing Grid**: Strict `4 pt` base unit (`xs: 4`, `sm: 8`, `md: 12`, `lg: 16`, `xl: 20`, `2xl: 24`, `3xl: 32`).
- **Screen Margins & Cards**: `16 pt` horizontal screen gutter · `16 pt` internal card padding · `16 pt` vertical section gap.
- **Corner Radii**: `card: 16`, `input: 10`, `sm: 8`, `pill: 9999` (all primary CTAs, secondary action pills, status chips, and progress segments).
- **Borders & Elevation**: `1 px` `border.hairline` (`borderWidth.hairline`) replaces drop shadows. Focused inputs use `1.5 px` `border.strong`. `Shuffle` / `Shuffle Again` pills and the Completion Summary PR spotlight card use a crisp `1–1.5 px` `accent.primary` border (`borderWidth.hairline` / `borderWidth.focus`).
- **Touch Targets (`NFR-A11Y-001`)**: Every primary interactive control (set checkboxes, `+ Add Set`, `+ Add Exercise`, rest controls, Lock toggle, `Shuffle`, `Accept`, `Shuffle Again`, `Cancel`, `PAUSE`, `FINISH`, `Done`, `+ New`) MUST have a hit area of at least **`44×44 pt` (iOS) / `48×48 dp` (Android)** (use `hitSlop` on compact visual icons like checkmarks and locks when visual glyph size is `24–28 pt`).

---

## 6. Core Reusable Component Anatomy

1. **Segmented Workout Progress Bar**: Horizontal row of pill-shaped segments (`height: 4–6 pt`, `gap: 4–6 pt`). Completed segments use `accent.primary` (`progressFill`); remaining segments use `track.inactive`. Label row above pairs `microLabel` (`WORKOUT PROGRESS`) on the left with `tabular-nums` fraction (`3 / 6`) on the right.
2. **Dashboard Weekly Streak Card & Rolled-In Stats Tray** (`FR-DYN-001`, `FR-DYN-002`):
   - **Weekly Streak card (first card)**: Rounded `bg.surface` card (`radius.card`, `1px border.hairline`) with `WEEKLY STREAK` header, workout count caption, and 7 evenly spaced labelled day columns (`M T W T F S S`). Completed days render filled `accent.primary` circles with `accent.onPrimary` checkmarks (`progressFill`); incomplete days use `track.inactive`.
   - **Compact 3-column divided stats tray (second card)**: Rounded `bg.surface` card separated by vertical `1px border.hairline` rules rolling in `TOTAL VOLUME`, `SESSIONS` (both monochrome `icon.default` + `text.primary`), and numeric-only **`AVG DYNAMICISM`** (NO full-width Dynamicism status bar card or horizontal meter; renders `accent.primary` for `>= 50` and switches to `status.caution` for `< 50`).
   - **`ROUTINES` section**: Replaces "Up Next" and displays **all** user routines as compact cards with dark-fill emerald-bordered `Shuffle` (`shuffleButtonBorder`) and stark primary `Start` pills.
3. **Simplified Routines Cards & Dedicated Starter Templates Screen** (`FR-RTN-001`, `FR-RTN-004`):
   - Main `Routines` screen has **NO** top `My Routines | Templates` segmented tab and **NO** inline Starter Templates section. It displays existing user routines only, each showing routine title, muscle summary, **time since last session**, **time since last shuffle**, Dynamicism score (`accent.primary` `>= 50`, `status.caution` `< 50`), `•••` menu, emerald-bordered `Shuffle` pill, and stark primary `Start` pill.
   - Header `+ New` stark primary pill opens the **dedicated Starter Templates screen** (`New Routine` push/modal flow) housing `Create Blank Routine`, read-only Experience & Specialization filter chips, and monochrome starter template cards.
4. **Routine Editor Exercise Cards** (`FR-RTN-002`, `FR-RTN-005`):
   - Taller `bg.surface` cards featuring: far-left 6-dot drag handle (`icon.muted`), immediately right of the handle a **`48×48 pt` multi-frame exercise motion thumbnail** (`bg.surfaceElevated`, `1px border.hairline`, `radius.sm`) with tiny frame-indicator dots (`● ○`) and optional theme-bound primary-muscle highlight layer (`<g id="primary-muscle-highlight">` via `exerciseMuscleHighlight` → `accent.primary`, `DES-004`; strictly primary muscles, shared with Exercise Library rows and Exercise Detail View while keeping total screen coverage `<= 10%`), bold exercise title, **consecutive unshuffled session count** (e.g., `12 consecutive sessions · unshuffled`), compact sets/reps/rest pills (NO tempo), and trailing Lock toggle (**filled `accent.primary` closed padlock** when locked; **monochrome open padlock outline** when unlocked).
   - Docked bottom bar pairs dark-fill emerald-bordered `Shuffle` pill with stark primary `Start Workout` pill.
5. **Stacked Inline Shuffle Diff Row** (`FR-SHF-003`, `FR-SHF-006`):
   - **Changed row**: Thin `3px` `accent.primary` vertical left stripe and subtle `Swapped` dot (`shuffleSwappedMarker`), replaced old exercise name **struck through in semantic red (`status.destructive`: `#EF4444` Dark / `#C81E1E` Light)** stacked directly above crisp `text.primary` new exercise name, target sets/reps in `tabular-nums`, and trailing Lock toggle (`>= 48dp` hit target; filled `accent.primary` closed padlock when locked, monochrome open padlock outline when unlocked).
   - **Locked / Kept row**: Monochrome card (no left stripe), filled `accent.primary` closed padlock when locked, monochrome open padlock outline when unlocked.
   - **Zero per-pair rationale prose** and **zero per-slot re-roll/revert** in `P0`.
   - Docked bottom bar: monochrome outlined `Cancel` · dark-fill emerald-bordered `Shuffle Again` (`1–1.5px accent.primary`) · stark primary `Accept`.
6. **Active Workout Logger & Unified Sticky Bottom Dock** (`FR-LOG-002`, `FR-LOG-003`, `FR-LOG-006`):
   - **5-column tabular set grid**: Card with exercise title, **`SET | BEST | LB | REPS | ✓`** `microLabel` header (NO set-type selector), tight `48 dp` min-height rows, `tabular-nums` inputs, and trailing circular checkmark (`Checkbox-Only Highlight`: `icon.muted` ring unchecked → filled `accent.primary` circle with `accent.onPrimary` checkmark when logged; **zero full-row tint fill**). Logging a set that beats `BEST` triggers a subtle emerald `PR` cue beside the checkmark (`prHighlight`; locked to `DES-002` **Option B**, implementation pending under `04-workout-logging`). Subtle `+ Add Set` lives inside the card bottom; `+ Add Exercise` outlined pill sits beneath the exercise stack with an open canvas gap above the sticky dock.
   - **Unified Sticky Bottom Dock**: Full-width `bg.surfaceElevated` footer pinned flush to the bottom safe area (`1px border.strong` top border), housing the inline rest timer (**`REST 01:15`** with `-15s`, `+15s`, `Skip` pills) directly above a `1px border.hairline` divider and the `PAUSE` (stark primary) | `FINISH` (monochrome outlined) action row.
7. **Workout Completion Summary & History** (`FR-LOG-005`, `FR-DYN-005`):
   - **Prominent PR Spotlight Card**: `bg.surface` card with crisp `1.5px accent.primary` border and subtle emerald trophy/sparkle cue (`prHighlight`; locked to `DES-002` **Option B**, implementation pending under `04-workout-logging`) listing PRs earned in the session directly below the 3-col summary tray (`DURATION`, `VOLUME`, `DYNAMICISM`) and **above** the full-width stark primary `Done` pill and `RECENT HISTORY` list.
8. **Bottom Tab Navigation**: Docked edge-to-edge monochrome tab bar (`Dashboard | Routines | History | Settings`). Active tab uses `text.primary`; inactive tabs use `text.muted`. No emerald highlight on tab icons.

---

## 7. Autonomous Agent Guardrails (Do / Don't)

### Do
- Always load tokens via the typed theme wrapper generated from [`docs/design/tokens.json`](tokens.json) (e.g., `src/theme/tokens.ts`).
- Verify contrast and `testID` / `accessibilityLabel` / `accessibilityRole` (`NFR-A11Y-003`) on every interactive control.
- Keep `>= 48dp` hit targets (via container height or `hitSlop`) on checkboxes, locks, rest controls, and `+` buttons.
- Preserve `fontVariant: ["tabular-nums"]` on all numerical readouts and timers.
- Respect OS `Reduce Motion` on PR hit and celebration animations (`DES-002` **Option B** static fallback; implementation pending under `04-workout-logging`).

### Don't
- **NEVER** hardcode raw `#hex` or `rgba(...)` color strings inside React Native screen or component files.
- **NEVER** fill primary CTAs (`Start`, `Start Workout`, `Accept`, `PAUSE`, `Save`, `Done`, `+ New`) or `Shuffle` / `Shuffle Again` button backgrounds solid emerald green — primary CTAs stay stark white/black (Dark) or obsidian/white (Light), and `Shuffle` pills stay dark/surface fill with a `1–1.5px` emerald border.
- **NEVER** apply green or orange background fills to completed set rows (checkbox-only highlight).
- **NEVER** introduce unapproved chromatic colors (blue, yellow, purple, teal, pink, neon glows) beyond Surgical Emerald (`allowedAccentRoles`), strictly scoped semantic Caution Orange (`status.caution`, Dynamicism `< 50` only), and strictly scoped semantic Destructive Red (`status.destructive`, delete confirmations & struck-off replaced Shuffle Diff names only).
- **NEVER** drop `text.muted` below `#8A93A2` (Dark) or `#596373` (Light) on surface cards.

### Planned CI Enforcement (Foundation Spec `00-foundation-platform`)
- ESLint custom rule rejecting hex/rgb literals outside `src/theme/**`.
- Automated token contrast test verifying every `color.dark` and `color.light` pair in `tokens.json` meets WCAG 2.1 AA thresholds on every PR.

---

## 8. Reference `P0` Screen Mocks (`docs/design/mocks/`)

**Confirmed Mock Decisions (`v1.1.0` — v2 Real Vendored SVGs & `DES-002` Locked)**:
1. **Routines & Starter Templates**: Split into two dedicated screens — [`mocks/02-routines.png`](mocks/02-routines.png) (user routines only, no `Templates` tab or inline templates) and [`mocks/02b-starter-templates.png`](mocks/02b-starter-templates.png) (opened from `+ New`).
2. **Completion Summary & History**: Single combined mock ([`mocks/06-summary-history.png`](mocks/06-summary-history.png)) with prominent PR spotlight card (`DES-002` **Option B**).
3. **Active Workout Rest Timer**: Unified sticky bottom dock housing `REST 01:15 -15s +15s Skip` directly above `PAUSE | FINISH` ([`mocks/05-active-workout.png`](mocks/05-active-workout.png)).
4. **PR Celebrations**: Locked to **`DES-002` Option B — Trophy Stamp + Particle/Confetti Micro-Burst** (strict B1 palette, `2027-01-01`; implementation pending under `04-workout-logging`) — see [`docs/design/pr-animations-task.md`](pr-animations-task.md).
5. **Real Vendored SVG Artwork (v2 Mocks)**: `03-routine-editor.png`, `04-shuffle-diff.png`, `05-active-workout.png`, and `06-summary-history.png` embed real vendored `assets/exercises/*.svg` artwork (`barbell_bench_press`, `incline_db_bench`, `overhead_tricep_ext`, `landmine_press`, `cable_lateral_raise`). Remaining media gaps and primary-muscle highlights are tracked as open `P0` tasks in [`DES-003`](svg-missing-exercises-task.md) and [`DES-004`](svg-muscle-highlights-task.md); Theme Kit `v1.2.0` authorizes the 8th Surgical Emerald role (`exerciseMuscleHighlight`) for `<g id="primary-muscle-highlight">` layers on bundled `512×512` SVGs across Routine Editor (`48×48`), Exercise Library, and Exercise Detail View (`<= 10%` screen coverage).

| File | Screen | Covered `FR-*` IDs | Surgical Emerald (`#22C55E`) / Status Touchpoints & Embedded v2 SVG Assets |
| --- | --- | --- | --- |
| [`mocks/01-dashboard.png`](mocks/01-dashboard.png) | Dashboard | `FR-DYN-001`, `FR-DYN-002` | Weekly Streak completed days (`M/W/F/S`), rolled-in numeric `AVG DYNAMICISM` (`84` + icon, no full-width bar card), and `Shuffle` pill borders on all routine cards |
| [`mocks/02-routines.png`](mocks/02-routines.png) | Routines (simplified, no `Templates` tab) | `FR-RTN-004` | Emerald Dynamicism scores (`86`, `82`), **Caution Orange (`#F97316`)** low-Dynamicism score (`44` on `Leg Day A`), and emerald-bordered `Shuffle` pills; stark white `+ New` pill |
| [`mocks/02b-starter-templates.png`](mocks/02b-starter-templates.png) | Starter Templates (`+ New` flow) | `FR-RTN-001` | None (pure monochrome `Create Blank Routine` + read-only filter chips + bundled starter template cards) |
| [`mocks/03-routine-editor.png`](mocks/03-routine-editor.png) | Routine Editor (v2 SVG) | `FR-RTN-002`, `FR-RTN-005`, `FR-SHF-003` | Filled emerald closed padlock on locked exercise (monochrome open lock on unlocked) and emerald-bordered `Shuffle` pill; `48×48` real vendored `assets/exercises/*.svg` thumbnails (`barbell_bench_press`, `incline_db_bench`, `overhead_tricep_ext`) + unshuffled session counts |
| [`mocks/04-shuffle-diff.png`](mocks/04-shuffle-diff.png) | Shuffle Whole-Workout Diff Preview (v2 SVG) | `FR-SHF-001`–`006` | `3px` emerald left stripe + `Swapped` dot on changed rows, filled emerald lock on locked row, emerald-bordered `Shuffle Again` pill; **Semantic Red (`#EF4444`)** strikethrough on replaced exercise names (zero per-pair rationale prose); real vendored `assets/exercises/*.svg` thumbnails (`barbell_bench_press`, `incline_db_bench`, `landmine_press`, `cable_lateral_raise`) |
| [`mocks/05-active-workout.png`](mocks/05-active-workout.png) | Active Workout Logger (v2 SVG, sticky rest + controls dock) | `FR-LOG-001`–`006` | Filled progress segments (`3 / 6`), `DYNAMICISM` icon + `86`, completed set checkmark circles (checkbox-only highlight), subtle emerald `PR` cue beside set 2 (`DES-002` **Option B**; impl. pending), and real vendored `assets/exercises/*.svg` thumbnail (`incline_db_bench`) |
| [`mocks/06-summary-history.png`](mocks/06-summary-history.png) | Workout Completion Summary & History (v2 SVG, combined) | `FR-LOG-005`, `FR-DYN-005` | Session Dynamicism (`86`), emerald-bordered prominent PR spotlight card with sparkle/trophy cue (`DES-002` **Option B**; impl. pending) above `Done` pill, real vendored `assets/exercises/*.svg` thumbnails (`incline_db_bench`, `landmine_press`), and past-session micro-scores (`87`, `82`) |

*Note: On `05-active-workout.png`, the scrollable exercise card and `+ Add Exercise` pill sit above an open black canvas gap separating them from the unified sticky bottom dock (`REST 01:15 -15s +15s Skip` directly above `PAUSE | FINISH`).*
