import { create } from 'zustand';
import type {
  AspectRatioPreset,
  CaptionCue,
  CaptionSettings,
  ClipMetadata,
  EasingStyle,
  ExportToastState,
  FrameChromeStyle,
  FxSettings,
  IdleSegment,
  OverlayKind,
  StudioEditState,
  StudioToolTab,
  TextOverlay,
  WebcamSettings,
  ZoomKeyframe,
} from '../types/studio';
import { DEFAULT_FX_SETTINGS } from '../utils/fxPresets';
import { clamp } from '../utils/format';

const MAX_HISTORY = 40;

export const DEFAULT_CAPTIONS: CaptionSettings = {
  enabled: true,
  style: 'pill',
  position: 'bottom',
  fontSize: 28,
  showTranslation: false,
  cues: [],
};

export const DEFAULT_WEBCAM: WebcamSettings = {
  enabled: false,
  objectUrl: null,
  fileName: null,
  shape: 'circle',
  corner: 'bottom-right',
  size: 0.2,
  mirror: true,
  borderColor: '#3B82F6',
};

export const DEFAULT_EDIT_STATE: StudioEditState = {
  aspectRatio: 'auto',
  padding: 56,
  cornerRadius: 16,
  shadowEnabled: true,
  chromeStyle: 'macos',
  backdropId: 'graphite-blue',
  customBackdropColor: '#182235',
  zoomStrength: 2.0,
  easingStyle: 'smooth',
  idleSpeedUpEnabled: true,
  idleSpeedMultiplier: 4,
  trimStart: 0,
  trimEnd: 0,
  zoomKeyframes: [],
  idleSegments: [],
  fx: { ...DEFAULT_FX_SETTINGS },
  captions: { ...DEFAULT_CAPTIONS, cues: [] },
  overlays: [],
  webcam: { ...DEFAULT_WEBCAM },
  muted: false,
  volume: 1,
};

function cloneEditState(state: StudioEditState): StudioEditState {
  return {
    ...state,
    zoomKeyframes: state.zoomKeyframes.map((k) => ({ ...k })),
    idleSegments: state.idleSegments.map((s) => ({ ...s })),
    fx: { ...state.fx },
    captions: {
      ...state.captions,
      cues: state.captions.cues.map((c) => ({ ...c })),
    },
    overlays: state.overlays.map((o) => ({ ...o })),
    webcam: { ...state.webcam },
  };
}

interface StudioStore extends StudioEditState {
  clip: ClipMetadata | null;
  thumbnails: string[];
  currentTime: number;
  isPlaying: boolean;
  activeTab: StudioToolTab;
  selectedZoomId: string | null;
  selectedCaptionId: string | null;
  selectedOverlayId: string | null;
  compareSplit: boolean;
  splitRatio: number;
  fitMode: boolean;
  isExportModalOpen: boolean;
  isScanningIdle: boolean;
  exportToast: ExportToastState | null;
  muted: boolean;
  volume: number;
  bgmUrl: string | null;
  bgmName: string | null;
  bgmVolume: number;
  past: StudioEditState[];
  future: StudioEditState[];

  // Clip actions
  setClip: (clip: ClipMetadata) => void;
  clearClip: () => void;
  setThumbnails: (thumbs: string[]) => void;

  // Navigation & Playback actions
  setActiveTab: (tab: StudioToolTab) => void;
  setCurrentTime: (time: number) => void;
  setIsPlaying: (playing: boolean) => void;
  togglePlaying: () => void;
  setCompareSplit: (enabled: boolean) => void;
  setSplitRatio: (ratio: number) => void;
  setFitMode: (fit: boolean) => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  setBgmTrack: (url: string, name: string) => void;
  setBgmVolume: (volume: number) => void;
  clearBgmTrack: () => void;

  // Framing & Motion actions
  setAspectRatio: (preset: AspectRatioPreset) => void;
  setPadding: (padding: number) => void;
  setCornerRadius: (radius: number) => void;
  setShadowEnabled: (enabled: boolean) => void;
  setChromeStyle: (style: FrameChromeStyle) => void;
  setBackdropId: (id: string) => void;
  setCustomBackdropColor: (color: string) => void;
  setZoomStrength: (strength: number) => void;
  setEasingStyle: (style: EasingStyle) => void;
  setIdleSpeedUpEnabled: (enabled: boolean) => void;
  setIdleSpeedMultiplier: (mult: number) => void;
  setTrimRange: (start: number, end: number, recordHistory?: boolean) => void;
  pushUndoSnapshot: () => void;

