import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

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
} from './types';

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  const inv = 1 - clamped;
  return 1 - inv * inv * inv;
}

function computeStampScale(progress: number, stampFraction: number): number {
  const localT = Math.max(0, Math.min(1, progress / stampFraction));
  if (localT < 0.65) {
    const k = easeOutCubic(localT / 0.65);
    return PR_STAMP_PEAK_SCALE + (0.96 - PR_STAMP_PEAK_SCALE) * k;
  }
  const settleK = easeOutCubic((localT - 0.65) / 0.35);
  return 0.96 + 0.04 * settleK;
}

/**
 * Web and Expo Go fallback renderer using react-native-svg + RN Animated.
 * Requires zero Skia native runtime or CanvasKit WASM download.
 */
export function PrBurstCanvas({
  track,
  width,
  height,
  triggerKey,
  reducedMotion,
  accentColor,
  primaryColor,
  mutedColor,
  testID,
}: PrBurstCanvasProps) {
  const config = PR_TRACK_CONFIG[track];
  const isSummary = track === 'summary';
  const centerX = width / 2;
  const centerY = isSummary ? height * 0.56 : height / 2;
  const particles = useMemo(
    () => generatePrParticles(track, width, height),
    [track, width, height],
  );

  const animProgress = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const [progress, setProgress] = useState(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      animProgress.stopAnimation();
      animProgress.setValue(1);
      setProgress(1);
      return undefined;
    }

    const listenerId = animProgress.addListener(({ value }) => {
      setProgress(value);
    });

    animProgress.stopAnimation();
    animProgress.setValue(0);
    setProgress(0);

    const animation = Animated.timing(animProgress, {
      toValue: 1,
      duration: config.durationMs,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        animation.stop();
        animProgress.setValue(1);
        setProgress(1);
      }
    });

    return () => {
      animation.stop();
      animProgress.removeListener(listenerId);
      appStateSub.remove();
    };
  }, [animProgress, config.durationMs, reducedMotion, triggerKey]);

  const emblemScale = reducedMotion
    ? config.emblemScale
    : config.emblemScale * computeStampScale(progress, config.stampFraction);

  const showParticles = !reducedMotion && progress > 0 && progress < 1;

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.container, { width, height }]}
      testID={testID}
    >
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} accessible={false}>
        {showParticles
          ? particles.map((particle) => {
              const localRaw = (progress - particle.startDelay) / particle.lifeSpan;
              if (localRaw <= 0 || localRaw >= 1) {
                return null;
              }
              const eased = easeOutCubic(localRaw);
              const px = centerX + particle.dx * eased;
              const py = centerY + particle.dy * eased + particle.gravity * localRaw * localRaw;
              const fadeIn = Math.min(1, localRaw / 0.12);
              const fadeOut = localRaw > 0.42 ? Math.max(0, 1 - (localRaw - 0.42) / 0.58) : 1;
              const opacity = fadeIn * fadeOut;
              if (opacity <= 0.01) {
                return null;
              }
              const radius = particle.radius * (1 - 0.25 * localRaw);
              const fill = resolveParticleColor(
                particle.colorRole,
                accentColor,
                primaryColor,
                mutedColor,
              );

              if (particle.shape === 'spark') {
                const rotDeg =
                  ((particle.rotationRad + particle.spinRad * localRaw) * 180) / Math.PI;
                return (
                  <G
                    key={particle.id}
                    opacity={opacity}
                    transform={`translate(${px.toFixed(2)}, ${py.toFixed(2)}) rotate(${rotDeg.toFixed(1)})`}
                  >
                    <Path d={buildDiamondSparkPath(radius)} fill={fill} />
                  </G>
                );
              }

              return (
                <Circle
                  key={particle.id}
                  cx={px}
                  cy={py}
                  r={radius}
                  fill={fill}
                  opacity={opacity}
                />
              );
            })
          : null}

        <G
          transform={`translate(${centerX.toFixed(2)}, ${centerY.toFixed(2)}) scale(${emblemScale.toFixed(3)})`}
        >
          {isSummary ? (
            <>
              <Path
                d={PR_TROPHY_HANDLES_PATH}
                fill="none"
                stroke={accentColor}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Path d={PR_TROPHY_CUP_PATH} fill={accentColor} />
              <Path d={PR_TROPHY_BASE_PATH} fill={accentColor} />
            </>
          ) : (
            <Path d={PR_STAR_PATH} fill={accentColor} />
          )}
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
