# Workspace Directives

<!-- Workaround: temporary rule until Google rolls out a fix for Antigravity (agy) model routing issues. -->
## `CreateConversation` Model Selection

- Never pass `"model": "pro"` in `CreateConversation`.
- Always pass an explicit standalone model ID as the `model` field value instead.

## UI Design System & Theme Kit (`DES-001`)

- Before creating, editing, or reviewing any UI screen, component, or theme code, read [`docs/design/design-spec.md`](docs/design/design-spec.md), load values from [`docs/design/tokens.json`](docs/design/tokens.json), and align layouts with approved static mocks in `docs/design/mocks/`.
- Never hardcode raw hex color values inside UI components; reference typed theme tokens derived from `docs/design/tokens.json`.
- Enforce the **B1 — Stealth + Surgical Emerald** **95/5 Monochrome Rule** (`<= 10%` chromatic coverage): keep neutral chrome, headers, Volume/Sets/Sessions stats, set-row backgrounds (checkbox-only highlight), and secondary controls monochrome; keep primary pill CTAs (`Start`, `Start Workout`, `Accept`, `PAUSE`, `Save`, `Done`, `+ New`) stark white/black (Dark) or obsidian/white (Light); keep `Shuffle` / `Shuffle Again` pills dark/surface fill with emerald borders (never solid green fills); reserve Surgical Emerald (`#22C55E` Dark / `#147538` Light) strictly for `progressFill`, `setCheckmark`, `dynamicismMetric` (`>= 50`), `shuffleSwappedMarker`, `shuffleButtonBorder`, `lockedExerciseIcon`, `prHighlight` (animations tracked in `DES-002`), and `exerciseMuscleHighlight` (`<g id="primary-muscle-highlight">` on bundled `512×512` exercise SVGs, primary muscles only, `DES-004`); reserve Caution Orange (`status.caution`: `#F97316` Dark / `#B9430B` Light) strictly for Dynamicism `< 50`; reserve Destructive Red (`status.destructive`: `#EF4444` Dark / `#C81E1E` Light) strictly for delete confirmations and struck-off replaced exercise names in Shuffle Diff Preview.
- Maintain WCAG 2.1 AA contrast across Dark (default) and Light themes (`NFR-A11Y-002`), Dynamic Type up to `150%` (`NFR-A11Y-004`), and `>= 44×44 pt` (iOS) / `>= 48×48 dp` (Android) primary touch targets (`NFR-A11Y-001`).

