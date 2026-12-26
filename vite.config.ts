import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Serves & copies single-threaded @ffmpeg/core files from node_modules
 * so GIF export runs 100% locally under strict CSP with zero CDN calls.
 */
function copyFfmpegCorePlugin(): Plugin {
  const srcDir = path.resolve(__dirname, 'node_modules/@ffmpeg/core/dist/esm');
  const files = ['ffmpeg-core.js', 'ffmpeg-core.wasm'];

  return {
    name: 'copy-ffmpeg-core',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const reqUrl = (req.url ?? '').split('?')[0];
        const match = files.find((file) => reqUrl.endsWith(`/ffmpeg/${file}`));
        if (!match) {
          next();
          return;
        }
        const filePath = path.join(srcDir, match);
        if (!fs.existsSync(filePath)) {
          next();
          return;
        }
        res.setHeader(
          'Content-Type',
          match.endsWith('.wasm') ? 'application/wasm' : 'text/javascript',
        );
        res.end(fs.readFileSync(filePath));
      });
    },
    writeBundle(options) {
      const outDir = options.dir
        ? path.resolve(options.dir, 'ffmpeg')
        : path.resolve(__dirname, 'dist/ffmpeg');
      if (!fs.existsSync(srcDir)) return;
      fs.mkdirSync(outDir, { recursive: true });
      for (const file of files) {
        const src = path.join(srcDir, file);
        const dest = path.join(outDir, file);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, dest);
        }
      }
    },
  };
}

// Dynamic base path for GitHub Pages (set GITHUB_PAGES_BASE=/repo-name/ in CI)
const base = process.env.GITHUB_PAGES_BASE || './';

export default defineConfig({
  base,
  plugins: [react(), tailwindcss(), copyFfmpegCorePlugin()],
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.test.ts'],
  },
});
