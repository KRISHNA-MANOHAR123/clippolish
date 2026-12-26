import type {
  ClipMetadata,
  ExportPresetId,
  ExportProgress,
  ExportResult,
  StudioEditState,
} from '../types/studio';
import { sanitizeDownloadFilename } from '../utils/security';
import { composeFrame } from './compositor';
import { estimateEffectiveDuration, getPlaybackSpeedAtTime } from './idleDetector';

export interface ExportJobOptions {
  clip: ClipMetadata;
  settings: StudioEditState;
  preset: ExportPresetId;
  signal?: AbortSignal;
  onProgress?: (progress: ExportProgress) => void;
}

const TEN_MB_LIMIT = 10 * 1024 * 1024;

function chooseRecorderMimeType(): { mimeType: string; extension: string } {
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];

  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', extension: 'webm' };
  }

  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
      return candidate;
    }
  }

  return { mimeType: '', extension: 'webm' };
}

function getPresetDimensions(preset: ExportPresetId, settings: StudioEditState): {
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  aspectRatio: StudioEditState['aspectRatio'];
} {
  switch (preset) {
    case 'vertical-9-16':
      return {
        width: 1080,
        height: 1920,
        fps: 30,
        bitrate: 6_500_000,
        aspectRatio: '9:16',
      };
    case 'readme-gif': {
      const isVertical = settings.aspectRatio === '9:16';
      return {
        width: isVertical ? 540 : 960,
        height: isVertical ? 960 : 540,
        fps: 15,
        bitrate: 3_500_000,
        aspectRatio: isVertical ? '9:16' : '16:9',
      };
    }
    case 'social-16-9':
    default:
      return {
        width: 1920,
        height: 1080,
        fps: 30,
        bitrate: 8_000_000,
        aspectRatio: settings.aspectRatio === 'auto' ? '16:9' : settings.aspectRatio,
      };
  }
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Export cancelled by user.', 'AbortError');
  }
}

/**
 * Renders the composited video into a Blob using native canvas.captureStream + MediaRecorder.
 * Zero downloads, instant client-side export.
 */
