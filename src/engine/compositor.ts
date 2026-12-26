import type {
  CaptionSettings,
  FrameChromeStyle,
  StudioEditState,
  TextOverlay,
  WebcamSettings,
} from '../types/studio';
import { resolveBackdrop } from '../utils/backdrops';
import { getActiveCaptionCue } from '../utils/captions';
import { clamp } from '../utils/format';
import { buildCanvasFilterString, isDefaultFx } from '../utils/fxPresets';
import { computeClampedCropRect, sampleZoomState, type ZoomSample } from './easing';

export interface FrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  videoX: number;
  videoY: number;
  videoW: number;
  videoH: number;
  chromeH: number;
  radius: number;
}

export interface ComposeFrameOptions {
  ctx: CanvasRenderingContext2D;
  video: HTMLVideoElement;
  webcamVideo?: HTMLVideoElement | null;
  canvasWidth: number;
  canvasHeight: number;
  currentTime: number;
  settings: StudioEditState;
  splitRatio?: number | null;
  reticle?: { x: number; y: number } | null;
}

export interface ComposeFrameResult {
  frameRect: FrameRect;
  zoom: ZoomSample;
}

function getChromeHeight(style: FrameChromeStyle, canvasWidth: number): number {
  if (style === 'none') return 0;
  const scale = clamp(canvasWidth / 1280, 0.55, 1.35);
  return style === 'macos' ? Math.round(34 * scale) : Math.round(18 * scale);
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(59, 130, 246, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.65;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const safeR = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, safeR);
  } else {
    ctx.moveTo(x + safeR, y);
    ctx.lineTo(x + w - safeR, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + safeR);
    ctx.lineTo(x + w, y + h - safeR);
    ctx.quadraticCurveTo(x + w, y + h, x + w - safeR, y + h);
    ctx.lineTo(x + safeR, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - safeR);
    ctx.lineTo(x, y + safeR);
    ctx.quadraticCurveTo(x, y, x + safeR, y);
  }
  ctx.closePath();
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  backdropId: string,
  customColor: string,
): void {
  const preset = resolveBackdrop(backdropId, customColor);
  ctx.save();
  ctx.fillStyle = preset.baseColor ?? preset.color;
  ctx.fillRect(0, 0, width, height);

  if (preset.kind === 'gradient' && preset.stops) {
    const maxDim = Math.max(width, height);
    for (const stop of preset.stops) {
      const gx = stop.cx * width;
      const gy = stop.cy * height;
      const radius = stop.r * maxDim;
      const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, radius);
      const alpha = stop.alpha ?? 0.3;
      grad.addColorStop(0, hexToRgba(stop.color, alpha));
      grad.addColorStop(1, hexToRgba(stop.color, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  }
  ctx.restore();
}

export function computeFrameRect(
  canvasWidth: number,
  canvasHeight: number,
  videoWidth: number,
  videoHeight: number,
  padding: number,
  cornerRadius: number,
  chromeStyle: FrameChromeStyle,
  aspectRatioPreset: StudioEditState['aspectRatio'],
): FrameRect {
  const scaleFactor = clamp(Math.min(canvasWidth, canvasHeight) / 900, 0.5, 1.5);
  const pad = Math.round(clamp(padding, 0, 140) * scaleFactor);
  const chromeH = getChromeHeight(chromeStyle, canvasWidth);
  const availW = Math.max(64, canvasWidth - pad * 2);
  const availH = Math.max(64, canvasHeight - pad * 2 - chromeH);

  const safeVW = Math.max(1, videoWidth || 1280);
  const safeVH = Math.max(1, videoHeight || 720);

  let videoW = availW;
  let videoH = availH;

  if (aspectRatioPreset === '9:16') {
    const targetCardAspect = Math.min(safeVW / safeVH, 0.72);
    if (availW / availH > targetCardAspect) {
      videoH = availH;
      videoW = videoH * targetCardAspect;
    } else {
      videoW = availW;
      videoH = videoW / targetCardAspect;
    }
  } else {
    const srcAspect = safeVW / safeVH;
    if (availW / availH > srcAspect) {
      videoH = availH;
      videoW = videoH * srcAspect;
    } else {
      videoW = availW;
      videoH = videoW / srcAspect;
    }
  }

  const totalW = videoW;
  const totalH = videoH + chromeH;
  const x = Math.round((canvasWidth - totalW) / 2);
  const y = Math.round((canvasHeight - totalH) / 2);
  const radius = Math.round(clamp(cornerRadius, 0, 48) * scaleFactor);

  return {
    x,
    y,
    w: Math.round(totalW),
    h: Math.round(totalH),
    videoX: x,
    videoY: y + chromeH,
    videoW: Math.round(videoW),
    videoH: Math.round(videoH),
    chromeH,
    radius,
  };
}

function drawWindowChrome(
  ctx: CanvasRenderingContext2D,
  frame: FrameRect,
  style: FrameChromeStyle,
  lightBackdrop: boolean,
): void {
  if (style === 'none' || frame.chromeH <= 0) return;

  ctx.save();
  ctx.fillStyle = lightBackdrop ? '#F3F4F6' : '#1B1E25';
  ctx.fillRect(frame.x, frame.y, frame.w, frame.chromeH);

  ctx.fillStyle = lightBackdrop ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)';
  ctx.fillRect(frame.x, frame.y + frame.chromeH - 1, frame.w, 1);

  if (style === 'macos') {
    const dotRadius = clamp(frame.chromeH * 0.16, 3.5, 6);
    const cy = frame.y + frame.chromeH / 2;
    const startX = frame.x + dotRadius * 2.8;
    const gap = dotRadius * 3.1;
    const colors = ['#FF5F57', '#FEBC2E', '#28C840'];

    colors.forEach((color, i) => {
      ctx.beginPath();
      ctx.arc(startX + i * gap, cy, dotRadius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });
  } else if (style === 'minimal') {
    const barW = Math.min(frame.w * 0.22, 120);
    const barH = Math.max(3, Math.round(frame.chromeH * 0.22));
    const bx = frame.x + (frame.w - barW) / 2;
    const by = frame.y + (frame.chromeH - barH) / 2;
    ctx.fillStyle = lightBackdrop ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)';
    drawRoundedRectPath(ctx, bx, by, barW, barH, barH / 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawVignette(
  ctx: CanvasRenderingContext2D,
  frame: FrameRect,
  strengthPct: number,
): void {
  if (strengthPct <= 0) return;
  const alpha = clamp(strengthPct / 100, 0, 1) * 0.72;
  const cx = frame.videoX + frame.videoW / 2;
  const cy = frame.videoY + frame.videoH / 2;
  const inner = Math.min(frame.videoW, frame.videoH) * 0.28;
  const outer = Math.max(frame.videoW, frame.videoH) * 0.72;

  ctx.save();
  const grad = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, `rgba(0,0,0,${alpha})`);
  ctx.fillStyle = grad;
  ctx.fillRect(frame.videoX, frame.videoY, frame.videoW, frame.videoH);
  ctx.restore();
}

function drawWebcamPip(
  ctx: CanvasRenderingContext2D,
  webcamVideo: HTMLVideoElement,
  webcam: WebcamSettings,
  canvasWidth: number,
  canvasHeight: number,
): void {
  if (!webcam.enabled || webcamVideo.readyState < 2) return;

  const baseSize = Math.round(clamp(canvasWidth * webcam.size, 96, 420));
  const w = webcam.shape === 'pill' ? Math.round(baseSize * 1.32) : baseSize;
  const h = webcam.shape === 'pill' ? Math.round(baseSize * 0.86) : baseSize;
  const margin = Math.round(clamp(Math.min(canvasWidth, canvasHeight) * 0.045, 18, 48));

  const x = webcam.corner.includes('right') ? canvasWidth - w - margin : margin;
  const y = webcam.corner.includes('bottom') ? canvasHeight - h - margin : margin;
  const r =
    webcam.shape === 'circle'
      ? Math.min(w, h) / 2
      : webcam.shape === 'pill'
        ? h / 2
        : Math.round(baseSize * 0.16);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = '#0D0E11';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.clip();

  // Center-crop webcam video to fill bubble cleanly
  const vw = webcamVideo.videoWidth || 640;
  const vh = webcamVideo.videoHeight || 480;
  const srcAspect = vw / vh;
  const dstAspect = w / h;
  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;
  if (srcAspect > dstAspect) {
    sw = vh * dstAspect;
    sx = (vw - sw) / 2;
  } else {
    sh = vw / dstAspect;
    sy = (vh - sh) / 2;
  }

  if (webcam.mirror) {
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    ctx.drawImage(webcamVideo, sx, sy, sw, sh, 0, 0, w, h);
  } else {
    ctx.drawImage(webcamVideo, sx, sy, sw, sh, x, y, w, h);
  }
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = webcam.borderColor || '#3B82F6';
  ctx.lineWidth = Math.max(2, Math.round(canvasWidth * 0.0025));
  ctx.stroke();
  ctx.restore();
}

function drawOverlays(
  ctx: CanvasRenderingContext2D,
  overlays: TextOverlay[],
  currentTime: number,
  canvasWidth: number,
  canvasHeight: number,
): void {
  const scale = clamp(canvasWidth / 1280, 0.55, 1.45);
  for (const ov of overlays) {
    if (currentTime < ov.startTime || currentTime > ov.endTime) continue;
    const text = ov.text.trim();
    if (!text) continue;

    ctx.save();
    const cx = ov.x * canvasWidth;
    const cy = ov.y * canvasHeight;

    if (ov.kind === 'badge') {
      const fontSize = Math.round(14 * scale);
      ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
      const metrics = ctx.measureText(text.toUpperCase());
      const px = Math.round(14 * scale);
      const py = Math.round(7 * scale);
      const bw = metrics.width + px * 2;
      const bh = fontSize + py * 2;
      drawRoundedRectPath(ctx, cx - bw / 2, cy - bh / 2, bw, bh, bh / 2);
      ctx.fillStyle = ov.color || '#3B82F6';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text.toUpperCase(), cx, cy + 0.5);
    } else if (ov.kind === 'title') {
      const fontSize = Math.round(30 * scale);
      ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(text, cx, cy);
    } else {
      const fontSize = Math.round(18 * scale);
      ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
      const metrics = ctx.measureText(text);
      const px = Math.round(16 * scale);
      const py = Math.round(9 * scale);
      const bw = metrics.width + px * 2;
      const bh = fontSize + py * 2;
      drawRoundedRectPath(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 10 * scale);
      ctx.fillStyle = 'rgba(13, 14, 17, 0.86)';
      ctx.fill();
      ctx.strokeStyle = ov.color || '#3B82F6';
      ctx.lineWidth = Math.max(1.5, 2 * scale);
      ctx.stroke();
      ctx.fillStyle = '#F4F4F6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cx, cy + 0.5);
    }

    ctx.restore();
  }
}

function drawCaptionCue(
  ctx: CanvasRenderingContext2D,
  captions: CaptionSettings,
  currentTime: number,
  canvasWidth: number,
  canvasHeight: number,
): void {
  if (!captions.enabled || captions.cues.length === 0) return;
  const active = getActiveCaptionCue(captions.cues, currentTime);
  if (!active) return;

  const text =
    captions.showTranslation && active.translatedText?.trim()
      ? active.translatedText.trim()
      : active.text.trim();
  if (!text) return;

  const scale = clamp(canvasWidth / 1280, 0.55, 1.45);
  const fontSize = Math.round(captions.fontSize * scale);
  const maxWidth = canvasWidth * 0.82;

  ctx.save();
  const weight = captions.style === 'bold' || captions.style === 'keynote' ? 700 : 600;
  ctx.font = `${weight} ${fontSize}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Wrap text onto lines cleanly
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);

  const lineHeight = fontSize * 1.28;
  const blockH = lines.length * lineHeight;
  const blockW = Math.max(...lines.map((l) => ctx.measureText(l).width));

  let centerY = canvasHeight - Math.round(canvasHeight * 0.1) - blockH / 2;
  if (captions.position === 'top') {
    centerY = Math.round(canvasHeight * 0.1) + blockH / 2;
  } else if (captions.position === 'center') {
    centerY = canvasHeight / 2;
  }

  const centerX = canvasWidth / 2;

  if (captions.style === 'pill' || captions.style === 'keynote') {
    const padX = Math.round(20 * scale);
    const padY = Math.round(10 * scale);
    drawRoundedRectPath(
      ctx,
      centerX - blockW / 2 - padX,
      centerY - blockH / 2 - padY,
      blockW + padX * 2,
      blockH + padY * 2,
      captions.style === 'pill' ? 999 : 14 * scale,
    );
    ctx.fillStyle =
      captions.style === 'keynote' ? 'rgba(15, 23, 42, 0.88)' : 'rgba(13, 14, 17, 0.82)';
    ctx.fill();
    ctx.strokeStyle =
      captions.style === 'keynote' ? 'rgba(59, 130, 246, 0.55)' : 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = Math.max(1, 1.5 * scale);
    ctx.stroke();
  }

  const startY = centerY - blockH / 2 + lineHeight / 2;
  lines.forEach((l, i) => {
    const ly = startY + i * lineHeight;
    if (captions.style === 'classic' || captions.style === 'bold') {
      ctx.lineWidth = Math.max(3, fontSize * 0.18);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.lineJoin = 'round';
      ctx.strokeText(l, centerX, ly);
    }
    ctx.fillStyle = captions.style === 'bold' ? '#FACC15' : '#FFFFFF';
    ctx.fillText(l, centerX, ly);
  });

  ctx.restore();
}

function drawRawVideo(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  canvasWidth: number,
  canvasHeight: number,
): void {
  const vw = video.videoWidth || 1280;
  const vh = video.videoHeight || 720;
  ctx.save();
  ctx.fillStyle = '#090A0C';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  const srcAspect = vw / vh;
  const dstAspect = canvasWidth / canvasHeight;
  let dw = canvasWidth;
  let dh = canvasHeight;
  if (dstAspect > srcAspect) {
    dw = dh * srcAspect;
  } else {
    dh = dw / srcAspect;
  }
  const dx = (canvasWidth - dw) / 2;
  const dy = (canvasHeight - dh) / 2;
  ctx.drawImage(video, 0, 0, vw, vh, dx, dy, dw, dh);
  ctx.restore();
}

/**
 * Renders a single composited studio frame onto a 2D canvas with:
 * backdrop, shadow, rounded chrome, FX color grading, eased zoom, ripple,
 * webcam PiP bubble, overlays, and burned-in captions.
 */
export function composeFrame(options: ComposeFrameOptions): ComposeFrameResult {
  const {
    ctx,
    video,
    webcamVideo = null,
    canvasWidth,
    canvasHeight,
    currentTime,
    settings,
    splitRatio = null,
    reticle = null,
  } = options;

  const vw = video.videoWidth || 1280;
  const vh = video.videoHeight || 720;

  const frameRect = computeFrameRect(
    canvasWidth,
    canvasHeight,
    vw,
    vh,
    settings.padding,
    settings.cornerRadius,
    settings.chromeStyle,
    settings.aspectRatio,
  );

  const zoom = sampleZoomState(currentTime, settings.zoomKeyframes, settings.easingStyle);
  const backdrop = resolveBackdrop(settings.backdropId, settings.customBackdropColor);
  const lightBackdrop = isLightColor(backdrop.baseColor ?? backdrop.color);

  const renderPolished = () => {
    drawBackdrop(ctx, canvasWidth, canvasHeight, settings.backdropId, settings.customBackdropColor);

    if (settings.shadowEnabled) {
      ctx.save();
      ctx.shadowColor = lightBackdrop ? 'rgba(15, 23, 42, 0.22)' : 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = Math.round(clamp(canvasWidth * 0.045, 24, 68));
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.round(clamp(canvasHeight * 0.022, 10, 28));
      ctx.fillStyle = lightBackdrop ? '#FFFFFF' : '#000000';
      drawRoundedRectPath(ctx, frameRect.x, frameRect.y, frameRect.w, frameRect.h, frameRect.radius);
      ctx.fill();

      ctx.shadowColor = lightBackdrop ? 'rgba(15, 23, 42, 0.12)' : 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    drawRoundedRectPath(ctx, frameRect.x, frameRect.y, frameRect.w, frameRect.h, frameRect.radius);
    ctx.clip();

    drawWindowChrome(ctx, frameRect, settings.chromeStyle, lightBackdrop);

    const dstAspect = frameRect.videoW / Math.max(1, frameRect.videoH);
    const crop = computeClampedCropRect(
      vw,
      vh,
      zoom.scale,
      zoom.centerX,
      zoom.centerY,
      settings.aspectRatio === '9:16' ? dstAspect : undefined,
    );

    if (video.readyState >= 2) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (!isDefaultFx(settings.fx)) {
        ctx.filter = buildCanvasFilterString(settings.fx);
      }
      ctx.drawImage(
        video,
        crop.sx,
        crop.sy,
        crop.sw,
        crop.sh,
        frameRect.videoX,
        frameRect.videoY,
        frameRect.videoW,
        frameRect.videoH,
      );
      ctx.restore();
    } else {
      ctx.fillStyle = '#090A0C';
      ctx.fillRect(frameRect.videoX, frameRect.videoY, frameRect.videoW, frameRect.videoH);
    }

    if (settings.fx.vignette > 0) {
      drawVignette(ctx, frameRect, settings.fx.vignette);
    }

    if (zoom.rippleProgress !== null) {
      const rxNorm = (zoom.rippleX * vw - crop.sx) / crop.sw;
      const ryNorm = (zoom.rippleY * vh - crop.sy) / crop.sh;
      if (rxNorm >= 0 && rxNorm <= 1 && ryNorm >= 0 && ryNorm <= 1) {
        const px = frameRect.videoX + rxNorm * frameRect.videoW;
        const py = frameRect.videoY + ryNorm * frameRect.videoH;
        const p = zoom.rippleProgress;
        const maxR = clamp(Math.min(frameRect.videoW, frameRect.videoH) * 0.065, 18, 56);
        const alpha = (1 - p) * 0.65;

        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, maxR * (0.28 + 0.72 * p), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(59, 130, 246, ${alpha})`;
        ctx.lineWidth = Math.max(2, 3 * (1 - p));
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, py, maxR * 0.16, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(244, 244, 246, ${(1 - p) * 0.45})`;
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();

    ctx.save();
    drawRoundedRectPath(
      ctx,
      frameRect.x + 0.5,
      frameRect.y + 0.5,
      frameRect.w - 1,
      frameRect.h - 1,
      frameRect.radius,
    );
    ctx.strokeStyle = lightBackdrop ? 'rgba(0, 0, 0, 0.12)' : 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Webcam PiP bubble layer
    if (webcamVideo && settings.webcam.enabled) {
      drawWebcamPip(ctx, webcamVideo, settings.webcam, canvasWidth, canvasHeight);
    }

    // Text / Badge overlays layer
    if (settings.overlays.length > 0) {
      drawOverlays(ctx, settings.overlays, currentTime, canvasWidth, canvasHeight);
    }

    // Captions / Subtitles layer
    drawCaptionCue(ctx, settings.captions, currentTime, canvasWidth, canvasHeight);

    // Intro / Outro Fade Transitions (CapCut-style smooth black fade)
    const clipDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    let fadeAlpha = 0;
    if (settings.fx.fadeIn > 0 && currentTime < settings.fx.fadeIn) {
      fadeAlpha = Math.max(fadeAlpha, 1 - clamp(currentTime / settings.fx.fadeIn, 0, 1));
    }
    if (settings.fx.fadeOut > 0 && clipDuration > 0 && currentTime > clipDuration - settings.fx.fadeOut) {
      fadeAlpha = Math.max(
        fadeAlpha,
        1 - clamp((clipDuration - currentTime) / settings.fx.fadeOut, 0, 1),
      );
    }
    if (fadeAlpha > 0.005) {
      ctx.save();
      ctx.fillStyle = `rgba(0, 0, 0, ${fadeAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
      ctx.restore();
    }

    if (reticle) {
      const rx = frameRect.videoX + reticle.x * frameRect.videoW;
      const ry = frameRect.videoY + reticle.y * frameRect.videoH;
      ctx.save();
      ctx.beginPath();
      ctx.arc(rx, ry, 14, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#3B82F6';
      ctx.fill();
      ctx.restore();
    }
  };

  if (splitRatio === null) {
    renderPolished();
  } else {
    const splitX = Math.round(clamp(splitRatio, 0, 1) * canvasWidth);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, canvasHeight);
    ctx.clip();
    drawRawVideo(ctx, video, canvasWidth, canvasHeight);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, 0, canvasWidth - splitX, canvasHeight);
    ctx.clip();
    renderPolished();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = 'rgba(244, 244, 246, 0.9)';
    ctx.fillRect(splitX - 1, 0, 2, canvasHeight);
    ctx.restore();
  }

  return { frameRect, zoom };
}

export function pointerToVideoNormalized(
  canvasX: number,
  canvasY: number,
  frameRect: FrameRect,
): { x: number; y: number } | null {
  if (
    canvasX < frameRect.videoX ||
    canvasX > frameRect.videoX + frameRect.videoW ||
    canvasY < frameRect.videoY ||
    canvasY > frameRect.videoY + frameRect.videoH
  ) {
    return null;
  }
  return {
    x: clamp((canvasX - frameRect.videoX) / Math.max(1, frameRect.videoW), 0, 1),
    y: clamp((canvasY - frameRect.videoY) / Math.max(1, frameRect.videoH), 0, 1),
  };
}
