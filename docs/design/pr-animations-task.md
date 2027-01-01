# Personal Record Animation & Celebration Task Tracker (`DES-002`)

**Deliverable ID**: `DES-002`  
**Status**: **`APPROVED — Option B / Sub-variant B2 (@shopify/react-native-skia)`** *(Trophy Stamp + Particle/Confetti Micro-Burst; locked `2027-01-01`; implementation pending under `04-workout-logging`)*  
**Theme Kit Reference**: `B1 — Stealth + Surgical Emerald` (Theme Kit `v1.1.0` — [`tokens.json`](tokens.json), [`design-spec.md`](design-spec.md))  
**Date Opened**: `2027-01-01`  
**Date Approved**: `2027-01-01`  
**Owner**: Product Owner (sign-off complete) · Frontend Engineering (`04-workout-logging`, implementation pending)

---

## 1. Purpose & Linked Traceability

This tracker records the **approved design decision (`OD-08` — Option B / Sub-variant B2, `@shopify/react-native-skia`, locked `2027-01-01` per Product Owner directive: `"Prefer skia. Lets use hardware acceleration where possible."`)** governing **Personal Record (PR) celebration motion, haptics, and accessible/platform fallbacks** for `04-workout-logging`. Product Owner sign-off in Section 8 is complete; **PR celebration code implementation remains pending under `04-workout-logging`.**

| Linked ID | Role / Constraint |
| --- | --- |
| `FR-LOG-002` | **In-session PR hit micro-animation** triggered when checking off a set that strictly beats `BEST` (`SET \| BEST \| LB \| REPS \| ✓`). Uniform set logging (no set-type selector). |
| `FR-LOG-005` | **Prominent PR celebration showcase** on Workout Completion Summary spotlighting all PRs earned in the session. |
| `DES-001` | Static PNG reference mocks: [`mocks/05-active-workout.png`](mocks/05-active-workout.png) (Track A cue) and [`mocks/06-summary-history.png`](mocks/06-summary-history.png) (Track B spotlight card). |
| `OD-08` | Open Decision in [`docs/BRD.md`](../BRD.md) §10.2 resolving PR motion direction & runtime across `04-workout-logging`. |
| `NFR-PERF-004` | Set check-off and input feedback MUST respond in `<= 50ms`; scrolling and animations MUST sustain **`>= 60fps`**. |
| `NFR-PERF-005` | Total `P0` app install size MUST remain **`<= 150 MB`** on iOS and Android (current `P0` baseline estimate `~39.5–70 MB` per `RES-001`). |
| `NFR-A11Y-001` | Primary touch targets MUST remain `>= 44×44 pt` (iOS) / `>= 48×48 dp` (Android); animations MUST NOT block or shift hit areas. |
| `NFR-A11Y-002` | WCAG 2.1 AA contrast across Dark (default) and Light themes (`accent.primary` + `accent.onPrimary`, never faint low-contrast text). |
| `NFR-A11Y-003` | Interactive controls & live PR announcements MUST expose meaningful `accessibilityLabel`, `accessibilityRole`, `accessibilityLiveRegion`, and stable `testID` hooks. |
| `NFR-A11Y-004` | Dynamic Type / OS font scaling up to **`150%`** without clipping **plus OS `Reduce Motion` static fallback**. |

**Theme Token Discipline**: UI implementations MUST reference typed theme tokens generated from [`tokens.json`](tokens.json) (`accent.primary`, `accent.onPrimary`, `accent.subtleBg`, `bg.surface`, `bg.surfaceElevated`, `border.hairline`, `text.primary`, `text.secondary`, `text.muted`) — **zero hardcoded hex literals** and **zero multi-hue neon rainbows**. Note the Theme Kit `v1.1.0` `prHighlight` role sits inside the `accentBudget` (`maxChromaticAccents: 1`, `maxAccentScreenCoveragePct: 10`).

