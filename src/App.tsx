import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Loader2, Redo2, Replace, Sparkles, Undo2 } from 'lucide-react';
import { ControlRail } from './components/ControlRail';
import { DropOverlay } from './components/DropOverlay';
import { ExportModal, ExportSummaryToast } from './components/ExportModal';
import { PreviewStage } from './components/PreviewStage';
import { Timeline } from './components/Timeline';
import {
  generateFilmstripThumbnails,
  scanVideoForIdleSegments,
} from './engine/idleDetector';
import { useStudioStore } from './store/useStudioStore';
import { formatBytes } from './utils/format';
import { sanitizeDisplayName, validateVideoFile } from './utils/security';

export default function App() {
  const clip = useStudioStore((s) => s.clip);
  const isScanningIdle = useStudioStore((s) => s.isScanningIdle);
  const pastCount = useStudioStore((s) => s.past.length);
  const futureCount = useStudioStore((s) => s.future.length);

  const setClip = useStudioStore((s) => s.setClip);
  const clearClip = useStudioStore((s) => s.clearClip);
  const setThumbnails = useStudioStore((s) => s.setThumbnails);
  const setIdleSegments = useStudioStore((s) => s.setIdleSegments);
  const setIsScanningIdle = useStudioStore((s) => s.setIsScanningIdle);
  const applyMagicPolish = useStudioStore((s) => s.applyMagicPolish);
  const togglePlaying = useStudioStore((s) => s.togglePlaying);
  const addZoomKeyframe = useStudioStore((s) => s.addZoomKeyframe);
  const removeZoomKeyframe = useStudioStore((s) => s.removeZoomKeyframe);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const setExportModalOpen = useStudioStore((s) => s.setExportModalOpen);

  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const scanAbortRef = useRef<AbortController | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const loadVideoObjectUrl = useCallback(
    async (
      objectUrl: string,
      fileName: string,
      originalSize: number,
      mimeType: string,
      warning?: string,
    ) => {
      const probe = document.createElement('video');
      probe.muted = true;
      probe.playsInline = true;
      probe.preload = 'metadata';
      probe.src = objectUrl;

      await new Promise<void>((resolve, reject) => {
        const onLoaded = () => {
          cleanup();
          resolve();
        };
        const onError = () => {
          cleanup();
          reject(new Error('Could not decode this video file in your browser.'));
        };
        const cleanup = () => {
          probe.removeEventListener('loadedmetadata', onLoaded);
          probe.removeEventListener('error', onError);
        };
        probe.addEventListener('loadedmetadata', onLoaded, { once: true });
        probe.addEventListener('error', onError, { once: true });
      });

      const duration = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 10;
      const width = probe.videoWidth || 1280;
      const height = probe.videoHeight || 720;

      probe.removeAttribute('src');
      probe.load();

      setClip({
        fileName: sanitizeDisplayName(fileName, 64),
        originalSize,
        mimeType,
        width,
        height,
        duration,
        objectUrl,
        warning,
      });

      // Kick off thumbnail strip + idle scan in background (cancellable)
      scanAbortRef.current?.abort();
      const controller = new AbortController();
      scanAbortRef.current = controller;

      generateFilmstripThumbnails(objectUrl, duration, 14, controller.signal)
        .then((thumbs) => {
          if (!controller.signal.aborted) {
            setThumbnails(thumbs);
          }
        })
        .catch(() => {
          // Graceful fallback if thumbnails cannot be generated
        });
    },
    [setClip, setThumbnails],
  );

  const handleSelectFile = useCallback(
    async (file: File) => {
      setLoadError(null);
      setIsLoadingFile(true);
      let tempUrl: string | null = null;
      try {
        const validation = await validateVideoFile(file);
        if (!validation.valid) {
          setLoadError(validation.error ?? 'Unsupported video file.');
          return;
        }
        tempUrl = URL.createObjectURL(file);
        await loadVideoObjectUrl(
          tempUrl,
          file.name,
          file.size,
          file.type || `video/${validation.detectedFormat}`,
          validation.warning,
        );
        tempUrl = null;
      } catch (err) {
        if (tempUrl) URL.revokeObjectURL(tempUrl);
        setLoadError(err instanceof Error ? err.message : 'Failed to open video.');
      } finally {
        setIsLoadingFile(false);
      }
    },
    [loadVideoObjectUrl],
  );

  const handleStartScreenRecording = useCallback(async () => {
    setLoadError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setLoadError('Screen recording is not supported in this browser.');
      return;
    }

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });

      setIsRecording(true);
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const done = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: recorder.mimeType || 'video/webm' }));
        };
      });

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      });

      recorder.start();
      const blob = await done;
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
      setIsRecording(false);

      const url = URL.createObjectURL(blob);
      await loadVideoObjectUrl(url, 'screen-recording.webm', blob.size, blob.type || 'video/webm');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        return; // User cancelled picker cleanly
      }
      setLoadError(err instanceof Error ? err.message : 'Could not start screen recording.');
    } finally {
      stream?.getTracks().forEach((t) => t.stop());
      setIsRecording(false);
    }
  }, [loadVideoObjectUrl]);

  const handleMagicPolish = useCallback(async () => {
    if (!clip || isScanningIdle) return;
    scanAbortRef.current?.abort();
    const controller = new AbortController();
    scanAbortRef.current = controller;

    setIsScanningIdle(true);
    try {
      const { segments, hotspotTimes } = await scanVideoForIdleSegments(
        clip.objectUrl,
        clip.duration,
        { minDurationSeconds: 1.5, diffThreshold: 0.012, defaultSpeed: 4 },
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setIdleSegments(segments);
        applyMagicPolish(segments, hotspotTimes);
      }
    } catch {
      if (!controller.signal.aborted) {
        applyMagicPolish([], []);
      }
    } finally {
      setIsScanningIdle(false);
    }
  }, [clip, isScanningIdle, setIsScanningIdle, setIdleSegments, applyMagicPolish]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if (!clip) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlaying();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setExportModalOpen(true);
        return;
      }

      if (e.key.toLowerCase() === 'z' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        addZoomKeyframe(0.5, 0.5);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        const selectedId = useStudioStore.getState().selectedZoomId;
        if (selectedId) {
          e.preventDefault();
          removeZoomKeyframe(selectedId);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clip, togglePlaying, undo, redo, addZoomKeyframe, removeZoomKeyframe, setExportModalOpen]);

  // Cleanup object URLs and running scans on unmount
  useEffect(() => {
    return () => {
      scanAbortRef.current?.abort();
      clearClip();
    };
  }, [clearClip]);

  if (!clip) {
    return (
      <div className="h-screen w-screen overflow-hidden bg-[#0D0E11]">
        {isRecording ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-center">
            <span className="h-3 w-3 animate-pulse rounded-full bg-red-500" />
            <p className="text-sm font-medium text-[#F4F4F6]">Recording screen / tab…</p>
            <p className="text-xs text-[#8E929B]">
              Use your browser&apos;s &ldquo;Stop sharing&rdquo; button when finished.
            </p>
          </div>
        ) : (
          <DropOverlay
            onSelectFile={handleSelectFile}
            onStartRecording={handleStartScreenRecording}
            isLoading={isLoadingFile}
            error={loadError}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0D0E11] text-[#F4F4F6]">
      {/* Top Bar (48px) */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-white/[0.07] bg-[#15171C] px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/[0.1] bg-[#0D0E11]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#3B82F6]" />
          </div>
          <span className="hidden text-sm font-semibold tracking-tight sm:inline">ClipPolish</span>
          <span className="hidden h-4 w-px bg-white/[0.1] sm:inline" />
          <span className="truncate text-xs text-[#F4F4F6]">{clip.fileName}</span>
          <span className="hidden font-mono text-[11px] text-[#8E929B] tabular-nums md:inline">
            · {formatBytes(clip.originalSize)}
          </span>
          {clip.warning && (
            <span
              title={clip.warning}
              className="hidden rounded border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-1.5 py-0.5 text-[10px] text-[#FCD34D] xl:inline"
            >
              Large file
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={pastCount === 0}
            onClick={undo}
            title="Undo (Ctrl/Cmd+Z)"
            className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/[0.07] text-[#8E929B] transition hover:text-[#F4F4F6] disabled:cursor-not-allowed disabled:opacity-35 sm:inline-flex"
          >
            <Undo2 className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            disabled={futureCount === 0}
            onClick={redo}
            title="Redo (Ctrl/Cmd+Shift+Z)"
            className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/[0.07] text-[#8E929B] transition hover:text-[#F4F4F6] disabled:cursor-not-allowed disabled:opacity-35 sm:inline-flex"
          >
            <Redo2 className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>

          <button
            type="button"
            onClick={() => replaceInputRef.current?.click()}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#1C1F26] px-2.5 text-xs font-medium text-[#F4F4F6] transition hover:border-white/[0.18]"
          >
            <Replace className="h-3.5 w-3.5 text-[#8E929B]" strokeWidth={1.5} />
            <span className="hidden md:inline">Replace Clip</span>
          </button>
          <input
            ref={replaceInputRef}
            type="file"
            accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleSelectFile(f);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            disabled={isScanningIdle}
            onClick={handleMagicPolish}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#3B82F6]/35 bg-[#3B82F6]/15 px-3 text-xs font-medium text-[#93C5FD] transition hover:bg-[#3B82F6]/25 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isScanningIdle ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
            ) : (
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
            )}
            <span className="hidden sm:inline">
              {isScanningIdle ? 'Polishing…' : '1-Click Polish'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 text-xs font-medium text-white transition hover:bg-[#2563EB]"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
            Export
          </button>
        </div>
      </header>

      {/* Main studio workspace */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <div className="flex min-h-[360px] min-w-0 flex-1 flex-col lg:min-h-0">
          <PreviewStage />
          <Timeline />
        </div>
        <ControlRail />
      </div>

      <ExportModal />
      <ExportSummaryToast />

      {loadError && (
        <div className="fixed top-14 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-[#F59E0B]/40 bg-[#15171C] px-4 py-2 text-xs text-[#FCD34D] shadow-xl">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => setLoadError(null)}
            className="cursor-pointer font-medium text-[#F4F4F6] hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
