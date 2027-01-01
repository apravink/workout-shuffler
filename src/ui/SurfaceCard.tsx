import React, { type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '../theme';

export interface SurfaceCardProps {
  readonly children: ReactNode;
  readonly elevated?: boolean;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

export function SurfaceCard({ children, elevated = false, style, testID }: SurfaceCardProps) {
  const { theme } = useTheme();
  const { colors, spacing, radius, borderWidth } = theme;

  return (
    <View
      testID={testID}
      style={[
        {
          backgroundColor: elevated ? colors.bg.surfaceElevated : colors.bg.surface,
          borderColor: colors.border.hairline,
          borderWidth: borderWidth.hairline,
          borderRadius: radius.card,
          padding: spacing.layout.cardPadding,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