### 1.1 Locked Decision Summary (`2027-01-01`)

| Decision Dimension | Locked Requirement |
| --- | --- |
| **Approved Direction** | **Option B — Trophy Stamp + Particle/Confetti Micro-Burst** for both **Track A** (`FR-LOG-002`) and **Track B** (`FR-LOG-005`) |
| **Approved Runtime** | **Sub-variant B2 — `@shopify/react-native-skia`** *(locked `2027-01-01`; PO directive: `"Prefer skia. Lets use hardware acceleration where possible."`)* — hardware-accelerated programmatic GPU particles |
| **Strict B1 Palette** | **Surgical Emerald** (`#22C55E` Dark / `#147538` Light via `accent.primary`) + **silver/white monochrome particles** (`text.primary`, `text.muted`) **only** — **zero neon, rainbow, or gold confetti**; peak coverage stays inside `accentBudget <= 10%` |
| **Asset & Size Budget (`NFR-PERF-005`)** | **`@shopify/react-native-skia` (Sub-variant B2)**: `0 KB` external vector JSON assets, **`~3–6 MB` native runtime delta** — stays well within the **`<= 150 MB`** `P0` install-size cap (vs. `~39.5–70 MB` `P0` baseline) |
| **Performance Budget (`NFR-PERF-004`)** | **`>= 60fps`** hardware-accelerated GPU / UI-thread animation budget with particle caps (**`<= 24` Track A** / **`<= 60` Track B**), `<= 50ms` set check-off response, and full animation cleanup on unmount/backgrounding |
| **Platform & Runtime Fallbacks** | **Expo Web**: `.web.tsx` `react-native-reanimated` + `react-native-svg` fallback (no CanvasKit WASM bundle required). **Expo Go / absent native Skia**: runtime capability guard falls back gracefully to `react-native-reanimated` + `react-native-svg` (or static badge if unavailable) without crashing |
| **Haptics (`expo-haptics`)** | Progressive **`<= 3`-pulse crescendo (`< 300 ms`)** per §5 (iOS 3+ PRs: `Impact(Medium)` → `Impact(Heavy)` → `Notification(Success)`; Android distinct 2-pulse ceiling; silent no-op when disabled/unavailable/in CI) |
| **Accessibility (`NFR-A11Y-003`/`004`)** | OS **`Reduce Motion`** static fallback (skip overshoot & particles; immediate crisp `★ PR` badge / Spotlight Card at `opacity: 1`), deduplicated `accessibilityLiveRegion="polite"` / `AccessibilityInfo.announceForAccessibility(...)` announcements, and `150%` Dynamic Type wrapping |
| **Implementation Status** | **Pending** under `04-workout-logging` (design & Skia B2 runtime lock complete; animation code and `@shopify/react-native-skia` dependency installation not yet implemented) |

---

## 2. Decision Tracks

Track A and Track B MAY select the **same** option or a **paired** combination (for example, a restrained micro-animation during active logging and a richer showcase on completion).

### Track A — In-Session PR Hit Animation (`05-active-workout.png`, `FR-LOG-002`)
- **Trigger**: Fired on the `false → true` transition of a set completion checkbox (`✓`) when the committed set strictly beats prior `BEST` (weight PR, rep PR at equal/greater load, or Epley e1RM PR for `1 <= reps <= 15` per `BRD.md` §5.2; canonical `weightKg` comparison per `FR-DAT-002`).
- **Ergonomic Guardrails**:
  - **Checkbox-Only Highlight**: Full set-row green background fills remain **prohibited** per B1 discipline.
  - **Zero Blocking Modals**: Lifters MUST be able to immediately edit adjacent sets, tap `+ Add Set`, or interact with the sticky bottom `REST` / `PAUSE` / `FINISH` dock.
  - **Duration Target**: `300–600 ms` active burst (up to `2.2 s` auto-dismiss only for a non-blocking ribbon if Option C is chosen).
  - **State Integrity**: Atomic persistence through `SessionRepository` (`FR-LOG-004`) starts immediately and is never delayed behind animation callbacks.

