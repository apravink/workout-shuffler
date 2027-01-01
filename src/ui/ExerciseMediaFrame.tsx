import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View, type Insets } from 'react-native';
import { Rect, Svg, SvgXml } from 'react-native-svg';

import { getSvgFrameXml, resolveSvgFrameColors } from '../data/svgFrames';
import type { MediaFrame } from '../domain/types';
import { getTheme, type ThemeMode } from '../theme';

const DEFAULT_SIZE = 48;
const DEFAULT_FRAME_INTERVAL_MS = 850;
const DEFAULT_TEST_ID = 'exercise-media-frame';

export interface ExerciseMediaFrameProps {
  readonly frames: readonly MediaFrame[];
  readonly exerciseName: string;
  readonly size?: number;
  readonly autoPlay?: boolean;
  readonly frameIntervalMs?: number;
  readonly showFrameDots?: boolean;
  readonly highlightPrimaryMuscle?: boolean;
  readonly reducedMotion?: boolean;
  readonly themeMode?: ThemeMode;
  readonly testID?: string;
  readonly interactive?: boolean;
}

interface FrameCursor {
  readonly key: string;
  readonly index: number;
}

function ExerciseMediaFrameInner({
  frames,
  exerciseName,
  size = DEFAULT_SIZE,
  autoPlay = true,
  frameIntervalMs = DEFAULT_FRAME_INTERVAL_MS,
  showFrameDots = false,
  highlightPrimaryMuscle = true,
  reducedMotion,
  themeMode = 'dark',
  testID = DEFAULT_TEST_ID,
  interactive = true,
}: ExerciseMediaFrameProps) {
  const theme = getTheme(themeMode);
  const { colors, radius, borderWidth, accessibility } = theme;

  const sortedFrames = useMemo(
    () => [...frames].sort((a, b) => a.frameIndex - b.frameIndex),
    [frames],
  );
  const frameCount = sortedFrames.length;
  const framesKey = useMemo(
    () => sortedFrames.map((frame) => `${frame.frameIndex}:${frame.uri}`).join('|'),
    [sortedFrames],
  );

  const [cursor, setCursor] = useState<FrameCursor>({ key: framesKey, index: 0 });
  const [osReduceMotion, setOsReduceMotion] = useState(false);

  const hasExplicitReducedMotion = typeof reducedMotion === 'boolean';
  const effectiveReduceMotion = hasExplicitReducedMotion ? reducedMotion : osReduceMotion;

  useEffect(() => {
    if (hasExplicitReducedMotion) {
      if (reducedMotion) {
        setCursor((prev) => ({ key: prev.key, index: 0 }));
      }
      return undefined;
    }

    let isMounted = true;

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (!isMounted) {
          return;
        }
        setOsReduceMotion(enabled);
        if (enabled) {
          setCursor((prev) => ({ key: prev.key, index: 0 }));
        }
      })
      .catch(() => {
        // Ignore unavailable native accessibility query in non-native environments.
      });

    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      if (!isMounted) {
        return;
      }
      setOsReduceMotion(enabled);
      if (enabled) {
        setCursor((prev) => ({ key: prev.key, index: 0 }));
      }
    });

    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, [hasExplicitReducedMotion, reducedMotion]);

  const canAdvance = frameCount > 1;
  const shouldAutoCycle = autoPlay && !effectiveReduceMotion && canAdvance && frameIntervalMs > 0;

  useEffect(() => {
    if (!shouldAutoCycle) {
      return undefined;
    }

    const timer = setInterval(() => {
      setCursor((prev) => {
        const baseIndex = prev.key === framesKey ? prev.index : 0;
        return {
          key: framesKey,
          index: (baseIndex + 1) % frameCount,
        };
      });
    }, frameIntervalMs);

    return () => {
      clearInterval(timer);
    };
  }, [shouldAutoCycle, frameIntervalMs, frameCount, framesKey]);

  const activeIndex = cursor.key === framesKey && frameCount > 0 ? cursor.index % frameCount : 0;
  const currentFrame = frameCount > 0 ? sortedFrames[activeIndex] : undefined;

  const handleAdvance = useCallback(() => {
    if (!canAdvance) {
      return;
    }
    setCursor((prev) => {
      const baseIndex = prev.key === framesKey ? prev.index : 0;
      return {
        key: framesKey,
        index: (baseIndex + 1) % frameCount,
      };
    });
  }, [canAdvance, frameCount, framesKey]);

  const silhouetteColor = colors.text.primary;
  const muscleAccentColor = highlightPrimaryMuscle ? colors.accent.primary : silhouetteColor;

  const rawXml = currentFrame ? getSvgFrameXml(currentFrame.uri) : null;
  const themedXml = useMemo(() => {
    if (!rawXml) {
      return null;
    }
    return resolveSvgFrameColors(rawXml, silhouetteColor, muscleAccentColor);
  }, [rawXml, silhouetteColor, muscleAccentColor]);

  const minDotContainerSize = accessibility.minTouchTargetDp;
  const shouldRenderDots = showFrameDots && canAdvance && size >= minDotContainerSize;

  const innerSize = Math.max(0, size - borderWidth.hairline * 2);
  const horizontalPad = Math.max(2, Math.round(size * 0.04));
  const dotSize = Math.max(3, Math.min(6, Math.round(size * 0.065)));
  const dotGap = dotSize;
  const dotBottomPadding = size >= 96 ? 4 : 2;
  const dotReserve = shouldRenderDots ? dotSize + dotBottomPadding + 1 : 0;
  const svgSize = Math.max(
    0,
    Math.min(innerSize - horizontalPad * 2, innerSize - horizontalPad - dotReserve),
  );
  const placeholderSize = Math.max(12, Math.min(Math.round(svgSize * 0.65), 72));

  const minTouchTarget = Math.max(accessibility.minTouchTargetPt, accessibility.minTouchTargetDp);
  const hitSlop: Insets | undefined =
    canAdvance && interactive && size < minTouchTarget
      ? {
          top: Math.ceil((minTouchTarget - size) / 2),
          bottom: Math.ceil((minTouchTarget - size) / 2),
          left: Math.ceil((minTouchTarget - size) / 2),
          right: Math.ceil((minTouchTarget - size) / 2),
        }
      : undefined;

  const accessibilityLabel =
    themedXml === null
      ? `${exerciseName}, illustration unavailable`
      : `${exerciseName}, frame ${activeIndex + 1} of ${frameCount}`;

  const containerStyle = [
    styles.container,
    {
      width: size,
      height: size,
      aspectRatio: 1,
      backgroundColor: colors.bg.surfaceElevated,
      borderColor: colors.border.hairline,
      borderWidth: borderWidth.hairline,
      borderRadius: radius.sm,
    },
  ];

  const content = (
    <>
      <View accessible={false} style={styles.artworkSlot}>
        {themedXml !== null ? (
          <SvgXml
            xml={themedXml}
            width={svgSize}
            height={svgSize}
            color={silhouetteColor}
            accessible={false}
          />
        ) : (
          <Svg
            width={placeholderSize}
            height={placeholderSize}
            viewBox="0 0 24 24"
            accessible={false}
          >
            <Rect x={2} y={7} width={3} height={10} rx={1} fill={colors.icon.muted} />
            <Rect x={5.5} y={5} width={3} height={14} rx={1} fill={colors.icon.muted} />
            <Rect x={8.5} y={10.75} width={7} height={2.5} rx={1} fill={colors.icon.muted} />
            <Rect x={15.5} y={5} width={3} height={14} rx={1} fill={colors.icon.muted} />
            <Rect x={19} y={7} width={3} height={10} rx={1} fill={colors.icon.muted} />
          </Svg>
        )}
      </View>

      {shouldRenderDots ? (
        <View
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[styles.dotsRow, { gap: dotGap, paddingBottom: dotBottomPadding }]}
          testID={`${testID}-dots`}
        >
          {sortedFrames.map((frame, index) => (
            <View
              key={`${frame.frameIndex}:${frame.uri}`}
              style={{
                width: dotSize,
                height: dotSize,
                borderRadius: radius.pill,
                backgroundColor: index === activeIndex ? colors.text.primary : colors.icon.muted,
              }}
            />
          ))}
        </View>
      ) : null}
    </>
  );

  if (canAdvance && interactive) {
    return (
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint="Tap to view next movement frame"
        hitSlop={hitSlop}
        onPress={handleAdvance}
        style={containerStyle}
        testID={testID}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={containerStyle}
      testID={testID}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  artworkSlot: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export const ExerciseMediaFrame = React.memo(ExerciseMediaFrameInner);
ExerciseMediaFrame.displayName = 'ExerciseMediaFrame';
