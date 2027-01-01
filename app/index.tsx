import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getTheme } from '../src/theme';

const theme = getTheme('dark');

export default function IndexScreen() {
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  return (
    <SafeAreaView style={styles.screen} testID="home-screen">
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.bg.surface,
            borderColor: colors.border.hairline,
            borderRadius: radius.card,
            borderWidth: borderWidth.hairline,
            padding: spacing.layout.cardPadding,
            gap: spacing.sm,
          },
        ]}
      >
        <Text
          accessibilityRole="text"
          maxFontSizeMultiplier={maxFontScale}
          style={{
            color: colors.text.muted,
            fontSize: typography.scale.microLabel.fontSize,
            fontWeight: typography.scale.microLabel.fontWeight,
            lineHeight: typography.scale.microLabel.lineHeight,
            letterSpacing: typography.scale.microLabel.letterSpacing,
            textTransform: typography.scale.microLabel.textTransform,
          }}
        >
          Foundation Shell
        </Text>
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={maxFontScale}
          style={{
            color: colors.text.primary,
            fontSize: typography.scale.screenTitle.fontSize,
            fontWeight: typography.scale.screenTitle.fontWeight,
            lineHeight: typography.scale.screenTitle.lineHeight,
            letterSpacing: typography.scale.screenTitle.letterSpacing,
          }}
        >
          Workout Shuffler
        </Text>
        <Text
          accessibilityRole="text"
          maxFontSizeMultiplier={maxFontScale}
          style={{
            color: colors.text.secondary,
            fontSize: typography.scale.body.fontSize,
            fontWeight: typography.scale.body.fontWeight,
            lineHeight: typography.scale.body.lineHeight,
            letterSpacing: typography.scale.body.letterSpacing,
          }}
        >
          Offline-first strength tracking and deterministic whole-workout shuffling.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg.canvas,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.layout.screenGutter,
  },
  card: {
    width: '100%',
  },
});
