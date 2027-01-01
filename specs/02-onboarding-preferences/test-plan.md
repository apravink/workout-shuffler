# Test Plan: Onboarding, Preferences & App Shell (`02-onboarding-preferences`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec Reference** | [`spec.md`](spec.md) (`02-onboarding-preferences`) |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0` §8.3 Five-Layer Test Pyramid) |
| **ADR & Design Kit** | [`ADR-001`](../../docs/architecture/ADR-001-platform-navigation-storage-backend-seam.md) · [`docs/design/tokens.json`](../../docs/design/tokens.json) (`$schemaVersion: "1.2.0"`, `DES-001`) |
| **Covered Requirements** | `FR-PRF-001`, `NFR-SAFE-003`, `FR-DAT-002`, `NFR-REL-001`, `NFR-REL-002`, `NFR-A11Y-001`–`004`, `NFR-PLAT-004` |
| **Authoring Date** | `2027-01-01` |

**Guiding Principle (PO Lean-Test Rule)**: Focus strictly on **`8` high-signal behavioral, invariant, and integration tests** — zero constant/static-literal tests, zero duplicated `InMemory` vs. `Sqlite` suites (test real `node:sqlite` thoroughly plus `1` `InMemory` smoke test). Headless Node suites run in CI without emulators or network access.

---

## 2. Lean Test Matrix (`8` High-Signal Behavioral Tests)

| # | Test File | Layer | Behavioral / Invariant Check | Covered IDs |
| :---: | --- | --- | --- | --- |
| 1 | `src/data/__tests__/migrations.test.ts` | Layer 3 (`node:sqlite`) | **Migration `v0 → v2` and `v1 → v2` upgrade**: preserves pre-existing `user_preferences` rows (`unit_system`, `default_rest_seconds`, `default_shuffle_intensity`, `reference_bodyweight_grams`, `updated_at`), populates defaults (`onboarding_completed = 0`, `theme_mode = 'dark'`), and enforces `CHECK` constraints rejecting invalid values (`onboarding_completed = 2`, `theme_mode = 'system'`). *(Already implemented alongside `0002_onboarding_flag.ts`.)* | `NFR-REL-002` |
| 2 | `src/data/__tests__/preferencesRepository.test.ts` | Layer 3 (`node:sqlite`) | **Cold-start default read**: on a freshly migrated `v2` database with an empty `user_preferences` table, `getAppPreferences()` and `get()` resolve cleanly to valid default preferences without throwing or inserting stray rows. | `FR-PRF-001`, `NFR-PLAT-004` |
| 3 | `src/data/__tests__/preferencesRepository.test.ts` | Layer 3 (`node:sqlite`) | **Persistence round-trip & canonical gram storage**: `updateAppPreferences` persists `unitSystem`, `defaultRestSeconds`, `defaultShuffleIntensity`, `referenceBodyweightKg` (stored as integer `reference_bodyweight_grams`), `onboardingCompleted`, and `themeMode`; toggling `unitSystem` `'kg' ↔ 'lb'` leaves stored `reference_bodyweight_grams` unchanged. | `FR-DAT-002`, `NFR-PLAT-004` |
| 4 | `src/data/__tests__/preferencesRepository.test.ts` | Layer 3 (`node:sqlite`) | **Partial patch & invalid-input rejection**: patching one subset (e.g., `{ themeMode: 'light' }`) leaves untouched fields intact; `update(patch)` preserves `onboardingCompleted` and `themeMode`; invalid `defaultRestSeconds` or non-positive `referenceBodyweightKg` rejects without mutating persisted state. | `NFR-REL-002`, `NFR-PLAT-004` |
| 5 | `src/data/__tests__/preferencesRepository.test.ts` | Layer 1 Smoke | **`InMemoryPreferencesRepository` parity smoke**: single concise test confirming `getAppPreferences`, partial `updateAppPreferences`, and `get`/`update` projection match SQLite behavior for Expo Web fallback (no duplicated suite). | `NFR-PLAT-004`, `NFR-REL-001` |
| 6 | `src/store/__tests__/usePreferencesStore.test.ts` | Layer 1 | **Zustand repository mediation & rollback**: `hydrate(repo)` loads persisted prefs and sets `hydrated: true`; `completeOnboarding`, `setThemeMode`, and `setUnitSystem` delegate strictly to the injected repository and update state; rejected repository writes roll back optimistic state to the previous snapshot and rethrow. | `FR-PRF-001`, `NFR-PLAT-004` |
| 7 | `src/ui/__tests__/onboarding.test.tsx` | Layer 4 (RNTL*) | **Skippable `<= 2`-screen zero-login flow**: Step 1 renders `LB`/`KG` picker and top-right `Skip` with zero sign-in prompts; tapping `Skip` persists `onboardingCompleted: true` and routes to `/(tabs)` in `1` tap; stepping `Continue → Step 2` surfaces the `NFR-SAFE-003` non-medical disclaimer and `Get Started` persists the chosen unit + `onboardingCompleted: true`. | `FR-PRF-001`, `NFR-SAFE-003`, `NFR-A11Y-001`, `NFR-A11Y-003` |
| 8 | `src/ui/__tests__/settings.test.tsx` | Layer 4 (RNTL*) | **Settings controls, credits & scope hygiene**: changing unit, rest, shuffle intensity, optional bodyweight (blank falls back silently to `75.0 kg`), and Dark/Light mode calls store actions; renders `CC BY-SA 4.0` credits (`bryllim/workout-guide`, `everkinetic/data`) and `NFR-SAFE-003` disclaimer with **zero** `RepDB` credit and **zero** removed concepts (`EquipmentProfile`, injury exclusions, BYOK API keys, login wall). | `FR-PRF-001`, `FR-DAT-002`, `NFR-SAFE-003`, `DES-001` |

