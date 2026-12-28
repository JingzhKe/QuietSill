import fs from 'node:fs';
import type { AppConfig, CoreModuleId } from '../src/types/workbench';
import { getWorkspacePaths } from './workspace';

const DEFAULT_MODULES: { id: CoreModuleId; enabled: boolean; order: number }[] = [
  { id: 'pomodoro', enabled: true, order: 0 },
  { id: 'timeblock', enabled: true, order: 1 },
  { id: 'calendar', enabled: true, order: 2 },
  { id: 'checkin', enabled: true, order: 3 },
  { id: 'todos', enabled: true, order: 4 },
  { id: 'notes', enabled: true, order: 5 },
  { id: 'pdf', enabled: true, order: 6 },
  { id: 'mindmap', enabled: true, order: 7 },
  { id: 'flowchart', enabled: true, order: 8 },
];

export const DEFAULT_APP_CONFIG: AppConfig = {
  themePreset: 'island-blue',
  colorMode: 'light',
  modules: DEFAULT_MODULES,
  activeWallpaperId: 'study-snow',
  customWallpapers: [],
  customMusic: [],
  noiseVolumes: {
    rain: 0,
    ocean: 0,
    stream: 0,
    forest: 0,
    campfire: 0,
    night: 0,
  },
  musicVolume: 0.55,
  pomodoro: {
    workMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    longBreakInterval: 4,
    autoEnterImmersive: true,
    autoEnableDnd: false,
    soundOnFinish: true,
    desktopNotification: true,
    chimePreset: 'bell',
  },
  dndTargets: [
    'WeChat',
    'Weixin',
    'QQ',
    'Feishu',
    'Lark',
    'DingTalk',
    'Discord',
    'Telegram',
    'chrome',
    'msedge',
    'firefox',
  ],
  minimizeToTray: true,
  autoLaunch: false,
  sidebarCollapsed: false,
  quickCaptureShortcut: 'Alt+Space',
  zoteroDbPath: '',
};

let currentConfig: AppConfig | null = null;

export function loadConfig(): AppConfig {
  if (currentConfig) return currentConfig;
  const { configFile } = getWorkspacePaths();
  try {
    if (fs.existsSync(configFile)) {
      const parsed = JSON.parse(fs.readFileSync(configFile, 'utf-8')) as Partial<AppConfig>;
      const existingModules =
        Array.isArray(parsed.modules) && parsed.modules.length > 0
          ? [...parsed.modules]
          : [...DEFAULT_MODULES];
      // Ensure any newly introduced built-in core modules are merged in without overwriting user order
      for (const def of DEFAULT_MODULES) {
        if (!existingModules.some((m) => m.id === def.id)) {
          existingModules.push({ ...def, order: existingModules.length });
        }
      }
      currentConfig = {
        ...DEFAULT_APP_CONFIG,
        ...parsed,
        pomodoro: { ...DEFAULT_APP_CONFIG.pomodoro, ...(parsed.pomodoro ?? {}) },
        noiseVolumes: { ...DEFAULT_APP_CONFIG.noiseVolumes, ...(parsed.noiseVolumes ?? {}) },
        modules: existingModules,
      };
      return currentConfig;
    }
  } catch (err) {
    console.warn('[config] Failed to read config.json, using defaults:', err);
  }
  currentConfig = structuredClone(DEFAULT_APP_CONFIG);
  saveConfig(currentConfig);
  return currentConfig;
}

export function reloadConfig(): AppConfig {
  currentConfig = null;
  return loadConfig();
}

export function saveConfig(next: AppConfig): AppConfig {
  const { configFile } = getWorkspacePaths();
  currentConfig = next;
  fs.writeFileSync(configFile, JSON.stringify(next, null, 2), 'utf-8');
  return currentConfig;
}

export function updateConfig(patch: Partial<AppConfig>): AppConfig {
  const base = loadConfig();
  const merged: AppConfig = {
    ...base,
    ...patch,
    pomodoro: patch.pomodoro ? { ...base.pomodoro, ...patch.pomodoro } : base.pomodoro,
    noiseVolumes: patch.noiseVolumes
      ? { ...base.noiseVolumes, ...patch.noiseVolumes }
      : base.noiseVolumes,
  };
  return saveConfig(merged);
}
