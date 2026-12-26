export type AspectRatioPreset = 'auto' | '16:9' | '9:16' | '1:1';

export type FrameChromeStyle = 'macos' | 'minimal' | 'none';

export type EasingStyle = 'smooth' | 'snappy' | 'gentle';

export type ExportPresetId = 'social-16-9' | 'vertical-9-16' | 'readme-gif';

export type StudioToolTab = 'frame' | 'fx' | 'text' | 'captions' | 'audio' | 'webcam';

export type FxPresetId =
  | 'none'
  | 'cinema'
  | 'vivid'
  | 'warm'
  | 'cool'
  | 'bw'
  | 'vintage'
  | 'noir';

export interface FxSettings {
  preset: FxPresetId;
  /** 50 - 150 (100 = normal) */
  brightness: number;
  /** 50 - 150 (100 = normal) */
  contrast: number;
  /** 0 - 200 (100 = normal) */
  saturation: number;
  /** 0 - 8 px */
  blur: number;
  /** 0 - 100 % */
  vignette: number;
  /** Base playback speed multiplier (0.5 - 2.0) */
  playbackRate: number;
  /** Intro fade-in duration in seconds (0 - 2.0) */
  fadeIn: number;
  /** Outro fade-out duration in seconds (0 - 2.0) */
  fadeOut: number;
}

export type CaptionStyle = 'pill' | 'classic' | 'bold' | 'keynote';
export type CaptionPosition = 'bottom' | 'center' | 'top';

export interface CaptionCue {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
  /** Optional translated line shown when translation display mode is active */
  translatedText?: string;
}

export interface CaptionSettings {
  enabled: boolean;
  style: CaptionStyle;
  position: CaptionPosition;
  fontSize: number;
  showTranslation: boolean;
  cues: CaptionCue[];
}

export type OverlayKind = 'title' | 'badge' | 'callout';

export interface TextOverlay {
  id: string;
  kind: OverlayKind;
  text: string;
  startTime: number;
  endTime: number;
  /** Normalized anchor X/Y in [0, 1] inside the output canvas */
  x: number;
  y: number;
  color: string;
}

export type WebcamShape = 'circle' | 'rounded' | 'pill';
export type WebcamCorner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

export interface WebcamSettings {
  enabled: boolean;
  objectUrl: string | null;
  fileName: string | null;
  shape: WebcamShape;
  corner: WebcamCorner;
  /** Fraction of canvas width (0.14 - 0.34) */
  size: number;
  mirror: boolean;
  borderColor: string;
}

export interface BackdropPreset {
  id: string;
  label: string;
  kind: 'gradient' | 'solid';
  color: string;
  css: string;
  stops?: Array<{
    cx: number;
    cy: number;
    r: number;
    color: string;
    alpha?: number;
  }>;
  baseColor?: string;
}

export interface ZoomKeyframe {
  id: string;
  startTime: number;
  endTime: number;
  centerX: number;
  centerY: number;
  scale: number;
  showRipple: boolean;
}

export interface IdleSegment {
  id: string;
  startTime: number;
  endTime: number;
  enabled: boolean;
  speed: number;
}

export interface ClipMetadata {
  fileName: string;
  originalSize: number;
  mimeType: string;
  width: number;
  height: number;
  duration: number;
  objectUrl: string;
  warning?: string;
}

export interface StudioEditState {
  aspectRatio: AspectRatioPreset;
  padding: number;
  cornerRadius: number;
  shadowEnabled: boolean;
  chromeStyle: FrameChromeStyle;
  backdropId: string;
  customBackdropColor: string;
  zoomStrength: number;
  easingStyle: EasingStyle;
  idleSpeedUpEnabled: boolean;
  idleSpeedMultiplier: number;
  trimStart: number;
  trimEnd: number;
  zoomKeyframes: ZoomKeyframe[];
  idleSegments: IdleSegment[];
  fx: FxSettings;
  captions: CaptionSettings;
  overlays: TextOverlay[];
  webcam: WebcamSettings;
  muted: boolean;
  volume: number;
}

export interface ExportResult {
  blob: Blob;
  url: string;
  fileName: string;
  mimeType: string;
  originalSize: number;
  exportedSize: number;
  width: number;
  height: number;
  duration: number;
  preset: ExportPresetId;
  underTenMb: boolean;
}

export interface ExportProgress {
  phase: 'preparing' | 'rendering' | 'encoding' | 'optimizing' | 'done';
  percent: number;
  message: string;
}

export interface ExportToastState {
  result: ExportResult;
  visible: boolean;
}
