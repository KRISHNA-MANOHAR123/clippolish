import { describe, expect, it } from 'vitest';
import {
  computeClampedCropRect,
  easeValue,
  sampleZoomState,
} from '../src/engine/easing';
import type { ZoomKeyframe } from '../src/types/studio';

describe('easeValue', () => {
  it('stays bounded in [0, 1] and hits exact endpoints for all easing styles', () => {
    const styles = ['smooth', 'snappy', 'gentle'] as const;
    for (const style of styles) {
      expect(easeValue(-0.5, style)).toBe(0);
      expect(easeValue(0, style)).toBe(0);
      expect(easeValue(1, style)).toBe(1);
      expect(easeValue(1.8, style)).toBe(1);

      const mid = easeValue(0.5, style);
      expect(mid).toBeGreaterThan(0);
      expect(mid).toBeLessThanOrEqual(1);
    }
  });

  it('is monotonically non-decreasing across [0, 1]', () => {
    for (const style of ['smooth', 'snappy', 'gentle'] as const) {
      let prev = -1;
      for (let i = 0; i <= 20; i += 1) {
        const val = easeValue(i / 20, style);
        expect(val).toBeGreaterThanOrEqual(prev - 1e-9);
        prev = val;
      }
    }
  });
});

describe('sampleZoomState', () => {
  const kf: ZoomKeyframe = {
    id: 'z1',
    startTime: 2,
    endTime: 6,
    centerX: 0.8,
    centerY: 0.25,
    scale: 2.0,
    showRipple: true,
  };

  it('returns neutral scale outside keyframes', () => {
    expect(sampleZoomState(0, [kf], 'smooth').scale).toBe(1);
    expect(sampleZoomState(8, [kf], 'smooth').scale).toBe(1);
    expect(sampleZoomState(1, [], 'smooth').scale).toBe(1);
  });

  it('reaches target scale and focal point in the middle of a keyframe', () => {
    const mid = sampleZoomState(4, [kf], 'smooth');
    expect(mid.scale).toBeCloseTo(2.0, 3);
    expect(mid.centerX).toBeCloseTo(0.8, 3);
    expect(mid.centerY).toBeCloseTo(0.25, 3);
    expect(mid.activeId).toBe('z1');
    expect(mid.rippleProgress).toBeNull();
  });

  it('emits click-ripple progress right after keyframe start', () => {
    const start = sampleZoomState(2.2, [kf], 'smooth');
    expect(start.rippleProgress).not.toBeNull();
    expect(start.rippleProgress!).toBeGreaterThan(0);
    expect(start.rippleProgress!).toBeLessThan(1);
  });
});

describe('computeClampedCropRect', () => {
  it('never goes out of source frame bounds even at extreme corners', () => {
    const corners = [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
      [-0.5, 1.5],
    ];

    for (const [cx, cy] of corners) {
      const rect = computeClampedCropRect(1920, 1080, 2.5, cx, cy);
      expect(rect.sx).toBeGreaterThanOrEqual(0);
      expect(rect.sy).toBeGreaterThanOrEqual(0);
      expect(rect.sx + rect.sw).toBeLessThanOrEqual(1920 + 1e-6);
      expect(rect.sy + rect.sh).toBeLessThanOrEqual(1080 + 1e-6);
    }
  });

  it('handles vertical 9:16 smart pan without revealing black bars', () => {
    const rect = computeClampedCropRect(1920, 1080, 1.8, 0.98, 0.05, 9 / 16);
    expect(rect.sx).toBeGreaterThanOrEqual(0);
    expect(rect.sy).toBeGreaterThanOrEqual(0);
    expect(rect.sx + rect.sw).toBeLessThanOrEqual(1920 + 1e-6);
    expect(rect.sy + rect.sh).toBeLessThanOrEqual(1080 + 1e-6);
  });
});