### Track B — Completion Summary Prominent PR Celebration (`06-summary-history.png`, `FR-LOG-005`)
- **Trigger**: Fired once on mount when entering `Workout Complete` after finishing a session with `>= 1` earned PRs. Sessions with `0` PRs render the standard summary layout without empty celebratory chrome.
- **Layout Guardrails**:
  - Anchored inside the `1.5px accent.primary`-bordered **PR Spotlight Card** (`N NEW PERSONAL RECORDS`) positioned between the 3-column summary tray (`DURATION | VOLUME | DYNAMICISM`) and the stark white/obsidian `Done` pill CTA.
  - Must spotlight **every** PR earned in the session (exercise name, winning set value in `tabular-nums`, concise delta badge such as `+5 lb PR` or `New Best e1RM`) while keeping `Done` immediately tappable (never gated behind an animation timer) and `RECENT HISTORY` accessible below.
  - Editing/deleting historical sessions (`FR-DYN-005`) recomputes PRs cleanly without re-firing celebration sequences.

---

## 3. Candidate Animation Directions (Side-by-Side)

### Option A — Surgical Emerald Pulse + Ring Burst
*Stack*: `react-native-reanimated` (UI-thread worklets) + lightweight inline SVG/View rings

- **Track A (In-Session)**: Completed checkbox circle scales with damped spring (`1.0 → 1.22 → 1.0`, ~320 ms); a single crisp `accent.primary` halo ring expands and fades (`scale: 1.0 → 1.85`, `opacity: 0.7 → 0`, ~450 ms) centered strictly on the checkmark badge; inline `★ PR` pill (`accent.subtleBg` fill, `accent.primary` border/icon, `accent.primary` text — or solid `accent.primary` with `accent.onPrimary` glyph) fades/scales in beside the badge.
- **Track B (Completion Summary)**: PR Spotlight Card enters with restrained lift (`translateY: 12 → 0`, `opacity: 0 → 1`); its `1.5px accent.primary` border completes a single subtle opacity settle (`0.35 → 1.0`, zero persistent glow loop); top trophy/star emblem emits one clean concentric SVG ring burst; individual PR rows stagger in at `60–80 ms` intervals (`tabular-nums` static, zero flicker).
- **Strengths**: Zero added assets, rock-solid `60–120 fps` on iOS and Android API 26+, purest B1 stealth aesthetic, smallest maintenance surface.
- **Trade-offs**: Subtle celebratory energy on Track B — may feel understated to users expecting a bigger payoff after hitting a multi-PR session.

### Option B — Trophy Stamp + Particle / Confetti Micro-Burst *(Approved — Sub-variant B2 `@shopify/react-native-skia`, `2027-01-01`)*
*Stack*: **Sub-variant B2 (`LOCKED`)**: `@shopify/react-native-skia` (hardware-accelerated programmatic GPU particles; `0 KB` external JSON assets; `.web.tsx` & Expo Go Reanimated/SVG fallback) · *Superseded alternative*: Sub-variant B1 (`lottie-react-native`, `~15–60 KB` vector JSON assets — not selected)

