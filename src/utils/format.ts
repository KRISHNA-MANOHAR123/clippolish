import type { AspectRatioPreset } from '../types/studio';

export function formatTimecode(seconds: number, includeTenths = true): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return includeTenths ? '00:00.0' : '00:00';
  }
  const totalSeconds = Math.floor(seconds);
  const minutes = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const tenths = Math.floor((seconds - totalSeconds) * 10);

  const mm = String(minutes).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return includeTenths ? `${mm}:${ss}.${tenths}` : `${mm}:${ss}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** exponent;
  if (exponent === 0) return `${Math.round(value)} B`;
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[exponent]}`;
}

export function formatSavingsPercent(originalBytes: number, exportedBytes: number): string {
  if (originalBytes <= 0 || exportedBytes <= 0) return '';
  const diff = originalBytes - exportedBytes;
  const pct = Math.round((Math.abs(diff) / originalBytes) * 100);
  if (diff >= 0) {
    return `${pct}% smaller`;
  }
  return `${pct}% larger`;
}

export function getCanvasDimensions(
  preset: AspectRatioPreset,
  sourceWidth: number,
  sourceHeight: number,
  padding: number,
): { width: number; height: number } {
  const safeW = Math.max(320, sourceWidth || 1280);
  const safeH = Math.max(240, sourceHeight || 720);

  switch (preset) {
    case '16:9':
      return { width: 1920, height: 1080 };
    case '9:16':
      return { width: 1080, height: 1920 };
    case '1:1':
      return { width: 1080, height: 1080 };
    case 'auto':
    default: {
      const targetWidth = Math.min(1920, safeW + padding * 2);
      const scale = targetWidth / (safeW + padding * 2);
      const targetHeight = Math.round((safeH + padding * 2) * scale);
      // Ensure even dimensions for video encoders
      return {
        width: targetWidth % 2 === 0 ? targetWidth : targetWidth + 1,
        height: targetHeight % 2 === 0 ? targetHeight : targetHeight + 1,
      };
    }
  }
}

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}
