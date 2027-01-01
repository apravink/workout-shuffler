# Maestro Native E2E Flows

End-to-end flows for Workout Shuffler (`appId: com.workoutshuffler.app`) using [Maestro](https://maestro.mobile.dev/). Selectors reference verbatim `testID` values from the app screens under `app/`.

## Suite Overview

Flows run sequentially in filename order and share persistent SQLite state after Flow 01 clears app state:

| Flow                               | Coverage                                                                                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `01-onboarding-and-template.yaml`  | Clears state, completes onboarding (`LB` + medical disclaimer), filters starter templates, creates `Novice 5x5 — Day A` (`tpl-r01-a`).                        |
| `02-routine-edit-and-shuffle.yaml` | Renames the routine, locks slot 0, increments sets, adds `Barbell Curl`, saves, previews Shuffle (`Adventurous` + `Shuffle Again`), accepts back to Routines. |
| `03-active-workout-and-pr.yaml`    | Logs Session 1 (`100 lb x 5`, silent cold-start baseline, rest/pause controls), then logs Session 2 (`135 lb x 5`) verifying PR badge and spotlight.          |
| `04-history-and-backup.yaml`       | Opens latest session in History, edits/saves reps, tests delete cancel and confirm, verifies Export JSON modal, Import dry-run error, and credits.            |

Note: full valid JSON backup round-trip, merge, and destructive replace rollback semantics are verified deterministically by Vitest in `src/domain/__tests__/backup.test.ts` and `src/data/__tests__/backupService.test.ts` rather than pasting large multi-line JSON through simulator keyboards.

## Prerequisites

1. Install Maestro CLI (macOS or Linux with Java 17+):

   ```bash
   brew install mobile-dev-inc/tap/maestro
   ```

   Or follow the official installer instructions in the Maestro documentation.

2. Build and install a native Workout Shuffler binary with `com.workoutshuffler.app`:

   - **iOS Simulator (macOS + Xcode):**

     ```bash
     npx expo prebuild --platform ios
     npx expo run:ios
     ```

   - **Android Emulator (Android Studio / SDK):**

     ```bash
     npx expo prebuild --platform android
     npx expo run:android
     ```

## Running Locally

Start a simulator or emulator with `com.workoutshuffler.app` installed, then run the full suite:

```bash
maestro test e2e/maestro/
```

To run an individual flow (ensure prerequisite state exists if running `02`–`04` alone):

```bash
maestro test e2e/maestro/01-onboarding-and-template.yaml
```

## Running in CI (macOS / Android)

- **macOS runner (iOS Simulator):** boot an iPhone Simulator (`xcrun simctl boot "iPhone 16"`), build/install the Release or Debug `.app` simulator bundle (`xcrun simctl install booted path/to/WorkoutShuffler.app`), and execute:

  ```bash
  maestro test e2e/maestro/ --format junit --output maestro-ios-report.xml
  ```

- **Ubuntu runner with KVM (Android Emulator):** boot an API 34+ emulator, install the APK (`adb install -r path/to/app.apk`), wait for `sys.boot_completed`, and execute:

  ```bash
  maestro test e2e/maestro/ --format junit --output maestro-android-report.xml
  ```

## Maintenance Notes

- Keep `appId: com.workoutshuffler.app` aligned with `app.json` (`expo.ios.bundleIdentifier` and `expo.android.package`).
- Prefer `id` selectors over free-text matchers; when a parent container sets `accessible={true}` with an `accessibilityLabel` (such as `dashboard-metric-sessions` or `summary-metric-duration`), assert the parent `testID` rather than child text nodes so iOS XCTest and Android UIAutomator stay aligned.
- Use `extendedWaitUntil` around cold-start SQLite seeding, shuffle generation, and workout completion transitions.
