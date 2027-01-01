import { Platform } from 'react-native';

type HapticsModule = typeof import('expo-haptics');

const CRESCENDO_HEAVY_DELAY_MS = 110;
const CRESCENDO_SUCCESS_DELAY_MS = 240;
const ANDROID_SECOND_PULSE_DELAY_MS = 140;

let cachedModulePromise: Promise<HapticsModule | null> | null = null;
const pendingTimers = new Set<ReturnType<typeof setTimeout>>();

function isNativeHapticsPlatform(): boolean {
  return Platform?.OS === 'ios' || Platform?.OS === 'android';
}

function loadHaptics(): Promise<HapticsModule | null> {
  if (!isNativeHapticsPlatform()) {
    return Promise.resolve(null);
  }
  if (cachedModulePromise === null) {
    cachedModulePromise = import('expo-haptics').catch(() => null);
  }
  return cachedModulePromise;
}

function runSafely(task: (haptics: HapticsModule) => Promise<void> | void): void {
  if (!isNativeHapticsPlatform()) {
    return;
  }
  void loadHaptics()
    .then((haptics) => {
      if (!haptics) {
        return;
      }
      return Promise.resolve(task(haptics)).catch(() => undefined);
    })
    .catch(() => undefined);
}

function schedulePulse(delayMs: number, task: (haptics: HapticsModule) => Promise<void>): void {
  const timer = setTimeout(() => {
    pendingTimers.delete(timer);
    runSafely(task);
  }, delayMs);
  pendingTimers.add(timer);
}

/**
 * Cancels any queued crescendo haptic pulses (e.g., on screen unmount or backgrounding).
 */
export function cancelPendingHaptics(): void {
  for (const timer of pendingTimers) {
    clearTimeout(timer);
  }
  pendingTimers.clear();
}

/**
 * Crisp light impact feedback for standard (non-PR) set check-offs.
 * Silently no-ops on Web, Node/CI, or unsupported hardware.
 */
export function triggerSetCheckHaptic(): void {
  runSafely((haptics) => haptics.impactAsync(haptics.ImpactFeedbackStyle.Light));
}

/**
 * Tactile medium impact feedback when starting a drag-to-reorder gesture.
 * Silently no-ops on Web, Node/CI, or unsupported hardware.
 */
export function triggerDragStartHaptic(): void {
  runSafely((haptics) => haptics.impactAsync(haptics.ImpactFeedbackStyle.Medium));
}

/**
 * Success notification feedback for a Track A in-session PR hit.
 * Silently no-ops on Web, Node/CI, or unsupported hardware.
 */
export function triggerPrHitHaptic(): void {
  runSafely((haptics) => haptics.notificationAsync(haptics.NotificationFeedbackType.Success));
}

/**
 * Track B completion summary PR haptic feedback (`<= 3`-pulse crescendo, `< 300 ms`).
 * - 0 PRs: no-op
 * - 1-2 PRs: single `Notification(Success)`
 * - 3+ PRs (iOS): `Impact(Medium)` (0 ms) -> `Impact(Heavy)` (110 ms) -> `Notification(Success)` (240 ms)
 * - 3+ PRs (Android): distinct 2-pulse ceiling `Impact(Medium)` (0 ms) -> `Notification(Success)` (140 ms)
 */
export function triggerSummaryPrHaptic(prCount: number): void {
  if (!Number.isFinite(prCount) || prCount <= 0 || !isNativeHapticsPlatform()) {
    return;
  }

  cancelPendingHaptics();

  if (prCount < 3) {
    runSafely((haptics) => haptics.notificationAsync(haptics.NotificationFeedbackType.Success));
    return;
  }

  runSafely((haptics) => haptics.impactAsync(haptics.ImpactFeedbackStyle.Medium));

  if (Platform.OS === 'ios') {
    schedulePulse(CRESCENDO_HEAVY_DELAY_MS, (haptics) =>
      haptics.impactAsync(haptics.ImpactFeedbackStyle.Heavy),
    );
    schedulePulse(CRESCENDO_SUCCESS_DELAY_MS, (haptics) =>
      haptics.notificationAsync(haptics.NotificationFeedbackType.Success),
    );
    return;
  }

  schedulePulse(ANDROID_SECOND_PULSE_DELAY_MS, (haptics) =>
    haptics.notificationAsync(haptics.NotificationFeedbackType.Success),
  );
}
