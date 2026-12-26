import type { EasingStyle, ZoomKeyframe } from '../types/studio';
import { clamp } from '../utils/format';

export interface ZoomSample {
  /** Current zoom multiplier >= 1.0 */
  scale: number;
  /** Normalized focal X inside source frame [0, 1] */
  centerX: number;
  /** Normalized focal Y inside source frame [0, 1] */
  centerY: number;
  /** Ripple progress in [0, 1] if a keyframe just began, otherwise null */
  rippleProgress: number | null;
  /** Normalized ripple center X/Y */
  rippleX: number;
  rippleY: number;
  /** Currently active keyframe id, if any */
  activeId: string | null;
}

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Smooth cubic-bezier style easing functions for deterministic zoom motion.
 */
export function easeValue(t: number, style: EasingStyle): number {
  const x = clamp(t, 0, 1);
  if (x === 0) return 0;
  if (x === 1) return 1;
  switch (style) {
    case 'snappy': {
      // Fast exponential ease-out with crisp settle
      return 1 - Math.pow(2, -10 * x);
    }
    case 'gentle': {
      // Soft sinusoidal ease-in-out
      return (1 - Math.cos(Math.PI * x)) / 2;
    }
    case 'smooth':
    default: {
      // Keynote-style cubic ease-in-out
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    }
  }
}

function getTransitionDuration(style: EasingStyle): number {
  switch (style) {
    case 'snappy':
      return 0.34;
    case 'gentle':
      return 0.68;
    case 'smooth':
    default:
      return 0.48;
  }
}

/**
 * Computes the eased zoom camera transform at time `t` seconds.
 * Blends smoothly from neutral (1.0, 0.5, 0.5) into and out of zoom keyframes.
 */
export function sampleZoomState(
  time: number,
  keyframes: ZoomKeyframe[],
  easingStyle: EasingStyle,
): ZoomSample {
  const neutral: ZoomSample = {
    scale: 1,
    centerX: 0.5,
    centerY: 0.5,
    rippleProgress: null,
    rippleX: 0.5,
    rippleY: 0.5,
    activeId: null,
  };

  if (keyframes.length === 0) return neutral;

  const transition = getTransitionDuration(easingStyle);
  const sorted = [...keyframes].sort((a, b) => a.startTime - b.startTime);

  let bestWeight = 0;
  let bestKf: ZoomKeyframe | null = null;

  for (const kf of sorted) {
    const duration = Math.max(0.2, kf.endTime - kf.startTime);
    const ramp = Math.min(transition, duration * 0.42);
    const enterStart = kf.startTime;
    const enterEnd = kf.startTime + ramp;
    const exitStart = kf.endTime - ramp;
    const exitEnd = kf.endTime;

    if (time < enterStart || time > exitEnd) {
      continue;
    }

    let rawWeight = 1;
    if (time < enterEnd) {
      rawWeight = ramp > 0 ? (time - enterStart) / ramp : 1;
    } else if (time > exitStart) {
      rawWeight = ramp > 0 ? (exitEnd - time) / ramp : 1;
    }

    const weight = easeValue(rawWeight, easingStyle);
    if (weight >= bestWeight) {
      bestWeight = weight;
      bestKf = kf;
    }
  }

  if (!bestKf || bestWeight <= 0.0001) {
    return neutral;
  }

  const targetScale = clamp(bestKf.scale, 1, 3.5);
  const targetX = clamp(bestKf.centerX, 0, 1);
  const targetY = clamp(bestKf.centerY, 0, 1);

  const scale = 1 + (targetScale - 1) * bestWeight;
  const centerX = 0.5 + (targetX - 0.5) * bestWeight;
  const centerY = 0.5 + (targetY - 0.5) * bestWeight;

  // Optional subtle click ripple during the first 0.55s of a zoom keyframe
  let rippleProgress: number | null = null;
  const elapsed = time - bestKf.startTime;
  const rippleDuration = 0.55;
  if (bestKf.showRipple && elapsed >= 0 && elapsed <= rippleDuration) {
    rippleProgress = clamp(elapsed / rippleDuration, 0, 1);
  }

  return {
    scale,
    centerX,
    centerY,
    rippleProgress,
    rippleX: targetX,
    rippleY: targetY,
    activeId: bestKf.id,
  };
}

/**
 * Computes a source crop rectangle strictly clamped inside [0, sourceWidth] x [0, sourceHeight]
 * so zooming near edges NEVER reveals black bars or out-of-bounds pixels.
 */
export function computeClampedCropRect(
  sourceWidth: number,
  sourceHeight: number,
  scale: number,
  centerX: number,
  centerY: number,
  targetAspectRatio?: number,
): CropRect {
  const safeW = Math.max(1, sourceWidth);
  const safeH = Math.max(1, sourceHeight);
  const safeScale = clamp(scale, 1, 4);

  let baseW = safeW;
  let baseH = safeH;

  // When a target aspect is explicitly supplied (e.g., smart pan for 9:16),
  // fit the crop window inside the source while keeping active zoom centered.
  if (targetAspectRatio && Number.isFinite(targetAspectRatio) && targetAspectRatio > 0) {
    const srcAspect = safeW / safeH;
    if (targetAspectRatio < srcAspect) {
      baseW = safeH * targetAspectRatio;
      baseH = safeH;
    } else if (targetAspectRatio > srcAspect) {
      baseW = safeW;
      baseH = safeW / targetAspectRatio;
    }
  }

  const sw = clamp(baseW / safeScale, 1, safeW);
  const sh = clamp(baseH / safeScale, 1, safeH);

  const cx = clamp(centerX, 0, 1) * safeW;
  const cy = clamp(centerY, 0, 1) * safeH;

  const sx = clamp(cx - sw / 2, 0, safeW - sw);
  const sy = clamp(cy - sh / 2, 0, safeH - sh);

  return { sx, sy, sw, sh };
}
