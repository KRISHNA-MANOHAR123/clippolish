import type { FxPresetId, FxSettings } from '../types/studio';

export interface FxPresetDefinition {
  id: FxPresetId;
  label: string;
  filter: Partial<Pick<FxSettings, 'brightness' | 'contrast' | 'saturation' | 'blur' | 'vignette'>>;
  /** Extra CSS filter tint (sepia / grayscale / hue-rotate) applied cleanly on canvas */
  extraCss: string;
}

export const DEFAULT_FX_SETTINGS: FxSettings = {
  preset: 'none',
  brightness: 100,
  contrast: 100,
  saturation: 100,
  blur: 0,
  vignette: 0,
  playbackRate: 1,
  fadeIn: 0,
  fadeOut: 0,
};

export const FX_PRESETS: FxPresetDefinition[] = [
  {
    id: 'none',
    label: 'Original',
    filter: { brightness: 100, contrast: 100, saturation: 100, blur: 0, vignette: 0 },
    extraCss: '',
  },
  {
    id: 'cinema',
    label: 'Cinema',
    filter: { brightness: 96, contrast: 116, saturation: 92, blur: 0, vignette: 35 },
    extraCss: 'sepia(0.08)',
  },
  {
    id: 'vivid',
    label: 'Vivid',
    filter: { brightness: 104, contrast: 112, saturation: 138, blur: 0, vignette: 0 },
    extraCss: '',
  },
  {
    id: 'warm',
    label: 'Warm',
    filter: { brightness: 103, contrast: 105, saturation: 112, blur: 0, vignette: 18 },
    extraCss: 'sepia(0.22)',
  },
  {
    id: 'cool',
    label: 'Cool',
    filter: { brightness: 101, contrast: 108, saturation: 95, blur: 0, vignette: 15 },
    extraCss: 'hue-rotate(12deg)',
  },
  {
    id: 'bw',
    label: 'Mono',
    filter: { brightness: 102, contrast: 120, saturation: 0, blur: 0, vignette: 24 },
    extraCss: 'grayscale(1)',
  },
  {
    id: 'vintage',
    label: 'Vintage',
    filter: { brightness: 98, contrast: 92, saturation: 78, blur: 0, vignette: 42 },
    extraCss: 'sepia(0.38)',
  },
  {
    id: 'noir',
    label: 'Noir',
    filter: { brightness: 90, contrast: 140, saturation: 0, blur: 0, vignette: 58 },
    extraCss: 'grayscale(1)',
  },
];

export function buildCanvasFilterString(fx: FxSettings): string {
  const preset = FX_PRESETS.find((p) => p.id === fx.preset) ?? FX_PRESETS[0];
  const parts = [
    `brightness(${fx.brightness}%)`,
    `contrast(${fx.contrast}%)`,
    `saturate(${fx.saturation}%)`,
  ];
  if (fx.blur > 0) {
    parts.push(`blur(${fx.blur.toFixed(1)}px)`);
  }
  if (preset.extraCss) {
    parts.push(preset.extraCss);
  }
  return parts.join(' ');
}

export function isDefaultFx(fx: FxSettings): boolean {
  return (
    fx.preset === 'none' &&
    fx.brightness === 100 &&
    fx.contrast === 100 &&
    fx.saturation === 100 &&
    fx.blur === 0 &&
    fx.vignette === 0
  );
}
