import type { IdleSegment } from '../types/studio';

export interface FrameDiffSample {
  /** Timestamp in seconds */
  time: number;
  /** Mean absolute normalized pixel difference in [0, 1] */
  delta: number;
}

export interface IdleDetectionOptions {
  /** Minimum contiguous duration in seconds to flag as idle (default 1.5s) */
  minDurationSeconds?: number;
  /** Mean absolute delta threshold in [0, 1] below which a frame is considered idle (default 0.012 = 1.2%) */
  diffThreshold?: number;
  /** Sample interval in seconds (default 0.25s => 4 fps) */
  sampleIntervalSeconds?: number;
  /** Speed multiplier assigned to detected spans (default 4x) */
  defaultSpeed?: number;
  /** Optional gap in seconds to bridge/merge adjacent idle spans (default 0.25s) */
  mergeGapSeconds?: number;
}

/**
 * Pure algorithm: computes normalized mean absolute RGB pixel delta between two RGBA buffers.
 */
export function computeMeanPixelDelta(
  prev: Uint8ClampedArray | number[],
  curr: Uint8ClampedArray | number[],
): number {
  const len = Math.min(prev.length, curr.length);
  if (len < 4) return 0;

  let totalDiff = 0;
  let channelCount = 0;

  for (let i = 0; i < len; i += 4) {
    totalDiff += Math.abs(curr[i] - prev[i]);
    totalDiff += Math.abs(curr[i + 1] - prev[i + 1]);
    totalDiff += Math.abs(curr[i + 2] - prev[i + 2]);
    channelCount += 3;
  }

  return channelCount > 0 ? totalDiff / (channelCount * 255) : 0;
}

/**
 * Pure algorithm: turns a list of frame-difference samples into merged contiguous idle segments.
 */
export function detectIdleSegmentsFromSamples(
  samples: FrameDiffSample[],
  options: IdleDetectionOptions = {},
): IdleSegment[] {
  const minDuration = options.minDurationSeconds ?? 1.5;
  const threshold = options.diffThreshold ?? 0.012;
  const interval = options.sampleIntervalSeconds ?? 0.25;
  const defaultSpeed = options.defaultSpeed ?? 4;
  const mergeGap = options.mergeGapSeconds ?? 0.25;

  if (samples.length === 0) return [];

  const sorted = [...samples].sort((a, b) => a.time - b.time);
  const rawSpans: Array<{ startTime: number; endTime: number }> = [];

  let spanStart: number | null = null;
  let lastIdleTime = 0;

  for (const sample of sorted) {
    if (sample.delta <= threshold) {
      if (spanStart === null) {
        spanStart = Math.max(0, sample.time - interval);
      }
      lastIdleTime = sample.time;
    } else if (spanStart !== null) {
      if (lastIdleTime - spanStart >= minDuration) {
        rawSpans.push({ startTime: spanStart, endTime: lastIdleTime });
      }
      spanStart = null;
    }
  }

  if (spanStart !== null && lastIdleTime - spanStart >= minDuration) {
    rawSpans.push({ startTime: spanStart, endTime: lastIdleTime });
  }

  if (rawSpans.length === 0) return [];

  // Merge spans separated by tiny gaps
  const merged: Array<{ startTime: number; endTime: number }> = [rawSpans[0]];
  for (let i = 1; i < rawSpans.length; i += 1) {
    const prev = merged[merged.length - 1];
    const curr = rawSpans[i];
    if (curr.startTime - prev.endTime <= mergeGap) {
      prev.endTime = Math.max(prev.endTime, curr.endTime);
    } else {
      merged.push(curr);
    }
  }

  return merged.map((span, idx) => ({
    id: `idle-${idx + 1}-${Math.round(span.startTime * 10)}`,
    startTime: Number(span.startTime.toFixed(2)),
    endTime: Number(span.endTime.toFixed(2)),
    enabled: true,
    speed: defaultSpeed,
  }));
}

/**
 * Returns the effective playback speed multiplier at a given source timestamp.
 */
export function getPlaybackSpeedAtTime(
  time: number,
  idleSegments: IdleSegment[],
  globalEnabled: boolean,
  globalMultiplier: number,
): number {
  if (!globalEnabled) return 1;
  for (const seg of idleSegments) {
    if (seg.enabled && time >= seg.startTime && time <= seg.endTime) {
      return Math.max(1, seg.speed || globalMultiplier);
    }
  }
  return 1;
}

/**
 * Estimates total exported duration after trim and enabled idle speed-ups.
 */
export function estimateEffectiveDuration(
  trimStart: number,
  trimEnd: number,
  idleSegments: IdleSegment[],
  globalEnabled: boolean,
  globalMultiplier: number,
): number {
  const base = Math.max(0, trimEnd - trimStart);
  if (!globalEnabled || idleSegments.length === 0) return base;

  let saved = 0;
  for (const seg of idleSegments) {
    if (!seg.enabled) continue;
    const overlapStart = Math.max(trimStart, seg.startTime);
    const overlapEnd = Math.min(trimEnd, seg.endTime);
    const overlap = Math.max(0, overlapEnd - overlapStart);
    const speed = Math.max(1, seg.speed || globalMultiplier);
    if (overlap > 0 && speed > 1) {
      saved += overlap * (1 - 1 / speed);
    }
  }

  return Math.max(0.1, base - saved);
}