- **Track A (In-Session)**: Mini star/stamp pop beside the checkmark accompanied by `8–12` (hard cap **`<= 24`**) tiny emerald + white/silver radial sparks (`accent.primary`, `text.primary`, `text.muted`) radiating outward for ~550 ms and vanishing cleanly without spilling across numeric inputs.
- **Track B (Completion Summary)**: Prominent trophy/star emblem stamps down with slight overshoot (`scale: 1.35 → 1.0`, ~350 ms) while a restrained directional burst (`<= 60` particles, strictly monochrome silver/white + `accent.primary` — **no neon, rainbow, or gold confetti**) fans behind the spotlight header for `900–1,200 ms`. Plays once on entry (optional tap-to-replay on the trophy icon).
- **Strengths**: Highest emotional reward and memorability on Track B; hardware-accelerated GPU rendering (`>= 60fps`); `0 KB` external JSON asset curation; direct runtime token binding to `tokens.json` (zero baked-in hex colors); clearly separates PR breakthroughs from routine check-offs.
- **Trade-offs**: Adds **`~3–6 MB` native runtime delta** (still well under `NFR-PERF-005 <= 150 MB` vs. `~39.5–70 MB` baseline), requires Expo Dev Build / EAS native build (handled via graceful Expo Go fallback when native Skia is absent and `.web.tsx` Reanimated/SVG fallback on Expo Web), requires particle-count caps (`<= 24` Track A, `<= 60` Track B) to protect API 26 GPUs, strict color governance (`<= 10%` `accentBudget`), and Jest/Node CI mock setup.

### Option C — Kinetic PR Ribbon Banner + Progressive Haptic Sequence
*Stack*: `react-native-reanimated` + `expo-haptics`

- **Track A (In-Session)**: Compact non-blocking floating ribbon (`bg.surfaceElevated`, `1.5px accent.primary` border, `★ NEW PR · Incline DB Press 65×10`) slides in gently just beneath the `WORKOUT PROGRESS` header (above the scrollable set table, never over inputs or the bottom dock), holds for `2.2 s` (tap/swipe-up dismissible), and pairs with a crisp inline `★ PR` badge and progressive 2-beat haptic cue.
- **Track B (Completion Summary)**: Spotlight Card enters with a single horizontal `accent.primary` hairline wipe across its top border, staggered PR rows with smooth numeric delta reveal (`tabular-nums` stepping/cross-fade to final `+5 lb PR`), and a synchronized celebratory multi-beat haptic crescendo.
- **Strengths**: Highest mid-gym readability (glanceable even with sweaty hands or thumb hovering over the checkmark), zero extra media assets, zero obstruction of inputs or `REST` dock, distinctive tactile payoff.
- **Trade-offs**: Requires careful queue/replacement logic if a user rapidly checks off 2 PR sets back-to-back (replace ribbon smoothly rather than stacking towers of toasts); haptic intensity varies across budget Android hardware.

---

## 4. Tradeoff Matrix

| Dimension | Option A: Emerald Pulse + Ring Burst | Option B: Trophy Stamp + Particle/Confetti Burst | Option C: Kinetic PR Ribbon + Progressive Haptics |
| --- | --- | --- | --- |
| **Extra Asset Size** | `0 KB` | **`0 KB` (Skia B2, locked)** / `~15–60 KB` JSON (Lottie B1, superseded) | `0 KB` |
| **Native Binary Delta (`NFR-PERF-005 <= 150 MB`)** | `0 MB` (uses baseline `reanimated`) | **Skia B2 (locked): `~3–6 MB`** · Lottie B1 (superseded): `~0.4–1.5 MB` (passes `<= 150 MB` vs. `~39.5–70 MB` `P0` baseline) | `~0–0.2 MB` (`expo-haptics` lightweight SDK module) |
| **60fps Cost (`NFR-PERF-004`, API 26)** | **Very Low** (UI-thread transform/opacity only) | **Medium** (GPU-accelerated Skia; cap `<= 24` Track A / `<= 60` Track B; test older Android GPU) | **Low** (UI-thread transform/opacity + native haptic thread) |
| **B1 Palette & `<= 10%` Accent Budget** | **Excellent** (minimal area, 100% token-pure) | **Moderate** (strictly lock particles to emerald + white/silver; peak burst must stay restrained) | **Very Good** (elevated matte surface + thin emerald border) |
| **Gym-Floor Non-Intrusiveness** | **Excellent** (localized strictly to checkbox/card) | **Good** (Track A must clip tightly near badge; never cover inputs) | **Very Good** (banner docks away from inputs & sticky `REST` dock) |
| **Celebratory Impact (Track A / Track B)** | Subtle / Moderate | High / **Highest** | High / High |
| **Implementation Complexity** | **Low** (~1–2 components, zero asset authoring) | **Medium–High** (Skia B2 shader/particle worklets, `.web.tsx`/Expo Go fallback & Jest mocks) | **Low–Medium** (single ribbon queue state + haptic helper + Jest mocks) |
| **Track Fit / Decision** | Alternative for **Track A** (used as fallback renderer on Web/Expo Go) | **Locked for Track A & Track B — Sub-variant B2 (`@shopify/react-native-skia`)** per PO hardware-acceleration directive | Alternative *(not selected; `expo-haptics` crescendo adopted in §5)* |

