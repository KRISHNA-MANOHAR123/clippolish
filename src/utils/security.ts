/**
 * Client-side security & untrusted input validation utilities.
 * - Magic-byte verification (never trusts file extensions or MIME strings alone)
 * - File size guard (warn > 500 MB, hard-stop > 2 GB)
 * - Filename sanitization for safe OS downloads
 */

export const MAX_FILE_SIZE_WARN_BYTES = 500 * 1024 * 1024; // 500 MB
export const MAX_FILE_SIZE_HARD_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB

export type DetectedVideoFormat = 'mp4' | 'mov' | 'webm' | 'unknown';

export interface FileValidationResult {
  valid: boolean;
  detectedFormat: DetectedVideoFormat;
  error?: string;
  warning?: string;
}

const ASCII_FTYP = [0x66, 0x74, 0x79, 0x70]; // "ftyp"
const WEBM_EBML = [0x1a, 0x45, 0xdf, 0xa3]; // Matroska / WebM EBML header
const QUICKTIME_ATOMS = [
  [0x6d, 0x6f, 0x6f, 0x76], // "moov"
  [0x6d, 0x64, 0x61, 0x74], // "mdat"
  [0x77, 0x69, 0x64, 0x65], // "wide"
  [0x66, 0x72, 0x65, 0x65], // "free"
  [0x73, 0x6b, 0x69, 0x70], // "skip"
];

function matchesAt(bytes: Uint8Array, offset: number, signature: number[]): boolean {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  for (let i = offset; i < Math.min(bytes.length, offset + length); i += 1) {
    const code = bytes[i];
    out += code >= 32 && code <= 126 ? String.fromCharCode(code) : '';
  }
  return out;
}

/**
 * Inspects the first 16+ bytes of a buffer to identify supported video containers.
 */
export function detectVideoFormatFromMagicBytes(bytes: Uint8Array): DetectedVideoFormat {
  if (bytes.length < 4) return 'unknown';

  // WebM / Matroska (EBML header: 1A 45 DF A3)
  if (matchesAt(bytes, 0, WEBM_EBML)) {
    return 'webm';
  }

  // ISO BMFF / MP4 / MOV: bytes 4..7 == "ftyp"
  if (bytes.length >= 12 && matchesAt(bytes, 4, ASCII_FTYP)) {
    const majorBrand = readAscii(bytes, 8, 4).toLowerCase();
    if (majorBrand === 'qt  ' || majorBrand.startsWith('qt')) {
      return 'mov';
    }
    return 'mp4';
  }

  // Legacy QuickTime MOV without leading ftyp atom
  if (bytes.length >= 8 && QUICKTIME_ATOMS.some((atom) => matchesAt(bytes, 4, atom))) {
    return 'mov';
  }

  return 'unknown';
}

/**
 * Validates an untrusted user-supplied video File before creating a Blob URL or loading it.
 */
export async function validateVideoFile(file: File): Promise<FileValidationResult> {
  if (file.size <= 0) {
    return {
      valid: false,
      detectedFormat: 'unknown',
      error: 'The selected file is empty (0 bytes).',
    };
  }

  if (file.size > MAX_FILE_SIZE_HARD_BYTES) {
    return {
      valid: false,
      detectedFormat: 'unknown',
      error: 'File exceeds the 2 GB browser safety limit. Trim it first to avoid tab crashes.',
    };
  }

  let headerBytes: Uint8Array;
  try {
    const headerSlice = file.slice(0, 16);
    if (typeof headerSlice.arrayBuffer === 'function') {
      const buffer = await headerSlice.arrayBuffer();
      headerBytes = new Uint8Array(buffer);
    } else {
      const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(new Error('FileReader failed'));
        reader.readAsArrayBuffer(headerSlice);
      });
      headerBytes = new Uint8Array(buffer);
    }
  } catch {
    return {
      valid: false,
      detectedFormat: 'unknown',
      error: 'Unable to read the file header locally.',
    };
  }

  const detectedFormat = detectVideoFormatFromMagicBytes(headerBytes);
  if (detectedFormat === 'unknown') {
    return {
      valid: false,
      detectedFormat: 'unknown',
      error:
        'Unsupported or unrecognized file signature. Please provide a valid .mp4, .mov, or .webm video.',
    };
  }

  const warning =
    file.size > MAX_FILE_SIZE_WARN_BYTES
      ? 'Large video (> 500 MB). Playback works locally, but export may take longer.'
      : undefined;

  return {
    valid: true,
    detectedFormat,
    warning,
  };
}

/**
 * Strips path separators, control characters, reserved OS symbols,
 * and caps filename length so exported files are safe across Windows/macOS/Linux.
 */
export function sanitizeDownloadFilename(
  rawName: string,
  extension: string,
  suffix = 'polished',
): string {
  const safeExt = extension.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'mp4';

  // Remove any directory traversal or path components first
  const baseName = rawName.split(/[\\/]/).pop() ?? 'clip';

  // Strip extension if present
  const withoutExt = baseName.replace(/\.[^.]+$/, '');

  // Strip control chars, reserved OS chars, and collapse whitespace
  const cleaned = withoutExt
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>:"/\\|?*]+/g, '-')
    .replace(/\.+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  const stem = (cleaned || 'clip').slice(0, 64);
  const safeSuffix = suffix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  const fullStem = safeSuffix ? `${stem}-${safeSuffix}` : stem;

  // Guard against Windows reserved device names
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
  const finalStem = reserved.test(fullStem) ? `clip-${fullStem}` : fullStem;

  return `${finalStem}.${safeExt}`;
}

/**
 * Safely strips control chars from user-facing display labels without mutating React text escaping.
 */
export function sanitizeDisplayName(rawName: string, maxLength = 42): string {
  const baseName = rawName.split(/[\\/]/).pop() ?? 'clip';
  // eslint-disable-next-line no-control-regex
  const cleaned = baseName.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!cleaned) return 'untitled-clip';
  if (cleaned.length <= maxLength) return cleaned;
  const extIndex = cleaned.lastIndexOf('.');
  if (extIndex > 0 && cleaned.length - extIndex <= 6) {
    const ext = cleaned.slice(extIndex);
    const keep = Math.max(8, maxLength - ext.length - 1);
    return `${cleaned.slice(0, keep)}…${ext}`;
  }
  return `${cleaned.slice(0, maxLength - 1)}…`;
}
