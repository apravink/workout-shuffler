import React, { Component, useEffect, useMemo, type ReactNode } from 'react';
import {
  AppState,
  NativeModules,
  Platform,
  StyleSheet,
  TurboModuleRegistry,
  View,
} from 'react-native';
import {
  cancelAnimation,
  Easing,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import type {
  Canvas as SkiaCanvasType,
  Circle as SkiaCircleType,
  Group as SkiaGroupType,
  Path as SkiaPathType,
} from '@shopify/react-native-skia';

import { PrBurstCanvas as WebFallbackCanvas } from './PrBurstCanvas.web';
import {
  buildDiamondSparkPath,
  generatePrParticles,
  PR_STAMP_PEAK_SCALE,
  PR_STAR_PATH,
  PR_TRACK_CONFIG,
  PR_TROPHY_BASE_PATH,
  PR_TROPHY_CUP_PATH,
  PR_TROPHY_HANDLES_PATH,
  resolveParticleColor,
  type PrBurstCanvasProps,
  type PrParticle,
} from './types';

interface SkiaRuntime {
  readonly Canvas: typeof SkiaCanvasType;
  readonly Circle: typeof SkiaCircleType;
  readonly Group: typeof SkiaGroupType;
  readonly Path: typeof SkiaPathType;
}

let cachedSkiaRuntime: SkiaRuntime | null | undefined;

function hasNativeSkiaBindings(): boolean {
  if (Platform?.OS === 'web') {
    return false;
  }
  const maybeGlobal = globalThis as { SkiaApi?: unknown };
  if (maybeGlobal.SkiaApi != null) {
    return true;
  }
  try {
    const turboMod = TurboModuleRegistry?.get?.('RNSkiaModule') as
      { install?: unknown } | null | undefined;
    if (turboMod != null && typeof turboMod.install === 'function') {
      return true;
    }
  } catch {
    // TurboModule lookup unavailable; probe legacy bridge next.
  }
  try {
    const legacyMod = NativeModules?.RNSkiaModule as { install?: unknown } | undefined;
    return legacyMod != null && typeof legacyMod.install === 'function';
  } catch {
    return false;
  }
}

function getSkiaRuntime(): SkiaRuntime | null {
  if (cachedSkiaRuntime !== undefined) {
    return cachedSkiaRuntime;
  }
  if (!hasNativeSkiaBindings()) {
    cachedSkiaRuntime = null;
    return null;
  }
  try {
    // Lazy synchronous require avoids top-level NativeSetup throw in Expo Go.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const skia = require('@shopify/react-native-skia') as Partial<SkiaRuntime>;
    if (skia.Canvas && skia.Circle && skia.Group && skia.Path) {
      cachedSkiaRuntime = {
        Canvas: skia.Canvas,
        Circle: skia.Circle,
        Group: skia.Group,
        Path: skia.Path,
      };
      return cachedSkiaRuntime;
    }
  } catch {
    // Fall back silently to SVG/Animated renderer when native Skia cannot initialize.
  }
  cachedSkiaRuntime = null;
  return null;
}

interface BoundaryProps {
  readonly fallback: ReactNode;
  readonly children: ReactNode;
}

interface BoundaryState {
  readonly hasError: boolean;
}

class SkiaErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  override render(): ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface SkiaParticleNodeProps {
  readonly skia: SkiaRuntime;
  readonly progress: SharedValue<number>;
  readonly particle: PrParticle;
  readonly originX: number;
  readonly originY: number;
  readonly color: string;
}

function SkiaParticleNode({
  skia,
  progress,
  particle,
  originX,
  originY,
  color,
}: SkiaParticleNodeProps) {
  const { Circle, Group, Path } = skia;
  const sparkPath = useMemo(
    () => (particle.shape === 'spark' ? buildDiamondSparkPath(particle.radius) : ''),
    [particle.radius, particle.shape],
  );

  const cx = useDerivedValue(() => {
    const localRaw = (progress.value - particle.startDelay) / particle.lifeSpan;
    if (localRaw <= 0 || localRaw >= 1) {
      return originX;
    }
    const inv = 1 - localRaw;
    const eased = 1 - inv * inv * inv;
    return originX + particle.dx * eased;
  });

  const cy = useDerivedValue(() => {
    const localRaw = (progress.value - particle.startDelay) / particle.lifeSpan;
    if (localRaw <= 0 || localRaw >= 1) {
      return originY;
    }
    const inv = 1 - localRaw;
    const eased = 1 - inv * inv * inv;
    return originY + particle.dy * eased + particle.gravity * localRaw * localRaw;
  });

  const opacity = useDerivedValue(() => {
    const localRaw = (progress.value - particle.startDelay) / particle.lifeSpan;
    if (localRaw <= 0 || localRaw >= 1) {
      return 0;
    }
    const fadeIn = Math.min(1, localRaw / 0.12);
    const fadeOut = localRaw > 0.42 ? Math.max(0, 1 - (localRaw - 0.42) / 0.58) : 1;
    return fadeIn * fadeOut;
  });

  const radius = useDerivedValue(() => {
    const localRaw = (progress.value - particle.startDelay) / particle.lifeSpan;
    if (localRaw <= 0 || localRaw >= 1) {
      return particle.radius;
    }
    return particle.radius * (1 - 0.25 * localRaw);
  });

  const sparkTransform = useDerivedValue(() => {
    const localRaw = (progress.value - particle.startDelay) / particle.lifeSpan;
    const clamped = Math.max(0, Math.min(1, localRaw));
    const inv = 1 - clamped;
    const eased = 1 - inv * inv * inv;
    const tx = originX + particle.dx * eased;
    const ty = originY + particle.dy * eased + particle.gravity * clamped * clamped;
    const rotate = particle.rotationRad + particle.spinRad * clamped;
    const scale = 1 - 0.25 * clamped;
    return [{ translateX: tx }, { translateY: ty }, { rotate }, { scale }];
  });

  if (particle.shape === 'spark') {
    return (
      <Group opacity={opacity} transform={sparkTransform}>
        <Path path={sparkPath} color={color} />
      </Group>
    );
  }

  return <Circle cx={cx} cy={cy} r={radius} color={color} opacity={opacity} />;
}

interface SkiaBurstInnerProps extends PrBurstCanvasProps {
  readonly skia: SkiaRuntime;
}

function SkiaBurstInner({
  skia,
  track,
  width,
  height,
  triggerKey,
  reducedMotion,
  accentColor,
  primaryColor,
  mutedColor,
  testID,
}: SkiaBurstInnerProps) {
  const { Canvas, Group, Path } = skia;
  const config = PR_TRACK_CONFIG[track];
  const isSummary = track === 'summary';
  const centerX = width / 2;
  const centerY = isSummary ? height * 0.56 : height / 2;

  const particles = useMemo(
    () => generatePrParticles(track, width, height),
    [track, width, height],
  );

  const progress = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    cancelAnimation(progress);
    if (reducedMotion) {
      progress.value = 1;
      return undefined;
    }

    progress.value = 0;
    progress.value = withTiming(1, {
      duration: config.durationMs,
      easing: Easing.out(Easing.cubic),
    });

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        cancelAnimation(progress);
        progress.value = 1;
      }
    });

    return () => {
      cancelAnimation(progress);
      appStateSub.remove();
    };
  }, [config.durationMs, progress, reducedMotion, triggerKey]);

  const emblemTransform = useDerivedValue(() => {
    if (reducedMotion) {
      return [{ translateX: centerX }, { translateY: centerY }, { scale: config.emblemScale }];
    }
    const localT = Math.max(0, Math.min(1, progress.value / config.stampFraction));
    let factor = 1;
    if (localT < 0.65) {
      const k = localT / 0.65;
      const inv = 1 - k;
      const eased = 1 - inv * inv * inv;
      factor = PR_STAMP_PEAK_SCALE + (0.96 - PR_STAMP_PEAK_SCALE) * eased;
    } else {
      const k = (localT - 0.65) / 0.35;
      const inv = 1 - k;
      const eased = 1 - inv * inv * inv;
      factor = 0.96 + 0.04 * eased;
    }
    return [
      { translateX: centerX },
      { translateY: centerY },
      { scale: config.emblemScale * factor },
    ];
  });

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.container, { width, height }]}
      testID={testID}
    >
      <Canvas style={{ width, height }}>
        {!reducedMotion
          ? particles.map((particle) => (
              <SkiaParticleNode
                key={particle.id}
                skia={skia}
                progress={progress}
                particle={particle}
                originX={centerX}
                originY={centerY}
                color={resolveParticleColor(
                  particle.colorRole,
                  accentColor,
                  primaryColor,
                  mutedColor,
                )}
              />
            ))
          : null}

        <Group transform={emblemTransform}>
          {isSummary ? (
            <>
              <Path
                path={PR_TROPHY_HANDLES_PATH}
                color={accentColor}
                style="stroke"
                strokeWidth={2.2}
                strokeCap="round"
                strokeJoin="round"
              />
              <Path path={PR_TROPHY_CUP_PATH} color={accentColor} />
              <Path path={PR_TROPHY_BASE_PATH} color={accentColor} />
            </>
          ) : (
            <Path path={PR_STAR_PATH} color={accentColor} />
          )}
        </Group>
      </Canvas>
    </View>
  );
}

/**
 * Hardware-accelerated @shopify/react-native-skia Option B2 PR celebration renderer.
 * Guards native JSI/TurboModule availability at runtime so Expo Go falls back safely
 * to the react-native-svg + Animated renderer without crashing.
 */
export function PrBurstCanvas(props: PrBurstCanvasProps) {
  const skia = getSkiaRuntime();
  const fallback = <WebFallbackCanvas {...props} />;

  if (!skia) {
    return fallback;
  }

  return (
    <SkiaErrorBoundary fallback={fallback}>
      <SkiaBurstInner {...props} skia={skia} />
    </SkiaErrorBoundary>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