  // Zoom keyframe actions
  addZoomKeyframe: (centerX?: number, centerY?: number, atTime?: number) => string;
  updateZoomKeyframe: (id: string, patch: Partial<ZoomKeyframe>) => void;
  removeZoomKeyframe: (id: string) => void;
  selectZoomKeyframe: (id: string | null) => void;

  // FX actions
  updateFx: (patch: Partial<FxSettings>) => void;
  resetFx: () => void;

  // Captions actions
  updateCaptionSettings: (patch: Partial<Omit<CaptionSettings, 'cues'>>) => void;
  addCaptionCue: (text?: string, atTime?: number) => string;
  updateCaptionCue: (id: string, patch: Partial<CaptionCue>) => void;
  removeCaptionCue: (id: string) => void;
  replaceCaptionCues: (cues: CaptionCue[]) => void;
  selectCaptionCue: (id: string | null) => void;

  // Text & Badge Overlay actions
  addOverlay: (kind?: OverlayKind, text?: string) => string;
  updateOverlay: (id: string, patch: Partial<TextOverlay>) => void;
  removeOverlay: (id: string) => void;
  selectOverlay: (id: string | null) => void;

  // Webcam PiP actions
  setWebcamClip: (objectUrl: string, fileName: string) => void;
  updateWebcam: (patch: Partial<WebcamSettings>) => void;
  clearWebcam: () => void;

  // Idle segment actions
  setIdleSegments: (segments: IdleSegment[]) => void;
  toggleIdleSegment: (id: string) => void;
  setIsScanningIdle: (scanning: boolean) => void;

  // One-click Magic Polish
  applyMagicPolish: (detectedSegments: IdleSegment[], hotspotTimes: number[]) => void;

  // History
  undo: () => void;
  redo: () => void;

  // Export UI
  setExportModalOpen: (open: boolean) => void;
  setExportToast: (toast: ExportToastState | null) => void;
  dismissExportToast: () => void;
}

function extractEditState(s: StudioStore): StudioEditState {
  return cloneEditState({
    aspectRatio: s.aspectRatio,
    padding: s.padding,
    cornerRadius: s.cornerRadius,
    shadowEnabled: s.shadowEnabled,
    chromeStyle: s.chromeStyle,
    backdropId: s.backdropId,
    customBackdropColor: s.customBackdropColor,
    zoomStrength: s.zoomStrength,
    easingStyle: s.easingStyle,
    idleSpeedUpEnabled: s.idleSpeedUpEnabled,
    idleSpeedMultiplier: s.idleSpeedMultiplier,
    trimStart: s.trimStart,
    trimEnd: s.trimEnd,
    zoomKeyframes: s.zoomKeyframes,
    idleSegments: s.idleSegments,
    fx: s.fx,
    captions: s.captions,
    overlays: s.overlays,
    webcam: s.webcam,
    muted: s.muted,
    volume: s.volume,
  });
}

function pushHistory(state: StudioStore): { past: StudioEditState[]; future: StudioEditState[] } {
  const past = [...state.past, extractEditState(state)].slice(-MAX_HISTORY);
  return { past, future: [] };
}

let zoomCounter = 1;
let captionCounter = 1;
let overlayCounter = 1;

