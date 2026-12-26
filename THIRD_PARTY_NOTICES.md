# Third-Party Notices

ClipPolish itself is released under the [MIT License](LICENSE).

This project bundles or depends on the following open-source software:

## Runtime Dependencies
- **React & React DOM** — MIT License (Meta Platforms, Inc.)
- **Zustand** — MIT License (Poimandres contributors)
- **lucide-react** — ISC License (Lucide contributors)
- **@ffmpeg/ffmpeg & @ffmpeg/util** — MIT License (ffmpeg.wasm contributors)
- **@ffmpeg/core** — Built from **FFmpeg**, which is licensed under the **LGPL v2.1 or later** (some optional codecs/builds may carry GPL terms depending on compile flags). Review the upstream [`@ffmpeg/core`](https://www.npmjs.com/package/@ffmpeg/core) package license and `LICENSE` file in `node_modules/@ffmpeg/core` before redistributing modified binaries or commercial forks.

> **Important Note:** If you redistribute ClipPolish binaries containing `ffmpeg-core.wasm`, ensure compliance with FFmpeg's LGPL/GPL obligations (such as preserving license notices and providing corresponding source availability where required).

## Development & Build Dependencies
- **Vite**, **Vitest**, **TypeScript**, **Tailwind CSS**, **ESLint**, **jsdom** — Licensed under their respective MIT / Apache-2.0 licenses.
