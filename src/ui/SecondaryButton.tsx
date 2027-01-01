import React from 'react';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '../theme';

export interface SecondaryButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly variant?: 'default' | 'destructive';
  readonly disabled?: boolean;
  readonly testID?: string;
  readonly accessibilityLabel?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly fullWidth?: boolean;
}

export function SecondaryButton({
  label,
  onPress,
  variant = 'default',
  disabled = false,
  testID,
  accessibilityLabel,
  style,
  fullWidth = false,
}: SecondaryButtonProps) {
  const { theme } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;

  const isDestructive = variant === 'destructive';
  const borderColor = isDestructive ? colors.status.destructive : colors.border.strong;
  const labelColor = isDestructive ? colors.status.destructive : colors.text.primary;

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
          backgroundColor: pressed && !disabled ? colors.bg.surfaceElevated : colors.bg.surface,
          borderColor,
          borderWidth: borderWidth.hairline,
          borderRadius: radius.pill,
          minHeight: accessibility.minTouchTargetDp,
          minWidth: accessibility.minTouchTargetDp,
          paddingHorizontal: spacing.xl,
          paddingVertical: spacing.md,
          opacity: disabled ? 0.4 : 1,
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
            color: labelColor,
            fontSize: typography.scale.body.fontSize,
            fontWeight: typography.scale.body.fontWeight,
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
    textAlign: 'center',
  },
});
