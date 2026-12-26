# Security Policy

## Architecture & Guarantees

ClipPolish is a **100% client-side, static web application** with no backend, no database, no authentication, and no telemetry.

- **Zero uploads:** Videos are processed exclusively in the user's browser via HTML5 Canvas, `MediaRecorder`, and single-threaded `ffmpeg.wasm`.
- **Strict Content Security Policy (CSP):** `index.html` enforces `default-src 'self'`, `script-src 'self' 'wasm-unsafe-eval' blob:`, `connect-src 'self' blob: data:`, `object-src 'none'`, and `form-action 'none'`.
- **Self-hosted WebAssembly:** `@ffmpeg/core` files (`ffmpeg-core.js`, `ffmpeg-core.wasm`) are bundled directly into `dist/ffmpeg/` — no external CDN requests are made at runtime.
- **Untrusted file validation:** Inputs are checked using magic-byte container signatures (`ftyp` / QuickTime atoms for MP4/MOV, `1A 45 DF A3` for WebM) rather than relying solely on file extensions or MIME strings.
- **Safe exports:** Output filenames are sanitized against path traversal, control characters, OS-reserved names, and excessive length.
- **Memory & stream hygiene:** Object URLs are revoked on clip replacement, dismissal, and unmount. Screen-recording streams stop all tracks in a `finally` block. Long-running scans and exports support `AbortSignal` cancellation.

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `main` (latest) | Yes |

## Reporting a Vulnerability

If you discover a security vulnerability, please **do not** open a public issue with exploit details.

Instead, use GitHub's **Private Vulnerability Reporting** ("Security" tab → "Report a vulnerability") on this repository, and include:

1. A clear description of the issue and its potential impact.
2. Steps to reproduce (browser version and OS).
3. Any suggested fix, if available.

We aim to acknowledge reports within 72 hours.
