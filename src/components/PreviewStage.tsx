import { useCallback, useEffect, useRef, useState } from 'react';
import { Columns2, Maximize2, Pause, Play, Volume2, VolumeX, ZoomIn } from 'lucide-react';
import {
  composeFrame,
  pointerToVideoNormalized,
  type FrameRect,
} from '../engine/compositor';
import { getPlaybackSpeedAtTime } from '../engine/idleDetector';
import { useStudioStore } from '../store/useStudioStore';
import { formatTimecode, getCanvasDimensions } from '../utils/format';

export function PreviewStage() {
  const clip = useStudioStore((s) => s.clip);
  const aspectRatio = useStudioStore((s) => s.aspectRatio);
  const padding = useStudioStore((s) => s.padding);
  const cornerRadius = useStudioStore((s) => s.cornerRadius);
  const shadowEnabled = useStudioStore((s) => s.shadowEnabled);
  const chromeStyle = useStudioStore((s) => s.chromeStyle);
  const backdropId = useStudioStore((s) => s.backdropId);
  const customBackdropColor = useStudioStore((s) => s.customBackdropColor);
  const zoomStrength = useStudioStore((s) => s.zoomStrength);
  const easingStyle = useStudioStore((s) => s.easingStyle);
  const idleSpeedUpEnabled = useStudioStore((s) => s.idleSpeedUpEnabled);
  const idleSpeedMultiplier = useStudioStore((s) => s.idleSpeedMultiplier);
  const trimStart = useStudioStore((s) => s.trimStart);
  const trimEnd = useStudioStore((s) => s.trimEnd);
  const zoomKeyframes = useStudioStore((s) => s.zoomKeyframes);
  const idleSegments = useStudioStore((s) => s.idleSegments);
  const fx = useStudioStore((s) => s.fx);
  const captions = useStudioStore((s) => s.captions);
  const overlays = useStudioStore((s) => s.overlays);
  const webcam = useStudioStore((s) => s.webcam);
  const muted = useStudioStore((s) => s.muted);
  const volume = useStudioStore((s) => s.volume);
  const bgmUrl = useStudioStore((s) => s.bgmUrl);
  const bgmVolume = useStudioStore((s) => s.bgmVolume);
  const currentTime = useStudioStore((s) => s.currentTime);
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const compareSplit = useStudioStore((s) => s.compareSplit);
  const splitRatio = useStudioStore((s) => s.splitRatio);
  const fitMode = useStudioStore((s) => s.fitMode);
  const selectedZoomId = useStudioStore((s) => s.selectedZoomId);

  const setCurrentTime = useStudioStore((s) => s.setCurrentTime);
  const setIsPlaying = useStudioStore((s) => s.setIsPlaying);
  const togglePlaying = useStudioStore((s) => s.togglePlaying);
  const setCompareSplit = useStudioStore((s) => s.setCompareSplit);
  const setSplitRatio = useStudioStore((s) => s.setSplitRatio);
  const setFitMode = useStudioStore((s) => s.setFitMode);
  const setMuted = useStudioStore((s) => s.setMuted);
  const addZoomKeyframe = useStudioStore((s) => s.addZoomKeyframe);

  const videoRef = useRef<HTMLVideoElement>(null);
  const webcamVideoRef = useRef<HTMLVideoElement>(null);
  const bgmAudioRef = useRef<HTMLAudioElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRectRef = useRef<FrameRect | null>(null);
  const isDraggingSplitRef = useRef(false);
  const hoverReticleRef = useRef<{ x: number; y: number } | null>(null);
  const selectedZoomIdRef = useRef<string | null>(selectedZoomId);
  const lastReportedTimeRef = useRef(-1);
  const lastActiveSpeedRef = useRef(1);
  const [activeSpeed, setActiveSpeed] = useState(1);

  useEffect(() => {
    selectedZoomIdRef.current = selectedZoomId;
  }, [selectedZoomId]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted;
    video.volume = volume;
  }, [muted, volume]);

  useEffect(() => {
    const audio = bgmAudioRef.current;
    if (!audio) return;
    audio.volume = bgmVolume;
  }, [bgmVolume]);

  useEffect(() => {
    const audio = bgmAudioRef.current;
    if (!audio || !bgmUrl) return;
    if (isPlaying) {
      audio.play().catch(() => {
        // Ignore autoplay restrictions
      });
    } else {
      audio.pause();
    }
  }, [isPlaying, bgmUrl]);

  // Sync video & webcam playback state
  useEffect(() => {
    const video = videoRef.current;
    const webcamEl = webcamVideoRef.current;
    if (!video || !clip) return;

    if (isPlaying) {
      const effectiveEnd = trimEnd > trimStart ? trimEnd : clip.duration;
      if (video.currentTime >= effectiveEnd - 0.05 || video.currentTime < trimStart) {
        video.currentTime = trimStart;
        if (webcamEl && webcam.enabled) webcamEl.currentTime = trimStart;
      }
      video.play().catch(() => {
        setIsPlaying(false);
      });
      if (webcamEl && webcam.enabled && webcam.objectUrl) {
        webcamEl.play().catch(() => {
          // Secondary muted webcam playback is best-effort
        });
      }
    } else {
      video.pause();
      webcamEl?.pause();
    }
  }, [isPlaying, clip, trimStart, trimEnd, webcam.enabled, webcam.objectUrl, setIsPlaying]);

  // Seek video & webcam when scrubbing timeline while paused
  useEffect(() => {
    const video = videoRef.current;
    const webcamEl = webcamVideoRef.current;
    if (!video || isPlaying) return;
    if (Math.abs(video.currentTime - currentTime) > 0.04) {
      try {
        video.currentTime = currentTime;
        if (webcamEl && webcam.enabled && webcam.objectUrl) {
          webcamEl.currentTime = currentTime;
        }
      } catch {
        // Ignore seek before metadata is loaded
      }
    }
  }, [currentTime, isPlaying, webcam.enabled, webcam.objectUrl]);

  // Continuous 60fps canvas compositor loop
  useEffect(() => {
    if (!clip) return;
    let rafId = 0;
    const dims = getCanvasDimensions(aspectRatio, clip.width, clip.height, padding);

    const render = () => {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video) {
        rafId = requestAnimationFrame(render);
        return;
      }

      if (canvas.width !== dims.width || canvas.height !== dims.height) {
        canvas.width = dims.width;
        canvas.height = dims.height;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const t = video.currentTime;
      const idleSpeed = getPlaybackSpeedAtTime(
        t,
        idleSegments,
        idleSpeedUpEnabled,
        idleSpeedMultiplier,
      );
      const effectiveSpeed = Math.max(0.5, idleSpeed > 1 ? idleSpeed : fx.playbackRate);

      if (isPlaying) {
        const effectiveEnd = trimEnd > trimStart ? trimEnd : clip.duration;
        if (t >= effectiveEnd || video.ended) {
          video.currentTime = trimStart;
          if (webcamVideoRef.current && webcam.enabled) {
            webcamVideoRef.current.currentTime = trimStart;
          }
          lastReportedTimeRef.current = trimStart;
          setCurrentTime(trimStart);
        } else if (Math.abs(t - lastReportedTimeRef.current) > 0.06) {
          lastReportedTimeRef.current = t;
          setCurrentTime(t);
        }

        if (Math.abs(video.playbackRate - effectiveSpeed) > 0.05) {
          video.playbackRate = effectiveSpeed;
        }
        if (
          webcamVideoRef.current &&
          Math.abs(webcamVideoRef.current.playbackRate - effectiveSpeed) > 0.05
        ) {
          webcamVideoRef.current.playbackRate = effectiveSpeed;
        }
      }

      if (idleSpeed !== lastActiveSpeedRef.current) {
        lastActiveSpeedRef.current = idleSpeed;
        setActiveSpeed(idleSpeed);
      }

      const settings = {
        aspectRatio,
        padding,
        cornerRadius,
        shadowEnabled,
        chromeStyle,
        backdropId,
        customBackdropColor,
        zoomStrength,
        easingStyle,
        idleSpeedUpEnabled,
        idleSpeedMultiplier,
        trimStart,
        trimEnd,
        zoomKeyframes,
        idleSegments,
        fx,
        captions,
        overlays,
        webcam,
        muted,
        volume,
      };

      const activeSelectedId = selectedZoomIdRef.current;
      const selectedKf = activeSelectedId
        ? zoomKeyframes.find((k) => k.id === activeSelectedId)
        : null;

      const showSelectedReticle =
        !isPlaying && selectedKf && t >= selectedKf.startTime - 0.1 && t <= selectedKf.endTime + 0.1
          ? { x: selectedKf.centerX, y: selectedKf.centerY }
          : null;

      const { frameRect } = composeFrame({
        ctx,
        video,
        webcamVideo: webcamVideoRef.current,
        canvasWidth: canvas.width,
        canvasHeight: canvas.height,
        currentTime: t,
        settings,
        splitRatio: compareSplit ? splitRatio : null,
        reticle: hoverReticleRef.current ?? showSelectedReticle,
      });

      frameRectRef.current = frameRect;
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [
    clip,
    aspectRatio,
    padding,
    cornerRadius,
    shadowEnabled,
    chromeStyle,
    backdropId,
    customBackdropColor,
    zoomStrength,
    easingStyle,
    idleSpeedUpEnabled,
    idleSpeedMultiplier,
    trimStart,
    trimEnd,
    zoomKeyframes,
    idleSegments,
    fx,
    captions,
    overlays,
    webcam,
    muted,
    volume,
    isPlaying,
    compareSplit,
    splitRatio,
    setCurrentTime,
  ]);

  const toCanvasCoords = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * canvas.width;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * canvas.height;
    return { x, y, normX: (clientX - rect.left) / Math.max(1, rect.width) };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvasCoords(e.clientX, e.clientY);
    if (!pt) return;

    if (compareSplit && isDraggingSplitRef.current) {
      setSplitRatio(pt.normX);
      return;
    }

    if (compareSplit) {
      hoverReticleRef.current = null;
      return;
    }

    const frameRect = frameRectRef.current;
    if (!frameRect) return;
    hoverReticleRef.current = pointerToVideoNormalized(pt.x, pt.y, frameRect);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!compareSplit) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    if (!pt) return;
    isDraggingSplitRef.current = true;
    setSplitRatio(pt.normX);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isDraggingSplitRef.current) {
      isDraggingSplitRef.current = false;
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (compareSplit) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    const frameRect = frameRectRef.current;
    if (!pt || !frameRect) return;
    const norm = pointerToVideoNormalized(pt.x, pt.y, frameRect);
    if (!norm) return;
    addZoomKeyframe(norm.x, norm.y);
  };

  if (!clip) return null;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden bg-[#0D0E11] px-4 pt-4 pb-16 sm:px-6">
      <video
        ref={videoRef}
        src={clip.objectUrl}
        muted={muted}
        playsInline
        preload="auto"
        className="pointer-events-none fixed h-px w-px opacity-0"
      />
      {webcam.objectUrl && (
        <video
          ref={webcamVideoRef}
          src={webcam.objectUrl}
          muted
          loop
          playsInline
          preload="auto"
          className="pointer-events-none fixed h-px w-px opacity-0"
        />
      )}
      {bgmUrl && <audio ref={bgmAudioRef} src={bgmUrl} loop preload="auto" className="hidden" />}

      <div
        className={`relative flex max-h-full max-w-full items-center justify-center overflow-hidden rounded-xl border border-white/[0.08] bg-[#090A0D] shadow-2xl ${
          fitMode ? 'h-full w-auto' : 'h-auto w-full'
        }`}
      >
        <canvas
          ref={canvasRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => {
            hoverReticleRef.current = null;
          }}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onClick={handleCanvasClick}
          className={`block max-h-full max-w-full object-contain ${
            compareSplit ? 'cursor-ew-resize' : 'cursor-crosshair'
          }`}
          style={{
            maxHeight: 'calc(100vh - 260px)',
          }}
        />

        {compareSplit && (
          <>
            <span className="pointer-events-none absolute top-3 left-3 rounded bg-black/65 px-2 py-0.5 text-[10px] font-medium tracking-wide text-[#F4F4F6] uppercase backdrop-blur">
              Before
            </span>
            <span className="pointer-events-none absolute top-3 right-3 rounded bg-[#3B82F6]/85 px-2 py-0.5 text-[10px] font-medium tracking-wide text-white uppercase backdrop-blur">
              After
            </span>
          </>
        )}

        {activeSpeed > 1 && isPlaying && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full border border-[#F59E0B]/40 bg-[#15171C]/90 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#F59E0B] tabular-nums backdrop-blur">
            Skipping pause · {activeSpeed}×
          </div>
        )}
      </div>

      {!compareSplit && zoomKeyframes.length === 0 && (
        <div className="pointer-events-none mt-2 flex items-center gap-1.5 text-[11px] text-[#8E929B]">
          <ZoomIn className="h-3 w-3 text-[#3B82F6]" strokeWidth={1.5} />
          <span>Click anywhere on the preview to add a smooth zoom target</span>
        </div>
      )}

      {/* Floating bottom transport pill */}
      <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/[0.1] bg-[#15171C]/95 px-2 py-1.5 shadow-xl backdrop-blur">
        <button
          type="button"
          onClick={togglePlaying}
          title="Play / Pause (Space)"
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#3B82F6] text-white transition hover:bg-[#2563EB]"
        >
          {isPlaying ? (
            <Pause className="h-3.5 w-3.5" strokeWidth={1.8} />
          ) : (
            <Play className="h-3.5 w-3.5 translate-x-[1px]" strokeWidth={1.8} />
          )}
        </button>

        <button
          type="button"
          onClick={() => setMuted(!muted)}
          title={muted ? 'Unmute audio' : 'Mute audio'}
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#8E929B] transition hover:bg-white/[0.06] hover:text-[#F4F4F6]"
        >
          {muted ? (
            <VolumeX className="h-3.5 w-3.5" strokeWidth={1.5} />
          ) : (
            <Volume2 className="h-3.5 w-3.5" strokeWidth={1.5} />
          )}
        </button>

        <div className="mx-1.5 font-mono text-xs text-[#F4F4F6] tabular-nums">
          <span>{formatTimecode(currentTime)}</span>
          <span className="mx-1 text-[#8E929B]">/</span>
          <span className="text-[#8E929B]">{formatTimecode(clip.duration)}</span>
        </div>

        <div className="h-4 w-px bg-white/[0.1]" />

        <button
          type="button"
          onClick={() => setCompareSplit(!compareSplit)}
          title="Toggle Before / After split"
          className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition ${
            compareSplit
              ? 'bg-[#3B82F6]/20 text-[#60A5FA]'
              : 'text-[#8E929B] hover:bg-white/[0.06] hover:text-[#F4F4F6]'
          }`}
        >
          <Columns2 className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span className="hidden sm:inline">Compare</span>
        </button>

        <button
          type="button"
          onClick={() => setFitMode(!fitMode)}
          title="Fit zoom"
          className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition ${
            fitMode
              ? 'text-[#F4F4F6] hover:bg-white/[0.06]'
              : 'bg-white/[0.08] text-[#60A5FA]'
          }`}
        >
          <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
