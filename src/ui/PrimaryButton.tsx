import React from 'react';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '../theme';

export interface PrimaryButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
  readonly testID?: string;
  readonly accessibilityLabel?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly fullWidth?: boolean;
}

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  testID,
  accessibilityLabel,
  style,
  fullWidth = false,
}: PrimaryButtonProps) {
  const { theme } = useTheme();
  const { colors, typography, spacing, radius, accessibility } = theme;

  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: colors.cta.primaryBg,
          borderRadius: radius.pill,
          minHeight: accessibility.minTouchTargetDp,
          minWidth: accessibility.minTouchTargetDp,
          paddingHorizontal: spacing.xl,
          paddingVertical: spacing.md,
          opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
        },
        fullWidth && styles.fullWidth,
        style,
      ]}
    >
      <Text
        maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
        style={[
          styles.label,
          {
            color: colors.cta.primaryText,
            fontSize: typography.scale.body.fontSize,
            lineHeight: typography.scale.body.lineHeight,
            letterSpacing: typography.scale.body.letterSpacing,
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullWidth: {
    width: '100%',
  },
  label: {
    fontWeight: '600',
    textAlign: 'center',
  },
});
