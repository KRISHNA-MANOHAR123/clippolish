# ClipPolish

Turn raw screen recordings into polished, keynote-style product demos — **100% locally in your browser**.

- **Zero uploads, zero backend:** Your videos never leave your device.
- **Zero cost, zero watermarks:** Static frontend deployable straight to GitHub Pages.
- **CapCut-style 6-tab local editor:** Framing, FX color grading, fade transitions, text/stickers, timed captions + offline translation track, audio/BGM + local Text-to-Speech, and webcam PiP.
- **GitHub-ready exports:** Instant `16:9` / `9:16` MP4/WebM via native `MediaRecorder`, plus `< 10 MB` README GIFs via lazy single-threaded `ffmpeg.wasm` (no `COOP`/`COEP` headers needed).

> **Demo Preview:** _(Replace this line with your 8-second Before/After GIF exported from ClipPolish.)_

---

## Features

| Tab | What's Included |
| :--- | :--- |
| **Frame** | `16:9`, `9:16`, `1:1`, `Auto` presets, padding, corner radius, soft shadow, `macOS` / `Minimal` / `None` window chrome, 8 mesh gradients + solids + custom color picker, zoom strength, easing style, `4×` idle pause speed-up |
| **FX** | 8 color grading presets (`Original`, `Cinema`, `Vivid`, `Warm`, `Cool`, `Mono`, `Vintage`, `Noir`), Brightness/Contrast/Saturation/Blur/Vignette sliders, `0.5×–2×` clip speed, **Fade In / Fade Out** transitions (`0–2.0s`) |
| **Text** | Procedural badges, titles & callouts (`NEW`, `LIVE`, `PRO TIP`, `STEP 1`, `Title`, `Callout`) with editable text & X/Y position |
| **Caps** | Timed subtitle cues on preview & timeline, `.srt`/`.vtt` import/export, live browser speech-to-text (**Dictate**), 4 caption styles, position & font size, offline bilingual translation track |
| **Audio** | Source mute/volume, local Background Music track (`.mp3`/`.wav`/`.m4a`/`.ogg`), and local browser **Text-to-Speech (TTS)** voiceover (`speechSynthesis` with voice picker, rate/pitch sliders, one-click pull from captions) |
| **Cam** | Live webcam PiP recording (`getUserMedia`) or webcam file upload, `circle`/`rounded`/`pill` shape, corner picker, size slider, and mirror toggle |

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Space` | Play / Pause |
| `Z` | Add zoom keyframe at playhead |
| `Delete` / `Backspace` | Remove selected zoom keyframe |
| `Ctrl/Cmd + Z` | Undo (`+ Shift` to Redo) |
| `Ctrl/Cmd + E` | Open Export modal |

---

## Local Setup

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

## Quality Gates

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm audit
```

---

## Deploy to GitHub Pages (Working Guide)

1. **Create a new GitHub repository** named `clippolish` (public or private).
2. **Push this project to `main`:**
   ```bash
   git init
   git add .
   git commit -m "Initial release: ClipPolish"
   git branch -M main
   git remote add origin https://github.com/<your-username>/clippolish.git
   git push -u origin main
   ```
3. **Enable GitHub Pages:**
   - Go to **Settings → Pages → Build and deployment → Source**
   - Select **GitHub Actions**
4. The workflow in [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) automatically runs `typecheck`, `lint`, `test`, `build`, and deploys `dist/` (including self-hosted `dist/ffmpeg/ffmpeg-core.{js,wasm}`).
5. Your live URL will appear at:
   `https://<your-username>.github.io/clippolish/`

> **Optional Hardened Headers:** GitHub Pages automatically serves HTTPS, but cannot set custom HTTP response headers. If you want `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff` sent by the server, deploy the same repo to Cloudflare Pages or Netlify — [`public/_headers`](public/_headers) is already included.

---

## Security, Privacy & Legal

- [LICENSE](LICENSE) — MIT License
- [SECURITY.md](SECURITY.md) — Strict CSP, magic-byte validation, local-only architecture & vulnerability reporting
- [PRIVACY.md](PRIVACY.md) — Zero-data / local-only privacy policy (including DPDP Act, 2023 note)
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) — Open-source attribution including FFmpeg (`@ffmpeg/core`) LGPL/GPL notice
- [CONTRIBUTING.md](CONTRIBUTING.md) — Contribution & quality-gate guidelines
