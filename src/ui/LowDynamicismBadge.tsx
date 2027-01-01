import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { getLowDynamicismBadgeCopy, type LowBandReason } from '../domain';
import { useTheme } from '../theme';

export interface LowDynamicismBadgeProps {
  readonly reason: LowBandReason;
  readonly onPress?: () => void;
  readonly testID?: string;
}

function MonochromeShuffleIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M16 3H21V8M4 20L21 3M21 16V21H16M15 15L21 21M4 4L9 9"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function MonochromeChevronIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M9 6L15 12L9 18"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Neutral monochrome B1 status pill for low-Dynamicism hints (FR-DYN-004).
 * Never uses destructive red or emerald fills.
 */
export function LowDynamicismBadge({ reason, onPress, testID }: LowDynamicismBadgeProps) {
  const { theme } = useTheme();
  const { colors, spacing, radius, borderWidth, accessibility } = theme;
  const copy = getLowDynamicismBadgeCopy(reason);
  const minHeight =
    Platform.OS === 'android' ? accessibility.minTouchTargetDp : accessibility.minTouchTargetPt;

  const content = (
    <>
      <MonochromeShuffleIcon color={colors.icon.default} />
      <Text
        maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
        style={[
          styles.label,
          {
            color: colors.text.secondary,
          },
        ]}
      >
        {copy}
      </Text>
      {onPress ? <MonochromeChevronIcon color={colors.icon.default} /> : null}
    </>
  );

  const containerStyle = [
    styles.pill,
    {
      backgroundColor: colors.bg.surfaceElevated,
      borderColor: colors.border.strong,
      borderWidth: borderWidth.hairline,
      borderRadius: radius.pill,
      minHeight,
      paddingHorizontal: spacing.md,
      gap: spacing.xs,
    },
  ];

  if (onPress) {
    return (
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={copy}
        onPress={onPress}
        testID={testID}
        style={({ pressed }) => [...containerStyle, pressed && styles.pressed]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={copy}
      testID={testID}
      style={containerStyle}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.78,
  },
});
