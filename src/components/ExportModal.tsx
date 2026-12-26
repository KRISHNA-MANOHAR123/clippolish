import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileImage,
  Film,
  Loader2,
  Smartphone,
  X,
} from 'lucide-react';
import { exportPolishedClip } from '../engine/exporter';
import { useStudioStore } from '../store/useStudioStore';
import type { ExportPresetId, ExportProgress } from '../types/studio';
import { formatBytes, formatSavingsPercent } from '../utils/format';

const PRESETS: Array<{
  id: ExportPresetId;
  title: string;
  subtitle: string;
  meta: string;
  icon: typeof Film;
}> = [
  {
    id: 'social-16-9',
    title: 'Social 16:9',
    subtitle: 'X, YouTube, LinkedIn — 1080p instant local render',
    meta: 'MP4 / WebM',
    icon: Film,
  },
  {
    id: 'vertical-9-16',
    title: 'Vertical 9:16',
    subtitle: 'Reels, Shorts, TikTok — smart pan keeps zoom centered',
    meta: '1080×1920',
    icon: Smartphone,
  },
  {
    id: 'readme-gif',
    title: 'GitHub README GIF',
    subtitle: 'Auto-tuned under 10 MB via single-threaded ffmpeg.wasm',
    meta: '< 10 MB',
    icon: FileImage,
  },
];

export function ExportModal() {
  const isOpen = useStudioStore((s) => s.isExportModalOpen);
  const clip = useStudioStore((s) => s.clip);
  const setExportModalOpen = useStudioStore((s) => s.setExportModalOpen);
  const setExportToast = useStudioStore((s) => s.setExportToast);
  const setIsPlaying = useStudioStore((s) => s.setIsPlaying);

  const [selectedPreset, setSelectedPreset] = useState<ExportPresetId>('social-16-9');
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      setProgress(null);
    }
  }, [isOpen]);

  if (!isOpen || !clip) return null;

  const handleClose = () => {
    if (isExporting) {
      abortRef.current?.abort();
      setIsExporting(false);
    }
    setExportModalOpen(false);
  };

  const handleStartExport = async () => {
    setError(null);
    setIsPlaying(false);
    setIsExporting(true);
    setProgress({ phase: 'preparing', percent: 1, message: 'Starting local export…' });

    const controller = new AbortController();
    abortRef.current = controller;
    const state = useStudioStore.getState();

    try {
      const result = await exportPolishedClip({
        clip,
        preset: selectedPreset,
        settings: {
          aspectRatio: state.aspectRatio,
          padding: state.padding,
          cornerRadius: state.cornerRadius,
          shadowEnabled: state.shadowEnabled,
          chromeStyle: state.chromeStyle,
          backdropId: state.backdropId,
          customBackdropColor: state.customBackdropColor,
          zoomStrength: state.zoomStrength,
          easingStyle: state.easingStyle,
          idleSpeedUpEnabled: state.idleSpeedUpEnabled,
          idleSpeedMultiplier: state.idleSpeedMultiplier,
          trimStart: state.trimStart,
          trimEnd: state.trimEnd,
          zoomKeyframes: state.zoomKeyframes,
          idleSegments: state.idleSegments,
          fx: state.fx,
          captions: state.captions,
          overlays: state.overlays,
          webcam: state.webcam,
          muted: state.muted,
          volume: state.volume,
        },
        signal: controller.signal,
        onProgress: (p) => setProgress(p),
      });

      setExportToast({ result, visible: true });
      setExportModalOpen(false);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('Export cancelled.');
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Export failed. Try the Social 16:9 preset for instant browser recording.',
        );
      }
    } finally {
      setIsExporting(false);
      abortRef.current = null;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#15171C] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-[#F4F4F6]">Export locally</h2>
            <p className="text-xs text-[#8E929B]">Zero uploads · rendered directly in your browser</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#8E929B] transition hover:bg-white/[0.06] hover:text-[#F4F4F6]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="space-y-2.5 p-5">
          {PRESETS.map((preset) => {
            const Icon = preset.icon;
            const active = selectedPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={isExporting}
                onClick={() => setSelectedPreset(preset.id)}
                className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  active
                    ? 'border-[#3B82F6] bg-[#3B82F6]/10'
                    : 'border-white/[0.07] bg-[#0D0E11] hover:border-white/[0.18]'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                    active
                      ? 'border-[#3B82F6]/40 bg-[#3B82F6]/20 text-[#60A5FA]'
                      : 'border-white/[0.08] bg-[#15171C] text-[#8E929B]'
                  }`}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.5} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#F4F4F6]">{preset.title}</span>
                    <span className="font-mono text-[10px] text-[#8E929B]">{preset.meta}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#8E929B]">{preset.subtitle}</p>
                </div>
              </button>
            );
          })}

          {isExporting && progress && (
            <div className="mt-3 rounded-xl border border-white/[0.07] bg-[#0D0E11] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-[#F4F4F6]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#3B82F6]" strokeWidth={1.75} />
                  {progress.message}
                </span>
                <span className="font-mono text-[#8E929B] tabular-nums">{progress.percent}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-[#3B82F6] transition-all duration-150"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-[#8E929B]">
                Keep this tab open while rendering.
              </p>
            </div>
          )}

          {error && (
            <div className="mt-2 rounded-lg border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-3 py-2 text-xs text-[#FCD34D]">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/[0.07] px-5 py-3.5">
          {isExporting ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-white/[0.12] bg-[#1C1F26] px-3.5 text-xs font-medium text-[#F4F4F6] transition hover:bg-white/[0.1]"
            >
              Cancel Export
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-white/[0.08] px-3.5 text-xs font-medium text-[#8E929B] transition hover:text-[#F4F4F6]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleStartExport}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 text-xs font-medium text-white transition hover:bg-[#2563EB]"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                Render &amp; Export
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Live Size Comparison Toast displayed after an export finishes.
 */
export function ExportSummaryToast() {
  const toast = useStudioStore((s) => s.exportToast);
  const dismiss = useStudioStore((s) => s.dismissExportToast);

  if (!toast || !toast.visible) return null;

  const { result } = toast;
  const savings = formatSavingsPercent(result.originalSize, result.exportedSize);

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = result.url;
    a.download = result.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="fixed right-4 bottom-4 z-50 flex max-w-sm items-center gap-3 rounded-xl border border-[#22C55E]/30 bg-[#15171C] p-3.5 shadow-2xl">
      <CheckCircle2 className="h-5 w-5 shrink-0 text-[#22C55E]" strokeWidth={1.5} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium text-[#F4F4F6]">{result.fileName}</p>
        <p className="mt-0.5 font-mono text-[11px] text-[#8E929B] tabular-nums">
          {formatBytes(result.originalSize)} →{' '}
          <span className="text-[#F4F4F6]">{formatBytes(result.exportedSize)}</span>
          {savings ? ` (${savings})` : ''}
        </p>
      </div>
      <button
        type="button"
        onClick={handleDownload}
        className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-[#22C55E] px-2.5 text-xs font-medium text-[#0A110D] transition hover:bg-[#16A34A]"
      >
        <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
        Save
      </button>
      <button
        type="button"
        onClick={dismiss}
        title="Dismiss"
        className="cursor-pointer text-[#8E929B] transition hover:text-[#F4F4F6]"
      >
        <X className="h-3.5 w-3.5" strokeWidth={1.5} />
      </button>
    </div>
  );
}
