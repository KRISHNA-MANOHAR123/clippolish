import { useCallback, useEffect, useRef, useState } from 'react';
import { MonitorUp, ShieldCheck, Upload } from 'lucide-react';

interface DropOverlayProps {
  onSelectFile: (file: File) => void;
  onStartRecording: () => void;
  isLoading: boolean;
  error: string | null;
}

export function DropOverlay({
  onSelectFile,
  onStartRecording,
  isLoading,
  error,
}: DropOverlayProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [canRecordScreen, setCanRecordScreen] = useState(false);

  useEffect(() => {
    setCanRecordScreen(
      typeof navigator !== 'undefined' &&
        typeof navigator.mediaDevices?.getDisplayMedia === 'function',
    );
  }, []);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      const file = files?.[0];
      if (!file) return;
      onSelectFile(file);
    },
    [onSelectFile],
  );

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget === e.target) {
      setIsDragging(false);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center bg-[#0D0E11] px-4 py-8"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div
        className={`relative flex w-full max-w-xl flex-col items-center rounded-2xl border border-dashed px-6 py-12 text-center transition-colors sm:px-10 ${
          isDragging
            ? 'border-[#3B82F6] bg-[#3B82F6]/10'
            : 'border-white/[0.12] bg-[#15171C]'
        }`}
      >
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.08] bg-[#1C1F26]">
          <Upload className="h-5 w-5 text-[#3B82F6]" strokeWidth={1.5} />
        </div>

        <h1 className="text-lg font-semibold tracking-tight text-[#F4F4F6]">
          Drop a screen recording to polish
        </h1>
        <p className="mt-1.5 max-w-sm text-sm text-[#8E929B]">
          Accepts <span className="font-mono text-xs text-[#F4F4F6]">.mp4</span>,{' '}
          <span className="font-mono text-xs text-[#F4F4F6]">.mov</span>, and{' '}
          <span className="font-mono text-xs text-[#F4F4F6]">.webm</span> — processed locally inside
          your browser.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-[#3B82F6] px-4 text-sm font-medium text-white transition hover:bg-[#2563EB] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Upload className="h-4 w-4" strokeWidth={1.5} />
            {isLoading ? 'Validating…' : 'Choose Video'}
          </button>

          {canRecordScreen && (
            <button
              type="button"
              disabled={isLoading}
              onClick={onStartRecording}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-white/[0.1] bg-[#1C1F26] px-4 text-sm font-medium text-[#F4F4F6] transition hover:border-white/[0.18] hover:bg-[#232730] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <MonitorUp className="h-4 w-4 text-[#8E929B]" strokeWidth={1.5} />
              Record Tab / Screen
            </button>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {error && (
          <div className="mt-5 w-full rounded-lg border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-3.5 py-2.5 text-xs text-[#FCD34D]">
            {error}
          </div>
        )}

        <div className="mt-7 flex items-center gap-2 text-[11px] text-[#8E929B]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#22C55E]" strokeWidth={1.5} />
          <span>100% local privacy · Zero uploads · Zero watermarks</span>
        </div>
      </div>
    </div>
  );
}
