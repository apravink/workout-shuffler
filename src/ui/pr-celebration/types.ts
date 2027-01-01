export type PrCelebrationTrack = 'in-session' | 'summary';

export type PrParticleColorRole = 'accent' | 'primary' | 'muted';

export type PrParticleShape = 'circle' | 'spark';

export interface PrParticle {
  readonly id: number;
  readonly dx: number;
  readonly dy: number;
  readonly radius: number;
  readonly colorRole: PrParticleColorRole;
  readonly shape: PrParticleShape;
  readonly startDelay: number;
  readonly lifeSpan: number;
  readonly gravity: number;
  readonly rotationRad: number;
  readonly spinRad: number;
}

export interface PrBurstCanvasProps {
  readonly track: PrCelebrationTrack;
  readonly width: number;
  readonly height: number;
  readonly triggerKey: string | number;
  readonly reducedMotion: boolean;
  readonly accentColor: string;
  readonly primaryColor: string;
  readonly mutedColor: string;
  readonly testID?: string;
}

export interface PrCelebrationProps {
  readonly track: PrCelebrationTrack;
  readonly triggerKey: string | number;
  readonly announcement?: string;
  readonly badgeLabel?: string;
  readonly width?: number;
  readonly height?: number;
  readonly reducedMotion?: boolean;
  readonly replayOnPress?: boolean;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
}

export const PR_TRACK_CONFIG = {
  'in-session': {
    particleCount: 12,
    durationMs: 550,
    stampFraction: 0.45,
    defaultWidth: 64,
    defaultHeight: 40,
    emblemScale: 0.72,
  },
  summary: {
    particleCount: 36,
    durationMs: 1050,
    stampFraction: 0.35,
    defaultWidth: 180,
    defaultHeight: 76,
    emblemScale: 1.35,
  },
} as const;

export const PR_STAMP_PEAK_SCALE = 1.35;

/** Minimalist 5-point star emblem centered at (0, 0), radius 10. */
export const PR_STAR_PATH =
  'M 0 -10 L 2.53 -3.48 L 9.51 -3.09 L 4.09 1.33 L 5.88 8.09 L 0 4.30 L -5.88 8.09 L -4.09 1.33 L -9.51 -3.09 L -2.53 -3.48 Z';

/** Athletic trophy cup silhouette centered near (0, 0). */
export const PR_TROPHY_CUP_PATH = 'M -9 -14 H 9 V -5 C 9 0.5 5 4.5 0 4.5 C -5 4.5 -9 0.5 -9 -5 Z';

/** Trophy stem and plinth base silhouette centered near (0, 0). */
export const PR_TROPHY_BASE_PATH = 'M -2 4.5 H 2 V 10 H 6 L 7.5 14 H -7.5 L -6 10 H -2 Z';

/** Trophy handles stroked without fill. */
export const PR_TROPHY_HANDLES_PATH =
  'M -9 -11 H -13 C -15 -11 -15.5 -5.5 -12.5 -4.5 L -8.2 -3.5 M 9 -11 H 13 C 15 -11 15.5 -5.5 12.5 -4.5 L 8.2 -3.5';

const COLOR_ROLE_CYCLE: readonly PrParticleColorRole[] = [
  'accent',
  'primary',
  'accent',
  'primary',
  'muted',
];

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildDiamondSparkPath(radius: number): string {
  const halfWidth = Number((radius * 0.85).toFixed(2));
  const halfHeight = Number((radius * 1.65).toFixed(2));
  return `M 0 ${-halfHeight} L ${halfWidth} 0 L 0 ${halfHeight} L ${-halfWidth} 0 Z`;
}

export function resolveParticleColor(
  role: PrParticleColorRole,
  accentColor: string,
  primaryColor: string,
  mutedColor: string,
): string {
  if (role === 'accent') {
    return accentColor;
  }
  if (role === 'primary') {
    return primaryColor;
  }
  return mutedColor;
}

/**
 * Generates a deterministic B1-palette radial burst clipped inside the canvas bounds.
 * Track A: 12 tight sparks (<= 24 spec cap). Track B: 36 directional sparks/confetti (<= 60 spec cap).
 */
export function generatePrParticles(
  track: PrCelebrationTrack,
  width: number,
  height: number,
): readonly PrParticle[] {
  const config = PR_TRACK_CONFIG[track];
  const isSummary = track === 'summary';
  const rand = createMulberry32(isSummary ? 0x50525442 : 0x50524232);
  const maxX = Math.max(8, width * 0.44);
  const maxY = Math.max(8, height * 0.42);
  const count = config.particleCount;
  const particles: PrParticle[] = [];

  for (let i = 0; i < count; i += 1) {
    const baseAngle = isSummary
      ? -Math.PI * 1.05 + (i / Math.max(1, count - 1)) * (Math.PI * 1.1)
      : (i / count) * Math.PI * 2;
    const jitter = (rand() - 0.5) * (isSummary ? 0.28 : 0.24);
    const angle = baseAngle + jitter;

    const minSpread = isSummary ? 0.34 : 0.46;
    const spread = minSpread + rand() * (0.98 - minSpread);
    const dx = Math.cos(angle) * maxX * spread;
    const dy = Math.sin(angle) * maxY * spread * (isSummary ? 1.05 : 1.0);

    const colorRole = COLOR_ROLE_CYCLE[i % COLOR_ROLE_CYCLE.length] ?? 'accent';
    const shape: PrParticleShape = isSummary
      ? i % 3 === 0
        ? 'spark'
        : 'circle'
      : i % 4 === 0
        ? 'spark'
        : 'circle';
    const radius = isSummary ? 1.9 + rand() * 1.7 : 1.4 + rand() * 1.1;

    particles.push({
      id: i,
      dx,
      dy,
      radius,
      colorRole,
      shape,
      startDelay: rand() * (isSummary ? 0.14 : 0.08),
      lifeSpan: isSummary ? 0.66 + rand() * 0.26 : 0.62 + rand() * 0.28,
      gravity: isSummary ? 10 + rand() * 16 : 0,
      rotationRad: rand() * Math.PI,
      spinRad: (rand() - 0.5) * (isSummary ? Math.PI * 2.2 : Math.PI),
    });
  }

  return particles;
}
