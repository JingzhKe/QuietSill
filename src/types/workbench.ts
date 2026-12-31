export type CoreModuleId =
  | 'checkin'
  | 'pomodoro'
  | 'timeblock'
  | 'calendar'
  | 'todos'
  | 'notes'
  | 'pdf'
  | 'mindmap'
  | 'flowchart';

export type NavViewId =
  | 'dashboard'
  | CoreModuleId
  | 'plugins'
  | 'settings'
  | `plugin:${string}`;

export type ThemePresetId =
  | 'island-blue'
  | 'forest-moss'
  | 'twilight-violet'
  | 'warm-amber'
  | 'sakura-crimson'
  | 'minimal-slate';

export type ColorMode = 'light' | 'dark' | 'system';

export type AmbientParticleType =
  | 'none'
  | 'snow'
  | 'sakura'
  | 'rain'
  | 'fireflies'
  | 'stars'
  | 'sunmotes';

export interface ModuleToggleConfig {
  id: CoreModuleId;
  enabled: boolean;
  order: number;
}

export interface WallpaperItem {
  id: string;
  name: string;
  subtitle: string;
  kind: 'image' | 'video';
  src: string; // relative public path or custom media:// url
  particle: AmbientParticleType;
  isCustom?: boolean;
  filePath?: string;
}

export interface CustomSoundTrack {
  id: string;
  name: string;
  artist?: string;
  src: string;
  isBuiltin?: boolean;
  presetKey?: 'lofi-piano' | 'rain-rhodes' | 'alpine-drone' | 'midnight-chimes';
}

export type PomodoroChimePreset = 'bell' | 'zen' | 'crystal' | 'chime';

export interface PomodoroSettings {
  workMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  autoEnterImmersive: boolean;
  autoEnableDnd: boolean;
  soundOnFinish: boolean;
  desktopNotification?: boolean;
  chimePreset?: PomodoroChimePreset;
}

export interface AppConfig {
  themePreset: ThemePresetId;
  colorMode: ColorMode;
  modules: ModuleToggleConfig[];
  activeWallpaperId: string;
  customWallpapers: WallpaperItem[];
  customMusic: CustomSoundTrack[];
  noiseVolumes: Record<string, number>;
  musicVolume: number;
  pomodoro: PomodoroSettings;
  dndTargets: string[];
  minimizeToTray: boolean;
  autoLaunch?: boolean;
  sidebarCollapsed: boolean;
  quickCaptureShortcut?: string;
  zoteroDbPath?: string;
}

export type MoodType = 'focused' | 'calm' | 'happy' | 'tired' | 'inspired';

export interface CheckinRecord {
  date: string; // YYYY-MM-DD
  mood: MoodType;
  note: string;
  focusMinutes: number;
  createdAt: string;
  updatedAt: string;
}

export interface CheckinStats {
  totalDays: number;
  currentStreak: number;
  longestStreak: number;
  todayCheckedIn: boolean;
  totalFocusMinutes: number;
}

export type TodoQuadrant = 1 | 2 | 3 | 4; // 1:重要紧急 2:重要不紧急 3:紧急不重要 4:不重要不紧急

export type TodoRecurrence = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

export interface TodoSubtask {
  id: string;
  todoId: string;
  title: string;
  completed: boolean;
  sortOrder: number;
}

export interface TodoItem {
  id: string;
  title: string;
  description: string;
  quadrant: TodoQuadrant;
  completed: boolean;
  dueDate: string | null;
  recurrence?: TodoRecurrence;
  deletedAt?: string | null;
  tags: string[];
  focusMinutes: number;
  subtasks: TodoSubtask[];
  createdAt: string;
  updatedAt: string;
}

export interface TrashedNoteItem {
  id: string;
  title: string;
  folder: string;
  excerpt: string;
  deletedAt: string;
}

export interface TrashSnapshot {
  notes: TrashedNoteItem[];
  todos: TodoItem[];
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseName: string;
  releaseUrl: string;
  publishedAt: string;
  notes: string;
  assets: Array<{ name: string; downloadUrl: string; size: number }>;
  error?: string;
}

export interface AutoSnapshotInfo {
  fileName: string;
  filePath: string;
  date: string;
  sizeBytes: number;
}

export interface PdfDocEntry {
  id: string;
  title: string;
  filePath: string;
  lastPage: number;
  linkedNoteId: string | null;
  addedAt: string;
  lastOpenedAt: string;
}