/**
 * Scans a video file locally using a 64x36 offscreen canvas at ~4 fps
 * to detect frozen/idle spans lasting >= 1.5s. Supports AbortSignal cancellation.
 */
export async function scanVideoForIdleSegments(
  objectUrl: string,
  duration: number,
  options: IdleDetectionOptions = {},
  signal?: AbortSignal,
  onProgress?: (percent: number) => void,
): Promise<{ segments: IdleSegment[]; hotspotTimes: number[] }> {
  const sampleInterval = options.sampleIntervalSeconds ?? 0.25;
  const maxSamples = 240; // Caps scan work on long recordings (~60s at 4fps, widens interval otherwise)
  const effectiveInterval =
    duration > 0 ? Math.max(sampleInterval, duration / maxSamples) : sampleInterval;

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 36;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  if (!ctx) {
    return { segments: [], hotspotTimes: [] };
  }

  const waitEvent = (target: EventTarget, eventName: string) =>
    new Promise<void>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException('Scan cancelled', 'AbortError'));
        return;
      }
      const onDone = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error('Could not decode video frame during idle scan.'));
      };
      const onAbort = () => {
        cleanup();
        reject(new DOMException('Scan cancelled', 'AbortError'));
      };
      const cleanup = () => {
        target.removeEventListener(eventName, onDone);
        target.removeEventListener('error', onError);
        signal?.removeEventListener('abort', onAbort);
      };
      target.addEventListener(eventName, onDone, { once: true });
      target.addEventListener('error', onError, { once: true });
      signal?.addEventListener('abort', onAbort, { once: true });
    });

  try {
    if (video.readyState < 1) {
      await waitEvent(video, 'loadedmetadata');
    }

    const totalDuration = Number.isFinite(duration) && duration > 0 ? duration : video.duration;
    if (!Number.isFinite(totalDuration) || totalDuration <= 0) {
      return { segments: [], hotspotTimes: [] };
    }

    const samples: FrameDiffSample[] = [];
    let prevData: Uint8ClampedArray | null = null;
    const totalSteps = Math.max(1, Math.floor(totalDuration / effectiveInterval));

    for (let step = 0; step <= totalSteps; step += 1) {
      if (signal?.aborted) {
        throw new DOMException('Scan cancelled', 'AbortError');
      }

      const t = Math.min(totalDuration - 0.01, step * effectiveInterval);
      if (t < 0) continue;

      video.currentTime = t;
      await waitEvent(video, 'seeked');

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);

      if (prevData) {
        const delta = computeMeanPixelDelta(prevData, image.data);
        samples.push({ time: t, delta });
      }
      prevData = new Uint8ClampedArray(image.data);

      onProgress?.(Math.min(100, Math.round((step / totalSteps) * 100)));
    }

    const segments = detectIdleSegmentsFromSamples(samples, {
      ...options,
      sampleIntervalSeconds: effectiveInterval,
    });

    // Pick up to 2 high-motion hotspot timestamps spaced apart for Magic Polish hints
    const hotspotTimes: number[] = [];
    const candidates = [...samples]
      .filter((s) => s.delta > 0.045 && s.time > 0.5 && s.time < totalDuration - 1.5)
      .sort((a, b) => b.delta - a.delta);

    for (const c of candidates) {
      if (hotspotTimes.length >= 2) break;
      if (hotspotTimes.every((t) => Math.abs(t - c.time) >= 4.0)) {
        hotspotTimes.push(Number(c.time.toFixed(2)));
      }
    }
    hotspotTimes.sort((a, b) => a - b);

    return { segments, hotspotTimes };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Generates lightweight filmstrip thumbnail data URLs locally via a hidden video + canvas.
 */
export async function generateFilmstripThumbnails(
  objectUrl: string,
  duration: number,
  count = 14,
  signal?: AbortSignal,
): Promise<string[]> {
  if (!Number.isFinite(duration) || duration <= 0) return [];

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  const waitEvent = (eventName: string) =>
    new Promise<void>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException('Thumbnail generation cancelled', 'AbortError'));
        return;
      }
      const onDone = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error('Thumbnail frame error'));
      };
      const onAbort = () => {
        cleanup();
        reject(new DOMException('Thumbnail generation cancelled', 'AbortError'));
      };
      const cleanup = () => {
        video.removeEventListener(eventName, onDone);
        video.removeEventListener('error', onError);
        signal?.removeEventListener('abort', onAbort);
      };
      video.addEventListener(eventName, onDone, { once: true });
      video.addEventListener('error', onError, { once: true });
      signal?.addEventListener('abort', onAbort, { once: true });
    });

  const thumbnails: string[] = [];
  try {
    if (video.readyState < 1) {
      await waitEvent('loadedmetadata');
    }

    for (let i = 0; i < count; i += 1) {
      if (signal?.aborted) break;
      const ratio = count === 1 ? 0.5 : i / (count - 1);
      const t = Math.min(Math.max(0, duration - 0.05), ratio * duration);
      video.currentTime = t;
      await waitEvent('seeked');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      thumbnails.push(canvas.toDataURL('image/jpeg', 0.6));
    }
  } catch {
    // Graceful fallback: return whatever thumbnails were generated
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    canvas.width = 0;
    canvas.height = 0;
  }

  return thumbnails;
}
