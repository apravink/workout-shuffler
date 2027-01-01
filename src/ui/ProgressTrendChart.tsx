import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Circle, Line, Polyline, Svg } from 'react-native-svg';

import { downsampleTrendPoints } from '../domain';
import { useTheme } from '../theme';
import { SurfaceCard } from './SurfaceCard';

const MAX_CHART_POINTS = 40;
const DEFAULT_CHART_WIDTH = 300;
const MIN_CHART_WIDTH = 120;
const CHART_HEIGHT = 140;
const SVG_PAD_X = 12;
const SVG_PAD_Y = 14;
const NORMAL_DOT_THRESHOLD = 16;

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export interface TrendMetricPoint {
  readonly id: string;
  readonly performedAt: string;
  readonly value: number | null;
  readonly isShuffleTransition: boolean;
}

export interface TrendMetricConfig {
  readonly key: string;
  readonly label: string;
  readonly points: readonly TrendMetricPoint[];
  readonly formatValue: (value: number) => string;
}

export interface ProgressTrendChartProps {
  readonly title?: string;
  readonly metrics: readonly TrendMetricConfig[];
  readonly initialMetricKey?: string;
  readonly testID?: string;
}

interface PlottedPoint {
  readonly id: string;
  readonly performedAt: string;
  readonly value: number;
  readonly isShuffleTransition: boolean;
  readonly x: number;
  readonly y: number;
}

function formatShortDate(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    return '—';
  }
  const date = new Date(ms);
  const month = MONTH_SHORT[date.getMonth()] ?? '';
  return `${month} ${date.getDate()}`;
}

/**
 * Monochrome B1 trend line chart with Surgical Emerald dots reserved strictly
 * for shuffle transition points (FR-DYN-006).
 */
