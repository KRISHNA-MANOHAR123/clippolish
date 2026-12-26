import { useCallback, useRef } from 'react';
import { FastForward, Plus, Trash2, ZoomIn } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { clamp, formatTimecode } from '../utils/format';

export function Timeline() {
  const clip = useStudioStore((s) => s.clip);
  const thumbnails = useStudioStore((s) => s.thumbnails);
  const currentTime = useStudioStore((s) => s.currentTime);
  const trimStart = useStudioStore((s) => s.trimStart);
  const trimEnd = useStudioStore((s) => s.trimEnd);
  const zoomKeyframes = useStudioStore((s) => s.zoomKeyframes);
  const captions = useStudioStore((s) => s.captions);
  const idleSegments = useStudioStore((s) => s.idleSegments);
  const selectedZoomId = useStudioStore((s) => s.selectedZoomId);
  const idleSpeedUpEnabled = useStudioStore((s) => s.idleSpeedUpEnabled);

  const setCurrentTime = useStudioStore((s) => s.setCurrentTime);
  const setTrimRange = useStudioStore((s) => s.setTrimRange);
  const pushUndoSnapshot = useStudioStore((s) => s.pushUndoSnapshot);
  const selectZoomKeyframe = useStudioStore((s) => s.selectZoomKeyframe);
  const setActiveTab = useStudioStore((s) => s.setActiveTab);
  const addZoomKeyframe = useStudioStore((s) => s.addZoomKeyframe);
  const updateZoomKeyframe = useStudioStore((s) => s.updateZoomKeyframe);
  const removeZoomKeyframe = useStudioStore((s) => s.removeZoomKeyframe);
  const toggleIdleSegment = useStudioStore((s) => s.toggleIdleSegment);

  const trackRef = useRef<HTMLDivElement>(null);

  const timeFromClientX = useCallback(
    (clientX: number) => {
      if (!trackRef.current || !clip) return 0;
      const rect = trackRef.current.getBoundingClientRect();
      const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      return ratio * clip.duration;
    },
    [clip],
  );

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only scrub when clicking empty track area (not trim handles or pills)
    if ((e.target as HTMLElement).dataset.role === 'handle') return;
    setCurrentTime(timeFromClientX(e.clientX));
  };

  const startTrimDrag = (edge: 'start' | 'end') => (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    pushUndoSnapshot();
    const move = (ev: PointerEvent) => {
      const t = timeFromClientX(ev.clientX);
      const { trimStart: liveStart, trimEnd: liveEnd } = useStudioStore.getState();
      if (edge === 'start') {
        setTrimRange(t, liveEnd, false);
      } else {
        setTrimRange(liveStart, t, false);
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  if (!clip) return null;

  const duration = Math.max(0.1, clip.duration);
  const toPct = (t: number) => `${clamp((t / duration) * 100, 0, 100)}%`;
  const selectedZoom = zoomKeyframes.find((k) => k.id === selectedZoomId) ?? null;

  return (
    <div className="flex h-[136px] shrink-0 flex-col border-t border-white/[0.07] bg-[#15171C] px-4 py-2.5">
      {/* Timeline header row */}
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-medium tracking-wider text-[#8E929B] uppercase">
            Timeline
          </span>
          <span className="font-mono text-[11px] text-[#8E929B] tabular-nums">
            Trim {formatTimecode(trimStart)} – {formatTimecode(trimEnd)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {selectedZoom && (
            <div className="hidden items-center gap-2 rounded-md border border-white/[0.08] bg-[#1C1F26] px-2 py-0.5 text-[11px] sm:flex">
              <span className="text-[#60A5FA]">Zoom</span>
              <input
                type="range"
                min={1.5}
                max={3.0}
                step={0.1}
                value={selectedZoom.scale}
                onChange={(e) =>
                  updateZoomKeyframe(selectedZoom.id, { scale: Number(e.target.value) })
                }
                className="studio-slider w-16"
              />
              <span className="font-mono text-[#F4F4F6] tabular-nums">
                {selectedZoom.scale.toFixed(1)}×
              </span>
              <button
                type="button"
                onClick={() => removeZoomKeyframe(selectedZoom.id)}
                title="Remove selected zoom (Delete)"
                className="cursor-pointer text-[#8E929B] transition hover:text-red-400"
              >
                <Trash2 className="h-3 w-3" strokeWidth={1.5} />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => addZoomKeyframe(0.5, 0.5, currentTime)}
            className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md border border-white/[0.08] bg-[#1C1F26] px-2 text-[11px] font-medium text-[#F4F4F6] transition hover:border-[#3B82F6]/50 hover:text-[#60A5FA]"
            title="Add zoom at playhead (Z)"
          >
            <Plus className="h-3 w-3" strokeWidth={1.75} />
            Zoom
          </button>
        </div>
      </div>

      {/* Main filmstrip track */}
      <div
        ref={trackRef}
        onPointerDown={handleTrackPointerDown}
        className="relative flex-1 cursor-pointer select-none overflow-hidden rounded-lg border border-white/[0.08] bg-[#0D0E11]"
      >
        {/* Thumbnail filmstrip */}
        <div className="pointer-events-none flex h-full w-full opacity-75">
          {thumbnails.length > 0 ? (
            thumbnails.map((src, idx) => (
              <div
                key={idx}
                className="h-full flex-1 bg-cover bg-center"
                style={{ backgroundImage: `url("${src}")` }}
              />
            ))
          ) : (
            <div className="h-full w-full bg-gradient-to-r from-[#12141A] via-[#191C24] to-[#12141A]" />
          )}
        </div>

        {/* Trimmed-out left/right dim overlays */}
        <div
          className="pointer-events-none absolute inset-y-0 left-0 bg-black/70"
          style={{ width: toPct(trimStart) }}
        />
        <div
          className="pointer-events-none absolute inset-y-0 right-0 bg-black/70"
          style={{ width: `${Math.max(0, 100 - (trimEnd / duration) * 100)}%` }}
        />

        {/* Idle pause striped overlays (toggleable per span) */}
        {idleSpeedUpEnabled &&
          idleSegments.map((seg) => {
            const leftPct = (seg.startTime / duration) * 100;
            const widthPct = Math.max(1.5, ((seg.endTime - seg.startTime) / duration) * 100);
            return (
              <button
                key={seg.id}
                type="button"
                data-role="handle"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleIdleSegment(seg.id);
                }}
                title={
                  seg.enabled
                    ? `Idle pause (${seg.speed}× speed-up) — click to disable`
                    : 'Idle pause disabled — click to enable'
                }
                className={`absolute inset-y-0 cursor-pointer border-x transition ${
                  seg.enabled
                    ? 'idle-stripe border-[#F59E0B]/60'
                    : 'border-white/20 bg-white/[0.04] opacity-50'
                }`}
                style={{
                  left: `${leftPct}%`,
                  width: `${widthPct}%`,
                }}
              >
                <span className="pointer-events-none absolute top-1 left-1 inline-flex items-center gap-0.5 rounded bg-black/70 px-1 py-px font-mono text-[9px] text-[#FCD34D]">
                  <FastForward className="h-2.5 w-2.5" strokeWidth={1.75} />
                  {seg.enabled ? `${seg.speed}×` : 'Off'}
                </span>
              </button>
            );
          })}

        {/* Caption Track pills (CapCut-style timed subtitle strip) */}
        {captions.enabled &&
          captions.cues.map((cue) => {
            const leftPct = (cue.startTime / duration) * 100;
            const widthPct = Math.max(4, ((cue.endTime - cue.startTime) / duration) * 100);
            return (
              <button
                key={cue.id}
                type="button"
                data-role="handle"
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentTime(cue.startTime + 0.1);
                  setActiveTab('captions');
                }}
                title={cue.text}
                className="absolute top-1.5 flex h-5 cursor-pointer items-center rounded border border-[#22C55E]/50 bg-[#22C55E]/25 px-1.5 text-[9px] font-medium text-[#DCFCE7] hover:bg-[#22C55E]/40"
                style={{
                  left: `${leftPct}%`,
                  width: `${widthPct}%`,
                }}
              >
                <span className="truncate">
                  {captions.showTranslation && cue.translatedText ? cue.translatedText : cue.text}
                </span>
              </button>
            );
          })}

        {/* Color-coded Zoom Keyframe pills */}
        {zoomKeyframes.map((kf) => {
          const leftPct = (kf.startTime / duration) * 100;
          const widthPct = Math.max(3, ((kf.endTime - kf.startTime) / duration) * 100);
          const isSelected = kf.id === selectedZoomId;
          return (
            <button
              key={kf.id}
              type="button"
              data-role="handle"
              onClick={(e) => {
                e.stopPropagation();
                selectZoomKeyframe(kf.id);
                setCurrentTime(kf.startTime + 0.3);
              }}
              className={`absolute bottom-2 flex h-6 cursor-pointer items-center gap-1 rounded-md border px-1.5 text-[10px] font-medium transition ${
                isSelected
                  ? 'border-[#93C5FD] bg-[#3B82F6] text-white shadow-lg'
                  : 'border-[#3B82F6]/60 bg-[#3B82F6]/30 text-[#DBEAFE] hover:bg-[#3B82F6]/50'
              }`}
              style={{
                left: `${leftPct}%`,
                width: `${widthPct}%`,
              }}
              title={`Zoom ${kf.scale.toFixed(1)}× (${formatTimecode(kf.startTime)}–${formatTimecode(kf.endTime)})`}
            >
              <ZoomIn className="h-2.5 w-2.5 shrink-0" strokeWidth={1.75} />
              <span className="truncate font-mono tabular-nums">{kf.scale.toFixed(1)}×</span>
            </button>
          );
        })}

        {/* Trim In / Out handles */}
        <div
          data-role="handle"
          onPointerDown={startTrimDrag('start')}
          title="Drag to trim start"
          className="absolute inset-y-0 z-10 w-2.5 -translate-x-1/2 cursor-ew-resize rounded-l bg-[#F4F4F6]/90 shadow hover:bg-[#3B82F6]"
          style={{ left: toPct(trimStart) }}
        />
        <div
          data-role="handle"
          onPointerDown={startTrimDrag('end')}
          title="Drag to trim end"
          className="absolute inset-y-0 z-10 w-2.5 -translate-x-1/2 cursor-ew-resize rounded-r bg-[#F4F4F6]/90 shadow hover:bg-[#3B82F6]"
          style={{ left: toPct(trimEnd) }}
        />

        {/* Playhead line */}
        <div
          className="pointer-events-none absolute inset-y-0 z-20 w-[2px] -translate-x-1/2 bg-[#3B82F6] shadow-[0_0_8px_rgba(59,130,246,0.9)]"
          style={{ left: toPct(currentTime) }}
        >
          <div className="h-2.5 w-2.5 -translate-x-[4px] rounded-full bg-[#3B82F6]" />
        </div>
      </div>
    </div>
  );
}
