# Contributing to ClipPolish

Thanks for contributing! ClipPolish stays **100% client-side, zero-cost, and zero-telemetry** — please keep PRs aligned with those constraints.

## Local Setup

```bash
npm install
npm run dev
```

## Before Opening a Pull Request

Run all quality gates locally:

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm audit
```

## Pull Request Guidelines

- Do not add analytics, external CDN runtime dependencies, tracking scripts, or server uploads.
- Keep `index.html` Content Security Policy (`CSP`) strict (`'self'`, `blob:`, `data:`, `'wasm-unsafe-eval'`).
- Add unit tests under `tests/` for new math, parsing, detection, or security utilities.
- Avoid committing `node_modules/` or `dist/`.