export interface PomodoroSession {
  id: string;
  mode: 'countdown' | 'stopwatch';
  phase: 'work' | 'shortBreak' | 'longBreak';
  durationMinutes: number;
  todoId: string | null;
  todoTitle: string | null;
  completed: boolean;
  startedAt: string;
  endedAt: string;
}

export interface NoteMeta {
  id: string;
  title: string;
  folder: string;
  tags: string[];
  pinned: boolean;
  excerpt: string;
  links: string[];
  updatedAt: string;
  createdAt: string;
}

export interface NoteDoc extends NoteMeta {
  content: string;
}

export interface MindMapNodeData {
  id: string;
  text: string;
  color?: string;
  collapsed?: boolean;
  note?: string;
  children: MindMapNodeData[];
}

export interface MindMapDoc {
  id: string;
  title: string;
  root: MindMapNodeData;
  updatedAt: string;
  createdAt: string;
}

export interface FlowchartDoc {
  id: string;
  title: string;
  nodes: Array<{
    id: string;
    type: string;
    position: { x: number; y: number };
    data: { label: string; color?: string; shape?: string; note?: string };
    style?: Record<string, string | number>;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    label?: string;
    animated?: boolean;
    type?: string;
  }>;
  updatedAt: string;
  createdAt: string;
}

export type PluginPermission =
  | 'storage'
  | 'todos:read'
  | 'todos:write'
  | 'notes:read'
  | 'checkin:read'
  | 'pomodoro:read'
  | 'zotero:read'
  | 'toast';

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  icon: string;
  description: string;
  author?: string;
  permissions: PluginPermission[];
  builtin?: boolean;
}

export interface InstalledPlugin {
  manifest: PluginManifest;
  enabled: boolean;
  installedAt: string;
  dirPath: string;
}

export interface DndStatus {
  active: boolean;
  supported: boolean;
  mutedApps: string[];
  lastError?: string;
}

export interface SearchHit {
  id: string;
  kind: 'note' | 'todo' | 'mindmap' | 'flowchart' | 'module' | 'plugin' | 'snippet';
  title: string;
  subtitle?: string;
  targetView: NavViewId;
  entityId?: string;
  snippetContent?: string;
}

export interface QuickMemo {
  id: string;
  content: string;
  archived: boolean;
  createdAt: string;
}

export interface TimeBlockItem {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  startMinute: number; // minutes from 00:00, e.g. 540 = 09:00
  durationMinutes: number;
  color: string;
  todoId: string | null;
  completed: boolean;
  createdAt: string;
}