---

## 5. Haptic Feedback Mapping (`expo-haptics`)

All haptic calls route through a single cross-platform helper (`NFR-PLAT-001`) that silently no-ops when the OS disables haptics, when hardware lacks tactile motors, or inside Jest/Node CI.

| Event | iOS (`expo-haptics`) | Android Fallback | Notes |
| --- | --- | --- | --- |
| Standard set check-off (non-PR) | `ImpactFeedbackStyle.Light` | Light click (`impactAsync(Light)`) | Crisp confirmation without competing with PRs. |
| **Track A — In-Session PR Hit** | `NotificationFeedbackType.Success` *(or progressive pair: `Light` at `0 ms` → `Success` at `120 ms` under Option C)* | `notificationAsync(Success)` | Fires once on `false → true` qualifying transition. |
| **Track B — Summary (1–2 PRs)** | `NotificationFeedbackType.Success` | `notificationAsync(Success)` | Fires once on spotlight card reveal. |
| **Track B — Summary (3+ PRs)** | Progressive crescendo: `Impact(Medium)` at `0 ms` → `Impact(Heavy)` at `110 ms` → `Notification(Success)` at `240 ms` | Distinct 2-pulse ceiling to avoid muddy motor buzz on budget Android | Capped at `<= 3` pulses total (`< 300 ms`). |
| Uncheck / edit completed set | None *(or `Selection` tick)* | None | Never fires celebratory haptics on uncheck/edit. |

---

## 6. Accessibility, Dynamic Type & `Reduce Motion` Fallback

### OS `Reduce Motion` Static Fallback (`NFR-A11Y-004`)
Detect via `useReducedMotion()` (`react-native-reanimated`) / `AccessibilityInfo.isReduceMotionEnabled()` + `reduceMotionChanged` listener:
- **Track A (`Reduce Motion` ON)**: Skip scale overshoot, expanding halo ring, particle bursts, and sliding ribbon translation. Immediately render the static crisp `★ PR` inline badge beside the filled `accent.primary` checkmark circle at `opacity: 1`. (Haptic feedback remains optional/permitted unless system haptics are disabled.)
- **Track B (`Reduce Motion` ON)**: Skip card slide/lift, border pulse, trophy overshoot, confetti/particles, hairline wipe, and numeric count-up. Render the complete `1.5px accent.primary`-bordered PR Spotlight Card and all PR rows immediately at `opacity: 1`.

### Screen Readers & Semantics (`NFR-A11Y-003`)
- Announce Track A PR hits via `accessibilityLiveRegion="polite"` (Android) and `AccessibilityInfo.announceForAccessibility(...)` (iOS), e.g., `"New personal record on Incline Dumbbell Press, 65 pounds for 10 reps."` — deduplicated so scrolling or re-renders never repeat the announcement.
- Announce Track B summary once on mount, e.g., `"Workout complete. 2 new personal records earned."`
- Never trap focus or interrupt VoiceOver/TalkBack navigation to `Done` or set inputs.
- Stable `testID` hooks: `set-pr-badge-<slotId>-<setIndex>`, `pr-ribbon-banner`, `summary-pr-spotlight`, `summary-pr-row-<index>`.

