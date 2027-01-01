import svgBundle from './svgFrames.json';

export interface SvgBundleMeta {
  readonly schemaVersion: string;
  readonly exerciseCount: number;
  readonly frameCount: number;
}

interface SvgBundlePayload extends SvgBundleMeta {
  readonly frames: Readonly<Record<string, string>>;
}

const bundle = svgBundle as SvgBundlePayload;
const frameMap: Readonly<Record<string, string>> = bundle.frames;

const MUSCLE_ACCENT_VAR_RE = /var\(\s*--exercise-muscle-accent(?:\s*,\s*currentColor)?\s*\)/gi;
const CURRENT_COLOR_ATTR_RE = /(\s[A-Za-z_:][\w:.-]*\s*=\s*)(["'])currentColor\2/gi;

export const SVG_BUNDLE_META: SvgBundleMeta = Object.freeze({
  schemaVersion: bundle.schemaVersion,
  exerciseCount: bundle.exerciseCount,
  frameCount: bundle.frameCount,
});

export function hasSvgFrame(uri: string): boolean {
  return Object.prototype.hasOwnProperty.call(frameMap, uri);
}

export function getSvgFrameXml(uri: string): string | null {
  if (!hasSvgFrame(uri)) {
    return null;
  }
  return frameMap[uri] ?? null;
}

export function resolveSvgFrameColors(
  xml: string,
  silhouetteColor: string,
  muscleAccentColor: string,
): string {
  const withAccent = xml.replace(MUSCLE_ACCENT_VAR_RE, () => muscleAccentColor);
  return withAccent.replace(
    CURRENT_COLOR_ATTR_RE,
    (_match, prefix: string, quote: string) => `${prefix}${quote}${silhouetteColor}${quote}`,
  );
}