export const useStudioStore = create<StudioStore>((set, get) => ({
  ...DEFAULT_EDIT_STATE,
  clip: null,
  thumbnails: [],
  currentTime: 0,
  isPlaying: false,
  activeTab: 'frame',
  selectedZoomId: null,
  selectedCaptionId: null,
  selectedOverlayId: null,
  compareSplit: false,
  splitRatio: 0.5,
  fitMode: true,
  isExportModalOpen: false,
  isScanningIdle: false,
  exportToast: null,
  muted: false,
  volume: 1,
  bgmUrl: null,
  bgmName: null,
  bgmVolume: 0.35,
  past: [],
  future: [],

  setClip: (clip) => {
    const prev = get().clip;
    if (prev && prev.objectUrl && prev.objectUrl !== clip.objectUrl) {
      URL.revokeObjectURL(prev.objectUrl);
    }
    const prevWebcam = get().webcam.objectUrl;
    if (prevWebcam) {
      URL.revokeObjectURL(prevWebcam);
    }
    const prevToast = get().exportToast;
    if (prevToast?.result.url) {
      URL.revokeObjectURL(prevToast.result.url);
    }

    set({
      ...cloneEditState(DEFAULT_EDIT_STATE),
      clip,
      trimStart: 0,
      trimEnd: clip.duration,
      thumbnails: [],
      currentTime: 0,
      isPlaying: false,
      selectedZoomId: null,
      selectedCaptionId: null,
      selectedOverlayId: null,
      compareSplit: false,
      exportToast: null,
      muted: false,
  volume: 1,
  bgmUrl: null,
  bgmName: null,
  bgmVolume: 0.35,
  past: [],
      future: [],
    });
  },

  clearClip: () => {
    const prev = get().clip;
    if (prev?.objectUrl) {
      URL.revokeObjectURL(prev.objectUrl);
    }
    const prevWebcam = get().webcam.objectUrl;
    if (prevWebcam) {
      URL.revokeObjectURL(prevWebcam);
    }
    const prevToast = get().exportToast;
    if (prevToast?.result.url) {
      URL.revokeObjectURL(prevToast.result.url);
    }
    set({
      ...cloneEditState(DEFAULT_EDIT_STATE),
      clip: null,
      thumbnails: [],
      currentTime: 0,
      isPlaying: false,
      selectedZoomId: null,
      selectedCaptionId: null,
      selectedOverlayId: null,
      compareSplit: false,
      exportToast: null,
      muted: false,
  volume: 1,
  bgmUrl: null,
  bgmName: null,
  bgmVolume: 0.35,
  past: [],
      future: [],
    });
  },

  setThumbnails: (thumbnails) => set({ thumbnails }),
  setActiveTab: (activeTab) => set({ activeTab }),

  setCurrentTime: (time) => {
    const clip = get().clip;
    const max = clip ? clip.duration : 0;
    set({ currentTime: clamp(time, 0, Math.max(0, max)) });
  },

  setIsPlaying: (isPlaying) => set({ isPlaying }),
  togglePlaying: () => set((s) => ({ isPlaying: !s.isPlaying })),
  setCompareSplit: (compareSplit) => set({ compareSplit }),
  setSplitRatio: (splitRatio) => set({ splitRatio: clamp(splitRatio, 0.05, 0.95) }),
  setFitMode: (fitMode) => set({ fitMode }),
  setMuted: (muted) => set({ muted }),
  setVolume: (volume) => set({ volume: clamp(volume, 0, 1) }),
  setBgmTrack: (bgmUrl, bgmName) => {
    const prev = get().bgmUrl;
    if (prev && prev !== bgmUrl) {
      URL.revokeObjectURL(prev);
    }
    set({ bgmUrl, bgmName });
  },
  setBgmVolume: (bgmVolume) => set({ bgmVolume: clamp(bgmVolume, 0, 1) }),
  clearBgmTrack: () => {
    const prev = get().bgmUrl;
    if (prev) {
      URL.revokeObjectURL(prev);
    }
    set({ bgmUrl: null, bgmName: null });
  },

  setAspectRatio: (aspectRatio) => set((s) => ({ ...pushHistory(s), aspectRatio })),
  setPadding: (padding) => set((s) => ({ ...pushHistory(s), padding: clamp(padding, 0, 120) })),
  setCornerRadius: (cornerRadius) =>
    set((s) => ({ ...pushHistory(s), cornerRadius: clamp(cornerRadius, 0, 36) })),
  setShadowEnabled: (shadowEnabled) => set((s) => ({ ...pushHistory(s), shadowEnabled })),
  setChromeStyle: (chromeStyle) => set((s) => ({ ...pushHistory(s), chromeStyle })),
  setBackdropId: (backdropId) => set((s) => ({ ...pushHistory(s), backdropId })),
  setCustomBackdropColor: (customBackdropColor) =>
    set((s) => ({ ...pushHistory(s), customBackdropColor })),
  setZoomStrength: (zoomStrength) =>
    set((s) => ({ ...pushHistory(s), zoomStrength: clamp(zoomStrength, 1.5, 3.0) })),
  setEasingStyle: (easingStyle) => set((s) => ({ ...pushHistory(s), easingStyle })),
  setIdleSpeedUpEnabled: (idleSpeedUpEnabled) =>
    set((s) => ({ ...pushHistory(s), idleSpeedUpEnabled })),
  setIdleSpeedMultiplier: (idleSpeedMultiplier) =>
    set((s) => ({ ...pushHistory(s), idleSpeedMultiplier: clamp(idleSpeedMultiplier, 2, 8) })),

  pushUndoSnapshot: () => set((s) => pushHistory(s)),

  setTrimRange: (start, end, recordHistory = true) =>
    set((s) => {
      const duration = s.clip?.duration ?? 0;
      const safeStart = clamp(start, 0, Math.max(0, duration - 0.2));
      const safeEnd = clamp(end, safeStart + 0.2, duration);
      return {
        ...(recordHistory ? pushHistory(s) : {}),
        trimStart: safeStart,
        trimEnd: safeEnd,
        currentTime: clamp(s.currentTime, safeStart, safeEnd),
      };
    }),

  addZoomKeyframe: (centerX = 0.5, centerY = 0.5, atTime) => {
    const state = get();
    const duration = state.clip?.duration ?? 10;
    const start = clamp(atTime ?? state.currentTime, 0, Math.max(0, duration - 0.4));
    const end = clamp(start + 2.4, start + 0.4, duration);
    const id = `zoom-${zoomCounter++}-${Math.round(start * 10)}`;

    const newKf: ZoomKeyframe = {
      id,
      startTime: Number(start.toFixed(2)),
      endTime: Number(end.toFixed(2)),
      centerX: clamp(centerX, 0.05, 0.95),
      centerY: clamp(centerY, 0.05, 0.95),
      scale: clamp(state.zoomStrength, 1.5, 3.0),
      showRipple: true,
    };

    set((s) => ({
      ...pushHistory(s),
      zoomKeyframes: [...s.zoomKeyframes, newKf].sort((a, b) => a.startTime - b.startTime),
      selectedZoomId: id,
    }));

    return id;
  },

  updateZoomKeyframe: (id, patch) =>
    set((s) => {
      const duration = s.clip?.duration ?? 10;
      const next = s.zoomKeyframes.map((kf) => {
        if (kf.id !== id) return kf;
        const startTime = clamp(patch.startTime ?? kf.startTime, 0, Math.max(0, duration - 0.3));
        const endTime = clamp(patch.endTime ?? kf.endTime, startTime + 0.3, duration);
        return {
          ...kf,
          ...patch,
          startTime: Number(startTime.toFixed(2)),
          endTime: Number(endTime.toFixed(2)),
          centerX: clamp(patch.centerX ?? kf.centerX, 0, 1),
          centerY: clamp(patch.centerY ?? kf.centerY, 0, 1),
          scale: clamp(patch.scale ?? kf.scale, 1.5, 3.0),
        };
      });
      return {
        ...pushHistory(s),
        zoomKeyframes: next.sort((a, b) => a.startTime - b.startTime),
      };
    }),

  removeZoomKeyframe: (id) =>
    set((s) => ({
      ...pushHistory(s),
      zoomKeyframes: s.zoomKeyframes.filter((kf) => kf.id !== id),
      selectedZoomId: s.selectedZoomId === id ? null : s.selectedZoomId,
    })),

  selectZoomKeyframe: (selectedZoomId) => set({ selectedZoomId }),

  updateFx: (patch) =>
    set((s) => ({
      ...pushHistory(s),
      fx: {
        ...s.fx,
        ...patch,
        brightness: clamp(patch.brightness ?? s.fx.brightness, 50, 150),
        contrast: clamp(patch.contrast ?? s.fx.contrast, 50, 150),
        saturation: clamp(patch.saturation ?? s.fx.saturation, 0, 200),
        blur: clamp(patch.blur ?? s.fx.blur, 0, 8),
        vignette: clamp(patch.vignette ?? s.fx.vignette, 0, 100),
        playbackRate: clamp(patch.playbackRate ?? s.fx.playbackRate, 0.5, 2.0),
        fadeIn: clamp(patch.fadeIn ?? s.fx.fadeIn, 0, 2.0),
        fadeOut: clamp(patch.fadeOut ?? s.fx.fadeOut, 0, 2.0),
      },
    })),

  resetFx: () =>
    set((s) => ({
      ...pushHistory(s),
      fx: { ...DEFAULT_FX_SETTINGS },
    })),

  updateCaptionSettings: (patch) =>
    set((s) => ({
      ...pushHistory(s),
      captions: {
        ...s.captions,
        ...patch,
        fontSize: clamp(patch.fontSize ?? s.captions.fontSize, 18, 56),
      },
    })),

  addCaptionCue: (text = 'New caption', atTime) => {
    const state = get();
    const duration = state.clip?.duration ?? 10;
    const start = clamp(atTime ?? state.currentTime, 0, Math.max(0, duration - 0.5));
    const end = clamp(start + 2.5, start + 0.5, duration);
    const id = `cap-${captionCounter++}-${Math.round(start * 10)}`;

    const cue: CaptionCue = {
      id,
      startTime: Number(start.toFixed(2)),
      endTime: Number(end.toFixed(2)),
      text: text.slice(0, 220),
    };

    set((s) => ({
      ...pushHistory(s),
      captions: {
        ...s.captions,
        enabled: true,
        cues: [...s.captions.cues, cue].sort((a, b) => a.startTime - b.startTime),
      },
      selectedCaptionId: id,
    }));
    return id;
  },

  updateCaptionCue: (id, patch) =>
    set((s) => {
      const duration = s.clip?.duration ?? 10;
      const cues = s.captions.cues.map((c) => {
        if (c.id !== id) return c;
        const startTime = clamp(patch.startTime ?? c.startTime, 0, Math.max(0, duration - 0.2));
        const endTime = clamp(patch.endTime ?? c.endTime, startTime + 0.2, duration);
        return {
          ...c,
          ...patch,
          startTime: Number(startTime.toFixed(2)),
          endTime: Number(endTime.toFixed(2)),
          text: (patch.text ?? c.text).slice(0, 220),
          translatedText:
            patch.translatedText !== undefined
              ? patch.translatedText.slice(0, 220)
              : c.translatedText,
        };
      });
      return {
        ...pushHistory(s),
        captions: {
          ...s.captions,
          cues: cues.sort((a, b) => a.startTime - b.startTime),
        },
      };
    }),

  removeCaptionCue: (id) =>
    set((s) => ({
      ...pushHistory(s),
      captions: {
        ...s.captions,
        cues: s.captions.cues.filter((c) => c.id !== id),
      },
      selectedCaptionId: s.selectedCaptionId === id ? null : s.selectedCaptionId,
    })),

  replaceCaptionCues: (cues) =>
    set((s) => ({
      ...pushHistory(s),
      captions: {
        ...s.captions,
        enabled: true,
        cues: [...cues].sort((a, b) => a.startTime - b.startTime),
      },
      selectedCaptionId: cues[0]?.id ?? null,
    })),

  selectCaptionCue: (selectedCaptionId) => set({ selectedCaptionId }),

  addOverlay: (kind = 'badge', text = 'NEW FEATURE') => {
    const state = get();
    const duration = state.clip?.duration ?? 10;
    const start = clamp(state.currentTime, 0, Math.max(0, duration - 0.5));
    const end = clamp(start + 3.0, start + 0.5, duration);
    const id = `ov-${overlayCounter++}-${Math.round(start * 10)}`;

    const overlay: TextOverlay = {
      id,
      kind,
      text: text.slice(0, 80),
      startTime: Number(start.toFixed(2)),
      endTime: Number(end.toFixed(2)),
      x: kind === 'badge' ? 0.14 : 0.5,
      y: kind === 'title' ? 0.18 : 0.14,
      color: '#3B82F6',
    };

    set((s) => ({
      ...pushHistory(s),
      overlays: [...s.overlays, overlay],
      selectedOverlayId: id,
    }));
    return id;
  },

  updateOverlay: (id, patch) =>
    set((s) => {
      const duration = s.clip?.duration ?? 10;
      const overlays = s.overlays.map((o) => {
        if (o.id !== id) return o;
        const startTime = clamp(patch.startTime ?? o.startTime, 0, Math.max(0, duration - 0.2));
        const endTime = clamp(patch.endTime ?? o.endTime, startTime + 0.2, duration);
        return {
          ...o,
          ...patch,
          startTime: Number(startTime.toFixed(2)),
          endTime: Number(endTime.toFixed(2)),
          x: clamp(patch.x ?? o.x, 0.08, 0.92),
          y: clamp(patch.y ?? o.y, 0.08, 0.92),
          text: (patch.text ?? o.text).slice(0, 80),
        };
      });
      return { ...pushHistory(s), overlays };
    }),

  removeOverlay: (id) =>
    set((s) => ({
      ...pushHistory(s),
      overlays: s.overlays.filter((o) => o.id !== id),
      selectedOverlayId: s.selectedOverlayId === id ? null : s.selectedOverlayId,
    })),

  selectOverlay: (selectedOverlayId) => set({ selectedOverlayId }),

  setWebcamClip: (objectUrl, fileName) => {
    const prev = get().webcam.objectUrl;
    if (prev && prev !== objectUrl) {
      URL.revokeObjectURL(prev);
    }
    set((s) => ({
      ...pushHistory(s),
      webcam: {
        ...s.webcam,
        enabled: true,
        objectUrl,
        fileName,
      },
    }));
  },

  updateWebcam: (patch) =>
    set((s) => ({
      ...pushHistory(s),
      webcam: {
        ...s.webcam,
        ...patch,
        size: clamp(patch.size ?? s.webcam.size, 0.14, 0.34),
      },
    })),

  clearWebcam: () => {
    const prev = get().webcam.objectUrl;
    if (prev) {
      URL.revokeObjectURL(prev);
    }
    set((s) => ({
      ...pushHistory(s),
      webcam: { ...DEFAULT_WEBCAM },
    }));
  },

  setIdleSegments: (idleSegments) => set({ idleSegments }),

  toggleIdleSegment: (id) =>
    set((s) => ({
      ...pushHistory(s),
      idleSegments: s.idleSegments.map((seg) =>
        seg.id === id ? { ...seg, enabled: !seg.enabled } : seg,
      ),
    })),

  setIsScanningIdle: (isScanningIdle) => set({ isScanningIdle }),

  applyMagicPolish: (detectedSegments, hotspotTimes) =>
    set((s) => {
      const duration = s.clip?.duration ?? 0;
      let nextKeyframes = s.zoomKeyframes;

      if (s.zoomKeyframes.length === 0 && hotspotTimes.length > 0 && duration > 2) {
        nextKeyframes = hotspotTimes.map((t, idx) => ({
          id: `zoom-magic-${idx + 1}-${Math.round(t * 10)}`,
          startTime: Number(clamp(t, 0, Math.max(0, duration - 0.8)).toFixed(2)),
          endTime: Number(clamp(t + 2.2, 0.4, duration).toFixed(2)),
          centerX: idx % 2 === 0 ? 0.5 : 0.42,
          centerY: idx % 2 === 0 ? 0.46 : 0.52,
          scale: 1.85,
          showRipple: true,
        }));
      }

      return {
        ...pushHistory(s),
        padding: 56,
        cornerRadius: 16,
        shadowEnabled: true,
        chromeStyle: 'macos',
        backdropId: 'graphite-blue',
        easingStyle: 'smooth',
        idleSpeedUpEnabled: true,
        idleSpeedMultiplier: 4,
        idleSegments: detectedSegments.map((seg) => ({
          ...seg,
          enabled: true,
          speed: 4,
        })),
        zoomKeyframes: nextKeyframes,
        selectedZoomId: nextKeyframes[0]?.id ?? null,
      };
    }),

  undo: () =>
    set((s) => {
      if (s.past.length === 0) return s;
      const previous = s.past[s.past.length - 1];
      const nextPast = s.past.slice(0, -1);
      const nextFuture = [extractEditState(s), ...s.future].slice(0, MAX_HISTORY);
      return {
        ...cloneEditState(previous),
        past: nextPast,
        future: nextFuture,
      };
    }),

  redo: () =>
    set((s) => {
      if (s.future.length === 0) return s;
      const next = s.future[0];
      const nextFuture = s.future.slice(1);
      const nextPast = [...s.past, extractEditState(s)].slice(-MAX_HISTORY);
      return {
        ...cloneEditState(next),
        past: nextPast,
        future: nextFuture,
      };
    }),

  setExportModalOpen: (isExportModalOpen) => set({ isExportModalOpen }),

  setExportToast: (exportToast) => {
    const prev = get().exportToast;
    if (prev?.result.url && prev.result.url !== exportToast?.result.url) {
      URL.revokeObjectURL(prev.result.url);
    }
    set({ exportToast });
  },

  dismissExportToast: () => {
    const prev = get().exportToast;
    if (prev?.result.url) {
      URL.revokeObjectURL(prev.result.url);
    }
    set({ exportToast: null });
  },
}));