async function renderWithMediaRecorder(
  options: ExportJobOptions,
  target: {
    width: number;
    height: number;
    fps: number;
    bitrate: number;
    aspectRatio: StudioEditState['aspectRatio'];
  },
  phaseLabel = 'Rendering video frames',
): Promise<{ blob: Blob; mimeType: string; extension: string; duration: number }> {
  const { clip, settings, signal, onProgress } = options;
  throwIfAborted(signal);

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = clip.objectUrl;

  const canvas = document.createElement('canvas');
  canvas.width = target.width;
  canvas.height = target.height;
  const ctx = canvas.getContext('2d', { alpha: false });

  if (!ctx) {
    throw new Error('Could not initialize 2D canvas compositor for export.');
  }

  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let rafId = 0;
  let onAbort: (() => void) | null = null;

  let videoWebcam: HTMLVideoElement | null = null;
  const cleanup = () => {
    if (onAbort) {
      signal?.removeEventListener('abort', onAbort);
      onAbort = null;
    }
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore stop errors during cleanup
      }
    }
    stream?.getTracks().forEach((track) => track.stop());
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (videoWebcam) {
      videoWebcam.pause();
      videoWebcam.removeAttribute('src');
      videoWebcam.load();
      videoWebcam = null;
    }
    canvas.width = 0;
    canvas.height = 0;
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => {
        video.removeEventListener('loadeddata', onLoaded);
        video.removeEventListener('error', onError);
        resolve();
      };
      const onError = () => {
        video.removeEventListener('loadeddata', onLoaded);
        video.removeEventListener('error', onError);
        reject(new Error('Could not load source video for export.'));
      };
      video.addEventListener('loadeddata', onLoaded, { once: true });
      video.addEventListener('error', onError, { once: true });
      if (video.readyState >= 2) {
        onLoaded();
      }
    });

    throwIfAborted(signal);

    const trimStart = Math.max(0, settings.trimStart);
    const trimEnd = Math.min(clip.duration, settings.trimEnd > trimStart ? settings.trimEnd : clip.duration);
    const sourceSpan = Math.max(0.1, trimEnd - trimStart);
    const effectiveDuration = estimateEffectiveDuration(
      trimStart,
      trimEnd,
      settings.idleSegments,
      settings.idleSpeedUpEnabled,
      settings.idleSpeedMultiplier,
    );

    // Seek to trimStart before starting recording
    video.currentTime = trimStart;
    await new Promise<void>((resolve) => {
      const onSeeked = () => resolve();
      video.addEventListener('seeked', onSeeked, { once: true });
      setTimeout(resolve, 350);
    });

    const effectiveSettings: StudioEditState = {
      ...settings,
      aspectRatio: target.aspectRatio,
    };

    if (settings.webcam.enabled && settings.webcam.objectUrl) {
      videoWebcam = document.createElement('video');
      videoWebcam.muted = true;
      videoWebcam.playsInline = true;
      videoWebcam.preload = 'auto';
      videoWebcam.src = settings.webcam.objectUrl;
      await new Promise<void>((resolve) => {
        if (!videoWebcam || videoWebcam.readyState >= 2) {
          resolve();
          return;
        }
        const onReady = () => resolve();
        videoWebcam.addEventListener('loadeddata', onReady, { once: true });
        videoWebcam.addEventListener('error', onReady, { once: true });
        setTimeout(resolve, 600);
      });
    }

    // Draw initial frame so captureStream has clean content immediately
    composeFrame({
      ctx,
      video,
      webcamVideo: videoWebcam,
      canvasWidth: target.width,
      canvasHeight: target.height,
      currentTime: trimStart,
      settings: effectiveSettings,
    });

    const { mimeType } = chooseRecorderMimeType();
    stream = canvas.captureStream(target.fps);
    const chunks: BlobPart[] = [];

    const recorderOptions: MediaRecorderOptions = {
      videoBitsPerSecond: target.bitrate,
    };
    if (mimeType) {
      recorderOptions.mimeType = mimeType;
    }

    let usedFallbackRecorder = false;
    try {
      recorder = new MediaRecorder(stream, recorderOptions);
    } catch {
      // Clean fallback to browser default codec (usually WebM)
      usedFallbackRecorder = true;
      recorder = new MediaRecorder(stream);
    }

    const donePromise = new Promise<Blob>((resolve, reject) => {
      if (!recorder) {
        reject(new Error('MediaRecorder is unavailable in this browser.'));
        return;
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      recorder.onerror = () => {
        reject(new Error('Encoding failed during MediaRecorder capture.'));
      };

      recorder.onstop = () => {
        const finalType =
          recorder?.mimeType || (!usedFallbackRecorder ? mimeType : '') || 'video/webm';
        resolve(new Blob(chunks, { type: finalType }));
      };

      onAbort = () => {
        reject(new DOMException('Export cancelled by user.', 'AbortError'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
    });

    recorder.start(150);
    await video.play();
    if (videoWebcam) {
      videoWebcam.currentTime = trimStart;
      videoWebcam.play().catch(() => {
        // Ignore autoplay restrictions on secondary muted webcam element
      });
    }

    await new Promise<void>((resolve, reject) => {
      const tick = () => {
        if (signal?.aborted) {
          reject(new DOMException('Export cancelled by user.', 'AbortError'));
          return;
        }

        const current = video.currentTime;
        const idleSpeed = getPlaybackSpeedAtTime(
          current,
          settings.idleSegments,
          settings.idleSpeedUpEnabled,
          settings.idleSpeedMultiplier,
        );
        const targetSpeed = Math.max(0.5, idleSpeed > 1 ? idleSpeed : settings.fx.playbackRate);
        if (Math.abs(video.playbackRate - targetSpeed) > 0.05) {
          video.playbackRate = targetSpeed;
        }
        if (videoWebcam && Math.abs(videoWebcam.playbackRate - targetSpeed) > 0.05) {
          videoWebcam.playbackRate = targetSpeed;
        }

        composeFrame({
          ctx,
          video,
          webcamVideo: videoWebcam,
          canvasWidth: target.width,
          canvasHeight: target.height,
          currentTime: current,
          settings: effectiveSettings,
        });

        const pct = Math.min(99, Math.round(((current - trimStart) / sourceSpan) * 100));
        onProgress?.({
          phase: 'rendering',
          percent: pct,
          message: `${phaseLabel} (${pct}%)`,
        });

        if (current >= trimEnd - 0.03 || video.ended) {
          resolve();
          return;
        }

        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
    });

    video.pause();
    if (recorder.state === 'recording') {
      try {
        recorder.requestData();
      } catch {
        // Ignore if requestData is unsupported in this state
      }
      await new Promise((r) => setTimeout(r, 80));
      recorder.stop();
    } else if (recorder.state !== 'inactive') {
      recorder.stop();
    }

    const blob = await donePromise;
    if (!blob || blob.size === 0) {
      throw new Error(
        'Export produced an empty file (0 bytes). Try disabling idle speed-up on very short clips and retry.',
      );
    }
    const finalMime =
      blob.type || recorder?.mimeType || (!usedFallbackRecorder ? mimeType : '') || 'video/webm';
    const finalExt = finalMime.toLowerCase().includes('mp4') ? 'mp4' : 'webm';

    return { blob, mimeType: finalMime, extension: finalExt, duration: effectiveDuration };
  } finally {
    cleanup();
  }
}

/**
 * Lazy-loads single-threaded @ffmpeg/core from the app's own origin ('self')
 * so NO SharedArrayBuffer, NO COOP/COEP headers, and NO external CDNs are required.
 * Works out of the box on GitHub Pages under strict CSP.
 */
async function convertWebmToReadmeGif(
  sourceBlob: Blob,
  isVertical: boolean,
  signal?: AbortSignal,
  onProgress?: (progress: ExportProgress) => void,
): Promise<{ blob: Blob; width: number; height: number; fps: number }> {
  throwIfAborted(signal);

  onProgress?.({
    phase: 'encoding',
    percent: 10,
    message: 'Loading local GIF encoder (single-threaded ffmpeg.wasm)…',
  });

  const { FFmpeg } = await import('@ffmpeg/ffmpeg');
  const { fetchFile } = await import('@ffmpeg/util');

  const ffmpeg = new FFmpeg();
  const baseUrl = new URL(import.meta.env.BASE_URL || './', window.location.href).href;
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  try {
    await ffmpeg.load({
      coreURL: `${normalizedBase}ffmpeg/ffmpeg-core.js`,
      wasmURL: `${normalizedBase}ffmpeg/ffmpeg-core.wasm`,
    });

    throwIfAborted(signal);

    const inputName = 'input.video';
    const paletteName = 'palette.png';
    const outputName = 'output.gif';
    await ffmpeg.writeFile(inputName, await fetchFile(sourceBlob));

    // Adaptive quality ladder to stay strictly under GitHub's 10 MB README attachment limit
    const attempts = isVertical
      ? [
          { width: 540, height: 960, fps: 14, colors: 192 },
          { width: 450, height: 800, fps: 12, colors: 160 },
          { width: 405, height: 720, fps: 11, colors: 128 },
          { width: 360, height: 640, fps: 10, colors: 96 },
        ]
      : [
          { width: 960, height: 540, fps: 14, colors: 192 },
          { width: 800, height: 450, fps: 12, colors: 160 },
          { width: 720, height: 405, fps: 11, colors: 128 },
          { width: 640, height: 360, fps: 10, colors: 96 },
        ];

    for (let i = 0; i < attempts.length; i += 1) {
      throwIfAborted(signal);
      const attempt = attempts[i];
      onProgress?.({
        phase: 'optimizing',
        percent: 25 + Math.round((i / attempts.length) * 65),
        message: `Optimizing README GIF (${attempt.width}×${attempt.height} · ${attempt.fps} fps)…`,
      });

      const scaleFilter = isVertical
        ? `fps=${attempt.fps},scale=-1:${attempt.height}:flags=lanczos`
        : `fps=${attempt.fps},scale=${attempt.width}:-1:flags=lanczos`;

      await ffmpeg.exec([
        '-y',
        '-i',
        inputName,
        '-vf',
        `${scaleFilter},palettegen=max_colors=${attempt.colors}:stats_mode=diff`,
        paletteName,
      ]);

      throwIfAborted(signal);

      await ffmpeg.exec([
        '-y',
        '-i',
        inputName,
        '-i',
        paletteName,
        '-lavfi',
        `${scaleFilter}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3`,
        '-loop',
        '0',
        outputName,
      ]);

      const data = await ffmpeg.readFile(outputName);
      const uint8 = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
      const gifBlob = new Blob([uint8], { type: 'image/gif' });

      if (gifBlob.size <= TEN_MB_LIMIT || i === attempts.length - 1) {
        return {
          blob: gifBlob,
          width: attempt.width,
          height: attempt.height,
          fps: attempt.fps,
        };
      }
    }

    throw new Error('Could not generate GIF output.');
  } finally {
    try {
      ffmpeg.terminate();
    } catch {
      // Ignore termination errors
    }
  }
}

/**
 * Main export entry point supporting 16:9 Social, 9:16 Vertical, and <10 MB README GIF.
 */
export async function exportPolishedClip(options: ExportJobOptions): Promise<ExportResult> {
  const { clip, settings, preset, signal, onProgress } = options;
  const target = getPresetDimensions(preset, settings);

  onProgress?.({
    phase: 'preparing',
    percent: 2,
    message: 'Preparing local compositor…',
  });

  if (preset === 'readme-gif') {
    const intermediate = await renderWithMediaRecorder(
      options,
      target,
      'Capturing frames for GIF',
    );
    const gif = await convertWebmToReadmeGif(
      intermediate.blob,
      target.aspectRatio === '9:16',
      signal,
      onProgress,
    );
    const fileName = sanitizeDownloadFilename(clip.fileName, 'gif', 'readme');
    const url = URL.createObjectURL(gif.blob);

    onProgress?.({ phase: 'done', percent: 100, message: 'README GIF ready!' });

    return {
      blob: gif.blob,
      url,
      fileName,
      mimeType: 'image/gif',
      originalSize: clip.originalSize,
      exportedSize: gif.blob.size,
      width: gif.width,
      height: gif.height,
      duration: intermediate.duration,
      preset,
      underTenMb: gif.blob.size < TEN_MB_LIMIT,
    };
  }

  const rendered = await renderWithMediaRecorder(options, target, 'Exporting polished video');
  const suffix = preset === 'vertical-9-16' ? 'vertical' : 'polished';
  const fileName = sanitizeDownloadFilename(clip.fileName, rendered.extension, suffix);
  const url = URL.createObjectURL(rendered.blob);

  onProgress?.({ phase: 'done', percent: 100, message: 'Export ready!' });

  return {
    blob: rendered.blob,
    url,
    fileName,
    mimeType: rendered.mimeType,
    originalSize: clip.originalSize,
    exportedSize: rendered.blob.size,
    width: target.width,
    height: target.height,
    duration: rendered.duration,
    preset,
    underTenMb: rendered.blob.size < TEN_MB_LIMIT,
  };
}
