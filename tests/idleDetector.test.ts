import { describe, expect, it } from 'vitest';
import {
  computeMeanPixelDelta,
  detectIdleSegmentsFromSamples,
  estimateEffectiveDuration,
  getPlaybackSpeedAtTime,
  type FrameDiffSample,
} from '../src/engine/idleDetector';

describe('computeMeanPixelDelta', () => {
  it('returns 0 for identical frames', () => {
    const frame = [10, 20, 30, 255, 40, 50, 60, 255];
    expect(computeMeanPixelDelta(frame, frame)).toBe(0);
  });

  it('returns 1 for completely opposite black/white frames', () => {
    const black = [0, 0, 0, 255];
    const white = [255, 255, 255, 255];
    expect(computeMeanPixelDelta(black, white)).toBeCloseTo(1, 5);
  });
});

describe('detectIdleSegmentsFromSamples', () => {
  it('flags frozen spans lasting >= 1.5s and ignores short pauses', () => {
    const samples: FrameDiffSample[] = [
      // Active
      { time: 0.25, delta: 0.1 },
      { time: 0.5, delta: 0.08 },
      // Short idle (0.75s) -> should be ignored
      { time: 0.75, delta: 0.002 },
      { time: 1.0, delta: 0.003 },
      { time: 1.25, delta: 0.004 },
      // Active
      { time: 1.5, delta: 0.09 },
      // Long idle (2.25s) -> should be flagged
      { time: 1.75, delta: 0.001 },
      { time: 2.0, delta: 0.002 },
      { time: 2.25, delta: 0.001 },
      { time: 2.5, delta: 0.003 },
      { time: 2.75, delta: 0.002 },
      { time: 3.0, delta: 0.004 },
      { time: 3.25, delta: 0.002 },
      { time: 3.5, delta: 0.002 },
      // Active
      { time: 3.75, delta: 0.15 },
    ];

    const segments = detectIdleSegmentsFromSamples(samples, {
      minDurationSeconds: 1.5,
      diffThreshold: 0.012,
      sampleIntervalSeconds: 0.25,
      defaultSpeed: 4,
    });

    expect(segments).toHaveLength(1);
    expect(segments[0].startTime).toBeCloseTo(1.5, 2);
    expect(segments[0].endTime).toBeCloseTo(3.5, 2);
    expect(segments[0].enabled).toBe(true);
    expect(segments[0].speed).toBe(4);
  });

  it('merges adjacent idle spans separated by a tiny gap', () => {
    const samples: FrameDiffSample[] = [];
    for (let t = 0.25; t <= 2.0; t += 0.25) {
      samples.push({ time: t, delta: 0.001 });
    }
    // Single brief spike
    samples.push({ time: 2.25, delta: 0.08 });
    for (let t = 2.5; t <= 4.5; t += 0.25) {
      samples.push({ time: t, delta: 0.001 });
    }

    const segments = detectIdleSegmentsFromSamples(samples, {
      minDurationSeconds: 1.5,
      diffThreshold: 0.012,
      sampleIntervalSeconds: 0.25,
      mergeGapSeconds: 0.3,
    });

    expect(segments).toHaveLength(1);
    expect(segments[0].endTime - segments[0].startTime).toBeGreaterThanOrEqual(4.0);
  });
});

describe('playback speed and effective duration', () => {
  const segments = [{ id: 's1', startTime: 2, endTime: 6, enabled: true, speed: 4 }];

  it('returns multiplied speed only inside enabled idle segments', () => {
    expect(getPlaybackSpeedAtTime(1, segments, true, 4)).toBe(1);
    expect(getPlaybackSpeedAtTime(3.5, segments, true, 4)).toBe(4);
    expect(getPlaybackSpeedAtTime(3.5, segments, false, 4)).toBe(1);
  });

  it('computes accurate trimmed & sped-up duration', () => {
    // 10s clip with 4s idle at 4x saves 3s => 7s total
    expect(estimateEffectiveDuration(0, 10, segments, true, 4)).toBeCloseTo(7, 2);
    expect(estimateEffectiveDuration(0, 10, segments, false, 4)).toBeCloseTo(10, 2);
  });
});
