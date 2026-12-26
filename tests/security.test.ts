import { describe, expect, it } from 'vitest';
import {
  detectVideoFormatFromMagicBytes,
  sanitizeDisplayName,
  sanitizeDownloadFilename,
  validateVideoFile,
} from '../src/utils/security';

describe('detectVideoFormatFromMagicBytes', () => {
  it('recognizes MP4 ftyp header', () => {
    const bytes = new Uint8Array([
      0x00, 0x00, 0x00, 0x18,
      0x66, 0x74, 0x79, 0x70, // "ftyp"
      0x69, 0x73, 0x6f, 0x6d, // "isom"
      0x00, 0x00, 0x02, 0x00,
    ]);
    expect(detectVideoFormatFromMagicBytes(bytes)).toBe('mp4');
  });

  it('recognizes QuickTime MOV header', () => {
    const bytes = new Uint8Array([
      0x00, 0x00, 0x00, 0x14,
      0x66, 0x74, 0x79, 0x70, // "ftyp"
      0x71, 0x74, 0x20, 0x20, // "qt  "
      0x00, 0x00, 0x00, 0x00,
    ]);
    expect(detectVideoFormatFromMagicBytes(bytes)).toBe('mov');
  });

  it('recognizes WebM EBML header', () => {
    const bytes = new Uint8Array([
      0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00, 0x00, 0x00,
    ]);
    expect(detectVideoFormatFromMagicBytes(bytes)).toBe('webm');
  });

  it('rejects disguised non-video payloads (e.g. HTML or PNG)', () => {
    const html = new TextEncoder().encode('<html><script>alert(1)</script></html>');
    expect(detectVideoFormatFromMagicBytes(html)).toBe('unknown');

    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(detectVideoFormatFromMagicBytes(png)).toBe('unknown');
  });
});

describe('validateVideoFile', () => {
  it('rejects files with spoofed .mp4 extension and invalid magic bytes', async () => {
    const fakeFile = new File(['not a real video'], 'evil.mp4', { type: 'video/mp4' });
    const result = await validateVideoFile(fakeFile);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Unsupported');
  });

  it('rejects empty files', async () => {
    const empty = new File([], 'empty.webm', { type: 'video/webm' });
    const result = await validateVideoFile(empty);
    expect(result.valid).toBe(false);
  });

  it('accepts valid WebM bytes', async () => {
    const webmBytes = new Uint8Array([
      0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81,
      0x01, 0x42, 0xf7, 0x81, 0x01, 0x42, 0xf2, 0x81,
    ]);
    const file = new File([webmBytes], 'demo.webm', { type: 'video/webm' });
    const result = await validateVideoFile(file);
    expect(result.valid).toBe(true);
    expect(result.detectedFormat).toBe('webm');
  });
});

describe('sanitizeDownloadFilename', () => {
  it('strips path traversal, control chars, and OS-unsafe characters', () => {
    expect(sanitizeDownloadFilename('../../etc/passwd<script>.mp4', 'mp4')).toBe(
      'passwd-script-polished.mp4',
    );
    expect(sanitizeDownloadFilename('my\u0000demo:2026?.mov', 'gif', 'readme')).toBe(
      'mydemo-2026-readme.gif',
    );
  });

  it('handles Windows reserved names and empty stems safely', () => {
    expect(sanitizeDownloadFilename('CON.mp4', 'mp4', '')).toBe('clip-CON.mp4');
    expect(sanitizeDownloadFilename('////', 'webm', 'polished')).toBe('clip-polished.webm');
  });

  it('caps excessively long filenames', () => {
    const longName = `${'a'.repeat(180)}.mp4`;
    const out = sanitizeDownloadFilename(longName, 'mp4', 'polished');
    expect(out.length).toBeLessThanOrEqual(80);
    expect(out.endsWith('-polished.mp4')).toBe(true);
  });
});

describe('sanitizeDisplayName', () => {
  it('removes control chars and preserves readable extension on truncation', () => {
    expect(sanitizeDisplayName('dir/sub/demo\u0007.mov')).toBe('demo.mov');
    const long = sanitizeDisplayName('a-very-long-recording-file-name-for-product-launch.mp4', 28);
    expect(long.endsWith('.mp4')).toBe(true);
    expect(long.length).toBeLessThanOrEqual(28);
  });
});
