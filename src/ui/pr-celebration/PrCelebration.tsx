import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../theme';
import { PrBurstCanvas } from './PrBurstCanvas';
import { PR_TRACK_CONFIG, type PrCelebrationProps } from './types';

const DEFAULT_BADGE_LABEL = '★ PR';

export function PrCelebration({
  track,
  triggerKey,
  announcement,
  badgeLabel = DEFAULT_BADGE_LABEL,
  width,
  height,
  reducedMotion,
  replayOnPress,
  accessibilityLabel,
  testID,
}: PrCelebrationProps) {
  const { theme } = useTheme();
  const { colors, radius, spacing, borderWidth, typography, accessibility } = theme;

  const isSummary = track === 'summary';
  const config = PR_TRACK_CONFIG[track];
  const resolvedWidth = width ?? config.defaultWidth;
  const resolvedHeight = height ?? config.defaultHeight;
  const resolvedTestId =
    testID ?? (isSummary ? 'pr-celebration-summary' : 'pr-celebration-in-session');
  const canReplay = replayOnPress ?? isSummary;

  const [osReduceMotion, setOsReduceMotion] = useState(false);
  const [replayCount, setReplayCount] = useState(0);
  const lastAnnouncedKeyRef = useRef<string | number | null>(null);

  const hasExplicitReducedMotion = typeof reducedMotion === 'boolean';
  const effectiveReduceMotion = hasExplicitReducedMotion ? reducedMotion : osReduceMotion;

  useEffect(() => {
    if (hasExplicitReducedMotion) {
      return undefined;
    }

    let isMounted = true;

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (isMounted) {
          setOsReduceMotion(enabled);
        }
      })
      .catch(() => {
        // Ignore unavailable native accessibility query in non-native environments.
      });

    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      if (isMounted) {
        setOsReduceMotion(enabled);
      }
    });

    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, [hasExplicitReducedMotion]);

  useEffect(() => {
    if (!announcement || lastAnnouncedKeyRef.current === triggerKey) {
      return;
    }
    lastAnnouncedKeyRef.current = triggerKey;
    if (Platform.OS !== 'android') {
      try {
        AccessibilityInfo.announceForAccessibility(announcement);
      } catch {
        // Ignore unavailable announce API in non-native environments.
      }
    }
  }, [announcement, triggerKey]);

  const handleReplay = useCallback(() => {
    if (!canReplay || effectiveReduceMotion) {
      return;
    }
    setReplayCount((count) => count + 1);
  }, [canReplay, effectiveReduceMotion]);

  const effectiveTriggerKey = `${String(triggerKey)}:${replayCount}`;
  const minTarget = Math.max(accessibility.minTouchTargetPt, accessibility.minTouchTargetDp);
  const fallbackLabel = isSummary ? 'Personal record trophy' : 'Personal record';
  const resolvedLabel = accessibilityLabel ?? announcement ?? fallbackLabel;

  const liveAnnouncementNode =
    Platform.OS === 'android' && announcement ? (
      <Text
        accessibilityLiveRegion="polite"
        style={styles.srOnly}
        testID={`${resolvedTestId}-announcement`}
      >
        {announcement}
      </Text>
    ) : null;

  if (!isSummary) {
    return (
      <View
        accessible
        accessibilityRole="text"
        accessibilityLabel={resolvedLabel}
        style={styles.inlineContainer}
        testID={resolvedTestId}
      >
        <View
          pointerEvents="none"
          style={[styles.inlineBurstLayer, { width: resolvedWidth, height: resolvedHeight }]}
        >
          <PrBurstCanvas
            track="in-session"
            width={resolvedWidth}
            height={resolvedHeight}
            triggerKey={effectiveTriggerKey}
            reducedMotion={effectiveReduceMotion}
            accentColor={colors.accent.primary}
            primaryColor={colors.text.primary}
            mutedColor={colors.text.muted}
            testID={`${resolvedTestId}-canvas`}
          />
        </View>

        <View
          style={[
            styles.badgePill,
            {
              backgroundColor: colors.accent.subtleBg,
              borderColor: colors.accent.primary,
              borderWidth: borderWidth.hairline,
              borderRadius: radius.pill,
              paddingHorizontal: spacing.sm,
              paddingVertical: spacing.xs / 2,
            },
          ]}
          testID={`${resolvedTestId}-badge`}
        >
          <Text
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            style={{
              color: colors.accent.primary,
              fontSize: typography.scale.microLabel.fontSize,
              fontWeight: typography.scale.microLabel.fontWeight,
              lineHeight: typography.scale.microLabel.lineHeight,
              letterSpacing: typography.scale.microLabel.letterSpacing,
              textTransform: typography.scale.microLabel.textTransform,
            }}
          >
            {badgeLabel}
          </Text>
        </View>

        {liveAnnouncementNode}
      </View>
    );
  }

  const canvasNode = (
    <PrBurstCanvas
      track="summary"
      width={resolvedWidth}
      height={resolvedHeight}
      triggerKey={effectiveTriggerKey}
      reducedMotion={effectiveReduceMotion}
      accentColor={colors.accent.primary}
      primaryColor={colors.text.primary}
      mutedColor={colors.text.muted}
      testID={`${resolvedTestId}-canvas`}
    />
  );

  if (canReplay && !effectiveReduceMotion) {
    return (
      <View style={styles.summaryContainer}>
        <Pressable
          accessible
          accessibilityRole="button"
          accessibilityLabel={resolvedLabel}
          accessibilityHint="Tap to replay personal record celebration"
          onPress={handleReplay}
          style={[styles.summaryPressTarget, { minWidth: minTarget, minHeight: minTarget }]}
          testID={resolvedTestId}
        >
          {canvasNode}
        </Pressable>
        {liveAnnouncementNode}
      </View>
    );
  }

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={resolvedLabel}
      style={[styles.summaryContainer, { minWidth: minTarget, minHeight: minTarget }]}
      testID={resolvedTestId}
    >
      {canvasNode}
      {liveAnnouncementNode}
    </View>
  );
}

const styles = StyleSheet.create({
  inlineContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    overflow: 'visible',
  },
  inlineBurstLayer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.95,
  },
  badgePill: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryPressTarget: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  srOnly: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
});
