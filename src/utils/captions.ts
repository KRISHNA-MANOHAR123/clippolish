import type { CaptionCue } from '../types/studio';

function parseTimestamp(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] ?? 0;
}

function formatSrtTimestamp(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = Math.floor(clamped % 60);
  const ms = Math.round((clamped - Math.floor(clamped)) * 1000);
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)},${pad(Math.min(999, ms), 3)}`;
}

function cleanCueText(raw: string): string {
  return raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/<[^>]+>/g, '')
    .trim()
    .slice(0, 220);
}

/**
 * Parses standard SRT or WebVTT subtitle text strictly on the client with zero HTML execution.
 */
export function parseSubtitleText(rawText: string): CaptionCue[] {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/^WEBVTT[^\n]*\n+/i, '');
  const blocks = normalized.split(/\n{2,}/);
  const cues: CaptionCue[] = [];
  let idx = 1;

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) continue;

    const timeLineIndex = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIndex === -1) continue;

    const [startRaw, endRaw] = lines[timeLineIndex].split('-->');
    const startTime = parseTimestamp(startRaw ?? '0');
    const endTime = parseTimestamp((endRaw ?? '0').split(/\s+/)[0] ?? '0');
    if (endTime <= startTime) continue;

    const text = cleanCueText(lines.slice(timeLineIndex + 1).join(' '));
    if (!text) continue;

    cues.push({
      id: `cap-imp-${idx++}-${Math.round(startTime * 10)}`,
      startTime: Number(startTime.toFixed(2)),
      endTime: Number(endTime.toFixed(2)),
      text,
    });
  }

  return cues.sort((a, b) => a.startTime - b.startTime);
}

/**
 * Exports caption cues (original or translated text) as standard SRT.
 */
export function serializeCuesToSrt(cues: CaptionCue[], useTranslation = false): string {
  const sorted = [...cues].sort((a, b) => a.startTime - b.startTime);
  return sorted
    .map((cue, index) => {
      const text = useTranslation && cue.translatedText?.trim() ? cue.translatedText : cue.text;
      return `${index + 1}\n${formatSrtTimestamp(cue.startTime)} --> ${formatSrtTimestamp(cue.endTime)}\n${text}`;
    })
    .join('\n\n');
}

/**
 * Finds the active caption cue at playback timestamp `time`.
 */
export function getActiveCaptionCue(cues: CaptionCue[], time: number): CaptionCue | null {
  for (const cue of cues) {
    if (time >= cue.startTime && time <= cue.endTime) {
      return cue;
    }
  }
  return null;
}

/**
 * Applies pasted translated lines (or full SRT) back onto existing cues cleanly.
 */
export function applyTranslatedLines(cues: CaptionCue[], rawTranslation: string): CaptionCue[] {
  const trimmed = rawTranslation.trim();
  if (!trimmed) return cues;

  if (trimmed.includes('-->')) {
    const parsed = parseSubtitleText(trimmed);
    return cues.map((cue, idx) => ({
      ...cue,
      translatedText: parsed[idx]?.text ?? cue.translatedText,
    }));
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => cleanCueText(l))
    .filter(Boolean);

  return cues.map((cue, idx) => ({
    ...cue,
    translatedText: lines[idx] ?? cue.translatedText,
  }));
}
