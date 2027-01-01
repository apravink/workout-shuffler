import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../theme';

export interface MetricReadoutProps {
  readonly label: string;
  readonly value: string;
  readonly valueColor?: string;
  readonly size?: 'hero' | 'compact';
  readonly testID?: string;
}

export function MetricReadout({
  label,
  value,
  valueColor,
  size = 'compact',
  testID,
}: MetricReadoutProps) {
  const { theme } = useTheme();
  const { colors, typography, spacing, accessibility } = theme;

  const valueToken = size === 'hero' ? typography.scale.heroMetric : typography.scale.tableValue;
  const microLabel = typography.scale.microLabel;

  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      testID={testID}
      style={[styles.container, { gap: spacing.xs }]}
    >
      <Text
        maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
        testID={testID ? `${testID}-label` : undefined}
        style={{
          color: colors.text.muted,
          fontSize: microLabel.fontSize,
          fontWeight: microLabel.fontWeight,
          lineHeight: microLabel.lineHeight,
          letterSpacing: microLabel.letterSpacing,
          textTransform: microLabel.textTransform,
        }}
      >
        {label}
      </Text>
      <Text
        maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
        testID={testID ? `${testID}-value` : undefined}
        style={{
          color: valueColor ?? colors.text.primary,
          fontSize: valueToken.fontSize,
          fontWeight: valueToken.fontWeight,
          lineHeight: valueToken.lineHeight,
          letterSpacing: valueToken.letterSpacing,
          fontVariant: ['tabular-nums'],
        }}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'column',
  },
});