### Contrast & Dynamic Type (`NFR-A11Y-001`, `NFR-A11Y-002`, `NFR-A11Y-004`)
- Dark Mode `accent.primary` (`#22C55E`) on `bg.surface` (`#111317`) = `8.16:1`; `accent.onPrimary` (`#000000`) on `accent.primary` = `9.22:1`.
- Light Mode `accent.primary` (`#147538`) on `bg.surface` (`#F5F7FA`) = `5.39:1`; `accent.onPrimary` (`#FFFFFF`) on `accent.primary` = `5.78:1`.
- Inline `★ PR` cue and Track B PR rows MUST wrap vertically cleanly at **`150%`** font scale without clipping `LB` / `REPS` `tabular-nums` values or compressing touch targets below `44×44 pt` (iOS) / `48×48 dp` (Android).

### Platform & Runtime Fallbacks (Expo Web, Expo Go & CI)
- **iOS / Android Native (Dev Build / EAS / Production)**: Primary hardware-accelerated **`@shopify/react-native-skia`** (Sub-variant B2) renderer driving Track A (`<= 24` particles) and Track B (`<= 60` particles) at `>= 60fps` (`NFR-PERF-004`), consuming typed theme tokens directly (`accent.primary`, `text.primary`, `text.muted`) with zero hardcoded hex literals.
- **Expo Web (`.web.tsx` Fallback)**: Platform-split sibling component (e.g., `PrCelebration.web.tsx`) rendering the trophy stamp and B1-palette particle burst via `react-native-reanimated` + `react-native-svg` (avoiding CanvasKit WASM download overhead on web while honoring identical particle caps and `Reduce Motion` behavior).
- **Expo Go / Absent Native Skia Module**: Guard native `@shopify/react-native-skia` resolution behind a safe runtime capability check (never throwing at module import time when the native JSI/TurboModule binding is absent, such as inside stock Expo Go). When unavailable, gracefully fall back to the `react-native-reanimated` + `react-native-svg` renderer — or to the static `Reduce Motion` badge/card if animation primitives are unavailable.
- **Headless Node / Jest / Vitest CI**: Mock the Skia and haptic module boundaries so unit and component tests execute cleanly without native binaries.

---

## 7. Edge Cases & Verification Requirements

Before merging final PR celebration polish in `04-workout-logging`, specs and tests MUST cover:
1. **Uncheck → Re-check spam prevention**: Fire Track A only on a qualifying `false → true` transition; debounce rapid toggles.
2. **Multiple PRs on the same exercise in one session**: If set 2 beats `BEST` and set 3 beats set 2, Track A fires cleanly for the new peak on set 3; Track B displays each distinct PR cleanly without duplicate rows for the same superseded set.
3. **Cold-start baseline (`0` prior sessions)**: Confirm whether the very first logged set ever performed on an exercise counts as a silent baseline or fires PR celebration (confirmed in §8: silent baseline default; finalize edge-case tests in `04-workout-logging`).
4. **Unit-switch invariance (`FR-DAT-002`)**: Evaluate PRs exclusively against canonical `weightKg` so toggling `kg ↔ lb` never triggers phantom PR animations.
5. **Lifecycle cleanup**: Cancel active worklets, timers, and Skia canvas/shader frame loops on unmount, modal close, or app backgrounding; zero JS-thread leaks.
6. **Test coverage**: Unit tests for PR detection thresholds; Component tests verifying standard, `Reduce Motion` static, Expo Web (`.web.tsx`), and Expo Go absent-native-Skia fallback rendering + `testID`/`accessibilityLiveRegion` + mocked Skia/haptics in CI; manual/profiling `>= 60fps` check on mid-tier Android/iOS; CI build-size check confirming `<= 150 MB` (`NFR-PERF-005`).

---

## 8. Product Owner Sign-Off Checklist