export interface MilestoneItem {
  id: string;
  title: string;
  targetDate: string; // YYYY-MM-DD
  progress: number; // 0-100
  color: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface SnippetItem {
  id: string;
  title: string;
  category: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyReviewSummary {
  startDate: string;
  endDate: string;
  totalFocusMinutes: number;
  pomodoroCount: number;
  checkinDays: number;
  completedTodosCount: number;
  updatedNotesCount: number;
  markdown: string;
}

export interface ZoteroStatus {
  available: boolean;
  dbPath: string;
  sizeMb: number;
  lastModified: string;
}

export interface ZoteroItemHit {
  itemId: number;
  key: string;
  itemType: string;
  title: string;
  authors: string[];
  year: string;
  journal: string;
  volume: string;
  issue: string;
  pages: string;
  doi: string;
  gbt7714: string;
  apa7: string;
}

export interface FloatingTimerPayload {
  formattedTime: string;
  phaseLabel: string;
  running: boolean;
  progress: number;
  boundTodoTitle: string | null;
  mode: 'countdown' | 'stopwatch';
}

export interface QuietSillAPI {
  system: {
    getInfo: () => Promise<{
      version: string;
      platform: string;
      dataDir: string;
      defaultDataDir?: string;
      isCustomDataDir?: boolean;
    }>;
    getConfig: () => Promise<AppConfig>;
    updateConfig: (patch: Partial<AppConfig>) => Promise<AppConfig>;
    openDataDir: () => Promise<void>;
    pickWorkspaceDir: () => Promise<{
      canceled?: boolean;
      dirPath?: string;
      hasExistingData?: boolean;
    }>;
    switchWorkspaceDir: (input: {
      targetDir: string;
      mode: 'migrate' | 'use-existing';
    }) => Promise<{
      ok: boolean;
      dataDir: string;
      isCustom: boolean;
      copiedFiles?: number;
      error?: string;
    }>;
    resetWorkspaceDir: (mode: 'migrate' | 'use-existing') => Promise<{
      ok: boolean;
      dataDir: string;
      isCustom: boolean;
      copiedFiles?: number;
      error?: string;
    }>;
    exportBackupZip: () => Promise<{ canceled?: boolean; filePath?: string }>;
    importBackupZip: () => Promise<{
      canceled?: boolean;
      restored?: boolean;
      safetySnapshotPath?: string;
      error?: string;
    }>;
    listAutoSnapshots: () => Promise<AutoSnapshotInfo[]>;
    createSnapshotNow: () => Promise<AutoSnapshotInfo>;
    restoreAutoSnapshot: (fileName: string) => Promise<{
      restored: boolean;
      safetySnapshotPath?: string;
    }>;
    setFullscreen: (flag: boolean) => Promise<boolean>;
    toggleFloatingTimer: (show?: boolean) => Promise<boolean>;
    syncFloatingTimer: (payload: FloatingTimerPayload) => void;
    sendFloatingAction: (action: 'toggle' | 'reset' | 'openMain' | 'close') => void;
    onFloatingUpdate: (cb: (payload: FloatingTimerPayload) => void) => () => void;
    onFloatingAction: (cb: (action: 'toggle' | 'reset' | 'openMain' | 'close') => void) => () => void;
    getDndStatus: () => Promise<DndStatus>;
    setDndActive: (active: boolean) => Promise<DndStatus>;
    toggleQuickCapture: (show?: boolean) => Promise<boolean>;
    onQuickCaptureSaved: (cb: (kind: 'memo' | 'todo') => void) => () => void;
    setAutoLaunch: (enabled: boolean) => Promise<{ enabled: boolean; supported: boolean }>;
    setQuickCaptureShortcut: (
      accelerator: string
    ) => Promise<{ ok: boolean; activeShortcut: string; error?: string }>;
    notify: (title: string, body: string) => Promise<boolean>;
    checkForUpdates: () => Promise<UpdateCheckResult>;
    openExternalUrl: (url: string) => Promise<void>;
  };
  checkin: {
    list: () => Promise<CheckinRecord[]>;
    upsert: (input: { date?: string; mood: MoodType; note: string }) => Promise<CheckinRecord>;
    stats: () => Promise<CheckinStats>;
  };
  todos: {
    list: () => Promise<TodoItem[]>;
    create: (input: {
      title: string;
      description?: string;
      quadrant?: TodoQuadrant;
      dueDate?: string | null;
      recurrence?: TodoRecurrence;
      tags?: string[];
    }) => Promise<TodoItem>;
    update: (id: string, patch: Partial<Omit<TodoItem, 'id' | 'subtasks'>>) => Promise<TodoItem>;
    remove: (id: string) => Promise<void>;
    addSubtask: (todoId: string, title: string) => Promise<TodoSubtask>;
    toggleSubtask: (subtaskId: string) => Promise<TodoSubtask>;
    removeSubtask: (subtaskId: string) => Promise<void>;
  };
  pomodoro: {
    listSessions: (days?: number) => Promise<PomodoroSession[]>;
    recordSession: (input: Omit<PomodoroSession, 'id'>) => Promise<PomodoroSession>;
    todaySummary: () => Promise<{ minutes: number; count: number }>;
  };
  notes: {
    list: () => Promise<NoteMeta[]>;
    get: (id: string) => Promise<NoteDoc | null>;
    save: (doc: Partial<NoteDoc> & { title: string; content: string }) => Promise<NoteDoc>;
    remove: (id: string) => Promise<void>;
    saveImage: (dataUrl: string, ext?: string) => Promise<string>;
    importFiles: () => Promise<NoteDoc[]>;
    exportFile: (input: {
      title: string;
      content: string;
      html: string;
      format: 'md' | 'html' | 'pdf';
    }) => Promise<{ canceled?: boolean; filePath?: string }>;
    exportAllZip: () => Promise<{ canceled?: boolean; filePath?: string }>;
    pushToFlashcards: (
      cards: Array<{ front: string; back: string }>
    ) => Promise<{ added: number; total: number }>;
  };
  diagrams: {
    listMindMaps: () => Promise<MindMapDoc[]>;
    saveMindMap: (doc: Partial<MindMapDoc> & { title: string; root: MindMapNodeData }) => Promise<MindMapDoc>;
    removeMindMap: (id: string) => Promise<void>;
    importMindMaps: () => Promise<MindMapDoc[]>;
    exportMindMap: (input: {
      doc: MindMapDoc;
      format: 'md' | 'mm' | 'json';
    }) => Promise<{ canceled?: boolean; filePath?: string }>;
    listFlowcharts: () => Promise<FlowchartDoc[]>;
    saveFlowchart: (
      doc: Partial<FlowchartDoc> & { title: string; nodes: FlowchartDoc['nodes']; edges: FlowchartDoc['edges'] }
    ) => Promise<FlowchartDoc>;
    removeFlowchart: (id: string) => Promise<void>;
    importFlowcharts: () => Promise<FlowchartDoc[]>;
    exportFlowchart: (input: {
      doc: FlowchartDoc;
      format: 'json' | 'mmd';
      mermaidText?: string;
    }) => Promise<{ canceled?: boolean; filePath?: string }>;
  };
  media: {
    importWallpaper: () => Promise<WallpaperItem | null>;
    scanWallpaperEngine: () => Promise<WallpaperItem[]>;
    removeWallpaper: (id: string) => Promise<void>;
    importMusic: () => Promise<CustomSoundTrack[]>;
    removeMusic: (id: string) => Promise<void>;
  };
  plugins: {
    list: () => Promise<InstalledPlugin[]>;
    installFromJson: (rawJson: string) => Promise<InstalledPlugin>;
    setEnabled: (id: string, enabled: boolean) => Promise<InstalledPlugin[]>;
    remove: (id: string) => Promise<InstalledPlugin[]>;
    getEntryHtml: (id: string, themeVars: Record<string, string>) => Promise<string>;
    invokeSdk: (pluginId: string, method: string, args: unknown[]) => Promise<unknown>;
  };
  search: {
    query: (q: string) => Promise<SearchHit[]>;
  };
  memos: {
    list: (includeArchived?: boolean) => Promise<QuickMemo[]>;
    create: (content: string) => Promise<QuickMemo>;
    archive: (id: string, archived: boolean) => Promise<void>;
    remove: (id: string) => Promise<void>;
    convertToTodo: (id: string) => Promise<TodoItem>;
  };
  timeblocks: {
    listByDate: (date: string) => Promise<TimeBlockItem[]>;
    create: (input: {
      date: string;
      title: string;
      startMinute: number;
      durationMinutes: number;
      color?: string;
      todoId?: string | null;
    }) => Promise<TimeBlockItem>;
    update: (id: string, patch: Partial<Omit<TimeBlockItem, 'id' | 'createdAt'>>) => Promise<TimeBlockItem>;
    remove: (id: string) => Promise<void>;
  };
  milestones: {
    list: () => Promise<MilestoneItem[]>;
    create: (input: {
      title: string;
      targetDate: string;
      progress?: number;
      color?: string;
      note?: string;
    }) => Promise<MilestoneItem>;
    update: (id: string, patch: Partial<Omit<MilestoneItem, 'id' | 'createdAt'>>) => Promise<MilestoneItem>;
    remove: (id: string) => Promise<void>;
  };
  snippets: {
    list: () => Promise<SnippetItem[]>;
    save: (input: Partial<SnippetItem> & { title: string; category: string; content: string }) => Promise<SnippetItem>;
    remove: (id: string) => Promise<void>;
  };
  review: {
    generateWeekly: (days?: number) => Promise<WeeklyReviewSummary>;
    saveWeeklyAsNote: (days?: number) => Promise<NoteDoc>;
  };
  zotero: {
    status: () => Promise<ZoteroStatus>;
    search: (query: string, limit?: number) => Promise<ZoteroItemHit[]>;
  };
  trash: {
    list: () => Promise<TrashSnapshot>;
    restore: (kind: 'note' | 'todo', id: string) => Promise<void>;
    purge: (kind: 'note' | 'todo', id: string) => Promise<void>;
    empty: () => Promise<void>;
  };
  pdf: {
    list: () => Promise<PdfDocEntry[]>;
    openDialog: () => Promise<PdfDocEntry | null>;
    updateMeta: (
      id: string,
      patch: Partial<Pick<PdfDocEntry, 'title' | 'lastPage' | 'linkedNoteId'>>
    ) => Promise<PdfDocEntry>;
    remove: (id: string) => Promise<void>;
    appendExcerptToNote: (input: {
      noteId?: string | null;
      newNoteTitle?: string;
      pdfTitle: string;
      page: number;
      excerpt: string;
      comment?: string;
    }) => Promise<NoteDoc>;
  };
}

declare global {
  interface Window {
    quietsill?: QuietSillAPI;
  }
}
