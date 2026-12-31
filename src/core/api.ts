import type {
  AppConfig,
  CheckinRecord,
  FlowchartDoc,
  InstalledPlugin,
  MindMapDoc,
  NoteDoc,
  PomodoroSession,
  QuietSillAPI,
  TodoItem,
} from '@/types/workbench';

const DEFAULT_FALLBACK_CONFIG: AppConfig = {
  themePreset: 'island-blue',
  colorMode: 'light',
  modules: [
    { id: 'pomodoro', enabled: true, order: 0 },
    { id: 'timeblock', enabled: true, order: 1 },
    { id: 'calendar', enabled: true, order: 2 },
    { id: 'checkin', enabled: true, order: 3 },
    { id: 'todos', enabled: true, order: 4 },
    { id: 'notes', enabled: true, order: 5 },
    { id: 'pdf', enabled: true, order: 6 },
    { id: 'mindmap', enabled: true, order: 7 },
    { id: 'flowchart', enabled: true, order: 8 },
  ],
  activeWallpaperId: 'study-snow',
  customWallpapers: [],
  customMusic: [],
  noiseVolumes: { rain: 0, ocean: 0, stream: 0, forest: 0, campfire: 0, night: 0 },
  musicVolume: 0.55,
  pomodoro: {
    workMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    longBreakInterval: 4,
    autoEnterImmersive: true,
    autoEnableDnd: false,
    soundOnFinish: true,
  },
  dndTargets: ['WeChat', 'QQ', 'Feishu'],
  minimizeToTray: true,
  sidebarCollapsed: false,
};

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`quietsill_${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLS<T>(key: string, val: T): T {
  try {
    localStorage.setItem(`quietsill_${key}`, JSON.stringify(val));
  } catch {}
  return val;
}

function createBrowserFallbackApi(): QuietSillAPI {
  return {
    system: {
      getInfo: async () => ({ version: '1.0.0-web', platform: 'web', dataDir: 'Browser LocalStorage' }),
      getConfig: async () => readLS('config', DEFAULT_FALLBACK_CONFIG),
      updateConfig: async (patch) => {
        const cur = readLS('config', DEFAULT_FALLBACK_CONFIG);
        const next: AppConfig = {
          ...cur,
          ...patch,
          pomodoro: patch.pomodoro ? { ...cur.pomodoro, ...patch.pomodoro } : cur.pomodoro,
          noiseVolumes: patch.noiseVolumes ? { ...cur.noiseVolumes, ...patch.noiseVolumes } : cur.noiseVolumes,
        };
        return writeLS('config', next);
      },
      openDataDir: async () => {},
      pickWorkspaceDir: async () => ({ canceled: true }),
      switchWorkspaceDir: async () => ({ ok: false, dataDir: '', isCustom: false, error: '仅桌面端支持切换本地目录' }),
      resetWorkspaceDir: async () => ({ ok: false, dataDir: '', isCustom: false, error: '仅桌面端支持切换本地目录' }),
      exportBackupZip: async () => ({ canceled: true }),
      importBackupZip: async () => ({ canceled: true }),
      listAutoSnapshots: async () => [],
      createSnapshotNow: async () => ({ fileName: '', filePath: '', date: '', sizeBytes: 0 }),
      restoreAutoSnapshot: async () => ({ restored: false }),
      setFullscreen: async (flag) => {
        try {
          if (flag && !document.fullscreenElement) await document.documentElement.requestFullscreen();
          else if (!flag && document.fullscreenElement) await document.exitFullscreen();
        } catch {}
        return Boolean(document.fullscreenElement);
      },
      toggleFloatingTimer: async () => false,
      syncFloatingTimer: () => {},
      sendFloatingAction: () => {},
      onFloatingUpdate: () => () => {},
      onFloatingAction: () => () => {},
      getDndStatus: async () => ({ active: false, supported: false, mutedApps: [] }),
      setDndActive: async () => ({ active: false, supported: false, mutedApps: [] }),
      toggleQuickCapture: async () => false,
      onQuickCaptureSaved: () => () => {},
      setAutoLaunch: async (enabled) => ({ enabled, supported: false }),
      setQuickCaptureShortcut: async (accelerator) => ({ ok: true, activeShortcut: accelerator }),
      notify: async () => false,
      checkForUpdates: async () => ({
        currentVersion: '1.0.6',
        latestVersion: '1.0.6',
        hasUpdate: false,
        releaseName: '',
        releaseUrl: 'https://github.com/JingzhKe/QuietSill/releases',
        publishedAt: '',
        notes: '',
        assets: [],
      }),
      openExternalUrl: async (url) => {
        window.open(url, '_blank', 'noopener,noreferrer');
      },
    },
    checkin: {
      list: async () => readLS<CheckinRecord[]>('checkins', []),
      upsert: async (input) => {
        const date = input.date || new Date().toISOString().slice(0, 10);
        const list = readLS<CheckinRecord[]>('checkins', []);
        const now = new Date().toISOString();
        const idx = list.findIndex((c) => c.date === date);
        const rec: CheckinRecord = {
          date,
          mood: input.mood,
          note: input.note,
          focusMinutes: idx >= 0 ? list[idx].focusMinutes : 0,
          createdAt: idx >= 0 ? list[idx].createdAt : now,
          updatedAt: now,
        };
        if (idx >= 0) list[idx] = rec;
        else list.unshift(rec);
        writeLS('checkins', list);
        return rec;
      },
      stats: async () => {
        const list = readLS<CheckinRecord[]>('checkins', []);
        const today = new Date().toISOString().slice(0, 10);
        return {
          totalDays: list.length,
          currentStreak: list.some((c) => c.date === today) ? 1 : 0,
          longestStreak: list.length > 0 ? 1 : 0,
          todayCheckedIn: list.some((c) => c.date === today),
          totalFocusMinutes: list.reduce((a, b) => a + b.focusMinutes, 0),
        };
      },
    },
    todos: {
      list: async () => readLS<TodoItem[]>('todos', []),
      create: async (input) => {
        const list = readLS<TodoItem[]>('todos', []);
        const now = new Date().toISOString();
        const item: TodoItem = {
          id: `todo_${Date.now()}`,
          title: input.title,
          description: input.description ?? '',
          quadrant: input.quadrant ?? 2,
          completed: false,
          dueDate: input.dueDate ?? null,
          tags: input.tags ?? [],
          focusMinutes: 0,
          subtasks: [],
          createdAt: now,
          updatedAt: now,
        };
        list.unshift(item);
        writeLS('todos', list);
        return item;
      },
      update: async (id, patch) => {
        const list = readLS<TodoItem[]>('todos', []);
        const idx = list.findIndex((t) => t.id === id);
        if (idx < 0) throw new Error('Not found');
        list[idx] = { ...list[idx], ...patch, updatedAt: new Date().toISOString() };
        writeLS('todos', list);
        return list[idx];
      },
      remove: async (id) => {
        writeLS(
          'todos',
          readLS<TodoItem[]>('todos', []).filter((t) => t.id !== id)
        );
      },
      addSubtask: async (todoId, title) => {
        const list = readLS<TodoItem[]>('todos', []);
        const t = list.find((x) => x.id === todoId);
        if (!t) throw new Error('Not found');
        const sub = { id: `sub_${Date.now()}`, todoId, title, completed: false, sortOrder: t.subtasks.length };
        t.subtasks.push(sub);
        writeLS('todos', list);
        return sub;
      },
      toggleSubtask: async (subtaskId) => {
        const list = readLS<TodoItem[]>('todos', []);
        for (const t of list) {
          const s = t.subtasks.find((x) => x.id === subtaskId);
          if (s) {
            s.completed = !s.completed;
            writeLS('todos', list);
            return s;
          }
        }
        throw new Error('Not found');
      },
      removeSubtask: async (subtaskId) => {
        const list = readLS<TodoItem[]>('todos', []);
        for (const t of list) {
          t.subtasks = t.subtasks.filter((x) => x.id !== subtaskId);
        }
        writeLS('todos', list);
      },
    },
    pomodoro: {
      listSessions: async () => readLS<PomodoroSession[]>('pomodoros', []),
      recordSession: async (input) => {
        const list = readLS<PomodoroSession[]>('pomodoros', []);
        const rec: PomodoroSession = { id: `p_${Date.now()}`, ...input };
        list.unshift(rec);
        writeLS('pomodoros', list);
        return rec;
      },
      todaySummary: async () => {
        const today = new Date().toISOString().slice(0, 10);
        const list = readLS<PomodoroSession[]>('pomodoros', []).filter(
          (s) => s.phase === 'work' && s.startedAt.startsWith(today)
        );
        return {
          minutes: list.reduce((a, b) => a + b.durationMinutes, 0),
          count: list.length,
        };
      },
    },
    notes: {
      list: async () => readLS<NoteDoc[]>('notes', []).map(({ content: _, ...m }) => m),
      get: async (id) => readLS<NoteDoc[]>('notes', []).find((n) => n.id === id) ?? null,
      save: async (doc) => {
        const list = readLS<NoteDoc[]>('notes', []);
        const now = new Date().toISOString();
        const id = doc.id || `note_${Date.now()}`;
        const links = Array.from(
          new Set((doc.content.match(/\[\[([^\]|#]+)/g) ?? []).map((s) => s.slice(2).trim()))
        );
        const saved: NoteDoc = {
          id,
          title: doc.title || '未命名笔记',
          folder: doc.folder ?? '默认笔记本',
          tags: doc.tags ?? [],
          pinned: doc.pinned ?? false,
          excerpt: doc.content.slice(0, 100),
          links,
          createdAt: doc.createdAt ?? now,
          updatedAt: now,
          content: doc.content,
        };
        const idx = list.findIndex((n) => n.id === id);
        if (idx >= 0) list[idx] = saved;
        else list.unshift(saved);
        writeLS('notes', list);
        return saved;
      },
      remove: async (id) => {
        writeLS(
          'notes',
          readLS<NoteDoc[]>('notes', []).filter((n) => n.id !== id)
        );
      },
      saveImage: async (dataUrl) => dataUrl,
      importFiles: async () => [],
      exportFile: async () => ({ canceled: true }),
      exportAllZip: async () => ({ canceled: true }),
      pushToFlashcards: async (cards) => ({ added: cards.length, total: cards.length }),
    },
    diagrams: {
      listMindMaps: async () => readLS<MindMapDoc[]>('mindmaps', []),
      saveMindMap: async (doc) => {
        const list = readLS<MindMapDoc[]>('mindmaps', []);
        const now = new Date().toISOString();
        const saved: MindMapDoc = {
          id: doc.id || `mm_${Date.now()}`,
          title: doc.title,
          root: doc.root,
          createdAt: doc.createdAt ?? now,
          updatedAt: now,
        };
        const idx = list.findIndex((m) => m.id === saved.id);
        if (idx >= 0) list[idx] = saved;
        else list.unshift(saved);
        writeLS('mindmaps', list);
        return saved;
      },
      removeMindMap: async (id) => {
        writeLS(
          'mindmaps',
          readLS<MindMapDoc[]>('mindmaps', []).filter((m) => m.id !== id)
        );
      },
      importMindMaps: async () => [],
      exportMindMap: async () => ({ canceled: true }),
      listFlowcharts: async () => readLS<FlowchartDoc[]>('flowcharts', []),
      saveFlowchart: async (doc) => {
        const list = readLS<FlowchartDoc[]>('flowcharts', []);
        const now = new Date().toISOString();
        const saved: FlowchartDoc = {
          id: doc.id || `fc_${Date.now()}`,
          title: doc.title,
          nodes: doc.nodes,
          edges: doc.edges,
          createdAt: doc.createdAt ?? now,
          updatedAt: now,
        };
        const idx = list.findIndex((f) => f.id === saved.id);
        if (idx >= 0) list[idx] = saved;
        else list.unshift(saved);
        writeLS('flowcharts', list);
        return saved;
      },
      removeFlowchart: async (id) => {
        writeLS(
          'flowcharts',
          readLS<FlowchartDoc[]>('flowcharts', []).filter((f) => f.id !== id)
        );
      },
      importFlowcharts: async () => [],
      exportFlowchart: async () => ({ canceled: true }),
    },
    media: {
      importWallpaper: async () => null,
      scanWallpaperEngine: async () => [],
      removeWallpaper: async () => {},
      importMusic: async () => [],
      removeMusic: async () => {},
    },
    plugins: {
      list: async () => readLS<InstalledPlugin[]>('plugins', []),
      installFromJson: async () => {
        throw new Error('请在 Electron 桌面端安装本地插件');
      },
      setEnabled: async () => [],
      remove: async () => [],
      getEntryHtml: async () => '<html><body>Plugin host requires Electron</body></html>',
      invokeSdk: async () => null,
    },
    search: {
      query: async () => [],
    },
    memos: {
      list: async () => [],
      create: async (content) => ({ id: `memo_${Date.now()}`, content, archived: false, createdAt: new Date().toISOString() }),
      archive: async () => {},
      remove: async () => {},
      convertToTodo: async () => { throw new Error('Not supported in fallback'); },
    },
    timeblocks: {
      listByDate: async () => [],
      create: async (input) => ({ id: `tb_${Date.now()}`, ...input, color: input.color ?? '#0ea5e9', todoId: input.todoId ?? null, completed: false, createdAt: new Date().toISOString() }),
      update: async () => { throw new Error('Not supported in fallback'); },
      remove: async () => {},
    },
    milestones: {
      list: async () => [],
      create: async (input) => ({ id: `ms_${Date.now()}`, title: input.title, targetDate: input.targetDate, progress: input.progress ?? 0, color: input.color ?? '#0ea5e9', note: input.note ?? '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }),
      update: async () => { throw new Error('Not supported in fallback'); },
      remove: async () => {},
    },
    snippets: {
      list: async () => [],
      save: async (input) => ({ id: input.id ?? `sn_${Date.now()}`, title: input.title, category: input.category, content: input.content, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }),
      remove: async () => {},
    },
    review: {
      generateWeekly: async () => ({ startDate: '', endDate: '', totalFocusMinutes: 0, pomodoroCount: 0, checkinDays: 0, completedTodosCount: 0, updatedNotesCount: 0, markdown: '' }),
      saveWeeklyAsNote: async () => { throw new Error('Not supported in fallback'); },
    },
    zotero: {
      status: async () => ({ available: false, dbPath: '', sizeMb: 0, lastModified: '' }),
      search: async () => [],
    },
    trash: {
      list: async () => ({ notes: [], todos: [] }),
      restore: async () => {},
      purge: async () => {},
      empty: async () => {},
    },
    pdf: {
      list: async () => [],
      openDialog: async () => null,
      updateMeta: async () => {
        throw new Error('Not supported in fallback');
      },
      remove: async () => {},
      appendExcerptToNote: async () => {
        throw new Error('Not supported in fallback');
      },
    },
  };
}

let cachedFallback: QuietSillAPI | null = null;

export function getApi(): QuietSillAPI {
  if (typeof window !== 'undefined' && window.quietsill) {
    return window.quietsill;
  }
  if (!cachedFallback) {
    cachedFallback = createBrowserFallbackApi();
  }
  return cachedFallback;
}
