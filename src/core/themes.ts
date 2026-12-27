import type { ColorMode, ThemePresetId } from '@/types/workbench';

export interface ThemePreset {
  id: ThemePresetId;
  name: string;
  swatch: string;
  accentRgb: string;
  accentSoftRgb: string;
  accentStrongRgb: string;
  darkAccentRgb: string;
  darkAccentSoftRgb: string;
  darkAccentStrongRgb: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'island-blue',
    name: '海屿晴蓝',
    swatch: '#0ea5e9',
    accentRgb: '14 132 199',
    accentSoftRgb: '224 242 254',
    accentStrongRgb: '3 105 161',
    darkAccentRgb: '56 189 248',
    darkAccentSoftRgb: '12 74 110',
    darkAccentStrongRgb: '125 211 252',
  },
  {
    id: 'forest-moss',
    name: '森林青苔',
    swatch: '#10b981',
    accentRgb: '16 155 110',
    accentSoftRgb: '209 250 229',
    accentStrongRgb: '4 120 87',
    darkAccentRgb: '52 211 153',
    darkAccentSoftRgb: '6 78 59',
    darkAccentStrongRgb: '110 231 183',
  },
  {
    id: 'twilight-violet',
    name: '暮光紫罗兰',
    swatch: '#8b5cf6',
    accentRgb: '124 58 237',
    accentSoftRgb: '237 233 254',
    accentStrongRgb: '91 33 182',
    darkAccentRgb: '167 139 250',
    darkAccentSoftRgb: '76 29 149',
    darkAccentStrongRgb: '196 181 253',
  },
  {
    id: 'warm-amber',
    name: '暖木琥珀',
    swatch: '#f59e0b',
    accentRgb: '217 119 6',
    accentSoftRgb: '254 243 199',
    accentStrongRgb: '180 83 9',
    darkAccentRgb: '251 191 36',
    darkAccentSoftRgb: '120 53 15',
    darkAccentStrongRgb: '252 211 77',
  },
  {
    id: 'sakura-crimson',
    name: '樱落绯红',
    swatch: '#f43f5e',
    accentRgb: '225 29 72',
    accentSoftRgb: '255 228 230',
    accentStrongRgb: '190 18 60',
    darkAccentRgb: '251 113 133',
    darkAccentSoftRgb: '136 19 55',
    darkAccentStrongRgb: '253 164 175',
  },
  {
    id: 'minimal-slate',
    name: '极简石墨',
    swatch: '#475569',
    accentRgb: '71 85 105',
    accentSoftRgb: '226 232 240',
    accentStrongRgb: '30 41 59',
    darkAccentRgb: '148 163 184',
    darkAccentSoftRgb: '30 41 59',
    darkAccentStrongRgb: '203 213 225',
  },
];

export function resolveIsDark(mode: ColorMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function getThemeCssVars(presetId: ThemePresetId, mode: ColorMode): Record<string, string> {
  const preset = THEME_PRESETS.find((p) => p.id === presetId) ?? THEME_PRESETS[0];
  const isDark = resolveIsDark(mode);
  return {
    '--accent-rgb': isDark ? preset.darkAccentRgb : preset.accentRgb,
    '--accent-soft-rgb': isDark ? preset.darkAccentSoftRgb : preset.accentSoftRgb,
    '--accent-strong-rgb': isDark ? preset.darkAccentStrongRgb : preset.accentStrongRgb,
    '--surface-rgb': isDark ? '11 17 29' : '244 247 251',
    '--surface-muted-rgb': isDark ? '18 26 42' : '234 240 247',
    '--surface-elevated-rgb': isDark ? '23 33 52' : '255 255 255',
    '--ink-rgb': isDark ? '241 245 249' : '15 23 42',
    '--ink-muted-rgb': isDark ? '148 163 184' : '100 116 139',
    '--line-rgb': isDark ? '44 58 82' : '203 213 225',
  };
}

export function applyThemeToDocument(presetId: ThemePresetId, mode: ColorMode): Record<string, string> {
  const isDark = resolveIsDark(mode);
  const vars = getThemeCssVars(presetId, mode);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    for (const [k, v] of Object.entries(vars)) {
      root.style.setProperty(k, v);
    }
  }
  return vars;
}
