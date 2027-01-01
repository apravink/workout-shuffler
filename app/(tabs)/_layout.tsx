import { Tabs } from 'expo-router';
import React from 'react';
import { Text, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { useActiveWorkoutStore } from '../../src/store';
import { useTheme } from '../../src/theme';

const ICON_SIZE = 22;

function DashboardTabIcon({
  color,
  focused,
}: {
  readonly color: string;
  readonly focused: boolean;
}) {
  const fill = focused ? color : 'none';
  return (
    <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
      <Rect
        x="3"
        y="3"
        width="7.5"
        height="7.5"
        rx="2"
        fill={fill}
        stroke={color}
        strokeWidth="1.75"
      />
      <Rect
        x="13.5"
        y="3"
        width="7.5"
        height="7.5"
        rx="2"
        fill={fill}
        stroke={color}
        strokeWidth="1.75"
      />
      <Rect
        x="3"
        y="13.5"
        width="7.5"
        height="7.5"
        rx="2"
        fill={fill}
        stroke={color}
        strokeWidth="1.75"
      />
      <Rect
        x="13.5"
        y="13.5"
        width="7.5"
        height="7.5"
        rx="2"
        fill={fill}
        stroke={color}
        strokeWidth="1.75"
      />
    </Svg>
  );
}

function RoutinesTabIcon({
  color,
  focused,
}: {
  readonly color: string;
  readonly focused: boolean;
}) {
  const strokeWidth = focused ? 2.1 : 1.75;
  const fill = focused ? color : 'none';
  return (
    <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
      <Rect
        x="2.5"
        y="9"
        width="2.5"
        height="6"
        rx="1"
        fill={fill}
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Rect
        x="5.5"
        y="6.5"
        width="3"
        height="11"
        rx="1.2"
        fill={fill}
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Line
        x1="8.5"
        y1="12"
        x2="15.5"
        y2="12"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <Rect
        x="15.5"
        y="6.5"
        width="3"
        height="11"
        rx="1.2"
        fill={fill}
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Rect
        x="19"
        y="9"
        width="2.5"
        height="6"
        rx="1"
        fill={fill}
        stroke={color}
        strokeWidth={strokeWidth}
      />
    </Svg>
  );
}

function HistoryTabIcon({
  color,
  focused,
  cutoutColor,
}: {
  readonly color: string;
  readonly focused: boolean;
  readonly cutoutColor: string;
}) {
  const strokeWidth = focused ? 2.1 : 1.75;
  return (
    <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
      <Rect
        x="3"
        y="4.5"
        width="15"
        height="14"
        rx="2.5"
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Line
        x1="7.5"
        y1="2.5"
        x2="7.5"
        y2="6"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <Line
        x1="13.5"
        y1="2.5"
        x2="13.5"
        y2="6"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <Line x1="3" y1="9" x2="18" y2="9" stroke={color} strokeWidth={strokeWidth} />
      <Circle
        cx="17.5"
        cy="17.5"
        r="4.25"
        fill={focused ? color : 'none'}
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Path
        d="M17.5 15.6V17.7L18.9 18.6"
        stroke={focused ? cutoutColor : color}
        strokeWidth={focused ? 1.5 : 1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function SettingsTabIcon({
  color,
  focused,
}: {
  readonly color: string;
  readonly focused: boolean;
}) {
  const strokeWidth = focused ? 2.1 : 1.75;
  return (
    <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth={strokeWidth} />
      <Path
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export default function TabsLayout() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { colors, spacing, borderWidth, typography, accessibility } = theme;
  const hasActiveWorkout = useActiveWorkoutStore(
    (state) => state.activeSession?.status === 'in_progress',
  );
  const bottomInset = hasActiveWorkout ? spacing.xs : Math.max(insets.bottom, spacing.sm);

  const resolveIconColor = (color: ColorValue, focused: boolean): string =>
    typeof color === 'string' ? color : focused ? colors.text.primary : colors.text.muted;

  const renderLabel = (label: string) =>
    function TabLabel({ color }: { readonly color: ColorValue }) {
      return (
        <Text
          allowFontScaling
          maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
          numberOfLines={1}
          style={{
            color,
            fontSize: typography.scale.microLabel.fontSize,
            fontWeight: typography.scale.microLabel.fontWeight,
            lineHeight: typography.scale.microLabel.lineHeight,
            marginTop: spacing.xs,
          }}
        >
          {label}
        </Text>
      );
    };

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg.canvas },
        tabBarActiveTintColor: colors.text.primary,
        tabBarInactiveTintColor: colors.text.muted,
        tabBarAllowFontScaling: true,
        tabBarStyle: {
          backgroundColor: colors.bg.surface,
          borderTopColor: colors.border.hairline,
          borderTopWidth: borderWidth.hairline,
          paddingTop: spacing.xs,
          paddingBottom: bottomInset,
          height: accessibility.minTouchTargetDp + spacing.xl + bottomInset,
          elevation: 0,
          shadowOpacity: 0,
        },
        tabBarItemStyle: {
          minHeight: accessibility.minTouchTargetDp,
          paddingVertical: 0,
          justifyContent: 'center',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          tabBarAccessibilityLabel: 'Dashboard tab',
          tabBarButtonTestID: 'tab-dashboard',
          tabBarLabel: renderLabel('Dashboard'),
          tabBarIcon: ({ color, focused }) => (
            <DashboardTabIcon color={resolveIconColor(color, focused)} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="routines"
        options={{
          title: 'Routines',
          tabBarAccessibilityLabel: 'Routines tab',
          tabBarButtonTestID: 'tab-routines',
          tabBarLabel: renderLabel('Routines'),
          tabBarIcon: ({ color, focused }) => (
            <RoutinesTabIcon color={resolveIconColor(color, focused)} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'History',
          tabBarAccessibilityLabel: 'History tab',
          tabBarButtonTestID: 'tab-history',
          tabBarLabel: renderLabel('History'),
          tabBarIcon: ({ color, focused }) => (
            <HistoryTabIcon
              color={resolveIconColor(color, focused)}
              cutoutColor={colors.bg.surface}
              focused={focused}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarAccessibilityLabel: 'Settings tab',
          tabBarButtonTestID: 'tab-settings',
          tabBarLabel: renderLabel('Settings'),
          tabBarIcon: ({ color, focused }) => (
            <SettingsTabIcon color={resolveIconColor(color, focused)} focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}