All items completed on **`2027-01-01`**. `DES-002` is **`APPROVED — Option B / Sub-variant B2 (@shopify/react-native-skia)`** *(Trophy Stamp + Particle/Confetti Micro-Burst; implementation pending under `04-workout-logging`)*:

- [x] **Track A Selection (In-Session PR Hit, `FR-LOG-002`)**: **`Option B / Sub-variant B2`** — Trophy Stamp + Particle/Confetti Micro-Burst (`@shopify/react-native-skia` hardware-accelerated GPU particles, `<= 24` particles; strict B1 palette; `.web.tsx` & Expo Go Reanimated/SVG fallback).
- [x] **Track B Selection (Completion Summary Showcase, `FR-LOG-005`)**: **`Option B / Sub-variant B2`** — Trophy Stamp + Particle/Confetti Micro-Burst (`@shopify/react-native-skia` hardware-accelerated GPU particles, `<= 60` particles; strict B1 palette; `.web.tsx` & Expo Go Reanimated/SVG fallback).
- [x] **Cold-Start Baseline Rule**: Silent `BEST` baseline on the first-ever logged session of an exercise *(recommended default — avoids false PR spam on Day 1)*.
- [x] **Haptic Policy**: Confirmed `expo-haptics` mapping in §5 (multi-PR crescendo capped at `<= 3` pulses total, `< 300 ms`; follows OS haptics with silent no-op when disabled/unsupported/in CI).
- [x] **B1 Restraint Confirmation**: Confirmed **zero** neon/rainbow/gold confetti; particles strictly use **Surgical Emerald** (`#22C55E` Dark / `#147538` Light via `accent.primary`) + silver/white monochrome (`text.primary`/`text.muted`) within `accentBudget <= 10%`.
- [x] **Accessibility, `Reduce Motion` & Platform Fallback Sign-Off**: Confirmed OS `Reduce Motion` static fallback (§6), Expo Web (`.web.tsx`) and Expo Go absent-native-Skia Reanimated/SVG fallbacks, deduplicated `accessibilityLiveRegion="polite"` / `AccessibilityInfo.announceForAccessibility(...)` copy, and `150%` Dynamic Type wrapping.
- [x] **Install-Size & Frame-Rate Approval**: Confirmed `@shopify/react-native-skia` (`0 KB` external JSON assets, `~3–6 MB` native runtime delta) stays inside `NFR-PERF-005 <= 150 MB` and `>= 60fps` hardware-accelerated GPU / UI-thread budget (`NFR-PERF-004`), per PO directive (`"Prefer skia. Lets use hardware acceleration where possible."`).
- [x] **Spec Unblock**: Design decision `OD-08` locked to **`Option B / Sub-variant B2 (@shopify/react-native-skia)`** (`2027-01-01`); **implementation remains pending under `04-workout-logging`** (`docs/BRD.md` and `docs/architecture/ADR-001-platform-navigation-storage-backend-seam.md` §2.7 synced; `@shopify/react-native-skia` package install & `specs/04-workout-logging/` code pending).

| Sign-Off Field | Value |
| --- | --- |
| **Status** | `APPROVED` *(implementation pending under `04-workout-logging`)* |
| **Approved Track A** | `Option B / Sub-variant B2 — Trophy Stamp + Particle/Confetti Micro-Burst (@shopify/react-native-skia, <= 24 particles, strict B1 palette, .web.tsx/Expo Go fallback)` |
| **Approved Track B** | `Option B / Sub-variant B2 — Trophy Stamp + Particle/Confetti Micro-Burst (@shopify/react-native-skia, <= 60 particles, strict B1 palette, .web.tsx/Expo Go fallback)` |
| **Approved Runtime** | `Sub-variant B2 — @shopify/react-native-skia (~3–6 MB native delta, 0 KB JSON; PO: "Prefer skia. Lets use hardware acceleration where possible.")` |
| **Decision Date** | `2027-01-01` |
| **Approver** | `Product Owner` |