export function ProgressTrendChart({
  title,
  metrics,
  initialMetricKey,
  testID = 'progress-trend-chart',
}: ProgressTrendChartProps) {
  const { theme } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;
  const minTouchHeight =
    Platform.OS === 'android' ? accessibility.minTouchTargetDp : accessibility.minTouchTargetPt;

  const [selectedKey, setSelectedKey] = useState<string | undefined>(initialMetricKey);
  const [chartWidth, setChartWidth] = useState<number>(DEFAULT_CHART_WIDTH);

  const activeMetric = useMemo<TrendMetricConfig | undefined>(() => {
    if (metrics.length === 0) {
      return undefined;
    }
    if (selectedKey !== undefined) {
      const found = metrics.find((metric) => metric.key === selectedKey);
      if (found) {
        return found;
      }
    }
    if (initialMetricKey !== undefined) {
      const initial = metrics.find((metric) => metric.key === initialMetricKey);
      if (initial) {
        return initial;
      }
    }
    return metrics[0];
  }, [initialMetricKey, metrics, selectedKey]);

  const validPoints = useMemo(() => {
    if (!activeMetric) {
      return [];
    }
    const numeric = activeMetric.points.filter(
      (point): point is TrendMetricPoint & { readonly value: number } =>
        point.value !== null && Number.isFinite(point.value),
    );
    return downsampleTrendPoints(numeric, MAX_CHART_POINTS, (point) => point.value);
  }, [activeMetric]);

  const hasShuffleTransitions = useMemo(
    () => validPoints.some((point) => point.isShuffleTransition),
    [validPoints],
  );

  const plot = useMemo(() => {
    if (validPoints.length === 0) {
      return {
        plotted: [] as readonly PlottedPoint[],
        minVal: 0,
        maxVal: 0,
        polylinePoints: '',
      };
    }

    let minVal = validPoints[0].value;
    let maxVal = validPoints[0].value;
    for (let i = 1; i < validPoints.length; i += 1) {
      const value = validPoints[i].value;
      if (value < minVal) {
        minVal = value;
      }
      if (value > maxVal) {
        maxVal = value;
      }
    }

    const plotW = Math.max(1, chartWidth - SVG_PAD_X * 2);
    const plotH = Math.max(1, CHART_HEIGHT - SVG_PAD_Y * 2);
    const range = maxVal - minVal;

    const plotted: PlottedPoint[] = validPoints.map((point, index) => {
      const x =
        validPoints.length === 1
          ? chartWidth / 2
          : SVG_PAD_X + (index / (validPoints.length - 1)) * plotW;
      const y =
        range === 0
          ? SVG_PAD_Y + plotH / 2
          : SVG_PAD_Y + plotH - ((point.value - minVal) / range) * plotH;
      return {
        id: point.id,
        performedAt: point.performedAt,
        value: point.value,
        isShuffleTransition: point.isShuffleTransition,
        x,
        y,
      };
    });

    const polylinePoints = plotted
      .map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
      .join(' ');
    return { plotted, minVal, maxVal, polylinePoints };
  }, [chartWidth, validPoints]);

  const xLabels = useMemo(() => {
    if (validPoints.length === 0) {
      return [];
    }
    if (validPoints.length === 1) {
      return [
        {
          key: 'only',
          label: formatShortDate(validPoints[0].performedAt),
          align: 'center' as const,
        },
      ];
    }
    if (validPoints.length === 2) {
      return [
        {
          key: 'first',
          label: formatShortDate(validPoints[0].performedAt),
          align: 'left' as const,
        },
        {
          key: 'last',
          label: formatShortDate(validPoints[1].performedAt),
          align: 'right' as const,
        },
      ];
    }
    const middleIndex = Math.floor((validPoints.length - 1) / 2);
    return [
      { key: 'first', label: formatShortDate(validPoints[0].performedAt), align: 'left' as const },
      {
        key: 'mid',
        label: formatShortDate(validPoints[middleIndex].performedAt),
        align: 'center' as const,
      },
      {
        key: 'last',
        label: formatShortDate(validPoints[validPoints.length - 1].performedAt),
        align: 'right' as const,
      },
    ];
  }, [validPoints]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextWidth = Math.round(event.nativeEvent.layout.width);
    if (nextWidth > 0 && nextWidth !== chartWidth) {
      setChartWidth(Math.max(MIN_CHART_WIDTH, nextWidth));
    }
  };

  if (!activeMetric) {
    return null;
  }

  const latestPoint = validPoints.length > 0 ? validPoints[validPoints.length - 1] : null;
  const showNormalDots = plot.plotted.length <= NORMAL_DOT_THRESHOLD;
  const midLineY = SVG_PAD_Y + (CHART_HEIGHT - SVG_PAD_Y * 2) / 2;
  const bottomLineY = CHART_HEIGHT - SVG_PAD_Y;

  return (
    <SurfaceCard testID={testID} style={{ gap: spacing.sm }}>
      {title || latestPoint ? (
        <View style={[styles.headerRow, { gap: spacing.sm }]}>
          {title ? (
            <Text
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
              {title}
            </Text>
          ) : (
            <View />
          )}
          {latestPoint ? (
            <Text
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.primary,
                fontSize: typography.scale.cardTitle.fontSize,
                fontWeight: typography.scale.cardTitle.fontWeight,
                lineHeight: typography.scale.cardTitle.lineHeight,
                fontVariant: ['tabular-nums'],
              }}
            >
              {activeMetric.formatValue(latestPoint.value)}
            </Text>
          ) : null}
        </View>
      ) : null}

      {metrics.length > 1 ? (
        <View
          accessibilityRole="tablist"
          style={[
            styles.tabsContainer,
            {
              backgroundColor: colors.bg.surfaceElevated,
              borderColor: colors.border.hairline,
              borderWidth: borderWidth.hairline,
              borderRadius: radius.pill,
              padding: spacing.xs,
              gap: spacing.xs,
            },
          ]}
        >
          {metrics.map((metric) => {
            const isActive = metric.key === activeMetric.key;
            return (
              <Pressable
                key={metric.key}
                accessible
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={metric.label}
                onPress={() => setSelectedKey(metric.key)}
                testID={`${testID}-metric-${metric.key}`}
                style={({ pressed }) => [
                  styles.tabButton,
                  {
                    minHeight: minTouchHeight,
                    paddingHorizontal: spacing.md,
                    borderRadius: radius.pill,
                    backgroundColor: isActive ? colors.cta.primaryBg : colors.bg.surfaceElevated,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  style={[
                    styles.tabLabel,
                    {
                      color: isActive ? colors.cta.primaryText : colors.text.secondary,
                      fontSize: typography.scale.body.fontSize,
                      lineHeight: typography.scale.body.lineHeight,
                    },
                  ]}
                >
                  {metric.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {plot.plotted.length === 0 ? (
        <View style={[styles.emptyState, { height: CHART_HEIGHT }]}>
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={{
              color: colors.text.muted,
              fontSize: typography.scale.body.fontSize,
              fontWeight: typography.scale.body.fontWeight,
              lineHeight: typography.scale.body.lineHeight,
            }}
          >
            No data yet
          </Text>
        </View>
      ) : (
        <View style={{ gap: spacing.xs }}>
          <View style={[styles.plotRow, { gap: spacing.sm }]}>
            {plot.plotted.length >= 2 ? (
              <View
                style={[
                  styles.yAxisColumn,
                  {
                    paddingVertical: Math.max(0, SVG_PAD_Y - 6),
                  },
                ]}
              >
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  style={[styles.axisText, { color: colors.text.muted }]}
                >
                  {activeMetric.formatValue(plot.maxVal)}
                </Text>
                {plot.minVal !== plot.maxVal ? (
                  <Text
                    maxFontSizeMultiplier={maxFontScale}
                    style={[styles.axisText, { color: colors.text.muted }]}
                  >
                    {activeMetric.formatValue(plot.minVal)}
                  </Text>
                ) : null}
              </View>
            ) : null}

            <View style={styles.svgWrap} onLayout={handleLayout}>
              <Svg
                width={chartWidth}
                height={CHART_HEIGHT}
                accessible
                accessibilityLabel={
                  title ? `${title}, ${activeMetric.label} trend` : `${activeMetric.label} trend`
                }
              >
                <Line
                  x1={SVG_PAD_X}
                  y1={SVG_PAD_Y}
                  x2={Math.max(SVG_PAD_X, chartWidth - SVG_PAD_X)}
                  y2={SVG_PAD_Y}
                  stroke={colors.border.hairline}
                  strokeWidth={1}
                />
                <Line
                  x1={SVG_PAD_X}
                  y1={midLineY}
                  x2={Math.max(SVG_PAD_X, chartWidth - SVG_PAD_X)}
                  y2={midLineY}
                  stroke={colors.border.hairline}
                  strokeWidth={1}
                />
                <Line
                  x1={SVG_PAD_X}
                  y1={bottomLineY}
                  x2={Math.max(SVG_PAD_X, chartWidth - SVG_PAD_X)}
                  y2={bottomLineY}
                  stroke={colors.border.hairline}
                  strokeWidth={1}
                />

                {plot.plotted.length >= 2 ? (
                  <Polyline
                    points={plot.polylinePoints}
                    stroke={colors.text.primary}
                    strokeWidth={2}
                    fill="none"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                ) : null}

                {plot.plotted.length === 1 ? (
                  <Circle
                    cx={plot.plotted[0].x}
                    cy={plot.plotted[0].y}
                    r={5}
                    fill={
                      plot.plotted[0].isShuffleTransition
                        ? colors.accent.primary
                        : colors.text.primary
                    }
                    stroke={colors.bg.surface}
                    strokeWidth={1.5}
                  />
                ) : null}

                {plot.plotted.length >= 2 && showNormalDots
                  ? plot.plotted
                      .filter((point) => !point.isShuffleTransition)
                      .map((point) => (
                        <Circle
                          key={`dot-${point.id}`}
                          cx={point.x}
                          cy={point.y}
                          r={2.5}
                          fill={colors.text.primary}
                        />
                      ))
                  : null}

                {plot.plotted.length >= 2
                  ? plot.plotted
                      .filter((point) => point.isShuffleTransition)
                      .map((point) => (
                        <Circle
                          key={`shuffle-${point.id}`}
                          cx={point.x}
                          cy={point.y}
                          r={4.5}
                          fill={colors.accent.primary}
                          stroke={colors.bg.surface}
                          strokeWidth={1.5}
                        />
                      ))
                  : null}
              </Svg>
            </View>
          </View>

          <View style={styles.xAxisRow}>
            {xLabels.map((item) => (
              <Text
                key={item.key}
                maxFontSizeMultiplier={maxFontScale}
                style={[
                  styles.axisText,
                  item.align === 'center' && xLabels.length === 1 ? styles.flexCenter : undefined,
                  {
                    color: colors.text.muted,
                    textAlign: item.align,
                  },
                ]}
              >
                {item.label}
              </Text>
            ))}
          </View>

          {hasShuffleTransitions ? (
            <View style={[styles.legendRow, { gap: spacing.xs, paddingTop: spacing.xs }]}>
              <View
                style={[
                  styles.legendDot,
                  {
                    backgroundColor: colors.accent.primary,
                    borderRadius: radius.pill,
                  },
                ]}
              />
              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={[styles.legendLabel, { color: colors.text.muted }]}
              >
                Shuffled
              </Text>
            </View>
          ) : null}
        </View>
      )}
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  tabsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  plotRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  yAxisColumn: {
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  svgWrap: {
    flex: 1,
    minWidth: 0,
    height: CHART_HEIGHT,
  },
  xAxisRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  flexCenter: {
    flex: 1,
  },
  axisText: {
    fontSize: 11,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendDot: {
    width: 6,
    height: 6,
  },
  legendLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
});
