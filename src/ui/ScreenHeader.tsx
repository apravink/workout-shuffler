import React, { type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../theme';

export interface ScreenHeaderProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly left?: ReactNode;
  readonly right?: ReactNode;
  readonly testID?: string;
}

export function ScreenHeader({ title, subtitle, left, right, testID }: ScreenHeaderProps) {
  const { theme } = useTheme();
  const { colors, typography, spacing, accessibility } = theme;

  const titleToken = typography.scale.screenTitle;
  const bodyToken = typography.scale.body;

  return (
    <View
      testID={testID}
      style={[
        styles.container,
        {
          gap: spacing.md,
          paddingVertical: spacing.sm,
        },
      ]}
    >
      {left ? <View style={styles.sideSlot}>{left}</View> : null}
      <View style={[styles.titleBlock, { gap: spacing.xs }]}>
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
          testID={testID ? `${testID}-title` : undefined}
          style={{
            color: colors.text.primary,
            fontSize: titleToken.fontSize,
            fontWeight: titleToken.fontWeight,
            lineHeight: titleToken.lineHeight,
            letterSpacing: titleToken.letterSpacing,
          }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            testID={testID ? `${testID}-subtitle` : undefined}
            style={{
              color: colors.text.secondary,
              fontSize: bodyToken.fontSize,
              fontWeight: bodyToken.fontWeight,
              lineHeight: bodyToken.lineHeight,
              letterSpacing: bodyToken.letterSpacing,
            }}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.sideSlot}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
  },
  sideSlot: {
    flexShrink: 0,
  },
});
