import { create } from 'zustand';
import { getApi } from '@/core/api';
import { ambientAudio, type NoiseId } from '@/core/ambientSound';
import { applyThemeToDocument } from '@/core/themes';
import { BUILTIN_WALLPAPERS } from '@/core/wallpapers';
import type {
  AppConfig,
  CoreModuleId,
  DndStatus,
  InstalledPlugin,
  NavViewId,
  WallpaperItem,
} from '@/types/workbench';

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'info' | 'success' | 'error';
}

interface AppState {
  ready: boolean;
  config: AppConfig | null;
  themeVars: Record<string, string>;
  activeView: NavViewId;
  splitView: NavViewId | null;
  splitRatio: number;
  focusEntityId: string | null;
  plugins: InstalledPlugin[];
  dndStatus: DndStatus;
  commandOpen: boolean;
  shortcutsOpen: boolean;
  immersiveMode: boolean;
  floatingTimerOpen: boolean;
  toasts: ToastMessage[];

  init: () => Promise<void>;
  setActiveView: (view: NavViewId, entityId?: string | null) => void;
  setSplitView: (view: NavViewId | null) => void;
  toggleSplitMode: () => void;
  swapSplitViews: () => void;
  setSplitRatio: (ratio: number) => void;
  updateConfig: (patch: Partial<AppConfig>) => Promise<void>;
  refreshPlugins: () => Promise<void>;
  setNoiseVolume: (id: NoiseId, vol: number) => void;
  setMusicVolume: (vol: number) => void;
  toggleDnd: (force?: boolean) => Promise<void>;
  setCommandOpen: (open: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;
  setImmersiveMode: (flag: boolean) => Promise<void>;
  toggleFloatingTimer: (show?: boolean) => Promise<void>;
  getAllWallpapers: () => WallpaperItem[];
  getActiveWallpaper: () => WallpaperItem;
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  toggleModuleEnabled: (id: CoreModuleId, enabled: boolean) => Promise<void>;
  reorderModule: (id: CoreModuleId, direction: 'up' | 'down') => Promise<void>;
}

export const useAppStore = create<AppState>((set, get) => ({
  ready: false,
  config: null,
  themeVars: {},
  activeView: 'dashboard',
  splitView: null,
  splitRatio: 0.52,
  focusEntityId: null,
  plugins: [],
  dndStatus: { active: false, supported: false, mutedApps: [] },
  commandOpen: false,
  shortcutsOpen: false,
  immersiveMode: false,
  floatingTimerOpen: false,
  toasts: [],

  init: async () => {
    const api = getApi();
    const [config, plugins, dndStatus] = await Promise.all([
      api.system.getConfig(),
      api.plugins.list(),
      api.system.getDndStatus(),
    ]);

    const themeVars = applyThemeToDocument(config.themePreset, config.colorMode);
    ambientAudio.setMusicVolume(config.musicVolume ?? 0.55);

    set({
      ready: true,
      config,
      themeVars,
      plugins,
      dndStatus,
    });
  },

  setActiveView: (view, entityId = null) => {
    set({ activeView: view, focusEntityId: entityId });
  },

  setSplitView: (view) => {
    set({ splitView: view });
  },

  toggleSplitMode: () => {
    const cur = get().splitView;
    if (cur) {
      set({ splitView: null });
      return;
    }
    const left = get().activeView;
    const companion: NavViewId =
      left === 'pdf'
        ? 'notes'
        : left === 'notes'
        ? 'mindmap'
        : left === 'mindmap'
        ? 'notes'
        : left === 'todos'
        ? 'calendar'
        : left === 'calendar'
        ? 'todos'
        : left === 'flowchart'
        ? 'notes'
        : 'notes';
    set({ splitView: companion });
  },

  swapSplitViews: () => {
    const { activeView, splitView } = get();
    if (!splitView) return;
    set({ activeView: splitView, splitView: activeView });
  },

  setSplitRatio: (ratio) => {
    set({ splitRatio: Math.max(0.28, Math.min(0.72, ratio)) });
  },

  updateConfig: async (patch) => {
    const api = getApi();
    const next = await api.system.updateConfig(patch);
    const themeVars = applyThemeToDocument(next.themePreset, next.colorMode);
    set({ config: next, themeVars });
  },

  refreshPlugins: async () => {
    const plugins = await getApi().plugins.list();
    set({ plugins });
  },

  setNoiseVolume: (id, vol) => {
    ambientAudio.setNoiseVolume(id, vol);
    const cfg = get().config;
    if (!cfg) return;
    const nextVolumes = { ...cfg.noiseVolumes, [id]: vol };
    set({ config: { ...cfg, noiseVolumes: nextVolumes } });
    void getApi().system.updateConfig({ noiseVolumes: nextVolumes });
  },

  setMusicVolume: (vol) => {
    ambientAudio.setMusicVolume(vol);
    const cfg = get().config;
    if (!cfg) return;
    set({ config: { ...cfg, musicVolume: vol } });
    void getApi().system.updateConfig({ musicVolume: vol });
  },

  toggleDnd: async (force) => {
    const cur = get().dndStatus;
    const target = force ?? !cur.active;
    const next = await getApi().system.setDndActive(target);
    set({ dndStatus: next });
    if (next.lastError) {
      get().pushToast(`勿扰模式切换提示：${next.lastError}`, 'error');
    } else if (next.active) {
      const appMsg = next.mutedApps.length > 0 ? `已静音：${next.mutedApps.join('、')}` : '勿扰已开启（QuietSill 音频不受影响）';
      get().pushToast(appMsg, 'success');
    } else {
      get().pushToast('已关闭勿扰模式并恢复应用音量', 'info');
    }
  },

  setCommandOpen: (open) => set({ commandOpen: open }),
  setShortcutsOpen: (open) => set({ shortcutsOpen: open }),

  setImmersiveMode: async (flag) => {
    set({ immersiveMode: flag });
    try {
      await getApi().system.setFullscreen(flag);
    } catch {}
  },

  toggleFloatingTimer: async (show) => {
    const opened = await getApi().system.toggleFloatingTimer(show);
    set({ floatingTimerOpen: opened });
  },

  getAllWallpapers: () => {
    const custom = get().config?.customWallpapers ?? [];
    return [...BUILTIN_WALLPAPERS, ...custom];
  },

  getActiveWallpaper: () => {
    const all = get().getAllWallpapers();
    const id = get().config?.activeWallpaperId ?? 'study-snow';
    return all.find((w) => w.id === id) ?? BUILTIN_WALLPAPERS[0];
  },

  pushToast: (text, tone = 'info') => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts, { id, text, tone }] }));
    window.setTimeout(() => {
      get().dismissToast(id);
    }, 3200);
  },

  dismissToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  toggleModuleEnabled: async (id, enabled) => {
    const cfg = get().config;
    if (!cfg) return;
    const modules = cfg.modules.map((m) => (m.id === id ? { ...m, enabled } : m));
    await get().updateConfig({ modules });
    if (!enabled && get().activeView === id) {
      set({ activeView: 'dashboard' });
    }
  },

  reorderModule: async (id, direction) => {
    const cfg = get().config;
    if (!cfg) return;
    const sorted = [...cfg.modules].sort((a, b) => a.order - b.order);
    const idx = sorted.findIndex((m) => m.id === id);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= sorted.length) return;
    const tmp = sorted[idx];
    sorted[idx] = sorted[swapIdx];
    sorted[swapIdx] = tmp;
    const updated = sorted.map((m, i) => ({ ...m, order: i }));
    await get().updateConfig({ modules: updated });
  },
}));