*\*RNTL runner note: Current `vitest.config.ts` executes `src/**/*.test.ts` in Node. Tests `#1`–`#6` execute directly in Node Vitest today; tests `#7`–`#8` run once `@testing-library/react-native` is configured for `.tsx` component tests (or verified via Expo Web / Maestro smoke in the interim).*

---

## 3. Existing CI Gates & Manual / Visual Smoke

Reused directly without creating duplicate test files:

- **`pnpm run ci`**: enforces `tsc --noEmit`, `eslint .` (`no-restricted-imports` + `workout-shuffler/no-raw-color-literals` across `app/`, `src/ui/`, `src/store/`, `src/data/`), `prettier --check .`, `vitest run`, `check:assets`, and `eval`.
- **Visual & Accessibility Spot-Check (`DES-001`, `NFR-A11Y-001`–`004`)**:
  - Dark (default) and Light modes render cleanly with stark monochrome primary pills, monochrome bottom tab bar (zero emerald tab icons), and `>= 48` touch targets.
  - Dynamic Type at `150%` wraps onboarding and Settings segmented pill groups without clipping CTAs or text.
  - Cold start with network disabled opens directly to Onboarding Step 1 (no sign-in prompt or error banner) and reaches `/(tabs)` in `<= 2` taps.

---

## 4. Exit Criteria

1. `pnpm run ci` exits `0` with zero lint warnings/errors, zero raw color literals outside `src/theme/`, and `0001_initial.ts` untouched.
2. Node headless tests `#1`–`#6` pass with zero skipped tests or duplicated `InMemory` suites; Layer 4 tests `#7`–`#8` land with RNTL or are explicitly tracked as pending runner setup.
3. Manual/Expo Web check confirms Dark/Light toggle, `Skip` in `1` tap, `NFR-SAFE-003` disclaimers in Onboarding + Settings, `CC BY-SA 4.0` credits with **zero** `RepDB` credit, and **zero** removed `BRD-001 v1.4.0` concepts.
