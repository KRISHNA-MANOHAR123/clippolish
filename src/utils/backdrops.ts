import type { BackdropPreset } from '../types/studio';

/**
 * Curated studio backdrops: subtle mesh gradients + clean solid mattes.
 * Drawn procedurally onto the 2D canvas with zero external image fetches.
 */
export const BACKDROP_PRESETS: BackdropPreset[] = [
  {
    id: 'graphite-blue',
    label: 'Slate Blue',
    kind: 'gradient',
    color: '#0E121B',
    baseColor: '#0B0E15',
    css: 'radial-gradient(circle at 18% 22%, rgba(59,130,246,0.34), transparent 55%), radial-gradient(circle at 82% 78%, rgba(30,64,175,0.28), transparent 60%), #0B0E15',
    stops: [
      { cx: 0.18, cy: 0.22, r: 0.65, color: '#3B82F6', alpha: 0.34 },
      { cx: 0.82, cy: 0.78, r: 0.7, color: '#1E40AF', alpha: 0.28 },
    ],
  },
  {
    id: 'obsidian-steel',
    label: 'Obsidian',
    kind: 'gradient',
    color: '#12141A',
    baseColor: '#0B0C10',
    css: 'radial-gradient(circle at 20% 15%, rgba(148,163,184,0.22), transparent 55%), radial-gradient(circle at 80% 85%, rgba(71,85,105,0.25), transparent 60%), #0B0C10',
    stops: [
      { cx: 0.2, cy: 0.15, r: 0.62, color: '#94A3B8', alpha: 0.22 },
      { cx: 0.8, cy: 0.85, r: 0.65, color: '#475569', alpha: 0.25 },
    ],
  },
  {
    id: 'nordic-mist',
    label: 'Nordic Mist',
    kind: 'gradient',
    color: '#1E293B',
    baseColor: '#17202E',
    css: 'radial-gradient(circle at 15% 25%, rgba(56,189,248,0.26), transparent 58%), radial-gradient(circle at 85% 75%, rgba(148,163,184,0.24), transparent 58%), #17202E',
    stops: [
      { cx: 0.15, cy: 0.25, r: 0.68, color: '#38BDF8', alpha: 0.26 },
      { cx: 0.85, cy: 0.75, r: 0.65, color: '#94A3B8', alpha: 0.24 },
    ],
  },
  {
    id: 'silver-studio',
    label: 'Silver Studio',
    kind: 'gradient',
    color: '#D8DCE3',
    baseColor: '#C9CFD9',
    css: 'radial-gradient(circle at 20% 20%, rgba(255,255,255,0.75), transparent 58%), radial-gradient(circle at 82% 82%, rgba(148,163,184,0.5), transparent 60%), #C9CFD9',
    stops: [
      { cx: 0.2, cy: 0.2, r: 0.65, color: '#FFFFFF', alpha: 0.75 },
      { cx: 0.82, cy: 0.82, r: 0.68, color: '#94A3B8', alpha: 0.45 },
    ],
  },
  {
    id: 'deep-emerald',
    label: 'Pine Matte',
    kind: 'gradient',
    color: '#0C1714',
    baseColor: '#0A1110',
    css: 'radial-gradient(circle at 22% 22%, rgba(16,185,129,0.24), transparent 55%), radial-gradient(circle at 80% 80%, rgba(15,118,110,0.25), transparent 60%), #0A1110',
    stops: [
      { cx: 0.22, cy: 0.22, r: 0.64, color: '#10B981', alpha: 0.24 },
      { cx: 0.8, cy: 0.8, r: 0.68, color: '#0F766E', alpha: 0.25 },
    ],
  },
  {
    id: 'warm-sand',
    label: 'Warm Paper',
    kind: 'gradient',
    color: '#E5DFD5',
    baseColor: '#D8D0C4',
    css: 'radial-gradient(circle at 18% 18%, rgba(255,251,245,0.85), transparent 55%), radial-gradient(circle at 82% 84%, rgba(180,165,145,0.45), transparent 60%), #D8D0C4',
    stops: [
      { cx: 0.18, cy: 0.18, r: 0.62, color: '#FFFBF5', alpha: 0.85 },
      { cx: 0.82, cy: 0.84, r: 0.68, color: '#B4A591', alpha: 0.45 },
    ],
  },
  {
    id: 'graphite-amber',
    label: 'Bronze Dark',
    kind: 'gradient',
    color: '#171412',
    baseColor: '#100E0C',
    css: 'radial-gradient(circle at 22% 20%, rgba(217,119,6,0.24), transparent 55%), radial-gradient(circle at 82% 82%, rgba(120,113,108,0.28), transparent 60%), #100E0C',
    stops: [
      { cx: 0.22, cy: 0.2, r: 0.62, color: '#D97706', alpha: 0.24 },
      { cx: 0.82, cy: 0.82, r: 0.68, color: '#78716C', alpha: 0.28 },
    ],
  },
  {
    id: 'indigo-slate',
    label: 'Dusk Indigo',
    kind: 'gradient',
    color: '#111322',
    baseColor: '#0C0E18',
    css: 'radial-gradient(circle at 20% 20%, rgba(99,102,241,0.28), transparent 55%), radial-gradient(circle at 82% 80%, rgba(59,130,246,0.22), transparent 60%), #0C0E18',
    stops: [
      { cx: 0.2, cy: 0.2, r: 0.65, color: '#6366F1', alpha: 0.28 },
      { cx: 0.82, cy: 0.8, r: 0.68, color: '#3B82F6', alpha: 0.22 },
    ],
  },
  {
    id: 'solid-matte-dark',
    label: 'Matte Black',
    kind: 'solid',
    color: '#111216',
    css: '#111216',
  },
  {
    id: 'solid-slate',
    label: 'Slate',
    kind: 'solid',
    color: '#1E222A',
    css: '#1E222A',
  },
  {
    id: 'solid-light',
    label: 'Paper',
    kind: 'solid',
    color: '#EAECEF',
    css: '#EAECEF',
  },
  {
    id: 'custom',
    label: 'Custom',
    kind: 'solid',
    color: '#182235',
    css: '#182235',
  },
];

export function resolveBackdrop(backdropId: string, customColor: string): BackdropPreset {
  if (backdropId === 'custom') {
    const safeColor = /^#[0-9a-fA-F]{6}$/.test(customColor) ? customColor : '#182235';
    return {
      id: 'custom',
      label: 'Custom',
      kind: 'solid',
      color: safeColor,
      css: safeColor,
    };
  }
  return BACKDROP_PRESETS.find((p) => p.id === backdropId) ?? BACKDROP_PRESETS[0];
}
